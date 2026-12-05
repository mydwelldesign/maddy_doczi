import JSZip from 'jszip';
import type {
  BatchDocumentResult,
  CombinedTemplateField,
  CurrencyCode,
  DocumentTemplate,
  DropdownFieldLink,
  FieldConflictInfo,
  FieldDataType,
  FieldTemplateUsage,
  GenerationBatchSummary,
  ImageValuePayload,
  OrganizationMemberRecord,
  OrganizationRecord,
  TemplateField,
} from '../types/doczi.ts';

export interface ExtractionResult {
  fileType: 'docx' | 'xlsx';
  placeholderCount: number;
  fields: TemplateField[];
  warnings: string[];
  sheetNames?: string[];
  hasTables?: boolean;
  hasHeadersFooters?: boolean;
}

export interface DocumentPreviewData {
  fileType: 'docx' | 'xlsx';
  headerText?: string;
  paragraphs: string[];
  tables: string[][][];
  footerText?: string;
  sheets?: {
    name: string;
    hidden: boolean;
    rows: { cellRef: string; value: string; isFormula: boolean; formula?: string; merged?: boolean }[][];
  }[];
}

const PLACEHOLDER_REGEX = /\{\{\s*([a-zA-Z0-9_.\-]+)\s*\}\}/g;

export function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function unescapeXml(escaped: string): string {
  return escaped
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

/**
 * Converts a snake_case or camelCase placeholder key into a clean human-readable label.
 * Example: "company_name" -> "Company Name", "plot_area" -> "Plot Area"
 */
export function formatPlaceholderLabel(key: string): string {
  const cleaned = key
    .replace(/[._\-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  if (!cleaned) return key;
  return cleaned
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === 'id') return 'ID';
      if (lower === 'na') return 'NA';
      if (lower === 'vat') return 'VAT';
      if (lower === 'sqm') return 'Sq.m';
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Converts base64 or Data URL to Uint8Array in both Browser and Node.js environments.
 */
export function base64ToUint8Array(input: string): Uint8Array {
  const pureBase64 = input.includes(',') ? input.split(',')[1] : input;
  const binary = atob(pureBase64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Calculates Greatest Common Divisor for aspect ratio reduction.
 */
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Calculates a clean aspect ratio string (e.g. "4:3", "16:9", "1:1", or "1.33:1").
 */
export function calculateAspectRatioString(width: number, height: number): string {
  if (!width || !height) return '1:1';
  const w = Math.round(width);
  const h = Math.round(height);
  const div = gcd(w, h);
  const simW = w / div;
  const simH = h / div;
  if (simW <= 24 && simH <= 24) {
    return `${simW}:${simH}`;
  }
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.02) return '16:9';
  if (Math.abs(ratio - 4 / 3) < 0.02) return '4:3';
  if (Math.abs(ratio - 3 / 2) < 0.02) return '3:2';
  if (Math.abs(ratio - 1) < 0.02) return '1:1';
  return `${ratio.toFixed(2)}:1`;
}

/**
 * Formats a currency value with proper currency symbols and grouping.
 * For INR, applies the Indian numbering system: last 3 digits, then groups of 2 digits (e.g. ₹12,50,000.50).
 */
export function formatCurrencyValue(
  raw: number | string,
  currencyCode: CurrencyCode = 'INR',
  precision = 2,
  allowNegative = false
): string {
  if (raw === undefined || raw === null || raw === '') return '';
  const cleaned = String(raw).replace(/[^0-9.\-]/g, '').trim();
  if (!cleaned) return '';
  let num = Number(cleaned);
  if (Number.isNaN(num)) return String(raw);
  if (!allowNegative && num < 0) {
    num = Math.abs(num);
  }

  const symbolMap: Record<CurrencyCode, string> = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
  };
  const symbol = symbolMap[currencyCode] || '₹';

  const isNeg = num < 0;
  const absNum = Math.abs(num);
  const fixed = absNum.toFixed(precision);
  const [intPart, decPart] = fixed.split('.');

  let formattedInt = '';
  if (currencyCode === 'INR') {
    // Indian numbering format: 3 digits from right, then groups of 2 digits
    if (intPart.length <= 3) {
      formattedInt = intPart;
    } else {
      const last3 = intPart.slice(-3);
      const rest = intPart.slice(0, -3);
      const pairs: string[] = [];
      let rem = rest;
      while (rem.length > 2) {
        pairs.unshift(rem.slice(-2));
        rem = rem.slice(0, -2);
      }
      if (rem.length > 0) {
        pairs.unshift(rem);
      }
      formattedInt = `${pairs.join(',')},${last3}`;
    }
  } else {
    // Standard thousands separator (group of 3 digits)
    formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const decStr = precision > 0 && decPart !== undefined ? `.${decPart}` : '';
  return `${isNeg ? '-' : ''}${symbol}${formattedInt}${decStr}`;
}

export interface ImageMetadataResult {
  originalWidth: number;
  originalHeight: number;
  aspectRatio: string;
  mimeType: 'image/png' | 'image/jpeg';
  dpi?: number;
  hasDpiMetadata: boolean;
  dpiSource: 'metadata' | 'fallback';
  physicalWidthInches?: number;
  physicalHeightInches?: number;
}

/**
 * Robustly parses JPG, JPEG, and PNG binary image data to detect dimensions, aspect ratio,
 * and EXIF / JFIF / pHYs DPI metadata. Validates file integrity and rejects unsupported formats.
 */
export function detectImageMetadata(
  data: Uint8Array | string,
  fallbackDpi = 96
): ImageMetadataResult {
  const bytes = typeof data === 'string' ? base64ToUint8Array(data) : data;

  if (!bytes || bytes.length < 8) {
    throw new Error('The uploaded file is empty or too small to be a valid image.');
  }

  // Detect PNG
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;

  // Detect JPEG
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  if (!isPng && !isJpeg) {
    throw new Error(
      'Unsupported or corrupted image file. Please upload a valid JPG, JPEG, or PNG image.'
    );
  }

  let width = 0;
  let height = 0;
  let dpiX: number | undefined;
  let dpiY: number | undefined;
  let hasDpiMetadata = false;

  if (isPng) {
    if (bytes.length < 24) {
      throw new Error('Corrupted PNG image: missing IHDR header.');
    }
    // IHDR width and height (bytes 16..23)
    width =
      (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
    height =
      (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];

    // Scan chunks for pHYs (physical pixel dimensions)
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      const chunkLen =
        (bytes[offset] << 24) |
        (bytes[offset + 1] << 16) |
        (bytes[offset + 2] << 8) |
        bytes[offset + 3];
      const chunkType = String.fromCharCode(
        bytes[offset + 4],
        bytes[offset + 5],
        bytes[offset + 6],
        bytes[offset + 7]
      );
      const dataOffset = offset + 8;
      if (chunkType === 'pHYs' && chunkLen >= 9 && dataOffset + 9 <= bytes.length) {
        const ppux =
          (bytes[dataOffset] << 24) |
          (bytes[dataOffset + 1] << 16) |
          (bytes[dataOffset + 2] << 8) |
          bytes[dataOffset + 3];
        const ppuy =
          (bytes[dataOffset + 4] << 24) |
          (bytes[dataOffset + 5] << 16) |
          (bytes[dataOffset + 6] << 8) |
          bytes[dataOffset + 7];
        const unit = bytes[dataOffset + 8];
        if (unit === 1 && ppux > 0 && ppuy > 0) {
          // 1 meter = 0.0254 inches
          dpiX = Math.round(ppux * 0.0254);
          dpiY = Math.round(ppuy * 0.0254);
          hasDpiMetadata = true;
        }
      }
      offset += 12 + chunkLen;
    }
  } else {
    // JPEG Parsing
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = bytes[offset + 1];
      if (marker === 0xd9 || marker === 0xda) {
        break; // End of image or start of scan
      }
      if (marker === 0x00 || marker === 0xff) {
        offset++;
        continue;
      }
      const markerLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
      const dataOffset = offset + 4;

      // APP0 (JFIF)
      if (marker === 0xe0 && markerLen >= 14 && dataOffset + 10 <= bytes.length) {
        const jfifTag = String.fromCharCode(
          bytes[dataOffset],
          bytes[dataOffset + 1],
          bytes[dataOffset + 2],
          bytes[dataOffset + 3],
          bytes[dataOffset + 4]
        );
        if (jfifTag.startsWith('JFIF')) {
          const units = bytes[dataOffset + 7]; // 1 = DPI, 2 = DPCM
          const xDens = (bytes[dataOffset + 8] << 8) | bytes[dataOffset + 9];
          const yDens = (bytes[dataOffset + 10] << 8) | bytes[dataOffset + 11];
          if (units === 1 && xDens > 0) {
            dpiX = xDens;
            dpiY = yDens || xDens;
            hasDpiMetadata = true;
          } else if (units === 2 && xDens > 0) {
            dpiX = Math.round(xDens * 2.54);
            dpiY = Math.round((yDens || xDens) * 2.54);
            hasDpiMetadata = true;
          }
        }
      }

      // APP1 (Exif)
      if (marker === 0xe1 && markerLen >= 14 && dataOffset + 14 <= bytes.length) {
        const exifTag = String.fromCharCode(
          bytes[dataOffset],
          bytes[dataOffset + 1],
          bytes[dataOffset + 2],
          bytes[dataOffset + 3]
        );
        if (exifTag === 'Exif') {
          const tiffOffset = dataOffset + 6;
          if (tiffOffset + 8 <= bytes.length) {
            const isLittle = bytes[tiffOffset] === 0x49 && bytes[tiffOffset + 1] === 0x49; // 'II'
            const isBig = bytes[tiffOffset] === 0x4d && bytes[tiffOffset + 1] === 0x4d; // 'MM'
            if (isLittle || isBig) {
              const readU16 = (pos: number) =>
                isLittle
                  ? bytes[pos] | (bytes[pos + 1] << 8)
                  : (bytes[pos] << 8) | bytes[pos + 1];
              const readU32 = (pos: number) =>
                isLittle
                  ? (bytes[pos] |
                      (bytes[pos + 1] << 8) |
                      (bytes[pos + 2] << 16) |
                      (bytes[pos + 3] << 24)) >>>
                    0
                  : ((bytes[pos] << 24) |
                      (bytes[pos + 1] << 16) |
                      (bytes[pos + 2] << 8) |
                      bytes[pos + 3]) >>>
                    0;

              const firstIfdOffset = readU32(tiffOffset + 4);
              const ifdPos = tiffOffset + firstIfdOffset;
              if (firstIfdOffset >= 8 && ifdPos + 2 < bytes.length) {
                const entriesCount = readU16(ifdPos);
                let unit = 2; // default inches
                let xRes = 0;
                let yRes = 0;
                for (let e = 0; e < entriesCount; e++) {
                  const entryPos = ifdPos + 2 + e * 12;
                  if (entryPos + 12 > bytes.length) break;
                  const tag = readU16(entryPos);
                  const valOffset = tiffOffset + readU32(entryPos + 8);
                  if (tag === 0x0128) {
                    unit = readU16(entryPos + 8);
                  } else if (tag === 0x011a && valOffset + 8 <= bytes.length) {
                    const num = readU32(valOffset);
                    const den = readU32(valOffset + 4);
                    if (den > 0) xRes = Math.round(num / den);
                  } else if (tag === 0x011b && valOffset + 8 <= bytes.length) {
                    const num = readU32(valOffset);
                    const den = readU32(valOffset + 4);
                    if (den > 0) yRes = Math.round(num / den);
                  }
                }
                if (xRes > 0) {
                  if (unit === 2) {
                    dpiX = xRes;
                    dpiY = yRes || xRes;
                    hasDpiMetadata = true;
                  } else if (unit === 3) {
                    dpiX = Math.round(xRes * 2.54);
                    dpiY = Math.round((yRes || xRes) * 2.54);
                    hasDpiMetadata = true;
                  }
                }
              }
            }
          }
        }
      }

      // SOF (Start of Frame)
      const isSof =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isSof && markerLen >= 7 && dataOffset + 5 <= bytes.length) {
        height = (bytes[dataOffset + 1] << 8) | bytes[dataOffset + 2];
        width = (bytes[dataOffset + 3] << 8) | bytes[dataOffset + 4];
      }

      offset += 2 + markerLen;
    }
  }

  if (width <= 0 || height <= 0) {
    throw new Error('Unable to extract image dimensions. The image file appears corrupted.');
  }

  const aspectRatio = calculateAspectRatioString(width, height);
  const effectiveDpi = hasDpiMetadata && dpiX && dpiX > 0 ? dpiX : fallbackDpi;

  const physicalWidthInches = hasDpiMetadata && dpiX && dpiX > 0
    ? Number((width / dpiX).toFixed(3))
    : undefined;
  const physicalHeightInches = hasDpiMetadata && dpiY && dpiY > 0
    ? Number((height / dpiY).toFixed(3))
    : physicalWidthInches;

  return {
    originalWidth: width,
    originalHeight: height,
    aspectRatio,
    mimeType: isPng ? 'image/png' : 'image/jpeg',
    dpi: effectiveDpi,
    hasDpiMetadata,
    dpiSource: hasDpiMetadata ? 'metadata' : 'fallback',
    physicalWidthInches,
    physicalHeightInches,
  };
}

/**
 * Calculates initial document insertion dimensions in inches, fitting proportionally
 * within default bounds (e.g. 5.5in max width, 4.0in max height) using fallback 96 DPI.
 */
export function calculateDefaultInsertionDimensions(
  origW: number,
  origH: number,
  maxWInches = 5.5,
  maxHInches = 4.0,
  fallbackDpi = 96
): { widthInches: number; heightInches: number } {
  const naturalW = origW / fallbackDpi;
  const naturalH = origH / fallbackDpi;
  const scale = Math.min(1, maxWInches / naturalW, maxHInches / naturalH);
  const w = Math.round(naturalW * scale * 100) / 100;
  const h = Math.round(naturalH * scale * 100) / 100;
  return {
    widthInches: Math.max(0.5, w),
    heightInches: Math.max(0.5, h),
  };
}

/**
 * Converts dimensions between inches and pixels at standard 96 DPI.
 */
export function convertDimensionUnit(
  val: number,
  from: 'in' | 'px',
  to: 'in' | 'px',
  dpi = 96
): number {
  if (from === to) return val;
  if (from === 'in' && to === 'px') {
    return Math.round(val * dpi * 100) / 100;
  }
  // px to in
  return Math.round((val / dpi) * 100) / 100;
}

/**
 * Converts a cell coordinate like "B7" to 0-indexed column and row numbers.
 */
export function cellRefToColRow(cellRef: string): { col: number; row: number } {
  const match = /^([A-Z]+)(\d+)$/.exec(cellRef);
  if (!match) return { col: 0, row: 0 };
  const letters = match[1];
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return {
    col: col - 1,
    row: parseInt(match[2], 10) - 1,
  };
}

/**
 * Returns the user's current local date formatted as DD/MM/YYYY.
 */
export function getCurrentLocalDateDdMmYyyy(now: Date = new Date()): string {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  return `${day}/${month}/${year}`;
}

/**
 * Returns the user's current local year formatted as YYYY.
 */
export function getCurrentLocalYearYyyy(now: Date = new Date()): string {
  return String(now.getFullYear());
}

/**
 * Converts an ISO date (YYYY-MM-DD) to DD/MM/YYYY while leaving DD/MM/YYYY or partial user edits intact.
 */
export function normalizeDateToDdMmYyyy(raw: string): string {
  const trimmed = (raw ?? '').trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const dashMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
  if (dashMatch) {
    return `${dashMatch[1]}/${dashMatch[2]}/${dashMatch[3]}`;
  }
  return raw;
}

/**
 * Converts a valid DD/MM/YYYY string into YYYY-MM-DD for native date picker synchronization.
 */
export function convertDdMmYyyyToIso(raw: string): string {
  const trimmed = (raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Smart detection for whether a key or label represents a Year (YYYY) field.
 */
export function isYearSemanticKey(keyOrLabel: string): boolean {
  const lower = keyOrLabel.toLowerCase().trim();
  if (!lower || lower.includes('years')) return false;
  return (
    lower === 'year' ||
    lower === 'yr' ||
    lower.endsWith('_year') ||
    lower.startsWith('year_') ||
    lower.endsWith(' year') ||
    lower.startsWith('year ') ||
    lower.includes('current_year') ||
    lower.includes('fiscal_year') ||
    lower.includes('financial_year') ||
    lower.includes('tax_year') ||
    lower.includes('assessment_year') ||
    lower.includes('academic_year') ||
    lower.includes('report_year') ||
    lower.includes('birth_year') ||
    lower.includes('completion_year') ||
    lower.includes('manufacturing_year') ||
    lower.includes('joining_year')
  );
}

/**
 * Smart detection for whether a key or label represents a Date (DD/MM/YYYY) field.
 */
export function isDateSemanticKey(keyOrLabel: string): boolean {
  const lower = keyOrLabel.toLowerCase().trim();
  if (!lower || isYearSemanticKey(lower)) return false;
  return (
    lower.includes('date') ||
    lower === 'today' ||
    lower === 'dated' ||
    lower.endsWith('_on') ||
    lower.endsWith('_at') ||
    lower.includes('deadline') ||
    lower.includes('expiry') ||
    lower.includes('dob') ||
    lower.includes('schedule')
  );
}

/**
 * Determines whether a TemplateField should be treated as a Year field.
 */
export function isYearField(
  field: Pick<TemplateField, 'key' | 'label' | 'type'>
): boolean {
  if (field.type === 'year') return true;
  if (field.type === 'number' || field.type === 'short_text') {
    return isYearSemanticKey(field.key) || isYearSemanticKey(field.label);
  }
  return false;
}

/**
 * Determines whether a TemplateField should be treated as a Date field.
 */
export function isDateField(
  field: Pick<TemplateField, 'key' | 'label' | 'type'>
): boolean {
  if (field.type === 'date') return true;
  if (field.type === 'short_text') {
    return isDateSemanticKey(field.key) || isDateSemanticKey(field.label);
  }
  return false;
}

/**
 * Computes the automatic default value for a field without overwriting admin-configured defaults.
 * - Administrator-configured `field.defaultValue` takes highest priority.
 * - Date fields default to today's local date in DD/MM/YYYY.
 * - Year fields default to the user's current local year in YYYY.
 */
export function getAutomaticDefaultForField(
  field: TemplateField,
  now: Date = new Date()
): string | undefined {
  if (field.defaultValue !== undefined && field.defaultValue.trim() !== '') {
    return isDateField(field)
      ? normalizeDateToDdMmYyyy(field.defaultValue.trim())
      : field.defaultValue.trim();
  }
  if (isYearField(field)) {
    return getCurrentLocalYearYyyy(now);
  }
  if (isDateField(field)) {
    return getCurrentLocalDateDdMmYyyy(now);
  }
  return undefined;
}

/**
 * Non-destructively populates automatic local Date (DD/MM/YYYY) and Year (YYYY) defaults
 * for fields that do not yet have an entry in `existingValues`.
 * Never overwrites previously saved values or manually edited values (even if cleared by the user).
 */
export function applyAutomaticDateAndYearDefaults(
  fields: TemplateField[],
  existingValues: Record<string, string>,
  now: Date = new Date()
): Record<string, string> {
  let changed = false;
  const next: Record<string, string> = { ...existingValues };

  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(next, field.key)) {
      // Normalize legacy ISO YYYY-MM-DD date strings to DD/MM/YYYY without losing the user's chosen date
      if (isDateField(field) && /^\d{4}-\d{2}-\d{2}$/.test(next[field.key])) {
        const normalized = normalizeDateToDdMmYyyy(next[field.key]);
        if (normalized !== next[field.key]) {
          next[field.key] = normalized;
          changed = true;
        }
      }
      continue;
    }

    const defaultVal = getAutomaticDefaultForField(field, now);
    if (defaultVal !== undefined) {
      next[field.key] = defaultVal;
      changed = true;
    }
  }

  return changed ? next : existingValues;
}

/**
 * Suggests the best-fit Doczi input data type based on placeholder key semantics.
 */
export function suggestFieldType(key: string): {
  type: FieldDataType;
  options: string[];
  precision?: number;
  currencyCode?: CurrencyCode;
} {
  const lower = key.toLowerCase();

  // Image Upload patterns (logos, photos, signatures, headshots, site photos)
  if (
    lower.includes('logo') ||
    lower.includes('photo') ||
    lower.includes('signature') ||
    lower.includes('image') ||
    lower.includes('avatar') ||
    lower.includes('stamp') ||
    lower.includes('badge') ||
    lower.includes('headshot') ||
    lower.includes('site_photo') ||
    lower.includes('signature_image') ||
    lower.includes('company_logo') ||
    lower.includes('pic') ||
    lower.includes('picture') ||
    lower.includes('graphic')
  ) {
    return { type: 'image_upload', options: [] };
  }

  // Yes / No / NA patterns
  if (
    lower.startsWith('is_') ||
    lower.startsWith('has_') ||
    lower.includes('compliant') ||
    lower.includes('approved') ||
    lower.includes('verified') ||
    lower.includes('yes_no') ||
    lower.includes('applicable') ||
    lower.includes('safety_check')
  ) {
    return { type: 'yes_no_na', options: ['Yes', 'No', 'NA'] };
  }

  // Year patterns (must be checked before date/number patterns)
  if (isYearSemanticKey(lower)) {
    return { type: 'year', options: [], precision: 0 };
  }

  // Date patterns
  if (isDateSemanticKey(lower)) {
    return { type: 'date', options: [] };
  }

  // Currency patterns
  const isIdentifierNumber =
    lower.includes('plot_number') ||
    lower.includes('phone') ||
    lower.includes('mobile') ||
    lower.includes('tel') ||
    lower.includes('serial') ||
    lower.includes('license') ||
    lower.includes('invoice_number') ||
    lower.includes('ref_number') ||
    lower.includes('reference_number');

  if (
    !isIdentifierNumber &&
    (lower.includes('project_cost') ||
      lower.includes('invoice_amount') ||
      lower.includes('total_value') ||
      lower.includes('cost') ||
      lower.includes('price') ||
      lower.includes('salary') ||
      lower.includes('fee') ||
      lower.includes('budget') ||
      lower.includes('revenue') ||
      lower.includes('inr') ||
      lower.includes('usd') ||
      lower.includes('eur') ||
      lower.includes('gbp') ||
      lower.includes('valuation') ||
      lower.includes('deposit') ||
      lower.includes('payment') ||
      lower.includes('payout') ||
      lower.includes('fine') ||
      lower.includes('tax') ||
      lower.includes('vat_amount') ||
      lower.includes('grand_total') ||
      lower.includes('contract_amount'))
  ) {
    return {
      type: 'currency',
      options: [],
      precision: 2,
      currencyCode: 'INR',
    };
  }

  // Number patterns (measurements, quantities, counts, areas)
  if (
    !isIdentifierNumber &&
    (lower.includes('area') ||
      lower.includes('amount') ||
      lower.includes('total') ||
      lower.includes('count') ||
      lower.includes('qty') ||
      lower.includes('quantity') ||
      lower.includes('rate') ||
      lower.includes('score') ||
      lower.includes('weight') ||
      lower.includes('height') ||
      lower.includes('width'))
  ) {
    return { type: 'number', options: [], precision: 2 };
  }

  // Long text patterns
  if (
    lower.includes('remark') ||
    lower.includes('note') ||
    lower.includes('description') ||
    lower.includes('comment') ||
    lower.includes('summary') ||
    lower.includes('detail') ||
    lower.includes('finding') ||
    lower.includes('address') ||
    lower.includes('scope') ||
    lower.includes('clause')
  ) {
    return { type: 'long_text', options: [] };
  }

  // Dropdown patterns
  if (
    lower.includes('type') ||
    lower.includes('category') ||
    lower.includes('department') ||
    lower.includes('tier') ||
    lower.includes('priority') ||
    lower.includes('zone') ||
    lower.includes('status')
  ) {
    if (lower.includes('application_type')) {
      return {
        type: 'dropdown',
        options: ['New Commercial Permit', 'Annual Renewal', 'Site Expansion', 'Transfer of Lease'],
      };
    }
    if (lower.includes('zone')) {
      return {
        type: 'dropdown',
        options: ['Zone A - Commercial Core', 'Zone B - Light Industrial', 'Zone C - Mixed Use'],
      };
    }
    if (lower.includes('priority')) {
      return {
        type: 'dropdown',
        options: ['Standard', 'Priority', 'Urgent'],
      };
    }
    return {
      type: 'dropdown',
      options: ['Standard Option A', 'Option B', 'Option C'],
    };
  }

  return { type: 'short_text', options: [] };
}

/**
 * Stitches split <w:t> runs inside <w:p> paragraphs in DOCX XML so that placeholders
 * like {{company_name}} split across multiple <w:r> elements become contiguous inside a single <w:t>.
 */
export function stitchDocxXmlRuns(xml: string): string {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragraphXml) => {
    const wtRegex = /(<w:t(?:\s+[^>]*)?>)([\s\S]*?)(<\/w:t>)/g;
    const matches: {
      fullMatch: string;
      openTag: string;
      text: string;
      closeTag: string;
      index: number;
    }[] = [];

    let match: RegExpExecArray | null;
    while ((match = wtRegex.exec(paragraphXml)) !== null) {
      matches.push({
        fullMatch: match[0],
        openTag: match[1],
        text: unescapeXml(match[2]),
        closeTag: match[3],
        index: match.index,
      });
    }

    if (matches.length <= 1) {
      return paragraphXml;
    }

    const fullText = matches.map((m) => m.text).join('');
    if (!fullText.includes('{{') || !fullText.includes('}}')) {
      return paragraphXml;
    }

    // Map character positions to run indices
    const newTexts = matches.map((m) => m.text);
    let modified = false;

    // Loop to merge any placeholder spanning across multiple <w:t> nodes
    let searchStart = 0;
    while (true) {
      const currentCombined = newTexts.join('');
      const openIdx = currentCombined.indexOf('{{', searchStart);
      if (openIdx === -1) break;
      const closeIdx = currentCombined.indexOf('}}', openIdx + 2);
      if (closeIdx === -1) break;

      const endIdx = closeIdx + 2;

      // Locate which run owns openIdx and which run owns endIdx - 1
      let charCounter = 0;
      let startRun = -1;
      let startOffsetInRun = 0;
      let endRun = -1;
      let endOffsetInRun = 0;

      for (let i = 0; i < newTexts.length; i++) {
        const len = newTexts[i].length;
        if (startRun === -1 && openIdx >= charCounter && openIdx < charCounter + len) {
          startRun = i;
          startOffsetInRun = openIdx - charCounter;
        }
        if (endRun === -1 && endIdx - 1 >= charCounter && endIdx - 1 < charCounter + len) {
          endRun = i;
          endOffsetInRun = endIdx - charCounter;
        }
        charCounter += len;
      }

      if (startRun !== -1 && endRun !== -1 && startRun < endRun) {
        // Pull the entire placeholder into startRun
        const placeholderText = currentCombined.slice(openIdx, endIdx);
        const beforeInStart = newTexts[startRun].slice(0, startOffsetInRun);
        const afterInEnd = newTexts[endRun].slice(endOffsetInRun);

        newTexts[startRun] = beforeInStart + placeholderText;
        for (let r = startRun + 1; r < endRun; r++) {
          newTexts[r] = '';
        }
        newTexts[endRun] = afterInEnd;
        modified = true;
      }

      searchStart = openIdx + 2;
    }

    if (!modified) {
      return paragraphXml;
    }

    // Reconstruct paragraphXml by replacing each <w:t> match from right to left
    let updatedParagraph = paragraphXml;
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      const replacementText = escapeXml(newTexts[i]);
      const needsPreserveSpace =
        replacementText.startsWith(' ') || replacementText.endsWith(' ');
      const openTag =
        needsPreserveSpace && !m.openTag.includes('xml:space')
          ? '<w:t xml:space="preserve">'
          : m.openTag;
      const replacementNode = `${openTag}${replacementText}${m.closeTag}`;
      updatedParagraph =
        updatedParagraph.slice(0, m.index) +
        replacementNode +
        updatedParagraph.slice(m.index + m.fullMatch.length);
    }

    return updatedParagraph;
  });
}

