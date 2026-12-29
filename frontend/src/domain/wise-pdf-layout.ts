import type { StatementRecord } from './statement'

export type PdfTextRun = { text: string; x: number; y: number; width: number }
type PdfLine = { y: number; runs: PdfTextRun[] }
type Columns = { incoming: number; outgoing: number; balance: number; amountStart: number }
type MoneyColumn = 'incoming' | 'outgoing' | 'balance'

const columnLabels = {
  incoming: /^(?:incoming|money in|paid in|credit|credits|entrada|entradas|credito|creditos|recebido|recebimentos|valor recebido)$/,
  outgoing: /^(?:outgoing|money out|paid out|debit|debits|saida|saidas|debito|debitos|enviado|envios|valor enviado)$/,
  balance: /^(?:balance|running balance|saldo|saldo da conta)$/,
}
const months = [
  ['jan', 'january', 'janeiro'], ['feb', 'fev', 'february', 'fevereiro'], ['mar', 'march', 'marco'],
  ['apr', 'abr', 'april', 'abril'], ['may', 'mai', 'maio'], ['jun', 'june', 'junho'],
  ['jul', 'july', 'julho'], ['aug', 'ago', 'august', 'agosto'], ['sep', 'sept', 'set', 'september', 'setembro'],
  ['oct', 'out', 'october', 'outubro'], ['nov', 'november', 'novembro'], ['dec', 'dez', 'december', 'dezembro'],
]
const monthNumbers = new Map(months.flatMap((names, index) =>
  names.map((name) => [name, String(index + 1).padStart(2, '0')] as const)))

function fold(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()
}

function pageLines(runs: PdfTextRun[]) {
  const lines: PdfLine[] = []
  for (const run of [...runs].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = lines.at(-1)
    if (last && run.y - last.y <= 2.5) last.runs.push(run)
    else lines.push({ y: run.y, runs: [run] })
  }
  return lines.map(({ y, runs }) => ({ y, runs: runs.sort((a, b) => a.x - b.x) }))
}

function lineText(line: PdfLine) {
  return line.runs.map(({ text }) => text).join(' ').replace(/\s+/g, ' ').trim()
}

function currencyHeading(text: string) {
  return (/^([A-Z]{3}) (?:balance(?: on)?|statement|extrato|saldo)\b/i.exec(text)?.[1] ??
    /^(?:extrato(?:\s+(?:da conta|de saldo))?|statement|saldo|balance)(?:\s+(?:em moeda|em|de|in|for))?\s+([A-Z]{3})\b/i.exec(text)?.[1])?.toUpperCase()
}

function readColumns(line: PdfLine): Columns | undefined {
  const right = (pattern: RegExp) => {
    const run = line.runs.find(({ text }) => pattern.test(fold(text)))
    return run && run.x + run.width
  }
  const incoming = right(columnLabels.incoming)
  const outgoing = right(columnLabels.outgoing)
  const balance = right(columnLabels.balance)
  if (incoming === undefined || outgoing === undefined || balance === undefined ||
      outgoing - incoming < 15 || balance - outgoing < 15) return
  return { incoming, outgoing, balance, amountStart: incoming - Math.min(55, (outgoing - incoming) * 0.7) }
}

function readPostedDate(text: string) {
  const value = fold(text).replace(/^(?:data|date)\s*:\s*/, '')
  const iso = /^(\d{4}-\d{2}-\d{2})\b/.exec(value)
  if (iso) return iso[1]
  const numeric = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(value)
  if (numeric) return `${numeric[3]}-${numeric[2].padStart(2, '0')}-${numeric[1].padStart(2, '0')}`
  const dayFirst = /^(\d{1,2})(?: de)? ([a-z]+)\.?(?: de)? (\d{4})\b/.exec(value)
  const monthFirst = /^([a-z]+)\.? (\d{1,2}),? (\d{4})\b/.exec(value)
  const month = monthNumbers.get(dayFirst?.[2] ?? monthFirst?.[1] ?? '')
  const day = dayFirst?.[1] ?? monthFirst?.[2]
  const year = dayFirst?.[3] ?? monthFirst?.[3]
  if (month && day && year) return `${year}-${month}-${day.padStart(2, '0')}`
}

function readReference(text: string) {
  return /\b(?:transaction|transacao)(?:\s+id)?\s*:\s*([a-z][a-z0-9]*(?:-[a-z0-9]+)+)\b/.exec(fold(text))?.[1]?.toUpperCase()
}

