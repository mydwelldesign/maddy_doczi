import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowRight,
  BookmarkCheck,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  Folder,
  FolderOpen,
  Info,
  Layers,
  Link2,
  ListChecks,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CombinedTemplateField,
  CurrencyCode,
  DocumentTemplate,
  FieldConflictInfo,
  FieldDataType,
  GeneratedDocumentRecord,
  GenerationBatchSummary,
  ImageValuePayload,
  TemplateField,
} from '../types/doczi.ts';
import {
  applyAutomaticDateAndYearDefaults,
  buildCombinedTemplateFields,
  calculateDefaultInsertionDimensions,
  convertDimensionUnit,
  detectImageMetadata,
  executeBatchDocumentGeneration,
  extractAndMatchFormValuesFromReferenceFile,
  type FileDataMappingItem,
  filterAndGroupTemplatesForDrawer,
  formatCurrencyValue,
  getCurrentLocalDateDdMmYyyy,
  getCurrentLocalYearYyyy,
  groupTemplatesByVaultFolders,
  isDateField,
  isYearField,
  normalizeDateToDdMmYyyy,
  resolveDropdownLinksAutoFill,
  validateCombinedBatchValues,
} from '../utils/documentEngine.ts';
import { ConfettiBurst, PlayfulButton } from './PlayfulUI.tsx';
import { DatePickerInput } from './DatePickerInput.tsx';
import {
  DocumentPreviewModal,
  type PreviewDocumentItem,
  type PreviewProcessingStage,
} from './DocumentPreviewModal.tsx';
import {
  base64ToOfficeBlob,
  triggerBlobDownload,
} from '../utils/docxPreviewHelpers.ts';
import { soundManager } from '../utils/soundManager.ts';

interface DocumentGeneratorViewProps {
  templates: DocumentTemplate[];
  selectedTemplateId: string | null;
  onSelectTemplate: (templateId: string) => void;
  selectedTemplateIds?: string[];
  onSelectedTemplateIdsChange?: React.Dispatch<React.SetStateAction<string[]>>;
  onDocumentGenerated: (
    record: Omit<GeneratedDocumentRecord, 'id' | 'createdAt'>
  ) => Promise<void>;
  currentUser: {
    uid: string;
    displayName: string;
    email: string;
    organizationId: string;
  };
  values?: Record<string, string>;
  onValuesChange?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reducedMotion?: boolean;
}

const RECENT_FORMS_STORAGE_KEY = 'doczi_recent_form_ids_v1';
const SAVED_FORM_DRAFT_STORAGE_KEY = 'doczi_saved_form_draft_values_v1';

export function triggerBase64Download(
  base64Data: string,
  fileName: string,
  fileType: 'docx' | 'xlsx' | 'zip'
): void {
  const mime =
    fileType === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : fileType === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/zip';

  const byteCharacters = atob(base64Data);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const blob = new Blob([byteArray], { type: mime });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function createSamplePngBase64(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#7048F8';
      ctx.fillRect(0, 0, 400, 300);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('DOCZI MUNICIPAL', 65, 130);
      ctx.font = 'normal 18px sans-serif';
      ctx.fillText('Official Seal & Crest', 110, 175);
      return canvas.toDataURL('image/png');
    }
  } catch {}
  return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
}

interface ImageUploadControlProps {
  field: TemplateField;
  value: string;
  onChange: (val: string) => void;
  hasErr: boolean;
  fieldError?: string;
  reducedMotion?: boolean;
}