/**
 * Extracts all unique {{placeholder}} keys in order of appearance from plain text.
 */
export function extractPlaceholdersFromText(text: string): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(PLACEHOLDER_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const key = match[1].trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

/**
 * Formats a user-entered value according to the field's configured data type.
 */
export function formatValueForDocument(field: TemplateField, rawValue: string): string {
  const trimmed = (rawValue ?? '').trim();
  if (!trimmed) return '';

  if (field.type === 'currency') {
    return formatCurrencyValue(
      trimmed,
      field.currencyCode || 'INR',
      field.precision ?? 2,
      field.allowNegative ?? false
    );
  }

  if (field.type === 'image_upload') {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && (parsed.fileName || parsed.insertWidth)) {
        return `[Image: ${parsed.fileName || field.label} (${parsed.insertWidth} × ${parsed.insertHeight} ${parsed.unit || 'in'})]`;
      }
    } catch {}
    return trimmed ? `[Image: ${field.label}]` : '';
  }

  if (field.type === 'date') {
    // Convert YYYY-MM-DD to DD/MM/YYYY if ISO date is provided
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoMatch) {
      return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    return trimmed;
  }

  if (field.type === 'year') {
    return trimmed;
  }

  if (field.type === 'number') {
    const num = Number(trimmed.replace(/,/g, ''));
    if (!Number.isNaN(num) && typeof field.precision === 'number') {
      return num.toFixed(field.precision);
    }
    return trimmed;
  }

  return trimmed;
}

