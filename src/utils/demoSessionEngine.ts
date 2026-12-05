import JSZip from 'jszip';
import type {
  DocumentTemplate,
  GeneratedDocumentRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  OrgRole,
  TemplateField,
  UserProfileRecord,
} from '../types/doczi.ts';
import {
  createSampleDocxTemplateBase64,
  createSampleXlsxTemplateBase64,
  extractPlaceholdersFromFile,
} from './documentEngine.ts';

export const DEMO_SESSION_STORAGE_PREFIX = 'doczi_demo_session_v1_';
export const DEMO_ACTIVE_SESSION_POINTER_KEY = 'doczi_active_demo_session_id_v1';
export const DEMO_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours automatic expiration
export const DEMO_MAX_TEMPLATES = 12;
export const DEMO_MAX_UPLOAD_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB limit in demo mode
export const DEMO_MAX_GENERATED_DOCUMENTS = 25;

export interface DemoSessionState {
  sessionId: string;
  demoOrgId: string;
  demoUserUid: string;
  createdAt: string;
  expiresAt: string;
  viewMode: OrgRole; // 'admin' | 'user'
  isInvalidated: boolean;
  organization: OrganizationRecord;
  userProfile: UserProfileRecord;
  members: OrganizationMemberRecord[];
  templates: DocumentTemplate[];
  documents: GeneratedDocumentRecord[];
  uploadCount: number;
  generationCount: number;
}

// Track explicitly invalidated session IDs in memory so stale references can never be reused
const invalidatedDemoSessionIds = new Set<string>();

