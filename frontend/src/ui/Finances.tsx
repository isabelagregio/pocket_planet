import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, BarChart3, FileUp, Pencil, Search, Trash2 } from 'lucide-react'
import {
  calendarDate, categories, money, monthKey, monthLabel, summarizeTransactions, type Category, type Transaction, type World,
} from '../domain/world'
import { categoryName, labels } from '../i18n'
import { IconButton, ProgressBar } from './common'
import { StatementDialog } from './StatementDialog'

export function Finances({ world, onEdit, onDelete, onImport }: {
  world: World; onEdit: (transaction: Transaction) => void; onDelete: (transaction: Transaction) => void
  onImport: (transactions: Transaction[], removeSamples: boolean) => boolean
}) {
  const copy = labels(world.language)
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState(monthKey())
  const [kind, setKind] = useState('all')
  const [category, setCategory] = useState('all')
  const [importOpen, setImportOpen] = useState(false)
  const months = [...new Set([monthKey(), monthKey(-1), monthKey(-2), ...world.transactions.map(({ date }) => date.slice(0, 7))])].sort().reverse()
  const summary = summarizeTransactions(world.transactions, month === 'all' ? undefined : month)
  const groups = (Object.entries(summary.spending) as [Category, number][]).sort((a, b) => b[1] - a[1])
  const history = [monthKey(-2), monthKey(-1), monthKey()].map((key) => ({
    key, ...summarizeTransactions(world.transactions, key),
  }))
  const max = Math.max(...history.flatMap(({ income, expenses }) => [income, expenses]), 1)
  const rows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase(world.language)
    return world.transactions.filter((item) => (month === 'all' || item.date.slice(0, 7) === month) &&
      (kind === 'all' || item.kind === kind) && (category === 'all' || item.category === category) &&
      `${item.description} ${item.note} ${categoryName(item.category, world.language)}`.toLocaleLowerCase(world.language).includes(normalized))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [world.transactions, world.language, month, kind, category, query])

  return <div className="finance-page">
    <section className="metric-strip" aria-label={copy.financial}>
      {[
        { label: copy.income, amount: summary.income, icon: ArrowDownLeft, tone: 'mint-icon' },
        { label: copy.expenses, amount: summary.expenses, icon: ArrowUpRight, tone: 'peach-icon' },
        { label: copy.flow, amount: summary.balance, icon: BarChart3, tone: 'lilac-icon' },
      ].map(({ label, amount, icon: Icon, tone }) => <div className="panel metric" key={label}>
        <span className={`heading-icon ${tone}`}><Icon size={20} /></span>
        <div><span>{label}</span><strong>{money(amount, world)}</strong></div>
      </div>)}
    </section>
    <div className="finance-charts">
      <section className="panel historical-chart"><h2>{copy.trend}</h2>
        <div className="chart-columns">
          {history.map(({ key, income, expenses }) => <figure key={key}>
            <div className="bar-pair">
              <div className="chart-bar income-bar" tabIndex={0} style={{ '--bar': `${income / max * 100}%` } as React.CSSProperties}
                aria-label={`${copy.income} ${money(income, world)}`}><span>{money(income, world)}</span></div>
              <div className="chart-bar expense-bar" tabIndex={0} style={{ '--bar': `${expenses / max * 100}%` } as React.CSSProperties}
                aria-label={`${copy.expenses} ${money(expenses, world)}`}><span>{money(expenses, world)}</span></div>
            </div>
            <figcaption>{monthLabel(key, world.language)}</figcaption>
          </figure>)}
        </div>
        <div className="chart-legend"><span><i />{copy.income}</span><span><i />{copy.expenses}</span></div>
      </section>
      <section className="panel categories-chart"><h2>{copy.spentBy}</h2>
        <div className="category-rows">
          {groups.length ? groups.map(([key, amount]) => <div className="category-row" key={key}>
            <div><span>{categoryName(key, world.language)}</span><strong>{money(amount, world)}</strong></div>
            <ProgressBar value={amount / summary.expenses * 100} label={categoryName(key, world.language)} />
          </div>) : <p className="empty-state">{copy.noCategories}</p>}
        </div>
      </section>
    </div>
    <section className="panel transaction-list">
      <div className="section-heading transaction-heading"><h2>{copy.transactions}</h2>
        <button type="button" className="button button-quiet" onClick={() => setImportOpen(true)}>
          <FileUp size={16} />{copy.importStatement}
        </button>
      </div>
      <div className="filters">
        <label className="search"><Search size={17} /><input aria-label={copy.search} placeholder={copy.search} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <select aria-label={copy.date} value={month} onChange={(event) => setMonth(event.target.value)}>
          <option value="all">{copy.allMonths}</option>
          {months.map((value) => <option value={value} key={value}>{monthLabel(value, world.language)}</option>)}
        </select>
        <select aria-label={copy.allTypes} value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="all">{copy.allTypes}</option><option value="expense">{copy.expenses}</option><option value="income">{copy.income}</option>
        </select>
        <select aria-label={copy.category} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">{copy.allCategories}</option>
          {categories.map((value) => <option value={value} key={value}>{categoryName(value, world.language)}</option>)}
        </select>
      </div>
      {rows.length ? <ul className="transaction-rows">{rows.map((transaction) => {
        const isIncome = transaction.kind === 'income'
        return <li key={transaction.id}>
          <span className={`transaction-icon ${isIncome ? 'income-arrow' : 'expense-arrow'}`}>
            {isIncome ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}
          </span>
          <div className="transaction-caption"><strong>{transaction.description}</strong><small>
            {categoryName(transaction.category, world.language)} · {calendarDate(transaction.date, world.language)}
          </small></div>
          <strong className={`transaction-amount ${isIncome ? 'positive' : ''}`}>{isIncome ? '+' : '−'}{money(transaction.amount, world)}</strong>
          <div className="transaction-actions">
            <IconButton label={`${copy.edit} ${transaction.description}`} onClick={() => onEdit(transaction)}><Pencil size={15} /></IconButton>
            <IconButton label={`${copy.delete} ${transaction.description}`} onClick={() => onDelete(transaction)}><Trash2 size={15} /></IconButton>
          </div>
        </li>
      })}</ul> : <p className="empty-state">{copy.noMatches}</p>}
    </section>
    {importOpen && <StatementDialog world={world} onClose={() => setImportOpen(false)} onImport={(transactions, removeSamples) => {
      if (!onImport(transactions, removeSamples)) return false
      setImportOpen(false)
      setQuery('')
      setKind('all')
      setCategory('all')
      setMonth('all')
      return true
    }} />}
  </div>
}
