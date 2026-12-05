import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { TemplateField } from '../types/doczi.ts';
import { DocziDancingMascot } from './DocziDancingMascot.tsx';
import { DocxPreviewViewer } from './DocxPreviewViewer.tsx';
import { ExcelPreviewPanel } from './ExcelPreviewPanel.tsx';
import { soundManager } from '../utils/soundManager.ts';
import { useIsMobileViewport } from '../utils/usePWAInstall.ts';

export type PreviewProcessingStage =
  | 'preparing'
  | 'filling'
  | 'rendering_preview'
  | 'ready'
  | 'error';

export interface PreviewDocumentItem {
  id: string;
  templateId: string;
  templateName: string;
  fileType: 'docx' | 'xlsx';
  outputFileName: string;
  generationStatus: 'pending' | 'generating' | 'success' | 'failed';
  generationError?: string;
  fileBase64?: string;
  fileBlob?: Blob;
  sourceTemplateBase64?: string;
  effectiveFields?: TemplateField[];
  formValues?: Record<string, string>;
}

interface DocumentPreviewModalProps {
  isOpen: boolean;
  items: PreviewDocumentItem[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  processingStage: PreviewProcessingStage;
  processingDetail?: string;
  fatalError?: string | null;
  zipBase64?: string;
  zipFileName?: string;
  onDownloadOriginal: (item: PreviewDocumentItem) => void;
  onDownloadAllZip?: () => void;
  onRetryGeneration: () => void;
  onClose: () => void;
  reducedMotion?: boolean;
}

const STAGE_LABEL_MAP: Record<PreviewProcessingStage, string> = {
  preparing: 'Preparing your document...',
  filling: 'Filling your template...',
  rendering_preview: 'Getting your preview ready...',
  ready: 'Preview ready',
  error: 'Generation interrupted',
};

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  isOpen,
  items,
  activeIndex,
  onSelectIndex,
  processingStage,
  processingDetail,
  fatalError,
  zipBase64,
  zipFileName,
  onDownloadOriginal,
  onDownloadAllZip,
  onRetryGeneration,
  onClose,
  reducedMotion = false,
}) => {
  const isMobileViewport = useIsMobileViewport(768);
  const [renderedDocIds, setRenderedDocIds] = useState<Record<string, boolean>>(
    {}
  );
  const [renderErrorById, setRenderErrorById] = useState<
    Record<string, string>
  >({});
  const playedSuccessSoundIdsRef = useRef<Set<string>>(new Set());

  const activeItem = items[activeIndex] || items[0] || null;
  const isOriginalReady = Boolean(
    activeItem &&
      activeItem.generationStatus === 'success' &&
      (activeItem.fileBlob || activeItem.fileBase64)
  );

  // Reset per-mount render flags when the modal closes so reopening shows a clean transition
  // while reusing the already-generated DOCX Blob (no document re-generation).
  useEffect(() => {
    if (!isOpen) {
      setRenderedDocIds({});
      setRenderErrorById({});
    }
  }, [isOpen]);

  // Escape key closes modal while preserving all underlying form inputs
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleDocxRenderStart = useCallback((docId: string) => {
    setRenderedDocIds((prev) =>
      prev[docId] ? { ...prev, [docId]: false } : prev
    );
    setRenderErrorById((prev) => {
      if (!prev[docId]) return prev;
      const next = { ...prev };
      delete next[docId];
      return next;
    });
  }, []);

  const handleDocxRenderComplete = useCallback((docId: string) => {
    setRenderedDocIds((prev) => ({ ...prev, [docId]: true }));
    if (!playedSuccessSoundIdsRef.current.has(docId)) {
      playedSuccessSoundIdsRef.current.add(docId);
      soundManager.play('generationSuccess');
    }
  }, []);

  const handleDocxRenderError = useCallback((docId: string, message: string) => {
    setRenderedDocIds((prev) => ({ ...prev, [docId]: false }));
    setRenderErrorById((prev) => ({ ...prev, [docId]: message }));
  }, []);

  if (!isOpen) return null;

  const isProcessingOriginal =
    !fatalError &&
    (processingStage === 'preparing' ||
      processingStage === 'filling' ||
      activeItem?.generationStatus === 'pending' ||
      activeItem?.generationStatus === 'generating');

  const isActiveDocx = activeItem?.fileType === 'docx';
  const isActiveDocxRendered = Boolean(
    activeItem && renderedDocIds[activeItem.id]
  );
  const activeDocxError = activeItem ? renderErrorById[activeItem.id] : undefined;

  const isRenderingDocxOverlay = Boolean(
    !fatalError &&
      !isProcessingOriginal &&
      isActiveDocx &&
      activeItem?.generationStatus === 'success' &&
      activeItem.fileBlob &&
      !isActiveDocxRendered &&
      !activeDocxError
  );

  const isMobileGeneratingState =
    isProcessingOriginal || isRenderingDocxOverlay;

  const activeFileTypeLabel =
    activeItem?.fileType === 'xlsx' ? 'XLSX' : 'DOCX';
  const displayFileName = activeItem
    ? activeItem.outputFileName
    : 'Preparing document...';

  const fileTypeSubtitle =
    activeItem?.fileType === 'xlsx'
      ? 'Excel Workbook (.xlsx)'
      : 'Word Document (.docx)';

  const previewStatusText = fatalError
    ? 'Generation failed'
    : activeItem?.generationStatus === 'failed'
      ? 'Generation failed'
      : isProcessingOriginal
        ? processingStage === 'filling'
          ? 'Filling template...'
          : 'Preparing...'
        : isActiveDocx
          ? activeDocxError
            ? 'Preview error'
            : isActiveDocxRendered
              ? 'Preview ready'
              : 'Rendering preview...'
          : 'Ready to download';

  const currentStageText = isRenderingDocxOverlay
    ? 'Getting your preview ready...'
    : processingDetail || STAGE_LABEL_MAP[processingStage];

  const successfulCount = items.filter(
    (i) => i.generationStatus === 'success'
  ).length;

  const renderMobileGeneratingChecklist = () => {
    const step1Done = true;
    const step2Done =
      !isProcessingOriginal ||
      processingStage === 'rendering_preview' ||
      processingStage === 'ready';
    const step3Done = !isProcessingOriginal && !isRenderingDocxOverlay;

    return (
      <div className="w-full max-w-[260px] mx-auto space-y-3 text-left pt-2">
        <div className="flex items-center gap-3 text-xs font-bold text-[#1D1645]">
          <CheckCircle2 className="w-4 h-4 text-[#28CFA1] shrink-0" />
          <span>Collecting form data</span>
        </div>
        <div className="flex items-center gap-3 text-xs font-bold text-[#1D1645]">
          {step2Done ? (
            <CheckCircle2 className="w-4 h-4 text-[#28CFA1] shrink-0" />
          ) : (
            <Loader2 className="w-4 h-4 text-[#7048F8] animate-spin shrink-0" />
          )}
          <span>Filling your template</span>
        </div>
        <div className="flex items-center gap-3 text-xs font-bold text-[#1D1645]">
          {step3Done ? (
            <CheckCircle2 className="w-4 h-4 text-[#28CFA1] shrink-0" />
          ) : step1Done && step2Done ? (
            <Loader2 className="w-4 h-4 text-[#7048F8] animate-spin shrink-0" />
          ) : (
            <span className="w-4 h-4 rounded-full border-2 border-[#1D1645]/20 shrink-0" />
          )}
          <span>Getting preview ready</span>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="document-preview-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4 lg:p-6 bg-[#1D1645]/65 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        data-testid="document-preview-modal"
        className={`w-screen h-dvh md:w-[92vw] lg:w-[86vw] md:max-w-[1180px] md:h-[88vh] rounded-none md:rounded-3xl bg-white border-0 md:border border-[#1D1645]/12 shadow-[0_28px_72px_-16px_rgba(29,22,69,0.45)] flex flex-col overflow-hidden ${
          reducedMotion ? '' : 'doczi-anim-modal-enter'
        }`}
      >
        {/* Sticky Top Header (Mobile Android Activity Header vs Desktop Modal Header) */}
        {isMobileViewport ? (
          <header className="shrink-0 bg-white border-b border-[#1D1645]/10 px-4 py-3 flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="preview-modal-close-btn"
              onClick={() => {
                soundManager.play('click');
                onClose();
              }}
              aria-label="Back to Create Document"
              className="p-2 -ml-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <h3
              id="document-preview-modal-title"
              data-testid="preview-modal-active-filename"
              className="font-extrabold text-base text-[#1D1645] truncate text-center flex-1"
              title={displayFileName}
            >
              {isMobileGeneratingState ? 'Create Document' : 'Document Preview'}
            </h3>

            <div className="w-8 flex justify-end">
              {zipBase64 &&
                zipFileName &&
                onDownloadAllZip &&
                successfulCount > 1 &&
                !isMobileGeneratingState && (
                  <button
                    type="button"
                    data-testid="preview-modal-download-zip-btn"
                    onClick={() => {
                      soundManager.play('download');
                      onDownloadAllZip();
                    }}
                    title="Download All ZIP"
                    className="p-2 rounded-xl bg-[#F7F6FF] text-[#7048F8] cursor-pointer"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                )}
            </div>
          </header>
        ) : (
          <header className="shrink-0 bg-white border-b border-[#1D1645]/10 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            {/* Top-Left: Filename + File Type & Status */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  activeItem?.fileType === 'xlsx'
                    ? 'bg-[#28CFA1]/15 text-[#148F6C]'
                    : 'bg-[#7048F8]/12 text-[#7048F8]'
                }`}
              >
                {activeItem?.fileType === 'xlsx' ? (
                  <FileSpreadsheet className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3
                  id="document-preview-modal-title"
                  data-testid="preview-modal-active-filename"
                  className="font-extrabold text-sm sm:text-base text-[#1D1645] leading-tight truncate max-w-[230px] sm:max-w-[400px] lg:max-w-[540px]"
                  title={displayFileName}
                >
                  {displayFileName}
                </h3>
                <p
                  data-testid="preview-modal-status-meta"
                  className="text-xs text-[#6B6785] truncate"
                >
                  {fileTypeSubtitle} ·{' '}
                  <span
                    className={
                      previewStatusText === 'Preview ready' ||
                      previewStatusText === 'Ready to download'
                        ? 'font-semibold text-[#148F6C]'
                        : previewStatusText.includes('failed') ||
                            previewStatusText === 'Preview error'
                          ? 'font-semibold text-rose-600'
                          : 'font-semibold text-[#7048F8]'
                    }
                  >
                    {previewStatusText}
                  </span>
                </p>
              </div>
            </div>

            {/* Top-Right Action Controls: [Download DOCX/XLSX] [X] */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="preview-modal-download-original-btn"
                disabled={!isOriginalReady || !activeItem}
                onClick={() => {
                  if (activeItem && isOriginalReady) {
                    soundManager.play('download');
                    onDownloadOriginal(activeItem);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#28CFA1] hover:bg-[#22B88E] disabled:opacity-45 disabled:cursor-not-allowed text-[#0D3B2E] text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Download {activeFileTypeLabel}</span>
              </button>

              <button
                type="button"
                data-testid="preview-modal-close-btn"
                onClick={() => {
                  soundManager.play('click');
                  onClose();
                }}
                aria-label="Close document preview"
                className="p-2 rounded-xl border border-[#1D1645]/12 text-[#6B6785] hover:text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>
        )}

        {/* Multi-Template Document Selector Strip (shown when 2+ templates generated) */}
        {items.length > 1 && !isMobileGeneratingState && (
          <div
            data-testid="preview-modal-multi-doc-selector"
            className="shrink-0 bg-[#F7F6FF] border-b border-[#1D1645]/10 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {items.map((docItem, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={docItem.id}
                    type="button"
                    data-testid={`preview-modal-doc-tab-${idx}`}
                    onClick={() => {
                      soundManager.play('select');
                      onSelectIndex(idx);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1D1645] text-white shadow-xs'
                        : 'bg-white border border-[#1D1645]/12 text-[#1D1645] hover:border-[#7048F8]/50'
                    }`}
                  >
                    {docItem.generationStatus === 'failed' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : docItem.generationStatus === 'success' ? (
                      <Check className="w-3.5 h-3.5 text-[#28CFA1] shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#7048F8] animate-pulse shrink-0" />
                    )}
                    <span className="truncate max-w-[140px] sm:max-w-[210px]">
                      {docItem.templateName}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase ${
                        isSelected ? 'text-white/75' : 'text-[#6B6785]'
                      }`}
                    >
                      .{docItem.fileType}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isMobileViewport &&
              zipBase64 &&
              zipFileName &&
              onDownloadAllZip &&
              successfulCount > 0 && (
                <button
                  type="button"
                  data-testid="preview-modal-download-zip-btn"
                  onClick={() => {
                    soundManager.play('download');
                    onDownloadAllZip();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#1D1645]/15 hover:bg-[#1D1645] hover:text-white text-[#1D1645] text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Download All ZIP ({successfulCount})</span>
                </button>
              )}
          </div>
        )}

        {/* Main Modal Content Viewport */}
        <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* 1. Fatal Batch Generation Error */}
          {fatalError ? (
            <div
              data-testid="preview-modal-fatal-error"
              className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5 bg-[#F7F6FF]"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div className="space-y-2 max-w-md">
                <h4 className="font-extrabold text-xl text-[#1D1645]">
                  Document Generation Failed
                </h4>
                <p className="text-sm text-[#6B6785] leading-relaxed">
                  {fatalError}
                </p>
                <p className="text-xs text-[#6B6785]">
                  All of your entered form values are safely preserved behind
                  this window.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  data-testid="preview-modal-retry-generation-btn"
                  onClick={() => {
                    soundManager.play('click');
                    onRetryGeneration();
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Generation</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl border border-[#1D1645]/15 bg-white hover:bg-[#F7F6FF] text-[#1D1645] text-xs font-extrabold cursor-pointer transition-colors"
                >
                  Back to Form
                </button>
              </div>
            </div>
          ) : isProcessingOriginal ? (
            /* 2. Dancing Doczi Processing Animation while DOCX/XLSX is being built */
            <div
              data-testid="preview-modal-processing-view"
              className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5 bg-gradient-to-b from-[#F7F6FF] via-white to-[#F7F6FF]"
            >
              <DocziDancingMascot
                mode="processing"
                reducedMotion={reducedMotion}
                size="lg"
              />

              <div className="space-y-1.5 max-w-md">
                <h4
                  data-testid="preview-modal-processing-title"
                  className="font-extrabold text-xl sm:text-2xl text-[#1D1645] tracking-tight"
                >
                  {isMobileViewport
                    ? 'Preparing your document...'
                    : 'Doczi is working its magic!'}
                </h4>
                {!isMobileViewport && (
                  <p className="text-sm text-[#6B6785]">
                    Your document is being prepared directly in your browser.
                  </p>
                )}
              </div>

              {isMobileViewport ? (
                renderMobileGeneratingChecklist()
              ) : (
                <div className="w-full max-w-sm space-y-2.5 pt-1">
                  <div
                    data-testid="preview-modal-stage-label"
                    aria-live="polite"
                    className="text-xs font-extrabold text-[#7048F8]"
                  >
                    {currentStageText}
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#7048F8]/15 overflow-hidden relative">
                    <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#7048F8] via-[#397BFF] to-[#28CFA1] doczi-anim-indeterminate" />
                  </div>
                </div>
              )}
            </div>
          ) : activeItem?.generationStatus === 'failed' ? (
            /* 3. Individual Template Failed Inside a Multi-Template Batch */
            <div
              data-testid="preview-modal-item-failed"
              className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5 bg-[#F7F6FF]"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertCircle className="w-7 h-7" />
              </div>
              <div className="space-y-2 max-w-md">
                <h4 className="font-extrabold text-lg sm:text-xl text-[#1D1645]">
                  Could Not Generate &ldquo;{activeItem.templateName}&rdquo;
                </h4>
                <p className="text-sm text-[#6B6785] leading-relaxed">
                  {activeItem.generationError ||
                    'An unexpected error occurred while generating this document.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.play('click');
                    onRetryGeneration();
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Generation</span>
                </button>
              </div>
            </div>
          ) : activeItem?.fileType === 'docx' && activeItem.fileBlob ? (
            /* 4. Direct In-Browser Microsoft Word Preview (docx-preview) */
            <div className="relative flex-1 flex flex-col min-h-0">
              <DocxPreviewViewer
                key={activeItem.id}
                documentKey={activeItem.id}
                docxBlob={activeItem.fileBlob}
                fileName={activeItem.outputFileName}
                onRenderStart={() => handleDocxRenderStart(activeItem.id)}
                onRenderComplete={() => handleDocxRenderComplete(activeItem.id)}
                onRenderError={(msg) =>
                  handleDocxRenderError(activeItem.id, msg)
                }
              />

              {/* Keep Dancing Doczi visible on top until docx-preview finishes rendering */}
              {isRenderingDocxOverlay && (
                <div
                  data-testid="preview-modal-processing-view"
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5 bg-gradient-to-b from-[#F7F6FF] via-white to-[#F7F6FF]"
                >
                  <DocziDancingMascot
                    mode="processing"
                    reducedMotion={reducedMotion}
                    size="lg"
                  />
                  <div className="space-y-1.5 max-w-md">
                    <h4
                      data-testid="preview-modal-processing-title"
                      className="font-extrabold text-xl sm:text-2xl text-[#1D1645] tracking-tight"
                    >
                      {isMobileViewport
                        ? 'Preparing your document...'
                        : 'Doczi is working its magic!'}
                    </h4>
                    {!isMobileViewport && (
                      <p className="text-sm text-[#6B6785]">
                        Rendering your Word document preview locally in your
                        browser.
                      </p>
                    )}
                  </div>
                  {isMobileViewport ? (
                    renderMobileGeneratingChecklist()
                  ) : (
                    <div className="w-full max-w-sm space-y-2.5 pt-1">
                      <div
                        data-testid="preview-modal-stage-label"
                        aria-live="polite"
                        className="text-xs font-extrabold text-[#7048F8]"
                      >
                        Getting your preview ready...
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#7048F8]/15 overflow-hidden relative">
                        <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#7048F8] via-[#397BFF] to-[#28CFA1] doczi-anim-indeterminate" />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeItem?.fileType === 'xlsx' && isOriginalReady ? (
            /* 5. Excel Workbook Completion & Worksheet Summary (never routed to docx-preview) */
            <ExcelPreviewPanel
              fileName={activeItem.outputFileName}
              templateName={activeItem.templateName}
              fileBase64={activeItem.fileBase64}
              sourceTemplateBase64={activeItem.sourceTemplateBase64}
              fields={activeItem.effectiveFields}
              values={activeItem.formValues}
              onDownloadXlsx={() => onDownloadOriginal(activeItem)}
            />
          ) : null}
        </div>

        {/* Sticky Bottom Download Bar on Mobile (Matches Screen 6 in Proposal) */}
        {isMobileViewport && !isMobileGeneratingState && !fatalError && (
          <footer className="shrink-0 bg-white border-t border-[#1D1645]/10 p-4 space-y-2">
            <button
              type="button"
              data-testid="preview-modal-download-original-btn"
              disabled={!isOriginalReady || !activeItem}
              onClick={() => {
                if (activeItem && isOriginalReady) {
                  soundManager.play('download');
                  onDownloadOriginal(activeItem);
                }
              }}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#7655F6] to-[#6342E8] hover:from-[#6846EB] hover:to-[#5635D9] disabled:opacity-45 text-white text-sm font-extrabold shadow-md shadow-[#7048F8]/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download {activeFileTypeLabel}</span>
            </button>
          </footer>
        )}
      </div>
    </div>
  );
};