/**
 * Returns the effective selectable options for a dropdown field.
/**
 * Resolves automatic selection of linked dropdown fields within the same form.
 *
 * When a source dropdown changes:
 * - For each linked target dropdown, looks up the mapped target option for the newly selected source option.
 * - If a valid mapped target option exists in the target dropdown's options, selects it automatically.
 * - If the newly selected source option has no mapping (or the source is cleared), clears the target
 *   dropdown to '' so previous details do not carry over.
 * - Linked target dropdowns remain freely editable: changing a target dropdown directly only updates
 *   that field (unless that target itself defines outgoing dropdownLinks), and never mutates saved mappings.
 * - Cycle-safe via a visited set so circular links can never loop infinitely.
 */
export function resolveDropdownLinksAutoFill(
  changedFieldKey: string,
  newValue: string,
  fields: TemplateField[],
  currentValues: Record<string, string>
): {
  updatedValues: Record<string, string>;
  autoFilledKeys: string[];
  clearedKeys: string[];
  sourceLabel?: string;
} {
  const updatedValues: Record<string, string> = {
    ...currentValues,
    [changedFieldKey]: newValue,
  };

  const fieldsByKey = new Map<string, TemplateField>();
  for (const f of fields) {
    fieldsByKey.set(f.key, f);
  }

  const rootField = fieldsByKey.get(changedFieldKey);
  if (
    !rootField ||
    rootField.type !== 'dropdown' ||
    !rootField.dropdownLinks ||
    rootField.dropdownLinks.length === 0
  ) {
    return { updatedValues, autoFilledKeys: [], clearedKeys: [] };
  }

  const autoFilledKeys: string[] = [];
  const clearedKeys: string[] = [];
  const visitedSources = new Set<string>([changedFieldKey]);
  const queue: { fieldKey: string; value: string }[] = [
    { fieldKey: changedFieldKey, value: newValue },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const sourceField = fieldsByKey.get(current.fieldKey);
    if (
      !sourceField ||
      sourceField.type !== 'dropdown' ||
      !sourceField.dropdownLinks?.length
    ) {
      continue;
    }

    const rawSourceVal = current.value ?? '';
    const trimmedSourceVal = rawSourceVal.trim();

    for (const link of sourceField.dropdownLinks) {
      const targetKey = link.targetFieldKey;
      if (!targetKey || targetKey === sourceField.key) continue;

      const targetField = fieldsByKey.get(targetKey);
      if (!targetField || targetField.type !== 'dropdown') continue;

      let mappedTargetVal = '';
      if (trimmedSourceVal && link.optionMap) {
        // Exact match first, then trimmed key fallback
        let rawMapped = link.optionMap[rawSourceVal];
        if (rawMapped === undefined) {
          const matchingKey = Object.keys(link.optionMap).find(
            (k) => k.trim() === trimmedSourceVal
          );
          if (matchingKey !== undefined) {
            rawMapped = link.optionMap[matchingKey];
          }
        }

        const candidate = (rawMapped ?? '').trim();
        if (candidate) {
          const validTargetOption = (targetField.options || []).find(
            (opt) => opt.trim() === candidate
          );
          if (validTargetOption !== undefined) {
            mappedTargetVal = validTargetOption;
          }
        }
      }

      const prevTargetVal = (updatedValues[targetKey] ?? '').trim();
      updatedValues[targetKey] = mappedTargetVal;

      if (mappedTargetVal) {
        if (!autoFilledKeys.includes(targetKey)) {
          autoFilledKeys.push(targetKey);
        }
      } else if (prevTargetVal) {
        if (!clearedKeys.includes(targetKey)) {
          clearedKeys.push(targetKey);
        }
      }

      // Safely propagate if the target dropdown itself links to downstream dropdowns
      if (
        !visitedSources.has(targetKey) &&
        targetField.dropdownLinks &&
        targetField.dropdownLinks.length > 0
      ) {
        visitedSources.add(targetKey);
        queue.push({ fieldKey: targetKey, value: mappedTargetVal });
      }
    }
  }

  return {
    updatedValues,
    autoFilledKeys,
    clearedKeys,
    sourceLabel: rootField.label,
  };
}

/**
 * Keeps saved dropdownLinks synchronized whenever an option text is edited
 * on either a source dropdown or a linked target dropdown.
 */
export function syncDropdownLinksOnOptionRename(
  fields: TemplateField[],
  changedFieldKey: string,
  oldOption: string,
  newOption: string
): TemplateField[] {
  if (oldOption === newOption) return fields;
  return fields.map((f) => {
    if (!f.dropdownLinks || f.dropdownLinks.length === 0) return f;

    let changed = false;
    const nextLinks = f.dropdownLinks.map((link) => {
      // Case A: this field is the source whose option was renamed
      if (f.key === changedFieldKey && Object.prototype.hasOwnProperty.call(link.optionMap, oldOption)) {
        changed = true;
        const nextMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(link.optionMap)) {
          if (k === oldOption) {
            if (newOption.trim()) {
              nextMap[newOption] = v;
            }
          } else {
            nextMap[k] = v;
          }
        }
        return { ...link, optionMap: nextMap };
      }

      // Case B: another source field links to changedFieldKey as its target
      if (link.targetFieldKey === changedFieldKey) {
        let mapChanged = false;
        const nextMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(link.optionMap)) {
          if (v === oldOption) {
            mapChanged = true;
            if (newOption.trim()) {
              nextMap[k] = newOption;
            }
          } else {
            nextMap[k] = v;
          }
        }
        if (mapChanged) {
          changed = true;
          return { ...link, optionMap: nextMap };
        }
      }

      return link;
    });

    return changed ? { ...f, dropdownLinks: nextLinks } : f;
  });
}

/**
 * Cleans up saved dropdownLinks when an option is deleted from a source or target dropdown.
 */
export function syncDropdownLinksOnOptionDelete(
  fields: TemplateField[],
  changedFieldKey: string,
  deletedOption: string
): TemplateField[] {
  return fields.map((f) => {
    if (!f.dropdownLinks || f.dropdownLinks.length === 0) return f;

    let changed = false;
    const nextLinks = f.dropdownLinks.map((link) => {
      if (f.key === changedFieldKey && Object.prototype.hasOwnProperty.call(link.optionMap, deletedOption)) {
        changed = true;
        const nextMap = { ...link.optionMap };
        delete nextMap[deletedOption];
        return { ...link, optionMap: nextMap };
      }

      if (link.targetFieldKey === changedFieldKey) {
        let mapChanged = false;
        const nextMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(link.optionMap)) {
          if (v === deletedOption) {
            mapChanged = true;
          } else {
            nextMap[k] = v;
          }
        }
        if (mapChanged) {
          changed = true;
          return { ...link, optionMap: nextMap };
        }
      }

      return link;
    });

    return changed ? { ...f, dropdownLinks: nextLinks } : f;
  });
}

/**
 * Removes outgoing and incoming dropdownLinks if a field's type is changed away from 'dropdown'.
 */
export function syncDropdownLinksOnTypeChange(
  fields: TemplateField[],
  changedFieldKey: string,
  nextType: FieldDataType
): TemplateField[] {
  if (nextType === 'dropdown') return fields;
  return fields.map((f) => {
    if (f.key === changedFieldKey && f.dropdownLinks?.length) {
      return { ...f, dropdownLinks: undefined };
    }
    if (f.dropdownLinks?.some((l) => l.targetFieldKey === changedFieldKey)) {
      const remaining = f.dropdownLinks.filter((l) => l.targetFieldKey !== changedFieldKey);
      return {
        ...f,
        dropdownLinks: remaining.length > 0 ? remaining : undefined,
      };
    }
    return f;
  });
}

/**
 * Validates form values against template field definitions before document generation.
 */
export function validateFormValues(
  fields: TemplateField[],
  values: Record<string, string>
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  for (const field of fields) {
    const raw = (values[field.key] ?? '').trim();
    if (field.required && !raw) {
      errors[field.key] =
        field.type === 'image_upload'
          ? `Please upload an image for ${field.label}.`
          : `Please enter a value for ${field.label}.`;
      continue;
    }
    if (!raw) continue;

    if (field.type === 'currency') {
      const cleaned = raw.replace(/[^0-9.\-]/g, '');
      const num = Number(cleaned);
      if (Number.isNaN(num) || cleaned === '') {
        errors[field.key] = `${field.label} must be a valid currency amount.`;
      } else if (!field.allowNegative && num < 0) {
        errors[field.key] = `${field.label} cannot be negative.`;
      }
    } else if (field.type === 'image_upload') {
      try {
        const payload = JSON.parse(raw);
        if (!payload.base64 || !payload.originalWidth) {
          errors[field.key] = `Please upload a valid image file for ${field.label}.`;
        }
      } catch {
        errors[field.key] = `Invalid image data for ${field.label}.`;
      }
    } else if (field.type === 'number') {
      const normalized = raw.replace(/,/g, '');
      if (Number.isNaN(Number(normalized))) {
        errors[field.key] = `${field.label} must be a valid number.`;
      }
    } else if (field.type === 'year') {
      if (!/^\d{4}$/.test(raw)) {
        errors[field.key] = `${field.label} must be a valid 4-digit year (YYYY).`;
      }
    } else if (field.type === 'date') {
      const isIso = /^\d{4}-\d{2}-\d{2}$/.test(raw);
      const ddMmMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
      let validCalendarDate = false;
      if (ddMmMatch) {
        const d = parseInt(ddMmMatch[1], 10);
        const m = parseInt(ddMmMatch[2], 10);
        const y = parseInt(ddMmMatch[3], 10);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1000 && y <= 9999) {
          validCalendarDate = true;
        }
      } else if (isIso) {
        validCalendarDate = true;
      }
      if (!validCalendarDate) {
        errors[field.key] = `${field.label} must be a valid date (DD/MM/YYYY).`;
      }
    } else if (field.type === 'dropdown') {
      const allowedOptions = (field.options || []).map((o) => o.trim()).filter(Boolean);
      if (allowedOptions.length > 0 && !allowedOptions.includes(raw)) {
        errors[field.key] = `Please choose one of the configured options for ${field.label}.`;
      }
    } else if (field.type === 'yes_no_na') {
      if (!['Yes', 'No', 'NA'].includes(raw)) {
        errors[field.key] = `Please select Yes, No, or NA for ${field.label}.`;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Parses a real .docx or .xlsx file (passed as base64 or Uint8Array) and extracts all placeholders.
 */
export async function extractPlaceholdersFromFile(
  fileData: string | Uint8Array,
  fileType: 'docx' | 'xlsx'
): Promise<ExtractionResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(fileData, {
      base64: typeof fileData === 'string',
    });
  } catch {
    throw new Error(
      `This ${fileType.toUpperCase()} file appears to be damaged, encrypted, or password-protected. Please upload an unprotected ${fileType.toUpperCase()} template.`
    );
  }

  // Detect encrypted Office packages (EncryptedPackage + EncryptionInfo)
  if (zip.file('EncryptedPackage') || zip.file('EncryptionInfo')) {
    throw new Error(
      `This ${fileType.toUpperCase()} file is password-protected. Please remove password protection in Microsoft Office before uploading.`
    );
  }

  const orderedKeys: string[] = [];
  const keyLocations = new Map<string, Set<string>>();
  const warnings: string[] = [];

  const recordKey = (key: string, location: string) => {
    const cleanKey = key.trim();
    if (!cleanKey) return;
    if (!keyLocations.has(cleanKey)) {
      keyLocations.set(cleanKey, new Set());
      orderedKeys.push(cleanKey);
    }
    keyLocations.get(cleanKey)!.add(location);
  };

  if (fileType === 'docx') {
    const mainDoc = zip.file('word/document.xml');
    if (!mainDoc) {
      throw new Error(
        'Invalid Word (.docx) file structure: word/document.xml was not found.'
      );
    }

    // Collect headers, main document, and footers in logical reading order
    const xmlPaths = Object.keys(zip.files)
      .filter((p) => /^word\/(header\d*|document|footer\d*)\.xml$/.test(p))
      .sort((a, b) => {
        const rank = (name: string) =>
          name.includes('header') ? 1 : name.includes('document') ? 2 : 3;
        return rank(a) - rank(b) || a.localeCompare(b);
      });

    let hasTables = false;
    let hasHeadersFooters = false;

    for (const xmlPath of xmlPaths) {
      const fileObj = zip.file(xmlPath);
      if (!fileObj) continue;
      const rawXml = await fileObj.async('string');
      const stitchedXml = stitchDocxXmlRuns(rawXml);

      if (xmlPath.includes('header') || xmlPath.includes('footer')) {
        hasHeadersFooters = true;
      }
      if (stitchedXml.includes('<w:tbl')) {
        hasTables = true;
      }

      const locationLabel = xmlPath.includes('header')
        ? 'Header'
        : xmlPath.includes('footer')
          ? 'Footer'
          : stitchedXml.includes('<w:tbl')
            ? 'Document Body & Tables'
            : 'Document Body';

      // Extract text from <w:t> nodes
      const wtRegex = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g;
      let wtMatch: RegExpExecArray | null;
      while ((wtMatch = wtRegex.exec(stitchedXml)) !== null) {
        const textContent = unescapeXml(wtMatch[1]);
        for (const key of extractPlaceholdersFromText(textContent)) {
          recordKey(key, locationLabel);
        }
      }
    }

    const fields: TemplateField[] = orderedKeys.map((key, idx) => {
      const suggestion = suggestFieldType(key);
      return {
        id: `field_${key}`,
        displayOrder: idx,
        key,
        label: formatPlaceholderLabel(key),
        type: suggestion.type,
        required: true,
        options: suggestion.options,
        precision: suggestion.precision,
        currencyCode: suggestion.currencyCode || (suggestion.type === 'currency' ? 'INR' : undefined),
        allowNegative: false,
        imageMaxFileSizeMb: 5,
        imageDefaultWidth: 4.0,
        imageDefaultHeight: 3.0,
        imageDefaultUnit: 'in',
        imageLockAspectRatio: true,
        imageFallbackDpi: 96,
        locations: Array.from(keyLocations.get(key) || ['Document']),
      };
    });

    if (fields.length === 0) {
      warnings.push(
        'No {{placeholders}} were detected in this Word template. Add tags like {{company_name}} in your document and upload again.'
      );
    }

    return {
      fileType: 'docx',
      placeholderCount: fields.length,
      fields,
      warnings,
      hasTables,
      hasHeadersFooters,
    };
  } else {
    // XLSX Extraction
    const workbookFile = zip.file('xl/workbook.xml');
    if (!workbookFile) {
      throw new Error(
        'Invalid Excel (.xlsx) file structure: xl/workbook.xml was not found.'
      );
    }

    const workbookXml = await workbookFile.async('string');
    const sheetMeta: { name: string; sheetIndex: number; hidden: boolean }[] = [];
    const sheetTagRegex = /<sheet\b([^>]*)\/?>/g;
    let sMatch: RegExpExecArray | null;
    let idx = 1;
    while ((sMatch = sheetTagRegex.exec(workbookXml)) !== null) {
      const attrs = sMatch[1];
      const nameMatch = /\bname="([^"]+)"/.exec(attrs);
      const stateMatch = /\bstate="([^"]+)"/.exec(attrs);
      sheetMeta.push({
        name: nameMatch ? unescapeXml(nameMatch[1]) : `Sheet${idx}`,
        sheetIndex: idx,
        hidden: stateMatch ? stateMatch[1] === 'hidden' || stateMatch[1] === 'veryHidden' : false,
      });
      idx++;
    }

    // Parse sharedStrings.xml if present
    const sharedStrings: string[] = [];
    const sharedStringsFile = zip.file('xl/sharedStrings.xml');
    if (sharedStringsFile) {
      const ssXml = await sharedStringsFile.async('string');
      const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
      let siMatch: RegExpExecArray | null;
      while ((siMatch = siRegex.exec(ssXml)) !== null) {
        const tRegex = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        let combined = '';
        while ((tMatch = tRegex.exec(siMatch[1])) !== null) {
          combined += unescapeXml(tMatch[1]);
        }
        sharedStrings.push(combined);
      }
    }

    // Scan each worksheet (including hidden sheets)
    const sheetFiles = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/.test(p))
      .sort((a, b) => {
        const numA = parseInt(a.match(/sheet(\d+)\.xml/)?.[1] || '1', 10);
        const numB = parseInt(b.match(/sheet(\d+)\.xml/)?.[1] || '1', 10);
        return numA - numB;
      });

    for (const sheetPath of sheetFiles) {
      const sheetNum = parseInt(sheetPath.match(/sheet(\d+)\.xml/)?.[1] || '1', 10);
      const meta = sheetMeta.find((m) => m.sheetIndex === sheetNum);
      const sheetName = meta
        ? `${meta.name}${meta.hidden ? ' (Hidden)' : ''}`
        : `Sheet${sheetNum}`;

      const sheetXml = await zip.file(sheetPath)!.async('string');
      const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(sheetXml)) !== null) {
        const cellAttrs = cellMatch[1];
        const cellInner = cellMatch[2];

        // Skip formula cells — formulas are never treated as editable placeholders
        if (/<f\b/.test(cellInner)) {
          continue;
        }

        const refMatch = /\br="([A-Z]+\d+)"/.exec(cellAttrs);
        const cellRef = refMatch ? refMatch[1] : 'Cell';
        const typeMatch = /\bt="([^"]+)"/.exec(cellAttrs);
        const cellType = typeMatch ? typeMatch[1] : '';

        let cellText = '';
        if (cellType === 's') {
          const vMatch = /<v>(\d+)<\/v>/.exec(cellInner);
          if (vMatch) {
            const ssIdx = parseInt(vMatch[1], 10);
            cellText = sharedStrings[ssIdx] || '';
          }
        } else if (cellType === 'inlineStr') {
          const tRegex = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
          let tMatch: RegExpExecArray | null;
          while ((tMatch = tRegex.exec(cellInner)) !== null) {
            cellText += unescapeXml(tMatch[1]);
          }
        } else {
          const vMatch = /<v>([\s\S]*?)<\/v>/.exec(cellInner);
          if (vMatch) {
            cellText = unescapeXml(vMatch[1]);
          }
        }

        if (cellText) {
          for (const key of extractPlaceholdersFromText(cellText)) {
            recordKey(key, `${sheetName}!${cellRef}`);
          }
        }
      }
    }

    const fields: TemplateField[] = orderedKeys.map((key, idx) => {
      const suggestion = suggestFieldType(key);
      return {
        id: `field_${key}`,
        displayOrder: idx,
        key,
        label: formatPlaceholderLabel(key),
        type: suggestion.type,
        required: true,
        options: suggestion.options,
        precision: suggestion.precision,
        currencyCode: suggestion.currencyCode || (suggestion.type === 'currency' ? 'INR' : undefined),
        allowNegative: false,
        imageMaxFileSizeMb: 5,
        imageDefaultWidth: 4.0,
        imageDefaultHeight: 3.0,
        imageDefaultUnit: 'in',
        imageLockAspectRatio: true,
        imageFallbackDpi: 96,
        locations: Array.from(keyLocations.get(key) || ['Sheet1']),
      };
    });

    if (fields.length === 0) {
      warnings.push(
        'No {{placeholders}} were detected in this Excel workbook. Add tags like {{company_name}} in any cell and upload again.'
      );
    }

    return {
      fileType: 'xlsx',
      placeholderCount: fields.length,
      fields,
      warnings,
      sheetNames: sheetMeta.map((s) => s.name),
    };
  }
}

