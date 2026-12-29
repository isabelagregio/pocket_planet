import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answerLumi } from '../frontend/src/domain/lumi'
import {
  claimMission, contribute, createDemo, dateKey, deleteTransaction, goalAmount, monthKey, summarizeTransactions, money,
  parseAmount, progress, saveTransaction, validDate, weeklyMission, type Transaction,
} from '../frontend/src/domain/world'

const now = new Date(2026, 11, 29, 12)
const today = dateKey(now)
const month = monthKey(0, now)
const expense = (id: string): Transaction => ({
  id, description: 'Test groceries', amount: 1299, kind: 'expense', category: 'groceries', date: today, note: '',
})

test('amounts parse as minor units and invalid inputs are rejected', () => {
  assert.equal(parseAmount(' 1,29 '), 129)
  assert.equal(parseAmount('0.01'), 1)
  assert.equal(parseAmount('9.9'), 990)
  for (const value of ['', '0', '-0.15', '3.009', '1e3', '1,000.00', '10000000']) assert.equal(parseAmount(value), null)
  assert.equal(validDate('2026-02-30'), false)
  assert.equal(validDate('2028-02-29'), true)
})

test('the demo is reproducible with exactly three calendar months of synthetic data', () => {
  const world = createDemo(now)
  assert.deepEqual(world, createDemo(now))
  const months = [...new Set(world.transactions.map(({ date }) => date.slice(0, 7)))]
  assert.deepEqual(months, ['2026-10', '2026-11', '2026-12'])
  assert.ok(world.transactions.every(({ date }) => date <= today))
  assert.equal(progress(world).stage, 2)
})

test('editing and deleting a transaction updates cash flow and preserves previously earned rewards', () => {
  const world = createDemo(now)
  const summary = summarizeTransactions(world.transactions, month)
  const transaction = expense('first-expense')
  const after = saveTransaction(world, transaction, today)
  const updated = saveTransaction(after, { ...transaction, amount: 4299 }, today)
  assert.equal(progress(after).xp, 120)
  assert.equal(progress(updated).xp, 120)
  assert.equal(summarizeTransactions(updated.transactions, month).balance, summary.balance - 4299)
  const deleted = deleteTransaction(updated, transaction.id)
  assert.equal(summarizeTransactions(deleted.transactions, month).balance, summary.balance)
  assert.equal(progress(deleted).xp, 120)
  const retried = saveTransaction(deleted, transaction, today)
  assert.equal(progress(retried).xp, 120)
})

test('expense XP is bounded per day and income affects only cash flow', () => {
  let world = createDemo(now)
  for (const id of ['one', 'two', 'three']) world = saveTransaction(world, expense(id), today)
  assert.equal(progress(world).xp, 140)
  const income = { ...expense('income'), kind: 'income' as const }
  const withIncome = saveTransaction(world, income, today)
  assert.equal(progress(withIncome).xp, 140)
  assert.equal(summarizeTransactions(withIncome.transactions, month).income - summarizeTransactions(world.transactions, month).income, income.amount)
})

test('goal contributions build progress, never change cash flow, and reject duplicates and overfunding', () => {
  const initial = saveTransaction(createDemo(now), expense('one'), today)
  const goal = initial.goals[0]
  const item = { id: 'first-contribution', amount: 10000, date: today }
  const world = contribute(initial, goal.id, item, today)
  assert.equal(goalAmount(world.goals[0]), goal.initial + item.amount)
  assert.equal(progress(world).stage, 3)
  assert.deepEqual(summarizeTransactions(world.transactions, month), summarizeTransactions(initial.transactions, month))
  assert.equal(contribute(world, goal.id, item, today), world)
  assert.equal(contribute(world, goal.id, { ...item, id: 'too-much', amount: goal.target }, today), world)
  const more = contribute(world, goal.id, { ...item, id: 'second-contribution' }, today)
  assert.equal(goalAmount(more.goals[0]), goal.initial + item.amount * 2)
  assert.equal(progress(more).xp, progress(world).xp)
})

