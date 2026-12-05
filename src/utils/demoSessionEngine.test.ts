import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDemoSessionAccessOrganization,
  cleanupAbandonedDemoSessions,
  createFreshDemoSession,
  DEMO_MAX_GENERATED_DOCUMENTS,
  DEMO_MAX_TEMPLATES,
  DEMO_MAX_UPLOAD_FILE_SIZE_BYTES,
  DEMO_SESSION_TTL_MS,
  invalidateAndClearDemoSession,
  isDemoSessionValid,
  switchDemoSessionViewMode,
  validateDemoDocumentGeneration,
  validateDemoEmailInvitation,
  validateDemoTemplateUpload,
} from './demoSessionEngine.ts';
import {
  applyAutomaticDateAndYearDefaults,
  generateCompletedDocumentBase64,
  resolveDropdownLinksAutoFill,
} from './documentEngine.ts';

test('1. One-click demo creation creates a unique, isolated temporary demo session without email or password', async () => {
  const sessionA = await createFreshDemoSession();
  const sessionB = await createFreshDemoSession();

  assert.equal(sessionA.isInvalidated, false);
  assert.equal(sessionA.viewMode, 'admin');
  assert.ok(sessionA.sessionId.startsWith('demo_sess_'));
  assert.ok(sessionA.demoOrgId.startsWith('demo_org_'));
  assert.ok(sessionA.demoUserUid.startsWith('demo_usr_'));

  // Each visitor receives a separate, unique demo session and organization ID
  assert.notEqual(sessionA.sessionId, sessionB.sessionId);
  assert.notEqual(sessionA.demoOrgId, sessionB.demoOrgId);
  assert.notEqual(sessionA.demoUserUid, sessionB.demoUserUid);
});

test('2. Preloaded sample templates include Application Form, Business Letter, Invoice, and Inspection Report', async () => {
  const session = await createFreshDemoSession();
  const templateNames = session.templates.map((t) => t.name);

  assert.ok(
    templateNames.includes('Application Form'),
    'Application Form template must be preloaded'
  );
  assert.ok(
    templateNames.includes('Business Letter'),
    'Business Letter template must be preloaded'
  );
  assert.ok(
    templateNames.includes('Invoice'),
    'Invoice Excel template must be preloaded'
  );
  assert.ok(
    templateNames.includes('Inspection Report'),
    'Inspection Report template must be preloaded'
  );
  assert.ok(
    templateNames.some((n) => n.includes('Draft')),
    'At least one Draft sample template must be preloaded for publishing tests'
  );
});

test('3. Application Form preloads linked dropdowns ({{Architect}}, {{Lic_No}}, {{Architect_Address}}) that auto-populate on selection', async () => {
  const session = await createFreshDemoSession();
  const appForm = session.templates.find((t) => t.name === 'Application Form');
  assert.ok(appForm, 'Application Form template should exist');

  const architectField = appForm.fields.find((f) => f.key === 'Architect');
  const licNoField = appForm.fields.find((f) => f.key === 'Lic_No');
  const addressField = appForm.fields.find((f) => f.key === 'Architect_Address');

  assert.ok(architectField, '{{Architect}} field should exist');
  assert.ok(licNoField, '{{Lic_No}} field should exist');
  assert.ok(addressField, '{{Architect_Address}} field should exist');

  assert.equal(architectField.type, 'dropdown');
  assert.equal(licNoField.type, 'dropdown');
  assert.equal(addressField.type, 'dropdown');
  assert.ok((architectField.dropdownLinks || []).length >= 2);

  // Verify selecting an Architect auto-fills Lic_No and Architect_Address
  const initialValues = applyAutomaticDateAndYearDefaults(appForm.fields, {});
  const step1 = resolveDropdownLinksAutoFill(
    'Architect',
    'Ar. Priya Sharma',
    appForm.fields,
    initialValues
  );

  assert.equal(step1.updatedValues.Architect, 'Ar. Priya Sharma');
  assert.equal(step1.updatedValues.Lic_No, 'CA/2021/129020');
  assert.equal(
    step1.updatedValues.Architect_Address,
    '402 Horizon Studio, Baner Road, Pune'
  );

  // Selecting a different Architect updates both linked fields immediately
  const step2 = resolveDropdownLinksAutoFill(
    'Architect',
    'Ar. Rohan Mehta',
    appForm.fields,
    step1.updatedValues
  );
  assert.equal(step2.updatedValues.Architect, 'Ar. Rohan Mehta');
  assert.equal(step2.updatedValues.Lic_No, 'CA/2018/094412');
  assert.equal(
    step2.updatedValues.Architect_Address,
    '18 Crescent Chambers, Fort, Mumbai'
  );
});

