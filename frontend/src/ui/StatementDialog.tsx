import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { FileUp, ShieldCheck } from 'lucide-react'
import { maxPdfStatementBytes, maxStatementBytes, previewStatement, type StatementPreview } from '../domain/statement'
import { calendarDate, categories, money, type Category, type Transaction, type World } from '../domain/world'
import { categoryName, labels } from '../i18n'
import { Modal } from './common'

const pageSize = 25

export function StatementDialog({ world, onClose, onImport }:
  { world: World; onClose: () => void; onImport: (transactions: Transaction[], removeSamples: boolean) => boolean }) {
  const copy = labels(world.language)
  const [fileName, setFileName] = useState('')
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<'file' | 'read' | null>(null)
  const [preview, setPreview] = useState<StatementPreview | null>(null)
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [changes, setChanges] = useState<Record<number, Partial<Pick<Transaction, 'category' | 'kind'>>>>({})
  const [visible, setVisible] = useState(pageSize)
  const [removeSamples, setRemoveSamples] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)
  const reader = useRef<AbortController | null>(null)
  useEffect(() => () => reader.current?.abort(), [])
  const hasSamples = world.transactions.some(({ id }) => id.startsWith('demo-'))
  const rows = preview && 'rows' in preview ? preview.rows : []
  const importable = rows.filter((row) => 'transaction' in row)
  const excluded = rows.filter((row) => 'issue' in row)
  const foreignCurrencies = [...new Set(excluded.flatMap((row) => row.currency ?? []))]
  const messages = {
    file: copy.statementFileError, read: copy.statementReadError, format: copy.statementFormat,
    columns: copy.statementColumns, limit: copy.statementLimit, empty: copy.statementEmpty,
    pdfLayout: copy.statementPdfLayout, pdfNoText: copy.statementPdfNoText, pdfPassword: copy.statementPdfPassword,
    pdfFormat: copy.statementPdfFormat, pdfLimit: copy.statementPdfLimit,
  }
  const issues = {
    invalid: copy.statementInvalid, currency: copy.statementForeign,
    internal: copy.statementInternal, duplicate: copy.statementDuplicate,
  }
  const error = problem ?? (preview && 'error' in preview ? preview.error : null)

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setPreview(null)
    setProblem(null)
    setFileName(file.name)
    setSelected(new Set())
    setChanges({})
    setVisible(pageSize)
    setStorageFailed(false)

    const pdf = /\.pdf$/i.test(file.name)
    if (!/\.(?:csv|pdf)$/i.test(file.name) || file.size > (pdf ? maxPdfStatementBytes : maxStatementBytes)) {
      setProblem('file')
      return
    }

    const controller = new AbortController()
    reader.current = controller
    setPending(true)
    try {
      let result: StatementPreview
      if (pdf) {
        const { previewPdfStatement } = await import('../domain/statement-pdf')
        result = await previewPdfStatement(await file.arrayBuffer(), world, controller.signal)
      } else {
        result = await previewStatement(await file.text(), world)
      }
      if (controller.signal.aborted) return
      setPreview(result)
      if ('rows' in result) {
        setSelected(new Set(result.rows.flatMap((row) => 'transaction' in row && !row.review ? [row.record] : [])))
      }
    } catch {
      if (!controller.signal.aborted) setProblem('read')
    } finally {
      if (!controller.signal.aborted) setPending(false)
      if (reader.current === controller) reader.current = null
    }
  }

  function select(record: number, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked) next.add(record)
      else next.delete(record)
      return next
    })
  }

  function change(record: number, values: Partial<Pick<Transaction, 'category' | 'kind'>>) {
    setChanges((previous) => ({ ...previous, [record]: { ...previous[record], ...values } }))
  }

  function submit() {
    const transactions = importable.filter(({ record }) => selected.has(record))
      .map(({ record, transaction }) => ({ ...transaction, ...changes[record] }))
    if (transactions.length) setStorageFailed(!onImport(transactions, removeSamples))
  }

  return <Modal title={copy.importStatement} language={world.language} onClose={onClose} className="statement-dialog">
    <div className="statement-scroll">
      <div className="statement-upload">
        <p>{copy.statementDescription}</p>
        <label className="statement-picker">
          <span><FileUp size={17} />{fileName || copy.statementFile}</span>
          <span className="statement-picker-action">{fileName ? copy.statementReplace : copy.statementChoose}</span>
          <input type="file" aria-label={copy.statementFile} accept=".csv,text/csv,.pdf,application/pdf"
            data-initial-focus disabled={pending} onChange={read} />
        </label>
        <div className="statement-file-details">
          <span><ShieldCheck size={15} />{copy.statementPrivate}</span>
          <span>{copy.statementCurrency} <strong>{world.currency}</strong></span>
        </div>
      </div>
      {pending && <p className="statement-status" role="status">{copy.statementReading}</p>}
      {error && <p className="form-error statement-status" role="alert">{messages[error]}</p>}
      {rows.length > 0 && <section className="statement-review">
        <div className="statement-review-heading">
          <h3>{copy.statementReview}</h3>
          <strong className="statement-count" aria-live="polite">
            {selected.size} {selected.size === 1 ? copy.statementSelectedOne : copy.statementSelected}
          </strong>
        </div>
        {preview && 'rows' in preview && preview.usesWorkspaceCurrency && <p className="statement-row-review">
          {copy.statementAssumedCurrency} ({world.currency}).
        </p>}
        {importable.length > 0 ? <>
          <div className="statement-select-actions">
            <button className="text-button" type="button"
              onClick={() => setSelected(new Set(importable.filter(({ review }) => !review).map(({ record }) => record)))}>
              {copy.statementSelectReady}
            </button>
            <button className="text-button" type="button" onClick={() => setSelected(new Set())}>{copy.statementClear}</button>
          </div>
          <ul className="statement-rows">
            {importable.slice(0, visible).map(({ record, transaction, review }) => {
              const active = { ...transaction, ...changes[record] }
              const { kind, amount, date, description, category } = active
              return <li key={record} className="statement-row">
                <label className="statement-row-title">
                  <input type="checkbox" checked={selected.has(record)} onChange={(event) => select(record, event.target.checked)} />
                  <span><strong>{description}</strong><small>{calendarDate(date, world.language, true)}</small></span>
                </label>
                <strong className={`statement-amount ${kind === 'income' ? 'positive' : ''}`}>
                  {kind === 'income' ? '+' : '−'}{money(amount, world)}
                </strong>
                <div className="statement-row-options">
                  <select aria-label={`${copy.allTypes} · ${description}`} value={kind}
                    onChange={(event) => change(record, { kind: event.target.value as Transaction['kind'] })}>
                    <option value="expense">{copy.expense}</option><option value="income">{copy.income}</option>
                  </select>
                  <select aria-label={`${copy.category} · ${description}`} value={category}
                    onChange={(event) => change(record, { category: event.target.value as Category })}>
                    {categories.map((item) => <option key={item} value={item}>{categoryName(item, world.language)}</option>)}
                  </select>
                </div>
                {review && <small className="statement-row-review">
                  {{ movement: copy.statementMovement, possibleDuplicate: copy.statementPossibleDuplicate, fee: copy.statementFee }[review]}
                </small>}
              </li>
            })}
          </ul>
          {importable.length > visible && <button type="button" className="button button-quiet"
            onClick={() => setVisible(visible + pageSize)}>{copy.statementNextRows}</button>}
        </> : <p className="empty-state">{copy.statementNoRows}</p>}
        {excluded.length > 0 && <details className="statement-excluded" open={!importable.length}>
          <summary>{copy.statementSkipped} ({excluded.length})</summary>
          {foreignCurrencies.length > 0 && <p>{copy.statementForeign} · {foreignCurrencies.join(', ')} · {copy.statementCurrency} {world.currency}</p>}
          <ul>{excluded.slice(0, visible).map(({ record, label, issue, currency }) =>
            <li key={record}><span>{label || `${copy.statementRecord} ${record}`}</span>
              <small>{issues[issue]}{currency ? ` (${currency})` : ''}</small></li>)}</ul>
          {excluded.length > visible && <button type="button" className="text-button"
            onClick={() => setVisible(visible + pageSize)}>{copy.statementNextRows}</button>}
        </details>}
        {hasSamples && importable.length > 0 && <label className="statement-remove">
          <input type="checkbox" checked={removeSamples} onChange={(event) => setRemoveSamples(event.target.checked)} />
          {copy.statementRemoveSamples}
        </label>}
      </section>}
    </div>
    <div className="statement-footer">
      {storageFailed && <p className="form-error" role="alert">{copy.statementStorageError}</p>}
      <footer className="dialog-actions statement-actions">
        <button type="button" className="button button-quiet" onClick={onClose}>{copy.cancel}</button>
        <button type="button" className="button button-primary" disabled={!selected.size || pending} onClick={submit}>{copy.statementImportAction}</button>
      </footer>
    </div>
  </Modal>
}
