import React, { useEffect, useState } from 'react';
import { Check, Download, FileSpreadsheet } from 'lucide-react';
import {
  extractPreviewContent,
  type DocumentPreviewData,
} from '../utils/documentEngine.ts';
import type { TemplateField } from '../types/doczi.ts';
import { soundManager } from '../utils/soundManager.ts';

interface ExcelPreviewPanelProps {
  fileName: string;
  templateName: string;
  fileBase64?: string;
  sourceTemplateBase64?: string;
  fields?: TemplateField[];
  values?: Record<string, string>;
  onDownloadXlsx: () => void;
}

/**
 * Displays completed Excel (.xlsx) workbook summary & sheet data preview
 * without ever routing XLSX files through docx-preview or paid third-party APIs.
 */
export const ExcelPreviewPanel: React.FC<ExcelPreviewPanelProps> = ({
  fileName,
  templateName,
  sourceTemplateBase64,
  fields,
  values,
  onDownloadXlsx,
}) => {
  const [sheetPreview, setSheetPreview] = useState<DocumentPreviewData | null>(
    null
  );
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadSheetSummary() {
      if (!sourceTemplateBase64 || !fields || !values) {
        setSheetPreview(null);
        return;
      }
      try {
        const preview = await extractPreviewContent(
          'xlsx',
          sourceTemplateBase64,
          fields,
          values
        );
        if (!cancelled && preview.fileType === 'xlsx') {
          setSheetPreview(preview);
          setActiveSheetIdx(0);
        }
      } catch {
        if (!cancelled) setSheetPreview(null);
      }
    }
    loadSheetSummary();
    return () => {
      cancelled = true;
    };
  }, [sourceTemplateBase64, fields, values]);

  const sheets = sheetPreview?.sheets || [];
  const activeSheet = sheets[activeSheetIdx];

  return (
    <div
      data-testid="excel-preview-panel"
      className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-[#F5F4FB] p-5 sm:p-8"
    >
      <div className="max-w-4xl w-full mx-auto space-y-6">
        {/* Completion Card */}
        <div className="rounded-2xl bg-white border border-[#1D1645]/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#28CFA1]/18 text-[#148F6C] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <h4 className="font-extrabold text-base sm:text-lg text-[#1D1645] truncate">
                  Excel Workbook Ready
                </h4>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#148F6C]">
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Generated</span>
                </span>
              </div>
              <p className="text-xs font-mono text-[#6B6785] truncate">
                {fileName}
              </p>
              <p className="text-xs text-[#6B6785] leading-relaxed">
                Your completed <strong>{templateName}</strong> spreadsheet has
                been generated with all original worksheets, cell formatting,
                and Excel formulas preserved. Download the .xlsx file to open it
                in Microsoft Excel.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="excel-panel-download-btn"
            onClick={() => {
              soundManager.play('download');
              onDownloadXlsx();
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#28CFA1] hover:bg-[#22B88E] text-[#0D3B2E] text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download XLSX</span>
          </button>
        </div>

        {/* Clean Read-Only Data & Formula Summary Table when Extracted */}
        {sheets.length > 0 && activeSheet && (
          <div className="rounded-2xl bg-white border border-[#1D1645]/10 overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-[#1D1645]/10 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h5 className="font-extrabold text-sm text-[#1D1645]">
                  Worksheet Data &amp; Formula Summary
                </h5>
                <p className="text-xs text-[#6B6785]">
                  Quick cell check — open the downloaded .xlsx in Microsoft
                  Excel for full styling, charts, and calculated totals.
                </p>
              </div>

              {sheets.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {sheets.map((sh, idx) => (
                    <button
                      key={sh.name}
                      type="button"
                      onClick={() => {
                        soundManager.play('select');
                        setActiveSheetIdx(idx);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        activeSheetIdx === idx
                          ? 'bg-[#7048F8] text-white'
                          : 'bg-[#F7F6FF] text-[#6B6785] hover:text-[#1D1645]'
                      }`}
                    >
                      {sh.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <tbody>
                  {activeSheet.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className={
                        rIdx === 0
                          ? 'bg-[#F7F6FF] font-bold text-[#1D1645]'
                          : 'border-t border-[#1D1645]/8 text-[#1D1645]'
                      }
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-3.5 py-2.5 border-r last:border-r-0 border-[#1D1645]/8 tabular-nums"
                        >
                          {cell.isFormula ? (
                            <span className="text-[#148F6C] font-bold">
                              {cell.formula}
                            </span>
                          ) : (
                            cell.value
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