/**
 * Replaces all {{placeholders}} in a .docx or .xlsx binary while preserving formatting,
 * tables, headers, footers, merged cells, and formulas. Returns a base64-encoded file.
 */
export async function generateCompletedDocumentBase64(
  templateBase64: string,
  fileType: 'docx' | 'xlsx',
  fields: TemplateField[],
  rawValues: Record<string, string>
): Promise<string> {
  const zip = await JSZip.loadAsync(templateBase64, { base64: true });

  // Map formatted values by placeholder key
  const formattedMap = new Map<string, string>();
  const imagePayloadMap = new Map<string, ImageValuePayload>();

  for (const field of fields) {
    if (field.type === 'image_upload') {
      const raw = rawValues[field.key];
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.base64 && parsed.originalWidth) {
            imagePayloadMap.set(field.key, parsed);
          }
        } catch {}
      }
    }
    formattedMap.set(field.key, formatValueForDocument(field, rawValues[field.key] ?? ''));
  }

  const replacePlaceholdersInPlainString = (input: string): string => {
    return input.replace(PLACEHOLDER_REGEX, (fullMatch, rawKey: string) => {
      const key = rawKey.trim();
      // If image payload exists and we are doing plain text fallback
      if (imagePayloadMap.has(key)) {
        return '';
      }
      if (formattedMap.has(key)) {
        return formattedMap.get(key)!;
      }
      if (Object.prototype.hasOwnProperty.call(rawValues, key)) {
        return rawValues[key] ?? '';
      }
      return fullMatch;
    });
  };

  // Helper to ensure Content Types includes image extensions
  const ensureImageContentTypes = async () => {
    const ctFile = zip.file('[Content_Types].xml');
    if (!ctFile) return;
    let ctXml = await ctFile.async('string');
    if (!ctXml.includes('Extension="png"')) {
      ctXml = ctXml.replace(
        '</Types>',
        '  <Default Extension="png" ContentType="image/png"/>\n</Types>'
      );
    }
    if (!ctXml.includes('Extension="jpeg"')) {
      ctXml = ctXml.replace(
        '</Types>',
        '  <Default Extension="jpeg" ContentType="image/jpeg"/>\n</Types>'
      );
    }
    if (!ctXml.includes('Extension="jpg"')) {
      ctXml = ctXml.replace(
        '</Types>',
        '  <Default Extension="jpg" ContentType="image/jpeg"/>\n</Types>'
      );
    }
    zip.file('[Content_Types].xml', ctXml);
  };

  if (fileType === 'docx') {
    await ensureImageContentTypes();

    // Prepare relationships and media for each image
    const relsFile = zip.file('word/_rels/document.xml.rels');
    let relsXml = relsFile ? await relsFile.async('string') : '';

    const imageEmbedMap = new Map<
      string,
      { rId: string; emuWidth: number; emuHeight: number; fileName: string; lockAspectRatio: boolean }
    >();

    let relIdCounter = 100;
    for (const [key, payload] of imagePayloadMap.entries()) {
      const isPng =
        payload.mimeType?.includes('png') ||
        payload.fileName?.toLowerCase().endsWith('.png');
      const ext = isPng ? 'png' : 'jpeg';
      const rId = `rIdDocziImg_${key}_${relIdCounter++}`;
      const mediaFileName = `image_${key}.${ext}`;
      const mediaPath = `word/media/${mediaFileName}`;

      const bytes = base64ToUint8Array(payload.base64);
      zip.file(mediaPath, bytes);

      // Add relationship to document.xml.rels
      if (relsXml && !relsXml.includes(`Target="media/${mediaFileName}"`)) {
        const relTag = `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaFileName}"/>`;
        relsXml = relsXml.replace('</Relationships>', `  ${relTag}\n</Relationships>`);
      }

      // Calculate EMUs (1 in = 914400 EMUs, 1 px = 9525 EMUs at 96 DPI)
      let emuWidth = 0;
      let emuHeight = 0;
      if (payload.unit === 'in') {
        emuWidth = Math.round(payload.insertWidth * 914400);
        emuHeight = Math.round(payload.insertHeight * 914400);
      } else {
        emuWidth = Math.round((payload.insertWidth / 96) * 914400);
        emuHeight = Math.round((payload.insertHeight / 96) * 914400);
      }

      imageEmbedMap.set(key, {
        rId,
        emuWidth: Math.max(10000, emuWidth),
        emuHeight: Math.max(10000, emuHeight),
        fileName: payload.fileName || key,
        lockAspectRatio: payload.lockAspectRatio,
      });
    }

    if (relsFile && relsXml) {
      zip.file('word/_rels/document.xml.rels', relsXml);
    }

    // Process Word XML parts
    const xmlPaths = Object.keys(zip.files).filter((p) =>
      /^word\/(header\d*|document|footer\d*|footnotes|endnotes)\.xml$/.test(p)
    );

    for (const xmlPath of xmlPaths) {
      const fileObj = zip.file(xmlPath);
      if (!fileObj) continue;
      let rawXml = await fileObj.async('string');

      // Ensure root document tag contains required DrawingML namespaces
      if (rawXml.includes('<w:document') && !rawXml.includes('xmlns:wp=')) {
        rawXml = rawXml.replace(
          '<w:document',
          '<w:document xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
        );
      }

      const stitchedXml = stitchDocxXmlRuns(rawXml);

      // Handle Image Embeddings inside <w:r> runs
      let processedXml = stitchedXml;
      for (const [key, embed] of imageEmbedMap.entries()) {
        const placeholder = `{{${key}}}`;
        if (!processedXml.includes(placeholder)) continue;

        const docPrId = Math.floor(Math.random() * 900000) + 10000;
        const drawingXml = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${embed.emuWidth}" cy="${embed.emuHeight}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${escapeXml(embed.fileName)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="${embed.lockAspectRatio ? 1 : 0}"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(embed.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${embed.rId}" cstate="print" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${embed.emuWidth}" cy="${embed.emuHeight}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;

        // Replace any <w:r> containing this placeholder with the drawing run
        processedXml = processedXml.replace(
          new RegExp(`<w:r\\b[^>]*>(?:(?!<\\/w:r>)[\\s\\S])*?` + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + `(?:(?!<\\/w:r>)[\\s\\S])*?<\\/w:r>`, 'g'),
          drawingXml
        );
      }

      // Handle standard text and currency placeholders
      const updatedXml = processedXml.replace(
        /(<w:t(?:\s+[^>]*)?>)([\s\S]*?)(<\/w:t>)/g,
        (_full, openTag: string, innerEscaped: string, closeTag: string) => {
          const plain = unescapeXml(innerEscaped);
          if (!plain.includes('{{')) {
            return `${openTag}${innerEscaped}${closeTag}`;
          }
          const replaced = replacePlaceholdersInPlainString(plain);
          const escapedReplaced = escapeXml(replaced);
          const needsPreserve =
            escapedReplaced.startsWith(' ') || escapedReplaced.endsWith(' ');
          const finalOpenTag =
            needsPreserve && !openTag.includes('xml:space')
              ? '<w:t xml:space="preserve">'
              : openTag;
          return `${finalOpenTag}${escapedReplaced}${closeTag}`;
        }
      );

      zip.file(xmlPath, updatedXml);
    }
  } else {
    // XLSX Generation
    await ensureImageContentTypes();

    // Check if any image needs to be embedded in Excel worksheets
    if (imagePayloadMap.size > 0) {
      // Ensure drawing override in [Content_Types].xml
      const ctFile = zip.file('[Content_Types].xml');
      if (ctFile) {
        let ctXml = await ctFile.async('string');
        if (!ctXml.includes('PartName="/xl/drawings/drawing1.xml"')) {
          ctXml = ctXml.replace(
            '</Types>',
            '  <Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>\n</Types>'
          );
          zip.file('[Content_Types].xml', ctXml);
        }
      }

      // Scan sharedStrings to find cell references containing image placeholders
      const sheetFiles = Object.keys(zip.files).filter((p) =>
        /^xl\/worksheets\/sheet\d+\.xml$/.test(p)
      );

      let drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">\n`;
      let drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n`;

      let imgIndex = 1;

      for (const sheetPath of sheetFiles) {
        let sheetXml = await zip.file(sheetPath)!.async('string');
        const sheetNum = sheetPath.match(/sheet(\d+)\.xml/)?.[1] || '1';
        let sheetHasImages = false;

        for (const [key, payload] of imagePayloadMap.entries()) {
          const placeholder = `{{${key}}}`;
          if (!sheetXml.includes(placeholder)) continue;

          // Locate cell reference
          const cellMatch = new RegExp(`<c\\b([^>]*)>([\\s\\S]*?${key}[\\s\\S]*?)<\\/c>`).exec(sheetXml);
          const cellRef = cellMatch ? /\br="([A-Z]+\d+)"/.exec(cellMatch[1])?.[1] || 'A1' : 'A1';
          const { col, row } = cellRefToColRow(cellRef);

          const isPng =
            payload.mimeType?.includes('png') ||
            payload.fileName?.toLowerCase().endsWith('.png');
          const ext = isPng ? 'png' : 'jpeg';
          const rId = `rIdImg_${key}_${imgIndex}`;
          const mediaName = `image_${key}_${imgIndex}.${ext}`;

          const bytes = base64ToUint8Array(payload.base64);
          zip.file(`xl/media/${mediaName}`, bytes);

          drawingRelsXml += `  <Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaName}"/>\n`;

          let emuWidth = 0;
          let emuHeight = 0;
          if (payload.unit === 'in') {
            emuWidth = Math.round(payload.insertWidth * 914400);
            emuHeight = Math.round(payload.insertHeight * 914400);
          } else {
            emuWidth = Math.round((payload.insertWidth / 96) * 914400);
            emuHeight = Math.round((payload.insertHeight / 96) * 914400);
          }

          drawingXml += `  <xdr:oneCellAnchor>
    <xdr:from>
      <xdr:col>${col}</xdr:col>
      <xdr:colOff>0</xdr:colOff>
      <xdr:row>${row}</xdr:row>
      <xdr:rowOff>0</xdr:rowOff>
    </xdr:from>
    <xdr:ext cx="${Math.max(10000, emuWidth)}" cy="${Math.max(10000, emuHeight)}"/>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="${imgIndex}" name="${escapeXml(payload.fileName || key)}"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="${payload.lockAspectRatio ? 1 : 0}"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.max(10000, emuWidth)}" cy="${Math.max(10000, emuHeight)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>\n`;

          // Clear placeholder from the cell so text doesn't show under image
          sheetXml = sheetXml.replace(
            new RegExp(`<c\\b([^>]*r="${cellRef}"[^>]*)>([\\s\\S]*?)<\\/c>`),
            `<c$1><v></v></c>`
          );

          sheetHasImages = true;
          imgIndex++;
        }

        if (sheetHasImages) {
          // Link drawing into worksheet if not present
          if (!sheetXml.includes('<drawing')) {
            sheetXml = sheetXml.replace(
              '</worksheet>',
              '  <drawing r:id="rIdDrawing1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>\n</worksheet>'
            );
          }
          zip.file(sheetPath, sheetXml);

          // Add relationship in xl/worksheets/_rels/sheet{num}.xml.rels
          const sheetRelsPath = `xl/worksheets/_rels/sheet${sheetNum}.xml.rels`;
          const sheetRelsFile = zip.file(sheetRelsPath);
          let sheetRelsXml = sheetRelsFile
            ? await sheetRelsFile.async('string')
            : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n</Relationships>`;
          if (!sheetRelsXml.includes('Target="../drawings/drawing1.xml"')) {
            sheetRelsXml = sheetRelsXml.replace(
              '</Relationships>',
              '  <Relationship Id="rIdDrawing1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>\n</Relationships>'
            );
          }
          zip.file(sheetRelsPath, sheetRelsXml);
        }
      }

      drawingXml += '</xdr:wsDr>';
      drawingRelsXml += '</Relationships>';
      zip.file('xl/drawings/drawing1.xml', drawingXml);
      zip.file('xl/drawings/_rels/drawing1.xml.rels', drawingRelsXml);
    }

    // Replace sharedStrings.xml
    const sharedStringsFile = zip.file('xl/sharedStrings.xml');
    if (sharedStringsFile) {
      const ssXml = await sharedStringsFile.async('string');
      const updatedSsXml = ssXml.replace(
        /<si\b([^>]*)>([\s\S]*?)<\/si>/g,
        (_fullSi, siAttrs: string, siInner: string) => {
          const updatedInner = siInner.replace(
            /(<t(?:\s+[^>]*)?>)([\s\S]*?)(<\/t>)/g,
            (_fullT, openT: string, innerEscaped: string, closeT: string) => {
              const plain = unescapeXml(innerEscaped);
              if (!plain.includes('{{')) return `${openT}${innerEscaped}${closeT}`;
              const replaced = replacePlaceholdersInPlainString(plain);
              return `${openT}${escapeXml(replaced)}${closeT}`;
            }
          );
          return `<si${siAttrs}>${updatedInner}</si>`;
        }
      );
      zip.file('xl/sharedStrings.xml', updatedSsXml);
    }

    // Replace in worksheet inline strings
    const sheetFiles = Object.keys(zip.files).filter((p) =>
      /^xl\/worksheets\/sheet\d+\.xml$/.test(p)
    );

    for (const sheetPath of sheetFiles) {
      const sheetXml = await zip.file(sheetPath)!.async('string');
      const updatedSheetXml = sheetXml.replace(
        /<c\b([^>]*)>([\s\S]*?)<\/c>/g,
        (fullCell, cellAttrs: string, cellInner: string) => {
          if (/<f\b/.test(cellInner)) return fullCell;
          if (!cellInner.includes('{{')) return fullCell;
          const updatedCellInner = cellInner
            .replace(
              /(<t(?:\s+[^>]*)?>)([\s\S]*?)(<\/t>)/g,
              (_m, openT: string, innerEscaped: string, closeT: string) => {
                const plain = unescapeXml(innerEscaped);
                const replaced = replacePlaceholdersInPlainString(plain);
                return `${openT}${escapeXml(replaced)}${closeT}`;
              }
            )
            .replace(/<v>([\s\S]*?)<\/v>/g, (_m, innerEscaped: string) => {
              const plain = unescapeXml(innerEscaped);
              if (!plain.includes('{{')) return `<v>${innerEscaped}</v>`;
              const replaced = replacePlaceholdersInPlainString(plain);
              return `<v>${escapeXml(replaced)}</v>`;
            });
          return `<c${cellAttrs}>${updatedCellInner}</c>`;
        }
      );
      zip.file(sheetPath, updatedSheetXml);
    }
  }

  return zip.generateAsync({ type: 'base64' });
}

/**
 * Extracts a structured preview of a .docx or .xlsx document with optional live placeholder replacement.
 */
export async function extractPreviewContent(
  fileType: 'docx' | 'xlsx',
  fileBase64: string,
  fields: TemplateField[],
  rawValues: Record<string, string>
): Promise<DocumentPreviewData> {
  const filledBase64 = await generateCompletedDocumentBase64(
    fileBase64,
    fileType,
    fields,
    rawValues
  );
  const zip = await JSZip.loadAsync(filledBase64, { base64: true });

  const extractParagraphTexts = (xml: string): string[] => {
    const paragraphs: string[] = [];
    const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRegex.exec(xml)) !== null) {
      const tRegex = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/g;
      let tMatch: RegExpExecArray | null;
      let line = '';
      while ((tMatch = tRegex.exec(pMatch[1])) !== null) {
        line += unescapeXml(tMatch[1]);
      }
      if (!line.trim() && pMatch[1].includes('<w:drawing')) {
        const docPrName = /<wp:docPr\b[^>]*name="([^"]+)"/.exec(pMatch[1])?.[1] || 'Image';
        line = `[Image: ${unescapeXml(docPrName)}]`;
      }
      if (line.trim()) {
        paragraphs.push(line.trim());
      }
    }
    return paragraphs;
  };

  if (fileType === 'docx') {
    const headerFile = zip.file('word/header1.xml');
    const footerFile = zip.file('word/footer1.xml');
    const docFile = zip.file('word/document.xml');

    const headerText = headerFile
      ? extractParagraphTexts(await headerFile.async('string')).join(' · ')
      : undefined;
    const footerText = footerFile
      ? extractParagraphTexts(await footerFile.async('string')).join(' · ')
      : undefined;

    const docXml = docFile ? await docFile.async('string') : '';
    const tables: string[][][] = [];
    const tblRegex = /<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g;
    let tblMatch: RegExpExecArray | null;
    while ((tblMatch = tblRegex.exec(docXml)) !== null) {
      const rows: string[][] = [];
      const trRegex = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
      let trMatch: RegExpExecArray | null;
      while ((trMatch = trRegex.exec(tblMatch[1])) !== null) {
        const cells: string[] = [];
        const tcRegex = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
        let tcMatch: RegExpExecArray | null;
        while ((tcMatch = tcRegex.exec(trMatch[1])) !== null) {
          cells.push(extractParagraphTexts(tcMatch[1]).join(' '));
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) tables.push(rows);
    }

    // Remove tables from docXml before extracting standalone body paragraphs
    const docWithoutTables = docXml.replace(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g, '');
    const paragraphs = extractParagraphTexts(docWithoutTables);

    return {
      fileType: 'docx',
      headerText,
      paragraphs,
      tables,
      footerText,
    };
  } else {
    const workbookXml = await zip.file('xl/workbook.xml')!.async('string');
    const sheetMeta: { name: string; idx: number; hidden: boolean }[] = [];
    const sheetTagRegex = /<sheet\b([^>]*)\/?>/g;
    let sMatch: RegExpExecArray | null;
    let idx = 1;
    while ((sMatch = sheetTagRegex.exec(workbookXml)) !== null) {
      const attrs = sMatch[1];
      const nameMatch = /\bname="([^"]+)"/.exec(attrs);
      const stateMatch = /\bstate="([^"]+)"/.exec(attrs);
      sheetMeta.push({
        name: nameMatch ? unescapeXml(nameMatch[1]) : `Sheet${idx}`,
        idx,
        hidden: stateMatch ? stateMatch[1] === 'hidden' : false,
      });
      idx++;
    }

    const sharedStrings: string[] = [];
    const ssFile = zip.file('xl/sharedStrings.xml');
    if (ssFile) {
      const ssXml = await ssFile.async('string');
      const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
      let siMatch: RegExpExecArray | null;
      while ((siMatch = siRegex.exec(ssXml)) !== null) {
        const tRegex = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        let combined = '';
        while ((tMatch = tRegex.exec(siMatch[1])) !== null) {
          combined += unescapeXml(tMatch[1]);
        }
        sharedStrings.push(combined);
      }
    }

    const sheets: NonNullable<DocumentPreviewData['sheets']> = [];
    for (const meta of sheetMeta) {
      const sheetFile = zip.file(`xl/worksheets/sheet${meta.idx}.xml`);
      if (!sheetFile) continue;
      const sheetXml = await sheetFile.async('string');
      const rows: {
        cellRef: string;
        value: string;
        isFormula: boolean;
        formula?: string;
        merged?: boolean;
      }[][] = [];

      const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
      let rMatch: RegExpExecArray | null;
      while ((rMatch = rowRegex.exec(sheetXml)) !== null) {
        const rowCells: {
          cellRef: string;
          value: string;
          isFormula: boolean;
          formula?: string;
        }[] = [];
        const cRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
        let cMatch: RegExpExecArray | null;
        while ((cMatch = cRegex.exec(rMatch[1])) !== null) {
          const attrs = cMatch[1];
          const inner = cMatch[2];
          const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1] || '';
          const type = /\bt="([^"]+)"/.exec(attrs)?.[1] || '';
          const fMatch = /<f\b[^>]*>([\s\S]*?)<\/f>/.exec(inner);

          if (fMatch) {
            const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
            rowCells.push({
              cellRef: ref,
              value: vMatch ? unescapeXml(vMatch[1]) : `=${unescapeXml(fMatch[1])}`,
              isFormula: true,
              formula: `=${unescapeXml(fMatch[1])}`,
            });
          } else if (type === 's') {
            const vMatch = /<v>(\d+)<\/v>/.exec(inner);
            const val = vMatch ? sharedStrings[parseInt(vMatch[1], 10)] || '' : '';
            rowCells.push({ cellRef: ref, value: val, isFormula: false });
          } else if (type === 'inlineStr') {
            const tMatch = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/.exec(inner);
            rowCells.push({
              cellRef: ref,
              value: tMatch ? unescapeXml(tMatch[1]) : '',
              isFormula: false,
            });
          } else {
            const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
            rowCells.push({
              cellRef: ref,
              value: vMatch ? unescapeXml(vMatch[1]) : '',
              isFormula: false,
            });
          }
        }
        if (rowCells.length > 0) rows.push(rowCells);
      }
      sheets.push({ name: meta.name, hidden: meta.hidden, rows });
    }

    return {
      fileType: 'xlsx',
      paragraphs: [],
      tables: [],
      sheets,
    };
  }
}

/**
 * Generates a real, spec-compliant Microsoft Word (.docx) template in Base64
 * containing paragraphs, split XML runs, tables, headers, and footers.
 */
export async function createSampleDocxTemplateBase64(
  preset: 'inspection' | 'contract' | 'clearance_memo' = 'inspection'
): Promise<string> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdHeader1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`
  );

  if (preset === 'inspection') {
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:r><w:t xml:space="preserve">OFFICIAL MUNICIPAL SITE CLEARANCE · ENTITY: </w:t></w:r>
    <w:r><w:t>{{company_</w:t></w:r>
    <w:r><w:t>name}}</w:t></w:r>
  </w:p>
</w:hdr>`
    );

    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:r><w:t xml:space="preserve">Plot Reference: {{plot_number}} · Inspected on {{inspection_date}}</w:t></w:r>
  </w:p>
</w:ftr>`
    );

    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>COMMERCIAL PLOT INSPECTION &amp; COMPLIANCE CERTIFICATE</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">This certificate confirms that </w:t></w:r>
      <w:r><w:rPr><w:b/></w:rPr><w:t>{{</w:t></w:r>
      <w:r><w:rPr><w:b/></w:rPr><w:t>company_name}}</w:t></w:r>
      <w:r><w:t xml:space="preserve"> has submitted a formal request under application category </w:t></w:r>
      <w:r><w:t>{{application_type}}</w:t></w:r>
      <w:r><w:t>.</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Field Parameter</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Recorded Value</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Applicant Company</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{company_name}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Allocated Plot Number</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{plot_number}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Measured Plot Area (sq.m)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{plot_area}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Site Inspection Date</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{inspection_date}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Application Category</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{application_type}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Safety &amp; Zoning Compliant</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{is_compliant}}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Inspector Remarks &amp; Conditions: </w:t></w:r>
      <w:r><w:t>{{remarks}}</w:t></w:r>
    </w:p>
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHeader1"/>
      <w:footerReference w:type="default" r:id="rIdFooter1"/>
    </w:sectPr>
  </w:body>
</w:document>`
    );
  } else if (preset === 'clearance_memo') {
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>EXECUTIVE PLOT HANDOVER &amp; FINANCIAL CLEARANCE MEMO · {{company_name}}</w:t></w:r></w:p>
</w:hdr>`
    );
    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>Plot {{plot_number}} · Handover Cleared on {{inspection_date}}</w:t></w:r></w:p>
