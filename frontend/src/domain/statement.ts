import Papa from 'papaparse'
import { dateKey, parseAmount, saveTransaction, suggestCategory, validDate, type Category, type Transaction, type World } from './world'

export const maxStatementBytes = 2 * 1024 * 1024
export const maxPdfStatementBytes = 5 * 1024 * 1024
const maxRecords = 1500

type Issue = 'invalid' | 'currency' | 'internal' | 'duplicate'
type Review = 'movement' | 'possibleDuplicate' | 'fee'
export type StatementRow =
  | { record: number; label: string; issue: Issue; currency?: string }
  | { record: number; transaction: Transaction; review?: Review }
export type StatementPreview =
  | { rows: StatementRow[]; usesWorkspaceCurrency?: true }
  | { error: 'format' | 'columns' | 'limit' | 'empty' | 'pdfLayout' | 'pdfNoText' | 'pdfPassword' | 'pdfFormat' | 'pdfLimit' }

const columnNames = {
  date: ['date', 'data', 'transaction date', 'data da transacao', 'data de transacao', 'posting date'],
  amount: ['amount', 'valor', 'montante', 'transaction amount', 'valor da transacao'],
  description: ['description', 'descricao', 'historico', 'title', 'titulo', 'memo', 'transaction description', 'descricao da transacao'],
  currency: ['currency', 'moeda', 'currency code', 'codigo da moeda'],
  merchant: ['merchant', 'payee merchant', 'estabelecimento', 'comerciante', 'nome do estabelecimento'],
  reference: ['transferwise id', 'wise id', 'id da transferwise', 'id da wise', 'transaction id', 'id da transacao', 'id'],
  direction: ['transaction type', 'tipo de transacao', 'direction', 'direcao', 'tipo', 'kind'],
  details: ['transaction details type', 'tipo de detalhe da transacao', 'tipo de detalhes da transacao'],
}

export type StatementRecord = Record<keyof typeof columnNames, string> & { invalid?: boolean; review?: Review }

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function readDate(text: string) {
  const dayFirst = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text)
  const date = dayFirst ? `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}` : text
  return validDate(date) ? date : null
}

function readAmount(text: string) {
  const signed = /^(?<sign>[+\-−])?\s*(?<digits>\d[\d.,]*)$/u.exec(text)
  if (!signed?.groups) return null
  const { sign, digits } = signed.groups
  let value = digits
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(digits)) value = digits.replaceAll('.', '')
  if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(digits)) value = digits.replaceAll(',', '')
  const amount = parseAmount(value)
  return amount === null ? null : { amount, negative: sign === '-' || sign === '−' }
}

function movementType(description: string, details: string, reference: string) {
  const text = normalize(description)
  if (/^(?:balance[ _-]*conversion|currency[ _-]*conversion|internal[ _-]*transfer|transferencia[ _-]*interna|conversao[ _-]*de[ _-]*moeda)$/.test(details) ||
      /^conversion[_-]/i.test(reference) ||
      /^(?:converted|conversion|currency exchange|converted money|conversao|converteu|convertido|cambio|transferencia (?:interna|entre (?:suas|minhas|contas))|moved money (?:to|from)|movimentacao entre)\b/.test(text)) {
    return 'internal'
  }
  if (/\b(?:refund|reversal|estorno|reembolso|withdrawal|saque)\b/.test(`${text} ${details.replace(/[_-]/g, ' ')}`)) return 'movement'
  if (/^card(?:[ _-](?:transaction|payment|purchase))?$/.test(details) ||
      /^card[_-]/i.test(reference) || /^(?:card (?:purchase|payment|transaction)|compra (?:com|no|por) cartao|pagamento com cartao)\b/.test(text)) {
    return undefined
  }
  if (/\b(?:transfer|transferencia|pix|deposit|deposito|withdrawal|saque|topup|top up|refund|reversal|estorno|reembolso|aporte)\b/.test(details.replace(/[_-]/g, ' ')) ||
      /^(?:balance|transfer|pix|deposit|withdrawal|topup|refund|reversal)[_-]/i.test(reference) ||
      /^(?:pix|transfer|transferencia|deposito|saque|reembolso|estorno|refund|sent money|received money|added money|top[ -]?up|envio de dinheiro|recebimento de dinheiro)\b/.test(text)) {
    return 'movement'
  }
}

function contentKey(transaction: Pick<Transaction, 'date' | 'amount' | 'kind' | 'description'>) {
  return JSON.stringify([transaction.date, transaction.amount, transaction.kind, normalize(transaction.description)])
}

