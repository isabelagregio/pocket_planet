import {
  BoxGeometry, BufferAttribute, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry,
  Euler, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, TubeGeometry,
  Quaternion, Vector3, type BufferGeometry, type Object3D,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { elevation, front, landscapeNoise, randomSource, riverSamples } from './terrain'
import type { Stage } from '../domain/world'

const up = new Vector3(0, 1, 0)
const cube = new BoxGeometry(1, 1, 1)
const rock = new IcosahedronGeometry(1, 0)
const crown = new IcosahedronGeometry(1, 1)
const pine = new ConeGeometry(1, 1, 7)
const post = new CylinderGeometry(0.75, 1, 1, 7)
const disc = new CylinderGeometry(1, 1, 1, 14)
const roof = new CylinderGeometry(1, 1, 1, 3, 1, false, 0, Math.PI * 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2)
const ball = new DodecahedronGeometry(1, 0)
const palettes = {
  broadleaf: ['#478e4a', '#6bb44d', '#8cc759'],
  pine: ['#276957', '#37856b', '#58a277'],
  amber: ['#bc8753', '#dcac63', '#e2cb79'],
  blossom: ['#b95b85', '#e288a0', '#ffc0b2'],
}

export type Landmark = 'forest' | 'river' | 'mill' | 'lighthouse' | 'garden' | 'mountains' | 'wildlife' | 'sprout'
export type Spot = { id: Landmark; normal: Vector3; height: number; size: number }

type Part = { shape: BufferGeometry; tint: string; position: Vector3; scale: Vector3; rotation: Euler }
type Place = { anchor: Vector3; rotation: Quaternion }

function part(shape: BufferGeometry, tint: string, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, yaw = 0): Part {
  return { shape, tint, position: new Vector3(x, y, z), scale: new Vector3(sx, sy, sz), rotation: new Euler(0, yaw, 0) }
}

function location(normal: Vector3, stage: Stage, yaw = 0): Place {
  const rotation = new Quaternion().setFromUnitVectors(up, normal)
  rotation.multiply(new Quaternion().setFromAxisAngle(up, yaw))
  return { anchor: normal.clone().multiplyScalar(elevation(normal, stage)), rotation }
}

function addParts(group: Group, parts: Part[]) {
  for (const entry of parts) {
    const mesh = new Mesh(entry.shape, new MeshStandardMaterial({ color: entry.tint, flatShading: true, roughness: 0.88 }))
    mesh.position.copy(entry.position)
    mesh.scale.copy(entry.scale)
    mesh.rotation.copy(entry.rotation)
    group.add(mesh)
  }
}

class ModelBatch {
  private geometries: BufferGeometry[] = []
  private shadows: BufferGeometry[] = []

  add(place: Place, parts: Part[]) {
    for (const entry of parts) this.geometries.push(this.bake(place, entry))
  }

  shadow(place: Place, size: number) {
    this.shadows.push(this.bake(place, part(disc, '#214840', 0.027, 0.008, -0.016, size, 0.008, size * 0.75)))
  }

  private bake(place: Place, entry: Part) {
    const geometry = entry.shape.index ? entry.shape.toNonIndexed() : entry.shape.clone()
    const position = entry.position.clone().applyQuaternion(place.rotation).add(place.anchor)
    const rotation = place.rotation.clone().multiply(new Quaternion().setFromEuler(entry.rotation))
    geometry.deleteAttribute('uv')
    geometry.scale(entry.scale.x, entry.scale.y, entry.scale.z)
    geometry.applyQuaternion(rotation)
    geometry.translate(position.x, position.y, position.z)
    const color = new Color(entry.tint)
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3)
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    return geometry
  }

  addTo(group: Group) {
    const groups = [
      [this.shadows, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false })],
      [this.geometries, new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 })],
    ] as const
    for (const [parts, material] of groups) {
      if (!parts.length) {
        material.dispose()
        continue
      }
      const geometry = mergeGeometries(parts)
      for (const item of parts) item.dispose()
      group.add(new Mesh(geometry, material))
    }
  }
}

