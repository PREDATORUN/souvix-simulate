import { memo, useId } from 'react'
import './art.css'

// These illustrations are decorative. Keep their lighting, geometry and motion
// independent of the projects, their solver coordinates and the preview clock.
const paints = {
  blue: ['#ebfcff', '#8adeff', '#3981fb', '#2431a2', '#6678eb'],
  red: ['#fff1d5', '#ffae74', '#ff5637', '#bb2450', '#eb6281'],
  pink: ['#fff4ea', '#ffb4da', '#fa72ab', '#af3379', '#ee8bd5'],
  gold: ['#ffffdf', '#ffdf79', '#ffae20', '#dc6129', '#ffae7a'],
  violet: ['#fff9ff', '#ccb6ff', '#9662fe', '#5625bc', '#936bfa'],
  white: ['#fff', '#fffcf2', '#d7e0ff', '#8a97c5', '#dfe9ff'],
  mint: ['#f3fffa', '#75fff2', '#26ccc4', '#11659b', '#65cbef'],
}
type Color = keyof typeof paints
type Ink = { name: (key: string) => string; fill: (key: string) => string }
const steps = (n: number) => Array.from({ length: n }, (_, i) => i)

function Balls({ name, colors }: Ink & { colors: Color[] }) {
  return (
    <defs>
      {colors.map((c) => (
        <radialGradient key={c} id={name(c)} cx=".32" cy=".24" r=".8">
          {paints[c].map((color, i) => (
            <stop key={i} offset={[0, 0.29, 0.62, 0.9, 1][i]} stopColor={color} />
          ))}
        </radialGradient>
      ))}
    </defs>
  )
}

