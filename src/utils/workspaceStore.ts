import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  DocumentTemplate,
  GeneratedDocumentRecord,
  OrganizationInvitationRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  OrgRole,
  PendingOrganizationRegistration,
  UserProfileRecord,
} from '../types/doczi.ts';
import {
  createSampleDocxTemplateBase64,
  createSampleXlsxTemplateBase64,
  extractPlaceholdersFromFile,
} from './documentEngine.ts';
import {
  normalizeCanonicalEmail,
  normalizeMemberStatus,
  normalizeOrgRole,
  normalizeOrgStatus,
  sha256HexSync,
  TEST_ACCOUNT_EMAIL,
  TEST_ACCOUNT_PASSWORD,
  TEST_ACCOUNT_UID,
  TEST_ORG_ID,
  TEST_ORG_NAME,
} from './authOrganizationEngine.ts';

export {
  TEST_ORG_ID,
  TEST_ORG_NAME,
  TEST_ACCOUNT_EMAIL,
  TEST_ACCOUNT_PASSWORD,
  TEST_ACCOUNT_UID,
};

const LOCAL_TEMPLATES_KEY = 'doczi_templates_v4';
const LOCAL_DOCS_KEY = 'doczi_documents_v4';
const LOCAL_MEMBERS_KEY = 'doczi_members_v4';
const LOCAL_ORGS_KEY = 'doczi_orgs_v4';
const LOCAL_INVITATIONS_KEY = 'doczi_invitations_v4';
const LOCAL_PENDING_REGS_KEY = 'doczi_pending_regs_v4';
const LOCAL_USERS_KEY = 'doczi_users_v4';
const LOCAL_AUTH_VERIFIERS_KEY = 'doczi_auth_verifiers_v4';
// Ephemeral map of invitationId -> latest acceptUrl for convenient in-app email preview testing
// (Raw token is never stored in OrganizationInvitationRecord or Firestore)
const LOCAL_EMAIL_PREVIEW_LINKS_KEY = 'doczi_email_preview_links_v4';

export interface LocalAuthIdentityVerifier {
  uid: string;
  email: string;
  fullName: string;
  passwordVerifierHash: string;
  emailVerified: boolean;
  createdAt: string;
}

