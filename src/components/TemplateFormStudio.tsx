import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  FieldDataType,
  TemplateField,
} from '../types/doczi.ts';
import {
  applyAutomaticDateAndYearDefaults,
  formatCurrencyValue,
  getCurrentLocalDateDdMmYyyy,
  getCurrentLocalYearYyyy,
  isDateField,
  isYearField,
  moveTemplateFieldByOffset,
  normalizeDateToDdMmYyyy,
  reorderTemplateFields,
  resolveDropdownLinksAutoFill,
  syncDropdownLinksOnOptionDelete,
  syncDropdownLinksOnOptionRename,
  syncDropdownLinksOnTypeChange,
} from '../utils/documentEngine.ts';
import { PlayfulButton } from './PlayfulUI.tsx';
import { DatePickerInput } from './DatePickerInput.tsx';
import { soundManager } from '../utils/soundManager.ts';

interface TemplateFormStudioProps {
  templateName: string;
  onTemplateNameChange: (name: string) => void;
  templateDescription: string;
  onTemplateDescriptionChange: (desc: string) => void;
  fileName: string;
  fileSize: number;
  fileType: 'docx' | 'xlsx';
  fields: TemplateField[];
  onFieldsChange: (fields: TemplateField[]) => void;
  previewValues: Record<string, string>;
  onPreviewValuesChange: (values: Record<string, string>) => void;
  onSaveDraft: () => Promise<void>;
  onPublishTemplate: () => Promise<void>;
  onReplaceFile: () => void;
  saving: boolean;
  publishing: boolean;
  reducedMotion?: boolean;
  justExtractedBanner?: boolean;
}

const DATA_TYPE_LABELS: { value: FieldDataType; label: string }[] = [
  { value: 'short_text', label: 'Short Text' },
  { value: 'long_text', label: 'Long Text' },
  { value: 'number', label: 'Number' },
  { value: 'currency', label: 'Currency' },
  { value: 'date', label: 'Date' },
  { value: 'year', label: 'Year' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'yes_no_na', label: 'Yes / No / NA' },
  { value: 'image_upload', label: 'Image Upload' },
];

