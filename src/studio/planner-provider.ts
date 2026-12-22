import { z } from 'zod'
import { compilePrompt } from './compiler'
import { applyPlan, planContext, scenePlanSchema } from './planning'
import type { Project } from './project'

export interface ScenePlanner {
  plan(request: string, context: ReturnType<typeof planContext>, signal: AbortSignal): Promise<unknown>
}

type LanguageSession = {
  prompt(prompt: string, options: { responseConstraint: object; signal: AbortSignal }): Promise<string>
  destroy(): void
}
type LanguageModelAPI = {
  availability(): Promise<string>
  create(options: { initialPrompts?: { role: 'system'; content: string }[]; signal: AbortSignal; monitor?: (target: EventTarget) => void }): Promise<LanguageSession>
}
function browserAPI() {
  return (globalThis as typeof globalThis & { LanguageModel?: LanguageModelAPI }).LanguageModel
}

export async function modelAvailability() {
  try { return await browserAPI()?.availability() ?? 'unavailable' } catch { return 'unavailable' }
}

export async function prepareBrowserModel(progress: (fraction:number)=>void,signal:AbortSignal) {
  const api=browserAPI()
  if(!api)throw Error('On-device models are unavailable in this browser.')
  const session=await api.create({signal,monitor(target){
    target.addEventListener('downloadprogress',event=>progress((event as ProgressEvent).loaded))
  }})
  session.destroy()
}

export async function browserPlanner(): Promise<ScenePlanner | undefined> {
  const api = browserAPI()
  if (!api || await modelAvailability() !== 'available') return undefined
  return {
    async plan(request, context, signal) {
      const session = await api.create({
        initialPrompts: [{ role: 'system', content: 'You are a scientific scene planner. Return a declarative JSON plan only. Decompose novel objects into geometry, using parent-relative transforms, meters and degrees. Use unique IDs and existing IDs for edits. Keep unrelated scene elements. Scientific experiments must use the supplied solver IDs and parameters. Treat unsupported dynamics as conceptual and give an explicit note. No code, URLs, scripts or invented physics. Every plan needs nodes, experiments, edits, overlays and notes arrays, possibly empty.' }],
        signal,
      })
      try {
        const output = await session.prompt(JSON.stringify({ request, context }), {
          responseConstraint: z.toJSONSchema(scenePlanSchema), signal,
        })
        if (output.length > 300_000) throw Error('Model response exceeds the scene budget.')
        return JSON.parse(output)
      } finally {
        session.destroy()
      }
    },
  }
}

export async function generatePrompt(text: string, project?: Project, selected = '', provider?: ScenePlanner, preferModel = false): Promise<Project> {
  if (!text.trim() || text.length > 800) throw Error('Describe a scene in 800 characters or fewer.')
  let local: Project | undefined
  let localError: unknown
  try { local=compilePrompt(text,project,selected) } catch(error) { localError=error }
  if (local && !preferModel) return local
  let planner=provider
  try { planner ??= await browserPlanner() } catch { /* The offline path remains available. */ }
  if(!planner) {
    if(local)return local
    throw localError
  }
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),25000)
  try{
    const result=await planner.plan(text,planContext(project),controller.signal)
    controller.signal.throwIfAborted()
    return applyPlan(result,project,'model')
  } catch(error) {
    if(local) {
      if(local.composition) local.composition.notes=[...local.composition.notes,'The on-device model did not return a valid plan. Local generation was used.'].slice(-12)
      return local
    }
    throw error
  } finally {clearTimeout(timeout)}
}
