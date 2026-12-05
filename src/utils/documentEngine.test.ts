import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPlaceholderLabel,
  suggestFieldType,
  stitchDocxXmlRuns,
  extractPlaceholdersFromFile,
  generateCompletedDocumentBase64,
  extractPreviewContent,
  validateFormValues,
  formatCurrencyValue,
  detectImageMetadata,
  calculateAspectRatioString,
  calculateDefaultInsertionDimensions,
  convertDimensionUnit,
  createSampleDocxTemplateBase64,
  createSampleXlsxTemplateBase64,
  buildCombinedTemplateFields,
  validateCombinedBatchValues,
  deduplicateOutputFileNames,
  createBatchZipBase64,
  executeBatchDocumentGeneration,
  computeActualPlatformCounts,
  getCurrentLocalDateDdMmYyyy,
  getCurrentLocalYearYyyy,
  applyAutomaticDateAndYearDefaults,
  normalizeDateToDdMmYyyy,
  resolveDropdownLinksAutoFill,
  syncDropdownLinksOnOptionRename,
  syncDropdownLinksOnOptionDelete,
  syncDropdownLinksOnTypeChange,
  filterAndGroupTemplatesForDrawer,
  groupTemplatesByVaultFolders,
  moveTemplateFieldByOffset,
  normalizeTemplateFieldsOrder,
  partitionCombinedFieldsForVerticalForm,
  reorderTemplateFields,
  extractAndMatchFormValuesFromReferenceFile,
} from './documentEngine.ts';
import type {
  DocumentTemplate,
  OrganizationMemberRecord,
  OrganizationRecord,
} from '../types/doczi.ts';

test('formatCurrencyValue formats Indian INR and western currencies correctly', () => {
  // Test INR Indian numbering system (e.g. ₹12,50,000.50)
  assert.equal(formatCurrencyValue(1250000.5, 'INR', 2), '₹12,50,000.50');
  assert.equal(formatCurrencyValue('1250000.50', 'INR', 2), '₹12,50,000.50');
  assert.equal(formatCurrencyValue(10000000, 'INR', 2), '₹1,00,00,000.00'); // 1 crore
  assert.equal(formatCurrencyValue(50000, 'INR', 2), '₹50,000.00');
  assert.equal(formatCurrencyValue(999, 'INR', 2), '₹999.00');

  // Test USD
  assert.equal(formatCurrencyValue(1250000.5, 'USD', 2), '$1,250,000.50');

  // Test EUR
  assert.equal(formatCurrencyValue(1250000.5, 'EUR', 2), '€1,250,000.50');

  // Test GBP
  assert.equal(formatCurrencyValue(1250000.5, 'GBP', 2), '£1,250,000.50');

  // Test configurable precision
  assert.equal(formatCurrencyValue(1250000.5, 'INR', 0), '₹12,50,001');
  assert.equal(formatCurrencyValue(1250000.5, 'USD', 3), '$1,250,000.500');

  // Test negative values
  assert.equal(formatCurrencyValue(-5000, 'INR', 2, true), '-₹5,000.00');
  assert.equal(formatCurrencyValue(-5000, 'INR', 2, false), '₹5,000.00');
});

test('suggestFieldType recommends image_upload and currency accurately', () => {
  // Image Upload keywords
  assert.equal(suggestFieldType('company_logo').type, 'image_upload');
  assert.equal(suggestFieldType('site_photo').type, 'image_upload');
  assert.equal(suggestFieldType('signature_image').type, 'image_upload');
  assert.equal(suggestFieldType('inspector_headshot').type, 'image_upload');

  // Currency keywords
  const projCost = suggestFieldType('project_cost');
  assert.equal(projCost.type, 'currency');
  assert.equal(projCost.currencyCode, 'INR');

  const invAmt = suggestFieldType('invoice_amount');
  assert.equal(invAmt.type, 'currency');

  const totVal = suggestFieldType('total_value');
  assert.equal(totVal.type, 'currency');

  // Standard Number keywords remain numbers
  assert.equal(suggestFieldType('plot_area').type, 'number');
  assert.equal(suggestFieldType('item_count').type, 'number');
  assert.equal(suggestFieldType('total_weight').type, 'number');

  // Existing types
  assert.equal(suggestFieldType('company_name').type, 'short_text');
  assert.equal(suggestFieldType('inspection_date').type, 'date');
  assert.equal(suggestFieldType('remarks').type, 'long_text');
  assert.equal(suggestFieldType('application_type').type, 'dropdown');
  assert.equal(suggestFieldType('is_compliant').type, 'yes_no_na');
});

test('calculateAspectRatioString and unit conversion operate cleanly at 96 DPI', () => {
  assert.equal(calculateAspectRatioString(1200, 900), '4:3');
  assert.equal(calculateAspectRatioString(1920, 1080), '16:9');
  assert.equal(calculateAspectRatioString(800, 800), '1:1');
  assert.equal(calculateAspectRatioString(600, 400), '3:2');

  // Conversion without physical jumping
  assert.equal(convertDimensionUnit(4.0, 'in', 'px', 96), 384);
  assert.equal(convertDimensionUnit(384, 'px', 'in', 96), 4.0);

  // Default insertion fitting (e.g. 1200x900 at 96 DPI is 12.5x9.375 in, scales down to fit page)
  const fit = calculateDefaultInsertionDimensions(1200, 900, 5.5, 4.0, 96);
  assert.ok(fit.widthInches <= 5.5);
  assert.ok(fit.heightInches <= 4.0);
  assert.equal((fit.widthInches / fit.heightInches).toFixed(1), (4 / 3).toFixed(1));
});

test('detectImageMetadata parses valid PNG and rejects invalid images', () => {
  // Construct minimal valid 2x2 PNG binary
  // PNG signature + IHDR chunk (width=2, height=2, depth=8, color=6) + IEND
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG signature
    0x00, 0x00, 0x00, 0x0d, // IHDR length = 13
    0x49, 0x48, 0x44, 0x52, // "IHDR"
    0x00, 0x00, 0x04, 0xb0, // width = 1200
    0x00, 0x00, 0x03, 0x84, // height = 900
    0x08, 0x06, 0x00, 0x00, 0x00, // bit depth, color type, compression, filter, interlace
    0x00, 0x00, 0x00, 0x00, // CRC placeholder
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82 // IEND
  ]);

  const meta = detectImageMetadata(pngBytes);
  assert.equal(meta.originalWidth, 1200);
  assert.equal(meta.originalHeight, 900);
  assert.equal(meta.aspectRatio, '4:3');
  assert.equal(meta.mimeType, 'image/png');
  assert.equal(meta.hasDpiMetadata, false);
  assert.equal(meta.dpi, 96); // Fallback DPI

  // Test rejection of corrupted / non-image data
  assert.throws(() => {
    detectImageMetadata(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
  }, /Unsupported or corrupted image file/);
});

test('stitchDocxXmlRuns merges placeholders split across multiple XML runs while preserving surrounding text', () => {
  const splitXml = `<w:p><w:r><w:t>Hello </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>{{company_</w:t></w:r><w:r><w:t>name}}</w:t></w:r><w:r><w:t> on plot {{plot_</w:t></w:r><w:r><w:t>number}}!</w:t></w:r></w:p>`;
  const stitched = stitchDocxXmlRuns(splitXml);
  assert.ok(stitched.includes('{{company_name}}'), 'Should stitch {{company_name}} into one <w:t>');
  assert.ok(stitched.includes('{{plot_number}}'), 'Should stitch {{plot_number}} into one <w:t>');
});

test('DOCX extraction deduplicates repeated placeholders, reads headers/tables/footers, and preserves order', async () => {
  const sampleDocxBase64 = await createSampleDocxTemplateBase64('inspection');
  const result = await extractPlaceholdersFromFile(sampleDocxBase64, 'docx');

  assert.equal(result.fileType, 'docx');
  assert.equal(result.placeholderCount, 7);
  assert.equal(result.hasTables, true);
  assert.equal(result.hasHeadersFooters, true);
  assert.deepEqual(
    result.fields.map((f) => f.key),
    [
      'company_name',
      'application_type',
      'plot_number',
      'plot_area',
      'inspection_date',
      'is_compliant',
      'remarks',
    ]
  );
});