export const TemplateFormStudio: React.FC<TemplateFormStudioProps> = ({
  templateName,
  onTemplateNameChange,
  templateDescription,
  onTemplateDescriptionChange,
  fileName,
  fileSize,
  fileType,
  fields,
  onFieldsChange,
  previewValues,
  onPreviewValuesChange,
  onSaveDraft,
  onPublishTemplate,
  onReplaceFile,
  saving,
  publishing,
  reducedMotion = false,
  justExtractedBanner = false,
}) => {
  const [studioMode, setStudioMode] = useState<'edit' | 'preview'>('edit');
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState<string>('');
  const [savedLabelFlashKey, setSavedLabelFlashKey] = useState<string | null>(null);
  const [newOptionByKey, setNewOptionByKey] = useState<Record<string, string>>({});
  const [linkTargetSelectByKey, setLinkTargetSelectByKey] = useState<Record<string, string>>({});
  const [autoFilledPreviewInfo, setAutoFilledPreviewInfo] = useState<{
    keys: string[];
    sourceLabel: string;
  } | null>(null);
  const [draggedFieldIndex, setDraggedFieldIndex] = useState<number | null>(null);
  const [dragOverFieldIndex, setDragOverFieldIndex] = useState<number | null>(null);
  const [dropInsertionSide, setDropInsertionSide] = useState<'before' | 'after' | null>(null);

  const handleMoveField = (index: number, offset: -1 | 1) => {
    const targetIdx = index + offset;
    if (targetIdx < 0 || targetIdx >= fields.length) return;
    soundManager.play('click');
    onFieldsChange(moveTemplateFieldByOffset(fields, index, offset));
  };

  const handleFieldDragStart = (e: React.DragEvent<HTMLElement>, index: number) => {
    setDraggedFieldIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', String(index));
    } catch {
      // ignore dataTransfer restrictions in headless environments
    }
  };

  const handleFieldDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const side: 'before' | 'after' =
      e.clientY > rect.top + rect.height / 2 ? 'after' : 'before';
    if (dragOverFieldIndex !== index) {
      setDragOverFieldIndex(index);
    }
    if (dropInsertionSide !== side) {
      setDropInsertionSide(side);
    }
  };

  const handleFieldDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault();
    let fromIndex = draggedFieldIndex;
    if (fromIndex === null) {
      try {
        const raw = e.dataTransfer.getData('text/plain');
        const parsed = parseInt(raw, 10);
        if (!Number.isNaN(parsed)) {
          fromIndex = parsed;
        }
      } catch {
        // fallback
      }
    }

    setDraggedFieldIndex(null);
    setDragOverFieldIndex(null);
    setDropInsertionSide(null);

    if (fromIndex === null || fromIndex === targetIndex) return;
    soundManager.play('click');
    onFieldsChange(reorderTemplateFields(fields, fromIndex, targetIndex));
  };

  const handleFieldDragEnd = () => {
    setDraggedFieldIndex(null);
    setDragOverFieldIndex(null);
    setDropInsertionSide(null);
  };

  // Automatically prefill any uninitialized Date (DD/MM/YYYY) and Year (YYYY) fields
  // without overwriting administrator-configured defaults or manually edited values
  useEffect(() => {
    const withDefaults = applyAutomaticDateAndYearDefaults(fields, previewValues);
    const hasNewDefault = Object.keys(withDefaults).some(
      (k) => withDefaults[k] !== previewValues[k]
    );
    if (hasNewDefault) {
      onPreviewValuesChange(withDefaults);
    }
  }, [fields, previewValues, onPreviewValuesChange]);

  const startEditingLabel = (field: TemplateField) => {
    soundManager.play('click');
    setEditingFieldKey(field.key);
    setDraftLabel(field.label);
  };

  const cancelEditingLabel = () => {
    soundManager.play('click');
    setEditingFieldKey(null);
    setDraftLabel('');
  };

  const saveEditedLabel = (fieldKey: string) => {
    const trimmed = draftLabel.trim();
    if (!trimmed) return;
    onFieldsChange(
      fields.map((f) => (f.key === fieldKey ? { ...f, label: trimmed } : f))
    );
    setEditingFieldKey(null);
    setDraftLabel('');
    soundManager.play('saveSuccess');
    setSavedLabelFlashKey(fieldKey);
    window.setTimeout(() => {
      setSavedLabelFlashKey((prev) => (prev === fieldKey ? null : prev));
    }, 1500);
  };

  const handleTypeChange = (fieldKey: string, nextType: FieldDataType) => {
    soundManager.play('select');
    const targetField = fields.find((f) => f.key === fieldKey);
    const updatedTypeFields = fields.map((f) => {
      if (f.key !== fieldKey) return f;
      let nextOptions = f.options;
      if (nextType === 'dropdown' && (!nextOptions || nextOptions.length === 0)) {
        nextOptions = ['Option 1', 'Option 2', 'Option 3'];
      } else if (nextType === 'yes_no_na') {
        nextOptions = ['Yes', 'No', 'NA'];
      }
      return {
        ...f,
        type: nextType,
        options: nextOptions,
        precision: nextType === 'number' || nextType === 'currency' ? (f.precision ?? 2) : f.precision,
        currencyCode: f.currencyCode || (nextType === 'currency' ? 'INR' : undefined),
        allowNegative: f.allowNegative ?? false,
        imageMaxFileSizeMb: f.imageMaxFileSizeMb ?? 5,
        imageDefaultWidth: f.imageDefaultWidth ?? 4.0,
        imageDefaultHeight: f.imageDefaultHeight ?? 3.0,
        imageDefaultUnit: f.imageDefaultUnit ?? 'in',
        imageLockAspectRatio: f.imageLockAspectRatio ?? true,
        imageFallbackDpi: f.imageFallbackDpi ?? 96,
      };
    });
    onFieldsChange(
      syncDropdownLinksOnTypeChange(updatedTypeFields, fieldKey, nextType)
    );

    if (nextType === 'date') {
      const existing = (previewValues[fieldKey] || '').trim();
      if (!existing || !/^\d{2}\/\d{2}\/\d{4}$/.test(normalizeDateToDdMmYyyy(existing))) {
        onPreviewValuesChange({
          ...previewValues,
          [fieldKey]:
            targetField?.defaultValue
              ? normalizeDateToDdMmYyyy(targetField.defaultValue)
              : getCurrentLocalDateDdMmYyyy(),
        });
      }
    } else if (nextType === 'year') {
      const existing = (previewValues[fieldKey] || '').trim();
      if (!/^\d{4}$/.test(existing)) {
        onPreviewValuesChange({
          ...previewValues,
          [fieldKey]: targetField?.defaultValue || getCurrentLocalYearYyyy(),
        });
      }
    }
  };

  const handleRequiredToggle = (fieldKey: string) => {
    soundManager.play('toggle');
    onFieldsChange(
      fields.map((f) => (f.key === fieldKey ? { ...f, required: !f.required } : f))
    );
  };

  const handlePrecisionChange = (fieldKey: string, precision: number) => {
    soundManager.play('select');
    onFieldsChange(
      fields.map((f) => (f.key === fieldKey ? { ...f, precision } : f))
    );
  };

  const handleCurrencyCodeChange = (fieldKey: string, currencyCode: CurrencyCode) => {
    soundManager.play('select');
    onFieldsChange(
      fields.map((f) => (f.key === fieldKey ? { ...f, currencyCode } : f))
    );
  };

  const handleAllowNegativeToggle = (fieldKey: string) => {
    soundManager.play('toggle');
    onFieldsChange(
      fields.map((f) => (f.key === fieldKey ? { ...f, allowNegative: !f.allowNegative } : f))
    );
  };

  const handleImageSettingChange = (
    fieldKey: string,
    updates: Partial<TemplateField>
  ) => {
    soundManager.play('select');
    onFieldsChange(
      fields.map((f) => (f.key === fieldKey ? { ...f, ...updates } : f))
    );
  };

  const handleAddOption = (fieldKey: string) => {
    const text = (newOptionByKey[fieldKey] || '').trim();
    if (!text) return;
    soundManager.play('click');
    onFieldsChange(
      fields.map((f) => {
        if (f.key !== fieldKey) return f;
        if (f.options.includes(text)) return f;
        return { ...f, options: [...f.options, text] };
      })
    );
    setNewOptionByKey((prev) => ({ ...prev, [fieldKey]: '' }));
  };

  const handleUpdateOption = (fieldKey: string, index: number, val: string) => {
    const targetField = fields.find((f) => f.key === fieldKey);
    const oldOption = targetField?.options[index] ?? '';
    const updatedOptionsFields = fields.map((f) => {
      if (f.key !== fieldKey) return f;
      const copy = [...f.options];
      copy[index] = val;
      return { ...f, options: copy };
    });
    onFieldsChange(
      syncDropdownLinksOnOptionRename(updatedOptionsFields, fieldKey, oldOption, val)
    );
  };

  const handleDeleteOption = (fieldKey: string, index: number) => {
    soundManager.play('click');
    const targetField = fields.find((f) => f.key === fieldKey);
    const deletedOption = targetField?.options[index] ?? '';
    const updatedOptionsFields = fields.map((f) => {
      if (f.key !== fieldKey) return f;
      return { ...f, options: f.options.filter((_, idx) => idx !== index) };
    });
    onFieldsChange(
      syncDropdownLinksOnOptionDelete(updatedOptionsFields, fieldKey, deletedOption)
    );
  };

  const handleMoveOption = (fieldKey: string, index: number, direction: -1 | 1) => {
    soundManager.play('click');
    onFieldsChange(
      fields.map((f) => {
        if (f.key !== fieldKey) return f;
        const target = index + direction;
        if (target < 0 || target >= f.options.length) return f;
        const copy = [...f.options];
        const temp = copy[index];
        copy[index] = copy[target];
        copy[target] = temp;
        return { ...f, options: copy };
      })
    );
  };

  const handleAddDropdownLink = (sourceFieldKey: string, targetFieldKey: string) => {
    if (!targetFieldKey || sourceFieldKey === targetFieldKey) return;
    soundManager.play('toggle');
    onFieldsChange(
      fields.map((f) => {
        if (f.key !== sourceFieldKey) return f;
        const existing = f.dropdownLinks || [];
        if (existing.some((l) => l.targetFieldKey === targetFieldKey)) return f;
        return {
          ...f,
          dropdownLinks: [...existing, { targetFieldKey, optionMap: {} }],
        };
      })
    );
    setLinkTargetSelectByKey((prev) => ({ ...prev, [sourceFieldKey]: '' }));
  };

  const handleRemoveDropdownLink = (sourceFieldKey: string, targetFieldKey: string) => {
    soundManager.play('click');
    onFieldsChange(
      fields.map((f) => {
        if (f.key !== sourceFieldKey) return f;
        const remaining = (f.dropdownLinks || []).filter(
          (l) => l.targetFieldKey !== targetFieldKey
        );
        return {
          ...f,
          dropdownLinks: remaining.length > 0 ? remaining : undefined,
        };
      })
    );
  };

  const handleSetDropdownOptionMapping = (
    sourceFieldKey: string,
    targetFieldKey: string,
    sourceOption: string,
    targetOption: string
  ) => {
    soundManager.play('select');
    onFieldsChange(
      fields.map((f) => {
        if (f.key !== sourceFieldKey) return f;
        const nextLinks = (f.dropdownLinks || []).map((link) => {
          if (link.targetFieldKey !== targetFieldKey) return link;
          const nextMap = { ...link.optionMap };
          if (!targetOption) {
            delete nextMap[sourceOption];
          } else {
            nextMap[sourceOption] = targetOption;
          }
          return { ...link, optionMap: nextMap };
        });
        return { ...f, dropdownLinks: nextLinks };
      })
    );
  };

  const handleValueChange = (fieldKey: string, value: string) => {
    const { updatedValues, autoFilledKeys, sourceLabel } =
      resolveDropdownLinksAutoFill(fieldKey, value, fields, previewValues);

    onPreviewValuesChange(updatedValues);

    if (autoFilledKeys.length > 0 && sourceLabel) {
      setAutoFilledPreviewInfo({ keys: autoFilledKeys, sourceLabel });
    } else if (autoFilledPreviewInfo?.keys.includes(fieldKey)) {
      const remaining = autoFilledPreviewInfo.keys.filter((k) => k !== fieldKey);
      setAutoFilledPreviewInfo(
        remaining.length > 0
          ? { ...autoFilledPreviewInfo, keys: remaining }
          : null
      );
    } else {
      setAutoFilledPreviewInfo(null);
    }

    // Only persist admin default values while in Edit Form mode (never mutate schema during User Preview)
    if (studioMode === 'edit') {
      const fieldObj = fields.find((f) => f.key === fieldKey);
      if (fieldObj && (fieldObj.type === 'date' || fieldObj.type === 'year')) {
        onFieldsChange(
          fields.map((f) =>
            f.key === fieldKey ? { ...f, defaultValue: value } : f
          )
        );
      }
    }
  };

  const renderFieldInput = (field: TemplateField) => {
    const val = previewValues[field.key] ?? '';
    const baseInputClass =
      'w-full rounded-xl border border-[#1D1645]/12 bg-white px-3.5 py-2.5 text-sm text-[#1D1645] placeholder:text-[#74718B]/60 focus:border-[#7048F8] focus:outline-none focus:ring-2 focus:ring-[#7048F8]/20 transition-all';

    const effectiveType: FieldDataType =
      field.type === 'year' || (field.type === 'short_text' && isYearField(field))
        ? 'year'
        : field.type === 'date' || (field.type === 'short_text' && isDateField(field))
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
        const previewFormatted = val
          ? formatCurrencyValue(val, field.currencyCode || 'INR', field.precision ?? 2, field.allowNegative ?? false)
          : '';
        return (
          <div className="space-y-1.5">
            <div className="relative flex items-center">
              <span className="absolute left-3 text-sm font-bold text-[#7048F8] select-none pointer-events-none">
                {symbol}
              </span>
              <input
                type="number"
                step={field.precision === 0 ? '1' : '0.01'}
                value={val}
                onChange={(e) => handleValueChange(field.key, e.target.value)}
                placeholder={`0.${'0'.repeat(field.precision ?? 2)}`}
                aria-label={field.label}
                className={`${baseInputClass} pl-8 tabular-nums`}
              />
            </div>
            {previewFormatted && (
              <div className="flex items-center gap-1.5 text-xs text-[#7048F8] font-bold px-1">
                <span>Formatted preview:</span>
                <span className="font-mono bg-[#7048F8]/10 px-2 py-0.5 rounded-md">
                  {previewFormatted}
                </span>
              </div>
            )}
          </div>
        );
      }
      case 'image_upload': {
        return (
          <div className="rounded-xl border border-dashed border-[#7048F8]/30 bg-[#F7F6FF] p-3 text-xs text-[#74718B] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center shrink-0">
                <ImageIcon className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-[#1D1645]">Image Upload Field</p>
                <p className="text-[11px] text-[#74718B]">
                  Max file size: {field.imageMaxFileSizeMb ?? 5} MB · Default insertion: {field.imageDefaultWidth ?? 4.0} × {field.imageDefaultHeight ?? 3.0} {field.imageDefaultUnit ?? 'in'}
                </p>
              </div>
            </div>
            <span className="px-2 py-1 rounded-md bg-white border border-[#1D1645]/10 text-[11px] font-mono text-[#7048F8] font-semibold shrink-0">
              JPG / PNG
            </span>
          </div>
        );
      }
      case 'long_text':
        return (
          <textarea
            rows={2}
            value={val}
            onChange={(e) => handleValueChange(field.key, e.target.value)}
            placeholder={`Enter ${field.label}`}
            aria-label={field.label}
            className={baseInputClass}
          />
        );
      case 'number':
        return (
          <input
            type="number"
            step={field.precision === 0 ? '1' : '0.01'}
            value={val}
            onChange={(e) => handleValueChange(field.key, e.target.value)}
            placeholder={`Enter ${field.label} (e.g. 1250.00)`}
            aria-label={field.label}
            className={`${baseInputClass} tabular-nums`}
          />
        );
      case 'date': {
        const displayVal = /^\d{4}-\d{2}-\d{2}$/.test(val.trim())
          ? normalizeDateToDdMmYyyy(val)
          : val;
        return (
          <DatePickerInput
            value={displayVal}
            onChange={(nextVal) => handleValueChange(field.key, nextVal)}
            placeholder="DD/MM/YYYY"
            ariaLabel={field.label}
            inputClassName={`${baseInputClass} pr-10 tabular-nums font-mono`}
          />
        );
      }
      case 'year': {
        return (
          <div className="relative flex items-center">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={val}
              onChange={(e) => handleValueChange(field.key, e.target.value)}
              placeholder="YYYY"
              aria-label={field.label}
              data-field-type="year"
              className={`${baseInputClass} pr-16 tabular-nums font-mono`}
            />
            <span className="absolute right-3 text-[11px] font-mono font-semibold text-[#7048F8] bg-[#7048F8]/10 px-2 py-0.5 rounded-md pointer-events-none select-none">
              YYYY
            </span>
          </div>
        );
      }
      case 'dropdown': {
        const effectiveOptions = (field.options || []).map((o) => o.trim()).filter(Boolean);
        const isAutoFilled = Boolean(autoFilledPreviewInfo?.keys.includes(field.key));
        const linkedTargetLabels = (field.dropdownLinks || [])
          .map((l) => fields.find((item) => item.key === l.targetFieldKey)?.label)
          .filter(Boolean) as string[];
        return (
          <div className="space-y-1">
            <select
              value={val}
              onChange={(e) => {
                soundManager.play('select');
                handleValueChange(field.key, e.target.value);
              }}
              aria-label={field.label}
              className={`${baseInputClass} ${
                isAutoFilled ? 'border-emerald-400 bg-emerald-50/40' : ''
              }`}
            >
              <option value="">Select {field.label}...</option>
              {effectiveOptions.map((opt, idx) => (
                <option key={`${opt}-${idx}`} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {isAutoFilled && (
              <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Link2 className="w-3 h-3 shrink-0" />
                Auto-selected from {autoFilledPreviewInfo?.sourceLabel} (you can still choose another option)
              </p>
            )}
            {!isAutoFilled && linkedTargetLabels.length > 0 && studioMode === 'preview' && (
              <p className="text-[11px] font-medium text-[#7048F8]/80 flex items-center gap-1">
                <Link2 className="w-3 h-3 shrink-0" />
                Selecting an option auto-fills: {linkedTargetLabels.join(', ')}
              </p>
            )}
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
              const active = val === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    soundManager.play('toggle');
                    handleValueChange(field.key, choice);
                  }}
                  className={`flex-1 sm:flex-initial px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? choice === 'Yes'
                        ? 'bg-[#28CFA1] text-[#0D3B2E] shadow-2xs'
                        : choice === 'No'
                          ? 'bg-[#FF648A] text-white shadow-2xs'
                          : 'bg-[#FFCA55] text-[#1D1645] shadow-2xs'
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
            type="text"
            value={val}
            onChange={(e) => handleValueChange(field.key, e.target.value)}
            placeholder={`Enter ${field.label}`}
            aria-label={field.label}
            className={baseInputClass}
          />
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Extraction Celebration Banner */}
      {justExtractedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 px-5 py-3.5 text-[#0D3B2E]">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#28CFA1] text-[#0D3B2E] font-bold shadow-2xs">
              <Check className="w-4 h-4 stroke-[2.5]" />
            </span>
            <div>
              <p className="font-extrabold text-base text-[#1D1645] flex items-center gap-1.5">
                <span>
                  Ta-da! We found {fields.length}{' '}
                  {fields.length === 1 ? 'field' : 'fields'} in your template!
                </span>
                <Sparkles className="w-4 h-4 text-[#7048F8]" />
              </p>
              <p className="text-xs text-[#74718B]">
                Every placeholder was converted into a smart input field below. Customize labels or field types inline!
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#74718B] tabular-nums">
            {fileName} · {(fileSize / 1024).toFixed(1)} KB · {fileType.toUpperCase()}
          </span>
        </div>
      )}

      {/* Template Header Configuration & Mode Switcher */}
      <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs p-6 sm:p-7 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#1D1645]/8">
          <div className="flex items-start gap-3.5 flex-1">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                fileType === 'docx'
                  ? 'bg-[#397BFF]/12 text-[#397BFF]'
                  : 'bg-[#28CFA1]/15 text-[#148F6C]'
              }`}
            >
              {fileType === 'docx' ? (
                <FileText className="w-6 h-6" />
              ) : (
                <FileSpreadsheet className="w-6 h-6" />
              )}
            </div>
            <div className="flex-1 space-y-1.5">
              <input
                type="text"
                value={templateName}
                onChange={(e) => onTemplateNameChange(e.target.value)}
                placeholder="Template Name (e.g. Municipal Plot Inspection Certificate)"
                aria-label="Template Name"
                className="w-full font-extrabold text-xl tracking-tight text-[#1D1645] bg-transparent border-b border-transparent hover:border-[#1D1645]/15 focus:border-[#7048F8] focus:outline-none pb-0.5 transition-colors"
              />
              <input
                type="text"
                value={templateDescription}
                onChange={(e) => onTemplateDescriptionChange(e.target.value)}
                placeholder="Add a short description for your team..."
                aria-label="Template Description"
                className="w-full text-sm text-[#74718B] bg-transparent border-b border-transparent hover:border-[#1D1645]/12 focus:border-[#7048F8] focus:outline-none pb-0.5 transition-colors"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#74718B] pt-0.5">
                <span>{fileName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{(fileSize / 1024).toFixed(1)} KB</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{fields.length} unique placeholders</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onReplaceFile}
                  className="text-[#7048F8] hover:underline font-semibold cursor-pointer"
                >
                  Replace template file
                </button>
              </div>
            </div>
          </div>

          {/* Segmented Mode Switcher: Edit Form | User Preview */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
            <div
              className="inline-flex items-center p-1 rounded-xl bg-[#F7F6FF] border border-[#1D1645]/8"
              role="tablist"
              aria-label="Form configuration mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={studioMode === 'edit'}
                onClick={() => {
                  soundManager.play('toggle');
                  setStudioMode('edit');
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  studioMode === 'edit'
                    ? 'bg-[#7048F8] text-white shadow-2xs'
                    : 'text-[#74718B] hover:text-[#1D1645]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Edit Form</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioMode === 'preview'}
                onClick={() => {
                  soundManager.play('toggle');
                  setStudioMode('preview');
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  studioMode === 'preview'
                    ? 'bg-[#7048F8] text-white shadow-2xs'
                    : 'text-[#74718B] hover:text-[#1D1645]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>User Preview</span>
              </button>
            </div>
          </div>
        </div>

        {/* Form Fields Area */}
        {fields.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="font-bold text-lg text-[#1D1645]">
              No placeholders detected in this file
            </p>
            <p className="text-sm text-[#74718B] max-w-md mx-auto">
              Add double-curly-brace placeholders like{' '}
              <code className="font-mono text-[#7048F8]">{'{{company_name}}'}</code> or{' '}
              <code className="font-mono text-[#7048F8]">{'{{plot_area}}'}</code> in your Word or Excel template and upload again.
            </p>
          </div>
        ) : studioMode === 'edit' ? (
          /* EDIT FORM MODE: Drag-and-Drop Field Ordering + Inline Label Editing + Field Type + Settings */
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F6FF] border border-[#7048F8]/15 px-3.5 py-2 text-xs text-[#74718B]">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center rounded-md bg-white border border-[#1D1645]/10 px-1.5 py-0.5 font-mono font-bold text-[#7048F8]">
                  ⋮⋮
                </span>
                <span>
                  <strong className="text-[#1D1645]">Custom Field Order:</strong> Drag any field row by its{' '}
                  <span className="font-mono font-bold text-[#1D1645]">⋮⋮</span> handle or use the Move Up / Move Down arrows to arrange form fields in your preferred order.
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#7048F8]">
                Order saves permanently with template
              </span>
            </div>

            <div className="divide-y divide-[#1D1645]/8" data-testid="studio-fields-list">
              {fields.map((field, fieldIndex) => {
                const isEditingThisLabel = editingFieldKey === field.key;
                const isSavedFlash = savedLabelFlashKey === field.key;
                const isBeingDragged = draggedFieldIndex === fieldIndex;
                const isDragTarget =
                  dragOverFieldIndex === fieldIndex &&
                  draggedFieldIndex !== null &&
                  draggedFieldIndex !== fieldIndex;
                const highlightBefore =
                  isDragTarget &&
                  (dropInsertionSide === 'before' || draggedFieldIndex! > fieldIndex);
                const highlightAfter =
                  isDragTarget &&
                  dropInsertionSide === 'after' &&
                  draggedFieldIndex! < fieldIndex;

                return (
                  <div
                    key={field.id || field.key}
                    data-testid={`studio-field-row-${field.key}`}
                    data-field-key={field.key}
                    data-field-order={fieldIndex + 1}
                    draggable={!isEditingThisLabel}
                    onDragStart={(e) => handleFieldDragStart(e, fieldIndex)}
                    onDragOver={(e) => handleFieldDragOver(e, fieldIndex)}
                    onDrop={(e) => handleFieldDrop(e, fieldIndex)}
                    onDragEnd={handleFieldDragEnd}
                    className={`py-4 first:pt-2 last:pb-2 px-3 -mx-3 rounded-2xl transition-all space-y-2.5 ${
                      isBeingDragged
                        ? 'opacity-55 bg-[#F7F6FF] scale-[0.995]'
                        : isDragTarget
                          ? 'bg-[#F7F6FF]/90 ring-2 ring-[#7048F8]/35'
                          : 'hover:bg-[#F7F6FF]/40'
                    } ${
                      highlightBefore
                        ? 'border-t-2 border-t-[#7048F8]'
                        : highlightAfter
                          ? 'border-b-2 border-b-[#7048F8]'
                          : ''
                    }`}
                  >
                    {/* Clean Primary Configuration Row: Drag Handle (⋮⋮) | Field Label | Field Type | Existing Field Settings */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                        {/* Drag Handle (⋮⋮) + Move Up / Move Down controls */}
                        <div className="inline-flex items-center gap-1 rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 px-1.5 py-1">
                          <div
                            data-testid={`field-drag-handle-${field.key}`}
                            draggable={!isEditingThisLabel}
                            onDragStart={(e) => {
                              e.stopPropagation();
                              handleFieldDragStart(e, fieldIndex);
                            }}
                            title="Drag to reorder field (⋮⋮)"
                            aria-label={`Drag handle for ${field.label}`}
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-md text-[#74718B] hover:text-[#7048F8] hover:bg-white cursor-grab active:cursor-grabbing select-none"
                          >
                            <GripVertical className="w-4 h-4 shrink-0" />
                            <span className="sr-only">⋮⋮</span>
                          </div>

                          <span
                            className="text-[11px] font-mono font-bold text-[#74718B] px-1 select-none tabular-nums"
                            title={`Display order #${fieldIndex + 1}`}
                          >
                            #{fieldIndex + 1}
                          </span>

                          <div className="inline-flex items-center border-l border-[#1D1645]/10 pl-1 gap-0.5">
                            <button
                              type="button"
                              data-testid={`field-move-up-${field.key}`}
                              onClick={() => handleMoveField(fieldIndex, -1)}
                              disabled={fieldIndex === 0}
                              title={`Move ${field.label} up`}
                              aria-label={`Move ${field.label} up`}
                              className="p-1 rounded-md text-[#74718B] hover:text-[#1D1645] hover:bg-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              data-testid={`field-move-down-${field.key}`}
                              onClick={() => handleMoveField(fieldIndex, 1)}
                              disabled={fieldIndex === fields.length - 1}
                              title={`Move ${field.label} down`}
                              aria-label={`Move ${field.label} down`}
                              className="p-1 rounded-md text-[#74718B] hover:text-[#1D1645] hover:bg-white disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Field Label & Inline Edit */}
                        {isEditingThisLabel ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={draftLabel}
                              onChange={(e) => setDraftLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditedLabel(field.key);
                                if (e.key === 'Escape') cancelEditingLabel();
                              }}
                              aria-label={`Edit label for ${field.key}`}
                              autoFocus
                              className="rounded-lg border border-[#7048F8] bg-[#F7F6FF] px-3 py-1 text-sm font-bold text-[#1D1645] focus:outline-none focus:ring-2 focus:ring-[#7048F8]/30"
                            />
                            <button
                              type="button"
                              onClick={() => saveEditedLabel(field.key)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#28CFA1] text-[#0D3B2E] text-xs font-bold hover:bg-[#20B88D] transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditingLabel}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1D1645]/10 text-[#1D1645] text-xs font-semibold hover:bg-[#1D1645]/15 transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        ) : (
                          <>
                            <span
                              className="font-bold text-base text-[#1D1645]"
                              data-testid={`studio-field-label-${field.key}`}
                            >
                              {field.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditingLabel(field)}
                              aria-label={`Edit label for ${field.label}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold text-[#7048F8] hover:bg-[#7048F8]/10 transition-colors cursor-pointer"
                            >
                              <span>Edit</span>
                              <Edit3 className="w-3 h-3" />
                            </button>
                            {isSavedFlash && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#148F6C]">
                                <Check className="w-3.5 h-3.5" />
                                <span>Saved</span>
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {/* Field Type Selector & Required Toggle */}
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="w-44 shrink-0">
                          <select
                            value={field.type}
                            onChange={(e) =>
                              handleTypeChange(field.key, e.target.value as FieldDataType)
                            }
                            aria-label={`Data type for ${field.label}`}
                            className="w-full rounded-xl border border-[#7048F8]/25 bg-[#F7F6FF] px-3 py-2 text-xs font-bold text-[#1D1645] focus:border-[#7048F8] focus:outline-none focus:ring-2 focus:ring-[#7048F8]/20 cursor-pointer"
                          >
                            {DATA_TYPE_LABELS.map((dt) => (
                              <option key={dt.value} value={dt.value}>
                                {dt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#74718B] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={() => handleRequiredToggle(field.key)}
                            className="rounded border-[#1D1645]/25 text-[#7048F8] focus:ring-[#7048F8]"
                          />
                          <span>Required</span>
                        </label>
                      </div>
                    </div>

                    {/* Row 2: Live Input Preview / Default Value Input */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-3">
                      <div className="flex-1">{renderFieldInput(field)}</div>
                    </div>

                  {/* Number Precision Setting when Number is chosen */}
                  {field.type === 'number' && (
                    <div className="flex items-center gap-3 pt-1 text-xs text-[#74718B]">
                      <span className="font-semibold">Decimal precision:</span>
                      {[0, 1, 2, 3].map((prec) => (
                        <button
                          key={prec}
                          type="button"
                          onClick={() => handlePrecisionChange(field.key, prec)}
                          className={`px-2.5 py-1 rounded-lg font-mono text-xs transition-colors cursor-pointer ${
                            (field.precision ?? 2) === prec
                              ? 'bg-[#7048F8] text-white font-bold'
                              : 'bg-[#F7F6FF] text-[#74718B] hover:bg-[#1D1645]/10'
                          }`}
                        >
                          {prec === 0 ? 'Integer (0)' : `${prec} dec`}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Currency Configuration Settings */}
                  {field.type === 'currency' && (
                    <div className="rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 p-3.5 space-y-3 mt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#1D1645]">Currency Settings</span>
                        <span className="text-[#74718B]">
                          Configurable currency symbol, Indian number grouping for INR, and precision
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Currency Type</span>
                          <div className="flex items-center gap-1.5">
                            {(['INR', 'USD', 'EUR', 'GBP'] as const).map((curr) => {
                              const symMap = { INR: '₹ INR', USD: '$ USD', EUR: '€ EUR', GBP: '£ GBP' };
                              const isSelected = (field.currencyCode || 'INR') === curr;
                              return (
                                <button
                                  key={curr}
                                  type="button"
                                  onClick={() => handleCurrencyCodeChange(field.key, curr)}
                                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#7048F8] text-white shadow-2xs'
                                      : 'bg-white border border-[#1D1645]/10 text-[#74718B] hover:text-[#1D1645]'
                                  }`}
                                >
                                  {symMap[curr]}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Decimal Precision</span>
                          <div className="flex items-center gap-1.5">
                            {[0, 1, 2, 3].map((prec) => (
                              <button
                                key={prec}
                                type="button"
                                onClick={() => handlePrecisionChange(field.key, prec)}
                                className={`flex-1 py-1.5 rounded-lg font-mono text-xs transition-all cursor-pointer ${
                                  (field.precision ?? 2) === prec
                                    ? 'bg-[#7048F8] text-white font-bold'
                                    : 'bg-white border border-[#1D1645]/10 text-[#74718B] hover:text-[#1D1645]'
                              }`}
                              >
                                {prec}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Negative Values</span>
                          <label className="flex items-center gap-2 py-1.5 px-2.5 rounded-lg bg-white border border-[#1D1645]/10 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={field.allowNegative ?? false}
                              onChange={() => handleAllowNegativeToggle(field.key)}
                              className="rounded border-[#1D1645]/25 text-[#7048F8] focus:ring-[#7048F8]"
                            />
                            <span className="text-xs text-[#1D1645] font-medium">Allow negative amounts</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Image Upload Configuration Settings */}
                  {field.type === 'image_upload' && (
                    <div className="rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 p-3.5 space-y-3 mt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#1D1645]">Image Upload Configuration</span>
                        <span className="text-[#74718B]">
                          Configurable maximum upload limit, default dimensions, and aspect ratio lock
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Max File Size</span>
                          <div className="flex items-center gap-1.5">
                            {[2, 5, 10, 20].map((mb) => (
                              <button
                                key={mb}
                                type="button"
                                onClick={() => handleImageSettingChange(field.key, { imageMaxFileSizeMb: mb })}
                                className={`flex-1 py-1.5 rounded-lg font-mono text-xs transition-all cursor-pointer ${
                                  (field.imageMaxFileSizeMb ?? 5) === mb
                                    ? 'bg-[#7048F8] text-white font-bold'
                                    : 'bg-white border border-[#1D1645]/10 text-[#74718B] hover:text-[#1D1645]'
                                }`}
                              >
                                {mb}MB
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Default Insertion Width</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              value={field.imageDefaultWidth ?? 4.0}
                              onChange={(e) =>
                                handleImageSettingChange(field.key, {
                                  imageDefaultWidth: Math.max(0.1, Number(e.target.value) || 4.0),
                                })
                              }
                              className="w-full rounded-lg border border-[#1D1645]/15 bg-white px-2.5 py-1.5 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                            />
                            <span className="text-xs text-[#74718B] font-mono px-1">
                              {field.imageDefaultUnit || 'in'}
                            </span>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Default Insertion Height</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              value={field.imageDefaultHeight ?? 3.0}
                              onChange={(e) =>
                                handleImageSettingChange(field.key, {
                                  imageDefaultHeight: Math.max(0.1, Number(e.target.value) || 3.0),
                                })
                              }
                              className="w-full rounded-lg border border-[#1D1645]/15 bg-white px-2.5 py-1.5 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                            />
                            <span className="text-xs text-[#74718B] font-mono px-1">
                              {field.imageDefaultUnit || 'in'}
                            </span>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] font-semibold text-[#74718B] mb-1.5">Units &amp; Aspect Ratio</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleImageSettingChange(field.key, {
                                  imageDefaultUnit: (field.imageDefaultUnit || 'in') === 'in' ? 'px' : 'in',
                                })
                              }
                              className="py-1.5 px-2.5 rounded-lg bg-white border border-[#1D1645]/10 text-xs font-bold text-[#7048F8] hover:bg-[#7048F8]/5 transition-colors cursor-pointer"
                            >
                              Unit: {(field.imageDefaultUnit || 'in').toUpperCase()}
                            </button>
                            <label className="flex items-center gap-1.5 text-xs text-[#1D1645] cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={field.imageLockAspectRatio ?? true}
                                onChange={() =>
                                  handleImageSettingChange(field.key, {
                                    imageLockAspectRatio: !(field.imageLockAspectRatio ?? true),
                                  })
                                }
                                className="rounded border-[#1D1645]/25 text-[#7048F8] focus:ring-[#7048F8]"
                              />
                              <span className="text-[11px] font-medium">Lock Ratio</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Inline Dropdown Option Editor & Direct Dropdown Linking when Dropdown is chosen */}
                  {field.type === 'dropdown' && (() => {
                    const otherDropdowns = fields.filter(
                      (other) => other.key !== field.key && other.type === 'dropdown'
                    );
                    const activeLinks = (field.dropdownLinks || []).filter((link) =>
                      otherDropdowns.some((d) => d.key === link.targetFieldKey)
                    );
                    const unlinkedDropdowns = otherDropdowns.filter(
                      (d) => !activeLinks.some((l) => l.targetFieldKey === d.key)
                    );
                    const incomingSources = fields.filter(
                      (other) =>
                        other.key !== field.key &&
                        other.type === 'dropdown' &&
                        other.dropdownLinks?.some((l) => l.targetFieldKey === field.key)
                    );
                    const nonEmptySourceOptions = field.options
                      .map((o) => o.trim())
                      .filter(Boolean);
                    const selectedAddTarget = linkTargetSelectByKey[field.key] || '';

                    return (
                      <div className="rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 p-3.5 space-y-3.5 mt-2">
                        {/* Part A: Dropdown Choices */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs font-bold text-[#1D1645]">
                            <span>Dropdown Choices ({field.options.length})</span>
                            <span className="text-[#74718B] font-normal">
                              Edit, reorder, or add choices below
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {field.options.map((opt, idx) => (
                              <div key={idx} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) =>
                                    handleUpdateOption(field.key, idx, e.target.value)
                                  }
                                  aria-label={`Option ${idx + 1} for ${field.label}`}
                                  className="flex-1 rounded-lg border border-[#1D1645]/15 bg-white px-2.5 py-1.5 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleMoveOption(field.key, idx, -1)}
                                  disabled={idx === 0}
                                  aria-label={`Move option ${opt} up`}
                                  className="p-1 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-white disabled:opacity-30 cursor-pointer"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMoveOption(field.key, idx, 1)}
                                  disabled={idx === field.options.length - 1}
                                  aria-label={`Move option ${opt} down`}
                                  className="p-1 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-white disabled:opacity-30 cursor-pointer"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOption(field.key, idx)}
                                  aria-label={`Delete option ${opt}`}
                                  className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={newOptionByKey[field.key] || ''}
                              onChange={(e) =>
                                setNewOptionByKey((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddOption(field.key);
                                }
                              }}
                              placeholder="Type a new option..."
                              aria-label={`New option for ${field.label}`}
                              className="flex-1 rounded-lg border border-[#1D1645]/15 bg-white px-3 py-1.5 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddOption(field.key)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7048F8] text-white text-xs font-bold hover:bg-[#5E38E0] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Option</span>
                            </button>
                          </div>
                        </div>

                        {/* Part B: Direct Dropdown Linking inside this Dropdown's Settings */}
                        <div className="pt-3 border-t border-[#1D1645]/10 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              <Link2 className="w-3.5 h-3.5 text-[#7048F8] shrink-0" />
                              <span className="font-bold text-[#1D1645]">
                                Link to Other Dropdowns
                                {activeLinks.length > 0 ? ` (${activeLinks.length})` : ''}
                              </span>
                            </div>

                            {unlinkedDropdowns.length > 0 ? (
                              <div className="flex items-center gap-2">
                                <select
                                  value={selectedAddTarget}
                                  onChange={(e) =>
                                    setLinkTargetSelectByKey((prev) => ({
                                      ...prev,
                                      [field.key]: e.target.value,
                                    }))
                                  }
                                  aria-label={`Choose dropdown to link from ${field.label}`}
                                  className="rounded-lg border border-[#1D1645]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                                >
                                  <option value="">Select a dropdown to link...</option>
                                  {unlinkedDropdowns.map((target) => (
                                    <option key={target.key} value={target.key}>
                                      {target.label} ({`{{${target.key}}}`})
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={!selectedAddTarget}
                                  onClick={() =>
                                    handleAddDropdownLink(field.key, selectedAddTarget)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Link</span>
                                </button>
                              </div>
                            ) : otherDropdowns.length === 0 ? (
                              <span className="text-[11px] text-[#74718B]">
                                Set another field to Dropdown to link it here
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-700">
                                Linked to all other dropdowns in this form
                              </span>
                            )}
                          </div>

                          {incomingSources.length > 0 && (
                            <p className="text-[11px] text-indigo-700 bg-indigo-50/80 border border-indigo-200/70 rounded-lg px-2.5 py-1.5">
                              Auto-filled when{' '}
                              <strong>
                                {incomingSources.map((s) => s.label).join(', ')}
                              </strong>{' '}
                              changes. Remains manually editable when filling the form.
                            </p>
                          )}

                          {activeLinks.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-[11px] text-[#74718B]">
                                Choose which option should be auto-selected in each linked dropdown
                                for each <strong>{field.label}</strong> option. Leave unmapped to
                                clear that field when selected.
                              </p>

                              {nonEmptySourceOptions.length === 0 ? (
                                <div className="rounded-lg bg-white border border-[#1D1645]/10 px-3 py-2.5 text-xs text-[#74718B]">
                                  Add at least one option to <strong>{field.label}</strong> above
                                  to map values for linked dropdowns.
                                </div>
                              ) : (
                                <div className="overflow-x-auto rounded-xl border border-[#1D1645]/10 bg-white">
                                  <table className="w-full text-left border-collapse">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-[#1D1645]/10">
                                        <th className="px-3 py-2 text-[11px] font-bold text-[#1D1645] min-w-[160px]">
                                          When {field.label} is...
                                        </th>
                                        {activeLinks.map((link) => {
                                          const targetField = fields.find(
                                            (item) => item.key === link.targetFieldKey
                                          );
                                          if (!targetField) return null;
                                          return (
                                            <th
                                              key={link.targetFieldKey}
                                              className="px-3 py-2 text-[11px] font-bold text-[#1D1645] min-w-[190px]"
                                            >
                                              <div className="flex items-center justify-between gap-2">
                                                <div className="min-w-0">
                                                  <div className="truncate">
                                                    {targetField.label}
                                                  </div>
                                                  <div className="text-[10px] font-mono font-normal text-[#7048F8] truncate">
                                                    {`{{${targetField.key}}}`}
                                                  </div>
                                                </div>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleRemoveDropdownLink(
                                                      field.key,
                                                      link.targetFieldKey
                                                    )
                                                  }
                                                  aria-label={`Remove link from ${field.label} to ${targetField.label}`}
                                                  title={`Remove link to ${targetField.label}`}
                                                  className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            </th>
                                          );
                                        })}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {nonEmptySourceOptions.map((srcOpt, optIdx) => (
                                        <tr key={`${srcOpt}-${optIdx}`}>
                                          <td className="px-3 py-2 text-xs font-semibold text-[#1D1645] bg-slate-50/40">
                                            {srcOpt}
                                          </td>
                                          {activeLinks.map((link) => {
                                            const targetField = fields.find(
                                              (item) => item.key === link.targetFieldKey
                                            );
                                            if (!targetField) return null;
                                            const targetOptions = (targetField.options || [])
                                              .map((o) => o.trim())
                                              .filter(Boolean);
                                            const mappedValue = link.optionMap?.[srcOpt] || '';
                                            return (
                                              <td
                                                key={`${link.targetFieldKey}-${optIdx}`}
                                                className="px-2.5 py-1.5"
                                              >
                                                {targetOptions.length === 0 ? (
                                                  <span className="text-[11px] text-amber-700">
                                                    Add options to {targetField.label} first
                                                  </span>
                                                ) : (
                                                  <select
                                                    value={mappedValue}
                                                    onChange={(e) =>
                                                      handleSetDropdownOptionMapping(
                                                        field.key,
                                                        link.targetFieldKey,
                                                        srcOpt,
                                                        e.target.value
                                                      )
                                                    }
                                                    aria-label={`Mapped ${targetField.label} for ${srcOpt}`}
                                                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-[#7048F8] focus:outline-none ${
                                                      mappedValue
                                                        ? 'border-emerald-300 bg-emerald-50/40 text-[#1D1645] font-medium'
                                                        : 'border-slate-200 bg-white text-slate-500'
                                                    }`}
                                                  >
                                                    <option value="">
                                                      — No mapping (clear field) —
                                                    </option>
                                                    {targetOptions.map((tOpt, tIdx) => (
                                                      <option
                                                        key={`${tOpt}-${tIdx}`}
                                                        value={tOpt}
                                                      >
                                                        {tOpt}
                                                      </option>
                                                    ))}
                                                  </select>
                                                )}
                                              </td>
                                            );
                                          })}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Row 3: Underlying Placeholder Key + Detected Locations */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#74718B] font-mono">
                    <span className="text-[#7048F8] font-semibold">{`{{${field.key}}}`}</span>
                    {field.type === 'dropdown' &&
                      field.dropdownLinks &&
                      field.dropdownLinks.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans font-semibold text-emerald-700">
                            Links to{' '}
                            {field.dropdownLinks
                              .map(
                                (l) =>
                                  fields.find((item) => item.key === l.targetFieldKey)?.label ||
                                  l.targetFieldKey
                              )
                              .join(', ')}
                          </span>
                        </>
                      )}
                    {field.locations && field.locations.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans">
                          Found in: {field.locations.join(', ')}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        ) : (
          /* USER PREVIEW MODE: Clean Form Labels & Input Fields in Exact Configured Order */
          <div className="space-y-5 pt-2" data-testid="studio-user-preview-list">
            <div className="rounded-xl bg-[#397BFF]/10 border border-[#397BFF]/25 px-4 py-2.5 text-xs text-[#1D1645] flex items-center justify-between">
              <span>
                <strong>User Preview Mode:</strong> This is the exact field order and clean form your organization users see when generating a document.
              </span>
              <span className="font-semibold text-[#397BFF]">
                Custom field order active
              </span>
            </div>

            <div className="space-y-4">
              {fields.map((field, idx) => (
                <div
                  key={field.id || field.key}
                  data-testid={`studio-preview-field-${field.key}`}
                  data-field-order={idx + 1}
                  className="space-y-1.5"
                >
                  <label className="block font-bold text-sm text-[#1D1645]">
                    {field.label}
                    {field.required && <span className="text-[#FF648A] ml-1">*</span>}
                  </label>
                  {renderFieldInput(field)}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Action Footer: Save Draft & Publish Template */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[#1D1645]/8">
          <div className="text-xs text-[#74718B]">
            Saving stores your custom field labels, data types, and original{' '}
            {fileType.toUpperCase()} template bytes.
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PlayfulButton
              variant="secondary"
              onClick={onSaveDraft}
              loading={saving}
              loadingText="Saving Draft..."
              soundEvent={null}
              reducedMotion={reducedMotion}
              icon={<Save className="w-4 h-4" />}
            >
              Save Template
            </PlayfulButton>
            <PlayfulButton
              variant="primary"
              celebratory
              onClick={onPublishTemplate}
              loading={publishing}
              loadingText="Publishing..."
              soundEvent={null}
              reducedMotion={reducedMotion}
              icon={<Send className="w-4 h-4" />}
            >
              Save &amp; Publish
            </PlayfulButton>
          </div>
        </div>
      </div>
    </div>
  );
};
