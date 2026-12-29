import { useEffect, useRef, useState } from 'react'
import {
  Diamond,
  DiamondMinus,
  DiamondPlus,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  StepBack,
  StepForward,
} from 'lucide-react'
import { upsertKey, type Project } from './project'

export function usePlayback(duration: number, fps: number) {
  const [time, set] = useState(0),
    [playing, play] = useState(false),
    [speed, rate] = useState(1)
  useEffect(() => {
    set((t) => Math.min(t, duration))
  }, [duration])
  useEffect(() => {
    if (!playing) return
    let previous = performance.now(),
      id = 0
    function advance(now: number) {
      const elapsed = Math.max(0, ((now - previous) * speed) / 1000)
      previous = now
      set((t) => Math.min(duration, t + elapsed))
      id = requestAnimationFrame(advance)
    }
    id = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(id)
  }, [duration, playing, speed])
  useEffect(() => {
    if (time >= duration) play(false)
  }, [duration, time])
  function seek(t: number) {
    play(false)
    set(Math.min(duration, Math.max(0, t)))
  }
  function toggle() {
    if (time >= duration) set(0)
    play(!playing)
  }
  return {
    time,
    playing,
    speed,
    rate,
    toggle,
    stop: () => play(false),
    seek,
    step: (direction: number) => seek(time + direction / fps),
  }
}
interface Props {
  clock: ReturnType<typeof usePlayback>
  current: Project
  focus: boolean
  change: (patch: Partial<Project>) => void
}
export default function Timeline({ clock, current, change, focus }: Props) {
  const { time, playing, step, speed, toggle, seek, rate } = clock
  const { duration, keys } = current
  const [zoom, scale] = useState(1)
  const scroller = useRef<HTMLDivElement>(null)
  const position = (100 * time) / duration
  const atKey = keys.find((k) => Math.abs(time - k.time) < 0.0001)
  const count = Math.min(60, Math.max(5, Math.ceil(duration * zoom)))
  useEffect(() => {
    const el = scroller.current
    if (!el || !playing) return
    const x = (el.scrollWidth * position) / 100
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth) el.scrollLeft = x
  }, [position, playing])
  return (
    <section className="timeline" aria-label="Timeline">
      <div className="transport">
        <button className="icon" title="Restart" aria-label="Restart" onClick={() => seek(0)}>
          <RotateCcw />
        </button>
        <button className="icon" title="Previous frame" aria-label="Previous frame" onClick={() => step(-1)}>
          <StepBack />
        </button>
        <button
          className="icon run"
          title="Play / pause (Space)"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={toggle}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button className="icon" title="Next frame" aria-label="Next frame" onClick={() => step(1)}>
          <StepForward />
        </button>
        <output>
          {time.toFixed(2)} <span>/ {duration.toFixed(2)} s</span>
        </output>
        <select aria-label="Playback speed" value={speed} onChange={(e) => rate(Number(e.target.value))}>
          {[0.25, 0.5, 1, 1.5, 2, 4].map((v) => (
            <option value={v} key={v}>
              {v}×
            </option>
          ))}
        </select>
        {!focus && (
          <>
            <span className="spacer" />
            <label>
              Duration{' '}
              <input
                type="number"
                aria-label="Duration (s)"
                min=".1"
                max="120"
                step=".1"
                key={duration}
                defaultValue={duration}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
                onBlur={(e) => {
                  if (e.target.valueAsNumber !== duration) change({ duration: e.target.valueAsNumber })
                  e.target.value = String(duration)
                }}
              />{' '}
              s
            </label>
            <button
              className="key-btn"
              aria-label={atKey ? 'Remove keyframe' : 'Add keyframe'}
              title="Keyframe camera, annotation, labels, appearance and manual transforms"
              onClick={() => {
                clock.stop()
                change({ keys: atKey ? keys.filter((k) => k !== atKey) : upsertKey(current, time) })
              }}
            >
              {atKey ? <DiamondMinus /> : <DiamondPlus />}
              {atKey ? 'Remove key' : 'Add key'}
            </button>
            <button
              aria-label="Zoom timeline out"
              className="icon"
              disabled={zoom <= 1}
              onClick={() => scale(zoom - 1)}
            >
              <Minus />
            </button>
            <button
              aria-label="Zoom timeline in"
              className="icon"
              disabled={zoom >= 6}
              onClick={() => scale(zoom + 1)}
            >
              <Plus />
            </button>
          </>
        )}
      </div>
      <div ref={scroller} className="timeline-scroll">
        <div className="ruler" style={{ width: zoom * 100 + '%' }}>
          {!focus && (
            <div className="ticks">
              {Array.from({ length: count + 1 }, (_, i) => (
                <span key={i}>{Number(((i * duration) / count).toFixed(2))}s</span>
              ))}
            </div>
          )}
          <input
            type="range"
            min={0}
            max={duration}
            step="any"
            aria-label="Playhead"
            value={time}
            onChange={(e) => seek(e.target.valueAsNumber)}
          />
          {!focus && (
            <div className="track">
              <i style={{ left: position + '%' }} />
              {keys.map((k) => (
                <button
                  key={k.time}
                  title={'Jump to ' + k.time.toFixed(2) + ' s'}
                  aria-label={'Keyframe at ' + k.time.toFixed(2) + ' s'}
                  style={{ left: (100 * k.time) / duration + '%' }}
                  onClick={() => seek(k.time)}
                >
                  <Diamond size={14} fill="currentColor" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