test('DOCX generation replaces all placeholders across headers, body, tables, and footers', async () => {
  const sampleDocxBase64 = await createSampleDocxTemplateBase64('inspection');
  const extracted = await extractPlaceholdersFromFile(sampleDocxBase64, 'docx');

  const values: Record<string, string> = {
    company_name: 'Aurora Logistics Ltd.',
    application_type: 'New Commercial Permit',
    plot_number: 'PLT-409B',
    plot_area: '2450.5',
    inspection_date: '2026-10-18',
    is_compliant: 'Yes',
    remarks: 'All fire safety corridors verified and clear.',
  };

  const preview = await extractPreviewContent('docx', sampleDocxBase64, extracted.fields, values);
  assert.ok(preview.headerText?.includes('Aurora Logistics Ltd.'));
  assert.ok(preview.footerText?.includes('PLT-409B'));
  assert.ok(preview.footerText?.includes('18/10/2026'));
  assert.ok(preview.tables[0].some((row) => row.includes('2450.50')));

  // Verify zero unreplaced placeholders remain in generated DOCX binary
  const completedBase64 = await generateCompletedDocumentBase64(
    sampleDocxBase64,
    'docx',
    extracted.fields,
    values
  );
  const afterExtraction = await extractPlaceholdersFromFile(completedBase64, 'docx');
  assert.equal(afterExtraction.placeholderCount, 0);
});

test('XLSX extraction scans multiple sheets including hidden sheets and ignores formulas', async () => {
  const sampleXlsxBase64 = await createSampleXlsxTemplateBase64();
  const result = await extractPlaceholdersFromFile(sampleXlsxBase64, 'xlsx');

  assert.equal(result.fileType, 'xlsx');
  assert.equal(result.placeholderCount, 7);
  assert.deepEqual(
    result.fields.map((f) => f.key),
    [
      'company_name',
      'plot_number',
      'plot_area',
      'inspection_date',
      'application_type',
      'remarks',
      'is_compliant',
    ]
  );

  // Verify hidden sheet placeholder location was recorded
  const isCompliantField = result.fields.find((f) => f.key === 'is_compliant');
  assert.ok(
    isCompliantField?.locations.some((loc) => loc.includes('Compliance Ledger (Hidden)')),
    'Should detect placeholder in hidden worksheet'
  );
});

test('XLSX generation replaces placeholders across sheets while preserving Excel formulas', async () => {
  const sampleXlsxBase64 = await createSampleXlsxTemplateBase64();
  const extracted = await extractPlaceholdersFromFile(sampleXlsxBase64, 'xlsx');

  const values: Record<string, string> = {
    company_name: 'Horizon Industrial Group',
    plot_number: 'IND-88',
    plot_area: '1500',
    inspection_date: '2026-10-18',
    application_type: 'Site Expansion',
    remarks: 'Approved for phase 2 warehouse construction.',
    is_compliant: 'Yes',
  };

  const preview = await extractPreviewContent('xlsx', sampleXlsxBase64, extracted.fields, values);
  const sheet1 = preview.sheets?.[0];
  assert.ok(sheet1);
  // Check that formula cell in row 7 is still preserved as a formula
  const formulaCell = sheet1.rows.flat().find((c) => c.cellRef === 'B7');
  assert.equal(formulaCell?.isFormula, true);
  assert.equal(formulaCell?.formula, '=VALUE(B4)*145.50');

  // Check that hidden sheet had its multi-placeholder string replaced
  const sheet2 = preview.sheets?.[1];
  const auditHeader = sheet2?.rows[0]?.[0]?.value;
  assert.equal(auditHeader, 'Audit Record for Horizon Industrial Group on Plot IND-88');
});

test('validateFormValues catches missing required fields and invalid number/date inputs', () => {
  const fields = [
    {
      key: 'company_name',
      label: 'Company Name',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'plot_area',
      label: 'Total Plot Area (sq.m)',
      type: 'number' as const,
      required: true,
      options: [],
      precision: 2,
      locations: ['Table'],
    },
  ];

  const badValidation = validateFormValues(fields, {
    company_name: '',
    plot_area: 'not-a-number',
  });
  assert.equal(badValidation.valid, false);
  assert.ok(badValidation.errors.company_name);
  assert.ok(badValidation.errors.plot_area);

  const goodValidation = validateFormValues(fields, {
    company_name: 'Doczi Ventures',
    plot_area: '1250.75',
  });
  assert.equal(goodValidation.valid, true);
  assert.deepEqual(goodValidation.errors, {});
});

test('validateFormValues handles currency validation and negative rejection', () => {
  const currencyField = {
    key: 'project_cost',
    label: 'Project Cost',
    type: 'currency' as const,
    currencyCode: 'INR' as const,
    allowNegative: false,
    required: true,
    options: [],
    precision: 2,
    locations: ['Table'],
  };

  // Rejects invalid text
  const badNum = validateFormValues([currencyField], { project_cost: 'abc' });
  assert.equal(badNum.valid, false);
  assert.ok(badNum.errors.project_cost);

  // Rejects negative when allowNegative is false
  const badNeg = validateFormValues([currencyField], { project_cost: '-15000' });
  assert.equal(badNeg.valid, false);
  assert.ok(badNeg.errors.project_cost);

  // Accepts valid currency string
  const good = validateFormValues([currencyField], { project_cost: '1250000.50' });
  assert.equal(good.valid, true);
});

test('validateFormValues handles image_upload validation', () => {
  const imageField = {
    key: 'company_logo',
    label: 'Company Logo',
    type: 'image_upload' as const,
    required: true,
    options: [],
    locations: ['Header'],
  };

  // Catches missing image when required
  const missing = validateFormValues([imageField], { company_logo: '' });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.company_logo);

  // Rejects corrupted payload JSON
  const corrupted = validateFormValues([imageField], { company_logo: 'not-json' });
  assert.equal(corrupted.valid, false);
  assert.ok(corrupted.errors.company_logo);

  // Accepts valid ImageValuePayload JSON
  const validPayload = JSON.stringify({
    base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    fileName: 'logo.png',
    fileSize: 1200,
    mimeType: 'image/png',
    originalWidth: 400,
    originalHeight: 300,
    aspectRatio: '4:3',
    insertWidth: 4.0,
    insertHeight: 3.0,
    unit: 'in',
    lockAspectRatio: true,
  });
  const good = validateFormValues([imageField], { company_logo: validPayload });
  assert.equal(good.valid, true);
});

test('DOCX generation embeds image drawing with DrawingML and EMUs replacing {{company_logo}}', async () => {
  // Create a minimal docx template containing {{company_logo}} and {{project_cost}}
  const sampleDocx = await createSampleDocxTemplateBase64('inspection');
  const extracted = await extractPlaceholdersFromFile(sampleDocx, 'docx');

  // Add {{company_logo}} and {{project_cost}} to fields
  const fields = [
    ...extracted.fields,
    {
      key: 'project_cost',
      label: 'Project Cost',
      type: 'currency' as const,
      currencyCode: 'INR' as const,
      required: true,
      options: [],
      precision: 2,
      locations: ['Body'],
    },
    {
      key: 'company_logo',
      label: 'Company Logo',
      type: 'image_upload' as const,
      required: true,
      options: [],
      locations: ['Header'],
    },
  ];

  const imagePayload = JSON.stringify({
    base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR42mNk+M/AwMDEwMDAwAAAAAUABf4eY6kAAAAASUVORK5CYII=',
    fileName: 'official_crest.png',
    fileSize: 2048,
    mimeType: 'image/png',
    originalWidth: 600,
    originalHeight: 450,
    aspectRatio: '4:3',
    insertWidth: 4.0,
    insertHeight: 3.0,
    unit: 'in',
    lockAspectRatio: true,
  });

  const values: Record<string, string> = {
    company_name: 'Metro City Utilities',
    application_type: 'New Commercial Permit',
    plot_number: 'PLT-100',
    plot_area: '2500',
    inspection_date: '2026-10-18',
    is_compliant: 'Yes',
    remarks: 'Approved with standard conditions.',
    project_cost: '1250000.50',
    company_logo: imagePayload,
  };

  const completedBase64 = await generateCompletedDocumentBase64(
    sampleDocx,
    'docx',
    fields,
    values
  );

  assert.ok(completedBase64.length > 500, 'Should generate completed document base64');
  // Check that media and content types were embedded
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(completedBase64, { base64: true });
  assert.ok(zip.file('word/media/image_company_logo.png'), 'Embedded image media should exist in word/media/');
  const relsXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
  assert.ok(relsXml?.includes('image_company_logo.png'), 'Relationship should link to media');
});