export async function buildInitialSeedData(): Promise<{
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
  invitationsByOrg: Record<string, OrganizationInvitationRecord[]>;
  pendingRegistrations: PendingOrganizationRegistration[];
  templatesByOrg: Record<string, DocumentTemplate[]>;
  documentsByOrg: Record<string, GeneratedDocumentRecord[]>;
  usersByUid: Record<string, UserProfileRecord>;
}> {
  const nowIso = new Date().toISOString();

  const docxBase64 = await createSampleDocxTemplateBase64('inspection');
  const docxExtraction = await extractPlaceholdersFromFile(docxBase64, 'docx');

  const xlsxBase64 = await createSampleXlsxTemplateBase64();
  const xlsxExtraction = await extractPlaceholdersFromFile(xlsxBase64, 'xlsx');

  const clearanceBase64 = await createSampleDocxTemplateBase64('clearance_memo');
  const clearanceExtraction = await extractPlaceholdersFromFile(clearanceBase64, 'docx');

  const contractBase64 = await createSampleDocxTemplateBase64('contract');
  const contractExtraction = await extractPlaceholdersFromFile(contractBase64, 'docx');

  const organizations: OrganizationRecord[] = [
    {
      organizationId: TEST_ORG_ID,
      id: TEST_ORG_ID,
      organizationName: TEST_ORG_NAME,
      name: TEST_ORG_NAME,
      registeredEmail: TEST_ACCOUNT_EMAIL,
      contactEmail: TEST_ACCOUNT_EMAIL,
      contactPerson: 'Doczi Test Administrator',
      contactMobile: '+1 (555) 019-2834',
      contactPhone: '+1 (555) 019-2834',
      status: 'Active',
      initialAdminEmail: TEST_ACCOUNT_EMAIL,
      memberCount: 3,
      templateCount: 4,
      isTestOrg: true,
      createdByUid: TEST_ACCOUNT_UID,
      ownerId: TEST_ACCOUNT_UID,
      createdAt: '2026-10-01T09:00:00.000Z',
      updatedAt: nowIso,
    },
  ];

  const membersByOrg: Record<string, OrganizationMemberRecord[]> = {
    [TEST_ORG_ID]: [
      {
        uid: TEST_ACCOUNT_UID,
        id: TEST_ACCOUNT_UID,
        organizationId: TEST_ORG_ID,
        name: 'Doczi Test Administrator',
        email: TEST_ACCOUNT_EMAIL,
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-01T09:00:00.000Z',
        invitedBy: TEST_ACCOUNT_UID,
        addedBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-01T09:00:00.000Z',
        updatedAt: nowIso,
      },
      {
        uid: 'usr_test_member_2',
        id: 'usr_test_member_2',
        organizationId: TEST_ORG_ID,
        name: 'Samira Patel (Field Inspector)',
        email: 'samira.user@doczi.app',
        role: 'user',
        status: 'Active',
        joinedAt: '2026-10-04T10:15:00.000Z',
        invitedBy: TEST_ACCOUNT_UID,
        addedBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-04T10:15:00.000Z',
        updatedAt: nowIso,
      },
      {
        uid: 'usr_test_member_3',
        id: 'usr_test_member_3',
        organizationId: TEST_ORG_ID,
        name: 'Liam O-Connor (Operations Admin)',
        email: 'liam.admin@doczi.app',
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-08T15:30:00.000Z',
        invitedBy: TEST_ACCOUNT_UID,
        addedBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-08T15:30:00.000Z',
        updatedAt: nowIso,
      },
    ],
  };

  const invitationsByOrg: Record<string, OrganizationInvitationRecord[]> = {
    [TEST_ORG_ID]: [],
  };

  const usersByUid: Record<string, UserProfileRecord> = {
    [TEST_ACCOUNT_UID]: {
      uid: TEST_ACCOUNT_UID,
      fullName: 'Doczi Test Administrator',
      displayName: 'Doczi Test Administrator',
      email: TEST_ACCOUNT_EMAIL,
      emailVerified: true,
      createdAt: '2026-10-01T09:00:00.000Z',
      updatedAt: nowIso,
      accountStatus: 'Active',
      organizationId: TEST_ORG_ID,
      role: 'admin',
      status: 'active',
      isTestAccount: true,
    },
    usr_test_member_2: {
      uid: 'usr_test_member_2',
      fullName: 'Samira Patel (Field Inspector)',
      displayName: 'Samira Patel (Field Inspector)',
      email: 'samira.user@doczi.app',
      emailVerified: true,
      createdAt: '2026-10-04T10:15:00.000Z',
      updatedAt: nowIso,
      accountStatus: 'Active',
      organizationId: TEST_ORG_ID,
      role: 'user',
      status: 'active',
      isTestAccount: false,
    },
    usr_test_member_3: {
      uid: 'usr_test_member_3',
      fullName: 'Liam O-Connor (Operations Admin)',
      displayName: 'Liam O-Connor (Operations Admin)',
      email: 'liam.admin@doczi.app',
      emailVerified: true,
      createdAt: '2026-10-08T15:30:00.000Z',
      updatedAt: nowIso,
      accountStatus: 'Active',
      organizationId: TEST_ORG_ID,
      role: 'admin',
      status: 'active',
      isTestAccount: false,
    },
  };

  const templatesByOrg: Record<string, DocumentTemplate[]> = {
    [TEST_ORG_ID]: [
      {
        id: 'tmpl_plot_inspection_docx',
        organizationId: TEST_ORG_ID,
        name: 'Commercial Plot Inspection Certificate',
        description:
          'Official municipal clearance certificate (.docx) with header, compliance table, and inspector remarks.',
        category: 'Inspections & Compliance',
        fileName: 'Commercial_Plot_Inspection_Template.docx',
        fileSize: Math.round((docxBase64.length * 3) / 4),
        fileType: 'docx',
        fileBase64: docxBase64,
        placeholderCount: docxExtraction.placeholderCount,
        fields: docxExtraction.fields,
        status: 'published',
        version: 2,
        createdBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-12T10:00:00.000Z',
        updatedAt: '2026-10-18T08:30:00.000Z',
      },
      {
        id: 'tmpl_land_valuation_xlsx',
        organizationId: TEST_ORG_ID,
        name: 'Land Valuation & Lease Schedule',
        description:
          'Multi-sheet Excel workbook (.xlsx) with preserved lease rate formula and hidden compliance audit ledger.',
        category: 'Finance & Valuation',
        fileName: 'Land_Valuation_Lease_Schedule.xlsx',
        fileSize: Math.round((xlsxBase64.length * 3) / 4),
        fileType: 'xlsx',
        fileBase64: xlsxBase64,
        placeholderCount: xlsxExtraction.placeholderCount,
        fields: xlsxExtraction.fields,
        status: 'published',
        version: 1,
        createdBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-14T13:20:00.000Z',
        updatedAt: '2026-10-18T09:15:00.000Z',
      },
      {
        id: 'tmpl_plot_clearance_memo_docx',
        organizationId: TEST_ORG_ID,
        name: 'Plot Handover & Financial Clearance Memo',
        description:
          'Executive plot handover memorandum (.docx) sharing core inspection fields plus estimated project cost.',
        category: 'Inspections & Compliance',
        fileName: 'Plot_Handover_Financial_Clearance_Memo.docx',
        fileSize: Math.round((clearanceBase64.length * 3) / 4),
        fileType: 'docx',
        fileBase64: clearanceBase64,
        placeholderCount: clearanceExtraction.placeholderCount,
        fields: clearanceExtraction.fields,
        status: 'published',
        version: 1,
        createdBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-15T11:00:00.000Z',
        updatedAt: '2026-10-18T10:00:00.000Z',
      },
      {
        id: 'tmpl_service_agreement_draft',
        organizationId: TEST_ORG_ID,
        name: 'Master Commercial Service Agreement',
        description:
          'Draft client onboarding contract template with scope notes and auto-renewal selection.',
        category: 'Legal & Contracts',
        fileName: 'Master_Service_Agreement_v1.docx',
        fileSize: Math.round((contractBase64.length * 3) / 4),
        fileType: 'docx',
        fileBase64: contractBase64,
        placeholderCount: contractExtraction.placeholderCount,
        fields: contractExtraction.fields,
        status: 'draft',
        version: 1,
        createdBy: TEST_ACCOUNT_UID,
        createdAt: '2026-10-16T16:40:00.000Z',
        updatedAt: '2026-10-17T11:10:00.000Z',
      },
    ],
  };

  const documentsByOrg: Record<string, GeneratedDocumentRecord[]> = {
    [TEST_ORG_ID]: [
      {
        id: 'doc_sample_history_1',
        organizationId: TEST_ORG_ID,
        templateId: 'tmpl_plot_inspection_docx',
        templateName: 'Commercial Plot Inspection Certificate',
        templateVersion: 2,
        outputFormat: 'docx',
        outputFileName: 'Commercial_Plot_Inspection_Certificate_PLT409B.docx',
        fileBase64: docxBase64,
        valuesSummary:
          'Company Name: Aurora Logistics Ltd. · Plot Number: PLT-409B · Plot Area: 2450.50 · Inspection Date: 18/10/2026',
        generatedByUid: TEST_ACCOUNT_UID,
        generatedByName: 'Doczi Test Administrator',
        generatedByEmail: TEST_ACCOUNT_EMAIL,
        createdAt: '2026-10-18T09:45:00.000Z',
      },
    ],
  };

  return {
    organizations,
    membersByOrg,
    invitationsByOrg,
    pendingRegistrations: [],
    templatesByOrg,
    documentsByOrg,
    usersByUid,
  };
}

