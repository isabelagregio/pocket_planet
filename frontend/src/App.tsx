import { lazy, Suspense, useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import { ArrowRight, ChartNoAxesCombined, Check, CircleHelp, Compass, Download, Flag, Orbit, Plus, RotateCcw, Settings, ShieldCheck, Sparkles, Target } from 'lucide-react'
import {
  claimMission, contribute, createDemo, dateKey, deleteTransaction, loadWorld, progress, saveTransaction, saveWorld,
  type Currency, type Goal, type Language, type Stage, type Transaction, type World,
} from './domain/world'
import { goalName, labels } from './i18n'
import { importStatement } from './domain/statement'
import type { Landmark } from './planet/models'
import { downloadUrl, Logo, Modal, TextButton } from './ui/common'
import { ContributionDialog, ExploreDialog, LandmarkDialog, LumiDialog, TransactionDialog } from './ui/Dialogs'
import { Finances } from './ui/Finances'
import { Achievements, FinancialOverview, GoalCard, GoalDetails, LumiCard, MissionCard } from './ui/Overview'

const PlanetView = lazy(() => import('./planet/PlanetView').then((module) => ({ default: module.PlanetView })))
const Evolution = lazy(() => import('./planet/PlanetView').then((module) => ({ default: module.Evolution })))
const nav = [
  { id: 'home', icon: Orbit }, { id: 'finances', icon: ChartNoAxesCombined },
  { id: 'goals', icon: Target }, { id: 'missions', icon: Flag }, { id: 'lumi', icon: Sparkles },
  { id: 'settings', icon: Settings },
] as const
type Page = Exclude<(typeof nav)[number]['id'], 'lumi'>
type Dialog =
  | { type: 'transaction'; transaction?: Transaction }
  | { type: 'contribution' | 'goal'; id: string }
  | { type: 'delete'; transaction: Transaction }
  | { type: 'currency'; currency: Currency }
  | { type: 'landmark'; id: Landmark }
  | { type: 'lumi' | 'rename' | 'explore' | 'reset' }

function currentPage(): Page {
  const route = window.location.hash.slice(1)
  if (route === 'finances' || route === 'goals' || route === 'missions' || route === 'settings') return route
  return 'home'
}

export default function App() {
  const [world, setWorld] = useState(loadWorld)
  const [stored, setStored] = useState(true)
  const [page, setPage] = useState<Page>(currentPage)
  const [preview, setPreview] = useState<Stage | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [chat, setChat] = useState<{ id: number; question: string; answer: string }[]>([])
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null)
  const copy = labels(world.language)
  const stats = progress(world)

  useEffect(() => { setStored(saveWorld(world)) }, [world])
  useEffect(() => { document.documentElement.lang = world.language }, [world.language])
  useEffect(() => {
    function onHashChange() {
      setPage(currentPage())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4200)
    return () => window.clearTimeout(timer)
  }, [notice])

  function notify(text: string) { setNotice({ id: Date.now(), text }) }
  function go(to: Page) {
    if (page === to) return
    window.location.hash = to === 'home' ? '' : to
    setPage(to)
    window.scrollTo(0, 0)
  }

  function directLink(event: MouseEvent<HTMLAnchorElement>, id: (typeof nav)[number]['id']) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (id === 'lumi') setDialog({ type: 'lumi' })
    else go(id)
  }

  function update(next: World, message: string) {
    setWorld(next)
    setDialog(null)
    const growth = progress(next).stage > stats.stage
    if (growth) setPreview(null)
    notify(growth ? `${message} · ${copy.newStage}` : message)
  }

  function reset(currency = world.currency) {
    setWorld(createDemo(new Date(), currency, world.language))
    setDialog(null)
    setChat([])
    setPreview(null)
    go('home')
    notify(copy.resetDone)
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('planetName') ?? '').trim()
    if (name) update({ ...world, name }, copy.worldRenamed)
  }

  function exportDemo() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(world, null, 2)], { type: 'application/json' }))
    downloadUrl(url, 'pocket-planet-demo.json')
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function onClaim() {
    const next = claimMission(world)
    if (next !== world) update(next, copy.claimed)
  }

  function showGoal(goal: Goal) { setDialog({ type: 'goal', id: goal.id }) }
  function addContribution(goal: Goal) { setDialog({ type: 'contribution', id: goal.id }) }
  function openTransaction() { setDialog({ type: 'transaction' }) }
  function close() { setDialog(null) }

  const subtitles = { home: copy.homeSubtitle, finances: copy.financeSubtitle, goals: copy.goalSubtitle,
    missions: copy.missionsSubtitle, settings: copy.settingsSubtitle }
  const selectedGoal = dialog?.type === 'goal' || dialog?.type === 'contribution'
    ? world.goals.find(({ id }) => id === dialog.id) : undefined

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="logo-link" href="#" onClick={(event) => directLink(event, 'home')}><Logo /></a>
      <span className="navigation-label">{copy.space}</span>
      <nav className="primary-nav" aria-label={copy.space}>
        {nav.map(({ id, icon: Icon }) => id === 'lumi'
          ? <button type="button" className="nav-link lumi-nav" key={id} onClick={() => setDialog({ type: 'lumi' })}>
            <Icon size={20} strokeWidth={1.7} /><span>{copy[id]}</span>
          </button>
          : <a key={id} href={id === 'home' ? '#' : `#${id}`} aria-current={page === id ? 'page' : undefined}
            className={`nav-link ${page === id ? 'active' : ''} ${id === 'settings' ? 'settings-link' : ''}`}
            onClick={(event) => directLink(event, id)}>
            <Icon size={20} strokeWidth={1.7} /><span>{copy[id]}</span>
          </a>)}
      </nav>
      <div className="sidebar-footer">
        <span className="demo-icon"><Compass size={19} strokeWidth={1.7} /></span>
        <div><strong>{copy.demo}</strong><small>{stored ? copy.local : copy.sessionOnly}</small></div>
      </div>
    </aside>

    <main className="main">
      <header className="page-header">
        <div><h1>{copy[page]}</h1><p>{subtitles[page]}</p></div>
        <div className="header-actions">
          <div className="stardust" title={copy.stardust}><Sparkles size={18} /><strong>{stats.dust}</strong><span>{copy.stardust}</span></div>
          <button type="button" className="button button-primary add-button" onClick={openTransaction} aria-label={copy.add}>
            <Plus size={20} strokeWidth={2.2} /><span>{copy.add}</span>
          </button>
        </div>
      </header>

      {page === 'home' && <>
        <div className="home-layout">
          <div className="home-main">
            <Suspense fallback={<div className="planet-panel planet-loading" aria-busy="true" />}>
              <PlanetView world={world} preview={preview} setPreview={setPreview}
                toggleLight={() => setWorld({ ...world, night: !world.night })}
                rename={() => setDialog({ type: 'rename' })} explore={() => setDialog({ type: 'explore' })}
                inspect={(id) => setDialog({ type: 'landmark', id })} openLumi={() => setDialog({ type: 'lumi' })} photoSaved={() => notify(copy.photoSaved)} />
              <Evolution world={world} preview={preview} onPreview={setPreview} />
            </Suspense>
          </div>
          <aside className="home-aside">
            <FinancialOverview world={world} onOpen={() => go('finances')} />
            <MissionCard world={world} onClaim={onClaim} onOpen={() => go('missions')} />
            <LumiCard world={world} onOpen={() => setDialog({ type: 'lumi' })} />
          </aside>
        </div>
        <section className="overview-goals">
          <div className="section-heading"><h2>{copy.goalsHeading}</h2><TextButton onClick={() => go('goals')}>{copy.seeGoals}</TextButton></div>
          <div className="goals-grid">{world.goals.map((goal) =>
            <GoalCard key={goal.id} compact world={world} goal={goal} onContribute={() => addContribution(goal)} onDetails={() => showGoal(goal)} />)}</div>
        </section>
      </>}

      {page === 'finances' && <Finances world={world} onEdit={(transaction) => setDialog({ type: 'transaction', transaction })}
        onDelete={(transaction) => setDialog({ type: 'delete', transaction })}
        onImport={(transactions, removeSamples) => {
          const next = importStatement(world, transactions, removeSamples)
          if (!saveWorld(next)) return false
          update(next, copy.statementDone)
          return true
        }} />}
      {page === 'goals' && <div className="goals-grid goals-page">{world.goals.map((goal) =>
        <GoalCard key={goal.id} world={world} goal={goal} onContribute={() => addContribution(goal)} onDetails={() => showGoal(goal)} />)}</div>}
      {page === 'missions' && <div className="missions-page">
        <MissionCard world={world} onClaim={onClaim} onAdd={openTransaction} full />
        <Achievements world={world} stage={stats.stage} />
      </div>}
      {page === 'settings' && <div className="settings-page">
        <section className="panel settings-panel">
          <div className="panel-heading"><span className="heading-icon mint-icon"><Settings size={18} /></span><h2>{copy.preferences}</h2></div>
          <div className="setting"><div><strong>{copy.name}</strong><small>{world.name}</small></div>
            <button type="button" className="button button-quiet" onClick={() => setDialog({ type: 'rename' })}>{copy.rename}</button></div>
          <label className="setting"><strong>{copy.language}</strong>
            <select value={world.language} onChange={(event) => {
              setWorld({ ...world, language: event.target.value as Language })
              setChat([])
            }}>
              <option value="en">English</option><option value="pt-BR">Português (Brasil)</option>
            </select></label>
          <label className="setting"><strong>{copy.currency}</strong>
            <select value={world.currency} onChange={(event) => setDialog({ type: 'currency', currency: event.target.value as Currency })}>
              <option value="USD">USD</option><option value="BRL">BRL</option><option value="CAD">CAD</option><option value="EUR">EUR</option>
            </select></label>
        </section>
        <section className="panel settings-panel">
          <div className="panel-heading"><span className="heading-icon lilac-icon"><ShieldCheck size={18} /></span><h2>{copy.privacy}</h2></div>
          <p>{copy.privacyText}</p>
          <div className="setting"><strong>{copy.exportData}</strong>
            <button type="button" className="button button-quiet" onClick={exportDemo}><Download size={16} />{copy.download}</button></div>
          <div className="setting"><div><strong>{copy.resetDemo}</strong><small>{copy.resetDescription}</small></div>
            <button type="button" className="button button-quiet danger-text" onClick={() => setDialog({ type: 'reset' })}><RotateCcw size={16} />{copy.resetDemo}</button></div>
        </section>
      </div>}
    </main>

    {notice && <div className="toast" role="status" key={notice.id}><span><Check size={17} /></span>{notice.text}</div>}

    {dialog?.type === 'transaction' && <TransactionDialog world={world} transaction={dialog.transaction} onClose={close} onSave={(transaction) =>
      update(saveTransaction(world, transaction), dialog.transaction ? copy.transactionSaved : copy.transactionAdded)} />}
    {dialog?.type === 'contribution' && selectedGoal && <ContributionDialog world={world} goal={selectedGoal} onClose={close} onSave={(amount) =>
      update(contribute(world, selectedGoal.id, { id: crypto.randomUUID(), amount, date: dateKey() }), copy.contributionAdded)} />}
    {dialog?.type === 'goal' && selectedGoal && <Modal title={goalName(selectedGoal.kind, world.language)} language={world.language} onClose={close}>
      <GoalDetails world={world} goal={selectedGoal} onContribute={() => addContribution(selectedGoal)} onPlanet={() => {
        setPreview(null)
        go('home')
        setDialog({ type: 'landmark', id: selectedGoal.kind })
      }} />
    </Modal>}
    {dialog?.type === 'lumi' && <LumiDialog world={world} onClose={close} history={chat} setHistory={setChat} />}
    {dialog?.type === 'explore' && <ExploreDialog world={world} early={(preview ?? stats.stage) === 1}
      onClose={close} onInspect={(id) => setDialog({ type: 'landmark', id })} />}
    {dialog?.type === 'landmark' && <LandmarkDialog world={world} item={dialog.id} onClose={close} onGoal={showGoal} />}
    {dialog?.type === 'rename' && <Modal title={copy.rename} language={world.language} onClose={close}>
      <form className="dialog-form" onSubmit={saveName}>
        <label>{copy.name}<input data-initial-focus name="planetName" defaultValue={world.name} maxLength={28} required
          onInput={(event) => event.currentTarget.setCustomValidity(event.currentTarget.value.trim() ? '' : copy.invalidName)} /></label>
        <footer className="dialog-actions"><button type="button" className="button button-quiet" onClick={close}>{copy.cancel}</button>
          <button type="submit" className="button button-primary">{copy.save}</button></footer>
      </form>
    </Modal>}
    {dialog?.type === 'delete' && <Modal title={copy.delete} language={world.language} onClose={close}>
      <div className="confirmation"><TrashPrompt text={dialog.transaction.description} />
        <footer className="dialog-actions"><button data-initial-focus type="button" className="button button-quiet" onClick={close}>{copy.cancel}</button>
          <button type="button" className="button button-danger" onClick={() => update(deleteTransaction(world, dialog.transaction.id), copy.transactionDeleted)}>{copy.delete}</button></footer>
      </div>
    </Modal>}
    {(dialog?.type === 'reset' || dialog?.type === 'currency') && <Modal
      title={dialog.type === 'reset' ? copy.resetDemo : copy.currency} language={world.language} onClose={close}>
      <div className="confirmation"><TrashPrompt text={dialog.type === 'reset' ? copy.resetConfirm : copy.currencyConfirm} />
        <footer className="dialog-actions"><button data-initial-focus type="button" className="button button-quiet" onClick={close}>{copy.cancel}</button>
          <button type="button" className="button button-danger" onClick={() => reset(dialog.type === 'currency' ? dialog.currency : world.currency)}>
            {dialog.type === 'currency' ? copy.save : copy.resetDemo}<ArrowRight size={15} />
          </button></footer>
      </div>
    </Modal>}
  </div>
}

function TrashPrompt({ text }: { text: string }) {
  return <p><CircleHelp size={20} />{text}</p>
}