test('4. Preloaded Word and Excel demo templates generate valid binary documents', async () => {
  const session = await createFreshDemoSession();
  const appForm = session.templates.find((t) => t.name === 'Application Form')!;
  const invoice = session.templates.find((t) => t.name === 'Invoice')!;

  const docxStep = resolveDropdownLinksAutoFill(
    'Architect',
    'Ar. Kavita Nair',
    appForm.fields,
    applyAutomaticDateAndYearDefaults(appForm.fields, {
      company_name: 'Aurora Developers Pvt. Ltd.',
      plot_number: 'PLT-409B',
      plot_area: '2450.50',
    })
  );

  const docxBase64 = await generateCompletedDocumentBase64(
    appForm.fileBase64,
    'docx',
    appForm.fields,
    docxStep.updatedValues
  );
  assert.ok(docxBase64.length > 500, 'Generated DOCX base64 must be non-empty');

  const xlsxValues = applyAutomaticDateAndYearDefaults(invoice.fields, {
    company_name: 'Horizon Logistics Ltd.',
    plot_number: 'IND-88',
    plot_area: '1500',
    application_type: 'Site Expansion',
    remarks: 'Approved for phase 2 warehouse construction.',
    is_compliant: 'Yes',
  });

  const xlsxBase64 = await generateCompletedDocumentBase64(
    invoice.fileBase64,
    'xlsx',
    invoice.fields,
    xlsxValues
  );
  assert.ok(xlsxBase64.length > 500, 'Generated XLSX base64 must be non-empty');
});

test('5. Switching between Admin View and User View updates demo session viewMode safely', async () => {
  const session = await createFreshDemoSession();
  assert.equal(session.viewMode, 'admin');

  const userSession = switchDemoSessionViewMode(session, 'user');
  assert.equal(userSession.viewMode, 'user');

  const adminSession = switchDemoSessionViewMode(userSession, 'admin');
  assert.equal(adminSession.viewMode, 'admin');
});

test('6. Demo session isolation prevents access to real organizations or another visitors demo session', async () => {
  const sessionA = await createFreshDemoSession();
  const sessionB = await createFreshDemoSession();

  // Can access own demo organization
  assert.equal(
    canDemoSessionAccessOrganization(sessionA, sessionA.demoOrgId),
    true
  );

  // Cannot access another visitor's demo organization
  assert.equal(
    canDemoSessionAccessOrganization(sessionA, sessionB.demoOrgId),
    false
  );

  // Cannot access real production organizations or permanent test org
  assert.equal(
    canDemoSessionAccessOrganization(sessionA, 'org_doczi_test'),
    false
  );
  assert.equal(
    canDemoSessionAccessOrganization(sessionA, 'org_real_production_123'),
    false
  );
});

test('7. Demo security limits block real email invitations and enforce upload & generation caps', async () => {
  const session = await createFreshDemoSession();

  // Real email invitations are blocked in demo mode
  const inviteCheck = validateDemoEmailInvitation();
  assert.equal(inviteCheck.allowed, false);
  assert.ok(inviteCheck.error.includes('disabled in Demo Mode'));

  // Oversized file upload is blocked
  const oversizedCheck = validateDemoTemplateUpload(
    session,
    DEMO_MAX_UPLOAD_FILE_SIZE_BYTES + 1024
  );
  assert.equal(oversizedCheck.allowed, false);

  // Exceeding template count limit is blocked
  const maxTemplatesSession = {
    ...session,
    templates: Array.from({ length: DEMO_MAX_TEMPLATES }, (_, i) => ({
      ...session.templates[0],
      id: `tmpl_${i}`,
    })),
  };
  const countCheck = validateDemoTemplateUpload(maxTemplatesSession, 4096);
  assert.equal(countCheck.allowed, false);

  // Exceeding generation limit is blocked
  const maxedGenSession = {
    ...session,
    generationCount: DEMO_MAX_GENERATED_DOCUMENTS,
  };
  const genCheck = validateDemoDocumentGeneration(maxedGenSession, 1);
  assert.equal(genCheck.allowed, false);
});

test('8. Exit Demo invalidates session and clears all temporary data; starting Try Me again creates a clean demo session', async () => {
  const session = await createFreshDemoSession({ nowMs: 1000 });
  assert.equal(isDemoSessionValid(session, 2000), true);

  // Expired session check
  assert.equal(
    isDemoSessionValid(session, 1000 + DEMO_SESSION_TTL_MS + 1),
    false
  );

  // Explicit Exit and Clear Data
  invalidateAndClearDemoSession(session);
  assert.equal(session.isInvalidated, true);
  assert.equal(session.templates.length, 0);
  assert.equal(session.documents.length, 0);
  assert.equal(isDemoSessionValid(session, 2000), false);
  assert.equal(
    canDemoSessionAccessOrganization(session, session.demoOrgId, 2000),
    false
  );

  // Starting Try Me again creates a fresh session with preloaded templates
  const freshAgain = await createFreshDemoSession({ nowMs: 3000 });
  assert.equal(isDemoSessionValid(freshAgain, 3000), true);
  assert.notEqual(freshAgain.sessionId, session.sessionId);
  assert.ok(freshAgain.templates.length >= 4);

  // Abandoned session cleanup runs safely
  const cleanedCount = cleanupAbandonedDemoSessions(
    3000 + DEMO_SESSION_TTL_MS + 500
  );
  assert.equal(typeof cleanedCount, 'number');
});
