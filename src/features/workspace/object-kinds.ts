import { Box, Circle, Cylinder, Grid2X2 } from 'lucide-react'
import type { GeometryType } from '../../core/scene'

export const objectKinds = {
  plane: { label: 'Plane', Icon: Grid2X2 },
  cube: { label: 'Cube', Icon: Box },
  sphere: { label: 'Sphere', Icon: Circle },
  cylinder: { label: 'Cylinder', Icon: Cylinder },
} satisfies Record<GeometryType, { label: string; Icon: typeof Box }>