function tree(size: number, type: keyof typeof palettes) {
  const [dark, mid, light] = palettes[type]
  const trunk = part(post, '#765944', 0, size * 0.27, 0, size * 0.11, size * 0.64, size * 0.11)
  if (type === 'pine') {
    return [
      trunk,
      part(pine, dark, 0, size * 0.56, 0, size * 0.49, size * 0.74, size * 0.49),
      part(pine, mid, 0, size * 0.82, 0, size * 0.40, size * 0.70, size * 0.40, 0.45),
      part(pine, light, 0, size * 1.06, 0, size * 0.28, size * 0.62, size * 0.28, 0.2),
    ]
  }
  return [
    trunk,
    part(crown, dark, size * -0.16, size * 0.67, size * 0.03, size * 0.42, size * 0.44, size * 0.42, 0.6),
    part(crown, mid, size * 0.11, size * 0.78, 0, size * 0.46, size * 0.5, size * 0.43, 1.3),
    part(crown, light, size * -0.05, size * 1.04, size * -0.06, size * 0.33, size * 0.34, size * 0.33),
  ]
}

function cabin(size: number, top: string) {
  const s = size
  const wall = '#e8c896'
  return [
    part(cube, '#8b8a69', 0, s * 0.04, 0, s * 1.13, s * 0.1, s * 0.87),
    part(cube, wall, 0, s * 0.34, 0, s, s * 0.64, s * 0.73),
    part(roof, top, 0, s * 0.74, 0, s * 0.72, s * 0.35, s * 0.93, Math.PI / 2),
    part(cube, '#89634c', s * 0.23, s * 0.83, -s * 0.04, s * 0.15, s * 0.39, s * 0.13),
    part(cube, '#7a5840', s * 0.17, s * 0.23, s * 0.374, s * 0.19, s * 0.38, s * 0.03),
    part(cube, '#527578', -s * 0.22, s * 0.40, s * 0.374, s * 0.21, s * 0.22, s * 0.03),
    part(cube, '#f4d896', -s * 0.22, s * 0.40, s * 0.397, s * 0.027, s * 0.20, s * 0.015),
    part(cube, '#658884', s * 0.508, s * 0.40, 0, s * 0.032, s * 0.21, s * 0.25),
    part(cube, '#c5aa7d', s * 0.16, s * 0.07, s * 0.446, s * 0.36, s * 0.09, s * 0.17),
  ]
}

function twist(part: Part, axis: 'x' | 'z', angle: number) {
  part.rotation[axis] = angle
  return part
}

function mountain(height: number, width: number, snow: boolean) {
  return [
    part(pine, '#778b80', 0, height * 0.37, 0, width, height, width, 0.3),
    part(pine, snow ? '#e9e9cc' : '#a9af90', 0, height * 0.72, 0, width * 0.39, height * 0.33, width * 0.39, 0.3),
    part(rock, '#6c8276', width * -0.57, height * 0.1, width * 0.2, width * 0.61, height * 0.33, width * 0.53, 0.4),
  ]
}

function lighthouse(batch: ModelBatch, place: Place, progress: number) {
  const h = 0.1 + 0.38 * progress
  batch.shadow(place, 0.21)
  batch.add(place, [
    part(disc, '#c3b18f', 0, 0.032, 0, 0.155, 0.062, 0.155),
    part(disc, '#d9c7a0', 0, 0.064, 0, 0.116, 0.044, 0.116),
    part(post, '#f5dcaa', 0, 0.06 + h / 2, 0, 0.089, h, 0.089),
    part(post, '#bf644f', 0, h * 0.53 + 0.06, 0, 0.085, h * 0.20, 0.085),
    part(cube, '#715e50', 0, 0.126, 0.086, 0.057, 0.098, 0.026),
    part(disc, '#d28b62', 0, h + 0.065, 0, 0.091, 0.03, 0.091),
    ...(progress >= 0.43 ? [
      part(post, '#ffdc87', 0, h + 0.111, 0, 0.053, 0.071, 0.053),
      part(pine, '#b35b51', 0, h + 0.176, 0, 0.09, 0.088, 0.09),
      part(ball, '#f2c375', 0, h + 0.223, 0, 0.021, 0.021, 0.021),
    ] : []),
  ])
}

