import type {
  AuthorizedWorkspaceOption,
  InvitationLifecycleStatus,
  MemberLifecycleStatus,
  OrganizationInvitationRecord,
  OrganizationLifecycleStatus,
  OrganizationMemberRecord,
  OrganizationRecord,
  OrgRole,
  PendingOrganizationRegistration,
  UserProfileRecord,
} from '../types/doczi.ts';

export const TEST_ORG_ID = 'org_doczi_test';
export const TEST_ORG_NAME = 'Doczi Test Organization';
export const TEST_ACCOUNT_EMAIL = 'test@doczi.app';
export const TEST_ACCOUNT_PASSWORD = 'Maddy@123';
export const TEST_ACCOUNT_UID = 'usr_test_doczi';

export const INVITATION_EXPIRY_HOURS = 48;
export const INVITATION_EXPIRY_MS = INVITATION_EXPIRY_HOURS * 60 * 60 * 1000;
export const VERIFICATION_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds cooldown
export const MAX_VERIFICATION_RESENDS = 5;

/**
 * Normalizes any email address into a canonical, case-insensitive login identifier.
 */
export function normalizeCanonicalEmail(email: string): string {
  return (email || '').trim().toLowerCase();
}

/**
 * Validates whether an email string is a well-formed email address.
 */
