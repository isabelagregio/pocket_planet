export const categories = [
  'food', 'groceries', 'transport', 'housing', 'health', 'education',
  'entertainment', 'shopping', 'travel', 'subscriptions', 'other',
] as const

export type Category = (typeof categories)[number]
export type Currency = 'USD' | 'BRL' | 'CAD' | 'EUR'
export type Language = 'en' | 'pt-BR'
export type Stage = 1 | 2 | 3
export type Transaction = {
  id: string
  description: string
  date: string
  amount: number
  kind: 'expense' | 'income'
  category: Category
  note: string
}
export type Contribution = { id: string; amount: number; date: string }
export type Goal = {
  id: string
  kind: 'lighthouse' | 'garden'
  target: number
  initial: number
  contributions: Contribution[]
}
type Reward = { id: string; kind: 'expense' | 'contribution' | 'mission'; date: string; xp: number; dust: number }

export type World = {
  version: 1
  name: string
  currency: Currency
  language: Language
  transactions: Transaction[]
  goals: Goal[]
  rewards: Reward[]
  night: boolean
}

export const storageKey = 'pocket-planet.demo.v1'
const baseXp = 100
const baseDust = 240

export function dateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function monthKey(offset = 0, date = new Date()) {
  return dateKey(new Date(date.getFullYear(), date.getMonth() + offset, 1)).slice(0, 7)
}

const demoRows: [string, number, Category, number][] = [
  ['Studio payroll', 320000, 'other', 1],
  ['Apartment rent', 95000, 'housing', 2],
  ['Greenway Market', 8235, 'groceries', 4],
  ['City transit pass', 6500, 'transport', 5],
  ['Moonbean Coffee', 1440, 'food', 6],
  ['Spotify Premium', 1199, 'subscriptions', 7],
  ['Corner Table', 4800, 'food', 8],
  ['Internet & electricity', 11000, 'housing', 10],
  ['Northside Pharmacy', 2850, 'health', 11],
  ['Greenway Market', 9880, 'groceries', 13],
  ['Freelance illustration', 35000, 'other', 15],
  ['Headspace', 1299, 'subscriptions', 16],
  ['Bookshop on Elm', 3650, 'shopping', 17],
  ['Night Market Cinema', 2700, 'entertainment', 18],
  ['Campus workshop', 4500, 'education', 20],
  ['Basil & Thyme', 5250, 'food', 21],
  ['Weekend groceries', 7600, 'groceries', 23],
  ['Train to Lakeside', 3800, 'transport', 24],
  ['Moonbean Coffee', 1825, 'food', 26],
  ['Community art fair', 5800, 'entertainment', 28],
]

export function createDemo(now = new Date(), currency: Currency = 'USD', language: Language = 'en'): World {
  const transactions: Transaction[] = []
  for (const offset of [-2, -1, 0]) {
    const month = monthKey(offset, now)
    for (const [index, [description, amount, category, day]] of demoRows.entries()) {
      const kind = index === 0 || index === 10 ? 'income' : 'expense'
      const visibleDay = offset === 0 ? Math.min(day, now.getDate()) : day
      const variation = kind === 'expense' && index > 1 ? 1 + offset * 0.035 * ((index % 3) - 1) : 1
      transactions.push({
        id: `demo-${month}-${index}`,
        description,
        amount: Math.round(amount * variation),
        date: `${month}-${String(visibleDay).padStart(2, '0')}`,
        category,
        kind,
        note: '',
      })
    }
  }
  return {
    version: 1,
    name: 'Verdantia',
    currency,
    language,
    transactions,
    goals: [
      { id: 'rainy-day', kind: 'lighthouse', target: 200000, initial: 128000, contributions: [] },
      { id: 'japan', kind: 'garden', target: 150000, initial: 58500, contributions: [] },
    ],
    rewards: [],
    night: false,
  }
}