async function statementId(key: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return 'statement-' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function previewStatement(text: string, world: World, today = dateKey()): Promise<StatementPreview> {
  if (text.trim() === '') return { error: 'empty' }
  const parsed = Papa.parse<string[]>(text, {
    delimitersToGuess: [',', ';', '\t'],
    skipEmptyLines: 'greedy',
    preview: maxRecords + 2,
  })
  if (parsed.errors.length > 0) return { error: 'format' }
  if (parsed.meta.truncated || parsed.data.length > maxRecords + 1) return { error: 'limit' }
  const [header, ...data] = parsed.data
  if (!header || !data.length) return { error: 'empty' }
  const headers = header.map(normalize)
  const index = (field: keyof typeof columnNames) => columnNames[field].map((name) => headers.indexOf(name)).find((i) => i >= 0) ?? -1
  const columns = {
    date: index('date'), amount: index('amount'), description: index('description'), currency: index('currency'),
    merchant: index('merchant'), reference: index('reference'), direction: index('direction'), details: index('details'),
  }
  if (columns.date < 0 || columns.amount < 0 || (columns.description < 0 && columns.merchant < 0)) return { error: 'columns' }
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) return { error: 'columns' }
  const isWise = /\b(?:transferwise|wise)\b/.test(headers[columns.reference] ?? '')
  if (isWise && columns.currency < 0) return { error: 'columns' }
  const records = data.map((row): StatementRecord => {
    const value = (field: keyof typeof columns) => row[columns[field]]?.trim() ?? ''
    return {
      date: value('date'), amount: value('amount'), description: value('description'), currency: value('currency'),
      merchant: value('merchant'), reference: value('reference'), direction: value('direction'), details: value('details'),
      invalid: row.length !== header.length,
    }
  })
  return previewStatementRecords(records, world, { isWise, hasCurrency: columns.currency >= 0, today })
}

export async function previewStatementRecords(records: StatementRecord[], world: World,
  { isWise, hasCurrency, today = dateKey() }: { isWise: boolean; hasCurrency: boolean; today?: string }): Promise<StatementPreview> {
  if (records.length > maxRecords) return { error: 'limit' }
  const existingIds = new Set(world.transactions.map(({ id }) => id))
  const existingContents = new Set<string>()
  const knownCategories = new Map<string, Category>()
  for (const transaction of [...world.transactions].reverse().sort((a, b) => b.date.localeCompare(a.date))) {
    if (transaction.id.startsWith('demo-')) continue
    if (!transaction.id.startsWith('statement-')) existingContents.add(contentKey(transaction))
    const merchant = normalize(transaction.description)
    if (!knownCategories.has(merchant)) knownCategories.set(merchant, transaction.category)
  }
  const seen = new Set<string>()
  const occurrences = new Map<string, number>()
  const rows = await Promise.all(records.map(async (row, index): Promise<StatementRow> => {
    const record = index + 1
    const date = readDate(row.date)
    const amount = readAmount(row.amount)
    const merchant = row.merchant
    const narrative = row.description
    const label = (merchant || narrative).replace(/\s+/g, ' ').slice(0, 80)
    if (!date || date > today || !amount || !label || row.invalid) return { record, label, issue: 'invalid' }

    const currency = hasCurrency ? row.currency.toUpperCase() : world.currency
    if (!/^[A-Z]{3}$/.test(currency)) return { record, label, issue: 'invalid' }
    if (currency !== world.currency) return { record, label, issue: 'currency', currency }

    const direction = normalize(row.direction)
    const debit = /^(?:debit|debito|out|outgoing|expense|saida|despesa)$/.test(direction)
    const credit = /^(?:credit|credito|in|incoming|income|entrada|receita)$/.test(direction)
    if (credit && amount.negative) return { record, label, issue: 'invalid' }
    const kind = amount.negative || debit ? 'expense' : 'income'
    const reference = row.reference
    const details = normalize(row.details)
    const movement = movementType(narrative || label, details || direction, reference)
    if (movement === 'internal') return { record, label, issue: 'internal' }

    const category = knownCategories.get(normalize(label)) ?? suggestCategory(label) ?? suggestCategory(narrative) ?? 'other'
    const transaction = { date, description: label, amount: amount.amount, kind, category, note: '' } satisfies Omit<Transaction, 'id'>
    const content = contentKey(transaction)
    const kindOfFee = /(?:^|[ _-])(?:fee|tarifa)(?:[ _-]|$)/.test(details) ? 'fee' : 'entry'
    const identity = reference && isWise ? ['wise', reference, kind, kindOfFee] : ['csv', reference, content]
    const key = JSON.stringify([currency, identity])
    const ordinal = reference ? 0 : (occurrences.get(key) ?? 0) + 1
    if (!reference) occurrences.set(key, ordinal)
    const id = await statementId(`${key}:${ordinal}`)
    if (existingIds.has(id)) return { record, label, issue: 'duplicate' }
    const cardCredit = kind === 'income' && /^card[_-]/i.test(reference) ? 'movement' : undefined
    const review = existingContents.has(content) ? 'possibleDuplicate' : row.review ?? movement ?? cardCredit
    return { record, transaction: { ...transaction, id }, review }
  }))

  const checked = rows.map((row): StatementRow => {
    if (!('transaction' in row)) return row
    const { id, description } = row.transaction
    if (seen.has(id)) return { record: row.record, label: description, issue: 'duplicate' }
    seen.add(id)
    return row
  })
  return { rows: checked, ...(!hasCurrency && { usesWorkspaceCurrency: true }) }
}

export function importStatement(world: World, transactions: Transaction[], removeSamples: boolean, today = dateKey()) {
  const existing = new Set(world.transactions.map(({ id }) => id))
  let next = world
  for (const transaction of transactions) {
    if (!transaction.id.startsWith('statement-') || existing.has(transaction.id)) continue
    existing.add(transaction.id)
    next = saveTransaction(next, transaction, today)
  }

  if (next !== world && removeSamples) {
    return { ...next, transactions: next.transactions.filter(({ id }) => !id.startsWith('demo-')) }
  }
  return next
}