</w:ftr>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>EXECUTIVE PLOT HANDOVER &amp; CLEARANCE MEMORANDUM</w:t></w:r></w:p>
    <w:p><w:r><w:t>Applicant Entity: {{company_name}} · Allocated Plot: {{plot_number}} · Verified Area: {{plot_area}} sq.m</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Clearance Parameter</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Verified Details</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Application Category</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{application_type}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Inspection Date</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{inspection_date}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Assessment Year</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{assessment_year}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Estimated Project Cost</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{project_cost}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Safety &amp; Zoning Compliant</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{is_compliant}}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Summary Remarks: {{remarks}}</w:t></w:r></w:p>
  </w:body>
</w:document>`
    );
  } else {
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>MASTER SERVICE AGREEMENT · {{company_name}}</w:t></w:r></w:p>
</w:hdr>`
    );
    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>Confidential · Effective {{effective_date}}</w:t></w:r></w:p>
</w:ftr>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>COMMERCIAL SERVICE AGREEMENT</w:t></w:r></w:p>
    <w:p><w:r><w:t>Client Organization: {{company_name}} · Representative: {{client_representative}}</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Service Tier</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{service_type}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Contract Amount (USD)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{contract_amount}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Effective Date</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{effective_date}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Contract Year</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{contract_year}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Auto-Renewal Approved</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{is_approved}}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Special Scope Notes: {{scope_notes}}</w:t></w:r></w:p>
  </w:body>