function normalizeLoadedOrg(raw: Partial<OrganizationRecord>): OrganizationRecord {
  const orgId = raw.organizationId || raw.id || TEST_ORG_ID;
  const orgName = raw.organizationName || raw.name || 'Organization';
  const email = normalizeCanonicalEmail(
    raw.registeredEmail || raw.contactEmail || raw.initialAdminEmail || ''
  );
  const mobile = raw.contactMobile || raw.contactPhone || '';
  const createdBy = raw.createdByUid || raw.ownerId || TEST_ACCOUNT_UID;
  const nowIso = new Date().toISOString();

  return {
    organizationId: orgId,
    id: orgId,
    organizationName: orgName,
    name: orgName,
    registeredEmail: email,
    contactEmail: email,
    contactPerson: raw.contactPerson || orgName,
    contactMobile: mobile,
    contactPhone: mobile,
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
    status: normalizeOrgStatus(raw.status),
    createdByUid: createdBy,
    ownerId: createdBy,
    initialAdminEmail: email,
    memberCount: typeof raw.memberCount === 'number' ? raw.memberCount : 1,
    templateCount: typeof raw.templateCount === 'number' ? raw.templateCount : 0,
    isTestOrg: Boolean(raw.isTestOrg || orgId === TEST_ORG_ID),
  };
}

function normalizeLoadedMember(
  raw: Partial<OrganizationMemberRecord>,
  fallbackOrgId: string
): OrganizationMemberRecord {
  const uid = raw.uid || raw.id || `usr_${Date.now()}`;
  const nowIso = new Date().toISOString();
  const joined = raw.joinedAt || raw.createdAt || nowIso;
  const invitedBy = raw.invitedBy || raw.addedBy || uid;
  return {
    uid,
    id: uid,
    organizationId: raw.organizationId || fallbackOrgId,
    name: raw.name || (raw.email ? raw.email.split('@')[0] : 'Member'),
    email: normalizeCanonicalEmail(raw.email || ''),
    role: normalizeOrgRole(raw.role),
    status: normalizeMemberStatus(raw.status),
    joinedAt: joined,
    invitedBy,
    addedBy: invitedBy,
    createdAt: joined,
    updatedAt: raw.updatedAt || nowIso,
  };
}