function generateRandomHex(byteLength = 10): string {
  const bytes = new Uint8Array(byteLength);
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a real .docx template for "Application Form" containing linked dropdown placeholders:
 * {{Architect}}, {{Lic_No}}, {{Architect_Address}}, plus {{company_name}}, {{plot_number}},
 * {{plot_area}}, {{application_date}}, and {{approval_year}}.
 */
export async function createDemoApplicationFormDocxBase64(): Promise<string> {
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

  zip.file(
    'word/header1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>ARCHITECTURAL &amp; DEVELOPMENT APPLICATION FORM · {{company_name}}</w:t></w:r></w:p>
</w:hdr>`
  );

  zip.file(
    'word/footer1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>Architect: {{Architect}} ({{Lic_No}}) · Filed on {{application_date}}</w:t></w:r></w:p>
</w:ftr>`
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1D1645"/></w:rPr><w:t>ARCHITECTURAL BUILDING PERMIT APPLICATION FORM</w:t></w:r></w:p>
    <w:p><w:pPr><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t>Applicant Organization: {{company_name}} · Application Date: {{application_date}} · Approval Year: {{approval_year}}</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9638" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
        <w:tblCellMar>
          <w:top w:w="100" w:type="dxa"/>
          <w:left w:w="140" w:type="dxa"/>
          <w:bottom w:w="100" w:type="dxa"/>
          <w:right w:w="140" w:type="dxa"/>
        </w:tblCellMar>
      </w:tblPr>
      <w:tr>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Application Parameter</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Submitted Details</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Appointed Project Architect</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{Architect}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Architect License Number</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{Lic_No}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Architect Registered Address</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{Architect_Address}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Allocated Plot Number</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{plot_number}}</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Total Plot Area (sq.m)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>{{plot_area}}</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:pPr><w:spacing w:before="240"/></w:pPr><w:r><w:t>Declaration: Certified by {{Architect}}, Registration No. {{Lic_No}}, practicing at {{Architect_Address}}.</w:t></w:r></w:p>
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHeader1"/>
      <w:footerReference w:type="default" r:id="rIdFooter1"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({ type: 'base64' });
}

/**
 * Configures the extracted fields of the Demo Application Form so that
 * {{Architect}}, {{Lic_No}}, and {{Architect_Address}} are dropdowns with
 * pre-configured inline Smart Data Links.
 */
export function configureLinkedArchitectFields(
  rawFields: TemplateField[]
): TemplateField[] {
  const architectOptions = [
    'Ar. Priya Sharma',
    'Ar. Rohan Mehta',
    'Ar. Kavita Nair',
  ];
  const licenseOptions = [
    'CA/2021/129020',
    'CA/2018/094412',
    'CA/2023/155801',
  ];
  const addressOptions = [
    '402 Horizon Studio, Baner Road, Pune',
    '18 Crescent Chambers, Fort, Mumbai',
    '77 Indiranagar Enclave, Bengaluru',
  ];

  return rawFields.map((field) => {
    if (field.key === 'Architect') {
      return {
        ...field,
        label: 'Architect Name',
        type: 'dropdown',
        required: true,
        options: architectOptions,
        dropdownLinks: [
          {
            targetFieldKey: 'Lic_No',
            optionMap: {
              'Ar. Priya Sharma': 'CA/2021/129020',
              'Ar. Rohan Mehta': 'CA/2018/094412',
              'Ar. Kavita Nair': 'CA/2023/155801',
            },
          },
          {
            targetFieldKey: 'Architect_Address',
            optionMap: {
              'Ar. Priya Sharma': '402 Horizon Studio, Baner Road, Pune',
              'Ar. Rohan Mehta': '18 Crescent Chambers, Fort, Mumbai',
              'Ar. Kavita Nair': '77 Indiranagar Enclave, Bengaluru',
            },
          },
        ],
      };
    }
    if (field.key === 'Lic_No') {
      return {
        ...field,
        label: 'Architect License No.',
        type: 'dropdown',
        required: true,
        options: licenseOptions,
      };
    }
    if (field.key === 'Architect_Address') {
      return {
        ...field,
        label: 'Architect Address',
        type: 'dropdown',
        required: true,
        options: addressOptions,
      };
    }
    return {
      ...field,
      options: [...(field.options || [])],
    };
  });
}

/**
 * Builds the preloaded sample templates for a fresh Try Me demo workspace:
 * 1. Application Form (with {{Architect}} -> {{Lic_No}} & {{Architect_Address}} linked dropdowns)
 * 2. Business Letter
 * 3. Invoice (.xlsx)
 * 4. Inspection Report (.docx)
 * 5. Master Service Agreement (Draft .docx for testing Template Vault & publishing)
 */
export async function buildPreloadedDemoTemplates(
  demoOrgId: string,
  demoUserUid: string,
  nowIso = new Date().toISOString()
): Promise<DocumentTemplate[]> {
  const appFormBase64 = await createDemoApplicationFormDocxBase64();
  const appFormExtract = await extractPlaceholdersFromFile(appFormBase64, 'docx');
  const appFormFields = configureLinkedArchitectFields(appFormExtract.fields);

  const inspectionBase64 = await createSampleDocxTemplateBase64('inspection');
  const inspectionExtract = await extractPlaceholdersFromFile(
    inspectionBase64,
    'docx'
  );

  const invoiceXlsxBase64 = await createSampleXlsxTemplateBase64();
  const invoiceXlsxExtract = await extractPlaceholdersFromFile(
    invoiceXlsxBase64,
    'xlsx'
  );

  const businessLetterBase64 =
    await createSampleDocxTemplateBase64('clearance_memo');
  const businessLetterExtract = await extractPlaceholdersFromFile(
    businessLetterBase64,
    'docx'
  );

  const draftContractBase64 = await createSampleDocxTemplateBase64('contract');
  const draftContractExtract = await extractPlaceholdersFromFile(
    draftContractBase64,
    'docx'
  );

  return [
    {
      id: `demo_tmpl_application_form_${generateRandomHex(4)}`,
      organizationId: demoOrgId,
      name: 'Application Form',
      description:
        'Architectural building permit application (.docx) featuring linked dropdowns: selecting {{Architect}} automatically populates {{Lic_No}} and {{Architect_Address}}.',
      category: 'Permits & Applications',
      fileName: 'Architectural_Application_Form.docx',
      fileSize: Math.round((appFormBase64.length * 3) / 4),
      fileType: 'docx',
      fileBase64: appFormBase64,
      placeholderCount: appFormFields.length,
      fields: appFormFields,
      status: 'published',
      version: 1,
      createdBy: demoUserUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_tmpl_business_letter_${generateRandomHex(4)}`,
      organizationId: demoOrgId,
      name: 'Business Letter',
      description:
        'Official executive business clearance & handover letter (.docx) with company details, assessment year, and project cost.',
      category: 'Business Correspondence',
      fileName: 'Executive_Business_Letter.docx',
      fileSize: Math.round((businessLetterBase64.length * 3) / 4),
      fileType: 'docx',
      fileBase64: businessLetterBase64,
      placeholderCount: businessLetterExtract.placeholderCount,
      fields: businessLetterExtract.fields,
      status: 'published',
      version: 1,
      createdBy: demoUserUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_tmpl_invoice_xlsx_${generateRandomHex(4)}`,
      organizationId: demoOrgId,
      name: 'Invoice',
      description:
        'Multi-sheet commercial invoice & lease valuation schedule (.xlsx) with preserved Excel formulas and audit sheet.',
      category: 'Finance & Billing',
      fileName: 'Commercial_Invoice_Schedule.xlsx',
      fileSize: Math.round((invoiceXlsxBase64.length * 3) / 4),
      fileType: 'xlsx',
      fileBase64: invoiceXlsxBase64,
      placeholderCount: invoiceXlsxExtract.placeholderCount,
      fields: invoiceXlsxExtract.fields,
      status: 'published',
      version: 1,
      createdBy: demoUserUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_tmpl_inspection_report_${generateRandomHex(4)}`,
      organizationId: demoOrgId,
      name: 'Inspection Report',
      description:
        'Municipal site inspection & compliance report (.docx) with header, structured parameter table, and inspector remarks.',
      category: 'Inspections & Compliance',
      fileName: 'Site_Inspection_Report.docx',
      fileSize: Math.round((inspectionBase64.length * 3) / 4),
      fileType: 'docx',
      fileBase64: inspectionBase64,
      placeholderCount: inspectionExtract.placeholderCount,
      fields: inspectionExtract.fields,
      status: 'published',
      version: 2,
      createdBy: demoUserUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `demo_tmpl_service_contract_draft_${generateRandomHex(4)}`,
      organizationId: demoOrgId,
      name: 'Commercial Service Agreement (Draft)',
      description:
        'Sample draft agreement template (.docx) — open in Smart Form Studio or Template Vault to test publishing.',
      category: 'Legal & Contracts',
      fileName: 'Commercial_Service_Agreement_Draft.docx',
      fileSize: Math.round((draftContractBase64.length * 3) / 4),
      fileType: 'docx',
      fileBase64: draftContractBase64,
      placeholderCount: draftContractExtract.placeholderCount,
      fields: draftContractExtract.fields,
      status: 'draft',
      version: 1,
      createdBy: demoUserUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Automatically sweeps and cleans up any expired or abandoned demo sessions
 * from browser sessionStorage / localStorage.
 */
export function cleanupAbandonedDemoSessions(nowMs = Date.now()): number {
  let removedCount = 0;
  if (typeof window === 'undefined') return removedCount;

  const storages: Storage[] = [];
  try {
    if (window.sessionStorage) storages.push(window.sessionStorage);
  } catch {
    // ignore
  }
  try {
    if (window.localStorage) storages.push(window.localStorage);
  } catch {
    // ignore
  }

  for (const storage of storages) {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(DEMO_SESSION_STORAGE_PREFIX)) continue;
      try {
        const raw = storage.getItem(key);
        if (!raw) {
          keysToRemove.push(key);
          continue;
        }
        const parsed = JSON.parse(raw) as Partial<DemoSessionState>;
        const expMs = parsed.expiresAt ? new Date(parsed.expiresAt).getTime() : 0;
        if (
          parsed.isInvalidated ||
          !expMs ||
          Number.isNaN(expMs) ||
          nowMs >= expMs ||
          (parsed.sessionId && invalidatedDemoSessionIds.has(parsed.sessionId))
        ) {
          keysToRemove.push(key);
        }
      } catch {
        keysToRemove.push(key);
      }
    }

    for (const k of keysToRemove) {
      try {
        storage.removeItem(k);
        removedCount++;
      } catch {
        // ignore
      }
    }
  }

  return removedCount;
}

/**
 * Creates a brand-new, isolated, temporary Try Me demo session without
 * requiring an email, password, or registration, and without touching any
 * permanent organization account.
 */
export async function createFreshDemoSession(params?: {
  nowMs?: number;
  initialViewMode?: OrgRole;
}): Promise<DemoSessionState> {
  const nowMs = params?.nowMs ?? Date.now();
  cleanupAbandonedDemoSessions(nowMs);

  const uniqueToken = generateRandomHex(10);
  const sessionId = `demo_sess_${uniqueToken}`;
  const demoOrgId = `demo_org_${uniqueToken}`;
  const demoUserUid = `demo_usr_${uniqueToken}`;
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + DEMO_SESSION_TTL_MS).toISOString();
  const viewMode: OrgRole = params?.initialViewMode ?? 'admin';

  const templates = await buildPreloadedDemoTemplates(
    demoOrgId,
    demoUserUid,
    createdAt
  );

  const inspectionTmpl =
    templates.find((t) => t.name === 'Inspection Report') || templates[0];

  const sampleHistoryDoc: GeneratedDocumentRecord = {
    id: `demo_doc_history_${generateRandomHex(5)}`,
    organizationId: demoOrgId,
    templateId: inspectionTmpl.id,
    templateName: inspectionTmpl.name,
    templateVersion: inspectionTmpl.version,
    outputFormat: 'docx',
    outputFileName: 'Inspection_Report_PLT409B_Sample.docx',
    fileBase64: inspectionTmpl.fileBase64,
    valuesSummary:
      'Company Name: Aurora Logistics Ltd. · Plot Number: PLT-409B · Plot Area: 2450.50 · Inspection Date: 18/10/2026',
    generatedByUid: demoUserUid,
    generatedByName: 'Doczi Demo Visitor',
    generatedByEmail: `visitor-${uniqueToken.slice(0, 6)}@demo.doczi.local`,
    createdAt,
  };

  const organization: OrganizationRecord = {
    organizationId: demoOrgId,
    id: demoOrgId,
    organizationName: 'Doczi Demo Workspace',
    name: 'Doczi Demo Workspace',
    registeredEmail: `visitor-${uniqueToken.slice(0, 6)}@demo.doczi.local`,
    contactEmail: `visitor-${uniqueToken.slice(0, 6)}@demo.doczi.local`,
    contactPerson: 'Doczi Demo Visitor',
    contactMobile: '+1 (555) 010-9900',
    contactPhone: '+1 (555) 010-9900',
    status: 'Active',
    initialAdminEmail: `visitor-${uniqueToken.slice(0, 6)}@demo.doczi.local`,
    memberCount: 2,
    templateCount: templates.length,
    isTestOrg: true,
    createdByUid: demoUserUid,
    ownerId: demoUserUid,
    createdAt,
    updatedAt: createdAt,
  };

  const userProfile: UserProfileRecord = {
    uid: demoUserUid,
    fullName: 'Doczi Demo Visitor',
    displayName: 'Doczi Demo Visitor',
    email: `visitor-${uniqueToken.slice(0, 6)}@demo.doczi.local`,
    emailVerified: true,
    createdAt,
    updatedAt: createdAt,
    accountStatus: 'Active',
    organizationId: demoOrgId,
    role: viewMode,
    status: 'active',
    isTestAccount: true,
  };

  const members: OrganizationMemberRecord[] = [
    {
      uid: demoUserUid,
      id: demoUserUid,
      organizationId: demoOrgId,
      name: 'Doczi Demo Visitor (You)',
      email: userProfile.email,
      role: 'admin',
      status: 'Active',
      joinedAt: createdAt,
      invitedBy: demoUserUid,
      addedBy: demoUserUid,
      createdAt,
      updatedAt: createdAt,
    },
    {
      uid: `demo_member_${generateRandomHex(5)}`,
      id: `demo_member_${generateRandomHex(5)}`,
      organizationId: demoOrgId,
      name: 'Samira Patel (Sample Team User)',
      email: 'samira.demo@demo.doczi.local',
      role: 'user',
      status: 'Active',
      joinedAt: createdAt,
      invitedBy: demoUserUid,
      addedBy: demoUserUid,
      createdAt,
      updatedAt: createdAt,
    },
  ];

  const session: DemoSessionState = {
    sessionId,
    demoOrgId,
    demoUserUid,
    createdAt,
    expiresAt,
    viewMode,
    isInvalidated: false,
    organization,
    userProfile,
    members,
    templates,
    documents: [sampleHistoryDoc],
    uploadCount: 0,
    generationCount: 0,
  };

  persistDemoSessionToSessionStorage(session);
  return session;
}

/**
 * Saves an active demo session strictly to browser sessionStorage (never Firestore or shared localStorage).
 */
export function persistDemoSessionToSessionStorage(
  session: DemoSessionState
): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  if (session.isInvalidated || invalidatedDemoSessionIds.has(session.sessionId)) {
    return;
  }
  try {
    window.sessionStorage.setItem(
      `${DEMO_SESSION_STORAGE_PREFIX}${session.sessionId}`,
      JSON.stringify(session)
    );
    window.sessionStorage.setItem(
      DEMO_ACTIVE_SESSION_POINTER_KEY,
      session.sessionId
    );
  } catch {
    // ignore storage quota errors in private browsing
  }
}

/**
 * Checks whether a demo session is expired, invalidated, or missing.
 */
export function isDemoSessionValid(
  session: DemoSessionState | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!session) return false;
  if (session.isInvalidated) return false;
  if (invalidatedDemoSessionIds.has(session.sessionId)) return false;
  if (!session.sessionId.startsWith('demo_sess_')) return false;
  if (!session.demoOrgId.startsWith('demo_org_')) return false;
  const expMs = new Date(session.expiresAt).getTime();
  if (Number.isNaN(expMs) || nowMs >= expMs) return false;
  return true;
}

/**
 * Enforces strict tenant & visitor isolation: a demo session can ONLY access
 * its own temporary demoOrgId and can never read or mutate another visitor's
 * demo session or a real organization.
 */
export function canDemoSessionAccessOrganization(
  session: DemoSessionState | null | undefined,
  targetOrganizationId: string,
  nowMs = Date.now()
): boolean {
  if (!isDemoSessionValid(session, nowMs)) return false;
  if (!targetOrganizationId || !targetOrganizationId.startsWith('demo_org_')) {
    return false;
  }
  return session!.demoOrgId === targetOrganizationId;
}

/**
 * Switches between Admin View and User View inside the isolated Demo Session.
 * Never grants real administrator permissions on any real organization.
 */
export function switchDemoSessionViewMode(
  session: DemoSessionState,
  nextViewMode: OrgRole,
  nowMs = Date.now()
): DemoSessionState {
  if (!isDemoSessionValid(session, nowMs)) {
    throw new Error('Demo session has expired or been exited.');
  }
  const normalizedRole: OrgRole = nextViewMode === 'admin' ? 'admin' : 'user';
  const updated: DemoSessionState = {
    ...session,
    viewMode: normalizedRole,
    userProfile: {
      ...session.userProfile,
      role: normalizedRole,
      updatedAt: new Date(nowMs).toISOString(),
    },
  };
  persistDemoSessionToSessionStorage(updated);
  return updated;
}

/**
 * Validates reasonable upload limits in Demo Mode (Section 6).
 */
export function validateDemoTemplateUpload(
  session: DemoSessionState,
  fileSizeBytes: number,
  nowMs = Date.now()
): { allowed: boolean; error?: string } {
  if (!isDemoSessionValid(session, nowMs)) {
    return {
      allowed: false,
      error: 'Your demo session has expired. Please start a new Try Me session.',
    };
  }
  if (fileSizeBytes > DEMO_MAX_UPLOAD_FILE_SIZE_BYTES) {
    return {
      allowed: false,
      error: `Demo mode restricts uploaded template files to ${DEMO_MAX_UPLOAD_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
    };
  }
  if (session.templates.length >= DEMO_MAX_TEMPLATES) {
    return {
      allowed: false,
      error: `Demo mode allows up to ${DEMO_MAX_TEMPLATES} templates per session. Delete a sample template or exit and start a fresh demo.`,
    };
  }
  return { allowed: true };
}

/**
 * Validates reasonable document generation limits in Demo Mode (Section 6).
 */
export function validateDemoDocumentGeneration(
  session: DemoSessionState,
  requestedCount = 1,
  nowMs = Date.now()
): { allowed: boolean; error?: string } {
  if (!isDemoSessionValid(session, nowMs)) {
    return {
      allowed: false,
      error: 'Your demo session has expired. Please start a new Try Me session.',
    };
  }
  if (session.generationCount + requestedCount > DEMO_MAX_GENERATED_DOCUMENTS) {
    return {
      allowed: false,
      error: `Demo mode allows up to ${DEMO_MAX_GENERATED_DOCUMENTS} generated documents per session.`,
    };
  }
  return { allowed: true };
}

/**
 * Blocks real email invitations from being sent in Demo Mode (Section 6).
 */
export function validateDemoEmailInvitation(): {
  allowed: boolean;
  error: string;
} {
  return {
    allowed: false,
    error:
      'Real email invitations are disabled in Demo Mode. Create an organization account to invite real team members.',
  };
}

/**
 * Immediately invalidates the demo session, wipes all temporary templates,
 * reference files, form configurations, and generated documents from memory and
 * browser storage (Sections 4 & 7).
 */
export function invalidateAndClearDemoSession(
  sessionOrId?: DemoSessionState | string | null
): void {
  const sessionId =
    typeof sessionOrId === 'string'
      ? sessionOrId
      : sessionOrId?.sessionId || null;

  if (sessionId) {
    invalidatedDemoSessionIds.add(sessionId);
  }

  if (typeof sessionOrId === 'object' && sessionOrId !== null) {
    sessionOrId.isInvalidated = true;
    sessionOrId.templates = [];
    sessionOrId.documents = [];
    sessionOrId.members = [];
  }

  if (typeof window !== 'undefined') {
    try {
      if (window.sessionStorage) {
        if (sessionId) {
          window.sessionStorage.removeItem(
            `${DEMO_SESSION_STORAGE_PREFIX}${sessionId}`
          );
        }
        const activeId = window.sessionStorage.getItem(
          DEMO_ACTIVE_SESSION_POINTER_KEY
        );
        if (!sessionId || activeId === sessionId) {
          window.sessionStorage.removeItem(DEMO_ACTIVE_SESSION_POINTER_KEY);
        }
        // Also remove any remaining demo session keys for this tab
        const keysToClear: string[] = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k && k.startsWith(DEMO_SESSION_STORAGE_PREFIX)) {
            keysToClear.push(k);
          }
        }
        for (const k of keysToClear) {
          window.sessionStorage.removeItem(k);
        }
      }
    } catch {
      // ignore
    }
  }
}