test('weekly mission counts real demo edits by date and awards its prize once', () => {
  let world = createDemo(now)
  assert.equal(claimMission(world, now), world)
  for (const id of ['one', 'two', 'three']) world = saveTransaction(world, expense(id), today)
  assert.equal(weeklyMission(world, now).recorded, 3)
  const claimed = claimMission(world, now)
  assert.equal(weeklyMission(claimed, now).claimed, true)
  assert.equal(progress(claimed).dust - progress(world).dust, 15)
  assert.equal(claimMission(claimed, now), claimed)
})

test('Lumi includes computed and localized figures', () => {
  const world = createDemo(now, 'BRL', 'pt-BR')
  const expected = summarizeTransactions(world.transactions, month)
  const answer = answerLumi(world, 'Como está meu saldo?', undefined, now)
  assert.ok(answer.includes(money(expected.balance, world)))
  assert.ok(answerLumi(world, 'Quais são minhas assinaturas?', undefined, now).includes(money(expected.spending.subscriptions!, world)))
})

test('statements read Wise card spending, review transfers, and skip conversions and foreign currencies', async () => {
  const { previewStatement } = await import('../frontend/src/domain/statement')
  const world = createDemo(now, 'BRL', 'pt-BR')
  const csv = [
    '"TransferWise ID",Date,Amount,Currency,Description,Merchant,"Transaction Details Type","Total fees"',
    'CARD-A,28-12-2026,-34.90,BRL,Card transaction abroad,"Mercado, Central",CARD,0.77',
    'TRANSFER-B,28-12-2026,-100.00,BRL,Sent money to a recipient,,TRANSFER,0',
    'BALANCE-C,27-12-2026,-200.00,BRL,Converted BRL to USD,,BALANCE_CONVERSION,1.20',
    'CARD-D,27-12-2026,-7.30,USD,Another card transaction,Airport Bakery,CARD,0',
    'CARD-E,31-11-2026,-9.90,BRL,Invalid date,Cafe,CARD,0',
    'CARD-F,29-12-2026,-50.00,BRL,ATM cash withdrawal,,CARD_CASH_WITHDRAWAL,0',
  ].join('\r\n')
  const preview = await previewStatement(csv, world, today)
  assert.ok('rows' in preview)
  const [market, transfer, conversion, foreign, invalid, withdrawal] = preview.rows
  assert.ok('transaction' in market)
  assert.equal(market.transaction.description, 'Mercado, Central')
  assert.equal(market.transaction.amount, 3490)
  assert.equal(market.transaction.category, 'groceries')
  assert.equal(market.transaction.kind, 'expense')
  assert.equal(market.review, undefined)
  assert.ok('transaction' in transfer && transfer.review === 'movement')
  assert.ok('issue' in conversion && conversion.issue === 'internal')
  assert.ok('issue' in foreign && foreign.issue === 'currency' && foreign.currency === 'USD')
  assert.ok('issue' in invalid && invalid.issue === 'invalid')
  assert.ok('transaction' in withdrawal && withdrawal.review === 'movement')
})

