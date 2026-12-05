import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToOfficeBlob,
  OFFICE_MIME_TYPES,
  sanitizeRenderedDocxDom,
  validateDocxBlobHeader,
} from './docxPreviewHelpers.ts';

class MockElement {
  tagName: string;
  removed = false;
  private attrs = new Map<string, string>();
  children: MockElement[] = [];

  constructor(tagName: string, attrs: Record<string, string> = {}) {
    this.tagName = tagName.toUpperCase();
    for (const [k, v] of Object.entries(attrs)) {
      this.attrs.set(k, v);
    }
  }

  get attributes(): Array<{ name: string; value: string }> {
    return Array.from(this.attrs.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }

  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }

  remove(): void {
    this.removed = true;
  }

  querySelectorAll(): MockElement[] {
    const out: MockElement[] = [];
    const visit = (nodes: MockElement[]) => {
      for (const n of nodes) {
        out.push(n);
        visit(n.children);
      }
    };
    visit(this.children);
    return out;
  }
}

describe('docxPreviewHelpers', () => {
  it('converts base64 DOCX and XLSX strings to exact unmodified Blobs with proper MIME types', async () => {
    // ZIP magic bytes PK\x03\x04 followed by payload
    const raw = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);
    const b64 = Buffer.from(raw).toString('base64');

    const docxBlob = base64ToOfficeBlob(b64, 'docx');
    assert.equal(docxBlob.type, OFFICE_MIME_TYPES.docx);
    const outBytes = new Uint8Array(await docxBlob.arrayBuffer());
    assert.deepEqual(Array.from(outBytes), Array.from(raw));

    const xlsxBlob = base64ToOfficeBlob(`data:application/octet-stream;base64,${b64}`, 'xlsx');
    assert.equal(xlsxBlob.type, OFFICE_MIME_TYPES.xlsx);
    assert.equal(xlsxBlob.size, raw.length);
  });

  it('validates OOXML ZIP magic header and rejects corrupted or empty DOCX Blobs', async () => {
    const validBlob = new Blob([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00])], {
      type: OFFICE_MIME_TYPES.docx,
    });
    const invalidBlob = new Blob(['Not a valid Word archive'], {
      type: OFFICE_MIME_TYPES.docx,
    });
    const emptyBlob = new Blob([], { type: OFFICE_MIME_TYPES.docx });

    assert.equal(await validateDocxBlobHeader(validBlob), true);
    assert.equal(await validateDocxBlobHeader(invalidBlob), false);
    assert.equal(await validateDocxBlobHeader(emptyBlob), false);
  });

  it('sanitizes executable tags, inline handlers, and unsafe URLs while preserving Word raster images and safe links', () => {
    const root = new MockElement('div');
    const script = new MockElement('script');
    const iframe = new MockElement('iframe', { src: 'https://evil.example' });
    const badLink = new MockElement('a', {
      href: 'javascript:alert(1)',
      onclick: 'steal()',
    });
    const goodLink = new MockElement('a', { href: 'https://example.com/docs' });
    const badSvgImg = new MockElement('img', {
      src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      onerror: 'alert(1)',
    });
    const goodPngImg = new MockElement('img', {
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      style: 'width: 120px;',
    });

    root.children.push(script, iframe, badLink, goodLink, badSvgImg, goodPngImg);

    sanitizeRenderedDocxDom(root as unknown as HTMLElement);

    assert.equal(script.removed, true);
    assert.equal(iframe.removed, true);
    assert.equal(badLink.getAttribute('href'), null);
    assert.equal(badLink.getAttribute('onclick'), null);
    assert.equal(goodLink.getAttribute('href'), 'https://example.com/docs');
    assert.equal(goodLink.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(goodLink.getAttribute('target'), '_blank');
    assert.equal(badSvgImg.getAttribute('src'), null);
    assert.equal(badSvgImg.getAttribute('onerror'), null);
    assert.ok(goodPngImg.getAttribute('src')?.startsWith('data:image/png;base64,'));
    assert.equal(goodPngImg.getAttribute('style'), 'width: 120px;');
  });
});