export function loadWorld() {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored) {
      const world = JSON.parse(stored) as World
      if (world.version === 1 && Array.isArray(world.transactions) && Array.isArray(world.goals) &&
          Array.isArray(world.rewards) && typeof world.name === 'string' &&
          ['en', 'pt-BR'].includes(world.language) && ['USD', 'BRL', 'CAD', 'EUR'].includes(world.currency)) {
        return world
      }
    }
  } catch {
    // A new demo is usable when the browser blocks storage or the record is invalid.
  }
  return createDemo()
}

export function saveWorld(world: World) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(world))
    return true
  } catch {
    return false
  }
}

export function parseAmount(input: string) {
  const normalized = input.trim().replace(',', '.')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalized)) return null
  const [whole, fraction = ''] = normalized.split('.')
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return amount > 0 ? amount : null
}

export function parseExpenseShortcut(input: string) {
  const text = input.trim()
  const leading = /^(\d{1,7}(?:[.,]\d{1,2})?)\s+(.+)$/u.exec(text)
  const trailing = /^(.+?)\s+(\d{1,7}(?:[.,]\d{1,2})?)$/u.exec(text)
  if (!leading && !trailing) return null

  const description = (leading?.[2] ?? trailing?.[1] ?? '').trim()
  const amount = parseAmount(leading?.[1] ?? trailing?.[2] ?? '')
  if (!amount || !/\p{L}/u.test(description)) return null
  return { description, amount }
}

export function recentExpenseChoices(transactions: Transaction[]) {
  const byDate = transactions.filter(({ kind }) => kind === 'expense').reverse().sort((a, b) => b.date.localeCompare(a.date))
  const used = new Set<string>()
  const choices: Pick<Transaction, 'id' | 'description' | 'category'>[] = []
  for (const { id, description, category } of byDate) {
    const merchant = description.trim().replace(/\s+/g, ' ').toLowerCase()
    if (used.has(merchant)) continue
    used.add(merchant)
    choices.push({ id, description, category })
    if (choices.length === 3) break
  }
  return choices
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  return !Number.isNaN(date.getTime()) && dateKey(date) === value
}

export function money(amount: number, world: Pick<World, 'currency' | 'language'>, fraction = 2) {
  return new Intl.NumberFormat(world.language, {
    style: 'currency', currency: world.currency, minimumFractionDigits: fraction, maximumFractionDigits: fraction,
  }).format(amount / 100)
}

export function calendarDate(value: string, language: Language, includeYear = false) {
  return new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', ...(includeYear && { year: 'numeric' }) })
    .format(new Date(`${value}T12:00:00`))
}

export function monthLabel(value: string, language: Language) {
  return new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' })
    .format(new Date(`${value}-01T12:00:00`))
}

export function summarizeTransactions(transactions: Transaction[], month?: string) {
  const spending: Partial<Record<Category, number>> = {}
  let income = 0
  let expenses = 0
  for (const transaction of transactions) {
    if (month && transaction.date.slice(0, 7) !== month) continue
    if (transaction.kind === 'income') {
      income += transaction.amount
    } else {
      expenses += transaction.amount
      spending[transaction.category] = (spending[transaction.category] ?? 0) + transaction.amount
    }
  }
  const balance = income - expenses
  return { income, expenses, balance, spending, rate: income ? Math.round(balance / income * 100) : null }
}

export function progress(world: World) {
  const xp = world.rewards.reduce((total, reward) => total + reward.xp, baseXp)
  const dust = world.rewards.reduce((total, reward) => total + reward.dust, baseDust)
  const stage: Stage = xp >= 150 ? 3 : xp >= 60 ? 2 : 1
  return { xp, dust, stage, next: stage === 1 ? 60 : stage === 2 ? 150 : null }
}

export function goalAmount(goal: Goal) {
  return goal.contributions.reduce((total, contribution) => total + contribution.amount, goal.initial)
}

export function goalPercent(goal: Goal) {
  return Math.min(100, Math.floor(goalAmount(goal) / goal.target * 100))
}