export function loadLocalWorkspaceData(fallback: {
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
  invitationsByOrg: Record<string, OrganizationInvitationRecord[]>;
  pendingRegistrations: PendingOrganizationRegistration[];
  templatesByOrg: Record<string, DocumentTemplate[]>;
  documentsByOrg: Record<string, GeneratedDocumentRecord[]>;
  usersByUid: Record<string, UserProfileRecord>;
}) {
  if (typeof window === 'undefined') return fallback;
  try {
    const rawOrgs = window.localStorage.getItem(LOCAL_ORGS_KEY);
    const rawMembers = window.localStorage.getItem(LOCAL_MEMBERS_KEY);
    const rawInvitations = window.localStorage.getItem(LOCAL_INVITATIONS_KEY);
    const rawPendingRegs = window.localStorage.getItem(LOCAL_PENDING_REGS_KEY);
    const rawTemplates = window.localStorage.getItem(LOCAL_TEMPLATES_KEY);
    const rawDocs = window.localStorage.getItem(LOCAL_DOCS_KEY);
    const rawUsers = window.localStorage.getItem(LOCAL_USERS_KEY);

    const parsedOrgs: OrganizationRecord[] = rawOrgs
      ? (JSON.parse(rawOrgs) as Partial<OrganizationRecord>[]).map(normalizeLoadedOrg)
      : fallback.organizations;

    // Ensure TEST_ORG_ID always exists
    if (!parsedOrgs.some((o) => o.organizationId === TEST_ORG_ID)) {
      parsedOrgs.push(...fallback.organizations);
    }

    const parsedMembersRaw: Record<string, Partial<OrganizationMemberRecord>[]> = rawMembers
      ? JSON.parse(rawMembers)
      : fallback.membersByOrg;

    const normalizedMembersByOrg: Record<string, OrganizationMemberRecord[]> = {};
    for (const [orgId, list] of Object.entries(parsedMembersRaw)) {
      normalizedMembersByOrg[orgId] = (list || []).map((m) =>
        normalizeLoadedMember(m, orgId)
      );
    }
    if (!normalizedMembersByOrg[TEST_ORG_ID]) {
      normalizedMembersByOrg[TEST_ORG_ID] = fallback.membersByOrg[TEST_ORG_ID];
    }

    return {
      organizations: parsedOrgs,
      membersByOrg: normalizedMembersByOrg,
      invitationsByOrg: rawInvitations
        ? JSON.parse(rawInvitations)
        : fallback.invitationsByOrg,
      pendingRegistrations: rawPendingRegs
        ? JSON.parse(rawPendingRegs)
        : fallback.pendingRegistrations,
      templatesByOrg: rawTemplates
        ? JSON.parse(rawTemplates)
        : fallback.templatesByOrg,
      documentsByOrg: rawDocs ? JSON.parse(rawDocs) : fallback.documentsByOrg,
      usersByUid: rawUsers ? JSON.parse(rawUsers) : fallback.usersByUid,
    };
  } catch {
    return fallback;
  }
}

export function saveLocalWorkspaceData(data: {
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
  invitationsByOrg: Record<string, OrganizationInvitationRecord[]>;
  pendingRegistrations: PendingOrganizationRegistration[];
  templatesByOrg: Record<string, DocumentTemplate[]>;
  documentsByOrg: Record<string, GeneratedDocumentRecord[]>;
  usersByUid: Record<string, UserProfileRecord>;
}) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_ORGS_KEY, JSON.stringify(data.organizations));
    window.localStorage.setItem(LOCAL_MEMBERS_KEY, JSON.stringify(data.membersByOrg));
    window.localStorage.setItem(
      LOCAL_INVITATIONS_KEY,
      JSON.stringify(data.invitationsByOrg)
    );
    window.localStorage.setItem(
      LOCAL_PENDING_REGS_KEY,
      JSON.stringify(data.pendingRegistrations)
    );
    window.localStorage.setItem(
      LOCAL_TEMPLATES_KEY,
      JSON.stringify(data.templatesByOrg)
    );
    window.localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(data.documentsByOrg));
    window.localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(data.usersByUid));
  } catch {
    // ignore storage quota errors
  }
}

/* ============================================================================
 * LOCAL HASHED AUTHENTICATION VERIFIERS (Never stores raw passwords)
 * ========================================================================== */

function computePasswordVerifierHash(email: string, password: string): string {
  return sha256HexSync(`doczi_auth_v1:${normalizeCanonicalEmail(email)}:${password}`);
}

export function loadAuthVerifiers(): Record<string, LocalAuthIdentityVerifier> {
  const defaultTestVerifier: LocalAuthIdentityVerifier = {
    uid: TEST_ACCOUNT_UID,
    email: TEST_ACCOUNT_EMAIL,
    fullName: 'Doczi Test Administrator',
    passwordVerifierHash: computePasswordVerifierHash(
      TEST_ACCOUNT_EMAIL,
      TEST_ACCOUNT_PASSWORD
    ),
    emailVerified: true,
    createdAt: '2026-10-01T09:00:00.000Z',
  };

  if (typeof window === 'undefined') {
    return { [TEST_ACCOUNT_EMAIL]: defaultTestVerifier };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_AUTH_VERIFIERS_KEY);
    const parsed: Record<string, LocalAuthIdentityVerifier> = raw
      ? JSON.parse(raw)
      : {};
    parsed[TEST_ACCOUNT_EMAIL] = defaultTestVerifier;
    return parsed;
  } catch {
    return { [TEST_ACCOUNT_EMAIL]: defaultTestVerifier };
  }
}

export function saveAuthVerifier(params: {
  uid: string;
  email: string;
  fullName: string;
  password: string;
  emailVerified: boolean;
}): LocalAuthIdentityVerifier {
  const cleanEmail = normalizeCanonicalEmail(params.email);
  const verifiers = loadAuthVerifiers();
  const existing = verifiers[cleanEmail];
  const record: LocalAuthIdentityVerifier = {
    uid: existing?.uid || params.uid,
    email: cleanEmail,
    fullName: params.fullName.trim() || existing?.fullName || cleanEmail.split('@')[0],
    passwordVerifierHash: computePasswordVerifierHash(cleanEmail, params.password),
    emailVerified: params.emailVerified,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
  verifiers[cleanEmail] = record;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        LOCAL_AUTH_VERIFIERS_KEY,
        JSON.stringify(verifiers)
      );
    } catch {
      // ignore
    }
  }
  return record;
}

