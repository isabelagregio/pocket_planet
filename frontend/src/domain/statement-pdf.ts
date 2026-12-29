import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { maxPdfStatementBytes, previewStatementRecords, type StatementPreview } from './statement'
import { readWisePdfPages, type PdfTextRun } from './wise-pdf-layout'
import type { World } from './world'

const maxPages = 80
const maxTextRuns = 50_000

export async function previewPdfStatement(data: ArrayBuffer, world: World, signal: AbortSignal): Promise<StatementPreview> {
  signal.throwIfAborted()
  if (data.byteLength > maxPdfStatementBytes) return { error: 'pdfLimit' }
  const signature = new TextDecoder().decode(data.slice(0, 5))
  if (signature !== '%PDF-') return { error: 'pdfFormat' }
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({
    data: new Uint8Array(data),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    useWasm: false,
    useWorkerFetch: false,
    stopAtErrors: true,
    verbosity: 0,
  })
  let cleanup: Promise<void> | undefined
  const destroy = () => cleanup ??= task.destroy()
  const abort = () => { void destroy().catch(() => {}) }
  signal.addEventListener('abort', abort, { once: true })
  try {
    const document = await task.promise
    if (document.numPages > maxPages) return { error: 'pdfLimit' }
    const pages: PdfTextRun[][] = []
    let itemCount = 0
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const viewport = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      itemCount += items.length
      if (itemCount > maxTextRuns) return { error: 'pdfLimit' }
      pages.push(items.flatMap((item) => {
        if (!('str' in item) || !item.str.trim()) return []
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5])
        return [{ text: item.str.trim(), x, y, width: item.width }]
      }))
      page.cleanup()
    }
    const result = readWisePdfPages(pages)
    return 'error' in result ? result : await previewStatementRecords(result.records, world, { isWise: true, hasCurrency: true })
  } catch (error) {
    return { error: error instanceof Error && error.name === 'PasswordException' ? 'pdfPassword' : 'pdfFormat' }
  } finally {
    signal.removeEventListener('abort', abort)
    await destroy()
  }
}
