import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Camera, Compass, Focus, Minus, Moon, Mouse, Pencil, Plus, Sprout, Sun, Trees, House, X } from 'lucide-react'
import { goalAmount, progress, type Stage, type World } from '../domain/world'
import { labels, stageInfo } from '../i18n'
import { downloadUrl, IconButton, ProgressBar } from '../ui/common'
import type { Landmark } from './models'
import { createPlanetScene, stars, type RotateDirection, type SceneItem } from './scene'

const stageIcons = [Sprout, Trees, House]

type SceneHandle = ReturnType<typeof createPlanetScene>
type PlanetProps = {
  world: World
  preview: Stage | null
  setPreview: (stage: Stage | null) => void
  toggleLight: () => void
  rename: () => void
  explore: () => void
  inspect: (item: Landmark) => void
  openLumi: () => void
  photoSaved: () => void
}

export function PlanetView({ world, preview, setPreview, toggleLight, rename, explore, inspect, openLumi, photoSaved }: PlanetProps) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<SceneHandle | null>(null)
  const inspectRef = useRef<(item: SceneItem) => void>(() => {})
  inspectRef.current = (item) => {
    if (item === 'lumi') openLumi()
    else inspect(item)
  }
  const [unavailable, setUnavailable] = useState(false)
  const copy = labels(world.language)
  const level = progress(world)
  const stage = preview ?? level.stage
  const current = stageInfo[world.language][stage - 1]
  const lighthouse = world.goals.find(({ kind }) => kind === 'lighthouse')
  const garden = world.goals.find(({ kind }) => kind === 'garden')
  const lighthouseProgress = lighthouse ? Math.min(1, goalAmount(lighthouse) / lighthouse.target) : 0
  const gardenProgress = garden ? Math.min(1, goalAmount(garden) / garden.target) : 0
  const buds = Math.min(6, world.rewards.filter(({ kind }) => kind === 'expense').length +
    world.rewards.filter(({ kind }) => kind === 'mission').length * 2)

  useEffect(() => {
    if (!host.current) return
    try {
      const handle = createPlanetScene(host.current, (item) => inspectRef.current(item))
      scene.current = handle
      return () => {
        handle.destroy()
        scene.current = null
      }
    } catch {
      setUnavailable(true)
    }
  }, [])

  useEffect(() => {
    scene.current?.update({
      stage, lighthouse: lighthouseProgress, garden: gardenProgress, buds,
      night: world.night,
    })
  }, [stage, lighthouseProgress, gardenProgress, buds, world.night])

  function keyControls(event: KeyboardEvent<HTMLDivElement>) {
    const arrows: Record<string, RotateDirection> = {
      ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    }
    if (event.key in arrows) {
      event.preventDefault()
      scene.current?.rotate(arrows[event.key])
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault()
      scene.current?.zoomIn(event.key === '-' ? -0.14 : 0.14)
    } else if (event.key === 'Home') {
      event.preventDefault()
      scene.current?.reset()
    }
  }

  function screenshot() {
    const url = scene.current?.screenshot()
    if (url) {
      const filename = world.name.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'pocket-planet'
      downloadUrl(url, `${filename}.png`)
      photoSaved()
    }
  }

  return <section className={`planet-panel ${world.night ? 'planet-night' : ''}`} aria-label={copy.planet}>
    <div className="space-dust" aria-hidden="true">
      {stars.map((star, index) => <i key={index} style={{
        left: `${star.x * 100}%`, top: `${star.y * 100}%`, width: star.size, height: star.size, opacity: star.opacity,
      }} />)}
      <i className="space-orbit orbit-one" /><i className="space-orbit orbit-two" />
      <i className="space-flare flare-one" /><i className="space-flare flare-two" /><i className="space-flare flare-three" />
    </div>
    <div className="planet-canvas" ref={host} tabIndex={unavailable ? -1 : 0} role="region"
      aria-label={`${world.name}. ${copy.orbitKeys}`} onKeyDown={keyControls} />
    <div className="planet-heading">
      <div className="planet-name"><h2>{world.name}</h2><IconButton label={copy.rename} className="edit-name" onClick={rename}><Pencil size={15} /></IconButton></div>
      <div className="planet-stage"><span /> {copy.level} {stage} <b>·</b> {current.name}</div>
    </div>
    <div className="planet-xp">
      <div><span>{copy.level} {level.stage}</span><strong>{level.xp}{level.next ? ` / ${level.next}` : ''} XP</strong></div>
      <ProgressBar value={level.next ? level.xp / level.next * 100 : 100} label={copy.xp} />
    </div>
    {unavailable && <div className="webgl-message"><Compass size={24} /><p>{copy.noWebgl}</p></div>}
    {preview && <button className="preview-pill" type="button" onClick={() => setPreview(null)} title={copy.live}>
      <span>{copy.preview}</span><X size={14} />
    </button>}
    <div className="planet-tools" aria-label={copy.planet}>
      <div className="planet-tool-group">
        <IconButton label={copy.zoomIn} disabled={unavailable} onClick={() => scene.current?.zoomIn(0.14)}><Plus size={18} /></IconButton>
        <IconButton label={copy.zoomOut} disabled={unavailable} onClick={() => scene.current?.zoomIn(-0.14)}><Minus size={18} /></IconButton>
        <IconButton label={copy.resetView} disabled={unavailable} onClick={() => scene.current?.reset()}><Focus size={17} /></IconButton>
      </div>
      <div className="planet-tool-group">
        <IconButton label={world.night ? copy.light : copy.dark} onClick={toggleLight}>
          {world.night ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
        <IconButton label={copy.photo} disabled={unavailable} onClick={screenshot}><Camera size={17} /></IconButton>
        <IconButton label={copy.inspect} onClick={explore}><Compass size={17} /></IconButton>
      </div>
    </div>
    {!unavailable && <div className="planet-hint" aria-hidden="true"><Mouse size={14} /><span className="mouse-hint">{copy.orbit}</span><span className="touch-hint">{copy.orbitTouch}</span></div>}
  </section>
}

export function Evolution({ world, preview, onPreview }: { world: World; preview: Stage | null; onPreview: (stage: Stage | null) => void }) {
  const copy = labels(world.language)
  const actual = progress(world).stage
  return <section className="evolution" aria-label={copy.evolution}>
    <div className="evolution-heading"><h2>{copy.evolution}</h2>{preview
      ? <button type="button" className="text-button" onClick={() => onPreview(null)}>{copy.live}</button>
      : <span>{copy.evolutionTip}</span>}</div>
    <div className="stage-grid" aria-label={copy.previewAria}>
      {stageInfo[world.language].map((item, index) => {
        const stage = (index + 1) as Stage
        const Icon = stageIcons[index]
        const selected = (preview ?? actual) === stage
        return <button key={stage} className={`stage-option ${selected ? 'selected' : ''}`} type="button"
          aria-pressed={selected} onClick={() => onPreview(stage === actual ? null : stage)}>
          <span className={`stage-icon stage-icon-${stage}`}><Icon size={22} strokeWidth={1.65} /></span>
          <span className="stage-option-label"><small>{copy.stage} {stage}</small><strong>{item.name}</strong></span>
          {selected && <span className="stage-dot" />}
        </button>
      })}
    </div>
  </section>
}
