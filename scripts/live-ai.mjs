import { compilePrompt } from '../src/studio/compiler.ts'
import assert from 'node:assert/strict'
import { listModels, serverPlanner } from '../src/studio/inference.ts'
import { interpret } from '../src/studio/planner-provider.ts'
import { frameAt } from '../src/studio/project.ts'

const config = {
  kind: process.env.AI_RUNTIME ?? 'llama',
  address: process.env.AI_URL ?? 'http://127.0.0.1:11435',
  focused: true,
}
const names = await listModels(config, AbortSignal.timeout(8000))
config.model = process.env.AI_MODEL ?? names[0]
assert(names.includes(config.model))
console.log('Running live test with', config.model)
const provider = serverPlanner(config)
const created = await interpret('Show me how a pendulum swings with a length of 3 m.', { provider })
console.log('Creation', created.source, created.project?.scene?.parameters, created.reason)
assert.equal(created.source, 'AI')
assert.equal(created.project.scene.model, 'pendulum')
assert.equal(created.project.scene.parameters.length, 3)
const project = created.project
const result = await interpret('Set the length to 1.7 m', { project, provider })
console.log('Edit', result.source, result.project?.scene?.parameters, result.reason)
assert.equal(result.source, 'AI')
assert.equal(result.project.scene.parameters.length, 1.7)
assert.equal(result.project.scene.id, project.scene.id)
assert.equal(project.scene.parameters.length, 3)
const period = (p) => frameAt(p, 1).metrics.find((m) => m.key === 'period').value
assert(Math.abs(period(project) / period(result.project) - Math.sqrt(3 / 1.7)) < 1e-5)
console.log('Solver periods (seconds)', period(project), period(result.project))

async function infer(prompt, project, focused = true) {
  const result = await interpret(prompt, { project, provider: serverPlanner({ ...config, focused }) })
  assert.equal(result.source, 'AI', prompt + ' · ' + result.reason)
  console.log(result.source, prompt)
  return result
}
const swing = await infer('A playground swing hangs from ropes 2.4 metres long. Show the oscillations.')
assert.equal(swing.project.scene.model, 'pendulum')
assert.equal(swing.project.scene.parameters.length, 2.4)
assert.equal(swing.project.scene.parameters.angle, 35)
const fall = await infer('I release a tennis ball from a 12 m balcony. Ignore air.')
assert.equal(fall.project.scene.model, 'free-fall')
assert.equal(fall.project.scene.parameters.height, 12)
const explanation = await infer('Explain what keeps bringing the bob back to the center.', project, false)
assert.match(explanation.answer, /component of gravity/)
assert.equal(explanation.project, undefined)
const spring = await infer(
  'Could you change the mass to 4 kg and enable the graph?',
  compilePrompt('Spring oscillator'),
  false,
)
assert.equal(spring.project.scene.parameters.mass, 4)
assert.equal(spring.project.show.graph, true)
const structure = await infer(
  'Build a red roof using a cone on a yellow cylindrical tower.',
  undefined,
  false,
)
const cone = structure.project.objects.find((o) => o.name === 'red cone')
const tower = structure.project.objects.find((o) => o.name === 'yellow cylinder')
assert.ok(cone && tower)
assert.ok(cone.position[1] > tower.position[1])
assert.ok(Math.abs(cone.position[1] - cone.scale[1] / 2 - tower.position[1] - tower.scale[1] / 2) < 1e-8)
console.log('Live experiment, parameter edit, analysis and spatial composition passed.')
