import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  measureDocxPages,
  sanitizeRenderedDocxDom,
  validateDocxBlobHeader,
} from '../utils/docxPreviewHelpers.ts';
import { soundManager } from '../utils/soundManager.ts';

type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

interface DocxPreviewViewerProps {
  documentKey: string;
  docxBlob: Blob;
  fileName: string;
  onRenderStart?: () => void;
  onRenderComplete?: (meta: { pageCount: number }) => void;
  onRenderError?: (message: string) => void;
}

const MIN_SCALE = 0.4;
const MAX_SCALE = 2.25;
const ZOOM_STEP = 0.15;

export const DocxPreviewViewer: React.FC<DocxPreviewViewerProps> = ({
  documentKey,
  docxBlob,
  fileName,
  onRenderStart,
  onRenderComplete,
  onRenderError,
}) => {
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const styleHostRef = useRef<HTMLDivElement | null>(null);
  const bodyHostRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<HTMLElement[]>([]);
  const lastRenderedKeyRef = useRef<string | null>(null);

  const [renderState, setRenderState] = useState<'rendering' | 'ready' | 'error'>(
    'rendering'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [pageCount, setPageCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [customScale, setCustomScale] = useState<number>(1.0);

  const [naturalDocSize, setNaturalDocSize] = useState<{
    w: number;
    h: number;
    totalH: number;
  }>({
    w: 794,
    h: 1123,
    totalH: 1123,
  });

  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: 920,
    h: 640,
  });

  // Keep callbacks fresh without triggering re-renders of the DOCX binary
  const onRenderStartRef = useRef(onRenderStart);
  const onRenderCompleteRef = useRef(onRenderComplete);
  const onRenderErrorRef = useRef(onRenderError);
  onRenderStartRef.current = onRenderStart;
  onRenderCompleteRef.current = onRenderComplete;
  onRenderErrorRef.current = onRenderError;

  // Measure scroll viewport responsively without scrollbar oscillation
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el) return;

    const measureViewport = () => {
      const nextW = Math.round(el.clientWidth);
      const nextH = Math.round(el.clientHeight);
      if (nextW > 0 && nextH > 0) {
        setViewportSize((prev) =>
          Math.abs(prev.w - nextW) < 16 && Math.abs(prev.h - nextH) < 16
            ? prev
            : { w: nextW, h: nextH }
        );
      }
    };
    measureViewport();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measureViewport);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measureViewport);
    return () => window.removeEventListener('resize', measureViewport);
  }, []);

  // Dynamically load docx-preview only when rendering a Word file, render the actual completed DOCX Blob
  useEffect(() => {
    let cancelled = false;
    const renderSignature = `${documentKey}:${retryNonce}`;

    if (
      lastRenderedKeyRef.current === renderSignature &&
      bodyHostRef.current &&
      bodyHostRef.current.childElementCount > 0
    ) {
      return;
    }

    const bodyEl = bodyHostRef.current;
    const styleEl = styleHostRef.current;
    if (!bodyEl || !styleEl) return;

    setRenderState('rendering');
    setErrorMessage(null);
    setPageCount(0);
    setCurrentPage(1);
    onRenderStartRef.current?.();

    async function renderDocxFile(
      targetBody: HTMLDivElement,
      targetStyle: HTMLDivElement
    ) {
      try {
        const isValidZip = await validateDocxBlobHeader(docxBlob);
        if (!isValidZip) {
          throw new Error(
            'This Word file appears corrupted or incomplete and cannot be previewed in the browser.'
          );
        }

        // Lazy-load docx-preview strictly on demand
        const docxPreview = await import('docx-preview');
        if (cancelled) return;

        targetBody.replaceChildren();
        targetStyle.replaceChildren();

        await docxPreview.renderAsync(docxBlob, targetBody, targetStyle, {
          className: 'doczi-docx',
          inWrapper: true,
          hideWrapperOnPrint: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
          experimental: true,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderChanges: false,
          renderComments: false,
          renderAltChunks: false,
          debug: false,
        });

        if (cancelled) return;

        // Defense-in-depth DOM sanitization after docx-preview populates nodes
        sanitizeRenderedDocxDom(targetBody);

        // Wait one animation frame for layout geometry to settle before measuring paper sheets
        await new Promise<void>((resolve) =>
          window.requestAnimationFrame(() => resolve())
        );
        if (cancelled) return;

        const measured = measureDocxPages(targetBody);
        pageElementsRef.current = measured.pageElements;
        measured.pageElements.forEach((sec, idx) => {
          sec.setAttribute('data-docx-page', String(idx + 1));
          sec.setAttribute('data-testid', `docx-page-${idx + 1}`);
        });

        const totalNaturalHeight = Math.max(
          targetBody.scrollHeight || measured.firstPageHeightPx,
          measured.firstPageHeightPx
        );
        const maxPageWidth = measured.pageElements.reduce(
          (acc, sec) => Math.max(acc, sec.offsetWidth || 0),
          measured.firstPageWidthPx
        );

        setNaturalDocSize({
          w: Math.max(maxPageWidth, 320),
          h: measured.firstPageHeightPx,
          totalH: totalNaturalHeight,
        });
        setPageCount(measured.pageCount);
        setCurrentPage(1);
        lastRenderedKeyRef.current = renderSignature;
        setRenderState('ready');
        onRenderCompleteRef.current?.({ pageCount: measured.pageCount });
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to render this Word document preview in the browser.';
        setErrorMessage(msg);
        setRenderState('error');
        onRenderErrorRef.current?.(msg);
      }
    }

    renderDocxFile(bodyEl, styleEl);

    return () => {
      cancelled = true;
    };
  }, [documentKey, docxBlob, retryNonce]);

  // Clean up rendered DOM & style nodes on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      pageElementsRef.current = [];
      lastRenderedKeyRef.current = null;
      if (bodyHostRef.current) {
        bodyHostRef.current.replaceChildren();
      }
      if (styleHostRef.current) {
        styleHostRef.current.replaceChildren();
      }
    };
  }, []);

  // Track visible page number while scrolling vertically
  useEffect(() => {
    const rootEl = scrollViewportRef.current;
    const pages = pageElementsRef.current;
    if (!rootEl || renderState !== 'ready' || pages.length <= 1) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage = 0;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestPage = Number(
              (entry.target as HTMLElement).getAttribute('data-docx-page')
            );
          }
        }
        if (bestPage > 0) {
          setCurrentPage(bestPage);
        }
      },
      { root: rootEl, threshold: [0.2, 0.45, 0.7] }
    );

    for (const p of pages) {
      observer.observe(p);
    }

    return () => observer.disconnect();
  }, [renderState, pageCount]);

  // Compute effective zoom scale while preserving exact aspect ratio
  const effectiveScale = (() => {
    const usableW = Math.max(280, viewportSize.w - 48);
    const usableH = Math.max(300, viewportSize.h - 48);

    if (zoomMode === 'fit-width') {
      return Math.max(
        MIN_SCALE,
        Math.min(1.1, Number((usableW / naturalDocSize.w).toFixed(3)))
      );
    }
    if (zoomMode === 'fit-page') {
      const byW = usableW / naturalDocSize.w;
      const byH = usableH / naturalDocSize.h;
      return Math.max(
        MIN_SCALE,
        Math.min(1.1, Number(Math.min(byW, byH).toFixed(3)))
      );
    }
    return customScale;
  })();

  const scrollToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.max(1, Math.min(pageCount, targetPage));
      setCurrentPage(clamped);
      const targetEl = pageElementsRef.current[clamped - 1];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pageCount]
  );

  const handleZoomIn = () => {
    soundManager.play('click');
    setZoomMode('custom');
    setCustomScale(
      Math.min(MAX_SCALE, Number((effectiveScale + ZOOM_STEP).toFixed(2)))
    );
  };

  const handleZoomOut = () => {
    soundManager.play('click');
    setZoomMode('custom');
    setCustomScale(
      Math.max(MIN_SCALE, Number((effectiveScale - ZOOM_STEP).toFixed(2)))
    );
  };

  const handleResetZoom = () => {
    soundManager.play('toggle');
    setZoomMode('custom');
    setCustomScale(1.0);
  };

  const handleFitWidth = () => {
    soundManager.play('toggle');
    setZoomMode('fit-width');
  };

  const handleFitPage = () => {
    soundManager.play('toggle');
    setZoomMode('fit-page');
  };

  const handleRetry = () => {
    soundManager.play('click');
    lastRenderedKeyRef.current = null;
    setRetryNonce((n) => n + 1);
  };

  if (renderState === 'error') {
    return (
      <div
        data-testid="docx-preview-error"
        className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-[#F3F2FA]"
      >
        <div className="w-13 h-13 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md">
          <h4 className="font-extrabold text-lg text-[#1D1645]">
            Could Not Preview This Word Document
          </h4>
          <p className="text-sm text-[#6B6785] leading-relaxed">
            {errorMessage ||
              'The browser preview encountered an issue rendering this document.'}
          </p>
          <p className="text-xs text-[#6B6785]">
            Your original completed Word file is unchanged and ready to download
            using the <strong>Download DOCX</strong> button above.
          </p>
        </div>
        <button
          type="button"
          data-testid="docx-preview-retry-btn"
          onClick={handleRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Preview</span>
        </button>
      </div>
    );
  }

  const scaledWidthPx = Math.ceil(naturalDocSize.w * effectiveScale);
  const scaledHeightPx = Math.ceil(naturalDocSize.totalH * effectiveScale);

  return (
    <div
      data-testid="docx-preview-viewer"
      className="flex-1 flex flex-col min-h-0 bg-[#E9E7F2]"
    >
      {/* Sticky Preview Toolbar */}
      <div
        data-testid="docx-preview-toolbar"
        className="shrink-0 bg-white border-b border-[#1D1645]/10 px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2"
      >
        {/* Left: Page Counter & Prev/Next */}
        <div className="flex items-center gap-1.5">
          {pageCount > 1 && (
            <button
              type="button"
              data-testid="docx-prev-page-btn"
              onClick={() => scrollToPage(currentPage - 1)}
              disabled={currentPage <= 1 || renderState !== 'ready'}
              aria-label="Previous page"
              className="p-1.5 rounded-lg border border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF] disabled:opacity-40 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <span
            data-testid="docx-page-counter"
            className="px-2.5 py-1 rounded-lg bg-[#F7F6FF] border border-[#1D1645]/10 text-xs font-bold text-[#1D1645] tabular-nums whitespace-nowrap"
          >
            {renderState === 'ready'
              ? pageCount > 1
                ? `Page ${currentPage} of ${pageCount}`
                : 'Page 1 of 1'
              : 'Measuring pages...'}
          </span>
          {pageCount > 1 && (
            <button
              type="button"
              data-testid="docx-next-page-btn"
              onClick={() => scrollToPage(currentPage + 1)}
              disabled={currentPage >= pageCount || renderState !== 'ready'}
              aria-label="Next page"
              className="p-1.5 rounded-lg border border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF] disabled:opacity-40 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right: Zoom In / Out / Reset / Fit to Width / Fit to Page */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="docx-zoom-out-btn"
            onClick={handleZoomOut}
            disabled={renderState !== 'ready' || effectiveScale <= MIN_SCALE}
            title="Zoom Out"
            aria-label="Zoom Out"
            className="p-1.5 rounded-lg border border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF] disabled:opacity-40 cursor-pointer transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <span
            data-testid="docx-zoom-percent"
            className="min-w-[48px] text-center text-xs font-mono font-bold text-[#1D1645] tabular-nums"
          >
            {Math.round(effectiveScale * 100)}%
          </span>

          <button
            type="button"
            data-testid="docx-zoom-in-btn"
            onClick={handleZoomIn}
            disabled={renderState !== 'ready' || effectiveScale >= MAX_SCALE}
            title="Zoom In"
            aria-label="Zoom In"
            className="p-1.5 rounded-lg border border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF] disabled:opacity-40 cursor-pointer transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="docx-zoom-reset-btn"
            onClick={handleResetZoom}
            disabled={renderState !== 'ready'}
            title="Reset Zoom (100%)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1D1645]/12 text-xs font-bold text-[#1D1645] hover:bg-[#F7F6FF] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#7048F8]" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <div className="h-4 w-px bg-[#1D1645]/12 mx-0.5 hidden sm:block" />

          <button
            type="button"
            data-testid="docx-fit-width-btn"
            onClick={handleFitWidth}
            disabled={renderState !== 'ready'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              zoomMode === 'fit-width'
                ? 'bg-[#7048F8] text-white'
                : 'border border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Fit to Width</span>
          </button>

          <button
            type="button"
            data-testid="docx-fit-page-btn"
            onClick={handleFitPage}
            disabled={renderState !== 'ready'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              zoomMode === 'fit-page'
                ? 'bg-[#7048F8] text-white'
                : 'border border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF]'
            }`}
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Fit to Page</span>
          </button>
        </div>
      </div>

      {/* Scrollable Centered Paper-Sheet Viewport */}
      <div
        ref={scrollViewportRef}
        className="flex-1 overflow-y-scroll overflow-x-auto p-4 sm:p-6"
        aria-label={`Direct Word document preview of ${fileName}`}
      >
        {/* Scoped docx-preview style element host */}
        <div ref={styleHostRef} className="hidden" aria-hidden="true" />

        {/* Aspect-ratio-preserving zoom container */}
        <div
          className="mx-auto relative"
          style={{
            width: `${scaledWidthPx}px`,
            minHeight: `${scaledHeightPx}px`,
          }}
        >
          <div
            ref={bodyHostRef}
            className="doczi-docx-host origin-top-left"
            style={{
              width: `${naturalDocSize.w}px`,
              transform: `scale(${effectiveScale})`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
