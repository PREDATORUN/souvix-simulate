import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Shuffle, Sparkles } from 'lucide-react'
import { Clarify } from './compiler'
import { modelAvailability, prepareBrowserModel, generatePrompt } from './planner-provider'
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
  selected,
  apply,
}: {
  project?: Project
  selected?: string
  apply: (project: Project) => void
}) {
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [issue, setIssue] = useState<Clarify>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const [availability, setAvailability] = useState('unavailable')
  const [preferModel,setPreferModel]=useState(false)
  const [download,setDownload]=useState<number>()
  const downloadController=useRef<AbortController | undefined>(undefined)
  useEffect(() => { void modelAvailability().then(setAvailability);return ()=>downloadController.current?.abort() }, [])
  async function enableModel(){
    const controller=new AbortController()
    downloadController.current=controller
    setDownload(0)
    try{
      await prepareBrowserModel(setDownload,controller.signal)
      setAvailability(await modelAvailability())
      setPreferModel(true)
    } catch(error){
      if(!controller.signal.aborted)setIssue(new Clarify('On-device model setup failed. Local generation is still available.'))
    } finally {setDownload(undefined);downloadController.current=undefined}
  }
  async function run(value: string) {
    if (busy) return
    if (!value.trim()) {
      ref.current?.focus()
      setIssue(new Clarify('Describe a model or choose an example.', examples.slice(0, 2)))
      return
    }
    setBusy(true)
    try {
      let result: Project
      try {
        result = await generatePrompt(value, project, selected, undefined, preferModel)
      } catch (e) {
        if (
          project?.scene ||
          (project && /^(move|rotate|make|paint|color|set)\b/i.test(value.trim())) ||
          !/\b(?:chairs?|room|bedroom|office|desk|table|spheres?|cubes?|cylinders?|boxes|wall|bed)\b/i.test(
            value,
          ) ||
          /force|motion|colli|friction|gravity|\d\s*kg/i.test(value)
        )
          throw e
        const { compileVisual } = await import('./bridge')
        result = compileVisual(value)
      }
      apply(result)
      setText('')
      setIssue(undefined)
    } catch (e) {
      setIssue(
        e instanceof Clarify ? e : new Clarify(e instanceof Error ? e.message : 'Check the model and units.'),
      )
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
          rows={project ? 1 : 2}
          maxLength={800}
          aria-label={project ? 'Edit with a prompt' : 'What do you want to simulate?'}
          placeholder={
            project ? 'Change a value or describe a scene…' : 'Try “Launch a ball at 20 m/s and 45 degrees”'
          }
          value={text}
          onChange={(e) => {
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
        {!project && (
          <button
            className="shuffle"
            type="button"
            onClick={() => {
              const choices = examples.filter((e) => e !== text)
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
      <div className="planner-status">
        {!project && <small>{availability==='available'?'Local compiler · on-device AI available':'Local compiler · geometry, relationships and supported experiments'}</small>}
        {availability==='available' && <label><input type="checkbox" checked={preferModel} onChange={e=>setPreferModel(e.target.checked)}/> Use on-device AI</label>}
        {!project && (availability==='downloadable'||availability==='downloading') && download===undefined &&
          <button type="button" onClick={()=>void enableModel()}>Enable browser AI (model download)</button>}
        {download!==undefined && <><small>Preparing model {Math.round(download*100)}%</small><button type="button" onClick={()=>downloadController.current?.abort()}>Cancel</button></>}
      </div>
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