test('localized statements reconcile repeated imports, keep separate Wise charges and learn from saved categories', async () => {
  const { importStatement, previewStatement } = await import('../frontend/src/domain/statement')
  const world = saveTransaction(createDemo(now, 'BRL'), {
    ...expense('manual'), description: 'Loja "Nuvem"', date: '2026-12-27', amount: 1990, category: 'shopping',
  }, today)
  const csv = [
    'ID da Wise;Data;Valor;Moeda;Descrição;Estabelecimento;Tipo de transação',
    'CARD-A;27/12/2026;-19,90;BRL;Compra com cartão;"Loja ""Nuvem""";DÉBITO',
    'CARD-B;27/12/2026;1.234,56;BRL;Compra com cartão;"Loja ""Nuvem""";DÉBITO',
    'CARD-C;27/12/2026;-19,90;BRL;Compra com cartão;"Loja ""Nuvem""";DÉBITO',
    'CARD-C;27/12/2026;-19,90;BRL;Compra com cartão;"Loja ""Nuvem""";DÉBITO',
  ].join('\r\n')
  const preview = await previewStatement('\uFEFF' + csv, world, today)
  assert.ok('rows' in preview)
  const [similar, distinct, secondSimilar, repeated] = preview.rows
  assert.ok('transaction' in similar && 'transaction' in distinct && 'transaction' in secondSimilar)
  assert.notEqual(similar.transaction.id, secondSimilar.transaction.id)
  assert.equal(similar.review, 'possibleDuplicate')
  assert.equal(similar.transaction.category, 'shopping')
  assert.equal(distinct.transaction.amount, 123456)
  assert.equal(distinct.transaction.kind, 'expense')
  assert.ok('issue' in repeated && repeated.issue === 'duplicate')

  const selected = [distinct.transaction, secondSimilar.transaction]
  const imported = importStatement(world, selected, true, today)
  assert.equal(imported.transactions.length, 3)
  assert.ok(imported.transactions.some(({ id }) => id === 'manual'))
  assert.equal(importStatement(imported, selected, true, today), imported)

  const reimport = await previewStatement(csv, imported, today)
  assert.ok('rows' in reimport)
  assert.ok('issue' in reimport.rows[1] && reimport.rows[1].issue === 'duplicate')
  assert.ok('issue' in reimport.rows[2] && reimport.rows[2].issue === 'duplicate')
})

test('generic CSVs keep identical legitimate rows and reject malformed formats', async () => {
  const { importStatement, previewStatement } = await import('../frontend/src/domain/statement')
  const world = createDemo(now, 'BRL')
  const csv = [
    'data;título;valor',
    '2026-12-29;"iFood\nCentro";-35,50',
    '2026-12-29;"iFood\nCentro";-35,50',
    '2026-12-29;Salário;2.500,00',
  ].join('\n')
  const preview = await previewStatement(csv, world, today)
  assert.ok('rows' in preview)
  const items = preview.rows.flatMap((row) => 'transaction' in row ? [row.transaction] : [])
  assert.equal(items.length, 3)
  assert.notEqual(items[0].id, items[1].id)
  assert.equal(items[0].description, 'iFood Centro')
  assert.equal(items[0].category, 'food')
  assert.equal(items[2].kind, 'income')
  assert.equal(items[2].amount, 250000)
  const imported = importStatement(world, items, true, today)
  assert.deepEqual(await previewStatement(csv, imported, today), {
    rows: items.map((item, index) => ({ record: index + 1, label: item.description, issue: 'duplicate' })),
    usesWorkspaceCurrency: true,
  })
  assert.deepEqual(await previewStatement('date,amount,merchant\n2026-12-29,3,"bad', world, today), { error: 'format' })
  assert.deepEqual(await previewStatement('number,color\n123,green', world, today), { error: 'columns' })
  assert.deepEqual(await previewStatement('data,descrição,valor,tipo\n2026-12-29,Para outra conta,-5,Transferência interna', world, today), {
    rows: [{ record: 1, label: 'Para outra conta', issue: 'internal' }],
    usesWorkspaceCurrency: true,
  })
  const oversized = ['date,description,amount', ...Array<string>(1501).fill('2026-12-29,Grocery,-1')].join('\n')
  assert.deepEqual(await previewStatement(oversized, world, today), { error: 'limit' })
})