function windmill(batch: ModelBatch, place: Place, group: Group) {
  const bladeHub = new Group()
  bladeHub.position.set(0, 0.302, 0.084)
  addParts(bladeHub, [
    part(post, '#b78a5b', 0, 0, 0, 0.029, 0.042, 0.029),
    ...[0, 1, 2, 3].flatMap((index) => {
      const angle = index * Math.PI / 2
      return [
        twist(part(cube, '#d2ab76', -Math.sin(angle) * 0.14, Math.cos(angle) * 0.14, 0, 0.022, 0.255, 0.02), 'z', angle),
        twist(part(cube, '#f6e1ad', -Math.sin(angle) * 0.174, Math.cos(angle) * 0.174, 0.015, 0.057, 0.127, 0.013), 'z', angle),
      ]
    }),
  ])
  const holder = new Group()
  holder.position.copy(place.anchor)
  holder.quaternion.copy(place.rotation)
  holder.add(bladeHub)
  group.add(holder)
  batch.shadow(place, 0.17)
  batch.add(place, [
    part(disc, '#ad9d77', 0, 0.041, 0, 0.108, 0.078, 0.108),
    part(post, '#e8c59b', 0, 0.178, 0, 0.116, 0.31, 0.116),
    part(pine, '#8c5747', 0, 0.39, 0, 0.139, 0.21, 0.139, 0.3),
    part(cube, '#72584c', 0, 0.115, 0.11, 0.054, 0.11, 0.027),
  ])
  return bladeHub
}

function garden(batch: ModelBatch, normal: Vector3, stage: Stage, progress: number) {
  const place = location(normal, stage)
  batch.add(place, [
    part(disc, '#8d9d68', 0, 0.016, 0, 0.147, 0.034, 0.14),
    part(disc, '#f2cc95', 0, 0.04, 0, 0.092, 0.021, 0.087),
    ...tree(0.107 + 0.09 * progress, 'blossom').map((branch) => {
      branch.position.x -= 0.085
      return branch
    }),
  ])
  if (progress >= 0.3) {
    const h = 0.1 + 0.10 * progress
    batch.add(place, [
      part(cube, '#c87568', 0.075, h / 2 + 0.034, 0, 0.026, h, 0.026),
      part(cube, '#c87568', -0.027, h / 2 + 0.034, 0, 0.026, h, 0.026),
      part(cube, '#d08170', 0.024, h + 0.024, 0, 0.151, 0.024, 0.033),
      part(cube, '#795450', 0.024, h + 0.047, 0, 0.17, 0.024, 0.044),
    ])
  }
  if (progress >= 0.72) {
    const other = normal.clone().add(new Vector3(0.08, -0.03, 0.03)).normalize()
    batch.add(location(other, stage), tree(0.16, 'blossom'))
  }
}

function bridge(batch: ModelBatch, stage: Stage) {
  const place = location(front(0.004, -0.051), stage, Math.PI / 2.4)
  const parts: Part[] = []
  for (let i = -4; i <= 4; i++) {
    const rise = 0.042 + (4 - Math.abs(i)) * 0.007
    const x = i * 0.029
    parts.push(part(cube, i % 2 ? '#ca9a68' : '#dfb780', x, rise, 0, 0.026, 0.017, 0.094))
    for (const side of [-1, 1]) {
      parts.push(part(cube, '#8f6049', x, rise + 0.046, side * 0.047, 0.037, 0.014, 0.014))
      if (i % 2 === 0) parts.push(part(cube, '#a77557', x, rise + 0.021, side * 0.047, 0.012, 0.06, 0.013))
    }
  }
  batch.add(place, parts)
}

function flowers(batch: ModelBatch, place: Place, size: number, color: string) {
  batch.add(place, [
    part(post, '#63934d', 0, size * 0.53, 0, size * 0.065, size, size * 0.065),
    part(ball, color, 0, size, 0, size * 0.33, size * 0.23, size * 0.33),
    part(ball, '#ffe4a0', 0, size * 1.17, 0, size * 0.13, size * 0.11, size * 0.13),
  ])
}