function Ball({ x, y, r, paint }: { x: number; y: number; r: number; paint: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 20})`}>
      <circle r="20" fill={paint} />
      <ellipse cx="-8" cy="-12" rx="6" ry="2.6" transform="rotate(-34 -8 -12)" fill="white" opacity=".72" />
      <path d="M-18 2Q-16 15-4 18Q-15 13-18 2" fill="white" opacity=".5" />
    </g>
  )
}

function Glint({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <path
        className="sim-glint"
        d="M0 -1Q.08 -.08 .85 0Q.08 .08 0 1Q-.08 .08 -.85 0Q-.08 -.08 0 -1"
        fill="white"
      />
    </g>
  )
}

function Saturn(ink: Ink) {
  const { name, fill } = ink
  // Each half-ring is an annular section projected at the equator's tilt.
  const band = (a: number, b: number) =>
    `M${-a} 0A${a} ${a * 0.29} 0 0 0 ${a} 0H${b}A${b} ${b * 0.29} 0 0 1 ${-b} 0Z`
  const rings = (
    <g>
      <path d={band(151, 99)} fill={fill('ring')} />
      <path d={band(151, 148)} fill="#fff" />
      <path d={band(145, 140)} fill="#ffcf72" />
      <path d={band(133, 128)} fill="#d79336" opacity=".7" />
      <path d={band(117, 109)} fill="#f6c271" />
      <path d={band(104, 99)} fill="white" />
    </g>
  )
  return (
    <>
      <Balls {...ink} colors={['blue', 'pink', 'gold']} />
      <defs>
        <clipPath id={name('disk')}>
          <circle r="85" />
        </clipPath>
        <linearGradient id={name('ring')} x2="1" y2=".16">
          <stop stopColor="#ffcb93" />
          <stop offset=".23" stopColor="#fff7dc" />
          <stop offset=".55" stopColor="#fff" />
          <stop offset=".85" stopColor="#ffe1a2" />
          <stop offset="1" stopColor="#fffaf0" />
        </linearGradient>
        <linearGradient id={name('gas')} x2="0" y2="1">
          <stop stopColor="#fff4bb" />
          <stop offset=".32" stopColor="#ffc36f" />
          <stop offset=".72" stopColor="#ff9358" />
          <stop offset="1" stopColor="#ff7c85" />
        </linearGradient>
        <radialGradient id={name('sky')} cx=".38" cy=".18" r=".84">
          <stop stopColor="#fffbdc" stopOpacity=".78" />
          <stop offset=".49" stopColor="#fff7e8" stopOpacity="0" />
          <stop offset=".87" stopColor="#912752" stopOpacity=".48" />
          <stop offset="1" stopColor="#e598ec" stopOpacity=".7" />
        </radialGradient>
      </defs>
      <ellipse
        cx="160"
        cy="116"
        rx="163"
        ry="62"
        transform="rotate(19 160 116)"
        stroke="#fff"
        strokeWidth="1.5"
        strokeDasharray="2 6"
        strokeLinecap="round"
        opacity=".9"
        fill="none"
      />
      <g className="sim-float">
        <g transform="translate(160 115) rotate(-23)">
          <g transform="scale(1 -1)">{rings}</g>
          <g clipPath={fill('disk')}>
            <circle r="85" fill={fill('gas')} />
            {[-79, -72, -61, -55, -39, -25, -20, -9, 9, 27, 38, 47, 55, 68].map((y, i) => {
              const w = Math.sqrt(85 ** 2 - y ** 2) + 8
              return (
                <path
                  key={y}
                  d={`M${-w} ${y} A${w} ${w * 0.29} 0 0 0 ${w} ${y}`}
                  fill="none"
                  stroke={['#ef824e', '#fff0b1', '#fff7da', '#ee6b52'][i % 4]}
                  opacity=".58"
                  strokeWidth={[5, 3, 9, 2, 14, 2, 3, 8, 10, 7, 4, 9, 2, 8][i]}
                />
              )
            })}
            <path d="M-88 16Q-48 53 88 41V30Q-62 30-88 10Z" fill="#a34349" opacity=".4" />
            <circle r="85" fill={fill('sky')} />
          </g>
          <path d={band(151, 100)} transform="translate(0 4)" fill="#a66b77" />
          {rings}
        </g>
      </g>
      <Ball x={45} y={56} r={17} paint={fill('blue')} />
      <Ball x={273} y={173} r={14} paint={fill('pink')} />
      <Ball x={238} y={26} r={7} paint={fill('gold')} />
      <Glint x={67} y={21} r={9} />
      <Glint x={287} y={112} r={13} />
      <Glint x={83} y={199} r={12} />
      <Glint x={248} y={210} r={6} />
      <g fill="white">
        <circle cx="22" cy="127" r="2.5" />
        <circle cx="103" cy="28" r="3" />
        <circle cx="293" cy="36" r="2" />
      </g>
    </>
  )
}

function Pendulum(ink: Ink) {
  const { name, fill } = ink
  return (
    <>
      <Balls {...ink} colors={['red', 'gold']} />
      <defs>
        <linearGradient id={name('rod')}>
          <stop stopColor="#31304b" />
          <stop offset=".32" stopColor="#8f9ec6" />
          <stop offset=".46" stopColor="#fff" />
          <stop offset=".62" stopColor="#757fa6" />
          <stop offset="1" stopColor="#312451" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="210" rx="118" ry="14" fill={fill('shadow')} />
      <path
        fill="none"
        d="M44 118A146 146 0 0 0 276 118"
        stroke="#34487c"
        strokeDasharray="2 8"
        strokeWidth="2.7"
        strokeLinecap="round"
      />
      <g opacity=".4" stroke="#fff" strokeWidth="2" strokeDasharray="5 4">
        <path d="M44 118L160 29V175" fill="none" />
        <circle cx="44" cy="118" r="29" fill="#fff" fillOpacity=".45" />
        <circle cx="160" cy="175" r="29" fill="#fff" fillOpacity=".45" />
      </g>
      <g transform="translate(160 29)">
        <g className="sim-bob">
          <rect x="-3.5" y="0" width="7" height="121" rx="3" fill={fill('rod')} />
          <rect x="-9" y="111" width="18" height="14" rx="3" fill={fill('rod')} />
          <Ball x={0} y={146} r={31} paint={fill('red')} />
        </g>
        <rect x="-45" y="-13" width="90" height="20" rx="9" fill="#36426b" />
        <rect x="-45" y="-17" width="90" height="17" rx="8" fill="#5b678b" />
        <rect x="-41" y="-16" width="82" height="3" rx="1.5" fill="#a5b4d3" />
        <circle r="15" fill="#283459" />
        <Ball x={0} y={0} r={11} paint={fill('gold')} />
      </g>
      <Glint x={72} y={65} r={13} />
      <Glint x={267} y={46} r={8} />
    </>
  )
}

function Projectile(ink: Ink) {
  const { fill, name } = ink
  return (
    <>
      <Balls {...ink} colors={['blue']} />
      <defs>
        <linearGradient id={name('pad')}>
          <stop stopColor="#e75735" />
          <stop offset=".22" stopColor="#ff9c6f" />
          <stop offset=".76" stopColor="#d94326" />
          <stop offset="1" stopColor="#c44235" />
        </linearGradient>
      </defs>
      <ellipse cx="159" cy="204" rx="156" ry="16" fill={fill('shadow')} />
      {[42, 278].map((x) => (
        <g key={x} transform={`translate(${x} 188)`}>
          <path d="M-39 0v9a39 11 0 0 0 78 0V0Z" fill={fill('pad')} />
          <ellipse rx="39" ry="11" fill="#fff8e6" />
          <ellipse rx="29" ry="8" fill="#ff704c" />
          <ellipse rx="19" ry="5.5" fill="#fff8e6" />
          <ellipse rx="10" ry="2.75" fill="#ff704c" />
        </g>
      ))}
      <path
        d="M42 186 Q160 -99 278 186"
        fill="none"
        stroke="#473453"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="3 9"
      />
      <g className="sim-throw">
        <Ball x={160} y={44} r={31} paint={fill('blue')} />
        <path d="M137 64Q168 76 185 27Q175 75 144 70Z" fill="white" />
        <path d="M139 67Q167 88 188 32Q172 84 146 72Z" fill="#ffdd67" />
      </g>
      <Glint x={54} y={63} r={11} />
      <Glint x={238} y={32} r={9} />
    </>
  )
}

function Prism({ name, fill }: Ink) {
  const spectrum = ['#ff4a6a', '#ff9135', '#ffe35e', '#50dc83', '#459cff', '#7958df']
  return (
    <>
      <defs>
        <linearGradient id={name('glass')} x1=".15" y1="0" x2=".82" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".47" stopColor="#e8fbff" stopOpacity=".72" />
          <stop offset=".69" stopColor="#acecff" stopOpacity=".72" />
          <stop offset=".91" stopColor="#829cf6" />
          <stop offset="1" stopColor="#a08bc6" />
        </linearGradient>
        <linearGradient id={name('edge')} x1=".1" y1=".07" x2=".74" y2=".88">
          <stop stopColor="#fff" />
          <stop offset=".26" stopColor="#87bbff" />
          <stop offset=".53" stopColor="#8268e1" />
          <stop offset=".67" stopColor="#effaff" />
          <stop offset="1" stopColor="#5565b6" />
        </linearGradient>
      </defs>
      <ellipse cx="155" cy="192" rx="135" ry="20" fill={fill('shadow')} />
      <g stroke="white" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M45 182L79 166L172 12L138 28Z" fill="white" opacity=".68" />
        <path d="M138 28L172 12L265 166L231 182Z" fill={fill('edge')} />
        <path d="M45 182L79 166H265L231 182Z" fill="#7880dc" />
        <path d="M45 182L138 28L231 182Z" fill={fill('glass')} />
      </g>
      <path d="M138 33L217 169L193 163Z" fill="white" opacity=".58" />
      <path d="M53 176L134 40L78 162Z" fill="white" opacity=".65" />
      <path d="M5 131L97 101" stroke="#6798db" strokeWidth="19" opacity=".26" />
      <path d="M5 131L97 101" stroke="white" strokeWidth="12" />
      {spectrum.map((color, i) => (
        <path
          key={color}
          d={`M95 95L${175 + 3 * i} ${89 + 5 * i}L318 ${105 + 14 * i}V${119 + 14 * i}L${178 + 3 * i} ${94 + 5 * i}L95 107Z`}
          fill={color}
        />
      ))}
      <path d="M95 95L174 89L190 119L95 107Z" fill="white" opacity=".64" />
      <Glint x={96} y={100} r={21} />
      <Glint x={183} y={104} r={13} />
      <Glint x={214} y={35} r={9} />
      <Glint x={64} y={43} r={7} />
    </>
  )
}

function Orbit(ink: Ink) {
  const { name, fill } = ink
  return (
    <>
      <Balls {...ink} colors={['red', 'white', 'gold']} />
      <defs>
        <clipPath id={name('planet')}>
          <circle r="77" />
        </clipPath>
      </defs>
      <g transform="translate(160 115) rotate(-24)">
        <ellipse rx="149" ry="49" fill="none" stroke="#625da3" strokeDasharray="4 6" strokeWidth="2" />
        <g clipPath={fill('planet')}>
          <circle r="77" fill={fill('red')} />
          {[
            [26, 6, 22],
            [-42, -30, 14],
            [-38, 31, 9],
            [21, -62, 8],
            [13, 62, 14],
            [-65, 3, 5],
            [57, -25, 6],
          ].map(([x, y, r]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <ellipse rx={r} ry={r * 0.68} cy="2" fill="#ffb48a" opacity=".66" />
              <ellipse rx={r} ry={r * 0.68} fill="#ad3e29" opacity=".55" />
            </g>
          ))}
        </g>
        <path d="M-149 0A149 49 0 0 0 149 0" fill="none" stroke="white" strokeWidth="2.5" />
        <g transform="translate(119 30) rotate(46)">
          <g className="sim-float">
            <path d="M-38 0H38" stroke="#37426c" strokeWidth="6" />
            {[-52, 19].map((x) => (
              <g key={x} transform={`translate(${x} -13)`}>
                <rect width="33" height="26" rx="2" fill="#252865" stroke="white" strokeWidth="2" />
                <path d="M0 13H33M11 0V26M22 0V26" stroke="#91c7ff" strokeWidth="2" />
              </g>
            ))}
            <path d="M-12 -12L-8 -22H16L12 -12Z" fill="#fff" />
            <path d="M12 12L16 2V-22L12 -12Z" fill="#6471b2" />
            <rect x="-12" y="-12" width="24" height="24" rx="2" fill={fill('white')} />
            <circle r="7" fill={fill('gold')} />
          </g>
        </g>
      </g>
      <Glint x={58} y={55} r={14} />
      <Glint x={232} y={209} r={10} />
    </>
  )
}

function Atom(ink: Ink) {
  const { fill } = ink
  const angles = [-27, 33, 93]
  return (
    <>
      <Balls {...ink} colors={['red', 'blue', 'gold', 'mint']} />
      <g transform="translate(160 115)">
        {angles.map((a) => (
          <ellipse
            key={a}
            rx="111"
            ry="43"
            transform={`rotate(${a})`}
            fill="none"
            stroke="#493baa"
            strokeWidth="5"
          />
        ))}
        <Ball x={17} y={-21} r={21} paint={fill('blue')} />
        <Ball x={-17} y={-16} r={21} paint={fill('red')} />
        <Ball x={-17} y={21} r={21} paint={fill('blue')} />
        <Ball x={18} y={17} r={21} paint={fill('red')} />
        <Ball x={0} y={2} r={21} paint={fill('gold')} />
        {angles.map((a, i) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M-111 0A111 43 0 0 0 111 0" fill="none" stroke="white" strokeWidth="5" />
            <Ball x={i === 1 ? -97 : 97} y={21} r={14} paint={fill('mint')} />
          </g>
        ))}
      </g>
      <Glint x={59} y={23} r={12} />
      <Glint x={285} y={90} r={7} />
    </>
  )
}

function Wave(ink: Ink) {
  const { fill } = ink
  return (
    <>
      <Balls {...ink} colors={['blue', 'violet', 'red']} />
      <path d="M8 115H312" stroke="#654577" strokeOpacity=".7" strokeWidth="2" strokeDasharray="3 5" />
      <ellipse cx="160" cy="203" rx="151" ry="14" fill={fill('shadow')} />
      {steps(25).map((i) => {
        const phase = i / 16
        const dy = 65 * Math.sin(phase * 2 * Math.PI)
        return (
          <g key={i} transform={`translate(${16 + i * 12} 115)`}>
            <g
              className="sim-wave"
              style={{ animationDelay: `-${(phase + 0.75) * 4}s` }}
              transform={`translate(0 ${dy})`}
            >
              <Ball x={0} y={0} r={11} paint={fill(i === 12 ? 'red' : i % 2 ? 'blue' : 'violet')} />
            </g>
          </g>
        )
      })}
      <Glint x={37} y={63} r={12} />
      <Glint x={261} y={35} r={8} />
    </>
  )
}

function Spring(ink: Ink) {
  const { name, fill } = ink
  return (
    <>
      <Balls {...ink} colors={['gold', 'white']} />
      <defs>
        <linearGradient id={name('metal')}>
          <stop stopColor="#393986" />
          <stop offset=".25" stopColor="#8794e5" />
          <stop offset=".35" stopColor="#eee7fc" />
          <stop offset=".54" stopColor="#a4a5f2" />
          <stop offset=".87" stopColor="#3a347b" />
          <stop offset="1" stopColor="#6c63ae" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="213" rx="99" ry="11" fill={fill('shadow')} />
      <g transform="translate(160 21)">
        <rect x="-82" y="-8" width="164" height="17" fill={fill('white')} rx="8" />
        <g className="sim-coil" strokeWidth="11" strokeLinecap="round" fill="none">
          {steps(6).map((i) => (
            <path
              key={i}
              d={`M40 ${i * 19 + 14}C40 ${i * 19 + 5} -40 ${i * 19 + 3} -40 ${i * 19 + 19}`}
              stroke="#424584"
            />
          ))}
          <path d="M0 0Q40 -2 40 14M-40 114Q-40 124 0 127V138" stroke={fill('metal')} />
          {steps(5).map((i) => (
            <path
              key={i}
              d={`M-40 ${i * 19 + 19}C-40 ${i * 19 + 33} 40 ${i * 19 + 19} 40 ${i * 19 + 33}`}
              stroke={fill('metal')}
            />
          ))}
        </g>
        <g className="sim-mass">
          <Ball x={0} y={149} r={36} paint={fill('gold')} />
        </g>
      </g>
      <Glint x={77} y={128} r={13} />
      <Glint x={251} y={90} r={8} />
    </>
  )
}

function Shapes(ink: Ink) {
  const { fill, name } = ink
  return (
    <>
      <Balls {...ink} colors={['gold', 'violet']} />
      <defs>
        <linearGradient id={name('block')} x2=".8" y2=".85">
          <stop stopColor="#fdffff" />
          <stop offset="1" stopColor="#aebdeb" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="203" rx="141" ry="21" fill={fill('shadow')} />
      <g className="sim-float">
        <g transform="rotate(-11 128 130)" strokeLinejoin="round" strokeWidth="8">
          <path d="M43 74L114 42L188 72L116 108Z" fill="white" stroke="white" />
          <path d="M116 108L188 72V154L116 191Z" fill="#8b94cd" stroke="#8b94cd" />
          <path d="M43 74L116 108V191L43 154Z" fill={fill('block')} stroke="#d6dff9" />
        </g>
        <g transform="translate(218 65) rotate(31)" fill="none" strokeWidth="27">
          <ellipse rx="42" ry="56" stroke="#5628aa" transform="translate(4 5)" />
          <ellipse rx="42" ry="56" stroke={fill('violet')} />
          <path
            d="M-37 -26Q-28 -49 -11 -53"
            stroke="white"
            strokeWidth="4"
            strokeLinecap="round"
            opacity=".7"
          />
        </g>
        <Ball x={205} y={153} r={54} paint={fill('gold')} />
      </g>
    </>
  )
}

function Folder({ fill, name }: Ink) {
  return (
    <>
      <defs>
        <linearGradient id={name('front')} x1=".36" y1="0" x2=".58" y2="1">
          <stop stopColor="#fff5a7" />
          <stop offset=".32" stopColor="#ffdb58" />
          <stop offset="1" stopColor="#ff9d17" />
        </linearGradient>
      </defs>
      <ellipse cx="160" cy="203" rx="127" ry="20" fill={fill('shadow')} />
      <g transform="rotate(-8 159 114)">
        <path
          d="M37 55Q37 39 53 39H108Q116 39 123 47L136 62H236Q251 62 251 76V180Q251 197 233 197H60Q43 197 43 181Z"
          fill="#e27617"
        />
        <path
          d="M37 55Q37 39 53 39H108Q116 39 123 47L136 62H236L237 67H134L119 51Q114 45 108 45H53Q42 45 37 55Z"
          fill="#ffc85e"
        />
        <g className="sim-paper">
          <rect x="71" y="55" width="161" height="122" fill="#cac9ff" transform="rotate(-6 71 93)" rx="11" />
          <rect x="87" y="49" width="162" height="124" fill="#fff" transform="rotate(8 87 93)" rx="11" />
          <path d="M105 69L187 80" stroke="#a4b3da" strokeWidth="8" strokeLinecap="round" />
        </g>
        <path
          d="M45 182L70 102Q73 92 86 92H268Q283 92 280 106L255 186Q252 200 234 200H61Q46 200 45 182Z"
          fill="#e27617"
        />
        <path
          d="M45 182L71 99Q74 88 87 88H270Q285 88 281 101L256 181Q253 194 236 194H61Q46 194 45 182Z"
          fill={fill('front')}
        />
        <path d="M48 179L75 99Q77 93 87 93H270Q278 93 280 99" fill="none" stroke="#fffadc" strokeWidth="4" />
      </g>
    </>
  )
}

const art: Record<string, (ink: Ink) => React.JSX.Element> = {
  saturn: Saturn,
  pendulum: Pendulum,
  prism: Prism,
  orbit: Orbit,
  projectile: Projectile,
  atom: Atom,
  wave: Wave,
  spring: Spring,
  shapes: Shapes,
  folder: Folder,
}
export default memo(function Art({ kind }: { kind: string }) {
  // Scope paint servers per card, including when several cards show one model.
  const id = useId()
  const name = (key: string) => `${id}-${key}`
  const fill = (key: string) => `url(#${name(key)})`
  const Illustration = Object.hasOwn(art, kind) ? art[kind] : Atom
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="sim-art"
      width="100%"
      height="100%"
      viewBox="0 0 320 230"
    >
      <defs>
        <radialGradient id={name('shadow')}>
          <stop stopColor="#22206a" stopOpacity=".35" />
          <stop offset="1" stopColor="#22206a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <Illustration name={name} fill={fill} />
    </svg>
  )
})