test('Wise PDF text uses statement columns, recognizes dates, and deduplicates against CSV', async () => {
  const { readWisePdfPages } = await import('../frontend/src/domain/wise-pdf-layout')
  const { previewStatement, previewStatementRecords, importStatement } = await import('../frontend/src/domain/statement')
  const left = (text: string, y: number, x = 40) => ({ text, x, y, width: text.length * 5 })
  const right = (text: string, y: number, x: number) => ({ ...left(text, y, x - text.length * 5) })
  const pdf = readWisePdfPages([[
    left('Wise Brasil', 30), left('Extrato de saldo em BRL', 55),
    left('Número da conta 00000000', 72),
    left('Descrição', 100), right('Entradas', 100, 348), right('Saídas', 100, 430), right('Saldo', 100, 520),
    left('Transação com cartão de 7,49 USD emitida por Café', 120), right('-34,90', 120, 430), right('799,20', 120, 520),
    left('da Praça', 132), left('28 de dezembro de 2026 Cartão terminado em 0000', 145),
    left('Transação: CARD-SYNTH001', 156),
    left('Tarifa da Wise', 178), right('-0,40', 178, 430), right('834,10', 178, 520),
    left('28 de dezembro de 2026 Transação: FEE-CARD-SYNTH001', 190),
    left('Conversão de BRL para USD', 211), right('-20,00', 211, 430), right('834,50', 211, 520),
    left('27 de dezembro de 2026 Transação: BALANCE-SYNTH102', 223),
  ], [
    left('Wise Payments', 30),
    left('Received money from Example', 65), right('35.00', 65, 348), right('854.50', 65, 520),
    left('December 26, 2026 Transaction: TRANSFER-SYNTH103', 80),
  ]])
  assert.ok('records' in pdf)
  assert.equal(pdf.records.length, 4)
  assert.equal(pdf.records[0].merchant, 'Café da Praça')
  assert.equal(pdf.records[0].date, '2026-12-28')
  assert.equal(pdf.records[3].date, '2026-12-26')
  assert.equal(pdf.records[3].currency, 'BRL')

  const world = createDemo(now, 'BRL')
  const preview = await previewStatementRecords(pdf.records, world, { isWise: true, hasCurrency: true, today })
  assert.ok('rows' in preview)
  const [card, fee, conversion, transfer] = preview.rows
  assert.ok('transaction' in card)
  assert.equal(card.transaction.amount, 3490)
  assert.equal(card.transaction.kind, 'expense')
  assert.equal(card.transaction.category, 'food')
  assert.ok('transaction' in fee && fee.review === 'fee')
  assert.ok('issue' in conversion && conversion.issue === 'internal')
  assert.ok('transaction' in transfer && transfer.review === 'movement')

  const imported = importStatement(world, [card.transaction], false, today)
  const csv = await previewStatement(
    'TransferWise ID,Date,Amount,Currency,Description,Merchant\nCARD-SYNTH001,28-12-2026,-34.90,BRL,Card payment,Example Café', imported, today,
  )
  assert.ok('rows' in csv && 'issue' in csv.rows[0] && csv.rows[0].issue === 'duplicate')
})

test('Wise PDF text requires a recognized layout and rejects incomplete rows', async () => {
  const { readWisePdfPages } = await import('../frontend/src/domain/wise-pdf-layout')
  const line = (text: string, x: number, y: number, width = 30) => ({ text, x, y, width })
  assert.deepEqual(readWisePdfPages([[]]), { error: 'pdfNoText' })
  assert.deepEqual(readWisePdfPages([[line('Unrelated document', 40, 50)]]), { error: 'pdfLayout' })
  const extracted = readWisePdfPages([[
    line('Wise Payments', 40, 30), line('USD statement', 40, 45),
    line('Description', 40, 65), line('Incoming', 310, 65), line('Outgoing', 370, 65), line('Balance', 440, 65),
    line('Card transaction of 29.80 EUR issued by Example Restaurant', 40, 80, 250),
    line('-33.41', 370, 80), line('42.00', 440, 80),
    line('27 December 2026 Transaction: CARD-SYNTH001', 40, 92, 240),
    line('Another charge with no readable balance', 40, 112, 220),
    line('-5.25', 370, 112),
    line('28 December 2026 Transaction: CARD-SYNTH002', 40, 124, 240),
  ]])
  assert.ok('records' in extracted)
  assert.equal(extracted.records[0].amount, '-33.41')
  assert.equal(extracted.records[0].invalid, false)
  assert.equal(extracted.records[1].invalid, true)
})
