import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  createSampleDocxTemplateBase64,
  createSampleXlsxTemplateBase64,
  extractPlaceholdersFromFile,
  type ExtractionResult,
} from '../utils/documentEngine.ts';
import { PlayfulButton } from './PlayfulUI.tsx';
import { triggerBase64Download } from './DocumentGeneratorView.tsx';
import { soundManager } from '../utils/soundManager.ts';

interface TemplateUploaderProps {
  onTemplateExtracted: (payload: {
    fileName: string;
    fileSize: number;
    fileType: 'docx' | 'xlsx';
    fileBase64: string;
    extraction: ExtractionResult;
  }) => void;
  reducedMotion?: boolean;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export const TemplateUploader: React.FC<TemplateUploaderProps> = ({
  onTemplateExtracted,
  reducedMotion = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'scanning' | 'done'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeFileName, setActiveFileName] = useState<string>('');

  const processBase64Template = async (
    fileName: string,
    fileSize: number,
    fileType: 'docx' | 'xlsx',
    fileBase64: string
  ) => {
    setErrorMessage(null);
    setActiveFileName(fileName);
    setStatus('scanning');

    try {
      const extraction = await extractPlaceholdersFromFile(fileBase64, fileType);
      soundManager.play('uploadSuccess');
      setStatus('done');
      window.setTimeout(() => {
        soundManager.play('extractionSuccess');
        onTemplateExtracted({
          fileName,
          fileSize,
          fileType,
          fileBase64,
          extraction,
        });
      }, 220);
    } catch (err) {
      setStatus('idle');
      soundManager.play('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not read placeholders from this file. Please verify it is a valid .docx or .xlsx file.'
      );
    }
  };

  const handleFileSelection = async (file: File) => {
    setErrorMessage(null);
    const lowerName = file.name.toLowerCase();
    const isDocx = lowerName.endsWith('.docx');
    const isXlsx = lowerName.endsWith('.xlsx');

    if (!isDocx && !isXlsx) {
      soundManager.play('error');
      setErrorMessage(
        'Unsupported file format. Please upload a Microsoft Word (.docx) or Microsoft Excel (.xlsx) template.'
      );
      return;
    }

    if (file.size === 0) {
      soundManager.play('error');
      setErrorMessage('The uploaded file is empty (0 bytes). Please choose a valid template.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      soundManager.play('error');
      setErrorMessage('File exceeds the 5 MB template limit. Please upload a smaller template.');
      return;
    }

    setStatus('uploading');
    setActiveFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      await processBase64Template(
        file.name,
        file.size,
        isDocx ? 'docx' : 'xlsx',
        base64
      );
    } catch {
      setStatus('idle');
      soundManager.play('error');
      setErrorMessage('Unable to read the selected file from your device.');
    }
  };

  const handleLoadSampleTemplate = async (kind: 'docx' | 'xlsx') => {
    soundManager.play('click');
    if (kind === 'docx') {
      const base64 = await createSampleDocxTemplateBase64('inspection');
      const byteLen = Math.round((base64.length * 3) / 4);
      await processBase64Template(
        'Commercial_Plot_Inspection_Template.docx',
        byteLen,
        'docx',
        base64
      );
    } else {
      const base64 = await createSampleXlsxTemplateBase64();
      const byteLen = Math.round((base64.length * 3) / 4);
      await processBase64Template(
        'Land_Valuation_Lease_Schedule.xlsx',
        byteLen,
        'xlsx',
        base64
      );
    }
  };

  const handleDownloadSampleFile = async (kind: 'docx' | 'xlsx') => {
    soundManager.play('download');
    if (kind === 'docx') {
      const base64 = await createSampleDocxTemplateBase64('inspection');
      triggerBase64Download(base64, 'Sample_Doczi_Word_Template.docx', 'docx');
    } else {
      const base64 = await createSampleXlsxTemplateBase64();
      triggerBase64Download(base64, 'Sample_Doczi_Excel_Template.xlsx', 'xlsx');
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) {
            handleFileSelection(file);
          }
        }}
        className={`relative rounded-3xl border-2 border-dashed p-10 text-center transition-all duration-200 shadow-xs ${
          isDragging
            ? 'border-[#7048F8] bg-[#7048F8]/8 scale-[1.01]'
            : 'border-[#7048F8]/30 bg-white hover:border-[#7048F8]/65'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="Upload Word or Excel template file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              handleFileSelection(file);
            }
          }}
          className="sr-only"
        />

        {status === 'scanning' || status === 'uploading' ? (
          <div className="py-8 space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center mx-auto animate-pulse">
              <Sparkles className="w-8 h-8" />
            </div>
            <p className="font-extrabold text-lg text-[#1D1645]">
              Scanning {activeFileName} for {'{{placeholders}}'}...
            </p>
            <p className="text-xs text-[#74718B]">
              Detecting fields across paragraphs, tables, headers, footers, and worksheets...
            </p>
          </div>
        ) : status === 'done' ? (
          <div className="py-8 space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-[#28CFA1] text-[#0D3B2E] flex items-center justify-center mx-auto">
              <Check className="w-7 h-7 stroke-[2.5]" />
            </div>
            <p className="font-extrabold text-lg text-[#1D1645]">
              Template ready! Building your smart form...
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Colorful Word & Excel Floating Icons */}
            <div className="flex items-center justify-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl bg-[#397BFF]/12 text-[#397BFF] flex items-center justify-center ${
                  !reducedMotion && isDragging ? '-translate-y-1' : ''
                } transition-transform`}
              >
                <FileText className="w-6 h-6" />
              </div>
              <div
                className={`w-14 h-14 rounded-2xl bg-gradient-to-br from-[#7048F8] to-[#397BFF] text-white flex items-center justify-center shadow-md shadow-[#7048F8]/20 ${
                  !reducedMotion ? 'hover:-translate-y-0.5 transition-transform' : ''
                }`}
              >
                <Upload className="w-6 h-6" />
              </div>
              <div
                className={`w-12 h-12 rounded-2xl bg-[#28CFA1]/15 text-[#148F6C] flex items-center justify-center ${
                  !reducedMotion && isDragging ? '-translate-y-1' : ''
                } transition-transform`}
              >
                <FileSpreadsheet className="w-6 h-6" />
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-extrabold text-xl tracking-tight text-[#1D1645]">
                Drop your Word (.docx) or Excel (.xlsx) template
              </h3>
              <p className="text-sm text-[#74718B] max-w-lg mx-auto">
                Include placeholders like{' '}
                <code className="font-mono text-[#7048F8] font-semibold">
                  {'{{company_name}}'}
                </code>{' '}
                or{' '}
                <code className="font-mono text-[#7048F8] font-semibold">
                  {'{{inspection_date}}'}
                </code>{' '}
                anywhere in your document.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <PlayfulButton
                variant="primary"
                celebratory
                reducedMotion={reducedMotion}
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="w-4 h-4" />}
              >
                Choose .DOCX or .XLSX File
              </PlayfulButton>
              <PlayfulButton
                variant="secondary"
                size="md"
                reducedMotion={reducedMotion}
                onClick={() => handleLoadSampleTemplate('docx')}
                icon={<FileText className="w-4 h-4 text-[#397BFF]" />}
              >
                Try Sample Word (.docx)
              </PlayfulButton>
              <PlayfulButton
                variant="secondary"
                size="md"
                reducedMotion={reducedMotion}
                onClick={() => handleLoadSampleTemplate('xlsx')}
                icon={<FileSpreadsheet className="w-4 h-4 text-[#148F6C]" />}
              >
                Try Sample Excel (.xlsx)
              </PlayfulButton>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs text-[#74718B]">
              <button
                type="button"
                onClick={() => handleDownloadSampleFile('docx')}
                className="inline-flex items-center gap-1 hover:text-[#7048F8] underline cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Download sample .docx</span>
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleDownloadSampleFile('xlsx')}
                className="inline-flex items-center gap-1 hover:text-[#7048F8] underline cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Download sample .xlsx</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};
