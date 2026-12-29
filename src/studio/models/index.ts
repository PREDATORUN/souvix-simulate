import { engineering } from './engineering'
import { integrators } from './integrators'
import { translation } from './translation'
import { dynamics } from './dynamics'
import { fields } from './fields'
import { mathematics } from './mathematics'
export const models = [...translation, ...dynamics, ...fields, ...mathematics, ...engineering, ...integrators]