export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeCanonicalEmail(email);
  if (!clean || clean.length < 5 || clean.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

/**
 * Normalizes legacy ('org_admin' | 'org_user') or current ('admin' | 'user') role strings
 * into the strict two-role model: 'admin' | 'user'.
 */
export function normalizeOrgRole(role: string | undefined | null): OrgRole {
  if (role === 'admin' || role === 'org_admin') {
    return 'admin';
  }
  return 'user';
}

/**
 * Normalizes member status strings into 'Active' | 'Deactivated'.
 */
export function normalizeMemberStatus(
  status: string | undefined | null
): MemberLifecycleStatus {
  if (!status) return 'Active';
  const lower = status.toLowerCase();
  if (lower === 'deactivated' || lower === 'inactive') {
    return 'Deactivated';
  }
  return 'Active';
}

/**
 * Normalizes organization status strings into 'Pending Verification' | 'Active' | 'Suspended'.
 */
export function normalizeOrgStatus(
  status: string | undefined | null
): OrganizationLifecycleStatus {
  if (!status) return 'Active';
  const lower = status.toLowerCase();
  if (lower === 'pending verification' || lower === 'pending') {
    return 'Pending Verification';
  }
  if (lower === 'suspended' || lower === 'inactive') {
    return 'Suspended';
  }
  return 'Active';
}

/**
 * Validates password strength for organization registration and invitation acceptance.
 */
export function validatePasswordInput(
  password: string,
  confirmPassword?: string
): { valid: boolean; error?: string } {
  if (!password || password.length < 6) {
    return {
      valid: false,
      error: 'Password must be at least 6 characters long.',
    };
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return {
      valid: false,
      error: 'Passwords do not match. Please re-enter matching passwords.',
    };
  }
  return { valid: true };
}

/**
 * Generates a unique, non-name-based organizationId (`org_<randomHex>`).
 * Never uses the organization name as the database ID.
 */
export function generateUniqueOrganizationId(): string {
  const randomBytes = new Uint8Array(10);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `org_${hex}`;
}

/**
 * Generates a unique invitationId (`inv_<randomHex>`).
 */
export function generateUniqueInvitationId(): string {
  const randomBytes = new Uint8Array(10);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `inv_${hex}`;
}

/**
 * Generates a cryptographically secure, high-entropy 256-bit (64-hex-char) single-use token.
 */
export function generateSecureInvitationToken(): string {
  const bytes = new Uint8Array(32);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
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
 * Pure synchronous SHA-256 implementation so token hashing works identically and
 * deterministically in both Browser and Node.js without async race conditions.
 */
export function sha256HexSync(asciiInput: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const utf8Bytes: number[] = [];
  for (let i = 0; i < asciiInput.length; i++) {
    const code = asciiInput.charCodeAt(i);
    if (code < 0x80) {
      utf8Bytes.push(code);
    } else if (code < 0x800) {
      utf8Bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      utf8Bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }

  const bitLen = utf8Bytes.length * 8;
  utf8Bytes.push(0x80);
  while ((utf8Bytes.length % 64) !== 56) {
    utf8Bytes.push(0x00);
  }

  // Append 64-bit length big-endian
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  utf8Bytes.push(
    (highBits >>> 24) & 0xff,
    (highBits >>> 16) & 0xff,
    (highBits >>> 8) & 0xff,
    highBits & 0xff,
    (lowBits >>> 24) & 0xff,
    (lowBits >>> 16) & 0xff,
    (lowBits >>> 8) & 0xff,
    lowBits & 0xff
  );

  const w = new Array<number>(64).fill(0);
  for (let offset = 0; offset < utf8Bytes.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const idx = offset + i * 4;
      w[i] =
        ((utf8Bytes[idx] << 24) |
          (utf8Bytes[idx + 1] << 16) |
          (utf8Bytes[idx + 2] << 8) |
          utf8Bytes[idx + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        rightRotate(w[i - 15], 7) ^
        rightRotate(w[i - 15], 18) ^
        (w[i - 15] >>> 3);
      const s1 =
        rightRotate(w[i - 2], 17) ^
        rightRotate(w[i - 2], 19) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    let f = h[5];
    let g = h[6];
    let hh = h[7];

    for (let i = 0; i < 64; i++) {
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + k[i] + w[i]) >>> 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return h.map((val) => val.toString(16).padStart(8, '0')).join('');
}

/**
 * Hashes a raw invitation token using SHA-256.
 * Database records and logs must store ONLY this `tokenHash`, never the raw token.
 */
export function hashInvitationToken(rawToken: string): string {
  return sha256HexSync((rawToken || '').trim());
}

/**
 * Calculates the 48-hour expiration timestamp ISO string from a creation date.
 */
export function calculateInvitationExpiryIso(createdAt: Date = new Date()): string {
  return new Date(createdAt.getTime() + INVITATION_EXPIRY_MS).toISOString();
}

/**
 * Checks whether an invitation has passed its 48-hour expiration timestamp.
 */
export function isInvitationExpired(
  expiresAtIso: string,
  now: Date = new Date()
): boolean {
  const expMs = Date.parse(expiresAtIso);
  if (Number.isNaN(expMs)) return true;
  return now.getTime() >= expMs;
}

/**
 * Automatically updates any 'Pending' invitations whose `expiresAt` has passed to `'Expired'`.
 */
export function refreshExpiredInvitations(
  invitations: OrganizationInvitationRecord[],
  now: Date = new Date()
): OrganizationInvitationRecord[] {
  return invitations.map((inv) => {
    if (inv.status === 'Pending' && isInvitationExpired(inv.expiresAt, now)) {
      return { ...inv, status: 'Expired' };
    }
    return inv;
  });
}

/* ============================================================================
 * STAGE 2: CREATE ORGANIZATION & EMAIL VERIFICATION WORKFLOW
 * ========================================================================== */

export interface CreateOrganizationFormInput {
  organizationName: string;
  organizationEmail: string;
  password: string;
  confirmPassword: string;
  contactPerson?: string;
  contactMobile?: string;
}

export function validateCreateOrganizationInput(
  input: CreateOrganizationFormInput,
  existingOrganizations: OrganizationRecord[] = []
): { valid: boolean; error?: string } {
  const name = (input.organizationName || '').trim();
  const email = normalizeCanonicalEmail(input.organizationEmail);

  if (!name || name.length < 2) {
    return {
      valid: false,
      error: 'Organization Name is required (at least 2 characters).',
    };
  }
  if (name.length > 120) {
    return {
      valid: false,
      error: 'Organization Name cannot exceed 120 characters.',
    };
  }
  if (!isValidEmailAddress(email)) {
    return {
      valid: false,
      error: 'Please enter a valid Organization Email Address.',
    };
  }

  const pwdCheck = validatePasswordInput(input.password, input.confirmPassword);
  if (!pwdCheck.valid) {
    return pwdCheck;
  }

  // Prevent duplicate active organization with identical registered email and organization name
  const duplicateOrg = existingOrganizations.find(
    (org) =>
      normalizeCanonicalEmail(org.registeredEmail || org.contactEmail) === email &&
      (org.organizationName || org.name).trim().toLowerCase() === name.toLowerCase() &&
      org.status === 'Active'
  );
  if (duplicateOrg) {
    return {
      valid: false,
      error: 'An active organization with this name and email address is already registered. Please sign in instead.',
    };
  }

  return { valid: true };
}

/**
 * Creates or resumes a PendingOrganizationRegistration record (Step 2 & Step 3).
 * Does NOT grant administrator privileges or activate the organization before email verification.
 * Handles interrupted registration idempotently without creating duplicate pending records.
 */
export function createOrResumePendingRegistration(
  input: {
    organizationName: string;
    organizationEmail: string;
    contactPerson?: string;
    contactMobile?: string;
    createdByUid: string;
  },
  existingPendingList: PendingOrganizationRegistration[],
  now: Date = new Date()
): {
  registration: PendingOrganizationRegistration;
  updatedPendingList: PendingOrganizationRegistration[];
  resumedExisting: boolean;
} {
  const cleanEmail = normalizeCanonicalEmail(input.organizationEmail);
  const cleanName = input.organizationName.trim();
  const nowIso = now.toISOString();

  const existing = existingPendingList.find(
    (r) =>
      (r.createdByUid === input.createdByUid ||
        normalizeCanonicalEmail(r.registeredEmail) === cleanEmail) &&
      !r.emailVerified
  );

  if (existing) {
    const updated: PendingOrganizationRegistration = {
      ...existing,
      organizationName: cleanName,
      registeredEmail: cleanEmail,
      contactPerson: (input.contactPerson || '').trim(),
      contactMobile: (input.contactMobile || '').trim(),
      createdByUid: input.createdByUid,
      lastVerificationSentAt: nowIso,
    };
    return {
      registration: updated,
      updatedPendingList: existingPendingList.map((r) =>
        r.registrationId === existing.registrationId ? updated : r
      ),
      resumedExisting: true,
    };
  }

  const orgId = generateUniqueOrganizationId();
  const registration: PendingOrganizationRegistration = {
    registrationId: `reg_${orgId}`,
    organizationId: orgId,
    organizationName: cleanName,
    registeredEmail: cleanEmail,
    contactPerson: (input.contactPerson || '').trim(),
    contactMobile: (input.contactMobile || '').trim(),
    createdByUid: input.createdByUid,
    createdAt: nowIso,
    emailVerified: false,
    lastVerificationSentAt: nowIso,
    resendCount: 0,
  };

  return {
    registration,
    updatedPendingList: [registration, ...existingPendingList],
    resumedExisting: false,
  };
}

/**
 * Enforces rate limits / cooldowns when resending the verification email.
 */
export function canResendVerificationEmail(
  registration: PendingOrganizationRegistration,
  now: Date = new Date()
): { allowed: boolean; waitSeconds: number; error?: string } {
  if (registration.resendCount >= MAX_VERIFICATION_RESENDS) {
    return {
      allowed: false,
      waitSeconds: 0,
      error: 'Maximum verification email resend limit reached. Please check your spam folder or try again later.',
    };
  }
  const lastSentMs = Date.parse(registration.lastVerificationSentAt);
  if (!Number.isNaN(lastSentMs)) {
    const elapsedMs = now.getTime() - lastSentMs;
    if (elapsedMs < VERIFICATION_RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil(
        (VERIFICATION_RESEND_COOLDOWN_MS - elapsedMs) / 1000
      );
      return {
        allowed: false,
        waitSeconds,
        error: `Please wait ${waitSeconds}s before requesting another verification email.`,
      };
    }
  }
  return { allowed: true, waitSeconds: 0 };
}

/**
 * Activates a pending organization registration ONLY after email verification is confirmed.
 * Idempotent: repeated verification calls return the existing organization and administrator membership
 * without creating duplicate organizations or duplicate memberships.
 */
export function activateVerifiedOrganizationRegistration(params: {
  registration: PendingOrganizationRegistration;
  isEmailVerified: boolean;
  existingOrganizations: OrganizationRecord[];
  existingMembersByOrg: Record<string, OrganizationMemberRecord[]>;
  now?: Date;
}): {
  success: boolean;
  error?: string;
  organization?: OrganizationRecord;
  adminMember?: OrganizationMemberRecord;
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
} {
  const {
    registration,
    isEmailVerified,
    existingOrganizations,
    existingMembersByOrg,
    now = new Date(),
  } = params;

  if (!isEmailVerified) {
    return {
      success: false,
      error:
        'Email verification has not been completed yet. Please verify your email before activating your Doczi workspace.',
      organizations: existingOrganizations,
      membersByOrg: existingMembersByOrg,
    };
  }

  const nowIso = now.toISOString();
  const orgId = registration.organizationId;

  // Idempotency check: if organization already exists, ensure it's Active and admin membership exists
  const alreadyCreatedOrg = existingOrganizations.find(
    (o) => o.organizationId === orgId || o.id === orgId
  );

  const adminDisplayName =
    registration.contactPerson.trim() ||
    registration.organizationName.trim() + ' Admin';

  const adminMember: OrganizationMemberRecord = {
    uid: registration.createdByUid,
    id: registration.createdByUid,
    organizationId: orgId,
    name: adminDisplayName,
    email: normalizeCanonicalEmail(registration.registeredEmail),
    role: 'admin',
    status: 'Active',
    joinedAt: registration.createdAt || nowIso,
    invitedBy: registration.createdByUid,
    addedBy: registration.createdByUid,
    createdAt: registration.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (alreadyCreatedOrg) {
    const activatedOrg: OrganizationRecord = {
      ...alreadyCreatedOrg,
      status: 'Active',
      updatedAt: nowIso,
    };
    const currentMembers = existingMembersByOrg[orgId] || [];
    const hasMember = currentMembers.some(
      (m) =>
        m.uid === registration.createdByUid ||
        normalizeCanonicalEmail(m.email) ===
          normalizeCanonicalEmail(registration.registeredEmail)
    );
    const nextMembers = hasMember
      ? currentMembers.map((m) =>
          m.uid === registration.createdByUid
            ? { ...m, role: 'admin' as const, status: 'Active' as const, updatedAt: nowIso }
            : m
        )
      : [adminMember, ...currentMembers];

    return {
      success: true,
      organization: activatedOrg,
      adminMember,
      organizations: existingOrganizations.map((o) =>
        o.organizationId === orgId || o.id === orgId ? activatedOrg : o
      ),
      membersByOrg: {
        ...existingMembersByOrg,
        [orgId]: nextMembers,
      },
    };
  }

  const newOrganization: OrganizationRecord = {
    organizationId: orgId,
    id: orgId,
    organizationName: registration.organizationName.trim(),
    name: registration.organizationName.trim(),
    registeredEmail: normalizeCanonicalEmail(registration.registeredEmail),
    contactEmail: normalizeCanonicalEmail(registration.registeredEmail),
    contactPerson: registration.contactPerson.trim(),
    contactMobile: registration.contactMobile.trim(),
    contactPhone: registration.contactMobile.trim(),
    initialAdminEmail: normalizeCanonicalEmail(registration.registeredEmail),
    createdAt: registration.createdAt || nowIso,
    updatedAt: nowIso,
    status: 'Active',
    createdByUid: registration.createdByUid,
    ownerId: registration.createdByUid,
    memberCount: 1,
    templateCount: 0,
    isTestOrg: false,
  };

  return {
    success: true,
    organization: newOrganization,
    adminMember,
    organizations: [newOrganization, ...existingOrganizations],
    membersByOrg: {
      ...existingMembersByOrg,
      [orgId]: [adminMember],
    },
  };
}

/* ============================================================================
 * STAGE 3: TEAM MEMBERS MANAGEMENT & EMAIL INVITATION SYSTEM
 * ========================================================================== */

export interface BrandedInvitationEmail {
  to: string;
  subject: string;
  bodyText: string;
  acceptUrl: string;
  expiresInHours: number;
}

/**
 * Generates the exact branded invitation email required by Section 7.
 */
export function buildInvitationEmailContent(params: {
  organizationName: string;
  invitedEmail: string;
  acceptUrl: string;
}): BrandedInvitationEmail {
  const orgName = params.organizationName.trim() || 'Your Organization';
  const subject = `You're invited to join ${orgName} on Doczi!`;
  const bodyText = [
    'Hello,',
    '',
    `You have been invited to join ${orgName} on Doczi.`,
    '',
    'Doczi helps your team fill smart forms and generate Word and Excel documents in seconds.',
    '',
    'Click the button below to accept your invitation and set up your account:',
    '',
    `[Accept Invitation] (${params.acceptUrl})`,
    '',
    'This invitation will expire in 48 hours.',
    '',
    'If you were not expecting this invitation, you can safely ignore this email.',
    '',
    '— The Doczi Team',
  ].join('\n');

  return {
    to: normalizeCanonicalEmail(params.invitedEmail),
    subject,
    bodyText,
    acceptUrl: params.acceptUrl,
    expiresInHours: INVITATION_EXPIRY_HOURS,
  };
}

/**
 * Validates and creates a single-use, 48-hour expiring invitation record.
 * Stores ONLY `tokenHash` in the returned `invitation` record; returns `rawToken` separately
 * so it can be embedded in the invitation acceptance URL.
 */
export function createOrganizationInvitation(params: {
  organization: OrganizationRecord;
  invitedEmail: string;
  role: OrgRole;
  invitedByUid: string;
  invitedByName: string;
  invitedByEmail: string;
  existingMembers: OrganizationMemberRecord[];
  existingInvitations: OrganizationInvitationRecord[];
  baseOrigin?: string;
  now?: Date;
}): {
  success: boolean;
  error?: string;
  invitation?: OrganizationInvitationRecord;
  rawToken?: string;
  acceptUrl?: string;
  emailContent?: BrandedInvitationEmail;
  updatedInvitations: OrganizationInvitationRecord[];
} {
  const {
    organization,
    invitedEmail,
    role,
    invitedByUid,
    invitedByName,
    invitedByEmail,
    existingMembers,
    existingInvitations,
    baseOrigin = 'http://localhost:3000',
    now = new Date(),
  } = params;

  const refreshedList = refreshExpiredInvitations(existingInvitations, now);

  if (normalizeOrgStatus(organization.status) !== 'Active') {
    return {
      success: false,
      error: `Cannot send invitations while organization status is "${organization.status}".`,
      updatedInvitations: refreshedList,
    };
  }

  const cleanEmail = normalizeCanonicalEmail(invitedEmail);
  if (!isValidEmailAddress(cleanEmail)) {
    return {
      success: false,
      error: 'Please enter a valid employee email address.',
      updatedInvitations: refreshedList,
    };
  }

  // Check if already an active member of the same organization
  const existingActiveMember = existingMembers.find(
    (m) =>
      normalizeCanonicalEmail(m.email) === cleanEmail &&
      normalizeMemberStatus(m.status) === 'Active'
  );
  if (existingActiveMember) {
    return {
      success: false,
      error: `${cleanEmail} is already an active member of ${organization.organizationName || organization.name}.`,
      updatedInvitations: refreshedList,
    };
  }

  // Prevent duplicate pending invitation for the same email in the same organization
  const duplicatePending = refreshedList.find(
    (inv) =>
      inv.organizationId === organization.organizationId &&
      normalizeCanonicalEmail(inv.invitedEmail) === cleanEmail &&
      inv.status === 'Pending'
  );
  if (duplicatePending) {
    return {
      success: false,
      error: `A pending invitation already exists for ${cleanEmail}. You can Resend or Revoke it from the Pending Invitations tab.`,
      updatedInvitations: refreshedList,
    };
  }

  const rawToken = generateSecureInvitationToken();
  const tokenHash = hashInvitationToken(rawToken);
  const invitationId = generateUniqueInvitationId();
  const createdAt = now.toISOString();
  const expiresAt = calculateInvitationExpiryIso(now);
  const normalizedRole = normalizeOrgRole(role);

  const acceptUrl = `${baseOrigin.replace(/\/$/, '')}/?inviteToken=${encodeURIComponent(
    rawToken
  )}&orgId=${encodeURIComponent(
    organization.organizationId
  )}&invitationId=${encodeURIComponent(invitationId)}`;

  const emailContent = buildInvitationEmailContent({
    organizationName: organization.organizationName || organization.name,
    invitedEmail: cleanEmail,
    acceptUrl,
  });

  const invitation: OrganizationInvitationRecord = {
    invitationId,
    organizationId: organization.organizationId,
    organizationName: organization.organizationName || organization.name,
    invitedEmail: cleanEmail,
    role: normalizedRole,
    invitedBy: invitedByUid,
    invitedByName,
    invitedByEmail: normalizeCanonicalEmail(invitedByEmail),
    createdAt,
    expiresAt,
    status: 'Pending',
    tokenHash,
    emailDeliveryStatus: 'sent',
    emailDeliveryMessage: `Invitation email prepared for ${cleanEmail} (expires in 48 hours).`,
  };

  return {
    success: true,
    invitation,
    rawToken,
    acceptUrl,
    emailContent,
    updatedInvitations: [invitation, ...refreshedList],
  };
}

/**
 * Resends an invitation by generating a fresh single-use token, replacing `tokenHash`,
 * and resetting the 48-hour expiration window. Any previous raw token is immediately invalidated.
 */
export function resendOrganizationInvitation(params: {
  invitationId: string;
  organization: OrganizationRecord;
  invitations: OrganizationInvitationRecord[];
  baseOrigin?: string;
  now?: Date;
}): {
  success: boolean;
  error?: string;
  invitation?: OrganizationInvitationRecord;
  rawToken?: string;
  acceptUrl?: string;
  emailContent?: BrandedInvitationEmail;
  updatedInvitations: OrganizationInvitationRecord[];
} {
  const {
    invitationId,
    organization,
    invitations,
    baseOrigin = 'http://localhost:3000',
    now = new Date(),
  } = params;

  const target = invitations.find((i) => i.invitationId === invitationId);
  if (!target) {
    return {
      success: false,
      error: 'Invitation not found.',
      updatedInvitations: invitations,
    };
  }
  if (target.status === 'Accepted') {
    return {
      success: false,
      error: 'This invitation has already been accepted and cannot be resent.',
      updatedInvitations: invitations,
    };
  }

  const rawToken = generateSecureInvitationToken();
  const tokenHash = hashInvitationToken(rawToken);
  const createdAt = now.toISOString();
  const expiresAt = calculateInvitationExpiryIso(now);

  const acceptUrl = `${baseOrigin.replace(/\/$/, '')}/?inviteToken=${encodeURIComponent(
    rawToken
  )}&orgId=${encodeURIComponent(
    organization.organizationId
  )}&invitationId=${encodeURIComponent(target.invitationId)}`;

  const emailContent = buildInvitationEmailContent({
    organizationName: organization.organizationName || organization.name,
    invitedEmail: target.invitedEmail,
    acceptUrl,
  });

  const updated: OrganizationInvitationRecord = {
    ...target,
    createdAt,
    expiresAt,
    status: 'Pending',
    tokenHash,
    emailDeliveryStatus: 'sent',
    emailDeliveryMessage: `Resent invitation email to ${target.invitedEmail} with a new 48-hour token.`,
  };

  return {
    success: true,
    invitation: updated,
    rawToken,
    acceptUrl,
    emailContent,
    updatedInvitations: invitations.map((inv) =>
      inv.invitationId === invitationId ? updated : inv
    ),
  };
}

/**
 * Revokes a pending invitation so its token can never be used.
 */
export function revokeOrganizationInvitation(params: {
  invitationId: string;
  invitations: OrganizationInvitationRecord[];
}): {
  success: boolean;
  error?: string;
  updatedInvitations: OrganizationInvitationRecord[];
} {
  const target = params.invitations.find(
    (inv) => inv.invitationId === params.invitationId
  );
  if (!target) {
    return {
      success: false,
      error: 'Invitation not found.',
      updatedInvitations: params.invitations,
    };
  }
  if (target.status === 'Accepted') {
    return {
      success: false,
      error: 'Cannot revoke an invitation that has already been accepted.',
      updatedInvitations: params.invitations,
    };
  }

  return {
    success: true,
    updatedInvitations: params.invitations.map((inv) =>
      inv.invitationId === params.invitationId
        ? { ...inv, status: 'Revoked' as InvitationLifecycleStatus }
        : inv
    ),
  };
}

/* ============================================================================
 * STAGE 4: EMPLOYEE INVITATION ACCEPTANCE & ATOMIC REDEMPTION
 * ========================================================================== */

/**
 * Validates an invitation link token before displaying account-creation or acceptance controls.
 * Checks:
 * 1. Invitation exists
 * 2. Target organization exists and its status === 'Active'
 * 3. Invitation is not Revoked
 * 4. Invitation has not already been Accepted
 * 5. Invitation is not Expired (48-hour check)
 * 6. Provided rawToken hashes to the exact stored `tokenHash`
 */
export function validateInvitationForAcceptance(params: {
  rawToken: string;
  invitation: OrganizationInvitationRecord | undefined | null;
  organization: OrganizationRecord | undefined | null;
  now?: Date;
}): {
  valid: boolean;
  errorCode?:
    | 'not_found'
    | 'org_suspended'
    | 'revoked'
    | 'already_accepted'
    | 'expired'
    | 'invalid_token';
  error?: string;
} {
  const { rawToken, invitation, organization, now = new Date() } = params;

  if (!invitation) {
    return {
      valid: false,
      errorCode: 'not_found',
      error: 'This invitation could not be found or is no longer available.',
    };
  }

  if (!organization || normalizeOrgStatus(organization.status) !== 'Active') {
    return {
      valid: false,
      errorCode: 'org_suspended',
      error:
        'This organization workspace is not currently active. Please contact your organization administrator.',
    };
  }

  if (invitation.status === 'Revoked') {
    return {
      valid: false,
      errorCode: 'revoked',
      error:
        'This invitation has been revoked by an organization administrator.',
    };
  }

  if (invitation.status === 'Accepted') {
    return {
      valid: false,
      errorCode: 'already_accepted',
      error:
        'This single-use invitation has already been accepted. Please sign in to access your workspace.',
    };
  }

  if (
    invitation.status === 'Expired' ||
    isInvitationExpired(invitation.expiresAt, now)
  ) {
    return {
      valid: false,
      errorCode: 'expired',
      error:
        'This invitation has expired (invitations are valid for 48 hours). Ask your administrator to resend your invitation.',
    };
  }

  const incomingHash = hashInvitationToken(rawToken);
  if (!rawToken || incomingHash !== invitation.tokenHash) {
    return {
      valid: false,
      errorCode: 'invalid_token',
      error:
        'Invalid or replaced invitation token. Please open the most recent invitation link sent to your email.',
    };
  }

  return { valid: true };
}

/**
 * Atomically redeems a valid invitation for either a New User (Case A) or an Existing Doczi User (Case B).
 * - Verifies that the authenticated/registering user's canonical email matches `invitation.invitedEmail`.
 * - Reuses existing `uid` across organizations without creating duplicate user accounts.
 * - Idempotent: if the user already has a membership in the target organization from a retry, updates it cleanly without duplicating.
 */
export function redeemOrganizationInvitation(params: {
  rawToken: string;
  invitation: OrganizationInvitationRecord;
  organization: OrganizationRecord;
  userUid: string;
  userEmail: string;
  userFullName: string;
  emailVerified: boolean;
  existingMembers: OrganizationMemberRecord[];
  existingInvitations: OrganizationInvitationRecord[];
  now?: Date;
}): {
  success: boolean;
  error?: string;
  membership?: OrganizationMemberRecord;
  updatedInvitation?: OrganizationInvitationRecord;
  updatedMembers: OrganizationMemberRecord[];
  updatedInvitations: OrganizationInvitationRecord[];
} {
  const {
    rawToken,
    invitation,
    organization,
    userUid,
    userEmail,
    userFullName,
    emailVerified,
    existingMembers,
    existingInvitations,
    now = new Date(),
  } = params;

  const cleanUserEmail = normalizeCanonicalEmail(userEmail);
  const cleanInvitedEmail = normalizeCanonicalEmail(invitation.invitedEmail);

  // Enforce email match
  if (cleanUserEmail !== cleanInvitedEmail) {
    return {
      success: false,
      error: `This invitation is bound to ${cleanInvitedEmail}. You are currently signed in as ${cleanUserEmail}. Please sign in with ${cleanInvitedEmail} to accept.`,
      updatedMembers: existingMembers,
      updatedInvitations: existingInvitations,
    };
  }

  if (!emailVerified) {
    return {
      success: false,
      error: 'Please verify ownership of your email address before accepting the invitation.',
      updatedMembers: existingMembers,
      updatedInvitations: existingInvitations,
    };
  }

  const nowIso = now.toISOString();

  // Idempotency: if this exact invitation was already accepted by this exact user on a previous click/refresh, return their existing membership cleanly
  if (invitation.status === 'Accepted') {
    const existingMember = existingMembers.find(
      (m) =>
        m.uid === userUid || normalizeCanonicalEmail(m.email) === cleanInvitedEmail
    );
    if (existingMember && normalizeMemberStatus(existingMember.status) === 'Active') {
      return {
        success: true,
        membership: existingMember,
        updatedInvitation: invitation,
        updatedMembers: existingMembers,
        updatedInvitations: existingInvitations,
      };
    }
  }

  const validation = validateInvitationForAcceptance({
    rawToken,
    invitation,
    organization,
    now,
  });
  if (!validation.valid) {
    return {
      success: false,
      error: validation.error,
      updatedMembers: existingMembers,
      updatedInvitations: existingInvitations,
    };
  }

  const assignedRole = normalizeOrgRole(invitation.role);
  const cleanName =
    (userFullName || '').trim() || cleanInvitedEmail.split('@')[0] || 'Organization Member';

  const existingMemberIndex = existingMembers.findIndex(
    (m) =>
      m.uid === userUid || normalizeCanonicalEmail(m.email) === cleanInvitedEmail
  );

  const membership: OrganizationMemberRecord =
    existingMemberIndex >= 0
      ? {
          ...existingMembers[existingMemberIndex],
          uid: userUid,
          id: userUid,
          name: cleanName,
          email: cleanInvitedEmail,
          role: assignedRole,
          status: 'Active',
          updatedAt: nowIso,
        }
      : {
          uid: userUid,
          id: userUid,
          organizationId: organization.organizationId,
          name: cleanName,
          email: cleanInvitedEmail,
          role: assignedRole,
          status: 'Active',
          joinedAt: nowIso,
          invitedBy: invitation.invitedBy,
          addedBy: invitation.invitedBy,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

  const updatedMembers =
    existingMemberIndex >= 0
      ? existingMembers.map((m, idx) => (idx === existingMemberIndex ? membership : m))
      : [...existingMembers, membership];

  const updatedInvitation: OrganizationInvitationRecord = {
    ...invitation,
    status: 'Accepted',
  };

  const updatedInvitations = existingInvitations.map((inv) =>
    inv.invitationId === invitation.invitationId ? updatedInvitation : inv
  );

  return {
    success: true,
    membership,
    updatedInvitation,
    updatedMembers,
    updatedInvitations,
  };
}

/* ============================================================================
 * STAGE 5: MULTI-ORGANIZATION RESOLUTION & ROLE PERMISSION GUARDS
 * ========================================================================== */

/**
 * Resolves all active organization workspaces that an authenticated user belongs to.
 * Role is NEVER determined based only on email address — it comes strictly from verified
 * membership records in active organizations.
 */
export function resolveAuthorizedWorkspacesForUser(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
}): AuthorizedWorkspaceOption[] {
  const { uid, email, emailVerified, organizations, membersByOrg } = params;
  if (!uid || !emailVerified) return [];

  const cleanEmail = normalizeCanonicalEmail(email);
  const authorized: AuthorizedWorkspaceOption[] = [];

  for (const org of organizations) {
    if (normalizeOrgStatus(org.status) !== 'Active') {
      continue;
    }
    const members = membersByOrg[org.organizationId] || membersByOrg[org.id] || [];
    const matchingMember = members.find(
      (m) =>
        normalizeMemberStatus(m.status) === 'Active' &&
        (m.uid === uid || (cleanEmail && normalizeCanonicalEmail(m.email) === cleanEmail))
    );
    if (matchingMember) {
      authorized.push({
        organization: org,
        membership: {
          ...matchingMember,
          role: normalizeOrgRole(matchingMember.role),
          status: 'Active',
        },
      });
    } else if (org.createdByUid === uid || org.ownerId === uid) {
      // Verified organization creator (matched strictly by authenticated UID) is always an active admin
      const isDeactivatedExplicitly = members.some(
        (m) =>
          (m.uid === uid || (cleanEmail && normalizeCanonicalEmail(m.email) === cleanEmail)) &&
          normalizeMemberStatus(m.status) === 'Deactivated'
      );
      if (!isDeactivatedExplicitly) {
        const nowIso = new Date().toISOString();
        authorized.push({
          organization: org,
          membership: {
            uid,
            id: uid,
            organizationId: org.organizationId,
            name: org.contactPerson || org.organizationName,
            email: cleanEmail || org.registeredEmail,
            role: 'admin',
            status: 'Active',
            joinedAt: org.createdAt || nowIso,
            invitedBy: uid,
            addedBy: uid,
            createdAt: org.createdAt || nowIso,
            updatedAt: nowIso,
          },
        });
      }
    }
  }

  return authorized;
}

/**
 * Determines post-login routing based on verified organization memberships:
 * - 0 active memberships -> 'no_active_organization'
 * - 1 active membership with role === 'admin' -> 'admin_workspace'
 * - 1 active membership with role === 'user' -> 'user_workspace'
 * - >1 active memberships -> 'choose_organization'
 */
export function determinePostLoginDestination(
  authorizedWorkspaces: AuthorizedWorkspaceOption[]
): {
  destination:
    | 'no_active_organization'
    | 'admin_workspace'
    | 'user_workspace'
    | 'choose_organization';
  selectedWorkspace?: AuthorizedWorkspaceOption;
} {
  if (authorizedWorkspaces.length === 0) {
    return { destination: 'no_active_organization' };
  }
  if (authorizedWorkspaces.length === 1) {
    const single = authorizedWorkspaces[0];
    return {
      destination:
        normalizeOrgRole(single.membership.role) === 'admin'
          ? 'admin_workspace'
          : 'user_workspace',
      selectedWorkspace: single,
    };
  }
  return {
    destination: 'choose_organization',
  };
}

/**
 * Counts active administrators in an organization.
 */
export function countActiveAdministrators(
  members: OrganizationMemberRecord[]
): number {
  return members.filter(
    (m) =>
      normalizeOrgRole(m.role) === 'admin' &&
      normalizeMemberStatus(m.status) === 'Active'
  ).length;
}

/**
 * Validates whether a member's role can be changed, preventing downgrade of the last active Administrator.
 */
export function validateMemberRoleChange(
  members: OrganizationMemberRecord[],
  targetMemberId: string,
  nextRole: OrgRole
): { allowed: boolean; error?: string } {
  const target = members.find(
    (m) => m.uid === targetMemberId || m.id === targetMemberId
  );
  if (!target) {
    return { allowed: false, error: 'Member not found in this organization.' };
  }
  const currentRole = normalizeOrgRole(target.role);
  const normalizedNext = normalizeOrgRole(nextRole);

  if (
    currentRole === 'admin' &&
    normalizeMemberStatus(target.status) === 'Active' &&
    normalizedNext === 'user' &&
    countActiveAdministrators(members) <= 1
  ) {
    return {
      allowed: false,
      error:
        'Cannot change the role of the last active Administrator. Assign another Administrator first.',
    };
  }

  return { allowed: true };
}

/**
 * Validates whether a member can be deactivated or reactivated, preventing deactivation of the last active Administrator.
 */
export function validateMemberStatusChange(
  members: OrganizationMemberRecord[],
  targetMemberId: string,
  nextStatus: MemberLifecycleStatus
): { allowed: boolean; error?: string } {
  const target = members.find(
    (m) => m.uid === targetMemberId || m.id === targetMemberId
  );
  if (!target) {
    return { allowed: false, error: 'Member not found in this organization.' };
  }

  if (
    normalizeOrgRole(target.role) === 'admin' &&
    normalizeMemberStatus(target.status) === 'Active' &&
    nextStatus === 'Deactivated' &&
    countActiveAdministrators(members) <= 1
  ) {
    return {
      allowed: false,
      error:
        'Cannot deactivate the last active Administrator in an organization.',
    };
  }

  return { allowed: true };
}

/**
 * Validates whether a member can be removed from the organization, preventing removal of the last active Administrator.
 */
export function validateMemberRemoval(
  members: OrganizationMemberRecord[],
  targetMemberId: string
): { allowed: boolean; error?: string } {
  const target = members.find(
    (m) => m.uid === targetMemberId || m.id === targetMemberId
  );
  if (!target) {
    return { allowed: false, error: 'Member not found in this organization.' };
  }

  if (
    normalizeOrgRole(target.role) === 'admin' &&
    normalizeMemberStatus(target.status) === 'Active' &&
    countActiveAdministrators(members) <= 1
  ) {
    return {
      allowed: false,
      error:
        'Cannot remove the last active Administrator from the organization.',
    };
  }

  return { allowed: true };
}

/**
 * Checks whether a user in an organization can access administrator-only capabilities
 * (template upload/edit/publish/delete, member invites/management, organization settings).
 */
export function hasAdminWorkspacePermissions(params: {
  organization: OrganizationRecord | undefined | null;
  role: OrgRole;
  memberStatus: MemberLifecycleStatus;
}): boolean {
  if (!params.organization) return false;
  if (normalizeOrgStatus(params.organization.status) !== 'Active') return false;
  if (normalizeMemberStatus(params.memberStatus) !== 'Active') return false;
  return normalizeOrgRole(params.role) === 'admin';
}

/**
 * Checks whether a user in an organization can generate documents from published templates.
 * Suspended organizations and Deactivated members are blocked.
 */
export function canAccessOrganizationWorkspace(params: {
  organization: OrganizationRecord | undefined | null;
  memberStatus: MemberLifecycleStatus;
}): { allowed: boolean; error?: string } {
  if (!params.organization) {
    return { allowed: false, error: 'Organization record not found.' };
  }
  const orgStatus = normalizeOrgStatus(params.organization.status);
  if (orgStatus === 'Suspended') {
    return {
      allowed: false,
      error:
        'This organization workspace is currently Suspended. Document generation and template modifications are disabled.',
    };
  }
  if (orgStatus === 'Pending Verification') {
    return {
      allowed: false,
      error:
        'This organization is Pending Verification. Please verify the organization email address to activate the workspace.',
    };
  }
  if (normalizeMemberStatus(params.memberStatus) !== 'Active') {
    return {
      allowed: false,
      error:
        'Your membership in this organization has been deactivated. Please contact your Organization Administrator.',
    };
  }
  return { allowed: true };
}

/**
 * Section 14: Determines whether the Admin/User testing-view switch is permitted.
 * Strictly restricted ONLY to the permanent test account (`test@doczi.app`) inside
 * `Doczi Test Organization` (`org_doczi_test`).
 */
export function canUseTestRoleSwitcher(
  user: Pick<UserProfileRecord, 'email' | 'isTestAccount'> | null | undefined,
  activeOrganizationId: string | undefined | null
): boolean {
  if (!user || !activeOrganizationId) return false;
  return (
    Boolean(user.isTestAccount) &&
    normalizeCanonicalEmail(user.email) === TEST_ACCOUNT_EMAIL &&
    activeOrganizationId === TEST_ORG_ID
  );
}
