import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, ArrowUpRight, Cherry, CircleDot, Compass, Flag, Flower2, Landmark, Mountain, Sprout, Trees, Waves } from 'lucide-react'
import { answerLumi, type LumiIntent } from '../domain/lumi'
import {
  categories, dateKey, goalAmount, money, parseAmount, parseExpenseShortcut, recentExpenseChoices, suggestCategory,
  validDate, type Category, type Goal, type Transaction, type World,
} from '../domain/world'
import { categoryName, goalName, labels, landmarkInfo } from '../i18n'
import type { Landmark as Feature } from '../planet/models'
import { Mascot, Modal } from './common'

export function TransactionDialog({ world, transaction, onClose, onSave }:
  { world: World; transaction?: Transaction; onClose: () => void; onSave: (item: Transaction) => void }) {
  const copy = labels(world.language)
  const [kind, setKind] = useState<Transaction['kind']>(transaction?.kind ?? 'expense')
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [amountInput, setAmountInput] = useState(transaction ? (transaction.amount / 100).toFixed(2) : '')
  const [category, setCategory] = useState<Category>(transaction?.category ?? 'other')
  const [chosen, setChosen] = useState(Boolean(transaction))
  const [error, setError] = useState(false)
  const amountField = useRef<HTMLInputElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const shortcutsEnabled = !transaction && kind === 'expense'
  const recent = shortcutsEnabled ? recentExpenseChoices(world.transactions) : []
  const shortcut = shortcutsEnabled && !amountInput.trim() ? parseExpenseShortcut(description) : null

  function updateDescription(value: string) {
    setDescription(value)
    if (!chosen) setCategory(suggestCategory(value) ?? 'other')
  }

  function applyShortcut() {
    if (!shortcut) return
    updateDescription(shortcut.description)
    const value = (shortcut.amount / 100).toFixed(2)
    setAmountInput(world.language === 'pt-BR' ? value.replace('.', ',') : value)
    setError(false)
    saveButton.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (shortcut) {
      applyShortcut()
      return
    }
    const values = new FormData(event.currentTarget)
    const amount = parseAmount(amountInput)
    const date = String(values.get('date') ?? '')
    if (!amount || !description.trim() || !validDate(date) || date > dateKey()) {
      setError(true)
      return
    }
    onSave({
      id: transaction?.id ?? crypto.randomUUID(), amount, date, kind, category,
      description: description.trim(), note: String(values.get('note') ?? '').trim(),
    })
  }

  return <Modal title={transaction ? copy.editTransaction : copy.add} language={world.language} onClose={onClose}>
    <form className="dialog-form" onSubmit={submit}>
      <div className="toggle-group" aria-label={copy.allTypes}>
        <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>{copy.expense}</button>
        <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>{copy.income}</button>
      </div>
      {recent.length > 0 && <div className="recent-expenses" role="group" aria-label={copy.recentExpenses}>
        <strong>{copy.recentExpenses}</strong>
        <div>{recent.map((expense) => <button type="button" key={expense.id} onClick={() => {
          setDescription(expense.description)
          setCategory(expense.category)
          setChosen(false)
          setError(false)
          amountField.current?.focus()
        }}>{expense.description}</button>)}</div>
      </div>}
      <div className="expense-description">
        <label>{copy.description}<input data-initial-focus required maxLength={80} placeholder={copy.exampleDescription}
          aria-describedby={shortcutsEnabled ? 'expense-shortcut-hint' : undefined}
          value={description} onChange={(event) => updateDescription(event.target.value)} /></label>
        {shortcutsEnabled && <div className="expense-shortcut" id="expense-shortcut-hint">
          <small>{copy.expenseShortcut}</small>
          {shortcut && <button type="button" onClick={applyShortcut}>{copy.useExpenseShortcut} {money(shortcut.amount, world)}</button>}
        </div>}
      </div>
      <div className="fields-row">
        <label>{copy.amount} ({world.currency})<input ref={amountField} name="amount" required={!shortcut} inputMode="decimal"
          placeholder={world.language === 'pt-BR' ? '0,00' : '0.00'} maxLength={10}
          value={amountInput} onChange={(event) => setAmountInput(event.target.value)} /></label>
        <label>{copy.date}<input name="date" required type="date" max={dateKey()} defaultValue={transaction?.date ?? dateKey()} /></label>
      </div>
      <label>{copy.category}<select value={category} onChange={(event) => { setCategory(event.target.value as Category); setChosen(true) }}>
        {categories.map((item) => <option key={item} value={item}>{categoryName(item, world.language)}</option>)}
      </select></label>
      <label>{copy.note}<textarea name="note" rows={2} maxLength={240} defaultValue={transaction?.note ?? ''} /></label>
      {error && <p className="form-error" role="alert">{copy.invalidFields}</p>}
      <footer className="dialog-actions">
        <button type="button" className="button button-quiet" onClick={onClose}>{copy.cancel}</button>
        <button ref={saveButton} type="submit" className="button button-primary">{transaction ? copy.save : copy.add}</button>
      </footer>
    </form>
  </Modal>
}