function animal(group: Group, normal: Vector3, stage: Stage, tint: string) {
  const holder = new Group()
  const place = location(normal, stage, 0.7)
  holder.position.copy(place.anchor)
  holder.quaternion.copy(place.rotation)
  const figure = new Group()
  addParts(figure, [
    part(crown, tint, 0, 0.063, 0, 0.065, 0.054, 0.098),
    part(crown, tint, 0, 0.084, 0.091, 0.044, 0.046, 0.043),
    part(rock, '#55453e', 0, 0.08, 0.13, 0.017, 0.018, 0.018),
    part(ball, '#f5dfbe', 0, 0.056, -0.102, 0.034, 0.030, 0.043),
    ...[-1, 1].flatMap((side) => [
      part(crown, tint, side * 0.024, 0.142, 0.087, 0.014, 0.052, 0.013),
      part(ball, '#55453e', side * 0.031, 0.105, 0.109, 0.009, 0.009, 0.009),
      part(ball, tint, side * 0.035, 0.02, 0.052, 0.024, 0.017, 0.032),
      part(ball, tint, side * 0.035, 0.02, -0.045, 0.024, 0.017, 0.032),
    ]),
  ])
  holder.add(figure)
  group.add(holder)
  return figure
}

function footsteps(batch: ModelBatch, stage: Stage, points: [number, number][], color = '#cfbc8c') {
  for (const [index, [x, y]] of points.entries()) {
    const place = location(front(x, y), stage, index * 2.4)
    batch.add(place, [part(rock, color, 0, 0.012, 0, 0.053, 0.019, 0.029)])
  }
}

