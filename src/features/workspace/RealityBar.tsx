import { useState } from 'react'
import { ArrowUp, ImagePlus, Mic, Sparkles } from 'lucide-react'
import './reality-bar.css'

export function RealityBar({ onCompile }: { onCompile: (text: string) => boolean }) {
  const [text, setText] = useState('')
  return (
    <form className="reality-bar" aria-label="Reality Compiler" onSubmit={event => {
      event.preventDefault()
      if (text.trim() && onCompile(text)) setText('')
    }}>
      <Sparkles size={19} aria-hidden="true" />
      <input type="text" aria-label="Describe a scene or an edit" placeholder="Describe a scene or an edit…"
        title="Try “A bedroom with a bed and a desk” or “Make the desk blue”"
        value={text} maxLength={2000} autoComplete="off" onChange={event => setText(event.target.value)} />
      <button type="button" disabled title="Attach a photo (coming soon)" aria-label="Attach a photo (coming soon)">
        <ImagePlus size={18} />
      </button>
      <button type="button" disabled title="Microphone (coming soon)" aria-label="Microphone (coming soon)">
        <Mic size={18} />
      </button>
      <button type="submit" title="Compile" aria-label="Compile" disabled={!text.trim()}>
        <ArrowUp size={19} />
      </button>
    </form>
  )
}
