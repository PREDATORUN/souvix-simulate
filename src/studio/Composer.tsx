import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Shuffle, Sparkles, Cpu, ChevronDown } from 'lucide-react'
import { Clarify } from './compiler'
import { modelAvailability, browserPlanner, interpret, type Result } from './planner-provider'
import { readConfig, listModels, serverPlanner, usesServer } from './inference'
import ModelSettings from './ModelSettings'
import type { Project } from './project'

const examples = [
  'A projectile at 20 m/s, 45 degrees, g = 10 with a graph',
  'Two blocks of 2 kg and 3 kg pushed by a 10 N force',
  'A satellite orbit with eccentricity 0.4',
  'A 1 m pendulum with force vectors and equations',
  'Plot sin(x) with a tangent and graph',
  'A transverse wave at 2 Hz',
  'Compare two pendulums of lengths 1 m and 2 m',
  'Create a sculpture with three golden rings around a blue sphere above a pedestal',
  'A motor assembly with exploded view and animated reassembly',
]
export default function Composer({
  project,
  time = 0,
  selected,
  apply,
}: {
  time?: number
  project?: Project
  selected?: string
  apply: (project: Project) => void
}) {
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [issue, setIssue] = useState<Clarify>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [config, setConfig] = useState(readConfig)
  const [settings, showSettings] = useState(false)
  const [status, report] = useState('')
  const [review, propose] = useState<Result>()
  const task = useRef<AbortController | null>(null)
  const remote = usesServer(config)
  const providerName =
    config.kind === 'local'
      ? 'Local compiler'
      : config.kind === 'browser'
        ? 'Browser AI'
        : config.kind === 'wasm'
          ? 'On-device AI'
          : config.kind === 'llama'
            ? 'llama.cpp'
            : config.kind === 'cloud'
              ? 'Cloud AI'
              : 'Ollama'
  useEffect(() => {
    const controller = new AbortController()
    if (config.kind === 'local') report('')
    else if (config.kind === 'wasm') {
      report('Loads on request')
      void import('./on-device-model')
        .then(({ onDeviceModelReady }) => {
          if (!controller.signal.aborted && onDeviceModelReady()) report('Model ready')
        })
        .catch(() => {})
    } else {
      report('Checking…')
      const test = remote
        ? listModels(config, controller.signal).then((names) => names.includes(config.model))
        : modelAvailability().then((a) => a === 'available')
      const show = (ok: boolean) => {
        if (!controller.signal.aborted) report(ok ? 'Connected' : 'Unavailable')
      }
      void test.then(show, () => show(false))
    }
    const timeout = setTimeout(() => {
      controller.abort()
      if (config.kind !== 'local') report((old) => (old === 'Checking…' ? 'Unavailable' : old))
    }, 8000)
    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [config, remote])
  useEffect(() => {
    propose(undefined)
    return () => task.current?.abort()
  }, [project?.id, project?.updated])
  async function run(value: string) {
    if (busy) return
    if (!value.trim()) {
      ref.current?.focus()
      setIssue(new Clarify('Describe a model or choose an example.', examples.slice(0, 2)))
      return
    }
    setBusy(true)
    setIssue(undefined)
    propose(undefined)
    const controller = new AbortController()
    task.current = controller
    try {
      const provider = remote
        ? serverPlanner(config)
        : config.kind === 'browser'
          ? await browserPlanner()
          : config.kind === 'wasm'
            ? (await import('./on-device-model')).onDevicePlanner(config.focused ?? true, report)
            : undefined
      const result = await interpret(value, {
        project,
        selected,
        time,
        signal: controller.signal,
        provider,
        progress: report,
        unavailable: !provider && config.kind === 'browser' ? 'Browser AI unavailable' : undefined,
      })
      controller.signal.throwIfAborted()
      if (config.kind !== 'local' || result.answer) {
        propose(result)
        report(result.source === 'AI' ? 'Connected' : result.reason ? 'Fallback' : '')
      } else if (result.project) {
        apply(result.project)
        setText('')
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setIssue(
          e instanceof Clarify
            ? e
            : new Clarify(e instanceof Error ? e.message : 'Check the model and units.'),
        )
      if (config.kind !== 'local') report(controller.signal.aborted ? 'Cancelled' : 'Check request')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={'composer-wrap' + (project ? ' compact' : '')}>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          void run(text)
        }}
      >
        <textarea
          ref={ref}
          disabled={busy}
          rows={project ? 1 : 2}
          maxLength={800}
          aria-label={project ? 'Edit with a prompt' : 'What do you want to simulate?'}
          placeholder={
            project ? 'Change a value or describe a scene…' : 'Try “Launch a ball at 20 m/s and 45 degrees”'
          }
          value={text}
          onChange={(e) => {
            propose(undefined)
            setText(e.target.value)
            setIssue(undefined)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void run(text)
            }
          }}
        />
        {busy ? (
          <button className="provider" type="button" onClick={() => task.current?.abort()}>
            {status || 'Working…'} · Cancel
          </button>
        ) : (
          <button
            className="provider"
            type="button"
            aria-label="AI settings"
            title={providerName + ' ' + status}
            onClick={() => showSettings(true)}
          >
            <Cpu size={16} />
            <span>{providerName}</span>
            {status && <strong>{status}</strong>}
            <ChevronDown size={14} />
          </button>
        )}
        {!project && !busy && (
          <button
            className="shuffle"
            type="button"
            onClick={() => {
              const choices = examples.filter((e) => e !== text)
              propose(undefined)
              setText(choices[Math.floor(Math.random() * choices.length)])
              setIssue(undefined)
              ref.current?.focus()
            }}
          >
            <Shuffle size={16} /> Surprise me
          </button>
        )}
        <button aria-label={project ? 'Apply prompt' : 'Generate scene'} disabled={busy} className="generate">
          {!project && (
            <>
              <Sparkles size={17} /> Simulate
            </>
          )}
          <ArrowUp size={19} />
        </button>
      </form>
      {settings && (
        <ModelSettings
          config={config}
          close={(next) => {
            showSettings(false)
            if (next) {
              setConfig(next)
              propose(undefined)
            }
          }}
        />
      )}
      {review && (
        <div className="issue proposal" role="region" aria-label="Review result">
          <strong>
            {review.source}
            {review.source === 'AI' ? ' · Check the interpretation' : ''}
          </strong>
          {review.reason && <p>AI failed · {review.reason}</p>}
          {review.answer && <p>{review.answer}</p>}
          {review.project && (
            <>
              <p>
                {review.project.title} · {review.project.objects.length} visual objects ·{' '}
                {review.project.duration} s
              </p>
              {[
                review.project.scene,
                ...(review.project.composition?.experiments.map((e) => e.scene) ?? []),
              ].map(
                (s) =>
                  s && (
                    <p key={s.id}>
                      {s.title} ·{' '}
                      {Object.entries(s.parameters)
                        .map(([k, v]) => k + ' = ' + v)
                        .join(', ')}
                    </p>
                  ),
              )}
              <details>
                <summary>Review scene data</summary>
                <pre>
                  {JSON.stringify(
                    { ...review.project, reference: undefined, keys: review.project.keys.length },
                    null,
                    2,
                  )}
                </pre>
              </details>
              <button
                onClick={() => {
                  apply(review.project!)
                  propose(undefined)
                  setText('')
                }}
              >
                Apply scene
              </button>
            </>
          )}
          <button onClick={() => propose(undefined)}>Dismiss</button>
        </div>
      )}
      {issue && (
        <div className="issue" role="alert">
          {issue.message}
          {issue.choices.map((choice) => (
            <button
              key={choice}
              onClick={() => {
                setText(choice)
                void run(choice)
              }}
            >
              {choice}
            </button>
          ))}
          <button onClick={() => setIssue(undefined)}>Dismiss</button>
        </div>
      )}
    </div>
  )
}
