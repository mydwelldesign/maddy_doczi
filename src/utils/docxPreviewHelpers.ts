export const OFFICE_MIME_TYPES: Record<'docx' | 'xlsx' | 'zip', string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

/**
 * Converts a base64-encoded generated Office file into an exact unmodified Blob
 * so the same binary can be reused for both in-browser preview and download.
 */
export function base64ToOfficeBlob(
  base64Data: string,
  fileType: 'docx' | 'xlsx' | 'zip'
): Blob {
  const cleanBase64 = base64Data.includes(',')
    ? base64Data.slice(base64Data.indexOf(',') + 1)
    : base64Data;
  const binary = atob(cleanBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: OFFICE_MIME_TYPES[fileType] });
}

/**
 * Downloads an exact Blob to the user's device and cleans up the temporary object URL.
 */
export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Verifies the first 4 bytes of a DOCX Blob match the OOXML ZIP header (PK\x03\x04)
 * so empty or corrupted inputs fail gracefully before passing to docx-preview.
 */
export async function validateDocxBlobHeader(blob: Blob): Promise<boolean> {
  if (!blob || blob.size < 4) return false;
  try {
    const headerBuf = await blob.slice(0, 4).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    return (
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 0x03 &&
      bytes[3] === 0x04
    );
  } catch {
    return false;
  }
}

const DISALLOWED_TAGS = new Set([
  'SCRIPT',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'APPLET',
  'FORM',
  'BASE',
  'META',
  'LINK',
]);

const SAFE_DATA_IMAGE_PREFIXES = [
  'data:image/png;',
  'data:image/jpeg;',
  'data:image/jpg;',
  'data:image/gif;',
  'data:image/webp;',
  'data:image/bmp;',
];

function isSafeRenderedUrl(rawUrl: string, attrName: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();

  // Block dangerous scriptable schemes unconditionally
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:application/') ||
    lower.startsWith('data:image/svg')
  ) {
    return false;
  }

  if (lower.startsWith('data:')) {
    return (
      attrName === 'src' &&
      SAFE_DATA_IMAGE_PREFIXES.some((prefix) => lower.startsWith(prefix))
    );
  }

  if (
    lower.startsWith('blob:') ||
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('#')
  ) {
    return true;
  }

  // Relative fragment/path with no scheme
  return !/^[a-z][a-z0-9+.-]*:/i.test(trimmed);
}

/**
 * Defense-in-depth DOM sanitizer run immediately after docx-preview renders Word XML.
 * Strips executable elements, inline event handlers, and unsafe URL schemes while preserving
 * all legitimate Word typography, styles, tables, margins, headers, footers, and raster images.
 */
export function sanitizeRenderedDocxDom(container: HTMLElement): void {
  const nodes = Array.from(container.querySelectorAll('*'));
  for (const el of nodes) {
    if (DISALLOWED_TAGS.has(el.tagName.toUpperCase())) {
      el.remove();
      continue;
    }

    const attrs = Array.from(el.attributes);
    for (const attr of attrs) {
      const nameLower = attr.name.toLowerCase();
      if (nameLower.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }

      if (
        nameLower === 'href' ||
        nameLower === 'src' ||
        nameLower === 'xlink:href' ||
        nameLower === 'action' ||
        nameLower === 'formaction'
      ) {
        if (!isSafeRenderedUrl(attr.value, nameLower)) {
          el.removeAttribute(attr.name);
        }
      }
    }

    if (el.tagName.toUpperCase() === 'A') {
      const href = el.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    }
  }
}

export interface MeasuredDocxPages {
  pageCount: number;
  firstPageWidthPx: number;
  firstPageHeightPx: number;
  pageElements: HTMLElement[];
}

/**
 * Inspects rendered paper sheets (`section.doczi-docx`) produced by docx-preview
 * to compute accurate page count and natural dimensions for Fit to Width / Fit to Page.
 */
export function measureDocxPages(container: HTMLElement): MeasuredDocxPages {
  const sections = Array.from(
    container.querySelectorAll<HTMLElement>('section.doczi-docx')
  );
  if (sections.length === 0) {
    const fallbackW = Math.max(container.scrollWidth || 794, 480);
    const fallbackH = Math.max(container.scrollHeight || 1123, 600);
    return {
      pageCount: 1,
      firstPageWidthPx: fallbackW,
      firstPageHeightPx: fallbackH,
      pageElements: [],
    };
  }

  const first = sections[0];
  const rect = first.getBoundingClientRect();
  const naturalW = Math.max(first.offsetWidth || rect.width || 794, 320);
  const naturalH = Math.max(first.offsetHeight || rect.height || 1123, 400);

  return {
    pageCount: sections.length,
    firstPageWidthPx: naturalW,
    firstPageHeightPx: naturalH,
    pageElements: sections,
  };
}
