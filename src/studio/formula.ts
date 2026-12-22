import type { V } from './types'

// Bounded expression parser. Only scalar arithmetic and explicitly listed
// mathematical functions are accepted. There is no JavaScript evaluation.
type Expression = (x: number, z: number) => number
const functions: Record<string, (n:number)=>number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs,
  exp: Math.exp, log: Math.log,
}
export function parseFormula(source: string): Expression {
  if (source.length > 160) throw Error('Use a mathematical expression under 160 characters.')
  const normalized = source.toLowerCase().replace(/\s+/g,'').replaceAll('²','^2').replaceAll('³','^3').replaceAll('−','-').replaceAll('π','pi')
  const tokens = normalized.match(/\d+(?:\.\d+)?|\.\d+|[a-z]+|[+*/^()-]/g) ?? []
  if (tokens.join('')!==normalized || tokens.length>100) throw Error('Use numbers, x, z, pi, arithmetic and sin/cos/tan/sqrt/abs/exp/log.')
  let i=0,depth=0
  const take = (s: string) => tokens[i]===s ? (i++,true) : false
  function atom(): Expression {
    if (++depth>16) throw Error('Mathematical expression nesting exceeds 16 levels.')
    try {
      if(take('(')){const a=expression();if(!take(')'))throw Error('Missing closing parenthesis.');return a}
      const t=tokens[i++]
      if(t==='x')return x=>x
      if(t==='z')return (_,z)=>z
      if(t==='pi')return ()=>Math.PI
      if(t && /^\d|^\./.test(t)){const n=Number(t);return ()=>n}
      if(t && Object.hasOwn(functions,t)){
        if(!take('('))throw Error('Use parentheses around function arguments.')
        const f=functions[t],a=expression()
        if(!take(')'))throw Error('Missing closing parenthesis.')
        return (x,z)=>f(a(x,z))
      }
      throw Error('Unknown mathematical term: '+(t??'end of expression'))
    } finally {depth--}
  }
  function power():Expression {
    const left=atom()
    if(take('^')){const right=unary();return (x,z)=>left(x,z)**right(x,z)}
    return left
  }
  function unary():Expression{
    if(take('+'))return unary()
    if(take('-')){const a=unary();return (x,z)=>-a(x,z)}
    return power()
  }
  function term():Expression{
    let left=unary()
    while(tokens[i]==='*'||tokens[i]==='/'){
      const op=tokens[i++],a=left,b=unary()
      left=op==='*'?(x,z)=>a(x,z)*b(x,z):(x,z)=>a(x,z)/b(x,z)
    }
    return left
  }
  function expression():Expression{
    let left=term()
    while(tokens[i]==='+'||tokens[i]==='-'){
      const op=tokens[i++],a=left,b=term()
      left=op==='+'?(x,z)=>a(x,z)+b(x,z):(x,z)=>a(x,z)-b(x,z)
    }
    return left
  }
  const result=expression()
  if(i!==tokens.length)throw Error('Use explicit multiplication and parentheses in the expression.')
  return (x,z)=>{
    const y=result(x,z)
    if(!Number.isFinite(y)||Math.abs(y)>100)throw Error('Expression is undefined or outside the supported range on the sampled domain.')
    return y
  }
}
export function sampleSurface(source:string, size=33){
  const f=parseFormula(source)
  const points:V[]=Array.from({length:size*size},(_,i)=>{
    const x=(i%size)/(size-1)*4-2,z=Math.floor(i/size)/(size-1)*4-2
    return [x,f(x,z),z]
  })
  return {points,section:Array.from({length:65},(_,i):V=>{const x=i/16-2;return [x,f(x,0),0]})}
}