/* ============================================================================
 * SMART MULTI-TEMPLATE COMBINED FORM & BATCH GENERATION TESTS
 * ========================================================================== */

test('buildCombinedTemplateFields deduplicates shared placeholders in first-appearance order across 3 templates', () => {
  // Exact scenario from prompt Section 2:
  // Template A: {{company_name}}, {{plot_number}}, {{plot_area}}
  // Template B: {{company_name}}, {{plot_number}}, {{inspection_date}}
  // Template C: {{company_name}}, {{plot_area}}, {{project_cost}}
  const makeTemplate = (
    id: string,
    name: string,
    keys: { key: string; type: 'short_text' | 'number' | 'date' | 'currency' }[]
  ): DocumentTemplate => ({
    id,
    organizationId: 'org_doczi_test',
    name,
    description: '',
    fileName: `${id}.docx`,
    fileSize: 1024,
    fileType: 'docx',
    fileBase64: '',
    placeholderCount: keys.length,
    fields: keys.map((k) => ({
      key: k.key,
      label: formatPlaceholderLabel(k.key),
      type: k.type,
      required: true,
      options: [],
      currencyCode: k.type === 'currency' ? 'INR' : undefined,
      precision: k.type === 'number' || k.type === 'currency' ? 2 : undefined,
      locations: ['Body'],
    })),
    status: 'published',
    version: 1,
    createdBy: 'usr_test',
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  });

  const tmplA = makeTemplate('tmpl_a', 'Template A', [
    { key: 'company_name', type: 'short_text' },
    { key: 'plot_number', type: 'short_text' },
    { key: 'plot_area', type: 'number' },
  ]);
  const tmplB = makeTemplate('tmpl_b', 'Template B', [
    { key: 'company_name', type: 'short_text' },
    { key: 'plot_number', type: 'short_text' },
    { key: 'inspection_date', type: 'date' },
  ]);
  const tmplC = makeTemplate('tmpl_c', 'Template C', [
    { key: 'company_name', type: 'short_text' },
    { key: 'plot_area', type: 'number' },
    { key: 'project_cost', type: 'currency' },
  ]);

  const { combinedFields, allConflicts, hasBlockingConflicts } =
    buildCombinedTemplateFields([tmplA, tmplB, tmplC]);

  assert.equal(hasBlockingConflicts, false);
  assert.equal(allConflicts.length, 0);
  assert.equal(combinedFields.length, 5);
  assert.deepEqual(
    combinedFields.map((cf) => cf.key),
    [
      'company_name',
      'plot_number',
      'plot_area',
      'inspection_date',
      'project_cost',
    ]
  );

  // Verify usage tracking per field
  assert.equal(combinedFields[0].usedInTemplates.length, 3); // company_name used in A, B, C
  assert.equal(combinedFields[1].usedInTemplates.length, 2); // plot_number used in A, B
  assert.equal(combinedFields[2].usedInTemplates.length, 2); // plot_area used in A, C
  assert.equal(combinedFields[3].usedInTemplates.length, 1); // inspection_date used in B
  assert.equal(combinedFields[4].usedInTemplates.length, 1); // project_cost used in C
});

test('buildCombinedTemplateFields detects blocking data type conflicts and resolvable currency conflicts without mutating templates', () => {
  const tmpl1: DocumentTemplate = {
    id: 't1',
    organizationId: 'org_1',
    name: 'Word Template 1',
    description: '',
    fileName: 't1.docx',
    fileSize: 500,
    fileType: 'docx',
    fileBase64: '',
    placeholderCount: 2,
    fields: [
      {
        key: 'reference_code',
        label: 'Reference Code',
        type: 'number',
        required: true,
        options: [],
        precision: 0,
        locations: ['Body'],
      },
      {
        key: 'project_cost',
        label: 'Project Cost',
        type: 'currency',
        currencyCode: 'INR',
        required: true,
        options: [],
        precision: 2,
        locations: ['Body'],
      },
    ],
    status: 'published',
    version: 1,
    createdBy: 'u1',
    createdAt: '',
    updatedAt: '',
  };

  const tmpl2: DocumentTemplate = {
    id: 't2',
    organizationId: 'org_1',
    name: 'Excel Template 2',
    description: '',
    fileName: 't2.xlsx',
    fileSize: 500,
    fileType: 'xlsx',
    fileBase64: '',
    placeholderCount: 2,
    fields: [
      {
        key: 'reference_code',
        label: 'Reference Date',
        type: 'date', // Incompatible with 'number' in tmpl1
        required: true,
        options: [],
        locations: ['Sheet1!A1'],
      },
      {
        key: 'project_cost',
        label: 'Project Cost USD',
        type: 'currency',
        currencyCode: 'USD', // Resolvable currency difference with 'INR' in tmpl1
        required: true,
        options: [],
        precision: 2,
        locations: ['Sheet1!B2'],
      },
    ],
    status: 'published',
    version: 1,
    createdBy: 'u1',
    createdAt: '',
    updatedAt: '',
  };

  const { allConflicts, hasBlockingConflicts } = buildCombinedTemplateFields([
    tmpl1,
    tmpl2,
  ]);

  assert.equal(hasBlockingConflicts, true);
  const blocking = allConflicts.find((c) => c.key === 'reference_code');
  assert.ok(blocking);
  assert.equal(blocking.severity, 'blocking');
  assert.equal(blocking.conflictKind, 'type_mismatch');

  const resolvable = allConflicts.find((c) => c.key === 'project_cost');
  assert.ok(resolvable);
  assert.equal(resolvable.severity, 'resolvable');
  assert.equal(resolvable.conflictKind, 'currency_mismatch');
  assert.deepEqual(resolvable.availableCurrencyChoices, ['INR', 'USD']);

  // Verify saved template configurations were never mutated
  assert.equal(tmpl1.fields[1].currencyCode, 'INR');
  assert.equal(tmpl2.fields[1].currencyCode, 'USD');

  // Verify validateCombinedBatchValues blocks generation when blocking conflict exists
  const validation = validateCombinedBatchValues([tmpl1, tmpl2], {
    reference_code: '2026-10-18',
    project_cost: '50000',
  });
  assert.equal(validation.valid, false);
  assert.equal(validation.blockingConflicts.length, 1);
});