export function makeModels(stage: Stage, lighthouseProgress: number, gardenProgress: number, buds: number) {
  const group = new Group()
  const batch = new ModelBatch()
  const random = randomSource(912)
  const spots: Spot[] = []
  const movers: Object3D[] = []
  let blades: Group | undefined
  const [forest, mill, light, grove, peaks] = [
    front(-0.76, 0.22), front(0.43, 0.75), front(0.645, 0.075), front(-0.52, -0.21), front(-0.19, 0.88),
  ]
  const reserves = [mill, light, grove, peaks, front(0.38, 0.39), front(-0.34, 0.48), front(0.30, -0.07)]
  if (stage === 1) {
    const seed = front(0.12, 0.68)
    batch.add(location(seed, stage), tree(0.23, 'broadleaf'))
    spots.push({ id: 'sprout', normal: seed, height: 0.17, size: 0.21 })
    for (let i = 0; i < 22; i++) {
      const point = front(random() * 1.55 - 0.78, random() * 1.32 - 0.50)
      const size = 0.026 + random() * 0.068
      batch.add(location(point, stage, random() * 5), [
        part(rock, i % 3 ? '#9b9e83' : '#c4b58a', 0, size * 0.30, 0, size, size * 0.6, size * 0.8),
      ])
    }
  } else {
    const clusters = [
      [-0.8, 0.31, 21], [-0.62, 0.64, 13], [-0.29, 0.66, 12], [0.17, 0.84, 12],
      [0.67, 0.51, 19], [0.38, 0.05, 8], [-0.75, -0.04, 10], [-0.23, -0.39, 12],
      [0.77, -0.08, 10], [-0.22, 0.08, 9], [0.83, -0.38, 6],
    ]
    const planted: Vector3[] = []
    for (const [cx, cy, count] of clusters) {
      for (let i = 0; i < count + (stage === 3 ? 5 : 0); i++) {
        const n = front(cx + (random() - 0.5) * 0.27, cy + (random() - 0.5) * 0.26)
        if (reserves.some((anchor) => anchor.distanceToSquared(n) < 0.009) ||
            riverSamples.some((point) => point.distanceToSquared(n) < 0.006) ||
            planted.some((point) => point.distanceToSquared(n) < 0.0028)) continue
        planted.push(n)
        const size = 0.075 + random() ** 1.15 * 0.117
        const variety = random()
        const type = variety > 0.9 ? 'amber' : variety > 0.45 ? 'pine' : 'broadleaf'
        const place = location(n, stage, random() * 6)
        batch.shadow(place, size * 0.61)
        batch.add(place, tree(size, type))
      }
    }
    for (let i = 0; i < 31; i++) {
      const yaw = random() * Math.PI * 2
      const y = -0.42 + random() * 1.38
      const r = Math.sqrt(1 - y * y)
      const hidden = new Vector3(r * Math.cos(yaw), y, -Math.abs(r * Math.sin(yaw)))
      batch.add(location(hidden, stage, yaw), tree(0.09 + random() * 0.11, i % 3 ? 'pine' : 'broadleaf'))
    }
    batch.add(location(peaks, stage, 0.3), mountain(0.39, 0.22, true))
    batch.add(location(front(-0.34, 0.91), stage, 0.7), mountain(0.27, 0.18, true))
    batch.add(location(front(-0.06, 0.86), stage, 1.6), mountain(0.23, 0.16, false))
    if (stage === 3) {
      batch.add(location(front(0.18, 0.96), stage, 0.7), mountain(0.29, 0.21, true))
      batch.add(location(front(-0.48, 0.83), stage, 1.1), mountain(0.31, 0.18, true))
    }
    blades = windmill(batch, location(mill, stage, 0.28), group)
    const buildings: [number, number, number, string][] = [
      [0.38, 0.39, 0.26, '#c7784e'], [-0.34, 0.48, 0.21, '#bc7957'],
      [0.30, -0.07, 0.18, '#d39361'], [0.55, 0.39, 0.16, '#ac7659'],
    ]
    if (stage === 3) buildings.push(
      [0.23, 0.53, 0.22, '#dc8c67'], [0.41, 0.27, 0.19, '#93799c'],
      [-0.41, 0.29, 0.16, '#c47a5b'], [0.49, -0.07, 0.18, '#829f89'],
    )
    for (const [x, y, size, tint] of buildings) {
      const place = location(front(x, y), stage, -0.31 + x * 0.73)
      batch.shadow(place, size * 0.71)
      batch.add(place, cabin(size, tint))
    }
    footsteps(batch, stage, [[0.32, 0.35], [0.27, 0.31], [0.23, 0.27], [0.19, 0.22], [0.16, 0.17],
      [0.14, 0.11], [0.11, 0.06], [0.095, 0.02], [0.078, -0.025], [-0.092, -0.075], [-0.15, -0.08],
      [-0.21, -0.10], [-0.27, -0.12], [-0.33, -0.14], [-0.39, -0.16], [-0.45, -0.18]])
    bridge(batch, stage)
    lighthouse(batch, location(light, stage, 0.29), lighthouseProgress)
    garden(batch, grove, stage, gardenProgress)
    if (stage === 3) {
      const orchard = [[-0.67, -0.15], [-0.63, -0.32], [-0.47, -0.33], [-0.40, -0.27], [-0.51, -0.09]]
      for (const [index, [x, y]] of orchard.entries()) {
        const place = location(front(x, y), stage, index)
        batch.shadow(place, 0.09)
        batch.add(place, tree(0.14 + index % 3 * 0.018, 'blossom'))
      }
      const harbor = location(front(0.29, -0.59), stage, 0.63)
      batch.add(harbor, [
        part(rock, '#a87353', 0, 0.023, 0, 0.051, 0.028, 0.121),
        part(rock, '#f4cb8d', 0, 0.035, 0, 0.042, 0.020, 0.105),
        part(cube, '#805745', 0, 0.116, 0.012, 0.013, 0.183, 0.013),
        part(pine, '#f4e8c1', 0.009, 0.117, 0.041, 0.027, 0.152, 0.076, 0.45),
        part(pine, '#eeb983', -0.021, 0.108, -0.035, 0.019, 0.11, 0.051, 0.25),
      ])
    }
    spots.push(
      { id: 'forest', normal: forest, height: 0.09, size: 0.18 },
      { id: 'river', normal: front(-0.23, 0.25), height: 0.02, size: 0.12 },
      { id: 'mountains', normal: peaks, height: 0.17, size: 0.24 },
      { id: 'mill', normal: mill, height: 0.24, size: 0.24 },
      { id: 'lighthouse', normal: light, height: 0.24, size: 0.21 },
      { id: 'garden', normal: grove, height: 0.06, size: 0.18 },
    )
    const wildlife = front(-0.28, 0.02)
    movers.push(animal(group, wildlife, stage, '#f1d6b4'))
    spots.push({ id: 'wildlife', normal: wildlife, height: 0.06, size: 0.105 })
    if (stage === 3) {
      movers.push(animal(group, front(0.20, 0.45), stage, '#deb98d'))
      movers.push(animal(group, front(-0.42, -0.05), stage, '#eee1c8'))
    }
  }

  const flowerCount = (stage === 1 ? 6 : stage === 2 ? 36 : 64) + Math.min(buds, 6) * 5
  for (let i = 0; i < flowerCount; i++) {
    const spread = i < 30 ? 0.29 : 0.53
    const n = front(-0.39 + Math.sin(i * 2.39) * random() * spread,
      0.01 + Math.cos(i * 2.39) * random() * spread + (stage === 1 ? 0.43 : 0))
    if (stage > 1 && riverSamples.some((point) => point.distanceToSquared(n) < 0.0055)) continue
    const colors = ['#f4cca0', '#f5e1a4', '#c797d3', '#f2aaa7']
    flowers(batch, location(n, stage, i), 0.032 + Math.abs(landscapeNoise(n)) * 0.073, colors[i % colors.length])
  }

  batch.addTo(group)
  return { group, spots, blades, movers }
}

