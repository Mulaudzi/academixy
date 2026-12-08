import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Button } from '@/components/ui/button';

export function LibraryPdfPreview({ file }: { file: Blob }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let current = true;
    let task: ReturnType<typeof import('pdfjs-dist')['getDocument']> | undefined;
    async function load() {
      const [{ getDocument, GlobalWorkerOptions }, worker, data] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        file.arrayBuffer(),
      ]);
      if (!current) return;
      GlobalWorkerOptions.workerSrc = worker.default;
      task = getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: true });
      const document = await task.promise;
      if (current) setPdf(document);
    }
    void load().catch(() => { if (current) setError('This PDF can’t be previewed. You can still download it.'); });
    return () => { current = false; void task?.destroy().catch((): void => undefined); };
  }, [file]);

  useEffect(() => {
    const document = pdf;
    if (!document) return;
    let current = true;
    let rendering: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;
    async function draw() {
      const sheet = await document.getPage(page);
      if (!current || !canvas.current) return;
      const element = canvas.current;
      const original = sheet.getViewport({ scale: 1 });
      const viewport = sheet.getViewport({ scale: Math.min(1.8, 1300 / Math.max(original.width, original.height)) });
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      rendering = sheet.render({ canvas: element, viewport });
      await rendering.promise;
    }
    void draw().catch(() => { if (current) setError('This page couldn’t be rendered.'); });
    return () => { current = false; rendering?.cancel(); };
  }, [pdf, page]);

  return <div className="space-y-3">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!pdf && !error && <p role="status">Preparing PDF preview…</p>}
    {pdf && <div className="flex flex-wrap items-center justify-between gap-2">
      <Button variant="outline" disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Previous page</Button>
      <span aria-live="polite" className="text-sm">Page {page} of {pdf.numPages}</span>
      <Button variant="outline" disabled={page >= pdf.numPages} onClick={() => setPage(current => current + 1)}>Next page</Button>
    </div>}
    <div className="max-h-[55vh] overflow-auto">
      <canvas ref={canvas} aria-label={`PDF page ${page}`} className="mx-auto block h-auto max-w-full" hidden={!pdf} />
    </div>
  </div>;
}