const rewards = {
  expense: { xp: 20, dust: 8, limit: 2 },
  contribution: { xp: 30, dust: 12, limit: 1 },
  mission: { xp: 25, dust: 15, limit: 1 },
}

function earn(world: World, id: string, kind: Reward['kind'], date: string) {
  const { xp, dust, limit } = rewards[kind]
  if (world.rewards.some((reward) => reward.id === id) ||
      world.rewards.filter((reward) => reward.kind === kind && reward.date === date).length >= limit) return world
  return { ...world, rewards: [...world.rewards, { id, kind, date, xp, dust }] }
}

export function saveTransaction(world: World, transaction: Transaction, today = dateKey()) {
  if (!Number.isSafeInteger(transaction.amount) || transaction.amount <= 0 ||
      !validDate(transaction.date) || transaction.date > today || !transaction.description.trim()) return world
  const existing = world.transactions.some(({ id }) => id === transaction.id)
  const updated = {
    ...world,
    transactions: existing
      ? world.transactions.map((item) => item.id === transaction.id ? transaction : item)
      : [...world.transactions, transaction],
  }
  return existing || transaction.kind === 'income'
    ? updated : earn(updated, `expense-${transaction.id}`, 'expense', today)
}

export function deleteTransaction(world: World, id: string) {
  return { ...world, transactions: world.transactions.filter((transaction) => transaction.id !== id) }
}

export function contribute(world: World, goalId: string, contribution: Contribution, today = dateKey()) {
  const goal = world.goals.find(({ id }) => id === goalId)
  if (!goal || !Number.isSafeInteger(contribution.amount) || contribution.amount <= 0 ||
      contribution.amount > goal.target - goalAmount(goal) || !validDate(contribution.date) ||
      contribution.date > today || world.goals.some((item) => item.contributions.some(({ id }) => id === contribution.id))) {
    return world
  }
  const updated = {
    ...world,
    goals: world.goals.map((item) => item.id === goalId
      ? { ...item, contributions: [...item.contributions, contribution] } : item),
  }
  return earn(updated, `contribution-${contribution.id}`, 'contribution', today)
}

function weekStart(date: Date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7)
  return dateKey(monday)
}

export function weeklyMission(world: World, now = new Date()) {
  const start = weekStart(now)
  const endDate = new Date(`${start}T12:00:00`)
  endDate.setDate(endDate.getDate() + 6)
  const end = dateKey(endDate)
  const recorded = world.transactions.filter((transaction) => !transaction.id.startsWith('demo-') &&
    transaction.kind === 'expense' && transaction.date >= start && transaction.date <= dateKey(now)).length
  const id = `mission-log-${start}`
  return { id, recorded: Math.min(3, recorded), target: 3, claimed: world.rewards.some((reward) => reward.id === id), end }
}

export function claimMission(world: World, now = new Date()) {
  const mission = weeklyMission(world, now)
  return mission.recorded === mission.target ? earn(world, mission.id, 'mission', dateKey(now)) : world
}

export function suggestCategory(description: string): Category | undefined {
  const text = description.toLowerCase()
  if (/uber\s*eats|ifood|rappi/.test(text)) return 'food'
  if (/\b(?:uber|lyft|train|transit|bus)\b|metrô|metrocard/.test(text)) return 'transport'
  if (/spotify|netflix|headspace|disney|apple music|amazon prime/.test(text)) return 'subscriptions'
  if (/mercado\s*livre|shopee|magalu/.test(text)) return 'shopping'
  if (/grocery|groceries|market|carrefour|mercado/.test(text)) return 'groceries'
  if (/coffee|café|restaurant|pizza|delivery|jantar|padaria|lanchonete/.test(text)) return 'food'
  if (/pharmacy|farm[áa]cia|cl[ií]nic|drogasil|droga\s*raia/.test(text)) return 'health'
  return undefined
}