export function ContributionDialog({ world, goal, onClose, onSave }:
  { world: World; goal: Goal; onClose: () => void; onSave: (amount: number) => void }) {
  const copy = labels(world.language)
  const remaining = goal.target - goalAmount(goal)
  const [error, setError] = useState(false)
  return <Modal title={copy.contribution} language={world.language} onClose={onClose}>
    <form className="dialog-form" onSubmit={(event) => {
      event.preventDefault()
      const amount = parseAmount(String(new FormData(event.currentTarget).get('amount') ?? ''))
      if (amount === null || amount > remaining) {
        setError(true)
        return
      }
      onSave(amount)
    }}>
      <div className="dialog-goal">
        <span className={`heading-icon ${goal.kind === 'garden' ? 'lilac-icon' : 'mint-icon'}`}>
          {goal.kind === 'garden' ? <Cherry size={21} /> : <Landmark size={21} />}
        </span>
        <span><strong>{goalName(goal.kind, world.language)}</strong><small>{money(remaining, world)} {copy.goalRemaining}</small></span>
      </div>
      <label>{copy.amount} ({world.currency})<input data-initial-focus name="amount" inputMode="decimal" placeholder="0.00" maxLength={10} required /></label>
      {error && <p className="form-error" role="alert">{copy.contributionLimit}</p>}
      <footer className="dialog-actions">
        <button type="button" className="button button-quiet" onClick={onClose}>{copy.cancel}</button>
        <button type="submit" className="button button-primary">{copy.contribute}</button>
      </footer>
    </form>
  </Modal>
}

type ChatMessage = { id: number; question: string; answer: string }
export function LumiDialog({ world, history, setHistory, onClose }:
  { world: World; history: ChatMessage[]; setHistory: (history: ChatMessage[]) => void; onClose: () => void }) {
  const copy = labels(world.language)
  const [input, setInput] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const questions: [LumiIntent, string][] = [
    ['spending', copy.questionSpending], ['goals', copy.questionGoals],
    ['subscriptions', copy.questionSubscriptions], ['flow', copy.questionFlow],
  ]

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [history])

  function ask(question: string, intent?: LumiIntent) {
    const text = question.trim()
    if (!text) return
    const answer = answerLumi(world, text, intent)
    setHistory([...history, { id: history.length, question: text, answer }])
    setInput('')
  }

  return <Modal title={copy.lumi} language={world.language} onClose={onClose} className="lumi-dialog">
    <div className="lumi-intro">
      <Mascot small />
      <div><strong>{copy.lumiTitle}</strong><span>{copy.lumiLocal}</span></div>
    </div>
    <div className="chat-log" ref={list} role="log" aria-live="polite">
      <p className="chat-answer">{copy.lumiWelcome}</p>
      {history.map(({ id, question, answer }) => <div className="chat-turn" key={id}>
        <p className="chat-question">{question}</p><p className="chat-answer">{answer}</p>
      </div>)}
    </div>
    <div className="quick-questions">
      {questions.map(([intent, question]) => <button type="button" key={intent} onClick={() => ask(question)}>{question}</button>)}
    </div>
    <form className="chat-input" onSubmit={(event) => { event.preventDefault(); ask(input) }}>
      <input data-initial-focus aria-label={copy.lumiPlaceholder} placeholder={copy.lumiPlaceholder}
        maxLength={240} value={input} onChange={(event) => setInput(event.target.value)} />
      <button type="submit" className="button button-primary" aria-label={copy.lumiSend} disabled={!input.trim()}><ArrowUp size={19} /></button>
    </form>
  </Modal>
}

const featureIcons = { forest: Trees, river: Waves, mill: Flag, lighthouse: Landmark, garden: Cherry,
  mountains: Mountain, wildlife: Flower2, sprout: Sprout }

export function ExploreDialog({ world, early, onClose, onInspect }:
  { world: World; early: boolean; onClose: () => void; onInspect: (item: Feature) => void }) {
  const copy = labels(world.language)
  const items: Feature[] = early ? ['sprout'] : ['forest', 'river', 'mountains', 'mill', 'lighthouse', 'garden', 'wildlife']
  return <Modal title={copy.inspect} language={world.language} onClose={onClose}>
    <div className="landmark-list">{items.map((item) => {
      const [title] = landmarkInfo(item, world.language)
      const Icon = featureIcons[item]
      return <button type="button" key={item} onClick={() => onInspect(item)}>
        <span className="heading-icon mint-icon"><Icon size={19} /></span><strong>{title}</strong><ArrowUpRight size={16} />
      </button>
    })}</div>
  </Modal>
}

export function LandmarkDialog({ world, item, onClose, onGoal }:
  { world: World; item: Feature; onClose: () => void; onGoal: (goal: Goal) => void }) {
  const copy = labels(world.language)
  const [title, description] = landmarkInfo(item, world.language)
  const Icon = featureIcons[item] ?? Compass
  const goal = world.goals.find(({ kind }) => kind === item)
  return <Modal title={title} language={world.language} onClose={onClose}>
    <div className="landmark-content">
      <span className="feature-emblem"><Icon size={37} strokeWidth={1.5} /></span>
      <p>{description}</p>
      {goal && <button type="button" className="button button-quiet" onClick={() => onGoal(goal)}><CircleDot size={15} />{copy.goalDetails}</button>}
    </div>
  </Modal>
}
