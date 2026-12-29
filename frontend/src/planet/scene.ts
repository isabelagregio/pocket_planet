import {
  ACESFilmicToneMapping, BackSide, Color, DirectionalLight, DoubleSide, Group, HemisphereLight,
  IcosahedronGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Raycaster, RingGeometry, Scene,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
  type Material, type Object3D,
} from 'three'
import type { Stage } from '../domain/world'
import { makeCloud, makeLumi, makeModels, type Landmark } from './models'
import { elevation, makeRiver, makeTerrain, radius, randomSource } from './terrain'

export type PlanetState = { stage: Stage; lighthouse: number; garden: number; buds: number; night: boolean }
export type RotateDirection = 'left' | 'right' | 'up' | 'down'
export type SceneItem = Landmark | 'lumi'

const starRandom = randomSource(357)
export const stars = Array.from({ length: 120 }, () => ({
  x: 0.015 + starRandom() * 0.97,
  y: 0.015 + starRandom() * 0.97,
  size: 0.6 + starRandom() ** 3 * 2.1,
  opacity: 0.16 + starRandom() * 0.60,
}))

function atmosphere() {
  return new Mesh(new SphereGeometry(radius + 0.105, 64, 32), new ShaderMaterial({
    uniforms: { glow: { value: new Color('#76dcb7') } },
    vertexShader: `
      varying vec3 vNormal;
      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewPosition;
      }`,
    fragmentShader: `
      uniform vec3 glow;
      varying vec3 vNormal;
      void main() {
        float angle = abs(normalize(vNormal).z);
        float rim = pow(1.0 - angle, 3.0) * smoothstep(0.0, 0.24, angle);
        float light = .62 + .38 * normalize(vNormal).y;
        gl_FragColor = vec4(glow, rim * (.27 + .25 * light));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: BackSide,
  }))
}

function disposeObject(object: Object3D) {
  const materials = new Set<Material>()
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.geometry.dispose()
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) materials.add(material)
  })
  for (const material of materials) material.dispose()
}

export function createPlanetScene(host: HTMLDivElement, onInspect: (item: SceneItem) => void) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7))
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.24
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)

  const scene = new Scene()
  const camera = new OrthographicCamera(-3, 3, 2.5, -2.5, 0.1, 40)
  camera.position.set(0, 0, 10)
  const world = new Group()
  world.position.set(0, -0.04, 0)
  scene.add(world)
  scene.add(atmosphere())

  const sky = new HemisphereLight('#efffe7', '#739d9b', 2.3)
  const sun = new DirectionalLight('#fff0bc', 3.1)
  sun.position.set(-4, 5, 5)
  const rim = new DirectionalLight('#94ead3', 0.9)
  rim.position.set(4, 1.5, -3)
  scene.add(sky, sun, rim)

  const cloudSpecs = [
    { x: -1.62, y: 0.28, z: 0.92, size: 0.75 },
    { x: 1.56, y: 0.78, z: 0.47, size: 0.68 },
    { x: 1.2, y: -0.80, z: 1.10, size: 0.55 },
    { x: -1.01, y: -1.13, z: 0.66, size: 0.51 },
    { x: -1.34, y: 1.12, z: -0.76, size: 0.59 },
  ]
  const clouds = cloudSpecs.map(({ x, y, z, size }) => {
    const cloud = makeCloud()
    cloud.position.set(x, y, z)
    cloud.scale.setScalar(size)
    scene.add(cloud)
    return cloud
  })

  const moon = new Mesh(new IcosahedronGeometry(0.17, 1), new MeshStandardMaterial({
    color: '#b5a4c6', flatShading: true, roughness: 1,
  }))
  moon.position.set(2.24, 1.38, -1.25)
  scene.add(moon)

  const lumi = makeLumi()
  const lumiHit = new Mesh(new SphereGeometry(0.237, 12, 8), new MeshBasicMaterial({ visible: false }))
  lumiHit.userData.landmark = 'lumi'
  lumi.add(lumiHit)
  scene.add(lumi)

  const settings = window.matchMedia('(prefers-reduced-motion: reduce)')
  const pointers = new Map<number, { x: number; y: number }>()
  const mouse = new Vector2()
  const ray = new Raycaster()
  let lumiX = -2.04
  let width = 1
  let height = 1
  let zoom = 1
  let targetX = 0
  let targetY = 0
  let touchDistance = 0
  let moved = false
  let frame = 0
  let visible = true
  let current: PlanetState | undefined
  let content: Group | undefined
  let surface: Mesh | undefined
  let models: ReturnType<typeof makeModels> | undefined
  let hits: Mesh[] = []
  const started = performance.now()
  const ripple = new Mesh(new RingGeometry(0.92, 1, 48), new MeshBasicMaterial({
    color: '#ffdf9d', side: DoubleSide, transparent: true, depthWrite: false,
  }))
  ripple.visible = false
  world.add(ripple)
  let rippleStarted = 0

  function render() {
    renderer.render(scene, camera)
  }

  function resize() {
    width = Math.max(1, host.clientWidth)
    height = Math.max(1, host.clientHeight)
    const ratio = width / height
    const compact = ratio < 1.08
    const halfHeight = Math.max(compact ? 2.55 : 2.36, 2.12 / ratio)
    camera.position.y = compact ? 0.10 : 0
    lumiX = compact ? -1.68 : -2.11
    lumi.position.set(lumiX, compact ? -0.94 : -0.64, 0.64)
    lumi.scale.setScalar(compact ? 0.84 : 1)
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.left = -halfHeight * ratio
    camera.right = halfHeight * ratio
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    render()
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  function tick(now: number) {
    frame = 0
    if (!visible || document.hidden) return
    const time = (now - started) / 1000
    const animated = !settings.matches
    if (!animated) ripple.visible = false
    world.rotation.x = animated ? MathUtils.lerp(world.rotation.x, targetX, 0.16) : targetX
    world.rotation.y = animated ? MathUtils.lerp(world.rotation.y, targetY, 0.16) : targetY
    camera.zoom = animated ? MathUtils.lerp(camera.zoom, zoom, 0.16) : zoom
    camera.updateProjectionMatrix()
    if (animated) {
      world.position.y = -0.04 + Math.sin(time * 0.81) * 0.022
      for (const [index, cloud] of clouds.entries()) {
        const spec = cloudSpecs[index]
        cloud.position.x = spec.x + Math.sin(time * 0.29 + index * 1.3) * 0.13
        cloud.position.y = spec.y + Math.cos(time * 0.45 + index) * 0.032
      }
      if (models?.blades) models.blades.rotation.z = time * 0.36 + 0.30
      models?.movers.forEach((animal, index) => {
        animal.position.y = Math.max(0, Math.sin(time * 2.45 + index * 1.2)) ** 4 * 0.043
        animal.rotation.y = Math.sin(time * 0.72 + index) * 0.2
      })
      moon.rotation.y = time * 0.08
      lumi.position.x = lumiX + Math.sin(time * 0.85) * 0.047
      lumi.position.y = (width / height < 1.08 ? -0.94 : -0.64) + Math.cos(time * 1.55) * 0.061
      lumi.rotation.z = Math.sin(time * 0.63) * 0.09
      if (ripple.visible) {
        const step = (now - rippleStarted) / 1500
        ripple.scale.setScalar(0.13 + Math.min(1, step) * 0.37)
        ripple.material.opacity = Math.max(0, (1 - step) * 0.83)
        if (step >= 1) ripple.visible = false
      }
    }
    render()
    if (animated) frame = requestAnimationFrame(tick)
  }

  function requestFrame() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick)
  }

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    requestFrame()
  })
  visibilityObserver.observe(host)
  document.addEventListener('visibilitychange', requestFrame)
  settings.addEventListener('change', requestFrame)
  requestFrame()

  function update(state: PlanetState) {
    if (!current || current.stage !== state.stage || current.lighthouse !== state.lighthouse ||
        current.garden !== state.garden || current.buds !== state.buds) {
      if (content) {
        world.remove(content)
        disposeObject(content)
      }
      content = new Group()
      surface = makeTerrain(state.stage)
      content.add(surface)
      const river = makeRiver(state.stage)
      if (river) {
        content.add(new Mesh(river, new MeshStandardMaterial({
          color: '#55d4c7', metalness: 0.12, roughness: 0.30, side: DoubleSide, flatShading: true,
        })))
      }
      models = makeModels(state.stage, state.lighthouse, state.garden, state.buds)
      content.add(models.group)
      hits = models.spots.map(({ id, normal, height, size }) => {
        const hit = new Mesh(new SphereGeometry(size, 12, 8), new MeshStandardMaterial({ visible: false }))
        hit.position.copy(normal).multiplyScalar(elevation(normal, state.stage) + height)
        hit.userData.landmark = id
        content!.add(hit)
        return hit
      })
      world.add(content)
    }
    if (state.night) {
      sky.color.set('#b4c7ef')
      sky.groundColor.set('#455b8a')
      sky.intensity = 1.06
      sun.color.set('#c6d4ff')
      sun.intensity = 1.05
      rim.color.set('#98c9ff')
      rim.intensity = 2.0
    } else {
      sky.color.set('#efffe7')
      sky.groundColor.set('#739d9b')
      sky.intensity = 2.3
      sun.color.set('#fff0bc')
      sun.intensity = 3.1
      rim.color.set('#94ead3')
      rim.intensity = 0.9
    }
    const grown = current && (state.lighthouse > current.lighthouse ? 'lighthouse'
      : state.garden > current.garden ? 'garden' : undefined)
    const spot = grown && models?.spots.find(({ id }) => id === grown)
    if (spot && !settings.matches) {
      ripple.position.copy(spot.normal).multiplyScalar(elevation(spot.normal, state.stage) + 0.075)
      ripple.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), spot.normal)
      rippleStarted = performance.now()
      ripple.visible = true
    }
    moon.visible = state.stage === 3 || state.night
    current = state
    requestFrame()
  }

  function pick(event: PointerEvent) {
    if (!surface) return undefined
    const rect = renderer.domElement.getBoundingClientRect()
    mouse.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2)
    ray.setFromCamera(mouse, camera)
    const first = ray.intersectObjects([...hits, lumiHit, surface], false)[0]?.object
    return first?.userData.landmark as SceneItem | undefined
  }

  function pointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    if (pointers.size === 0) moved = false
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size > 1) moved = true
    host.setPointerCapture(event.pointerId)
    host.classList.add('is-grabbing')
  }

  function pointerMove(event: PointerEvent) {
    const previous = pointers.get(event.pointerId)
    if (!previous) {
      if (event.pointerType === 'mouse') host.classList.toggle('over-landmark', Boolean(pick(event)))
      return
    }
    const dx = event.clientX - previous.x
    const dy = event.clientY - previous.y
    if (Math.hypot(dx, dy) < 3 && !moved) return
    moved = true
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      if (touchDistance && distance) zoom = MathUtils.clamp(zoom * distance / touchDistance, 0.75, 1.75)
      touchDistance = distance
    } else {
      targetY += dx * 0.008
      targetX = MathUtils.clamp(targetX + dy * 0.008, -1.24, 1.24)
    }
    requestFrame()
  }

  function pointerEnd(event: PointerEvent) {
    const wasTracking = pointers.delete(event.pointerId)
    touchDistance = 0
    if (!pointers.size) host.classList.remove('is-grabbing')
    if (wasTracking && event.type === 'pointerup' && !moved) {
      const item = pick(event)
      if (item) onInspect(item)
    }
  }

  function wheel(event: WheelEvent) {
    event.preventDefault()
    zoom = MathUtils.clamp(zoom * Math.exp(-event.deltaY * 0.0016), 0.75, 1.75)
    requestFrame()
  }

  host.addEventListener('pointerdown', pointerDown)
  host.addEventListener('pointermove', pointerMove)
  host.addEventListener('pointerup', pointerEnd)
  host.addEventListener('pointercancel', pointerEnd)
  host.addEventListener('lostpointercapture', pointerEnd)
  host.addEventListener('wheel', wheel, { passive: false })

  return {
    update,
    zoomIn(amount: number) {
      zoom = MathUtils.clamp(zoom + amount, 0.75, 1.75)
      requestFrame()
    },
    rotate(direction: RotateDirection) {
      if (direction === 'left') targetY -= 0.25
      if (direction === 'right') targetY += 0.25
      if (direction === 'up') targetX = MathUtils.clamp(targetX - 0.2, -1.24, 1.24)
      if (direction === 'down') targetX = MathUtils.clamp(targetX + 0.2, -1.24, 1.24)
      requestFrame()
    },
    reset() {
      zoom = 1
      targetX = 0
      targetY = 0
      requestFrame()
    },
    screenshot() {
      render()
      const source = renderer.domElement
      const image = document.createElement('canvas')
      image.width = source.width
      image.height = source.height
      const ctx = image.getContext('2d')
      if (!ctx) return
      const gradient = ctx.createRadialGradient(image.width * 0.49, image.height * 0.47, 0,
        image.width * 0.49, image.height * 0.47, image.width * 0.54)
      gradient.addColorStop(0, current?.night ? '#273858' : '#234c42')
      gradient.addColorStop(1, '#0a1518')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, image.width, image.height)
      for (const star of stars) {
        ctx.fillStyle = `rgba(205, 244, 213, ${star.opacity})`
        ctx.beginPath()
        ctx.arc(star.x * image.width, star.y * image.height, star.size * 0.7, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.drawImage(source, 0, 0)
      return image.toDataURL('image/png')
    },
    destroy() {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
      settings.removeEventListener('change', requestFrame)
      document.removeEventListener('visibilitychange', requestFrame)
      host.removeEventListener('pointerdown', pointerDown)
      host.removeEventListener('pointermove', pointerMove)
      host.removeEventListener('pointerup', pointerEnd)
      host.removeEventListener('pointercancel', pointerEnd)
      host.removeEventListener('lostpointercapture', pointerEnd)
      host.removeEventListener('wheel', wheel)
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