export function markAuthVerifierEmailVerified(email: string): void {
  const cleanEmail = normalizeCanonicalEmail(email);
  const verifiers = loadAuthVerifiers();
  if (verifiers[cleanEmail]) {
    verifiers[cleanEmail] = {
      ...verifiers[cleanEmail],
      emailVerified: true,
    };
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          LOCAL_AUTH_VERIFIERS_KEY,
          JSON.stringify(verifiers)
        );
      } catch {
        // ignore
      }
    }
  }
}

export function findAuthVerifierByEmail(
  email: string
): LocalAuthIdentityVerifier | undefined {
  const cleanEmail = normalizeCanonicalEmail(email);
  const verifiers = loadAuthVerifiers();
  return verifiers[cleanEmail];
}

export function verifyLocalAccountPassword(
  email: string,
  password: string
): {
  valid: boolean;
  verifier?: LocalAuthIdentityVerifier;
  error?: string;
} {
  const cleanEmail = normalizeCanonicalEmail(email);
  const verifiers = loadAuthVerifiers();
  const target = verifiers[cleanEmail];
  if (!target) {
    return {
      valid: false,
      error: 'Invalid email or password. Please verify your credentials.',
    };
  }
  const incomingHash = computePasswordVerifierHash(cleanEmail, password);
  if (incomingHash !== target.passwordVerifierHash) {
    return {
      valid: false,
      error: 'Invalid email or password. Please verify your credentials.',
    };
  }
  return { valid: true, verifier: target };
}

/* ============================================================================
 * EPHEMERAL INVITATION EMAIL LINK PREVIEW MAP (UI convenience only)
 * ========================================================================== */

export function saveInvitationPreviewUrl(
  invitationId: string,
  acceptUrl: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LOCAL_EMAIL_PREVIEW_LINKS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[invitationId] = acceptUrl;
    window.localStorage.setItem(
      LOCAL_EMAIL_PREVIEW_LINKS_KEY,
      JSON.stringify(map)
    );
  } catch {
    // ignore
  }
}

export function getInvitationPreviewUrl(invitationId: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(LOCAL_EMAIL_PREVIEW_LINKS_KEY);
    if (!raw) return undefined;
    const map: Record<string, string> = JSON.parse(raw);
    return map[invitationId];
  } catch {
    return undefined;
  }
}

/* ============================================================================
 * FIRESTORE SYNCHRONIZATION & HYDRATION HELPERS
 * ========================================================================== */

function timestampToIso(value: unknown, fallbackIso: string): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: () => Date }).toDate === 'function'
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return fallbackIso;
    }
  }
  if (typeof value === 'string' && value.length >= 10) return value;
  return fallbackIso;
}

export async function syncFirebaseUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  organizationId?: string;
  role?: OrgRole;
}): Promise<UserProfileRecord> {
  const email = normalizeCanonicalEmail(user.email || '');
  const isTest = email === TEST_ACCOUNT_EMAIL;
  const fullName = (
    user.displayName ||
    email.split('@')[0] ||
    'Doczi Member'
  ).slice(0, 110);

  const nowIso = new Date().toISOString();
  const userPath = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid || user.uid,
        fullName: data.fullName || data.displayName || fullName,
        displayName: data.fullName || data.displayName || fullName,
        email: normalizeCanonicalEmail(data.email || email),
        emailVerified: Boolean(user.emailVerified || data.emailVerified),
        createdAt: timestampToIso(data.createdAt, nowIso),
        updatedAt: nowIso,
        accountStatus: data.accountStatus || 'Active',
        // Never invent TEST_ORG_ID or 'user' over unresolved membership —
        // let resolveAuthorizedWorkspacesForUser determine the authoritative workspace & role
        organizationId: user.organizationId || (isTest ? TEST_ORG_ID : ''),
        role: user.role ? normalizeOrgRole(user.role) : isTest ? 'admin' : 'user',
        status: data.status === 'deactivated' ? 'deactivated' : 'active',
        isTestAccount: Boolean(data.isTestAccount || isTest),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const newProfile: UserProfileRecord = {
    uid: user.uid,
    fullName,
    displayName: fullName,
    email: email.slice(0, 250),
    emailVerified: user.emailVerified,
    createdAt: nowIso,
    updatedAt: nowIso,
    accountStatus: user.emailVerified ? 'Active' : 'Pending Verification',
    organizationId: user.organizationId || (isTest ? TEST_ORG_ID : ''),
    role: user.role ? normalizeOrgRole(user.role) : isTest ? 'admin' : 'user',
    status: 'active',
    isTestAccount: isTest,
  };

  if (auth.currentUser && auth.currentUser.uid === user.uid && user.emailVerified) {
    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: newProfile.uid,
        fullName: newProfile.fullName,
        email: newProfile.email,
        emailVerified: true,
        accountStatus: 'Active',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  }

  return newProfile;
}