</w:document>`
    );
  }

  return zip.generateAsync({ type: 'base64' });
}

/**
 * Generates a real, spec-compliant Microsoft Excel (.xlsx) workbook in Base64
 * with multiple worksheets (including a hidden audit sheet), sharedStrings, merged cells, and preserved formulas.
 */
export async function createSampleXlsxTemplateBase64(): Promise<string> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Plot Valuation Sheet" sheetId="1" r:id="rId1"/>
    <sheet name="Compliance Ledger" sheetId="2" state="hidden" r:id="rId2"/>
  </sheets>
</workbook>`
  );

  const sharedStrings = [
    'DOCZI LAND VALUATION & LEASE SCHEDULE', // 0
    'Company Name', // 1
    '{{company_name}}', // 2
    'Plot Number', // 3
    '{{plot_number}}', // 4
    'Total Plot Area (sq.m)', // 5
    '{{plot_area}}', // 6
    'Inspection Date', // 7
    '{{inspection_date}}', // 8
    'Application Type', // 9
    '{{application_type}}', // 10
    'Annual Lease Rate Formula', // 11
    'Inspector Remarks', // 12
    '{{remarks}}', // 13
    'Audit Record for {{company_name}} on Plot {{plot_number}}', // 14
    'Safety Compliance Check', // 15
    '{{is_compliant}}', // 16
  ];

  zip.file(
    'xl/sharedStrings.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">
  ${sharedStrings.map((s) => `<si><t>${escapeXml(s)}</t></si>`).join('\n  ')}
</sst>`
  );

  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>1</v></c>
      <c r="B2" t="s"><v>2</v></c>
    </row>
    <row r="3">
      <c r="A3" t="s"><v>3</v></c>
      <c r="B3" t="s"><v>4</v></c>
    </row>
    <row r="4">
      <c r="A4" t="s"><v>5</v></c>
      <c r="B4" t="s"><v>6</v></c>
    </row>
    <row r="5">
      <c r="A5" t="s"><v>7</v></c>
      <c r="B5" t="s"><v>8</v></c>
    </row>
    <row r="6">
      <c r="A6" t="s"><v>9</v></c>
      <c r="B6" t="s"><v>10</v></c>
    </row>
    <row r="7">
      <c r="A7" t="s"><v>11</v></c>
      <c r="B7"><f>VALUE(B4)*145.50</f><v>0</v></c>
    </row>
    <row r="8">
      <c r="A8" t="s"><v>12</v></c>
      <c r="B8" t="s"><v>13</v></c>
    </row>
  </sheetData>
  <mergeCells count="1">
    <mergeCell ref="A1:B1"/>
  </mergeCells>
</worksheet>`
  );

  zip.file(
    'xl/worksheets/sheet2.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>14</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>15</v></c>
      <c r="B2" t="s"><v>16</v></c>
    </row>
  </sheetData>
</worksheet>`
  );

  return zip.generateAsync({ type: 'base64' });
}

/* ============================================================================
 * SMART MULTI-TEMPLATE COMBINED FORM, CONFLICT DETECTION & BATCH GENERATION
 * ========================================================================== */

const DATA_TYPE_LABELS: Record<FieldDataType, string> = {
  short_text: 'Short Text',
  long_text: 'Long Text',
  number: 'Number',
  date: 'Date',
  year: 'Year',
  dropdown: 'Dropdown',
  yes_no_na: 'Yes / No / NA',
  currency: 'Currency',
  image_upload: 'Image Upload',
};

/**
 * Normalizes a template's fields array to ensure every field has a stable `id`
 * and sequential 0-based `displayOrder` matching its configured sequence.
 * If explicit `displayOrder` values exist that differ from array indices, sorts
 * deterministically by `displayOrder` (using array index as tie-breaker).
 */
export function normalizeTemplateFieldsOrder(fields: TemplateField[]): TemplateField[] {
  if (!Array.isArray(fields) || fields.length === 0) return [];

  const allHaveExplicitOrder = fields.every(
    (f) => typeof f.displayOrder === 'number' && Number.isFinite(f.displayOrder)
  );
  const needsSortByDisplayOrder =
    allHaveExplicitOrder &&
    fields.some((f, idx) => f.displayOrder !== idx);

  const orderedSource = needsSortByDisplayOrder
    ? fields
        .map((field, originalIndex) => ({ field, originalIndex }))
        .sort(
          (a, b) =>
            (a.field.displayOrder ?? a.originalIndex) -
              (b.field.displayOrder ?? b.originalIndex) ||
            a.originalIndex - b.originalIndex
        )
        .map((entry) => entry.field)
    : fields;

  return orderedSource.map((field, idx) => ({
    ...field,
    id: field.id || `field_${field.key}`,
    displayOrder: idx,
  }));
}

/**
 * Reorders a template's form fields when an administrator drags a field from
 * `fromIndex` to `toIndex`. Preserves every field's placeholder `key`, `id`,
 * `label`, `type`, `options`, `dropdownLinks`, and all other settings while
 * updating `displayOrder` sequentially (`0..n-1`).
 */
export function reorderTemplateFields(
  fields: TemplateField[],
  fromIndex: number,
  toIndex: number
): TemplateField[] {
  if (!Array.isArray(fields) || fields.length === 0) return [];
  if (
    fromIndex < 0 ||
    fromIndex >= fields.length ||
    toIndex < 0 ||
    toIndex >= fields.length ||
    fromIndex === toIndex
  ) {
    return fields.map((f, idx) => ({
      ...f,
      id: f.id || `field_${f.key}`,
      displayOrder: idx,
    }));
  }

  const next = [...fields];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);

  return next.map((field, idx) => ({
    ...field,
    id: field.id || `field_${field.key}`,
    displayOrder: idx,
  }));
}

/**
 * Moves a template field one position up (`offset = -1`) or down (`offset = 1`)
 * for keyboard accessibility and Move Up / Move Down controls.
 */
export function moveTemplateFieldByOffset(
  fields: TemplateField[],
  index: number,
  offset: -1 | 1
): TemplateField[] {
  const targetIndex = index + offset;
  if (targetIndex < 0 || targetIndex >= fields.length) {
    return fields.map((f, idx) => ({
      ...f,
      id: f.id || `field_${f.key}`,
      displayOrder: idx,
    }));
  }
  return reorderTemplateFields(fields, index, targetIndex);
}

/**
 * Collects all placeholder keys across selected templates, deduplicates identical keys
 * in deterministic administrator-configured order (starting with the first selected template
 * and appending previously unseen fields from subsequent templates in their configured order),
 * tracks which templates use each field, and detects any configuration conflicts across templates
 * without mutating saved template configs.
 */
export function buildCombinedTemplateFields(
  templates: DocumentTemplate[],
  conflictOverrides?: Record<string, Partial<TemplateField>>
): {
  combinedFields: CombinedTemplateField[];
  allConflicts: FieldConflictInfo[];
  hasBlockingConflicts: boolean;
} {
  const orderedKeys: string[] = [];
  const usagesByKey = new Map<string, FieldTemplateUsage[]>();

  for (const tmpl of templates) {
    const orderedTemplateFields = normalizeTemplateFieldsOrder(tmpl.fields || []);
    for (const field of orderedTemplateFields) {
      const exactKey = field.key.trim();
      if (!exactKey) continue;
      if (!usagesByKey.has(exactKey)) {
        usagesByKey.set(exactKey, []);
        orderedKeys.push(exactKey);
      }
      // Avoid duplicate entry if a single template somehow listed the same key twice
      const list = usagesByKey.get(exactKey)!;
      if (!list.some((u) => u.templateId === tmpl.id)) {
        list.push({
          templateId: tmpl.id,
          templateName: tmpl.name,
          fileName: tmpl.fileName,
          fileType: tmpl.fileType,
          fieldConfig: { ...field, options: [...(field.options || [])] },
        });
      }
    }
  }

  const combinedFields: CombinedTemplateField[] = [];
  const allConflicts: FieldConflictInfo[] = [];

  for (const key of orderedKeys) {
    const usages = usagesByKey.get(key) || [];
    const primary = usages[0].fieldConfig;
    const override = conflictOverrides?.[key] || {};
    const fieldConflicts: FieldConflictInfo[] = [];

    // 1. Check data type conflicts across templates sharing this key
    const distinctTypes = Array.from(new Set(usages.map((u) => u.fieldConfig.type)));
    if (distinctTypes.length > 1) {
      fieldConflicts.push({
        key,
        label: primary.label,
        severity: 'blocking',
        conflictKind: 'type_mismatch',
        reason: `Placeholder {{${key}}} has incompatible field types across selected templates (${distinctTypes
          .map((t) => DATA_TYPE_LABELS[t] || t)
          .join(' vs. ')}). Administrator configuration changes are required to align the data type before generating these templates together.`,
        affectedTemplates: usages.map((u) => ({
          templateId: u.templateId,
          templateName: u.templateName,
          fileName: u.fileName,
          summary: `Type: ${DATA_TYPE_LABELS[u.fieldConfig.type] || u.fieldConfig.type}`,
        })),
      });
    } else if (usages.length > 1) {
      const commonType = distinctTypes[0];

      // 2. Dropdown options conflict
      if (commonType === 'dropdown') {
        const optionSets = usages.map((u) => u.fieldConfig.options || []);
        const firstSig = JSON.stringify([...optionSets[0]].sort());
        const hasDiff = optionSets.some(
          (opts) => JSON.stringify([...opts].sort()) !== firstSig
        );
        if (hasDiff) {
          const intersection = optionSets.reduce((acc, curr) =>
            acc.filter((item) => curr.includes(item))
          );
          if (intersection.length === 0) {
            fieldConflicts.push({
              key,
              label: primary.label,
              severity: 'blocking',
              conflictKind: 'dropdown_mismatch',
              reason: `Dropdown placeholder {{${key}}} has mutually exclusive option lists across selected templates with no shared valid option. Administrator configuration changes are required.`,
              affectedTemplates: usages.map((u) => ({
                templateId: u.templateId,
                templateName: u.templateName,
                fileName: u.fileName,
                summary: `Options: ${(u.fieldConfig.options || []).join(', ') || 'None'}`,
              })),
            });
          } else {
            fieldConflicts.push({
              key,
              label: primary.label,
              severity: 'resolvable',
              conflictKind: 'dropdown_mismatch',
              reason: `Dropdown placeholder {{${key}}} has different option lists across templates. Showing common options valid across all selected templates (${intersection.join(', ')}).`,
              affectedTemplates: usages.map((u) => ({
                templateId: u.templateId,
                templateName: u.templateName,
                fileName: u.fileName,
                summary: `Options: ${(u.fieldConfig.options || []).join(', ')}`,
              })),
              availableDropdownOptions: intersection,
            });
          }
        }
      }

      // 3. Currency code / precision / negative conflicts
      if (commonType === 'currency') {
        const distinctCurrencies = Array.from(
          new Set(usages.map((u) => (u.fieldConfig.currencyCode || 'INR') as CurrencyCode))
        );
        if (distinctCurrencies.length > 1) {
          fieldConflicts.push({
            key,
            label: primary.label,
            severity: 'resolvable',
            conflictKind: 'currency_mismatch',
            reason: `Currency placeholder {{${key}}} is configured with different currency codes (${distinctCurrencies.join(
              ', '
            )}). You can select a shared currency format below or let each template apply its own saved currency symbol.`,
            affectedTemplates: usages.map((u) => ({
              templateId: u.templateId,
              templateName: u.templateName,
              fileName: u.fileName,
              summary: `Currency: ${u.fieldConfig.currencyCode || 'INR'} (${
                u.fieldConfig.precision ?? 2
              } decimals)`,
            })),
            availableCurrencyChoices: distinctCurrencies,
          });
        }

        const distinctPrecisions = Array.from(
          new Set(usages.map((u) => u.fieldConfig.precision ?? 2))
        );
        if (distinctPrecisions.length > 1) {
          fieldConflicts.push({
            key,
            label: primary.label,
            severity: 'resolvable',
            conflictKind: 'precision_mismatch',
            reason: `Currency placeholder {{${key}}} has different decimal precision settings (${distinctPrecisions
              .map((p) => `${p} dec`)
              .join(' vs. ')}).`,
            affectedTemplates: usages.map((u) => ({
              templateId: u.templateId,
              templateName: u.templateName,
              fileName: u.fileName,
              summary: `Precision: ${u.fieldConfig.precision ?? 2} decimal places`,
            })),
            availablePrecisionChoices: distinctPrecisions,
          });
        }
      }

      // 4. Number precision conflicts
      if (commonType === 'number') {
        const distinctPrecisions = Array.from(
          new Set(usages.map((u) => u.fieldConfig.precision ?? 2))
        );
        if (distinctPrecisions.length > 1) {
          fieldConflicts.push({
            key,
            label: primary.label,
            severity: 'resolvable',
            conflictKind: 'precision_mismatch',
            reason: `Numeric placeholder {{${key}}} has different decimal precision settings across templates (${distinctPrecisions
              .map((p) => `${p} dec`)
              .join(' vs. ')}). Each template will format the entered number to its configured precision unless overridden.`,
            affectedTemplates: usages.map((u) => ({
              templateId: u.templateId,
              templateName: u.templateName,
              fileName: u.fileName,
              summary: `Precision: ${u.fieldConfig.precision ?? 2} decimals`,
            })),
            availablePrecisionChoices: distinctPrecisions,
          });
        }
      }

      // 5. Image settings differences
      if (commonType === 'image_upload') {
        const distinctMaxMb = Array.from(
          new Set(usages.map((u) => u.fieldConfig.imageMaxFileSizeMb ?? 5))
        );
        if (distinctMaxMb.length > 1) {
          const strictestMb = Math.min(...distinctMaxMb);
          fieldConflicts.push({
            key,
            label: primary.label,
            severity: 'resolvable',
            conflictKind: 'image_settings_mismatch',
            reason: `Image placeholder {{${key}}} has different maximum file size limits across templates (${distinctMaxMb
              .map((m) => `${m} MB`)
              .join(' vs. ')}). Enforcing the strictest limit (${strictestMb} MB) so the image is valid for all selected templates.`,
            affectedTemplates: usages.map((u) => ({
              templateId: u.templateId,
              templateName: u.templateName,
              fileName: u.fileName,
              summary: `Max Size: ${u.fieldConfig.imageMaxFileSizeMb ?? 5} MB · Default: ${
                u.fieldConfig.imageDefaultWidth ?? 4
              }×${u.fieldConfig.imageDefaultHeight ?? 3} ${
                u.fieldConfig.imageDefaultUnit ?? 'in'
              }`,
            })),
          });
        }
      }
    }

    // Build merged field for the unified form without mutating any template's saved fields
    const isRequiredAcrossAny = usages.some((u) => u.fieldConfig.required);
    const strictestMaxMb =
      primary.type === 'image_upload'
        ? Math.min(...usages.map((u) => u.fieldConfig.imageMaxFileSizeMb ?? 5))
        : primary.imageMaxFileSizeMb;

    let mergedOptions = [...(primary.options || [])];
    const dropdownConflict = fieldConflicts.find(
      (c) => c.conflictKind === 'dropdown_mismatch' && c.availableDropdownOptions
    );
    if (dropdownConflict?.availableDropdownOptions) {
      mergedOptions = dropdownConflict.availableDropdownOptions;
    }

    // Merge dropdownLinks across selected templates without mutating any template's saved fields
    const mergedLinksByTarget = new Map<string, Record<string, string>>();
    for (const usage of usages) {
      for (const link of usage.fieldConfig.dropdownLinks || []) {
        if (!link.targetFieldKey) continue;
        const existingMap = mergedLinksByTarget.get(link.targetFieldKey) || {};
        mergedLinksByTarget.set(link.targetFieldKey, {
          ...link.optionMap,
          ...existingMap,
        });
      }
    }
    const mergedDropdownLinks: DropdownFieldLink[] | undefined =
      mergedLinksByTarget.size > 0
        ? Array.from(mergedLinksByTarget.entries()).map(([targetFieldKey, optionMap]) => ({
            targetFieldKey,
            optionMap,
          }))
        : undefined;

    const mergedField: TemplateField = {
      ...primary,
      required: isRequiredAcrossAny,
      options: mergedOptions,
      imageMaxFileSizeMb: strictestMaxMb,
      dropdownLinks: mergedDropdownLinks,
      ...override,
      locations: Array.from(
        new Set(usages.flatMap((u) => u.fieldConfig.locations || []))
      ),
    };

    const hasBlockingConflict = fieldConflicts.some((c) => c.severity === 'blocking');
    combinedFields.push({
      key,
      mergedField,
      usedInTemplates: usages,
      conflicts: fieldConflicts,
      hasBlockingConflict,
    });
    allConflicts.push(...fieldConflicts);
  }

  return {
    combinedFields,
    allConflicts,
    hasBlockingConflicts: allConflicts.some((c) => c.severity === 'blocking'),
  };
}

/**
 * Validates combined form values against every selected template's field rules
 * and checks for any blocking configuration conflicts.
 */
export function validateCombinedBatchValues(
  templates: DocumentTemplate[],
  rawValues: Record<string, string>,
  conflictOverrides?: Record<string, Partial<TemplateField>>
): {
  valid: boolean;
  errors: Record<string, string>;
  blockingConflicts: FieldConflictInfo[];
} {
  const { combinedFields, allConflicts } = buildCombinedTemplateFields(
    templates,
    conflictOverrides
  );
  const blockingConflicts = allConflicts.filter((c) => c.severity === 'blocking');

  // First validate against the merged fields
  const mergedValidation = validateFormValues(
    combinedFields.map((cf) => cf.mergedField),
    rawValues
  );
  const errors: Record<string, string> = { ...mergedValidation.errors };

  // Also validate against each individual template's required & value rules
  for (const tmpl of templates) {
    const effectiveFields = tmpl.fields.map((f) => {
      const ov = conflictOverrides?.[f.key];
      return ov ? { ...f, ...ov } : f;
    });
    const tmplValidation = validateFormValues(effectiveFields, rawValues);
    for (const [k, errMsg] of Object.entries(tmplValidation.errors)) {
      if (!errors[k]) {
        errors[k] = `${errMsg} (Required by "${tmpl.name}")`;
      }
    }
  }

  for (const bc of blockingConflicts) {
    errors[bc.key] = bc.reason;
  }

  return {
    valid: Object.keys(errors).length === 0 && blockingConflicts.length === 0,
    errors,
    blockingConflicts,
  };
}

/**
 * Ensures every generated file in a batch has a clear, unique filename so files
 * never overwrite each other in individual downloads or inside a batch ZIP archive.
 */
export function deduplicateOutputFileNames(
  items: { templateId: string; templateName: string; fileType: 'docx' | 'xlsx' }[]
): Map<string, string> {
  const result = new Map<string, string>();
  const usedCounts = new Map<string, number>();

  for (const item of items) {
    const safeBase =
      item.templateName
        .replace(/[^a-zA-Z0-9_\-\s]/g, '')
        .trim()
        .replace(/\s+/g, '_') || 'Document';
    const baseCandidate = `${safeBase}_Completed`;
    const lowerKey = `${baseCandidate.toLowerCase()}.${item.fileType}`;

    const count = usedCounts.get(lowerKey) || 0;
    usedCounts.set(lowerKey, count + 1);

    const finalFileName =
      count === 0
        ? `${baseCandidate}.${item.fileType}`
        : `${baseCandidate}_${count + 1}.${item.fileType}`;
    result.set(item.templateId, finalFileName);
  }

  return result;
}

/**
 * Packages multiple generated documents (.docx and/or .xlsx) into a single ZIP archive in Base64.
 * Preserves original binary formats without altering document contents.
 */
export async function createBatchZipBase64(
  files: { fileName: string; base64: string }[]
): Promise<string> {
  const zip = new JSZip();
  const seenNames = new Set<string>();

  for (let i = 0; i < files.length; i++) {
    const item = files[i];
    let fileName = item.fileName || `Document_${i + 1}.docx`;
    if (seenNames.has(fileName.toLowerCase())) {
      const dotIdx = fileName.lastIndexOf('.');
      if (dotIdx !== -1) {
        fileName = `${fileName.slice(0, dotIdx)}_${i + 1}${fileName.slice(dotIdx)}`;
      } else {
        fileName = `${fileName}_${i + 1}`;
      }
    }
    seenNames.add(fileName.toLowerCase());
    const bytes = base64ToUint8Array(item.base64);
    zip.file(fileName, bytes);
  }

  return zip.generateAsync({ type: 'base64' });
}

/**
 * Executes a multi-template batch document generation run.
 * Processes each selected template independently using the shared form values.
 * If one template fails, other successfully generated documents are preserved and returned.
 */
export async function executeBatchDocumentGeneration(
  templates: DocumentTemplate[],
  rawValues: Record<string, string>,
  conflictOverrides?: Record<string, Partial<TemplateField>>,
  onProgress?: (completedCount: number, totalCount: number, currentTemplateName: string) => void
): Promise<GenerationBatchSummary> {
  const batchId = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  const uniqueFileNames = deduplicateOutputFileNames(
    templates.map((t) => ({
      templateId: t.id,
      templateName: t.name,
      fileType: t.fileType,
    }))
  );

  const results: BatchDocumentResult[] = [];
  const successfulFiles: { fileName: string; base64: string }[] = [];

  for (let i = 0; i < templates.length; i++) {
    const tmpl = templates[i];
    if (onProgress) {
      onProgress(i, templates.length, tmpl.name);
    }

    const outputFileName =
      uniqueFileNames.get(tmpl.id) || `Document_${i + 1}_Completed.${tmpl.fileType}`;

    // Apply optional user-selected format overrides in memory without mutating tmpl.fields
    const effectiveFields: TemplateField[] = tmpl.fields.map((f) => {
      const override = conflictOverrides?.[f.key];
      return override ? { ...f, ...override } : f;
    });

    const effectiveValues = applyAutomaticDateAndYearDefaults(
      effectiveFields,
      rawValues
    );

    const summaryPairs = effectiveFields
      .slice(0, 4)
      .map((f) => {
        if (f.type === 'image_upload') {
          try {
            const parsed = JSON.parse(effectiveValues[f.key] || '');
            return `${f.label}: ${parsed.fileName || 'Image'} (${parsed.insertWidth}×${parsed.insertHeight} ${parsed.unit || 'in'})`;
          } catch {
            return `${f.label}: [Image]`;
          }
        }
        return `${f.label}: ${formatValueForDocument(f, effectiveValues[f.key] || '') || '-'}`;
      })
      .join(' · ');

    try {
      const completedBase64 = await generateCompletedDocumentBase64(
        tmpl.fileBase64,
        tmpl.fileType,
        effectiveFields,
        effectiveValues
      );

      results.push({
        templateId: tmpl.id,
        templateName: tmpl.name,
        templateFileName: tmpl.fileName,
        templateVersion: tmpl.version,
        fileType: tmpl.fileType,
        outputFileName,
        status: 'success',
        fileBase64: completedBase64,
        valuesSummary: summaryPairs.slice(0, 1900),
      });

      successfulFiles.push({
        fileName: outputFileName,
        base64: completedBase64,
      });
    } catch (err) {
      results.push({
        templateId: tmpl.id,
        templateName: tmpl.name,
        templateFileName: tmpl.fileName,
        templateVersion: tmpl.version,
        fileType: tmpl.fileType,
        outputFileName,
        status: 'failed',
        errorMessage:
          err instanceof Error
            ? err.message
            : `Failed to generate document from template "${tmpl.name}".`,
        valuesSummary: summaryPairs.slice(0, 1900),
      });
    }
  }

  if (onProgress) {
    onProgress(templates.length, templates.length, '');
  }

  let zipBase64: string | undefined;
  let zipFileName: string | undefined;
  if (successfulFiles.length > 0) {
    zipBase64 = await createBatchZipBase64(successfulFiles);
    const dateSlug = createdAt.slice(0, 10);
    zipFileName = `Doczi_Batch_${successfulFiles.length}_Documents_${dateSlug}.zip`;
  }

  const successCount = results.filter((r) => r.status === 'success').length;
  const failedCount = results.filter((r) => r.status === 'failed').length;

  return {
    batchId,
    createdAt,
    totalRequested: templates.length,
    successCount,
    failedCount,
    results,
    zipBase64,
    zipFileName,
  };
}

/**
 * Built-in test sandbox member IDs that exist solely for the interactive demo workspace
 * and are excluded from the live commercial User Count so deployment starts at 0.
 */
export const BUILT_IN_TEST_MEMBER_IDS = new Set([
  'usr_test_doczi',
  'usr_test_member_2',
  'usr_test_member_3',
]);

/**
 * Computes actual deployed Organization Count and User Count starting from 0.
 * - organizationCount: number of created non-test organizations (starts at 0 upon deployment).
 * - userCount: number of actual created/invited users across all organizations, excluding
 *   the 3 built-in sandbox identities (starts at 0 upon deployment and increments as
 *   organizations are created, members are invited, or users activate accounts).
 */
export function computeActualPlatformCounts(
  organizations: OrganizationRecord[],
  membersByOrg: Record<string, OrganizationMemberRecord[]>
): {
  organizationCount: number;
  userCount: number;
} {
  const commercialOrgs = organizations.filter((org) => !org.isTestOrg);
  const organizationCount = commercialOrgs.length;

  const uniqueRealUserEmails = new Set<string>();
  let fallbackCount = 0;

  for (const org of organizations) {
    const members = membersByOrg[org.id];
    if (Array.isArray(members)) {
      for (const member of members) {
        if (BUILT_IN_TEST_MEMBER_IDS.has(member.id) || BUILT_IN_TEST_MEMBER_IDS.has(member.uid)) {
          continue;
        }
        const key = (member.email || member.id || '').trim().toLowerCase();
        if (key) {
          uniqueRealUserEmails.add(key);
        } else {
          fallbackCount += 1;
        }
      }
    } else if (!org.isTestOrg && typeof org.memberCount === 'number' && org.memberCount > 0) {
      fallbackCount += org.memberCount;
    }
  }

  return {
    organizationCount,
    userCount: uniqueRealUserEmails.size + fallbackCount,
  };
}

/* ==========================================================================
 * VERTICAL FORM LIST DRAWER & GOOGLE-FORM STYLE PANEL HELPERS
 * ======================================================================== */

export interface FormDrawerGroup {
  groupTitle: string;
  templates: DocumentTemplate[];
}

export function inferFormSectionGroup(template: DocumentTemplate): string {
  const cat = (template.category || '').trim();
  if (cat) {
    return cat;
  }
  const lowerName = (template.name || '').toLowerCase();

  if (
    lowerName.includes('application') ||
    lowerName.includes('approval') ||
    lowerName.includes('noc') ||
    lowerName.includes('bcc') ||
    lowerName.includes('permit')
  ) {
    return 'Permits & Applications';
  }
  if (
    lowerName.includes('letter') ||
    lowerName.includes('memo') ||
    lowerName.includes('correspondence')
  ) {
    return 'Business Correspondence';
  }
  if (
    lowerName.includes('report') ||
    lowerName.includes('inspection')
  ) {
    return 'Inspections & Compliance';
  }
  if (
    lowerName.includes('invoice') ||
    lowerName.includes('cost') ||
    lowerName.includes('billing')
  ) {
    return 'Finance & Billing';
  }
  if (
    lowerName.includes('certificate') ||
    lowerName.includes('clearance')
  ) {
    return 'Certificates';
  }
  return 'General';
}

export function filterAndGroupTemplatesForDrawer(
  templates: DocumentTemplate[],
  options?: {
    searchQuery?: string;
    categoryFilter?: string;
    recentTemplateIds?: string[];
    customFolders?: string[];
  }
): {
  filteredTemplates: DocumentTemplate[];
  groups: FormDrawerGroup[];
  categories: string[];
  recentTemplates: DocumentTemplate[];
} {
  const search = (options?.searchQuery || '').trim().toLowerCase();
  const categoryFilter = (options?.categoryFilter || 'All').trim();
  const recentIds = options?.recentTemplateIds || [];
  const customFolders = options?.customFolders || [];

  const categorySet = new Set<string>(['All']);
  for (const t of templates) {
    categorySet.add(inferFormSectionGroup(t));
  }
  for (const folder of customFolders) {
    const cleanFolder = (folder || '').trim();
    if (cleanFolder) {
      categorySet.add(cleanFolder);
    }
  }

  const filteredTemplates = templates.filter((t) => {
    const section = inferFormSectionGroup(t);
    if (categoryFilter !== 'All' && section !== categoryFilter) {
      return false;
    }
    if (!search) return true;
    return (
      t.name.toLowerCase().includes(search) ||
      t.fileName.toLowerCase().includes(search) ||
      (t.description || '').toLowerCase().includes(search) ||
      section.toLowerCase().includes(search)
    );
  });

  const groupMap = new Map<string, DocumentTemplate[]>();

  for (const t of filteredTemplates) {
    const g = inferFormSectionGroup(t);
    const list = groupMap.get(g) || [];
    list.push(t);
    groupMap.set(g, list);
  }

  const sortedGroupKeys = Array.from(groupMap.keys()).sort((a, b) => {
    if (a === 'General') return -1;
    if (b === 'General') return 1;
    return a.localeCompare(b);
  });

  const groups: FormDrawerGroup[] = sortedGroupKeys.map((key) => ({
    groupTitle: key,
    templates: groupMap.get(key) || [],
  }));

  const sortedCategories = Array.from(categorySet).sort((a, b) => {
    if (a === 'All') return -1;
    if (b === 'All') return 1;
    if (a === 'General') return -1;
    if (b === 'General') return 1;
    return a.localeCompare(b);
  });

  const recentTemplates = recentIds
    .map((id) => templates.find((t) => t.id === id))
    .filter((t): t is DocumentTemplate => Boolean(t));

  return {
    filteredTemplates,
    groups,
    categories: sortedCategories,
    recentTemplates,
  };
}

export interface VaultFolderTemplateGroup {
  folderName: string;
  isUncategorized: boolean;
  templates: DocumentTemplate[];
}

/**
 * Organizes published templates into a strict folder-first structure using each template's
 * actual saved folder (`category`) from the Template Vault:
 * - Named folders are listed first (sorted cleanly).
 * - Templates that do not have an assigned folder (`!t.category`, empty, or `'Uncategorized'`)
 *   are placed in an `Uncategorized` section at the bottom.
 */
export function groupTemplatesByVaultFolders(
  templates: DocumentTemplate[],
  options?: {
    searchQuery?: string;
    customFolders?: string[];
  }
): {
  folders: VaultFolderTemplateGroup[];
  totalTemplateCount: number;
} {
  const search = (options?.searchQuery || '').trim().toLowerCase();
  const namedFolderMap = new Map<string, DocumentTemplate[]>();
  const uncategorizedList: DocumentTemplate[] = [];

  for (const tmpl of templates) {
    const rawCat = (tmpl.category || '').trim();
    const isUncat = !rawCat || rawCat.toLowerCase() === 'uncategorized';
    const effectiveFolderName = isUncat ? 'Uncategorized' : rawCat;

    if (search) {
      const matches =
        tmpl.name.toLowerCase().includes(search) ||
        tmpl.fileName.toLowerCase().includes(search) ||
        (tmpl.description || '').toLowerCase().includes(search) ||
        effectiveFolderName.toLowerCase().includes(search);
      if (!matches) continue;
    }

    if (isUncat) {
      uncategorizedList.push(tmpl);
    } else {
      const list = namedFolderMap.get(effectiveFolderName) || [];
      list.push(tmpl);
      namedFolderMap.set(effectiveFolderName, list);
    }
  }

  const sortedNamedKeys = Array.from(namedFolderMap.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  const folders: VaultFolderTemplateGroup[] = sortedNamedKeys.map((folderName) => ({
    folderName,
    isUncategorized: false,
    templates: namedFolderMap.get(folderName) || [],
  }));

  if (uncategorizedList.length > 0) {
    folders.push({
      folderName: 'Uncategorized',
      isUncategorized: true,
      templates: uncategorizedList,
    });
  }

  const totalTemplateCount = folders.reduce(
    (sum, folder) => sum + folder.templates.length,
    0
  );

  return {
    folders,
    totalTemplateCount,
  };
}

export interface TemplateSpecificFieldGroup {
  templateId: string;
  templateName: string;
  fileName: string;
  fileType: 'docx' | 'xlsx';
  fields: CombinedTemplateField[];
}

export interface PartitionedVerticalFormFields {
  mode: 'empty' | 'single' | 'multi';
  commonFields: CombinedTemplateField[];
  singleTemplateFields: CombinedTemplateField[];
  templateSpecificGroups: TemplateSpecificFieldGroup[];
}

/**
 * Partitions deduplicated combinedFields for the Google-Form-style vertical form panel:
 * - When 0 templates selected: mode = 'empty'
 * - When 1 template selected: mode = 'single', all fields in singleTemplateFields
 * - When 2+ templates selected: mode = 'multi', shared placeholders (usedInTemplates.length > 1)
 *   appear ONCE in commonFields, and template-specific placeholders appear grouped cleanly under
 *   their respective template in templateSpecificGroups.
 */
export function partitionCombinedFieldsForVerticalForm(
  combinedFields: CombinedTemplateField[],
  selectedTemplates: DocumentTemplate[]
): PartitionedVerticalFormFields {
  if (selectedTemplates.length === 0) {
    return {
      mode: 'empty',
      commonFields: [],
      singleTemplateFields: [],
      templateSpecificGroups: [],
    };
  }

  if (selectedTemplates.length === 1) {
    return {
      mode: 'single',
      commonFields: [],
      singleTemplateFields: combinedFields,
      templateSpecificGroups: [],
    };
  }

  const commonFields: CombinedTemplateField[] = [];
  const specificByTemplateId = new Map<string, CombinedTemplateField[]>();

  for (const item of combinedFields) {
    if (item.usedInTemplates.length > 1) {
      commonFields.push(item);
    } else if (item.usedInTemplates.length === 1) {
      const tId = item.usedInTemplates[0].templateId;
      const list = specificByTemplateId.get(tId) || [];
      list.push(item);
      specificByTemplateId.set(tId, list);
    }
  }

  const templateSpecificGroups: TemplateSpecificFieldGroup[] = selectedTemplates
    .map((tmpl) => ({
      templateId: tmpl.id,
      templateName: tmpl.name,
      fileName: tmpl.fileName,
      fileType: tmpl.fileType,
      fields: specificByTemplateId.get(tmpl.id) || [],
    }))
    .filter((g) => g.fields.length > 0);

  return {
    mode: 'multi',
    commonFields,
    singleTemplateFields: [],
    templateSpecificGroups,
  };
}

export interface FileDataMappingItem {
  fieldKey: string;
  fieldLabel: string;
  suggestedValue: string;
  sourceHint: string;
  isLinkedAutoFill?: boolean;
}

function normalizeLookupToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\{\{|\}\}/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Extracts key/value pairs and lines from plain text, CSV, JSON, DOCX XML, or XLSX XML.
 */
export async function extractRawKeyValuesFromUploadedReference(params: {
  fileName: string;
  fileBase64: string;
}): Promise<{
  pairs: Array<{ rawKey: string; rawValue: string }>;
  rawTextLines: string[];
}> {
  const lowerName = params.fileName.toLowerCase();
  const pairs: Array<{ rawKey: string; rawValue: string }> = [];
  const rawTextLines: string[] = [];

  const pushPair = (k: string, v: string) => {
    const cleanK = k.replace(/^["'\s]+|["'\s:]+$/g, '');
    const cleanV = v.replace(/^["'\s:]+|["'\s]+$/g, '');
    if (cleanK && cleanV && cleanK.length <= 90) {
      pairs.push({ rawKey: cleanK, rawValue: cleanV });
    }
  };

  const parseLinesIntoPairs = (lines: string[]) => {
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      rawTextLines.push(trimmed);

      // Key: Value or Key = Value or Key - Value
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 1 && colonIdx < 65) {
        const k = trimmed.slice(0, colonIdx).trim();
        const v = trimmed.slice(colonIdx + 1).trim();
        if (k && v) {
          pushPair(k, v);
        }
      }
      // Tab or pipe or CSV 2-column
      if (trimmed.includes('\t')) {
        const parts = trimmed.split('\t').map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          pushPair(parts[0], parts[1]);
        }
      } else if (trimmed.includes('|')) {
        const parts = trimmed.split('|').map((p) => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          pushPair(parts[0], parts[1]);
        }
      } else if (lowerName.endsWith('.csv') && trimmed.includes(',')) {
        const idx = trimmed.indexOf(',');
        if (idx > 0) {
          pushPair(trimmed.slice(0, idx), trimmed.slice(idx + 1));
        }
      }
    }
  };

  if (lowerName.endsWith('.docx')) {
    const zip = await JSZip.loadAsync(params.fileBase64, { base64: true });
    const xmlFiles = Object.keys(zip.files).filter((path) =>
      /^word\/(document|header\d*|footer\d*)\.xml$/i.test(path)
    );
    for (const xmlPath of xmlFiles) {
      const xml = await zip.files[xmlPath].async('string');
      // Parse table rows (<w:tr>) into cell pairs
      const rowRegex = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
      let rowMatch: RegExpExecArray | null;
      while ((rowMatch = rowRegex.exec(xml)) !== null) {
        const rowXml = rowMatch[1];
        const cellTexts: string[] = [];
        const cellRegex = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(rowXml)) !== null) {
          const texts: string[] = [];
          const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
          let tMatch: RegExpExecArray | null;
          while ((tMatch = tRegex.exec(cellMatch[1])) !== null) {
            texts.push(unescapeXml(tMatch[1]));
          }
          const joined = texts.join('').trim();
          if (joined) cellTexts.push(joined);
        }
        if (cellTexts.length >= 2) {
          pushPair(cellTexts[0], cellTexts[1]);
        }
      }
      // Parse paragraphs (<w:p>)
      const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
      let pMatch: RegExpExecArray | null;
      const pLines: string[] = [];
      while ((pMatch = pRegex.exec(xml)) !== null) {
        const texts: string[] = [];
        const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(pMatch[1])) !== null) {
          texts.push(unescapeXml(tMatch[1]));
        }
        const joined = texts.join('').trim();
        if (joined) pLines.push(joined);
      }
      parseLinesIntoPairs(pLines);
    }
    return { pairs, rawTextLines };
  }

  if (lowerName.endsWith('.xlsx')) {
    const zip = await JSZip.loadAsync(params.fileBase64, { base64: true });
    const sharedStrings: string[] = [];
    if (zip.files['xl/sharedStrings.xml']) {
      const ssXml = await zip.files['xl/sharedStrings.xml'].async('string');
      const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
      let siMatch: RegExpExecArray | null;
      while ((siMatch = siRegex.exec(ssXml)) !== null) {
        const texts: string[] = [];
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(siMatch[1])) !== null) {
          texts.push(unescapeXml(tMatch[1]));
        }
        sharedStrings.push(texts.join(''));
      }
    }
    const sheetPaths = Object.keys(zip.files).filter((p) =>
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(p)
    );
    for (const sp of sheetPaths) {
      const sheetXml = await zip.files[sp].async('string');
      const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
      let rowMatch: RegExpExecArray | null;
      const allRows: string[][] = [];
      while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
        const rowCells: string[] = [];
        const cRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
        let cMatch: RegExpExecArray | null;
        while ((cMatch = cRegex.exec(rowMatch[1])) !== null) {
          const attrs = cMatch[1];
          const inner = cMatch[2];
          const typeMatch = /\bt="([^"]+)"/.exec(attrs);
          const cellType = typeMatch ? typeMatch[1] : '';
          let val = '';
          if (cellType === 'inlineStr') {
            const tMatch = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(inner);
            val = tMatch ? unescapeXml(tMatch[1]) : '';
          } else {
            const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
            const rawV = vMatch ? unescapeXml(vMatch[1]) : '';
            if (cellType === 's') {
              const idx = parseInt(rawV, 10);
              val = !Number.isNaN(idx) ? sharedStrings[idx] || '' : '';
            } else {
              val = rawV;
            }
          }
          if (val.trim()) {
            rowCells.push(val.trim());
          }
        }
        if (rowCells.length > 0) {
          allRows.push(rowCells);
          rawTextLines.push(rowCells.join(' : '));
          if (rowCells.length >= 2) {
            pushPair(rowCells[0], rowCells[1]);
          }
        }
      }
      // Also support horizontal header row + first data row
      if (allRows.length >= 2 && allRows[0].length === allRows[1].length) {
        for (let i = 0; i < allRows[0].length; i++) {
          pushPair(allRows[0][i], allRows[1][i]);
        }
      }
    }
    return { pairs, rawTextLines };
  }

  // Plain text / JSON / CSV decoding
  let decodedText = '';
  try {
    const binary = atob(params.fileBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    decodedText = new TextDecoder('utf-8').decode(bytes);
  } catch {
    decodedText = '';
  }

  if (lowerName.endsWith('.json') || decodedText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(decodedText);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (v !== null && v !== undefined && typeof v !== 'object') {
            pushPair(k, String(v));
          }
        }
      }
    } catch {
      // fallback to line parsing
    }
  }

  parseLinesIntoPairs(decodedText.split(/\r?\n/));
  return { pairs, rawTextLines };
}

/**
 * Matches extracted key-values and text from a reference file to the active form's fields,
 * including automatic cascading for linked dropdowns (e.g. {{Architect}} -> {{Lic_No}}, {{Architect_Address}}).
 */
export async function extractAndMatchFormValuesFromReferenceFile(params: {
  fileName: string;
  fileBase64: string;
  fields: TemplateField[];
  currentValues: Record<string, string>;
}): Promise<{
  matchedItems: FileDataMappingItem[];
  mergedValues: Record<string, string>;
}> {
  const { pairs, rawTextLines } = await extractRawKeyValuesFromUploadedReference({
    fileName: params.fileName,
    fileBase64: params.fileBase64,
  });

  const matchedItems: FileDataMappingItem[] = [];
  let workingValues: Record<string, string> = { ...params.currentValues };
  const matchedKeySet = new Set<string>();

  const fullText = rawTextLines.join('\n');

  for (const field of params.fields) {
    if (field.type === 'image_upload') continue;
    if (matchedKeySet.has(field.key)) continue;

    const normKey = normalizeLookupToken(field.key);
    const normLabel = normalizeLookupToken(field.label);
    const keyWords = normKey.split(' ').filter((w) => w.length >= 2);
    const labelWords = normLabel.split(' ').filter((w) => w.length >= 2);

    let bestVal: string | null = null;
    let bestHint = '';

    // 1. Check dropdown option appearance directly in pairs or raw text
    if (field.type === 'dropdown' && (field.options || []).length > 0) {
      for (const opt of field.options) {
        const cleanOpt = opt.trim();
        if (!cleanOpt) continue;
        const pairHit = pairs.find(
          (p) =>
            p.rawValue.toLowerCase() === cleanOpt.toLowerCase() ||
            p.rawValue.toLowerCase().includes(cleanOpt.toLowerCase())
        );
        if (pairHit) {
          bestVal = cleanOpt;
          bestHint = `Matched option "${cleanOpt}" from "${pairHit.rawKey}"`;
          break;
        }
        if (fullText.toLowerCase().includes(cleanOpt.toLowerCase())) {
          bestVal = cleanOpt;
          bestHint = `Found dropdown option "${cleanOpt}" in document text`;
          break;
        }
      }
    }

    // 2. Match by key/label against extracted key-value pairs
    if (!bestVal) {
      for (const p of pairs) {
        const normPairKey = normalizeLookupToken(p.rawKey);
        if (!normPairKey) continue;

        const exactMatch =
          normPairKey === normKey ||
          normPairKey === normLabel ||
          normPairKey.includes(normKey) ||
          normPairKey.includes(normLabel) ||
          (normKey.length >= 4 && normKey.includes(normPairKey)) ||
          (normLabel.length >= 4 && normLabel.includes(normPairKey));

        const wordOverlap =
          (keyWords.length > 0 &&
            keyWords.every((w) => normPairKey.includes(w))) ||
          (labelWords.length > 0 &&
            labelWords.every((w) => normPairKey.includes(w)));

        if (exactMatch || wordOverlap) {
          bestVal = p.rawValue.trim();
          bestHint = `Matched "${p.rawKey}: ${bestVal}"`;
          break;
        }
      }
    }

    if (bestVal) {
      // Normalize value format for date, year, number, currency
      if (field.type === 'date' || isDateField(field)) {
        bestVal = normalizeDateToDdMmYyyy(bestVal);
      } else if (field.type === 'year' || isYearField(field)) {
        const yrMatch = /\b(19\d{2}|20\d{2})\b/.exec(bestVal);
        if (yrMatch) bestVal = yrMatch[1];
      } else if (field.type === 'number' || field.type === 'currency') {
        const numClean = bestVal.replace(/[^0-9.-]+/g, '');
        if (numClean && !Number.isNaN(Number(numClean))) {
          bestVal = numClean;
        }
      }

      matchedKeySet.add(field.key);
      matchedItems.push({
        fieldKey: field.key,
        fieldLabel: field.label,
        suggestedValue: bestVal,
        sourceHint: bestHint,
      });

      // Cascade linked dropdowns automatically!
      const linkResult = resolveDropdownLinksAutoFill(
        field.key,
        bestVal,
        params.fields,
        workingValues
      );
      workingValues = linkResult.updatedValues;

      for (const autoKey of linkResult.autoFilledKeys) {
        if (!matchedKeySet.has(autoKey)) {
          const targetField = params.fields.find((f) => f.key === autoKey);
          const autoVal = workingValues[autoKey];
          if (targetField && autoVal) {
            matchedKeySet.add(autoKey);
            matchedItems.push({
              fieldKey: targetField.key,
              fieldLabel: targetField.label,
              suggestedValue: autoVal,
              sourceHint: `Auto-linked from ${field.label} (${bestVal})`,
              isLinkedAutoFill: true,
            });
          }
        }
      }
    }
  }

  return {
    matchedItems,
    mergedValues: workingValues,
  };
}



