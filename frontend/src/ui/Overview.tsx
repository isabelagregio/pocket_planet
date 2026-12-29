import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, ChartNoAxesCombined, Cherry, CircleCheck,
  Flag, Flower2, Landmark, Sparkles, Target,
} from 'lucide-react'
import {
  calendarDate, goalAmount, goalPercent, money, monthKey, monthLabel, summarizeTransactions, weeklyMission,
  type Goal, type World,
} from '../domain/world'
import { goalName, labels, landmarkInfo } from '../i18n'
import { Mascot, ProgressBar, TextButton } from './common'

export function FinancialOverview({ world, onOpen }: { world: World; onOpen: () => void }) {
  const copy = labels(world.language)
  const month = monthKey()
  const summary = summarizeTransactions(world.transactions, month)
  return <section className="panel snapshot">
    <div className="panel-heading">
      <span className="heading-icon mint-icon"><ChartNoAxesCombined size={18} /></span>
      <h2>{copy.financial}</h2>
      <span className="snapshot-month" aria-label={monthLabel(month, world.language)}>
        {new Intl.DateTimeFormat(world.language, { month: 'short' }).format(new Date())}
      </span>
    </div>
    <div className="net-value">
      <span>{copy.flow}</span>
      <strong className={summary.balance < 0 ? 'negative' : ''}>{money(summary.balance, world)}</strong>
    </div>
    <div className="money-split">
      <div><span><ArrowDownLeft size={15} className="income-arrow" />{copy.income}</span><strong>{money(summary.income, world)}</strong></div>
      <div><span><ArrowUpRight size={15} className="expense-arrow" />{copy.expenses}</span><strong>{money(summary.expenses, world)}</strong></div>
    </div>
    <div className="snapshot-bottom">
      <span>{copy.savingsRate} <b>{summary.rate === null ? '—' : `${summary.rate}%`}</b></span>
      <TextButton onClick={onOpen}>{copy.seeFinances}</TextButton>
    </div>
  </section>
}

export function MissionCard({ world, onOpen, onClaim, onAdd, full = false }:
  { world: World; onOpen?: () => void; onClaim: () => void; onAdd?: () => void; full?: boolean }) {
  const copy = labels(world.language)
  const mission = weeklyMission(world)
  const ready = mission.recorded >= mission.target
  return <section className={`panel mission-panel ${full ? 'mission-full' : ''}`}>
    <div className="panel-heading">
      <span className="heading-icon gold-icon"><Flag size={17} /></span>
      <h2>{copy.weekly}</h2>
      {onOpen && <button type="button" className="plain-icon mission-open" aria-label={copy.seeMissions} title={copy.seeMissions} onClick={onOpen}><ArrowRight size={17} /></button>}
      {full && <span className="mission-deadline"><CalendarDays size={15} />{copy.ends} {calendarDate(mission.end, world.language)}</span>}
    </div>
    <div className="mission-copy"><h3>{copy.missionName}</h3><p>{copy.missionDesc}</p></div>
    <ProgressBar value={mission.recorded / mission.target * 100} label={copy.missionItems} color="gold" />
    <div className="mission-meta">
      <span>{mission.recorded}/{mission.target} {copy.missionItems}</span>
      <span className="mission-reward"><Sparkles size={14} /> +25 XP</span>
    </div>
    {full && <div className="mission-loot">
      <span><Sparkles size={16} />15 {copy.stardust}</span>
      <span><Flower2 size={16} />{copy.missionReward}</span>
    </div>}
    {mission.claimed ? <div className="claimed"><CircleCheck size={17} />{copy.claimed}</div>
      : ready ? <button type="button" className="button button-gold claim-button" onClick={onClaim}>{copy.claim}</button>
      : full && <button type="button" className="button button-primary claim-button" onClick={onAdd}>{copy.add}</button>}
  </section>
}