export async function persistUserMembershipIndexIfAuthed(params: {
  uid: string;
  organizationId: string;
  organizationName: string;
  role: OrgRole;
  status: 'Active' | 'Deactivated';
}): Promise<void> {
  if (
    !auth.currentUser ||
    !auth.currentUser.emailVerified ||
    auth.currentUser.uid !== params.uid
  ) {
    return;
  }
  const path = `users/${params.uid}/memberships/${params.organizationId}`;
  try {
    const ref = doc(db, 'users', params.uid, 'memberships', params.organizationId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        organizationName: params.organizationName.slice(0, 120),
        role: normalizeOrgRole(params.role),
        status: params.status,
      });
    } else {
      await setDoc(ref, {
        uid: params.uid,
        organizationId: params.organizationId,
        organizationName: params.organizationName.slice(0, 120),
        role: normalizeOrgRole(params.role),
        status: params.status,
        joinedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function persistOrganizationToFirestoreIfAuthed(
  organization: OrganizationRecord,
  initialAdmin?: OrganizationMemberRecord
): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
  } catch {
    // proceed with current token state if offline
  }
  if (!auth.currentUser || !auth.currentUser.emailVerified) return false;

  const orgPath = `organizations/${organization.organizationId}`;
  try {
    // Ensure user profile doc exists in Firestore
    const userRef = doc(db, 'users', auth.currentUser.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      const email = normalizeCanonicalEmail(
        auth.currentUser.email || organization.registeredEmail
      );
      await setDoc(userRef, {
        uid: auth.currentUser.uid,
        fullName: (
          auth.currentUser.displayName ||
          organization.contactPerson ||
          organization.organizationName ||
          email.split('@')[0]
        ).slice(0, 120),
        email: email.slice(0, 250),
        emailVerified: true,
        accountStatus: 'Active',
        createdAt: serverTimestamp(),
      });
    }

    const orgRef = doc(db, 'organizations', organization.organizationId);
    const existing = await getDoc(orgRef);
    if (!existing.exists()) {
      await setDoc(orgRef, {
        organizationId: organization.organizationId,
        organizationName: organization.organizationName.slice(0, 120),
        registeredEmail: organization.registeredEmail.slice(0, 250),
        contactPerson: (organization.contactPerson || '').slice(0, 120),
        contactMobile: (organization.contactMobile || '').slice(0, 40),
        status: organization.status,
        createdByUid: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(orgRef, {
        organizationName: organization.organizationName.slice(0, 120),
        contactPerson: (organization.contactPerson || '').slice(0, 120),
        contactMobile: (organization.contactMobile || '').slice(0, 40),
        status: organization.status,
      });
    }

    if (initialAdmin) {
      const memRef = doc(
        db,
        'organizations',
        organization.organizationId,
        'members',
        auth.currentUser.uid
      );
      const memSnap = await getDoc(memRef);
      const resolvedRole = normalizeOrgRole(initialAdmin.role || 'admin');
      if (!memSnap.exists()) {
        await setDoc(memRef, {
          uid: auth.currentUser.uid,
          organizationId: organization.organizationId,
          role: resolvedRole,
          status: 'Active',
          joinedAt: serverTimestamp(),
          invitedBy: auth.currentUser.uid,
        });
      }
      await persistUserMembershipIndexIfAuthed({
        uid: auth.currentUser.uid,
        organizationId: organization.organizationId,
        organizationName: organization.organizationName,
        role: resolvedRole,
        status: 'Active',
      });
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, orgPath);
    return false;
  }
}

/**
 * Hydrates all organizations, memberships (including self-healed creator admin roles),
 * and templates belonging to an authenticated Firebase user from Firestore.
 * Ensures published apps recognize Organization Administrators across reloads and devices.
 */
export async function hydrateUserWorkspacesFromFirestore(params: {
  uid: string;
  email: string;
  fullName: string;
}): Promise<{
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
  templatesByOrg: Record<string, DocumentTemplate[]>;
}> {
  const emptyResult = {
    organizations: [] as OrganizationRecord[],
    membersByOrg: {} as Record<string, OrganizationMemberRecord[]>,
    templatesByOrg: {} as Record<string, DocumentTemplate[]>,
  };

  if (!auth.currentUser || auth.currentUser.uid !== params.uid) {
    return emptyResult;
  }

  const nowIso = new Date().toISOString();
  const cleanEmail = normalizeCanonicalEmail(params.email);
  const orgMap = new Map<string, OrganizationRecord>();
  const membersByOrg: Record<string, OrganizationMemberRecord[]> = {};
  const templatesByOrg: Record<string, DocumentTemplate[]> = {};

  const discoveredOrgIds = new Set<string>();

  // 1. Fetch organizations created by this user (always works even if membership index wasn't written yet)
  try {
    const ownedOrgsQuery = query(
      collection(db, 'organizations'),
      where('createdByUid', '==', params.uid)
    );
    const ownedOrgsSnap = await getDocs(ownedOrgsQuery);
    for (const d of ownedOrgsSnap.docs) {
      const data = d.data();
      const org = normalizeLoadedOrg({
        organizationId: data.organizationId || d.id,
        id: data.organizationId || d.id,
        organizationName: data.organizationName,
        name: data.organizationName,
        registeredEmail: data.registeredEmail,
        contactPerson: data.contactPerson,
        contactMobile: data.contactMobile,
        status: data.status,
        createdByUid: data.createdByUid,
        createdAt: timestampToIso(data.createdAt, nowIso),
        updatedAt: nowIso,
        isTestOrg: false,
      });
      orgMap.set(org.organizationId, org);
      discoveredOrgIds.add(org.organizationId);
    }
  } catch {
    // Non-fatal: continue to membership index
  }

  // 2. Fetch user-scoped membership index (/users/{uid}/memberships) for invited organizations
  try {
    const membershipsQuery = query(
      collection(db, 'users', params.uid, 'memberships'),
      where('uid', '==', params.uid)
    );
    const membershipsSnap = await getDocs(membershipsQuery);
    for (const d of membershipsSnap.docs) {
      const data = d.data();
      const orgId = data.organizationId || d.id;
      if (orgId) {
        discoveredOrgIds.add(orgId);
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. Hydrate each discovered organization's metadata, membership, and templates
  for (const orgId of discoveredOrgIds) {
    let org = orgMap.get(orgId);
    if (!org) {
      try {
        const orgSnap = await getDoc(doc(db, 'organizations', orgId));
        if (orgSnap.exists()) {
          const data = orgSnap.data();
          org = normalizeLoadedOrg({
            organizationId: data.organizationId || orgId,
            id: data.organizationId || orgId,
            organizationName: data.organizationName,
            name: data.organizationName,
            registeredEmail: data.registeredEmail,
            contactPerson: data.contactPerson,
            contactMobile: data.contactMobile,
            status: data.status,
            createdByUid: data.createdByUid,
            createdAt: timestampToIso(data.createdAt, nowIso),
            updatedAt: nowIso,
            isTestOrg: false,
          });
          orgMap.set(orgId, org);
        }
      } catch {
        continue;
      }
    }
    if (!org) continue;

    const orgMembers: OrganizationMemberRecord[] = [];
    const seenMemberUids = new Set<string>();

    // Fetch authoritative member record for this user
    let selfMemberFound = false;
    try {
      const selfMemRef = doc(db, 'organizations', orgId, 'members', params.uid);
      const selfMemSnap = await getDoc(selfMemRef);
      if (selfMemSnap.exists()) {
        const mData = selfMemSnap.data();
        const role =
          org.createdByUid === params.uid
            ? 'admin'
            : normalizeOrgRole(mData.role);
        orgMembers.push(
          normalizeLoadedMember(
            {
              uid: mData.uid || params.uid,
              id: mData.uid || params.uid,
              organizationId: orgId,
              name: params.fullName || org.contactPerson || cleanEmail.split('@')[0],
              email: cleanEmail,
              role,
              status: mData.status || 'Active',
              joinedAt: timestampToIso(mData.joinedAt, org.createdAt),
              invitedBy: mData.invitedBy || org.createdByUid,
            },
            orgId
          )
        );
        seenMemberUids.add(params.uid);
        selfMemberFound = true;
      }
    } catch {
      // Fall through to self-heal if org creator
    }

    // Self-heal: if this user is the verified creator of this Active organization,
    // guarantee their 'admin' membership record exists locally and in Firestore!
    if (!selfMemberFound && org.createdByUid === params.uid) {
      const healedAdmin = normalizeLoadedMember(
        {
          uid: params.uid,
          id: params.uid,
          organizationId: orgId,
          name: params.fullName || org.contactPerson || org.organizationName,
          email: cleanEmail || org.registeredEmail,
          role: 'admin',
          status: 'Active',
          joinedAt: org.createdAt,
          invitedBy: params.uid,
        },
        orgId
      );
      orgMembers.push(healedAdmin);
      seenMemberUids.add(params.uid);

      if (auth.currentUser.emailVerified) {
        try {
          await setDoc(doc(db, 'organizations', orgId, 'members', params.uid), {
            uid: params.uid,
            organizationId: orgId,
            role: 'admin',
            status: 'Active',
            joinedAt: serverTimestamp(),
            invitedBy: params.uid,
          });
          await persistUserMembershipIndexIfAuthed({
            uid: params.uid,
            organizationId: orgId,
            organizationName: org.organizationName,
            role: 'admin',
            status: 'Active',
          });
        } catch {
          // Non-fatal
        }
      }
    }

    // Fetch members invited by this admin
    try {
      const invitedMembersQuery = query(
        collection(db, 'organizations', orgId, 'members'),
        where('organizationId', '==', orgId),
        where('invitedBy', '==', params.uid)
      );
      const invitedSnap = await getDocs(invitedMembersQuery);
      for (const mDoc of invitedSnap.docs) {
        const mData = mDoc.data();
        const mUid = mData.uid || mDoc.id;
        if (!seenMemberUids.has(mUid)) {
          seenMemberUids.add(mUid);
          orgMembers.push(
            normalizeLoadedMember(
              {
                uid: mUid,
                id: mUid,
                organizationId: orgId,
                role: normalizeOrgRole(mData.role),
                status: mData.status || 'Active',
                joinedAt: timestampToIso(mData.joinedAt, nowIso),
                invitedBy: mData.invitedBy || params.uid,
              },
              orgId
            )
          );
        }
      }
    } catch {
      // Non-fatal
    }

    membersByOrg[orgId] = orgMembers;

    // Fetch templates (published + own drafts/archived)
    const tmplMap = new Map<string, DocumentTemplate>();
    const mapTemplateDoc = (d: { id: string; data: () => Record<string, unknown> }): DocumentTemplate => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        organizationId: String(data.organizationId || orgId),
        name: String(data.name || 'Untitled Template'),
        description: String(data.description || ''),
        category: typeof data.category === 'string' && data.category.trim() ? data.category : 'General',
        fileName: String(data.fileName || 'template.docx'),
        fileSize: Number(data.fileSize || 0),
        fileType: data.fileType === 'xlsx' ? 'xlsx' : 'docx',
        fileBase64: String(data.fileBase64 || ''),
        placeholderCount: Number(data.placeholderCount || 0),
        fields: Array.isArray(data.fields) ? (data.fields as DocumentTemplate['fields']) : [],
        status:
          data.status === 'published' || data.status === 'archived'
            ? data.status
            : 'draft',
        version: Number(data.version || 1),
        createdBy: String(data.createdBy || params.uid),
        createdAt: timestampToIso(data.createdAt, nowIso),
        updatedAt: timestampToIso(data.updatedAt, nowIso),
      };
    };

    try {
      const pubQ = query(
        collection(db, 'organizations', orgId, 'templates'),
        where('organizationId', '==', orgId),
        where('status', '==', 'published')
      );
      const pubSnap = await getDocs(pubQ);
      for (const d of pubSnap.docs) {
        const t = mapTemplateDoc(d);
        tmplMap.set(t.id, t);
      }
    } catch {
      // Non-fatal
    }

    try {
      const ownQ = query(
        collection(db, 'organizations', orgId, 'templates'),
        where('organizationId', '==', orgId),
        where('createdBy', '==', params.uid)
      );
      const ownSnap = await getDocs(ownQ);
      for (const d of ownSnap.docs) {
        const t = mapTemplateDoc(d);
        tmplMap.set(t.id, t);
      }
    } catch {
      // Non-fatal
    }

    if (tmplMap.size > 0) {
      templatesByOrg[orgId] = Array.from(tmplMap.values());
    }
  }

  return {
    organizations: Array.from(orgMap.values()),
    membersByOrg,
    templatesByOrg,
  };
}

export async function persistInvitationToFirestoreIfAuthed(
  invitation: OrganizationInvitationRecord
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const path = `organizations/${invitation.organizationId}/invitations/${invitation.invitationId}`;
  try {
    const ref = doc(
      db,
      'organizations',
      invitation.organizationId,
      'invitations',
      invitation.invitationId
    );
    await setDoc(ref, {
      invitationId: invitation.invitationId,
      organizationId: invitation.organizationId,
      invitedEmail: invitation.invitedEmail.slice(0, 250),
      role: normalizeOrgRole(invitation.role),
      invitedBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      expiresAt: invitation.expiresAt,
      status: invitation.status,
      tokenHash: invitation.tokenHash,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Recursively strips undefined keys from plain objects/arrays so Firestore
 * receives clean native Maps and Lists (including nested dropdownLinks).
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    }
    return clean as T;
  }
  return value;
}

export async function persistTemplateToFirestoreIfAuthed(
  template: DocumentTemplate
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const path = `organizations/${template.organizationId}/templates/${template.id}`;
  try {
    const ref = doc(
      db,
      'organizations',
      template.organizationId,
      'templates',
      template.id
    );
    const existingSnap = await getDoc(ref);
    const category = (template.category || 'General').slice(0, 80);
    const cleanFields = stripUndefinedDeep(template.fields.slice(0, 100));
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: template.name.slice(0, 140),
        description: template.description.slice(0, 500),
        category,
        fileName: template.fileName.slice(0, 200),
        fileSize: template.fileSize,
        fileType: template.fileType,
        fileBase64: template.fileBase64.slice(0, 740000),
        placeholderCount: template.placeholderCount,
        fields: cleanFields,
        status: template.status,
        version: template.version,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: template.id,
        organizationId: template.organizationId,
        name: template.name.slice(0, 140),
        description: template.description.slice(0, 500),
        category,
        fileName: template.fileName.slice(0, 200),
        fileSize: template.fileSize,
        fileType: template.fileType,
        fileBase64: template.fileBase64.slice(0, 740000),
        placeholderCount: template.placeholderCount,
        fields: cleanFields,
        status: template.status,
        version: template.version,
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteTemplateFromFirestoreIfAuthed(
  organizationId: string,
  templateId: string
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const path = `organizations/${organizationId}/templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'organizations', organizationId, 'templates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchPublishedTemplatesFromFirestoreIfAuthed(
  organizationId: string
): Promise<DocumentTemplate[]> {
  if (!auth.currentUser) return [];
  const path = `organizations/${organizationId}/templates`;
  try {
    const q = query(
      collection(db, 'organizations', organizationId, 'templates'),
      where('organizationId', '==', organizationId),
      where('status', '==', 'published')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        organizationId: data.organizationId,
        name: data.name,
        description: data.description,
        category: data.category || 'General',
        fileName: data.fileName,
        fileSize: data.fileSize,
        fileType: data.fileType,
        fileBase64: data.fileBase64,
        placeholderCount: data.placeholderCount,
        fields: data.fields || [],
        status: data.status,
        version: data.version || 1,
        createdBy: data.createdBy,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
