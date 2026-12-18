import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Button } from '@/components/ui/button';

type Preview =
  | { file: Blob; document: PDFDocumentProxy }
  | { file: Blob; error: string };

export function LibraryPdfPreview({ file }: { file: Blob }) {
  const [preview, setPreview] = useState<Preview>();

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
      if (current) setPreview({ file, document });
    }

    void load().catch(() => {
      if (current) setPreview({ file, error: 'This PDF can’t be previewed. You can still download it.' });
    });
    return () => {
      current = false;
      void task?.destroy().catch((): void => undefined);
    };
  }, [file]);

  if (!preview || preview.file !== file) return <p role="status">Preparing PDF preview…</p>;
  if ('error' in preview) return <p role="alert" className="text-destructive">{preview.error}</p>;
  return <PdfPages document={preview.document} />;
}

function PdfPages({ document }: { document: PDFDocumentProxy }) {
  const scrollArea = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [nearby, setNearby] = useState<Set<number>>(() => new Set([1]));

  useEffect(() => {
    const root = scrollArea.current;
    if (!root) return;
    const observer = new IntersectionObserver(entries => {
      setNearby(previous => {
        const next = new Set(previous);
        for (const entry of entries) {
          const number = Number((entry.target as HTMLElement).dataset.pdfPage);
          if (entry.isIntersecting) next.add(number);
          else next.delete(number);
        }
        return next;
      });
    }, { root, rootMargin: '350px 0px' });
    for (const sheet of root.children) observer.observe(sheet);
    return () => observer.disconnect();
  }, [document]);

  function goTo(number: number) {
    const root = scrollArea.current;
    const target = root?.children[number - 1] as HTMLElement | undefined;
    if (!root || !target) return;
    root.scrollTop = target.offsetTop - (root.firstElementChild as HTMLElement).offsetTop;
    setPage(number);
  }

  function updateCurrentPage(root: HTMLDivElement) {
    const { scrollTop, scrollHeight, clientHeight } = root;
    if (scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1) {
      setPage(document.numPages);
      return;
    }
    const readingLine = scrollTop + Math.min(32, clientHeight / 4);
    let current = 1;
    for (const sheet of root.children) {
      const element = sheet as HTMLElement;
      if (element.offsetTop > readingLine) break;
      current = Number(element.dataset.pdfPage);
    }
    setPage(current);
  }

  return <div className="flex min-h-0 min-w-0 flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>Previous page</Button>
      <span aria-live="polite" className="text-sm">Page {page} of {document.numPages}</span>
      <Button variant="outline" size="sm" disabled={page >= document.numPages} onClick={() => goTo(page + 1)}>Next page</Button>
    </div>
    <div ref={scrollArea} role="region" aria-label="PDF pages" tabIndex={0}
      onScroll={event => updateCurrentPage(event.currentTarget)}
      className="relative min-h-0 max-h-[65dvh] overscroll-contain overflow-auto rounded-md border bg-muted p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {Array.from({ length: document.numPages }, (_, index) => {
        const number = index + 1;
        return <PdfPage key={number} document={document} number={number} nearby={nearby.has(number)} />;
      })}
    </div>
  </div>;
}

function PdfPage({ document, number, nearby }: { document: PDFDocumentProxy; number: number; nearby: boolean }) {
  const [aspectRatio, setAspectRatio] = useState('612 / 792');

  return <div data-pdf-page={number} style={{ aspectRatio }}
    className="relative mx-auto mb-3 w-full max-w-[650px] overflow-hidden bg-white shadow-sm last:mb-0">
    {nearby && <PdfPageCanvas document={document} number={number} onMeasure={setAspectRatio} />}
  </div>;
}

function PdfPageCanvas({ document, number, onMeasure }: {
  document: PDFDocumentProxy;
  number: number;
  onMeasure: (aspectRatio: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    let rendering: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;

    async function draw() {
      const sheet = await document.getPage(number);
      const element = canvas.current;
      if (!current || !element) return;
      const original = sheet.getViewport({ scale: 1 });
      onMeasure(`${original.width} / ${original.height}`);
      const viewport = sheet.getViewport({ scale: Math.min(1.8, 1300 / Math.max(original.width, original.height)) });
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      rendering = sheet.render({ canvas: element, viewport });
      await rendering.promise;
      if (current) setReady(true);
    }

    void draw().catch(() => { if (current) setFailed(true); });
    return () => {
      current = false;
      rendering?.cancel();
    };
  }, [document, number, onMeasure]);

  return <>
    <canvas ref={canvas} aria-label={`PDF page ${number}`} role="img"
      className={`absolute inset-0 block size-full ${ready ? '' : 'invisible'}`} />
    {failed && <p role="alert" className="p-4 text-sm text-red-800">Page {number} couldn’t be rendered.</p>}
  </>;
}
