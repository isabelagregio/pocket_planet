import {
  BufferAttribute, CatmullRomCurve3, Color, IcosahedronGeometry, Mesh,
  MeshStandardMaterial, Vector3, type BufferGeometry,
} from 'three'
import type { Stage } from '../domain/world'

export const radius = 1.62

export function randomSource(seed: number) {
  let value = seed
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0
    return value / 4294967296
  }
}

export function front(x: number, y: number) {
  return new Vector3(x, y, Math.sqrt(Math.max(0.02, 1 - x * x - y * y))).normalize()
}

export function landscapeNoise(v: Vector3) {
  return (
    Math.sin(v.x * 8.6 + v.z * 5) * Math.cos(v.y * 8.2 - v.z * 3.2) * 0.53 +
    Math.sin(v.y * 14 + v.x * 7.5) * Math.sin(v.z * 10.2 - v.y * 3.6) * 0.28 +
    Math.cos(v.x * 29 - v.z * 15) * Math.sin(v.y * 23) * 0.19
  )
}

const river = new CatmullRomCurve3([
  front(-0.69, 0.69), front(-0.56, 0.54), front(-0.59, 0.37), front(-0.39, 0.25),
  front(-0.17, 0.29), front(0.04, 0.18), front(-0.02, 0.03), front(0.02, -0.12),
  front(0.22, -0.27), front(0.48, -0.30), front(0.76, -0.40), front(0.89, -0.45),
  new Vector3(0.91, -0.35, -0.23).normalize(), new Vector3(0.68, -0.38, -0.63).normalize(),
])

export const riverSamples = river.getPoints(76).map((p) => p.normalize())

function channelDistance(v: Vector3) {
  let closest = 1
  for (const point of riverSamples) closest = Math.min(closest, v.distanceToSquared(point))
  return Math.sqrt(closest)
}

function seaLine(v: Vector3) {
  return v.y + 0.12 * Math.sin(v.x * 5 + v.z * 2) + 0.08 * Math.cos(v.z * 8 - v.x * 2)
}

export function elevation(v: Vector3, stage: Stage) {
  const noise = landscapeNoise(v)
  const shore = seaLine(v)
  const channel = stage > 1 && v.z > -0.7 ? channelDistance(v) : 1
  const ridge = Math.max(0, v.dot(front(-0.26, 0.76)) - 0.85) * 0.48
  const base = radius + noise * 0.065 + ridge + (shore < -0.56 ? -0.018 : 0.025)
  const cut = Math.max(0, 1 - channel / (0.081 + stage * 0.004)) * 0.069
  return base - cut
}

const meadow = [
  ['#9aab67', '#aeb674', '#c3bb7e', '#80945a'],
  ['#609e61', '#7bb36c', '#9abe72', '#4b8d62'],
  ['#5fae72', '#84bc72', '#a0cc76', '#479973'],
].map((palette) => palette.map((color) => new Color(color)))
const highland = new Color('#9caa83')
const beach = new Color('#c7b481')
const seaTop = new Color('#3d9591')
const seaBottom = new Color('#236970')
const riverClay = new Color('#7eb591')
const riverWater = new Color('#41c6c0')
const soil = new Color('#8f805e')
const blossomMeadow = new Color('#b394b5')
const fen = new Color('#62af9b')
const pebble = new Color('#c1c7ab')

export function makeTerrain(stage: Stage) {
  const random = randomSource(229)
  const geometry = new IcosahedronGeometry(1, 27)
  const position = geometry.getAttribute('position')
  const tint = new Float32Array(position.count * 3)
  const vertices = [new Vector3(), new Vector3(), new Vector3()]
  const center = new Vector3()
  const color = new Color()
  for (let i = 0; i < position.count; i += 3) {
    for (let j = 0; j < 3; j++) vertices[j].fromBufferAttribute(position, i + j)
    center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).normalize()
    const shoreline = seaLine(center)
    const noise = landscapeNoise(center)
    const channel = center.z > -0.7 && stage > 1 ? channelDistance(center) : 1
    const threshold = stage === 1 ? -0.68 : -0.49
    const shade = Math.min(3, Math.max(0, Math.floor((noise + 0.69) * 2.6)))
    color.copy(meadow[stage - 1][shade])
    if (shoreline < threshold) {
      color.copy(seaTop).lerp(seaBottom, Math.min(1, (threshold - shoreline) * 2))
    } else if (shoreline < threshold + 0.055) {
      color.copy(beach)
    } else if (channel < 0.042) {
      color.copy(riverWater)
    } else if (channel < 0.075) {
      color.lerp(riverClay, 0.68)
    } else if (center.y > 0.7 && noise > -0.21) {
      color.lerp(highland, 0.46)
    } else if (stage === 1 && noise > 0.34) {
      color.lerp(soil, 0.47)
    } else if (stage === 3 && center.z > 0 && center.x < -0.24 && center.y < -0.06) {
      const mix = Math.max(0, 1 - center.distanceTo(front(-0.52, -0.23)) * 3)
      color.lerp(blossomMeadow, mix * 0.68)
    } else if (stage === 3 && shoreline < -0.21 && center.x > 0.25) {
      color.lerp(fen, 0.42)
    } else if (random() > 0.982) {
      color.lerp(pebble, 0.4)
    }
    color.multiplyScalar(0.87 + random() * 0.23)
    for (let j = 0; j < 3; j++) {
      const index = i + j
      const vertex = vertices[j]
      vertex.multiplyScalar(elevation(vertex, stage))
      position.setXYZ(index, vertex.x, vertex.y, vertex.z)
      color.toArray(tint, index * 3)
    }
  }
  geometry.setAttribute('color', new BufferAttribute(tint, 3))
  geometry.computeVertexNormals()
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true }))
}

export function makeRiver(stage: Stage): BufferGeometry | undefined {
  if (stage === 1) return undefined
  const vertices: number[] = []
  const up = new Vector3()
  const side = new Vector3()
  const banks: [Vector3, Vector3][] = []
  for (const [index, center] of riverSamples.entries()) {
    up.subVectors(riverSamples[Math.min(riverSamples.length - 1, index + 1)], riverSamples[Math.max(0, index - 1)])
    side.crossVectors(center, up).normalize()
    const width = 0.035 + 0.01 * Math.sin(index / 7) + 0.012 * Math.sin(index / 17) ** 2
    const ends = [-1, 1].map((sign) => {
      const normal = center.clone().addScaledVector(side, sign * width).normalize()
      return normal.multiplyScalar(elevation(normal, stage) + 0.041)
    }) as [Vector3, Vector3]
    banks.push(ends)
    if (index) {
      const [a, b] = banks[index - 1]
      const [c, d] = ends
      for (const point of [a, b, c, b, d, c]) vertices.push(point.x, point.y, point.z)
    }
  }
  const geometry = new IcosahedronGeometry(1, 0)
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3))
  geometry.deleteAttribute('uv')
  geometry.computeVertexNormals()
  return geometry
}