export const ImageUploadFieldControl: React.FC<ImageUploadControlProps> = ({
  field,
  value,
  onChange,
  hasErr,
  fieldError,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  let payload: ImageValuePayload | null = null;
  try {
    if (value) {
      payload = JSON.parse(value);
    }
  } catch {}

  const maxMb = field.imageMaxFileSizeMb ?? 5;

  const handleProcessFile = (file: File) => {
    setInternalError(null);
    if (!file) return;

    if (file.size > maxMb * 1024 * 1024) {
      const msg = `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the ${maxMb} MB maximum limit.`;
      setInternalError(msg);
      soundManager.play('error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const result = e.target?.result;
        if (!result) throw new Error('File read failed');
        const uint8 = new Uint8Array(result as ArrayBuffer);
        const meta = detectImageMetadata(uint8, field.imageFallbackDpi ?? 96);

        let binaryStr = '';
        const len = uint8.byteLength;
        for (let i = 0; i < len; i++) {
          binaryStr += String.fromCharCode(uint8[i]);
        }
        const b64 = btoa(binaryStr);
        const dataUrl = `data:${meta.mimeType};base64,${b64}`;

        const initialUnit = field.imageDefaultUnit || 'in';
        const defaultFit = calculateDefaultInsertionDimensions(
          meta.originalWidth,
          meta.originalHeight,
          field.imageDefaultWidth || 5.5,
          field.imageDefaultHeight || 4.0,
          field.imageFallbackDpi || 96
        );

        let insertW = defaultFit.widthInches;
        let insertH = defaultFit.heightInches;
        if (initialUnit === 'px') {
          insertW = convertDimensionUnit(insertW, 'in', 'px');
          insertH = convertDimensionUnit(insertH, 'in', 'px');
        }

        const newPayload: ImageValuePayload = {
          base64: dataUrl,
          fileName: file.name,
          fileSize: file.size,
          mimeType: meta.mimeType,
          originalWidth: meta.originalWidth,
          originalHeight: meta.originalHeight,
          aspectRatio: meta.aspectRatio,
          dpi: meta.dpi,
          hasDpiMetadata: meta.hasDpiMetadata,
          insertWidth: insertW,
          insertHeight: insertH,
          unit: initialUnit,
          lockAspectRatio: field.imageLockAspectRatio ?? true,
        };

        onChange(JSON.stringify(newPayload));
        soundManager.play('select');
      } catch (err) {
        soundManager.play('error');
        setInternalError(
          err instanceof Error
            ? err.message
            : 'Unsupported or corrupted image file. Please upload a valid JPG, JPEG, or PNG image.'
        );
      }
    };
    reader.onerror = () => {
      soundManager.play('error');
      setInternalError('Unable to read this file. Please choose another image.');
    };
    reader.readAsArrayBuffer(file);
  };

  const handleWidthChange = (val: number) => {
    if (!payload) return;
    const nextW = Math.max(0.1, val);
    let nextH = payload.insertHeight;

    if (payload.lockAspectRatio) {
      const ratio = payload.originalWidth / payload.originalHeight;
      nextH = Number((nextW / ratio).toFixed(2));
    }

    const updated: ImageValuePayload = {
      ...payload,
      insertWidth: nextW,
      insertHeight: nextH,
    };
    onChange(JSON.stringify(updated));
  };

  const handleHeightChange = (val: number) => {
    if (!payload) return;
    const nextH = Math.max(0.1, val);
    let nextW = payload.insertWidth;

    if (payload.lockAspectRatio) {
      const ratio = payload.originalWidth / payload.originalHeight;
      nextW = Number((nextH * ratio).toFixed(2));
    }

    const updated: ImageValuePayload = {
      ...payload,
      insertWidth: nextW,
      insertHeight: nextH,
    };
    onChange(JSON.stringify(updated));
  };

  const handleUnitToggle = (targetUnit: 'in' | 'px') => {
    if (!payload || payload.unit === targetUnit) return;
    soundManager.play('toggle');
    const convertedW = convertDimensionUnit(payload.insertWidth, payload.unit, targetUnit);
    const convertedH = convertDimensionUnit(payload.insertHeight, payload.unit, targetUnit);
    const updated: ImageValuePayload = {
      ...payload,
      unit: targetUnit,
      insertWidth: convertedW,
      insertHeight: convertedH,
    };
    onChange(JSON.stringify(updated));
  };

  const handleLockToggle = () => {
    if (!payload) return;
    soundManager.play('toggle');
    const nextLock = !payload.lockAspectRatio;
    let nextH = payload.insertHeight;
    if (nextLock) {
      const ratio = payload.originalWidth / payload.originalHeight;
      nextH = Number((payload.insertWidth / ratio).toFixed(2));
    }
    const updated: ImageValuePayload = {
      ...payload,
      lockAspectRatio: nextLock,
      insertHeight: nextH,
    };
    onChange(JSON.stringify(updated));
  };

  const handleResetToDefault = () => {
    if (!payload) return;
    soundManager.play('click');
    const defaultFit = calculateDefaultInsertionDimensions(
      payload.originalWidth,
      payload.originalHeight,
      field.imageDefaultWidth || 5.5,
      field.imageDefaultHeight || 4.0,
      field.imageFallbackDpi || 96
    );

    let insertW = defaultFit.widthInches;
    let insertH = defaultFit.heightInches;
    if (payload.unit === 'px') {
      insertW = convertDimensionUnit(insertW, 'in', 'px');
      insertH = convertDimensionUnit(insertH, 'in', 'px');
    }

    const updated: ImageValuePayload = {
      ...payload,
      insertWidth: insertW,
      insertHeight: insertH,
      lockAspectRatio: true,
    };
    onChange(JSON.stringify(updated));
  };

  const handleRemove = () => {
    soundManager.play('click');
    onChange('');
    setInternalError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  let hasDistortion = false;
  if (payload && !payload.lockAspectRatio) {
    const currentRatio = payload.insertWidth / payload.insertHeight;
    const origRatio = payload.originalWidth / payload.originalHeight;
    if (Math.abs(currentRatio - origRatio) / origRatio > 0.05) {
      hasDistortion = true;
    }
  }

  const effectiveError = internalError || (hasErr ? fieldError : null);

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files[0]) {
            handleProcessFile(files[0]);
          }
        }}
        className="hidden"
        aria-label={`Upload image for ${field.label}`}
      />

      {!payload ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(false);
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              handleProcessFile(e.dataTransfer.files[0]);
            }
          }}
          className={`relative rounded-2xl border-2 border-dashed p-5 text-center transition-all ${
            dragActive
              ? 'border-[#7048F8] bg-[#7048F8]/10 ring-4 ring-[#7048F8]/20'
              : effectiveError
                ? 'border-rose-400 bg-rose-50/30'
                : 'border-[#1D1645]/15 bg-[#F7F6FF]/60 hover:border-[#7048F8]/50 hover:bg-[#F7F6FF]'
          }`}
        >
          <div className="flex flex-col items-center justify-center gap-2">
            <div className="w-11 h-11 rounded-2xl bg-white text-[#7048F8] shadow-xs flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7048F8] text-white text-xs font-bold hover:bg-[#5E38E0] transition-colors shadow-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload / Browse Image</span>
              </button>
              <p className="text-xs text-[#74718B] mt-1.5">
                Drag and drop JPG, JPEG or PNG here · Max size: {maxMb} MB
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#1D1645]/12 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1D1645]/8">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={payload.base64}
                alt={payload.fileName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-xl object-cover border border-[#1D1645]/10 shrink-0 bg-slate-50"
              />
              <div className="min-w-0">
                <p className="font-extrabold text-sm text-[#1D1645] truncate max-w-[240px] sm:max-w-md">
                  {payload.fileName}
                </p>
                <p className="text-xs text-[#74718B] tabular-nums">
                  {(payload.fileSize / 1024).toFixed(1)} KB ·{' '}
                  {payload.mimeType.replace('image/', '').toUpperCase()} ·{' '}
                  {payload.originalWidth} × {payload.originalHeight} px
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1D1645]/12 bg-white text-xs font-bold text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#7048F8]" />
                <span>Replace</span>
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50/60 text-xs font-bold text-rose-600 hover:bg-rose-100/60 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            </div>
          </div>

          {/* Editable Image Insertion Dimensions */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#1D1645]">
                Insertion Size ({payload.aspectRatio})
              </span>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F7F6FF] border border-[#1D1645]/10 text-xs">
                  <button
                    type="button"
                    onClick={() => handleUnitToggle('in')}
                    className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                      payload.unit === 'in'
                        ? 'bg-[#7048F8] text-white'
                        : 'text-[#74718B] hover:text-[#1D1645]'
                    }`}
                  >
                    Inches
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUnitToggle('px')}
                    className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                      payload.unit === 'px'
                        ? 'bg-[#7048F8] text-white'
                        : 'text-[#74718B] hover:text-[#1D1645]'
                    }`}
                  >
                    Pixels
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F7F6FF] border border-[#1D1645]/10 text-xs font-semibold text-[#1D1645] hover:bg-[#1D1645]/5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-[#7048F8]" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#74718B] mb-1">
                  Insert Width ({payload.unit})
                </label>
                <input
                  type="number"
                  step={payload.unit === 'in' ? '0.01' : '1'}
                  min="0.1"
                  value={payload.insertWidth}
                  onChange={(e) => handleWidthChange(Number(e.target.value) || 0.1)}
                  className="w-full rounded-xl border border-[#1D1645]/15 bg-white px-3 py-2 text-sm font-mono font-bold tabular-nums text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#74718B] mb-1">
                  Insert Height ({payload.unit})
                </label>
                <input
                  type="number"
                  step={payload.unit === 'in' ? '0.01' : '1'}
                  min="0.1"
                  value={payload.insertHeight}
                  onChange={(e) => handleHeightChange(Number(e.target.value) || 0.1)}
                  className="w-full rounded-xl border border-[#1D1645]/15 bg-white px-3 py-2 text-sm font-mono font-bold tabular-nums text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleLockToggle}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  payload.lockAspectRatio
                    ? 'bg-[#28CFA1]/15 text-[#0D3B2E] border border-[#28CFA1]/40'
                    : 'bg-[#FFCA55]/20 text-[#7D5300] border border-[#FFCA55]/50'
                }`}
              >
                {payload.lockAspectRatio ? (
                  <Lock className="w-3.5 h-3.5 text-[#148F6C]" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-[#C48400]" />
                )}
                <span>
                  {payload.lockAspectRatio
                    ? 'Lock Aspect Ratio Enabled'
                    : 'Aspect Ratio Unlocked'}
                </span>
              </button>
            </div>

            {hasDistortion && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200/80 p-2.5 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Aspect ratio is unlocked (original ratio is {payload.aspectRatio}).
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {effectiveError && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600 px-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{effectiveError}</span>
        </div>
      )}
    </div>
  );
};

export const DocumentGeneratorView: React.FC<DocumentGeneratorViewProps> = ({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  selectedTemplateIds: externalSelectedIds,
  onSelectedTemplateIdsChange,
  onDocumentGenerated,
  currentUser,
  values: externalValues,
  onValuesChange,
  reducedMotion = false,
}) => {
  // Strictly enforce organization isolation & published status
  const publishedTemplates = useMemo(
    () =>
      templates.filter(
        (t) =>
          t.status === 'published' &&
          (!t.organizationId || t.organizationId === currentUser.organizationId)
      ),
    [templates, currentUser.organizationId]
  );

  // State A (Expanded Left Form List) vs State B (Collapsed Left Form List)
  // Desktop (>= 1024px) defaults to Expanded (State A); Mobile (< 1024px) defaults to Collapsed (State B)
  const [isFormsDrawerOpen, setIsFormsDrawerOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return true;
  });

  const wasDesktopViewportRef = useRef<boolean>(
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleViewportResize = () => {
      const isDesktopNow = window.innerWidth >= 1024;
      if (wasDesktopViewportRef.current && !isDesktopNow) {
        setIsFormsDrawerOpen(false);
      } else if (!wasDesktopViewportRef.current && isDesktopNow) {
        setIsFormsDrawerOpen(true);
      }
      wasDesktopViewportRef.current = isDesktopNow;
    };
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, []);

  // Search and category filter inside the Left Form List Panel
  const [drawerSearchQuery, setDrawerSearchQuery] = useState('');
  const [drawerCategoryFilter, setDrawerCategoryFilter] = useState('All');
  const [recentTemplateIds, setRecentTemplateIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(RECENT_FORMS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [customVaultFolders] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('doczi_custom_vault_folders_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Multi-select template IDs state
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>(() => {
    if (
      selectedTemplateId &&
      publishedTemplates.some((t) => t.id === selectedTemplateId)
    ) {
      return [selectedTemplateId];
    }
    return publishedTemplates[0] ? [publishedTemplates[0].id] : [];
  });
  const selectedTemplateIds = externalSelectedIds ?? internalSelectedIds;
  const setSelectedTemplateIds =
    onSelectedTemplateIdsChange ?? setInternalSelectedIds;

  // Initialize default selection once on first mount if empty
  const didInitSelectionRef = useRef(selectedTemplateIds.length > 0);
  useEffect(() => {
    if (selectedTemplateIds.length > 0) {
      didInitSelectionRef.current = true;
      return;
    }
    if (
      !didInitSelectionRef.current &&
      publishedTemplates.length > 0
    ) {
      didInitSelectionRef.current = true;
      if (
        selectedTemplateId &&
        publishedTemplates.some((t) => t.id === selectedTemplateId)
      ) {
        setSelectedTemplateIds([selectedTemplateId]);
      } else {
        setSelectedTemplateIds([publishedTemplates[0].id]);
      }
    }
  }, [publishedTemplates, selectedTemplateId, selectedTemplateIds.length, setSelectedTemplateIds]);

  // Sync if parent explicitly passes a new selectedTemplateId (e.g. clicking "Fill & Generate" from My Templates)
  const prevExternalSelectedIdRef = useRef<string | null>(selectedTemplateId);
  useEffect(() => {
    if (
      selectedTemplateId &&
      selectedTemplateId !== prevExternalSelectedIdRef.current &&
      publishedTemplates.some((t) => t.id === selectedTemplateId)
    ) {
      prevExternalSelectedIdRef.current = selectedTemplateId;
      setSelectedTemplateIds((prev) =>
        prev.includes(selectedTemplateId) ? prev : [selectedTemplateId]
      );
    }
  }, [selectedTemplateId, publishedTemplates, setSelectedTemplateIds]);

  // Prune any template IDs that are no longer published or in org
  useEffect(() => {
    setSelectedTemplateIds((prev) => {
      const validIds = prev.filter((id) =>
        publishedTemplates.some((t) => t.id === id)
      );
      return validIds.length === prev.length ? prev : validIds;
    });
  }, [publishedTemplates, setSelectedTemplateIds]);

  // Preserve selected Templates in the order they appear in publishedTemplates
  const selectedTemplates = useMemo(
    () => publishedTemplates.filter((t) => selectedTemplateIds.includes(t.id)),
    [publishedTemplates, selectedTemplateIds]
  );

  // Filter and group templates for the Left Form List Panel using actual Template Folder names
  const drawerData = useMemo(
    () =>
      filterAndGroupTemplatesForDrawer(publishedTemplates, {
        searchQuery: drawerSearchQuery,
        categoryFilter: drawerCategoryFilter,
        recentTemplateIds,
        customFolders: customVaultFolders,
      }),
    [
      publishedTemplates,
      drawerSearchQuery,
      drawerCategoryFilter,
      recentTemplateIds,
      customVaultFolders,
    ]
  );

  // Folder-first grouping for the Left Sidebar (named folders first, Uncategorized at bottom)
  const sidebarFolderData = useMemo(
    () =>
      groupTemplatesByVaultFolders(publishedTemplates, {
        searchQuery: drawerSearchQuery,
        customFolders: customVaultFolders,
      }),
    [publishedTemplates, drawerSearchQuery, customVaultFolders]
  );

  // Top Collapsible Template Selection Bar state (closed by default per Part 3.1)
  const [isTopSelectorOpen, setIsTopSelectorOpen] = useState(false);
  const [topSelectorSearch, setTopSelectorSearch] = useState('');
  const topSelectorRef = useRef<HTMLDivElement | null>(null);

  const topSelectorFolderData = useMemo(
    () =>
      groupTemplatesByVaultFolders(publishedTemplates, {
        searchQuery: topSelectorSearch,
        customFolders: customVaultFolders,
      }),
    [publishedTemplates, topSelectorSearch, customVaultFolders]
  );

  // Close top template selector dropdown on outside click or Escape key (Part 3.2 #3)
  useEffect(() => {
    if (!isTopSelectorOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (
        topSelectorRef.current &&
        !topSelectorRef.current.contains(e.target as Node)
      ) {
        setIsTopSelectorOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTopSelectorOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTopSelectorOpen]);

  // Left Sidebar folders start collapsed when Create Document opens (Part 4.2 #1)
  const [expandedFolders, setExpandedFolders] = useState<
    Record<string, boolean>
  >({});

  const handleToggleFolderExpand = (folderName: string) => {
    soundManager.play('click');
    setExpandedFolders((prev) => ({
      ...prev,
      [folderName]: !prev[folderName],
    }));
  };

  // User-selected overrides for resolvable conflicts
  const [conflictOverrides, setConflictOverrides] = useState<
    Record<string, Partial<TemplateField>>
  >({});

  // Build deduplicated combined fields & conflict info across all selected templates
  // in deterministic administrator-configured field order (Part 1.3)
  const { combinedFields, allConflicts, hasBlockingConflicts } = useMemo(
    () => buildCombinedTemplateFields(selectedTemplates, conflictOverrides),
    [selectedTemplates, conflictOverrides]
  );

  // Form values are intentionally preserved when templates are added, removed, or when switching tabs
  const [internalValues, setInternalValues] = useState<Record<string, string>>(
    {}
  );
  const rawValues = externalValues ?? internalValues;
  const setValues = onValuesChange ?? setInternalValues;

  // Compute effective values with automatic local Date (DD/MM/YYYY) and Year (YYYY) defaults
  const values = useMemo(
    () =>
      applyAutomaticDateAndYearDefaults(
        combinedFields.map((cf) => cf.mergedField),
        rawValues
      ),
    [combinedFields, rawValues]
  );

  // Sync automatic defaults into state so they persist across template changes and tab switches
  useEffect(() => {
    const mergedList = combinedFields.map((cf) => cf.mergedField);
    if (mergedList.length === 0) return;
    setValues((prev) => {
      const next = applyAutomaticDateAndYearDefaults(mergedList, prev);
      const changed = Object.keys(next).some((k) => next[k] !== prev[k]);
      return changed ? next : prev;
    });
  }, [combinedFields, setValues]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [expandedFieldKey, setExpandedFieldKey] = useState<string | null>(null);
  const [shakeFields, setShakeFields] = useState(false);
  const [autoFilledNotice, setAutoFilledNotice] = useState<{
    keys: string[];
    sourceLabel: string;
  } | null>(null);
  const [draftSavedBanner, setDraftSavedBanner] = useState<string | null>(null);

  // Map Data from File modal state
  const [showMapFromFileModal, setShowMapFromFileModal] = useState(false);
  const [mapFileName, setMapFileName] = useState<string | null>(null);
  const [mapExtracting, setMapExtracting] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mappedCandidates, setMappedCandidates] = useState<
    Array<FileDataMappingItem & { selected: boolean }>
  >([]);
  const mapFileInputRef = useRef<HTMLInputElement | null>(null);

  // Batch generation & direct in-browser preview modal state
  const [generating, setGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    completed: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] =
    useState<GenerationBatchSummary | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewItems, setPreviewItems] = useState<PreviewDocumentItem[]>([]);
  const [previewActiveIndex, setPreviewActiveIndex] = useState<number>(0);
  const [previewStage, setPreviewStage] =
    useState<PreviewProcessingStage>('preparing');
  const [previewStageDetail, setPreviewStageDetail] = useState<string>('');
  const [previewFatalError, setPreviewFatalError] = useState<string | null>(
    null
  );

  const recordRecentTemplates = (ids: string[]) => {
    setRecentTemplateIds((prev) => {
      const next = Array.from(new Set([...ids, ...prev])).slice(0, 5);
      try {
        window.localStorage.setItem(
          RECENT_FORMS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {}
      return next;
    });
  };

  const handleToggleTemplate = (templateId: string) => {
    soundManager.play('select');
    setBatchSummary(null);
    setGenerationError(null);
    const exists = selectedTemplateIds.includes(templateId);
    const next = exists
      ? selectedTemplateIds.filter((id) => id !== templateId)
      : [...selectedTemplateIds, templateId];
    setSelectedTemplateIds(next);
    if (!exists) {
      recordRecentTemplates([templateId]);
    }
    if (next.length > 0) {
      onSelectTemplate(next[0]);
    }
  };

  const handleSelectAllTemplates = () => {
    soundManager.play('select');
    setBatchSummary(null);
    setGenerationError(null);
    const allIds = drawerData.filteredTemplates.map((t) => t.id);
    const mergedIds = Array.from(new Set([...selectedTemplateIds, ...allIds]));
    setSelectedTemplateIds(mergedIds);
    if (mergedIds[0]) {
      onSelectTemplate(mergedIds[0]);
    }
  };

  const handleClearSelection = () => {
    soundManager.play('click');
    setBatchSummary(null);
    setGenerationError(null);
    setSelectedTemplateIds([]);
  };

  const handleResetClearForm = () => {
    soundManager.play('click');
    setErrors({});
    setBatchSummary(null);
    setGenerationError(null);
    setAutoFilledNotice(null);
    const mergedFields = combinedFields.map((cf) => cf.mergedField);
    const freshDefaults = applyAutomaticDateAndYearDefaults(mergedFields, {});
    const clearedMap: Record<string, string> = {};
    for (const f of mergedFields) {
      clearedMap[f.key] = freshDefaults[f.key] ?? '';
    }
    setValues(clearedMap);
  };

  const handleSaveFormDraft = () => {
    soundManager.play('saveSuccess');
    try {
      window.localStorage.setItem(
        SAVED_FORM_DRAFT_STORAGE_KEY,
        JSON.stringify({
          organizationId: currentUser.organizationId,
          selectedTemplateIds,
          values,
          savedAt: new Date().toISOString(),
        })
      );
    } catch {}
    setDraftSavedBanner('Form draft values saved for this workspace.');
    window.setTimeout(() => setDraftSavedBanner(null), 3200);
  };

  const handleFieldChange = (key: string, val: string) => {
    const mergedFields = combinedFields.map((cf) => cf.mergedField);
    const { updatedValues, autoFilledKeys, clearedKeys, sourceLabel } =
      resolveDropdownLinksAutoFill(key, val, mergedFields, values);

    setValues((prev) => ({
      ...prev,
      ...updatedValues,
    }));

    if (autoFilledKeys.length > 0 && sourceLabel) {
      setAutoFilledNotice({ keys: autoFilledKeys, sourceLabel });
    } else if (clearedKeys.length > 0) {
      setAutoFilledNotice((prev) => {
        if (!prev) return null;
        const remaining = prev.keys.filter((k) => !clearedKeys.includes(k));
        return remaining.length > 0 ? { ...prev, keys: remaining } : null;
      });
    } else if (autoFilledNotice?.keys.includes(key)) {
      setAutoFilledNotice((prev) => {
        if (!prev) return null;
        const remaining = prev.keys.filter((k) => k !== key);
        return remaining.length > 0 ? { ...prev, keys: remaining } : null;
      });
    }

    const keysToClearErrors = [key, ...autoFilledKeys, ...clearedKeys];
    setErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of keysToClearErrors) {
        if (next[k]) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  const handleSetConflictOverride = (
    key: string,
    patch: Partial<TemplateField> | null
  ) => {
    soundManager.play('toggle');
    setConflictOverrides((prev) => {
      const next = { ...prev };
      if (!patch) {
        delete next[key];
      } else {
        next[key] = { ...(next[key] || {}), ...patch };
      }
      return next;
    });
  };

  const handleFillSampleValues = () => {
    if (combinedFields.length === 0) return;
    soundManager.play('click');
    const next: Record<string, string> = { ...values };
    const mergedList = combinedFields.map((c) => c.mergedField);
    const autoFilledInPass = new Set<string>();
    for (const cf of combinedFields) {
      const f = cf.mergedField;
      const k = f.key.toLowerCase();
      if (f.type === 'currency') {
        next[f.key] =
          k.includes('cost') || k.includes('amount') || k.includes('price')
            ? '1250000.50'
            : '85000.00';
      } else if (f.type === 'image_upload') {
        const sampleB64 = createSamplePngBase64();
        const initialUnit = f.imageDefaultUnit || 'in';
        const defaultFit = calculateDefaultInsertionDimensions(
          400,
          300,
          f.imageDefaultWidth || 4.0,
          f.imageDefaultHeight || 3.0,
          f.imageFallbackDpi || 96
        );
        let insertW = defaultFit.widthInches;
        let insertH = defaultFit.heightInches;
        if (initialUnit === 'px') {
          insertW = convertDimensionUnit(insertW, 'in', 'px');
          insertH = convertDimensionUnit(insertH, 'in', 'px');
        }
        const samplePayload: ImageValuePayload = {
          base64: sampleB64,
          fileName: `${f.key}_seal.png`,
          fileSize: 15420,
          mimeType: 'image/png',
          originalWidth: 400,
          originalHeight: 300,
          aspectRatio: '4:3',
          dpi: 96,
          hasDpiMetadata: false,
          insertWidth: insertW,
          insertHeight: insertH,
          unit: initialUnit,
          lockAspectRatio: true,
        };
        next[f.key] = JSON.stringify(samplePayload);
      } else if (f.type === 'year' || isYearField(f)) {
        next[f.key] =
          next[f.key]?.trim() || f.defaultValue || getCurrentLocalYearYyyy();
      } else if (f.type === 'date' || isDateField(f)) {
        next[f.key] =
          next[f.key]?.trim() ||
          (f.defaultValue
            ? normalizeDateToDdMmYyyy(f.defaultValue)
            : getCurrentLocalDateDdMmYyyy());
      } else if (f.type === 'number') {
        next[f.key] = k.includes('area') ? '2850.50' : '14500.00';
      } else if (f.type === 'dropdown') {
        if (autoFilledInPass.has(f.key) && next[f.key]) {
          continue;
        }
        const opts = (f.options || []).map((o) => o.trim()).filter(Boolean);
        const picked = opts[0] || 'Standard';
        const { updatedValues, autoFilledKeys } = resolveDropdownLinksAutoFill(
          f.key,
          picked,
          mergedList,
          next
        );
        Object.assign(next, updatedValues);
        for (const filledKey of autoFilledKeys) {
          autoFilledInPass.add(filledKey);
        }
      } else if (f.type === 'yes_no_na') {
        next[f.key] = 'Yes';
      } else if (f.type === 'long_text') {
        next[f.key] =
          'Site perimeter, access roads, and drainage channels inspected and verified in full compliance with municipal standards.';
      } else if (k.includes('company')) {
        next[f.key] = 'Emerald Bay Developments Ltd.';
      } else if (k.includes('plot')) {
        next[f.key] = 'PLT-704-NORTH';
      } else {
        next[f.key] = `Sample ${f.label}`;
      }
    }
    setValues(next);
    setErrors({});
  };

  /* ==========================================================================
   * MAP DATA FROM FILE HANDLERS (Client-Side Deterministic Reference Extraction)
   * ======================================================================== */

  const handleOpenMapFromFileModal = () => {
    soundManager.play('click');
    setMapError(null);
    setMapFileName(null);
    setMappedCandidates([]);
    setShowMapFromFileModal(true);
  };

  const handleProcessReferenceFileForMapping = async (file: File) => {
    setMapError(null);
    setMapExtracting(true);
    setMapFileName(file.name);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < uint8.byteLength; i++) {
        binary += String.fromCharCode(uint8[i]);
      }
      const base64 = btoa(binary);
      const mergedList = combinedFields.map((cf) => cf.mergedField);
      const result = await extractAndMatchFormValuesFromReferenceFile({
        fileName: file.name,
        fileBase64: base64,
        fields: mergedList,
        currentValues: values,
      });

      if (result.matchedItems.length === 0) {
        setMapError(
          'No matching field values were found in this file. Upload a .docx, .xlsx, .csv, .json, or .txt file containing field labels and values (or click "Load Sample Reference Data").'
        );
        setMappedCandidates([]);
      } else {
        setMappedCandidates(
          result.matchedItems.map((item) => ({ ...item, selected: true }))
        );
        soundManager.play('select');
      }
    } catch (err) {
      setMapError(
        err instanceof Error
          ? err.message
          : 'Unable to parse the uploaded reference file.'
      );
    } finally {
      setMapExtracting(false);
    }
  };

  const handleLoadSampleReferenceForMapping = async () => {
    soundManager.play('click');
    setMapError(null);
    setMapExtracting(true);
    setMapFileName('Sample_Project_Data_Sheet.txt');

    const mergedList = combinedFields.map((cf) => cf.mergedField);
    const sampleLines: string[] = [];
    for (const f of mergedList) {
      if (f.type === 'image_upload') continue;
      const k = f.key.toLowerCase();
      if (f.type === 'dropdown' && (f.options || []).length > 0) {
        sampleLines.push(`${f.label}: ${f.options[0]}`);
      } else if (f.type === 'date' || isDateField(f)) {
        sampleLines.push(`${f.label}: ${getCurrentLocalDateDdMmYyyy()}`);
      } else if (f.type === 'year' || isYearField(f)) {
        sampleLines.push(`${f.label}: ${getCurrentLocalYearYyyy()}`);
      } else if (f.type === 'currency') {
        sampleLines.push(`${f.label}: 1450000.00`);
      } else if (f.type === 'number') {
        sampleLines.push(`${f.label}: 3250.75`);
      } else if (f.type === 'yes_no_na') {
        sampleLines.push(`${f.label}: Yes`);
      } else if (k.includes('company')) {
        sampleLines.push(`${f.label}: Skyline Vertex Infrastructure Pvt. Ltd.`);
      } else if (k.includes('plot')) {
        sampleLines.push(`${f.label}: PLT-808-EAST`);
      } else {
        sampleLines.push(`${f.label}: Verified ${f.label}`);
      }
    }
    const textContent = sampleLines.join('\n');
    const base64 = btoa(
      Array.from(new TextEncoder().encode(textContent))
        .map((b) => String.fromCharCode(b))
        .join('')
    );

    const result = await extractAndMatchFormValuesFromReferenceFile({
      fileName: 'Sample_Project_Data_Sheet.txt',
      fileBase64: base64,
      fields: mergedList,
      currentValues: values,
    });

    setMappedCandidates(
      result.matchedItems.map((item) => ({ ...item, selected: true }))
    );
    setMapExtracting(false);
  };

  const handleApplyMappedCandidates = () => {
    const selectedItems = mappedCandidates.filter((c) => c.selected);
    if (selectedItems.length === 0) {
      setShowMapFromFileModal(false);
      return;
    }
    soundManager.play('publishSuccess');
    const mergedList = combinedFields.map((cf) => cf.mergedField);
    let nextVals = { ...values };
    for (const item of selectedItems) {
      const res = resolveDropdownLinksAutoFill(
        item.fieldKey,
        item.suggestedValue,
        mergedList,
        nextVals
      );
      nextVals = res.updatedValues;
    }
    setValues(nextVals);
    setErrors({});
    setShowMapFromFileModal(false);
    setDraftSavedBanner(
      `Mapped ${selectedItems.length} field value${
        selectedItems.length === 1 ? '' : 's'
      } from "${mapFileName || 'reference file'}".`
    );
    window.setTimeout(() => setDraftSavedBanner(null), 3500);
  };

  const runDocumentGeneration = async () => {
    if (selectedTemplates.length === 0 || generating) return;

    setGenerationError(null);
    const validation = validateCombinedBatchValues(
      selectedTemplates,
      values,
      conflictOverrides
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.blockingConflicts.length > 0) {
        setGenerationError(
          'Cannot generate documents while selected templates have incompatible field type conflicts. Please resolve the conflict in Template Studio or deselect the conflicting template.'
        );
      }
      soundManager.play('error');
      if (!reducedMotion) {
        setShakeFields(true);
        window.setTimeout(() => setShakeFields(false), 360);
      }
      return;
    }

    // Immediately open the centered Document Preview popup with the dancing Doczi mascot
    const batchTimestamp = Date.now();
    const initialItems: PreviewDocumentItem[] = selectedTemplates.map(
      (tmpl, idx) => {
        const expectedName = `${tmpl.name.replace(/[^\w\-. ]+/g, '_')}_Completed.${tmpl.fileType}`;
        return {
          id: `${tmpl.id}-${batchTimestamp}-${idx}`,
          templateId: tmpl.id,
          templateName: tmpl.name,
          fileType: tmpl.fileType,
          outputFileName: expectedName,
          generationStatus: 'generating',
        };
      }
    );

    soundManager.play('click');
    setGenerating(true);
    setBatchSummary(null);
    setPreviewItems(initialItems);
    setPreviewActiveIndex(0);
    setPreviewFatalError(null);
    setPreviewStage('preparing');
    setPreviewStageDetail('Preparing your document...');
    setPreviewModalOpen(true);
    recordRecentTemplates(selectedTemplates.map((t) => t.id));

    try {
      // Allow the popup & dancing mascot to paint before running synchronous document assembly
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => resolve())
      );

      setPreviewStage('filling');
      setPreviewStageDetail(
        selectedTemplates.length > 1
          ? `Filling your ${selectedTemplates.length} templates...`
          : 'Filling your template...'
      );

      const summary = await executeBatchDocumentGeneration(
        selectedTemplates,
        values,
        conflictOverrides,
        (completed, total, currentName) => {
          setBatchProgress({ completed, total, currentName });
          setPreviewStageDetail(
            total > 1
              ? currentName
                ? `Filling ${currentName} (${Math.min(completed + 1, total)} of ${total})...`
                : 'Packaging generated documents...'
              : 'Filling your template...'
          );
        }
      );

      const batchTemplateNames = selectedTemplates.map((t) => t.name);
      const templateLookup = new Map(
        selectedTemplates.map((tmpl) => [tmpl.id, tmpl])
      );
      const snapshotValues = { ...values };

      for (const res of summary.results) {
        if (res.status === 'success' && res.fileBase64) {
          await onDocumentGenerated({
            organizationId: currentUser.organizationId,
            templateId: res.templateId,
            templateName: res.templateName,
            templateVersion: res.templateVersion,
            outputFormat: res.fileType,
            outputFileName: res.outputFileName,
            fileBase64: res.fileBase64,
            valuesSummary: res.valuesSummary,
            fieldValues: snapshotValues,
            generatedByUid: currentUser.uid,
            generatedByName: currentUser.displayName,
            generatedByEmail: currentUser.email,
            batchId: summary.batchId,
            batchSize: summary.totalRequested,
            batchTemplateNames,
            status: 'success',
          });
        }
      }

      setBatchSummary(summary);

      // Generate each file Blob ONCE and reuse it for both direct preview and unmodified download
      const builtItems: PreviewDocumentItem[] = summary.results.map(
        (res, idx) => {
          const sourceTemplate = templateLookup.get(res.templateId);
          const fileBlob =
            res.status === 'success' && res.fileBase64
              ? base64ToOfficeBlob(res.fileBase64, res.fileType)
              : undefined;

          return {
            id: `${res.templateId}-${summary.batchId}-${idx}`,
            templateId: res.templateId,
            templateName: res.templateName,
            fileType: res.fileType,
            outputFileName: res.outputFileName,
            generationStatus: res.status === 'success' ? 'success' : 'failed',
            generationError: res.errorMessage,
            fileBase64: res.fileBase64,
            fileBlob,
            sourceTemplateBase64: sourceTemplate?.fileBase64,
            effectiveFields: sourceTemplate?.fields,
            formValues: snapshotValues,
          };
        }
      );

      const firstSuccessIdx = builtItems.findIndex(
        (it) => it.generationStatus === 'success'
      );
      const activeIdx = firstSuccessIdx >= 0 ? firstSuccessIdx : 0;
      const activeBuiltItem = builtItems[activeIdx];

      setPreviewItems(builtItems);
      setPreviewActiveIndex(activeIdx);

      if (summary.successCount === 0) {
        setPreviewStage('error');
        soundManager.play('error');
        return;
      }

      if (activeBuiltItem?.fileType === 'docx') {
        setPreviewStage('rendering_preview');
        setPreviewStageDetail('Getting your preview ready...');
      } else {
        setPreviewStage('ready');
        setPreviewStageDetail('Excel workbook ready');
        soundManager.play('generationSuccess');
      }

      if (
        summary.failedCount === 0 &&
        summary.successCount === summary.totalRequested &&
        summary.totalRequested > 0 &&
        !reducedMotion
      ) {
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 2600);
      }
    } catch (err) {
      soundManager.play('error');
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Unable to complete document generation. Please check your templates and entered values.';
      setGenerationError(errMsg);
      setPreviewFatalError(errMsg);
      setPreviewStage('error');
    } finally {
      setGenerating(false);
      setBatchProgress(null);
    }
  };

  const handleGenerateDocuments = async (e: React.FormEvent) => {
    e.preventDefault();
    await runDocumentGeneration();
  };

  const handleOpenPreviewPopupAt = (idx: number) => {
    soundManager.play('click');
    setPreviewActiveIndex(idx);
    setPreviewModalOpen(true);
  };

  const handleDownloadSingleResult = (res: {
    fileBase64?: string;
    outputFileName: string;
    fileType: 'docx' | 'xlsx';
  }) => {
    if (!res.fileBase64) return;
    soundManager.play('download');
    triggerBase64Download(res.fileBase64, res.outputFileName, res.fileType);
  };

  const handleDownloadAllAsZip = () => {
    if (!batchSummary?.zipBase64 || !batchSummary.zipFileName) return;
    soundManager.play('download');
    triggerBase64Download(
      batchSummary.zipBase64,
      batchSummary.zipFileName,
      'zip'
    );
  };

  const renderFormControl = (combinedItem: CombinedTemplateField) => {
    const field = combinedItem.mergedField;
    const val = values[field.key] ?? '';
    const hasErr = Boolean(errors[field.key]);
    const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#1D1645] bg-white transition-all focus:outline-none focus:ring-2 ${
      hasErr
        ? 'border-rose-500 bg-rose-50/40 focus:border-rose-600 focus:ring-rose-500/20'
        : 'border-[#1D1645]/15 focus:border-[#7048F8] focus:ring-[#7048F8]/20'
    }`;

    const effectiveType: FieldDataType =
      field.type === 'year' ||
      (field.type === 'short_text' && isYearField(field))
        ? 'year'
        : field.type === 'date' ||
            (field.type === 'short_text' && isDateField(field))
          ? 'date'
          : field.type;

    switch (effectiveType) {
      case 'currency': {
        const symbolMap: Record<CurrencyCode, string> = {
          INR: '₹',
          USD: '$',
          EUR: '€',
          GBP: '£',
        };
        const symbol = symbolMap[field.currencyCode || 'INR'] || '₹';
        const formattedLive = val
          ? formatCurrencyValue(
              val,
              field.currencyCode || 'INR',
              field.precision ?? 2,
              field.allowNegative ?? false
            )
          : '';

        return (
          <div className="space-y-2">
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-sm font-bold text-[#7048F8] select-none pointer-events-none">
                {symbol}
              </span>
              <input
                id={`field-${field.key}`}
                type="number"
                step={field.precision === 0 ? '1' : '0.01'}
                value={val}
                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                placeholder={`0.${'0'.repeat(field.precision ?? 2)}`}
                className={`${inputClass} pl-8 tabular-nums font-mono font-medium`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#74718B]">
              {formattedLive ? (
                <span>
                  Formatted output:{' '}
                  <strong className="font-mono text-[#7048F8]">
                    {formattedLive}
                  </strong>
                </span>
              ) : (
                <span>
                  Currency: {field.currencyCode || 'INR'} ({symbol}) ·{' '}
                  {field.precision ?? 2} decimals
                </span>
              )}
              {field.allowNegative && <span>Negative values allowed</span>}
            </div>
          </div>
        );
      }
      case 'image_upload':
        return (
          <ImageUploadFieldControl
            field={field}
            value={val}
            onChange={(nextVal) => handleFieldChange(field.key, nextVal)}
            hasErr={hasErr}
            fieldError={errors[field.key]}
            reducedMotion={reducedMotion}
          />
        );
      case 'long_text':
        return (
          <textarea
            id={`field-${field.key}`}
            rows={3}
            value={val}
            onChange={(e) => handleFieldChange(field.key, e.target.value)}
            placeholder={`Enter ${field.label}...`}
            className={inputClass}
          />
        );
      case 'number':
        return (
          <input
            id={`field-${field.key}`}
            type="number"
            step={field.precision === 0 ? '1' : '0.01'}
            value={val}
            onChange={(e) => handleFieldChange(field.key, e.target.value)}
            placeholder={`0.${'0'.repeat(field.precision ?? 2)}`}
            className={`${inputClass} tabular-nums font-mono`}
          />
        );
      case 'date': {
        const displayVal = /^\d{4}-\d{2}-\d{2}$/.test(val.trim())
          ? normalizeDateToDdMmYyyy(val)
          : val;
        return (
          <DatePickerInput
            value={displayVal}
            onChange={(nextVal) => handleFieldChange(field.key, nextVal)}
            placeholder="DD/MM/YYYY"
            hasError={hasErr}
            ariaLabel={field.label}
            inputClassName={`${inputClass} pr-10 tabular-nums font-mono`}
          />
        );
      }
      case 'year': {
        return (
          <div className="relative flex items-center">
            <input
              id={`field-${field.key}`}
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={val}
              onChange={(e) => handleFieldChange(field.key, e.target.value)}
              placeholder="YYYY"
              data-field-type="year"
              className={`${inputClass} pr-16 tabular-nums font-mono`}
            />
            <span className="absolute right-3.5 text-xs font-mono font-semibold text-[#74718B] pointer-events-none select-none">
              YYYY
            </span>
          </div>
        );
      }
      case 'dropdown': {
        const effectiveOptions = (field.options || [])
          .map((o) => o.trim())
          .filter(Boolean);
        const isAutoFilled = Boolean(autoFilledNotice?.keys.includes(field.key));
        const linkedTargetLabels = (field.dropdownLinks || [])
          .map(
            (l) =>
              combinedFields.find((cf) => cf.key === l.targetFieldKey)
                ?.mergedField.label
          )
          .filter(Boolean) as string[];
        return (
          <div className="space-y-1.5">
            <select
              id={`field-${field.key}`}
              value={val}
              onChange={(e) => {
                soundManager.play('select');
                handleFieldChange(field.key, e.target.value);
              }}
              className={`${inputClass} ${
                isAutoFilled ? 'border-emerald-500 bg-emerald-50/40' : ''
              }`}
            >
              <option value="">Choose {field.label}...</option>
              {effectiveOptions.map((opt, idx) => (
                <option key={`${opt}-${idx}`} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {isAutoFilled ? (
              <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5 px-0.5">
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Auto-selected from {autoFilledNotice?.sourceLabel} (editable)
                </span>
              </p>
            ) : linkedTargetLabels.length > 0 ? (
              <p className="text-xs font-medium text-[#7048F8] flex items-center gap-1.5 px-0.5">
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Selecting auto-fills: {linkedTargetLabels.join(', ')}
                </span>
              </p>
            ) : null}
          </div>
        );
      }
      case 'yes_no_na':
        return (
          <div
            className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 w-full sm:w-auto"
            role="group"
            aria-label={field.label}
          >
            {(['Yes', 'No', 'NA'] as const).map((choice) => {
              const selected = val === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    soundManager.play('toggle');
                    handleFieldChange(field.key, choice);
                  }}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    selected
                      ? choice === 'Yes'
                        ? 'bg-[#28CFA1] text-[#0D3B2E]'
                        : choice === 'No'
                          ? 'bg-[#FF648A] text-white'
                          : 'bg-[#FFCA55] text-[#1D1645]'
                      : 'text-[#74718B] hover:text-[#1D1645] hover:bg-white'
                  }`}
                >
                  {choice}
                </button>
              );
            })}
          </div>
        );
      case 'short_text':
      default:
        return (
          <input
            id={`field-${field.key}`}
            type="text"
            value={val}
            onChange={(e) => handleFieldChange(field.key, e.target.value)}
            placeholder={`Your answer for ${field.label}...`}
            className={inputClass}
          />
        );
    }
  };

  // Renders a single vertical Google-Form style field block
  const renderVerticalFieldCard = (
    combinedItem: CombinedTemplateField,
    indexNumber: number
  ) => {
    const field = combinedItem.mergedField;
    const fieldError = errors[field.key];
    const usageCount = combinedItem.usedInTemplates.length;
    const isUsageExpanded = expandedFieldKey === field.key;

    return (
      <div
        key={field.key}
        data-testid={`vertical-form-field-${field.key}`}
        className={`rounded-2xl bg-white border p-5 sm:p-6 transition-all space-y-3 ${
          fieldError
            ? 'border-rose-400 bg-rose-50/20'
            : 'border-[#1D1645]/10 hover:border-[#7048F8]/35'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <label
            htmlFor={`field-${field.key}`}
            className="block font-extrabold text-sm sm:text-base text-[#1D1645]"
          >
            <span className="text-xs font-mono text-[#74718B] mr-2 tabular-nums">
              {String(indexNumber).padStart(2, '0')}.
            </span>
            {field.label}
            {field.required && (
              <span className="text-[#FF648A] ml-1" title="Required field">
                *
              </span>
            )}
          </label>

          {/* Clean unboxed/interactive template usage toggle */}
          <button
            type="button"
            onClick={() =>
              setExpandedFieldKey(isUsageExpanded ? null : field.key)
            }
            title={`Used in: ${combinedItem.usedInTemplates
              .map((u) => u.templateName)
              .join(', ')}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#74718B] hover:text-[#7048F8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Info className="w-3.5 h-3.5 shrink-0 text-[#7048F8]" />
            <span>
              {usageCount > 1
                ? `Common field · ${usageCount} forms`
                : combinedItem.usedInTemplates[0]?.templateName || '1 form'}
            </span>
          </button>
        </div>

        {/* Expandable placeholder & template usage details */}
        {isUsageExpanded && (
          <div className="rounded-xl bg-[#F7F6FF] border border-[#7048F8]/15 p-3 text-xs text-[#1D1645] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#74718B]">
                Placeholder key:{' '}
                <code className="font-mono font-bold text-[#7048F8]">
                  {`{{${field.key}}}`}
                </code>
              </span>
              <span className="text-[#74718B] tabular-nums">
                Used in {usageCount} {usageCount === 1 ? 'form' : 'forms'}
              </span>
            </div>
            <div className="text-[#1D1645] font-medium">
              Forms:{' '}
              {combinedItem.usedInTemplates
                .map((u) => `${u.templateName} (${u.fileName})`)
                .join(' · ')}
            </div>
          </div>
        )}

        {/* Input Control */}
        <div className="pt-0.5">{renderFormControl(combinedItem)}</div>

        {/* Validation Error */}
        {fieldError && (
          <p
            role="alert"
            className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 pt-0.5"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{fieldError}</span>
          </p>
        )}
      </div>
    );
  };

  if (publishedTemplates.length === 0) {
    return (
      <div className="rounded-3xl bg-white border border-[#1D1645]/8 p-12 text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center mx-auto">
          <FileText className="w-7 h-7" />
        </div>
        <h2 className="font-extrabold text-xl text-[#1D1645]">
          No Published Forms Available Yet
        </h2>
        <p className="text-sm text-[#74718B] max-w-md mx-auto">
          Once an organization administrator uploads and publishes a Word or
          Excel template, it will appear in the vertical forms list ready to
          fill.
        </p>
      </div>
    );
  }

  let runningFieldNumber = 0;

  return (
    <div
      data-testid="doczi-redesigned-generator-layout"
      className="space-y-4"
    >
      {/* ====================================================================
       * TOP AREA: CREATE DOCUMENT TITLE + COLLAPSIBLE TEMPLATE SELECTION BAR
       * (Part 3 & Part 6)
       * ==================================================================== */}
      <div className="rounded-2xl bg-white border border-[#1D1645]/10 px-4 py-3.5 sm:px-6 sm:py-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Mobile or Collapsed Sidebar Toggle */}
            <button
              type="button"
              data-testid={
                isFormsDrawerOpen
                  ? 'toggle-sidebar-btn'
                  : 'reopen-forms-drawer-btn'
              }
              onClick={() => {
                soundManager.play('toggle');
                setIsFormsDrawerOpen((prev) => !prev);
              }}
              title={
                isFormsDrawerOpen
                  ? 'Hide template folders sidebar'
                  : 'Show template folders sidebar'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#1D1645]/12 bg-[#F7F6FF] hover:bg-[#EDE9FE] text-[#1D1645] text-xs font-bold transition-colors cursor-pointer"
            >
              {isFormsDrawerOpen ? (
                <PanelLeftClose className="w-4 h-4 text-[#7048F8]" />
              ) : (
                <PanelLeftOpen className="w-4 h-4 text-[#7048F8]" />
              )}
              <span className="hidden sm:inline">
                {isFormsDrawerOpen ? 'Hide Sidebar' : 'Folders'}
              </span>
            </button>

            <div>
              <h2 className="font-extrabold text-xl sm:text-2xl tracking-tight text-[#1D1645]">
                Create Document
              </h2>
            </div>
          </div>
        </div>

        {/* Collapsible Template Selection Bar (Part 3: Closed by default) */}
        <div
          ref={topSelectorRef}
          data-testid="top-template-selector-bar"
          className="relative"
        >
          <button
            type="button"
            data-testid="top-template-selector-toggle"
            aria-expanded={isTopSelectorOpen}
            aria-haspopup="listbox"
            onClick={() => {
              soundManager.play('click');
              setIsTopSelectorOpen((prev) => !prev);
            }}
            className={`w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-3 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              isTopSelectorOpen
                ? 'bg-[#F7F6FF] border-[#7048F8] text-[#1D1645] ring-2 ring-[#7048F8]/20'
                : 'bg-white hover:bg-[#F7F6FF] border-[#1D1645]/15 text-[#1D1645]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#7048F8]" />
              <span>Select Templates</span>
            </span>

            <span className="text-[#1D1645]/25" aria-hidden="true">
              |
            </span>

            <span
              data-testid="top-template-selected-count"
              className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#7048F8]/12 text-[#7048F8] text-xs font-extrabold tabular-nums"
            >
              {selectedTemplates.length} selected
            </span>

            <ChevronDown
              className={`w-4 h-4 text-[#74718B] transition-transform duration-150 ${
                isTopSelectorOpen ? 'rotate-180 text-[#7048F8]' : ''
              }`}
            />
          </button>

          {/* Dropdown Panel (Stays open when toggling checkboxes; closes on arrow click, Escape, or outside click) */}
          {isTopSelectorOpen && (
            <div
              data-testid="top-template-selector-dropdown"
              role="dialog"
              aria-label="Select templates"
              className="absolute right-0 mt-2 w-full sm:w-[380px] max-h-[420px] rounded-2xl bg-white border border-[#1D1645]/15 shadow-[0_20px_50px_-12px_rgba(29,22,69,0.28)] z-50 flex flex-col overflow-hidden"
            >
              <div className="p-3 border-b border-[#1D1645]/8 bg-[#F7F6FF]/60 space-y-2.5">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-[#74718B] absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    data-testid="top-selector-search-input"
                    value={topSelectorSearch}
                    onChange={(e) => setTopSelectorSearch(e.target.value)}
                    placeholder="Filter templates..."
                    aria-label="Filter templates in dropdown"
                    className="w-full rounded-xl bg-white border border-[#1D1645]/12 pl-8 pr-7 py-1.5 text-xs text-[#1D1645] placeholder:text-[#74718B] focus:outline-none focus:border-[#7048F8]"
                  />
                  {topSelectorSearch && (
                    <button
                      type="button"
                      onClick={() => setTopSelectorSearch('')}
                      className="absolute right-2.5 text-[#74718B] hover:text-[#1D1645] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#74718B] font-medium tabular-nums">
                    {selectedTemplates.length} of {publishedTemplates.length}{' '}
                    selected
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="top-selector-select-all-btn"
                      onClick={handleSelectAllTemplates}
                      disabled={
                        publishedTemplates.length === 0 ||
                        publishedTemplates.every((t) =>
                          selectedTemplateIds.includes(t.id)
                        )
                      }
                      className="text-[#7048F8] hover:underline font-bold disabled:opacity-40 cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-[#1D1645]/20">·</span>
                    <button
                      type="button"
                      data-testid="top-selector-clear-btn"
                      onClick={handleClearSelection}
                      disabled={selectedTemplateIds.length === 0}
                      className="text-[#74718B] hover:text-[#1D1645] hover:underline font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
                {topSelectorFolderData.folders.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#74718B]">
                    No matching templates found.
                  </div>
                ) : (
                  topSelectorFolderData.folders.map((folder) => (
                    <div key={folder.folderName} className="space-y-1">
                      <div className="flex items-center justify-between px-2 py-1 text-[11px] font-bold text-[#74718B] uppercase tracking-wider">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Folder className="w-3.5 h-3.5 text-[#7048F8] shrink-0" />
                          <span className="truncate">{folder.folderName}</span>
                        </span>
                        <span className="font-mono tabular-nums">
                          ({folder.templates.length})
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        {folder.templates.map((tmpl) => {
                          const isChecked = selectedTemplateIds.includes(
                            tmpl.id
                          );
                          return (
                            <label
                              key={tmpl.id}
                              data-testid={`top-dropdown-item-${tmpl.id}`}
                              className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer select-none ${
                                isChecked
                                  ? 'bg-[#7048F8]/10 text-[#1D1645] font-bold'
                                  : 'hover:bg-[#F7F6FF] text-[#1D1645] font-medium'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  data-testid={`top-dropdown-template-checkbox-${tmpl.id}`}
                                  checked={isChecked}
                                  onChange={() => handleToggleTemplate(tmpl.id)}
                                  className="rounded border-[#1D1645]/30 text-[#7048F8] focus:ring-[#7048F8] w-4 h-4 shrink-0 cursor-pointer"
                                />
                                <span className="truncate">{tmpl.name}</span>
                              </div>
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1D1645]/6 text-[#74718B] shrink-0">
                                {tmpl.fileType}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ====================================================================
       * MAIN WORKSPACE SPLIT: LEFT FOLDER SIDEBAR + RIGHT DOCUMENT FORM
       * ==================================================================== */}
      <div className="relative flex flex-col lg:flex-row items-start gap-5 min-h-[640px]">
        {/* Mobile Slide-Over Backdrop when Drawer is Open on Small Screens */}
        {isFormsDrawerOpen && (
          <div
            onClick={() => setIsFormsDrawerOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-30 bg-[#1D1645]/40 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* ====================================================================
         * LEFT SIDEBAR: ORGANIZED TEMPLATE SIDEBAR WITH FOLDERS (Part 4 & Part 5)
         * ==================================================================== */}
        <aside
          data-testid="left-vertical-forms-panel"
          aria-label="Template Folders Sidebar"
          aria-hidden={!isFormsDrawerOpen}
          className={`${
            isFormsDrawerOpen
              ? 'fixed inset-y-0 left-0 z-40 w-[290px] sm:w-[310px] lg:static lg:z-auto lg:w-[280px] xl:w-[300px] translate-x-0 opacity-100'
              : 'fixed -translate-x-full opacity-0 pointer-events-none w-0 lg:hidden'
          } shrink-0 transition-all duration-200 ease-out`}
        >
          <div className="h-full lg:h-auto lg:max-h-[calc(100vh-150px)] lg:sticky lg:top-24 rounded-none lg:rounded-2xl bg-white border-r lg:border border-[#1D1645]/10 shadow-xs flex flex-col overflow-hidden">
            {/* Compact Sidebar Header */}
            <div className="p-3.5 border-b border-[#1D1645]/8 space-y-2.5 bg-[#F7F6FF]/50">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="w-4 h-4 text-[#7048F8] shrink-0" />
                  <h3 className="font-extrabold text-xs sm:text-sm text-[#1D1645] truncate">
                    Templates
                  </h3>
                  <span className="text-[11px] font-semibold text-[#74718B] tabular-nums">
                    ({selectedTemplates.length}/{publishedTemplates.length})
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="collapse-forms-drawer-btn"
                  onClick={() => {
                    soundManager.play('toggle');
                    setIsFormsDrawerOpen(false);
                  }}
                  title="Collapse sidebar"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-[#1D1645]/6 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                  <span className="lg:sr-only">Close</span>
                </button>
              </div>

              {/* Compact Search Input */}
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-[#74718B] absolute left-2.5 pointer-events-none" />
                <input
                  type="text"
                  data-testid="forms-drawer-search-input"
                  value={drawerSearchQuery}
                  onChange={(e) => setDrawerSearchQuery(e.target.value)}
                  placeholder="Search folders or templates..."
                  aria-label="Search templates in sidebar"
                  className="w-full rounded-xl bg-white border border-[#1D1645]/12 pl-8 pr-7 py-1.5 text-xs text-[#1D1645] placeholder:text-[#74718B] focus:outline-none focus:border-[#7048F8] transition-colors"
                />
                {drawerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setDrawerSearchQuery('')}
                    aria-label="Clear sidebar search"
                    className="absolute right-2 text-[#74718B] hover:text-[#1D1645] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Folder-First Expandable Template List (Collapsed by default when screen opens) */}
            <div
              data-testid="vertical-forms-checkbox-list"
              className="flex-1 overflow-y-auto p-2.5 space-y-1.5"
            >
              {sidebarFolderData.folders.length === 0 ? (
                <div className="py-8 text-center space-y-1 text-[#74718B] text-xs">
                  <p className="font-bold text-[#1D1645]">No templates found</p>
                  <p>Try clearing your search query.</p>
                </div>
              ) : (
                sidebarFolderData.folders.map((folder) => {
                  const isSearching = Boolean(drawerSearchQuery.trim());
                  const isExpanded =
                    isSearching || Boolean(expandedFolders[folder.folderName]);
                  const selectedInFolderCount = folder.templates.filter((t) =>
                    selectedTemplateIds.includes(t.id)
                  ).length;

                  return (
                    <div
                      key={folder.folderName}
                      data-testid={`sidebar-folder-group-${folder.folderName}`}
                      className="rounded-xl border border-[#1D1645]/8 bg-white overflow-hidden"
                    >
                      {/* Folder Header Button (Part 4.2: Arrow | Folder Icon | Folder Name | Template Count) */}
                      <button
                        type="button"
                        data-testid={`sidebar-folder-toggle-${folder.folderName}`}
                        aria-expanded={isExpanded}
                        onClick={() =>
                          handleToggleFolderExpand(folder.folderName)
                        }
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-bold transition-colors cursor-pointer ${
                          isExpanded
                            ? 'bg-[#F7F6FF] text-[#1D1645]'
                            : 'bg-white hover:bg-[#F7F6FF]/60 text-[#1D1645]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[#7048F8] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[#74718B] shrink-0" />
                          )}
                          {isExpanded ? (
                            <FolderOpen className="w-4 h-4 text-[#7048F8] shrink-0" />
                          ) : (
                            <Folder className="w-4 h-4 text-[#7048F8]/80 shrink-0" />
                          )}
                          <span className="truncate">{folder.folderName}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {selectedInFolderCount > 0 && (
                            <span
                              data-testid={`sidebar-folder-selected-badge-${folder.folderName}`}
                              className="px-1.5 py-0.5 rounded-md bg-[#7048F8] text-white text-[10px] font-extrabold tabular-nums"
                              title={`${selectedInFolderCount} selected in ${folder.folderName}`}
                            >
                              {selectedInFolderCount}
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-[#74718B] tabular-nums">
                            ({folder.templates.length})
                          </span>
                        </div>
                      </button>

                      {/* Expanded Folder Templates List */}
                      {isExpanded && (
                        <div
                          data-testid={`sidebar-folder-items-${folder.folderName}`}
                          className="border-t border-[#1D1645]/6 px-2 py-1.5 space-y-1 bg-white"
                        >
                          {folder.templates.map((tmpl) => {
                            const isChecked = selectedTemplateIds.includes(
                              tmpl.id
                            );
                            return (
                              <label
                                key={tmpl.id}
                                data-testid={`form-list-item-${tmpl.id}`}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer select-none ${
                                  isChecked
                                    ? 'bg-[#7048F8]/10 text-[#1D1645] font-bold'
                                    : 'hover:bg-[#F7F6FF] text-[#1D1645] font-medium'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    data-testid={`form-list-checkbox-${tmpl.id}`}
                                    checked={isChecked}
                                    onChange={() =>
                                      handleToggleTemplate(tmpl.id)
                                    }
                                    className="rounded border-[#1D1645]/30 text-[#7048F8] focus:ring-[#7048F8] w-4 h-4 shrink-0 cursor-pointer"
                                  />
                                  <span className="truncate">{tmpl.name}</span>
                                </div>

                                {tmpl.fileType === 'docx' ? (
                                  <FileText className="w-3.5 h-3.5 text-[#397BFF] shrink-0" />
                                ) : (
                                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#148F6C] shrink-0" />
                                )}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Clean Sidebar Footer */}
            <div className="px-3.5 py-2.5 border-t border-[#1D1645]/8 bg-[#F7F6FF]/40 flex items-center justify-between gap-2 text-xs text-[#74718B]">
              <span className="tabular-nums">
                <strong className="text-[#1D1645]">
                  {selectedTemplates.length}
                </strong>{' '}
                selected ·{' '}
                <strong className="text-[#7048F8]">
                  {combinedFields.length}
                </strong>{' '}
                fields
              </span>
              {selectedTemplateIds.length > 0 && (
                <button
                  type="button"
                  data-testid="drawer-clear-forms-btn"
                  onClick={handleClearSelection}
                  className="text-xs font-semibold text-[#74718B] hover:text-[#1D1645] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* ====================================================================
         * RIGHT / MAIN AREA: CLEAN DOCUMENT FORM PANEL (Part 6 & Part 7)
         * ==================================================================== */}
        <div className="flex-1 min-w-0 w-full">
          {/* Empty State when No Template is Checked */}
          {selectedTemplates.length === 0 ? (
            <div
              data-testid="empty-form-selection-panel"
              className="rounded-2xl bg-white border border-[#1D1645]/10 shadow-xs p-10 sm:p-14 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center mx-auto">
                <CheckSquare className="w-6 h-6" />
              </div>
              <h3
                data-testid="empty-form-selection-message"
                className="font-extrabold text-lg sm:text-xl text-[#1D1645]"
              >
                Select a template to begin filling the form
              </h3>
              <p className="text-xs sm:text-sm text-[#74718B] max-w-md mx-auto leading-relaxed">
                Use the <strong>Select Templates</strong> bar at the top or expand a folder in the left sidebar to choose one or more templates.
              </p>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                {publishedTemplates[0] && (
                  <button
                    type="button"
                    data-testid="empty-state-select-first-form-btn"
                    onClick={() =>
                      handleToggleTemplate(publishedTemplates[0].id)
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-bold cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Select &ldquo;{publishedTemplates[0].name}&rdquo;</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Simplified Main Document Form Card */
            <div
              data-testid="main-popup-form-panel"
              className="relative rounded-2xl bg-white border border-[#1D1645]/10 shadow-xs overflow-hidden"
            >
              <ConfettiBurst
                active={showConfetti}
                reducedMotion={reducedMotion}
              />

              <div className="p-5 sm:p-7 lg:p-8 max-w-3xl mx-auto space-y-6">
                {/* Clean Form Header */}
                <div className="pb-5 border-b border-[#1D1645]/10 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h3
                        data-testid="active-popup-form-title"
                        className="font-extrabold text-xl sm:text-2xl tracking-tight text-[#1D1645]"
                      >
                        {selectedTemplates.length === 1
                          ? selectedTemplates[0].name
                          : `Combined Form (${selectedTemplates.length} Templates)`}
                      </h3>
                      <p className="text-xs text-[#74718B]">
                        {selectedTemplates.length === 1
                          ? selectedTemplates[0].description ||
                            `${combinedFields.length} fields in configured order`
                          : `Generating ${selectedTemplates.length} documents (${selectedTemplates
                              .map((t) => t.name)
                              .join(', ')}) · ${combinedFields.length} combined fields`}
                      </p>
                    </div>

                    {/* Compact Secondary Utilities */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="map-data-from-file-btn"
                        onClick={handleOpenMapFromFileModal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7048F8]/10 hover:bg-[#7048F8]/18 text-[#7048F8] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Map Data from File</span>
                      </button>

                      <button
                        type="button"
                        data-testid="fill-sample-values-btn"
                        onClick={handleFillSampleValues}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#1D1645]/12 bg-white hover:bg-[#F7F6FF] text-[#1D1645] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-[#7048F8]" />
                        <span>Sample Values</span>
                      </button>

                      <button
                        type="button"
                        data-testid="save-form-draft-btn"
                        onClick={handleSaveFormDraft}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#1D1645]/12 bg-white hover:bg-[#F7F6FF] text-[#1D1645] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <BookmarkCheck className="w-3.5 h-3.5 text-[#148F6C]" />
                        <span>Save Draft</span>
                      </button>
                    </div>
                  </div>

                  {draftSavedBanner && (
                    <div className="rounded-xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 px-3.5 py-2 text-xs font-bold text-[#0D3B2E] flex items-center justify-between">
                      <span>{draftSavedBanner}</span>
                      <button
                        type="button"
                        onClick={() => setDraftSavedBanner(null)}
                        className="text-[#0D3B2E]/70 hover:text-[#0D3B2E] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Shared Field Configuration Conflicts Banner */}
                {allConflicts.length > 0 && (
                  <div
                    role="region"
                    aria-label="Shared Field Configuration Conflicts"
                    className={`rounded-2xl border p-4 space-y-3 ${
                      hasBlockingConflicts
                        ? 'bg-rose-50/90 border-rose-300 text-rose-900'
                        : 'bg-amber-50/90 border-amber-300 text-amber-900'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          hasBlockingConflicts
                            ? 'text-rose-600'
                            : 'text-amber-600'
                        }`}
                      />
                      <div className="space-y-1 flex-1">
                        <h4 className="font-extrabold text-sm">
                          {hasBlockingConflicts
                            ? 'Incompatible Shared Field Configuration Detected'
                            : 'Shared Field Formatting Differences Detected'}
                        </h4>
                        <p className="text-xs opacity-90">
                          {hasBlockingConflicts
                            ? 'One or more shared placeholders have incompatible data types across selected templates.'
                            : 'The placeholders below share the same key across templates with different formatting rules.'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {allConflicts.map(
                        (conflict: FieldConflictInfo, idx: number) => {
                          const currentOverride =
                            conflictOverrides[conflict.key];
                          return (
                            <div
                              key={`${conflict.key}-${conflict.conflictKind}-${idx}`}
                              className="rounded-xl bg-white/95 border border-[#1D1645]/10 p-3 space-y-2 text-xs text-[#1D1645]"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-[#1D1645]">
                                    {conflict.label}
                                  </span>
                                  <code className="text-[#7048F8] font-mono text-[11px]">
                                    {`{{${conflict.key}}}`}
                                  </code>
                                </div>
                              </div>
                              <p className="text-xs text-[#74718B]">
                                {conflict.reason}
                              </p>

                              {conflict.conflictKind === 'currency_mismatch' &&
                                conflict.availableCurrencyChoices && (
                                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1D1645]/8">
                                    <span className="text-[11px] font-bold text-[#1D1645]">
                                      Batch Currency Format:
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetConflictOverride(
                                          conflict.key,
                                          null
                                        )
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                        !currentOverride?.currencyCode
                                          ? 'bg-[#7048F8] text-white'
                                          : 'bg-[#F7F6FF] text-[#74718B] hover:text-[#1D1645]'
                                      }`}
                                    >
                                      Keep Saved Currency
                                    </button>
                                    {conflict.availableCurrencyChoices.map(
                                      (code) => (
                                        <button
                                          key={code}
                                          type="button"
                                          onClick={() =>
                                            handleSetConflictOverride(
                                              conflict.key,
                                              {
                                                currencyCode: code,
                                              }
                                            )
                                          }
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                            currentOverride?.currencyCode ===
                                            code
                                              ? 'bg-[#7048F8] text-white'
                                              : 'bg-[#F7F6FF] text-[#74718B] hover:text-[#1D1645]'
                                          }`}
                                        >
                                          Use {code} for All
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}

                {/* Form Fields Rendered in Exact Administrator-Configured Order (Part 1.3 & Part 6) */}
                <form
                  onSubmit={handleGenerateDocuments}
                  className="space-y-6"
                  noValidate
                >
                  <div
                    data-testid="single-form-vertical-fields"
                    className={`space-y-4 ${
                      shakeFields && !reducedMotion ? 'animate-pulse' : ''
                    }`}
                  >
                    {combinedFields.map((item) => {
                      runningFieldNumber += 1;
                      return renderVerticalFieldCard(item, runningFieldNumber);
                    })}
                  </div>

                  {generationError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{generationError}</span>
                    </div>
                  )}

                  {/* Batch Processing Progress Indicator */}
                  {generating && batchProgress && (
                    <div className="rounded-2xl bg-[#F7F6FF] border border-[#7048F8]/25 p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-[#1D1645]">
                        <span>
                          Generating batch documents ({batchProgress.completed}{' '}
                          of {batchProgress.total})...
                        </span>
                        <span className="text-[#7048F8] font-mono">
                          {batchProgress.currentName}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#1D1645]/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#7048F8] to-[#28CFA1] transition-all duration-300"
                          style={{
                            width: `${Math.max(
                              10,
                              Math.round(
                                (batchProgress.completed /
                                  Math.max(1, batchProgress.total)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Bottom Action Area: Reset / Clear Form + Prominent Generate Document Button (Part 6 & Part 7) */}
                  <div className="pt-4 border-t border-[#1D1645]/10 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      data-testid="reset-clear-form-btn"
                      onClick={handleResetClearForm}
                      disabled={generating}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#1D1645]/15 bg-white hover:bg-[#F7F6FF] text-[#74718B] hover:text-[#1D1645] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reset / Clear Form</span>
                    </button>

                    <button
                      type="submit"
                      data-testid="generate-document-submit-btn"
                      disabled={hasBlockingConflicts || generating}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] disabled:opacity-45 text-white font-extrabold text-sm shadow-xs transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {generating
                          ? selectedTemplates.length > 1
                            ? `Generating ${selectedTemplates.length} Documents...`
                            : 'Generating Document...'
                          : selectedTemplates.length > 1
                            ? `Generate Document (${selectedTemplates.length})`
                            : 'Generate Document'}
                      </span>
                    </button>
                  </div>
                </form>

              {/* Multi-Document Batch Results & Download Options */}
              {batchSummary && (
                <div
                  data-testid="generated-documents-result-panel"
                  className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
                    batchSummary.failedCount === 0
                      ? 'bg-[#28CFA1]/12 border-[#28CFA1]/40'
                      : 'bg-amber-50/90 border-amber-300'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs shrink-0 ${
                          batchSummary.failedCount === 0
                            ? 'bg-[#28CFA1] text-[#0D3B2E]'
                            : 'bg-[#FFCA55] text-[#1D1645]'
                        }`}
                      >
                        {batchSummary.failedCount === 0 ? (
                          <Check className="w-6 h-6 stroke-[2.5]" />
                        ) : (
                          <AlertTriangle className="w-6 h-6" />
                        )}
                      </div>
                      <div>
                        <h4 className="font-extrabold text-lg text-[#1D1645]">
                          {batchSummary.failedCount === 0
                            ? batchSummary.totalRequested === 1
                              ? 'Your document is ready!'
                              : `All ${batchSummary.successCount} documents generated!`
                            : `Batch completed: ${batchSummary.successCount} succeeded, ${batchSummary.failedCount} failed`}
                        </h4>
                        <p className="text-xs text-[#74718B]">
                          Batch ID:{' '}
                          <code className="font-mono text-[#1D1645]">
                            {batchSummary.batchId}
                          </code>{' '}
                          · Saved to your Document History.
                        </p>
                      </div>
                    </div>

                    {batchSummary.zipBase64 && batchSummary.successCount > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {batchSummary.totalRequested === 1 &&
                          batchSummary.results[0]?.status === 'success' && (
                            <PlayfulButton
                              variant="mint"
                              size="lg"
                              celebratory
                              soundEvent={null}
                              onClick={() =>
                                handleDownloadSingleResult(
                                  batchSummary.results[0]
                                )
                              }
                              reducedMotion={reducedMotion}
                              icon={<Download className="w-4 h-4" />}
                            >
                              Download .
                              {batchSummary.results[0].fileType.toUpperCase()}
                            </PlayfulButton>
                          )}
                        <PlayfulButton
                          variant={
                            batchSummary.totalRequested > 1
                              ? 'mint'
                              : 'secondary'
                          }
                          size={batchSummary.totalRequested > 1 ? 'lg' : 'md'}
                          celebratory={batchSummary.totalRequested > 1}
                          soundEvent={null}
                          onClick={handleDownloadAllAsZip}
                          reducedMotion={reducedMotion}
                          icon={<Archive className="w-4 h-4" />}
                        >
                          Download All as ZIP ({batchSummary.successCount})
                        </PlayfulButton>
                      </div>
                    )}
                  </div>

                  {/* Per-Document Batch Result Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {batchSummary.results.map((res, rIdx) => {
                      const previewItem = previewItems[rIdx];
                      return (
                        <div
                          key={`${res.templateId}-${rIdx}`}
                          className={`rounded-2xl bg-white border p-4 flex flex-col justify-between gap-3 ${
                            res.status === 'failed'
                              ? 'border-rose-300 bg-rose-50/40'
                              : 'border-[#1D1645]/10'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              {res.fileType === 'docx' ? (
                                <FileText className="w-5 h-5 text-[#397BFF] shrink-0 mt-0.5" />
                              ) : (
                                <FileSpreadsheet className="w-5 h-5 text-[#148F6C] shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <div className="font-extrabold text-xs text-[#1D1645] truncate">
                                  {res.outputFileName}
                                </div>
                                <div className="text-[11px] text-[#74718B] truncate">
                                  Template: {res.templateName} (v
                                  {res.templateVersion})
                                </div>
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-extrabold shrink-0 ${
                                res.status === 'success'
                                  ? 'text-[#148F6C]'
                                  : 'text-rose-600'
                              }`}
                            >
                              {res.status === 'success' ? 'Ready' : 'Failed'}
                            </span>
                          </div>

                          {res.status === 'failed' && res.errorMessage && (
                            <div className="text-xs text-rose-700 bg-rose-50 rounded-xl p-2.5 border border-rose-200">
                              {res.errorMessage}
                            </div>
                          )}

                          {res.status === 'success' && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1D1645]/8">
                              <button
                                type="button"
                                data-testid={`reopen-preview-modal-btn-${rIdx}`}
                                onClick={() => handleOpenPreviewPopupAt(rIdx)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#7048F8]/10 hover:bg-[#7048F8]/18 text-[#7048F8] text-xs font-extrabold transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Open Preview</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (previewItem?.fileBlob) {
                                    soundManager.play('download');
                                    triggerBlobDownload(
                                      previewItem.fileBlob,
                                      previewItem.outputFileName
                                    );
                                  } else {
                                    handleDownloadSingleResult(res);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#28CFA1] text-[#0D3B2E] text-xs font-extrabold hover:bg-[#22b88e] transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>.{res.fileType.toUpperCase()}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      </div>

      {/* ====================================================================
       * MAP DATA FROM FILE MODAL (Deterministic Client-Side File Mapper)
       * ==================================================================== */}
      {showMapFromFileModal && (
        <div
          data-testid="map-data-from-file-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-data-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1D1645]/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-xl rounded-3xl bg-white border border-[#1D1645]/12 p-6 sm:p-7 shadow-[0_24px_64px_-16px_rgba(29,22,69,0.35)] space-y-5 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#1D1645]/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center shrink-0">
                  <FileUp className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="map-data-modal-title"
                    className="text-lg font-extrabold text-[#1D1645]"
                  >
                    Map Data from File
                  </h3>
                  <p className="text-xs text-[#74718B]">
                    Upload a Word (.docx), Excel (.xlsx), CSV, JSON, or Text
                    reference file to auto-fill matching fields.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMapFromFileModal(false)}
                aria-label="Close Map Data from File modal"
                className="p-1.5 rounded-xl text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={mapFileInputRef}
              type="file"
              accept=".docx,.xlsx,.csv,.json,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleProcessReferenceFileForMapping(f);
              }}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F7F6FF] border border-[#7048F8]/20 p-4">
              <div className="text-xs text-[#1D1645] space-y-0.5">
                <div className="font-extrabold">
                  {mapFileName
                    ? `Source File: ${mapFileName}`
                    : 'Choose a reference document'}
                </div>
                <div className="text-[#74718B]">
                  Supports key:value paragraphs, 2-column tables, spreadsheets,
                  and linked dropdown cascading.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="upload-reference-file-btn"
                  onClick={() => mapFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Browse File</span>
                </button>
                <button
                  type="button"
                  data-testid="load-sample-reference-data-btn"
                  onClick={handleLoadSampleReferenceForMapping}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#1D1645]/15 bg-white hover:bg-[#F7F6FF] text-[#1D1645] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#7048F8]" />
                  <span>Load Sample Reference Data</span>
                </button>
              </div>
            </div>

            {mapError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{mapError}</span>
              </div>
            )}

            {mappedCandidates.length > 0 && (
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                <div className="flex items-center justify-between text-xs font-bold text-[#1D1645]">
                  <span>
                    Review Extracted Field Values ({mappedCandidates.length})
                  </span>
                  <span className="text-[#74718B]">
                    Edit or uncheck any field before applying
                  </span>
                </div>

                {mappedCandidates.map((item, idx) => (
                  <div
                    key={item.fieldKey}
                    className="rounded-2xl border border-[#1D1645]/10 bg-white p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1D1645] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setMappedCandidates((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, selected: checked } : c
                              )
                            );
                          }}
                          className="rounded text-[#7048F8]"
                        />
                        <span>{item.fieldLabel}</span>
                      </label>
                      <span className="text-[11px] text-[#74718B]">
                        {item.sourceHint}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={item.suggestedValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMappedCandidates((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, suggestedValue: val } : c
                          )
                        );
                      }}
                      className="w-full rounded-xl border border-[#1D1645]/15 px-3 py-1.5 text-xs font-medium text-[#1D1645]"
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#1D1645]/10">
              <button
                type="button"
                onClick={() => setShowMapFromFileModal(false)}
                className="px-4 py-2 rounded-xl border border-[#1D1645]/15 text-xs font-bold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="apply-mapped-data-btn"
                disabled={
                  mappedCandidates.filter((c) => c.selected).length === 0
                }
                onClick={handleApplyMappedCandidates}
                className="px-4 py-2 rounded-xl bg-[#28CFA1] hover:bg-[#22b88e] disabled:opacity-45 text-[#0D3B2E] text-xs font-extrabold cursor-pointer"
              >
                Apply Selected Values to Form
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ====================================================================
       * DIRECT IN-BROWSER DOCUMENT PREVIEW MODAL (docx-preview + Dancing Doczi)
       * ==================================================================== */}
      <DocumentPreviewModal
        isOpen={previewModalOpen}
        items={previewItems}
        activeIndex={previewActiveIndex}
        onSelectIndex={setPreviewActiveIndex}
        processingStage={previewStage}
        processingDetail={previewStageDetail}
        fatalError={previewFatalError}
        zipBase64={batchSummary?.zipBase64}
        zipFileName={batchSummary?.zipFileName}
        onDownloadOriginal={(item) => {
          if (item.fileBlob) {
            triggerBlobDownload(item.fileBlob, item.outputFileName);
          } else if (item.fileBase64) {
            triggerBase64Download(
              item.fileBase64,
              item.outputFileName,
              item.fileType
            );
          }
        }}
        onDownloadAllZip={handleDownloadAllAsZip}
        onRetryGeneration={runDocumentGeneration}
        onClose={() => setPreviewModalOpen(false)}
        reducedMotion={reducedMotion}
      />
    </div>
  );
};
