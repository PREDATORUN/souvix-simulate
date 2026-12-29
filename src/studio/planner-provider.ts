import { ZodError } from 'zod'
import { decodeReply, planningRequest, normalizeReply, requestedLayers } from './inference'
import { frameAt, validateProject } from './project'
import { fmt } from './types'
import { modelFor } from './science'
import { Clarify, compilePrompt } from './compiler'
import { applyPlan, planContext, emptyPlan } from './planning'
import type { Project } from './project'

export interface ScenePlanner {
  plan(
    request: string,
    context: ReturnType<typeof planContext>,
    signal: AbortSignal,
    feedback?: string,
  ): Promise<unknown>
}

type LanguageSession = {
  prompt(prompt: string, options: { responseConstraint: object; signal: AbortSignal }): Promise<string>
  destroy(): void
}
type LanguageModelAPI = {
  availability(): Promise<string>
  create(options: {
    initialPrompts?: { role: 'system'; content: string }[]
    signal: AbortSignal
    monitor?: (target: EventTarget) => void
  }): Promise<LanguageSession>
}
function browserAPI() {
  return (globalThis as typeof globalThis & { LanguageModel?: LanguageModelAPI }).LanguageModel
}

export async function modelAvailability() {
  try {
    return (await browserAPI()?.availability()) ?? 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export async function prepareBrowserModel(progress: (fraction: number) => void, signal: AbortSignal) {
  const api = browserAPI()
  if (!api) throw Error('On-device models are unavailable in this browser.')
  const session = await api.create({
    signal,
    monitor(target) {
      target.addEventListener('downloadprogress', (event) => progress((event as ProgressEvent).loaded))
    },
  })
  session.destroy()
}

export async function browserPlanner(): Promise<ScenePlanner | undefined> {
  const api = browserAPI()
  if (!api || (await modelAvailability()) !== 'available') return undefined
  return {
    async plan(request, context, signal, feedback) {
      const {
        messages: [system, user],
        schema,
        resolve,
      } = planningRequest(request, context, feedback)
      const session = await api.create({
        initialPrompts: [{ role: 'system', content: system.content }],
        signal,
      })
      try {
        return resolve(
          decodeReply(await session.prompt(user.content, { responseConstraint: schema, signal })),
        )
      } finally {
        session.destroy()
      }
    },
  }
}

type Options = {
  project?: Project
  selected?: string
  time?: number
  provider?: ScenePlanner
  signal?: AbortSignal
  progress?: (status: string) => void
  unavailable?: string
}
export type Result = {
  project?: Project
  answer?: string
  source: 'AI' | 'Local compiler' | 'Local fallback'
  reason?: string
}
function diagnostic(error: unknown) {
  if (error instanceof ZodError)
    return error.issues
      .slice(0, 3)
      .map((i) => i.path.join('.') + ' ' + i.message)
      .join(', ')
      .slice(0, 250)
  if (error instanceof SyntaxError) return 'Invalid JSON'
  return error instanceof Error ? error.message.slice(0, 250) : 'Model unavailable'
}
export async function interpret(
  text: string,
  { project, selected = '', time = 0, provider, signal, progress, unavailable }: Options = {},
): Promise<Result> {
  if (!text.trim() || text.length > 800) throw new Clarify('Describe a scene in 800 characters or fewer.')
  signal?.throwIfAborted()
  let reason = unavailable
  if (provider) {
    const controller = new AbortController()
    const cancel = () => controller.abort()
    signal?.addEventListener('abort', cancel, { once: true })
    const timeout = setTimeout(cancel, 120000)
    try {
      const context = planContext(project, selected, time)
      for (let attempt = 0; attempt < 2; attempt++) {
        progress?.(attempt ? 'Repairing plan…' : 'Planning with AI…')
        try {
          const raw = await provider.plan(text, context, controller.signal, reason)
          controller.signal.throwIfAborted()
          const { answer, clarify, plan } = normalizeReply(raw, project)
          if (clarify) throw new Clarify(clarify)
          if (!plan && answer) return { answer, source: 'AI' }
          if (!plan) throw Error('Empty plan.')
          if (!project && !plan.nodes.length && !plan.experiments.length)
            throw Error('Include a model or visual nodes.')
          const result = applyPlan(plan, project, 'model')
          // Keep the native entity IDs and full color palette for a single new solver.
          const runs = result.composition!.experiments
          if (
            !project &&
            runs.length === 1 &&
            !runs[0].rate &&
            !runs[0].names &&
            runs[0].scale === 1 &&
            runs[0].offset.every((x) => !x)
          ) {
            result.scene = runs[0].scene
            result.mode = 'Educator'
            runs.length = 0
          }
          if (!project && !plan.title)
            result.title = result.scene?.title ?? runs[0]?.label ?? result.objects[0]?.name ?? result.title
          frameAt(result, 0)
          return { project: validateProject(result), source: 'AI', answer }
        } catch (error) {
          if (
            error instanceof Clarify ||
            controller.signal.aborted ||
            error instanceof TypeError ||
            attempt === 1
          )
            throw error
          reason = diagnostic(error)
        }
      }
    } catch (error) {
      signal?.throwIfAborted()
      if (error instanceof Clarify) throw error
      reason = controller.signal.aborted ? 'Inference timed out' : diagnostic(error)
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', cancel)
    }
  }
  signal?.throwIfAborted()
  const source = reason ? 'Local fallback' : 'Local compiler'
  if (project && /^(?:explain|why|analy[sz]e|how does|what happens)/i.test(text.trim())) {
    const frame = frameAt(project, time)
    const scenes = [
      ...(project.scene ? [project.scene] : []),
      ...(project.composition?.experiments.map((e) => e.scene) ?? []),
    ]
    if (!scenes.length)
      throw new Clarify('This is visual geometry. Add a computed experiment for measurements.')
    const answer = [
      frame.description,
      ...scenes.map((s) => modelFor(s.model).summary + ' ' + modelFor(s.model).misconception),
      ...frame.equations.map((e) => e.text),
      ...frame.metrics.slice(0, 8).map((m) => m.label + ' = ' + fmt(m.value) + ' ' + m.unit),
    ].join('\n')
    const layers = requestedLayers(text)
    return {
      answer,
      source,
      reason,
      project: layers.length ? applyPlan({ ...emptyPlan(), overlays: layers }, project) : undefined,
    }
  }
  try {
    const result = compilePrompt(text, project, selected)
    if (reason && project && project.id !== result.id)
      throw new Clarify('The AI request failed. Start a new scene to switch models.')
    return { project: result, source, reason }
  } catch (error) {
    if (
      !project &&
      /\b(?:chairs?|room|bedroom|office|desk|table|spheres?|cubes?|cylinders?|boxes|wall|bed)\b/i.test(
        text,
      ) &&
      !/force|motion|colli|friction|gravity|\d\s*kg/i.test(text)
    ) {
      const { compileVisual } = await import('./bridge')
      return { project: compileVisual(text), source, reason }
    }
    if (reason)
      throw new Clarify(
        'AI unavailable or invalid output (' + reason + '). Local compiler · ' + diagnostic(error),
        error instanceof Clarify ? error.choices : [],
      )
    throw error
  }
}

export async function generatePrompt(
  text: string,
  project?: Project,
  selected = '',
  provider?: ScenePlanner,
  preferModel = false,
) {
  if (!preferModel) {
    try {
      return compilePrompt(text, project, selected)
    } catch {
      /* Use an available planner. */
    }
  }
  const result = await interpret(text, { project, selected, provider: provider ?? (await browserPlanner()) })
  if (!result.project) throw new Clarify(result.answer ?? 'No change proposed.')
  return result.project
}
