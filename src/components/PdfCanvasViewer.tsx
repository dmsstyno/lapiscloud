import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  blob: Blob;
  title: string;
}

export function PdfCanvasViewer({ blob, title }: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rendering, setRendering] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    const renderPdf = async () => {
      const container = containerRef.current;
      if (!container) return;

      setRendering(true);
      setErrorMsg(null);
      container.innerHTML = '';

      try {
        const buffer = await blob.arrayBuffer();
        loadingTask = pdfjsLib.getDocument({ data: buffer });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        setPageCount(pdfDoc.numPages);
        const maxPagesToRender = Math.min(pdfDoc.numPages, 25);
        const targetWidth = Math.max(220, Math.min(760, container.clientWidth - 16));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= maxPagesToRender; pageNum += 1) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const scale = targetWidth / baseViewport.width;
          const viewport = page.getViewport({ scale });

          const pageWrap = document.createElement('div');
          pageWrap.className = 'w-full flex flex-col items-center gap-1.5';

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className =
            'max-w-full h-auto rounded-lg border border-[#E4D3BE] bg-white shadow-xs';
          canvas.setAttribute('aria-label', `${title} halaman ${pageNum}`);

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          }

          const caption = document.createElement('span');
          caption.className = 'text-[11px] font-mono-tabular text-[#8B6D59]';
          caption.textContent = `Halaman ${pageNum} dari ${pdfDoc.numPages}`;

          pageWrap.appendChild(canvas);
          pageWrap.appendChild(caption);
          container.appendChild(pageWrap);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal merender pratinjau PDF.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void renderPdf();

    return () => {
      cancelled = true;
      void loadingTask?.destroy();
    };
  }, [blob, title]);

  return (
    <div className="w-full space-y-3">
      {rendering && (
        <div className="text-center py-6 text-xs text-[#6E5240]">
          Menyiapkan halaman dokumen PDF...
        </div>
      )}
      {errorMsg && (
        <div className="bg-white border border-[#C84B68]/40 rounded-lg p-4 text-xs text-[#B8324F] text-center">
          Pratinjau PDF langsung gagal dimuat ({errorMsg}). Gunakan tombol Unduh File untuk membuka dokumen.
        </div>
      )}
      <div
        ref={containerRef}
        className="w-full flex flex-col items-center gap-4 max-h-[62vh] overflow-y-auto px-1 py-1"
      />
      {!rendering && pageCount > 25 && (
        <p className="text-center text-[11px] text-[#6E5240]">
          Menampilkan 25 halaman pertama dari {pageCount} halaman. Unduh file untuk melihat seluruh halaman.
        </p>
      )}
    </div>
  );
}