export function LumiCard({ world, onOpen }: { world: World; onOpen: () => void }) {
  const copy = labels(world.language)
  return <button type="button" className="panel lumi-card" aria-label={copy.ask} onClick={onOpen}>
    <Mascot />
    <span className="lumi-card-copy"><strong>{copy.lumiTitle}</strong><small>{copy.lumiIntro}</small></span>
    <ArrowRight className="lumi-arrow" size={19} />
  </button>
}

export function GoalCard({ goal, world, onContribute, onDetails, compact = false }:
  { goal: Goal; world: World; onContribute: () => void; onDetails: () => void; compact?: boolean }) {
  const copy = labels(world.language)
  const name = goalName(goal.kind, world.language)
  const [landmark] = landmarkInfo(goal.kind, world.language)
  const Icon = goal.kind === 'lighthouse' ? Landmark : Cherry
  const amount = goalAmount(goal)
  const percent = goalPercent(goal)
  return <article className={`panel goal-card ${goal.kind} ${compact ? 'compact' : ''}`}>
    <div className="goal-heading">
      <span className="goal-icon"><Icon size={22} strokeWidth={1.65} /></span>
      <button type="button" className="goal-title" onClick={onDetails}><strong>{name}</strong><small>{landmark}</small></button>
      <span className="goal-percent">{percent}%</span>
    </div>
    <ProgressBar value={percent} label={name} color={goal.kind === 'lighthouse' ? 'mint' : 'lilac'} />
    <div className="goal-footer">
      <span><strong>{money(amount, world, amount % 100 === 0 ? 0 : 2)}</strong> {copy.goalOf} {money(goal.target, world, 0)}</span>
      {percent >= 100 ? <span className="goal-complete"><CircleCheck size={16} />{copy.complete}</span>
        : <button type="button" className="button button-quiet goal-action" onClick={onContribute}><span>+</span> {copy.contribute}</button>}
    </div>
  </article>
}

export function GoalDetails({ goal, world, onPlanet, onContribute }: { goal: Goal; world: World; onPlanet: () => void; onContribute: () => void }) {
  const copy = labels(world.language)
  return <div className="goal-details">
    <GoalCard goal={goal} world={world} onContribute={onContribute} onDetails={onPlanet} />
    <div className="goal-history">
      <h3>{copy.history}</h3>
      {[...goal.contributions].reverse().map((entry) => <div key={entry.id}>
        <span>{calendarDate(entry.date, world.language, true)}</span><strong>+{money(entry.amount, world)}</strong>
      </div>)}
      <div><span>{copy.startingBalance}</span><strong>{money(goal.initial, world)}</strong></div>
    </div>
    <TextButton onClick={onPlanet}>{copy.toLandmark}</TextButton>
  </div>
}

export function Achievements({ world, stage }: { world: World; stage: number }) {
  const copy = labels(world.language)
  const entries = [
    { title: copy.firstSeed, desc: copy.firstSeedDesc, icon: Flower2, done: true },
    { title: copy.rainyDay, desc: copy.rainyDayDesc, icon: Landmark, done: true },
    { title: copy.worldGrower, desc: copy.worldGrowerDesc, icon: Sparkles, done: stage === 3 },
    { title: copy.dreamBuilder, desc: copy.dreamBuilderDesc, icon: Target, done: world.goals.some((goal) => goalPercent(goal) >= 100) },
  ]
  return <section className="achievement-section">
    <h2>{copy.achievements}</h2>
    <div className="achievement-grid">{entries.map(({ title, desc, icon: Icon, done }) =>
      <article className="panel achievement" key={title}>
        <span className={`heading-icon ${done ? 'gold-icon' : 'subtle-icon'}`}><Icon size={22} /></span>
        <div><h3>{title}</h3><p>{desc}</p></div>
        {done ? <CircleCheck className="achievement-check" size={19} aria-label={copy.complete} /> : <span className="achievement-locked">{copy.locked}</span>}
      </article>)}</div>
  </section>
}
