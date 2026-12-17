import './atmosphere.css'

export function Atmosphere() {
  return (
    <div className="landscape" aria-hidden="true">
      <div className="sun" />
      <svg viewBox="0 0 1440 340" preserveAspectRatio="none">
        <g fill="#fff" opacity=".75">
          <path d="M276 84q4-17 26-16c12-32 61-32 73 1q22-3 29 15Z" />
          <path d="M929 108q4-13 23-12c12-29 53-29 65 1q28-3 29 11Z" />
          <path d="M566 52q3-9 15-8c11-17 31-17 39 0q13-1 19 8Z" />
        </g>
        <path fill="#d5d5ff" d="M0 130Q180 66 310 156T642 167T911 153T1260 146T1440 127V340H0Z" />
        <path fill="#c4c3f6" d="M0 178Q230 212 393 158T765 184T1083 156T1440 165V340H0Z" />
        <path fill="#ebe5ff" d="M0 172Q209 114 484 200T1005 194T1440 200V340H0Z" />
      </svg>
    </div>
  )
}