export function makeCloud() {
  const cloud = new Group()
  const white = new MeshStandardMaterial({ color: '#f8f4df', roughness: 1, flatShading: true })
  const puffs = [
    [-0.25, 0.015, 0, 0.23, 0.103, 0.14],
    [-0.11, 0.063, 0.011, 0.24, 0.149, 0.16],
    [0.043, 0.085, -0.01, 0.211, 0.186, 0.156],
    [0.211, 0.03, 0.024, 0.237, 0.119, 0.13],
    [0.349, 0.012, 0, 0.131, 0.081, 0.10],
  ]
  for (const [x, y, z, sx, sy, sz] of puffs) {
    const puff = new Mesh(crown, white)
    puff.position.set(x, y, z)
    puff.scale.set(sx, sy, sz)
    cloud.add(puff)
  }
  return cloud
}

export function makeLumi() {
  const group = new Group()
  const smooth = new SphereGeometry(1, 24, 16)
  const mint = new MeshStandardMaterial({ color: '#a7efbc', emissive: '#4baa7d', emissiveIntensity: 0.32, roughness: 0.67 })
  const eyes = new MeshBasicMaterial({ color: '#183d38' })
  const pearl = new MeshStandardMaterial({ color: '#fbefb0', emissive: '#fae18b', emissiveIntensity: 0.55, roughness: 0.8 })
  const details = [
    { x: 0, y: 0, z: 0, sx: 0.155, sy: 0.128, sz: 0.115, material: mint },
    { x: -0.14, y: -0.04, z: -0.004, sx: 0.060, sy: 0.032, sz: 0.046, material: mint },
    { x: 0.14, y: -0.04, z: -0.004, sx: 0.060, sy: 0.032, sz: 0.046, material: mint },
    { x: -0.047, y: 0.024, z: 0.109, sx: 0.013, sy: 0.019, sz: 0.008, material: eyes },
    { x: 0.047, y: 0.024, z: 0.109, sx: 0.013, sy: 0.019, sz: 0.008, material: eyes },
    { x: 0.002, y: -0.011, z: 0.114, sx: 0.016, sy: 0.006, sz: 0.005, material: eyes },
    { x: 0.053, y: 0.205, z: 0.014, sx: 0.022, sy: 0.022, sz: 0.022, material: pearl },
  ]
  for (const detail of details) {
    const mesh = new Mesh(smooth, detail.material)
    mesh.position.set(detail.x, detail.y, detail.z)
    mesh.scale.set(detail.sx, detail.sy, detail.sz)
    group.add(mesh)
  }
  const antenna = new CatmullRomCurve3([
    new Vector3(-0.015, 0.102, 0.01), new Vector3(-0.005, 0.18, 0.012), new Vector3(0.053, 0.205, 0.014),
  ])
  group.add(new Mesh(new TubeGeometry(antenna, 12, 0.013, 6, false), mint))
  return group
}