function numericCells(line: PdfLine, columns: Columns, currency: string) {
  const cells = new Map<MoneyColumn, string[]>()
  for (const run of line.runs) {
    const right = run.x + run.width
    if (right < columns.amountStart || run.x < columns.amountStart - 35) continue
    const number = run.text.replace(/(?:\b(?:USD|BRL|CAD|EUR|GBP)\b|(?:R|CA|US|C)?\$|[£€])/gi, '').trim()
    if (!/^[+\-−]?\s*\d[\d.,]*$/.test(number)) continue
    const code = run.text.match(/\b(?:USD|BRL|CAD|EUR|GBP)\b/i)?.[0]
    if (code && code.toUpperCase() !== currency) continue
    let column: MoneyColumn = 'incoming'
    if (right > (columns.incoming + columns.outgoing) / 2) column = 'outgoing'
    if (right > (columns.outgoing + columns.balance) / 2) column = 'balance'
    if (Math.abs(right - columns[column]) > 30) continue
    cells.set(column, [...(cells.get(column) ?? []), number])
  }
  return cells
}

function emptyRecord(currency: string, description: string): StatementRecord {
  return { date: '', amount: '', description, currency, merchant: '', reference: '', direction: '', details: '' }
}

function finalize(record: StatementRecord) {
  const merchant = /(?:\bissued by\b|\bemitid[ao] por\b|\brealizad[ao] em\b|\bfeito em\b)\s+(.+)$/i.exec(record.description)?.[1]
  const fee = /^FEE-/.test(record.reference) || /^(?:wise charges|wise fees|tarifa(?:s)? (?:da|de) wise)/.test(fold(record.description))
  return {
    ...record,
    merchant: merchant ?? '',
    invalid: record.invalid || !record.reference || !record.date,
    ...(fee && { review: 'fee' as const }),
  }
}

export function readWisePdfPages(pages: PdfTextRun[][]):
  { records: StatementRecord[] } | { error: 'pdfNoText' | 'pdfLayout' | 'empty' } {
  if (!pages.length || pages.some((page) => !page.some(({ text }) => text.trim()))) return { error: 'pdfNoText' }
  const linesByPage = pages.map(pageLines)
  if (!linesByPage.some((page) => page.some((line) => /\bwise\b/.test(fold(lineText(line)))))) return { error: 'pdfLayout' }

  let currency: string | undefined
  let columns: Columns | undefined
  let pending: StatementRecord | undefined
  let draftY = 0
  let sawTable = false
  const records: StatementRecord[] = []

  function finishPending() {
    if (pending) records.push(finalize(pending))
    pending = undefined
  }

  for (const lines of linesByPage) {
    const pageCurrencies = new Set(lines.flatMap((line) => currencyHeading(lineText(line)) ?? []))
    if (pageCurrencies.size > 1) return { error: 'pdfLayout' }
    const newCurrency = [...pageCurrencies][0]
    if (newCurrency && newCurrency !== currency) {
      finishPending()
      currency = newCurrency
      columns = undefined
    }
    const headerIndex = lines.findIndex((line) => Boolean(readColumns(line)))
    if (headerIndex >= 0) {
      columns = readColumns(lines[headerIndex])
      sawTable = true
    }
    const activeColumns = columns
    if (!activeColumns || !currency) continue

    for (const line of lines.slice(headerIndex + 1)) {
      const all = lineText(line)
      const cells = numericCells(line, activeColumns, currency)
      const outgoing = cells.get('outgoing') ?? []
      const incoming = cells.get('incoming') ?? []
      const balance = cells.get('balance') ?? []
      const description = line.runs.filter(({ x }) => x < activeColumns.amountStart - 10)
        .map(({ text }) => text).join(' ').replace(/\s+/g, ' ').trim()
      const date = readPostedDate(all)
      const reference = readReference(all)
      if (incoming.length || outgoing.length) {
        finishPending()
        pending = emptyRecord(currency, description)
        pending.direction = outgoing.length ? 'debit' : 'credit'
        pending.amount = (outgoing[0] ?? incoming[0]) ?? ''
        pending.invalid = incoming.length + outgoing.length !== 1 || balance.length !== 1 || !description
        draftY = line.y
      }
      if (pending && (date || reference)) {
        if (date) pending.date = date
        if (reference) pending.reference = reference
      } else if (!pending && reference) {
        records.push({ ...emptyRecord(currency, ''), reference, invalid: true })
      } else if (pending && !pending.date && !pending.reference && line.y > draftY + 2 && line.y < draftY + 25 &&
          !incoming.length && !outgoing.length && description && !balance.length) {
        pending.description += ` ${description}`
      }
    }
    finishPending()
  }
  if (!currency || !sawTable) return { error: 'pdfLayout' }
  if (!records.length) return { error: 'empty' }
  if (records.every((record) => record.invalid)) return { error: 'pdfLayout' }
  return { records }
}