test('executeBatchDocumentGeneration generates 2 Word + 1 Excel templates simultaneously, applies shared values, and packages a valid ZIP archive', async () => {
  const docx1B64 = await createSampleDocxTemplateBase64('inspection');
  const docx1Ext = await extractPlaceholdersFromFile(docx1B64, 'docx');

  const docx2B64 = await createSampleDocxTemplateBase64('clearance_memo');
  const docx2Ext = await extractPlaceholdersFromFile(docx2B64, 'docx');

  const xlsx1B64 = await createSampleXlsxTemplateBase64();
  const xlsx1Ext = await extractPlaceholdersFromFile(xlsx1B64, 'xlsx');

  const templates: DocumentTemplate[] = [
    {
      id: 'tmpl_word_1',
      organizationId: 'org_doczi_test',
      name: 'Commercial Plot Inspection Certificate',
      description: '',
      fileName: 'Inspection.docx',
      fileSize: 1000,
      fileType: 'docx',
      fileBase64: docx1B64,
      placeholderCount: docx1Ext.placeholderCount,
      fields: docx1Ext.fields,
      status: 'published',
      version: 1,
      createdBy: 'usr_1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'tmpl_word_2',
      organizationId: 'org_doczi_test',
      name: 'Plot Handover & Financial Clearance Memo',
      description: '',
      fileName: 'Clearance_Memo.docx',
      fileSize: 1000,
      fileType: 'docx',
      fileBase64: docx2B64,
      placeholderCount: docx2Ext.placeholderCount,
      fields: docx2Ext.fields,
      status: 'published',
      version: 1,
      createdBy: 'usr_1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'tmpl_excel_1',
      organizationId: 'org_doczi_test',
      name: 'Land Valuation & Lease Schedule',
      description: '',
      fileName: 'Valuation.xlsx',
      fileSize: 1000,
      fileType: 'xlsx',
      fileBase64: xlsx1B64,
      placeholderCount: xlsx1Ext.placeholderCount,
      fields: xlsx1Ext.fields,
      status: 'published',
      version: 1,
      createdBy: 'usr_1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  // Shared values entered ONCE across all 3 templates
  const sharedValues: Record<string, string> = {
    company_name: 'Stellar Infrastructure Pvt. Ltd.',
    plot_number: 'PLT-909-WEST',
    plot_area: '3600.75',
    inspection_date: '2026-10-20',
    application_type: 'New Commercial Permit',
    is_compliant: 'Yes',
    remarks: 'Multi-template batch verification passed.',
    project_cost: '1250000.50',
  };

  const summary = await executeBatchDocumentGeneration(templates, sharedValues);

  assert.equal(summary.totalRequested, 3);
  assert.equal(summary.successCount, 3);
  assert.equal(summary.failedCount, 0);
  assert.ok(summary.batchId.startsWith('batch_'));
  assert.ok(summary.zipBase64, 'Should generate a batch ZIP archive in Base64');

  // Verify all 3 generated documents have zero unreplaced placeholders and contain the shared values
  for (const res of summary.results) {
    assert.equal(res.status, 'success');
    assert.ok(res.fileBase64);
    const checkExt = await extractPlaceholdersFromFile(res.fileBase64, res.fileType);
    assert.equal(checkExt.placeholderCount, 0, `Template ${res.templateName} should have 0 remaining placeholders`);
  }

  // Verify currency formatting in Clearance Memo (.docx)
  const memoPreview = await extractPreviewContent(
    'docx',
    docx2B64,
    docx2Ext.fields,
    sharedValues
  );
  const memoTableFlat = memoPreview.tables.flat(2).join(' ');
  assert.ok(
    memoTableFlat.includes('₹12,50,000.50'),
    'Clearance Memo should contain formatted INR currency ₹12,50,000.50'
  );
  assert.ok(
    memoPreview.headerText?.includes('Stellar Infrastructure Pvt. Ltd.'),
    'Clearance Memo header should contain shared company_name'
  );

  // Verify ZIP archive contains all 3 distinct files with valid binaries
  const JSZip = (await import('jszip')).default;
  const batchZip = await JSZip.loadAsync(summary.zipBase64!, { base64: true });
  const zipFileNames = Object.keys(batchZip.files);
  assert.equal(zipFileNames.length, 3);
  assert.ok(zipFileNames.some((n) => n.endsWith('.docx')));
  assert.ok(zipFileNames.some((n) => n.endsWith('.xlsx')));
});

test('executeBatchDocumentGeneration isolates partial failures without discarding successful documents and deduplicates filenames', async () => {
  const validDocxB64 = await createSampleDocxTemplateBase64('inspection');
  const validExt = await extractPlaceholdersFromFile(validDocxB64, 'docx');

  // Create 2 valid templates with the same display name (to test filename deduplication) + 1 corrupted template
  const templates: DocumentTemplate[] = [
    {
      id: 't_ok_1',
      organizationId: 'org_doczi_test',
      name: 'Standard Report',
      description: '',
      fileName: 'Report_A.docx',
      fileSize: 1000,
      fileType: 'docx',
      fileBase64: validDocxB64,
      placeholderCount: validExt.placeholderCount,
      fields: validExt.fields,
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 't_corrupt_2',
      organizationId: 'org_doczi_test',
      name: 'Corrupted Template',
      description: '',
      fileName: 'Corrupt.docx',
      fileSize: 100,
      fileType: 'docx',
      fileBase64: 'NOT_A_VALID_BASE64_ZIP_ARCHIVE',
      placeholderCount: validExt.placeholderCount,
      fields: validExt.fields,
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 't_ok_3',
      organizationId: 'org_doczi_test',
      name: 'Standard Report', // Duplicate template name to verify filename deduplication
      description: '',
      fileName: 'Report_B.docx',
      fileSize: 1000,
      fileType: 'docx',
      fileBase64: validDocxB64,
      placeholderCount: validExt.placeholderCount,
      fields: validExt.fields,
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const values: Record<string, string> = {
    company_name: 'Resilience Test Corp',
    application_type: 'New Commercial Permit',
    plot_number: 'PLT-500',
    plot_area: '1800',
    inspection_date: '2026-10-20',
    is_compliant: 'Yes',
    remarks: 'Testing partial failure isolation.',
  };

  const summary = await executeBatchDocumentGeneration(templates, values);

  assert.equal(summary.totalRequested, 3);
  assert.equal(summary.successCount, 2);
  assert.equal(summary.failedCount, 1);

  assert.equal(summary.results[0].status, 'success');
  assert.equal(summary.results[0].outputFileName, 'Standard_Report_Completed.docx');

  assert.equal(summary.results[1].status, 'failed');
  assert.ok(summary.results[1].errorMessage);

  assert.equal(summary.results[2].status, 'success');
  assert.equal(summary.results[2].outputFileName, 'Standard_Report_Completed_2.docx');

  // ZIP should contain the 2 successful documents
  assert.ok(summary.zipBase64);
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(summary.zipBase64!, { base64: true });
  assert.equal(Object.keys(zip.files).length, 2);
});

test('computeActualPlatformCounts starts at 0 organizations and 0 users on deployment and increments as organizations and users are added', () => {
  const initialOrgs: OrganizationRecord[] = [
    {
      id: 'org_doczi_test',
      organizationId: 'org_doczi_test',
      organizationName: 'Doczi Test Organization',
      name: 'Doczi Test Organization',
      registeredEmail: 'test@doczi.app',
      contactEmail: 'test@doczi.app',
      contactPerson: 'Doczi Test Administrator',
      contactMobile: '+1 (555) 019-2834',
      contactPhone: '+1 (555) 019-2834',
      status: 'Active',
      createdByUid: 'usr_test_doczi',
      initialAdminEmail: 'test@doczi.app',
      memberCount: 3,
      templateCount: 4,
      isTestOrg: true,
      ownerId: 'usr_test_doczi',
      createdAt: '2026-10-01T09:00:00.000Z',
      updatedAt: '2026-10-01T09:00:00.000Z',
    },
  ];

  const initialMembersByOrg: Record<string, OrganizationMemberRecord[]> = {
    org_doczi_test: [
      {
        id: 'usr_test_doczi',
        organizationId: 'org_doczi_test',
        uid: 'usr_test_doczi',
        name: 'Doczi Test Administrator',
        email: 'test@doczi.app',
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-01T09:00:00.000Z',
        invitedBy: 'usr_test_doczi',
        addedBy: 'usr_test_doczi',
        createdAt: '2026-10-01T09:00:00.000Z',
        updatedAt: '2026-10-01T09:00:00.000Z',
      },
      {
        id: 'usr_test_member_2',
        organizationId: 'org_doczi_test',
        uid: 'usr_test_member_2',
        name: 'Samira Patel (Field Inspector)',
        email: 'samira.user@doczi.app',
        role: 'user',
        status: 'Active',
        joinedAt: '2026-10-04T10:15:00.000Z',
        invitedBy: 'usr_test_doczi',
        addedBy: 'usr_test_doczi',
        createdAt: '2026-10-04T10:15:00.000Z',
        updatedAt: '2026-10-04T10:15:00.000Z',
      },
      {
        id: 'usr_test_member_3',
        organizationId: 'org_doczi_test',
        uid: 'usr_test_member_3',
        name: 'Liam O-Connor (Operations Admin)',
        email: 'liam.admin@doczi.app',
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-08T15:30:00.000Z',
        invitedBy: 'usr_test_doczi',
        addedBy: 'usr_test_doczi',
        createdAt: '2026-10-08T15:30:00.000Z',
        updatedAt: '2026-10-08T15:30:00.000Z',
      },
    ],
  };

  // 1. Fresh deployment state: 0 organizations, 0 users
  const initialCounts = computeActualPlatformCounts(initialOrgs, initialMembersByOrg);
  assert.equal(initialCounts.organizationCount, 0);
  assert.equal(initialCounts.userCount, 0);

  // 2. Provision a commercial organization with its initial admin
  const orgsAfterOneCreated: OrganizationRecord[] = [
    {
      id: 'org_nova_101',
      organizationId: 'org_nova_101',
      organizationName: 'Nova Construct Pvt Ltd',
      name: 'Nova Construct Pvt Ltd',
      registeredEmail: 'admin@novaconstruct.io',
      contactEmail: 'admin@novaconstruct.io',
      contactPerson: 'Arjun Mehta',
      contactMobile: '+91 98765 43210',
      contactPhone: '+91 98765 43210',
      status: 'Active',
      createdByUid: 'usr_init_101',
      initialAdminEmail: 'admin@novaconstruct.io',
      memberCount: 1,
      templateCount: 0,
      isTestOrg: false,
      ownerId: 'usr_init_101',
      createdAt: '2026-10-20T10:00:00.000Z',
      updatedAt: '2026-10-20T10:00:00.000Z',
    },
    ...initialOrgs,
  ];
  const membersAfterOneOrg: Record<string, OrganizationMemberRecord[]> = {
    ...initialMembersByOrg,
    org_nova_101: [
      {
        id: 'usr_init_101',
        organizationId: 'org_nova_101',
        uid: 'usr_init_101',
        name: 'Arjun Mehta',
        email: 'admin@novaconstruct.io',
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-20T10:00:00.000Z',
        invitedBy: 'usr_init_101',
        addedBy: 'usr_init_101',
        createdAt: '2026-10-20T10:00:00.000Z',
        updatedAt: '2026-10-20T10:00:00.000Z',
      },
    ],
  };

  const countsAfterOneOrg = computeActualPlatformCounts(
    orgsAfterOneCreated,
    membersAfterOneOrg
  );
  assert.equal(countsAfterOneOrg.organizationCount, 1);
  assert.equal(countsAfterOneOrg.userCount, 1);

  // 3. Invite an additional team member -> userCount becomes 2
  const membersAfterInvite: Record<string, OrganizationMemberRecord[]> = {
    ...membersAfterOneOrg,
    org_doczi_test: [
      ...initialMembersByOrg.org_doczi_test,
      {
        id: 'usr_202',
        organizationId: 'org_doczi_test',
        uid: 'usr_202',
        name: 'Nadia Al-Mansoor',
        email: 'nadia@company.com',
        role: 'user',
        status: 'Active',
        joinedAt: '2026-10-20T11:00:00.000Z',
        invitedBy: 'usr_test_doczi',
        addedBy: 'usr_test_doczi',
        createdAt: '2026-10-20T11:00:00.000Z',
        updatedAt: '2026-10-20T11:00:00.000Z',
      },
    ],
  };

  const countsAfterInvite = computeActualPlatformCounts(
    orgsAfterOneCreated,
    membersAfterInvite
  );
  assert.equal(countsAfterInvite.organizationCount, 1);
  assert.equal(countsAfterInvite.userCount, 2);
});

test('Automatic Current Date (DD/MM/YYYY) & Year (YYYY) smart detection, local prefill, and manual/admin preservation', () => {
  // 1. Local Date & Year formatting
  const refDate = new Date(2026, 9, 29); // Oct 29, 2026 in local time
  assert.equal(getCurrentLocalDateDdMmYyyy(refDate), '29/10/2026');
  assert.equal(getCurrentLocalYearYyyy(refDate), '2026');

  // Verify live local Date matches current system local Date
  const liveNow = new Date();
  const expectedLiveDate = `${String(liveNow.getDate()).padStart(2, '0')}/${String(
    liveNow.getMonth() + 1
  ).padStart(2, '0')}/${liveNow.getFullYear()}`;
  assert.equal(getCurrentLocalDateDdMmYyyy(), expectedLiveDate);
  assert.equal(getCurrentLocalYearYyyy(), String(liveNow.getFullYear()));

  // 2. Smart placeholder detection for Year and Date fields
  assert.equal(suggestFieldType('year').type, 'year');
  assert.equal(suggestFieldType('current_year').type, 'year');
  assert.equal(suggestFieldType('assessment_year').type, 'year');
  assert.equal(suggestFieldType('fiscal_year').type, 'year');
  assert.equal(suggestFieldType('financial_year').type, 'year');
  assert.equal(suggestFieldType('contract_year').type, 'year');
  assert.equal(suggestFieldType('inspection_date').type, 'date');
  assert.equal(suggestFieldType('effective_date').type, 'date');

  // 3. Automatic prefill without overwriting manual changes or admin defaults
  const fields = [
    {
      key: 'company_name',
      label: 'Company Name',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'inspection_date',
      label: 'Inspection Date',
      type: 'date' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'assessment_year',
      label: 'Assessment Year',
      type: 'year' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'configured_date',
      label: 'Configured Date',
      type: 'date' as const,
      required: true,
      options: [],
      defaultValue: '15/08/2026',
      locations: ['Body'],
    },
    {
      key: 'configured_year',
      label: 'Configured Year',
      type: 'year' as const,
      required: true,
      options: [],
      defaultValue: '2025',
      locations: ['Body'],
    },
  ];

  // Initial prefill on empty form state
  const prefilled = applyAutomaticDateAndYearDefaults(fields, {}, refDate);
  assert.equal(prefilled.inspection_date, '29/10/2026');
  assert.equal(prefilled.assessment_year, '2026');
  // Respects administrator-configured defaults
  assert.equal(prefilled.configured_date, '15/08/2026');
  assert.equal(prefilled.configured_year, '2025');
  assert.equal(prefilled.company_name, undefined);

  // User manually edits inspection_date and assessment_year -> must be preserved and never reset
  const manuallyEdited = {
    ...prefilled,
    company_name: 'Apex Infra',
    inspection_date: '05/11/2026',
    assessment_year: '2027',
  };
  const afterTabSwitchOrReapply = applyAutomaticDateAndYearDefaults(
    fields,
    manuallyEdited,
    refDate
  );
  assert.equal(afterTabSwitchOrReapply.inspection_date, '05/11/2026');
  assert.equal(afterTabSwitchOrReapply.assessment_year, '2027');
  assert.equal(afterTabSwitchOrReapply.company_name, 'Apex Infra');

  // 4. Validate DD/MM/YYYY date and YYYY year values
  const validCheck = validateFormValues(fields, afterTabSwitchOrReapply);
  assert.equal(validCheck.valid, true);

  const invalidYearCheck = validateFormValues(fields, {
    ...afterTabSwitchOrReapply,
    assessment_year: '99',
  });
  assert.equal(invalidYearCheck.valid, false);
  assert.ok(invalidYearCheck.errors.assessment_year);

  // Normalize ISO or DD-MM-YYYY to DD/MM/YYYY
  assert.equal(normalizeDateToDdMmYyyy('2026-10-29'), '29/10/2026');
  assert.equal(normalizeDateToDdMmYyyy('29-10-2026'), '29/10/2026');
});

test('In-form dropdown linking auto-fills, updates, clears unmapped targets, allows manual overrides without mutating mappings, and works for any placeholder names', async () => {
  const fields = [
    {
      key: 'Architect',
      label: 'Architect',
      type: 'dropdown' as const,
      required: true,
      options: ['Ar. Meera Deshmukh', 'Ar. Rohan Kulkarni', 'Ar. Guest Architect'],
      locations: ['Body'],
      dropdownLinks: [
        {
          targetFieldKey: 'Lic_No',
          optionMap: {
            'Ar. Meera Deshmukh': 'CA/2018/94821',
            'Ar. Rohan Kulkarni': 'CA/2015/71204',
            // Ar. Guest Architect intentionally has NO mapping for Lic_No
          },
        },
        {
          targetFieldKey: 'Architect_Address',
          optionMap: {
            'Ar. Meera Deshmukh': '402 Horizon Studio, Baner Road, Pune',
            'Ar. Rohan Kulkarni': '18 Heritage Chambers, MG Road, Mumbai',
            // Ar. Guest Architect intentionally has NO mapping for Architect_Address
          },
        },
      ],
    },
    {
      key: 'Lic_No',
      label: 'Licence Number',
      type: 'dropdown' as const,
      required: false,
      options: ['CA/2018/94821', 'CA/2015/71204', 'CA/2024/00099'],
      locations: ['Body'],
    },
    {
      key: 'Architect_Address',
      label: 'Architect Address',
      type: 'dropdown' as const,
      required: false,
      options: [
        '402 Horizon Studio, Baner Road, Pune',
        '18 Heritage Chambers, MG Road, Mumbai',
        '77 Temporary Site Office, Nashik',
      ],
      locations: ['Body'],
    },
  ];

  // 1. Selecting first architect auto-fills both linked dropdowns
  const step1 = resolveDropdownLinksAutoFill('Architect', 'Ar. Meera Deshmukh', fields, {});
  assert.equal(step1.updatedValues.Architect, 'Ar. Meera Deshmukh');
  assert.equal(step1.updatedValues.Lic_No, 'CA/2018/94821');
  assert.equal(step1.updatedValues.Architect_Address, '402 Horizon Studio, Baner Road, Pune');
  assert.deepEqual(step1.autoFilledKeys, ['Lic_No', 'Architect_Address']);
  assert.deepEqual(step1.clearedKeys, []);

  // 2. Selecting a different architect updates both linked dropdowns
  const step2 = resolveDropdownLinksAutoFill(
    'Architect',
    'Ar. Rohan Kulkarni',
    fields,
    step1.updatedValues
  );
  assert.equal(step2.updatedValues.Lic_No, 'CA/2015/71204');
  assert.equal(step2.updatedValues.Architect_Address, '18 Heritage Chambers, MG Road, Mumbai');
  assert.deepEqual(step2.autoFilledKeys, ['Lic_No', 'Architect_Address']);
  assert.deepEqual(step2.clearedKeys, []);

  // 3. Switching to an architect with NO mapping clears both linked fields so previous details never carry over
  const step3 = resolveDropdownLinksAutoFill(
    'Architect',
    'Ar. Guest Architect',
    fields,
    step2.updatedValues
  );
  assert.equal(step3.updatedValues.Architect, 'Ar. Guest Architect');
  assert.equal(step3.updatedValues.Lic_No, '');
  assert.equal(step3.updatedValues.Architect_Address, '');
  assert.deepEqual(step3.autoFilledKeys, []);
  assert.deepEqual(step3.clearedKeys, ['Lic_No', 'Architect_Address']);

  // 4. Clearing the source dropdown also clears linked target fields
  const step4 = resolveDropdownLinksAutoFill('Architect', '', fields, step1.updatedValues);
  assert.equal(step4.updatedValues.Lic_No, '');
  assert.equal(step4.updatedValues.Architect_Address, '');
  assert.deepEqual(step4.clearedKeys, ['Lic_No', 'Architect_Address']);

  // 5. Manual override on a linked target dropdown applies ONLY to this form entry and never alters saved mapping
  const manualOverride = resolveDropdownLinksAutoFill(
    'Lic_No',
    'CA/2024/00099',
    fields,
    step1.updatedValues
  );
  assert.equal(manualOverride.updatedValues.Architect, 'Ar. Meera Deshmukh');
  assert.equal(manualOverride.updatedValues.Lic_No, 'CA/2024/00099');
  assert.equal(
    manualOverride.updatedValues.Architect_Address,
    '402 Horizon Studio, Baner Road, Pune'
  );
  // Saved mapping remains untouched
  assert.equal(
    fields[0].dropdownLinks?.[0].optionMap['Ar. Meera Deshmukh'],
    'CA/2018/94821'
  );

  // Validation accepts manually overridden form values
  const validation = validateFormValues(fields, manualOverride.updatedValues);
  assert.equal(validation.valid, true);
  assert.deepEqual(validation.errors, {});

  // 6. Works identically for arbitrary placeholder names (generic linking)
  const genericFields = [
    {
      key: 'Region',
      label: 'Region',
      type: 'dropdown' as const,
      required: true,
      options: ['North', 'South'],
      locations: ['Body'],
      dropdownLinks: [
        {
          targetFieldKey: 'Office_Code',
          optionMap: { North: 'N-01' },
        },
      ],
    },
    {
      key: 'Office_Code',
      label: 'Office Code',
      type: 'dropdown' as const,
      required: false,
      options: ['N-01', 'S-02'],
      locations: ['Body'],
    },
  ];
  const g1 = resolveDropdownLinksAutoFill('Region', 'North', genericFields, {});
  assert.equal(g1.updatedValues.Office_Code, 'N-01');
  const g2 = resolveDropdownLinksAutoFill('Region', 'South', genericFields, g1.updatedValues);
  assert.equal(g2.updatedValues.Office_Code, '');
  assert.deepEqual(g2.clearedKeys, ['Office_Code']);
});

test('In-form dropdown link helpers sync option renames, option deletions, field type changes, and prevent cycles', () => {
  const fields = [
    {
      key: 'Architect',
      label: 'Architect',
      type: 'dropdown' as const,
      required: true,
      options: ['Ar. Meera', 'Ar. Rohan'],
      locations: ['Body'],
      dropdownLinks: [
        {
          targetFieldKey: 'Lic_No',
          optionMap: { 'Ar. Meera': 'LIC-1', 'Ar. Rohan': 'LIC-2' },
        },
      ],
    },
    {
      key: 'Lic_No',
      label: 'Lic No',
      type: 'dropdown' as const,
      required: true,
      options: ['LIC-1', 'LIC-2'],
      locations: ['Body'],
      // Mutual link to verify cycle protection
      dropdownLinks: [
        {
          targetFieldKey: 'Architect',
          optionMap: { 'LIC-1': 'Ar. Meera', 'LIC-2': 'Ar. Rohan' },
        },
      ],
    },
  ];

  // Cycle protection terminates cleanly
  const cyclicResult = resolveDropdownLinksAutoFill('Architect', 'Ar. Meera', fields, {});
  assert.equal(cyclicResult.updatedValues.Architect, 'Ar. Meera');
  assert.equal(cyclicResult.updatedValues.Lic_No, 'LIC-1');

  // Renaming source option updates mapping keys
  const afterSourceRename = syncDropdownLinksOnOptionRename(
    fields,
    'Architect',
    'Ar. Meera',
    'Ar. Meera Deshmukh'
  );
  assert.equal(
    afterSourceRename[0].dropdownLinks?.[0].optionMap['Ar. Meera Deshmukh'],
    'LIC-1'
  );
  assert.equal(afterSourceRename[0].dropdownLinks?.[0].optionMap['Ar. Meera'], undefined);
  assert.equal(
    afterSourceRename[1].dropdownLinks?.[0].optionMap['LIC-1'],
    'Ar. Meera Deshmukh'
  );

  // Deleting target option removes stale mapping entries
  const afterDelete = syncDropdownLinksOnOptionDelete(afterSourceRename, 'Lic_No', 'LIC-2');
  assert.equal(afterDelete[0].dropdownLinks?.[0].optionMap['Ar. Rohan'], undefined);
  assert.equal(afterDelete[1].dropdownLinks?.[0].optionMap['LIC-2'], undefined);

  // Changing field type away from dropdown clears outgoing & incoming links for that field
  const afterTypeChange = syncDropdownLinksOnTypeChange(afterDelete, 'Lic_No', 'short_text');
  assert.equal(afterTypeChange[0].dropdownLinks, undefined);
  assert.equal(afterTypeChange[1].dropdownLinks, undefined);
});

test('filterAndGroupTemplatesForDrawer and partitionCombinedFieldsForVerticalForm support vertical form drawer and Google-Form style combined panel', () => {
  const sampleTemplates: DocumentTemplate[] = [
    {
      id: 't_app',
      organizationId: 'org_1',
      name: 'Application Form',
      description: 'Plan approval application',
      category: 'Permits & Applications',
      fileName: 'Application_Form.docx',
      fileSize: 12000,
      fileType: 'docx',
      fileBase64: '',
      placeholderCount: 2,
      fields: [
        {
          key: 'company_name',
          label: 'Company Name',
          type: 'short_text',
          required: true,
          options: [],
          locations: ['Body'],
        },
        {
          key: 'Architect',
          label: 'Architect Name',
          type: 'dropdown',
          required: true,
          options: ['Ar. Priya Sharma'],
          locations: ['Body'],
        },
      ],
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 't_letter',
      organizationId: 'org_1',
      name: 'Business Letter',
      description: 'Official letter',
      category: 'Business Correspondence',
      fileName: 'Business_Letter.docx',
      fileSize: 10000,
      fileType: 'docx',
      fileBase64: '',
      placeholderCount: 2,
      fields: [
        {
          key: 'company_name',
          label: 'Company Name',
          type: 'short_text',
          required: true,
          options: [],
          locations: ['Body'],
        },
        {
          key: 'letter_subject',
          label: 'Letter Subject',
          type: 'short_text',
          required: true,
          options: [],
          locations: ['Body'],
        },
      ],
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 't_rep',
      organizationId: 'org_1',
      name: 'Inspection Report',
      description: 'Site inspection report',
      category: 'Reports',
      fileName: 'Inspection_Report.docx',
      fileSize: 11000,
      fileType: 'docx',
      fileBase64: '',
      placeholderCount: 1,
      fields: [
        {
          key: 'company_name',
          label: 'Company Name',
          type: 'short_text',
          required: true,
          options: [],
          locations: ['Body'],
        },
      ],
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const grouped = filterAndGroupTemplatesForDrawer(sampleTemplates, {
    recentTemplateIds: ['t_letter'],
    customFolders: ['Municipal Permits'],
  });
  assert.equal(grouped.filteredTemplates.length, 3);
  assert.ok(grouped.categories.includes('Permits & Applications'));
  assert.ok(grouped.categories.includes('Business Correspondence'));
  assert.ok(grouped.categories.includes('Reports'));
  assert.ok(grouped.categories.includes('Municipal Permits'));
  assert.equal(grouped.recentTemplates[0]?.id, 't_letter');

  // Empty state when 0 templates selected
  const emptyPart = partitionCombinedFieldsForVerticalForm([], []);
  assert.equal(emptyPart.mode, 'empty');

  // Single form state when 1 template selected
  const singleCombined = buildCombinedTemplateFields([sampleTemplates[0]], {});
  const singlePart = partitionCombinedFieldsForVerticalForm(
    singleCombined.combinedFields,
    [sampleTemplates[0]]
  );
  assert.equal(singlePart.mode, 'single');
  assert.equal(singlePart.singleTemplateFields.length, 2);

  // Multi-form state when 2 templates selected: common fields shown once + template-specific fields grouped cleanly
  const multiSelected = [sampleTemplates[0], sampleTemplates[1]];
  const multiCombined = buildCombinedTemplateFields(multiSelected, {});
  const multiPart = partitionCombinedFieldsForVerticalForm(
    multiCombined.combinedFields,
    multiSelected
  );
  assert.equal(multiPart.mode, 'multi');
  assert.equal(multiPart.commonFields.length, 1);
  assert.equal(multiPart.commonFields[0].key, 'company_name');
  assert.equal(multiPart.templateSpecificGroups.length, 2);
  assert.equal(multiPart.templateSpecificGroups[0].fields[0].key, 'Architect');
  assert.equal(
    multiPart.templateSpecificGroups[1].fields[0].key,
    'letter_subject'
  );
});

test('extractAndMatchFormValuesFromReferenceFile maps values from reference file and cascades linked dropdowns', async () => {
  const fields = [
    {
      key: 'company_name',
      label: 'Company Name',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'application_date',
      label: 'Application Date',
      type: 'date' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'Architect',
      label: 'Architect Name',
      type: 'dropdown' as const,
      required: true,
      options: ['Ar. Priya Sharma', 'Ar. Rohan Mehta'],
      locations: ['Body'],
      dropdownLinks: [
        {
          targetFieldKey: 'Lic_No',
          optionMap: {
            'Ar. Priya Sharma': 'CA/2021/129020',
            'Ar. Rohan Mehta': 'CA/2018/094412',
          },
        },
        {
          targetFieldKey: 'Architect_Address',
          optionMap: {
            'Ar. Priya Sharma': '402 Horizon Studio, Baner Road, Pune',
            'Ar. Rohan Mehta': '18 Crescent Chambers, Fort, Mumbai',
          },
        },
      ],
    },
    {
      key: 'Lic_No',
      label: 'Architect License No.',
      type: 'dropdown' as const,
      required: true,
      options: ['CA/2021/129020', 'CA/2018/094412'],
      locations: ['Body'],
    },
    {
      key: 'Architect_Address',
      label: 'Architect Address',
      type: 'dropdown' as const,
      required: true,
      options: [
        '402 Horizon Studio, Baner Road, Pune',
        '18 Crescent Chambers, Fort, Mumbai',
      ],
      locations: ['Body'],
    },
  ];

  const refText = [
    'Company Name: Horizon Skyline Towers Ltd.',
    'Application Date: 2026-11-29',
    'Architect Name: Ar. Rohan Mehta',
  ].join('\n');
  const fileBase64 = Buffer.from(refText, 'utf-8').toString('base64');

  const result = await extractAndMatchFormValuesFromReferenceFile({
    fileName: 'project_reference.txt',
    fileBase64,
    fields,
    currentValues: {},
  });

  assert.equal(result.mergedValues.company_name, 'Horizon Skyline Towers Ltd.');
  assert.equal(result.mergedValues.application_date, '29/11/2026');
  assert.equal(result.mergedValues.Architect, 'Ar. Rohan Mehta');
  assert.equal(result.mergedValues.Lic_No, 'CA/2018/094412');
  assert.equal(
    result.mergedValues.Architect_Address,
    '18 Crescent Chambers, Fort, Mumbai'
  );
  assert.ok(result.matchedItems.some((m) => m.isLinkedAutoFill));
});

test('custom field ordering (reorderTemplateFields & moveTemplateFieldByOffset) rearranges fields in any order while preserving placeholder replacement mappings', async () => {
  // Extracted fields in initial document appearance order:
  // 1. Plot Number, 2. Applicant Name, 3. Date, 4. Industrial Area, 5. Architect Name, 6. Application Number
  const extractedFields = [
    {
      key: 'plot_number',
      label: 'Plot Number',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'applicant_name',
      label: 'Applicant Name',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'date',
      label: 'Date',
      type: 'date' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'industrial_area',
      label: 'Industrial Area',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
    {
      key: 'architect_name',
      label: 'Architect Name',
      type: 'dropdown' as const,
      required: true,
      options: ['Ar. Priya Sharma', 'Ar. Rohan Mehta'],
      locations: ['Body'],
    },
    {
      key: 'application_number',
      label: 'Application Number',
      type: 'short_text' as const,
      required: true,
      options: [],
      locations: ['Body'],
    },
  ];

  // Rearrange into exact target sequence:
  // 1. Applicant Name, 2. Industrial Area, 3. Plot Number, 4. Application Number, 5. Date, 6. Architect Name
  let customOrdered = reorderTemplateFields(extractedFields, 1, 0); // Move Applicant Name to #1
  customOrdered = reorderTemplateFields(customOrdered, 3, 1); // Move Industrial Area to #2
  customOrdered = reorderTemplateFields(customOrdered, 5, 3); // Move Application Number to #4
  // Currently: [Applicant Name, Industrial Area, Plot Number, Application Number, Date, Architect Name]

  assert.deepEqual(
    customOrdered.map((f) => f.label),
    [
      'Applicant Name',
      'Industrial Area',
      'Plot Number',
      'Application Number',
      'Date',
      'Architect Name',
    ]
  );

  assert.deepEqual(
    customOrdered.map((f) => f.displayOrder),
    [0, 1, 2, 3, 4, 5]
  );

  // Verify placeholder keys and options were not altered by reordering
  assert.equal(customOrdered[0].key, 'applicant_name');
  assert.equal(customOrdered[2].key, 'plot_number');
  assert.deepEqual(customOrdered[5].options, [
    'Ar. Priya Sharma',
    'Ar. Rohan Mehta',
  ]);

  // Verify keyboard Move Up / Move Down helper
  const movedUp = moveTemplateFieldByOffset(customOrdered, 2, -1);
  assert.equal(movedUp[1].key, 'plot_number');
  assert.equal(movedUp[2].key, 'industrial_area');

  // Verify normalizeTemplateFieldsOrder sorts by explicit displayOrder if loaded out-of-order
  const shuffledWithSavedOrder = [
    { ...customOrdered[4], displayOrder: 4 },
    { ...customOrdered[0], displayOrder: 0 },
    { ...customOrdered[2], displayOrder: 2 },
    { ...customOrdered[1], displayOrder: 1 },
    { ...customOrdered[5], displayOrder: 5 },
    { ...customOrdered[3], displayOrder: 3 },
  ];
  const normalized = normalizeTemplateFieldsOrder(shuffledWithSavedOrder);
  assert.deepEqual(
    normalized.map((f) => f.label),
    [
      'Applicant Name',
      'Industrial Area',
      'Plot Number',
      'Application Number',
      'Date',
      'Architect Name',
    ]
  );

  // Verify document placeholder replacement works identically after field reordering
  const sampleDocx = await createSampleDocxTemplateBase64('inspection');
  const extractedSample = await extractPlaceholdersFromFile(sampleDocx, 'docx');
  const reversedSampleFields = [...extractedSample.fields]
    .reverse()
    .map((f, idx) => ({ ...f, displayOrder: idx }));

  const values = {
    company_name: 'Horizon Industrial Parks',
    plot_number: 'PLOT-909',
    plot_area: '4500',
    inspection_date: '05/12/2026',
    assessment_year: '2026',
    project_cost: '850000',
    application_type: 'New Commercial Permit',
    is_compliant: 'Yes',
    remarks: 'Custom field order verified.',
  };

  const preview = await extractPreviewContent(
    'docx',
    sampleDocx,
    reversedSampleFields,
    values
  );
  const allText = [
    preview.headerText || '',
    ...(preview.paragraphs || []),
    ...(preview.tables || []).flatMap((t) => t.flat()),
    preview.footerText || '',
  ].join(' ');
  assert.ok(allText.includes('Horizon Industrial Parks'));
  assert.ok(allText.includes('PLOT-909'));
  assert.ok(allText.includes('Custom field order verified.'));
});

test('buildCombinedTemplateFields maintains deterministic custom field order across multiple selected templates', () => {
  const template1: DocumentTemplate = {
    id: 'tmpl_1',
    organizationId: 'org_1',
    name: 'Template One',
    description: '',
    category: 'Permits & Applications',
    fileName: 't1.docx',
    fileSize: 1024,
    fileType: 'docx',
    fileBase64: '',
    placeholderCount: 3,
    status: 'published',
    version: 1,
    createdBy: 'u1',
    createdAt: '2026-12-05T00:00:00Z',
    updatedAt: '2026-12-05T00:00:00Z',
    fields: [
      {
        id: 'field_applicant_name',
        displayOrder: 0,
        key: 'applicant_name',
        label: 'Applicant Name',
        type: 'short_text',
        required: true,
        options: [],
        locations: ['Body'],
      },
      {
        id: 'field_industrial_area',
        displayOrder: 1,
        key: 'industrial_area',
        label: 'Industrial Area',
        type: 'short_text',
        required: true,
        options: [],
        locations: ['Body'],
      },
      {
        id: 'field_plot_number',
        displayOrder: 2,
        key: 'plot_number',
        label: 'Plot Number',
        type: 'short_text',
        required: true,
        options: [],
        locations: ['Body'],
      },
    ],
  };

  const template2: DocumentTemplate = {
    id: 'tmpl_2',
    organizationId: 'org_1',
    name: 'Template Two',
    description: '',
    category: 'Business Correspondence',
    fileName: 't2.docx',
    fileSize: 1024,
    fileType: 'docx',
    fileBase64: '',
    placeholderCount: 4,
    status: 'published',
    version: 1,
    createdBy: 'u1',
    createdAt: '2026-12-05T00:00:00Z',
    updatedAt: '2026-12-05T00:00:00Z',
    fields: [
      {
        id: 'field_application_number',
        displayOrder: 0,
        key: 'application_number',
        label: 'Application Number',
        type: 'short_text',
        required: true,
        options: [],
        locations: ['Body'],
      },
      {
        id: 'field_plot_number',
        displayOrder: 1,
        key: 'plot_number',
        label: 'Plot Number',
        type: 'short_text',
        required: true,
        options: [],
        locations: ['Body'],
      },
      {
        id: 'field_date',
        displayOrder: 2,
        key: 'date',
        label: 'Date',
        type: 'date',
        required: true,
        options: [],
        locations: ['Body'],
      },
      {
        id: 'field_applicant_name',
        displayOrder: 3,
        key: 'applicant_name',
        label: 'Applicant Name',
        type: 'short_text',
        required: true,
        options: [],
        locations: ['Body'],
      },
    ],
  };

  const { combinedFields } = buildCombinedTemplateFields([
    template1,
    template2,
  ]);

  // Must start with Template 1's custom field order, then append unseen fields from Template 2 in Template 2's custom order
  assert.deepEqual(
    combinedFields.map((cf) => cf.key),
    [
      'applicant_name',
      'industrial_area',
      'plot_number',
      'application_number',
      'date',
    ]
  );
});

test('groupTemplatesByVaultFolders lists named folders first and places uncategorized templates at the bottom', () => {
  const templates: DocumentTemplate[] = [
    {
      id: 't_uncat_1',
      organizationId: 'org_1',
      name: 'Loose Memo',
      description: '',
      category: '',
      fileName: 'memo.docx',
      fileSize: 500,
      fileType: 'docx',
      fileBase64: '',
      placeholderCount: 1,
      fields: [],
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '2026-12-05T00:00:00Z',
      updatedAt: '2026-12-05T00:00:00Z',
    },
    {
      id: 't_permits',
      organizationId: 'org_1',
      name: 'Plot Approval',
      description: '',
      category: 'Permits & Applications',
      fileName: 'permit.docx',
      fileSize: 500,
      fileType: 'docx',
      fileBase64: '',
      placeholderCount: 1,
      fields: [],
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '2026-12-05T00:00:00Z',
      updatedAt: '2026-12-05T00:00:00Z',
    },
    {
      id: 't_corresp',
      organizationId: 'org_1',
      name: 'Cover Letter',
      description: '',
      category: 'Business Correspondence',
      fileName: 'letter.docx',
      fileSize: 500,
      fileType: 'docx',
      fileBase64: '',
      placeholderCount: 1,
      fields: [],
      status: 'published',
      version: 1,
      createdBy: 'u1',
      createdAt: '2026-12-05T00:00:00Z',
      updatedAt: '2026-12-05T00:00:00Z',
    },
  ];

  const grouped = groupTemplatesByVaultFolders(templates);
  assert.deepEqual(
    grouped.folders.map((f) => f.folderName),
    ['Business Correspondence', 'Permits & Applications', 'Uncategorized']
  );
  assert.equal(grouped.folders[2].isUncategorized, true);
  assert.equal(grouped.folders[2].templates[0].id, 't_uncat_1');
});






