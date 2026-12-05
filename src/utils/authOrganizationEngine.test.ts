import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCanonicalEmail,
  generateUniqueOrganizationId,
  hashInvitationToken,
  validateCreateOrganizationInput,
  createOrResumePendingRegistration,
  canResendVerificationEmail,
  activateVerifiedOrganizationRegistration,
  createOrganizationInvitation,
  resendOrganizationInvitation,
  revokeOrganizationInvitation,
  validateInvitationForAcceptance,
  redeemOrganizationInvitation,
  resolveAuthorizedWorkspacesForUser,
  determinePostLoginDestination,
  countActiveAdministrators,
  validateMemberRoleChange,
  validateMemberStatusChange,
  validateMemberRemoval,
  hasAdminWorkspacePermissions,
  canAccessOrganizationWorkspace,
  canUseTestRoleSwitcher,
  TEST_ORG_ID,
  TEST_ACCOUNT_EMAIL,
  INVITATION_EXPIRY_HOURS,
} from './authOrganizationEngine.ts';
import type {
  OrganizationMemberRecord,
  OrganizationRecord,
} from '../types/doczi.ts';

test('1-6. Create Organization, Email Verification gating, Resend rate limiting, Idempotent provisioning, and Unique organizationId', () => {
  // Validate required & optional fields
  const invalidValidation = validateCreateOrganizationInput({
    organizationName: 'A',
    organizationEmail: 'bad-email',
    password: '123',
    confirmPassword: '456',
  });
  assert.equal(invalidValidation.valid, false);

  const validValidation = validateCreateOrganizationInput({
    organizationName: 'Acme Global Holdings',
    organizationEmail: '  Admin@AcmeGlobal.com ',
    password: 'SecurePassword123!',
    confirmPassword: 'SecurePassword123!',
    contactPerson: 'Elena Vance',
    contactMobile: '+1 (555) 890-1234',
  });
  assert.equal(validValidation.valid, true);
  assert.equal(normalizeCanonicalEmail('  Admin@AcmeGlobal.com '), 'admin@acmeglobal.com');

  // Create pending registration (pre-verification state)
  const t0 = new Date('2026-10-29T10:00:00.000Z');
  const pendingResult1 = createOrResumePendingRegistration(
    {
      organizationName: 'Acme Global Holdings',
      organizationEmail: 'Admin@AcmeGlobal.com',
      contactPerson: 'Elena Vance',
      contactMobile: '+1 (555) 890-1234',
      createdByUid: 'usr_acme_admin',
    },
    [],
    t0
  );
  const pending1 = pendingResult1.registration;

  // Unique auto-generated organizationId (never derived from organizationName)
  assert.ok(pending1.organizationId.startsWith('org_'));
  assert.equal(pending1.organizationId.includes('acme'), false);
  assert.equal(pending1.emailVerified, false);
  assert.equal(pendingResult1.resumedExisting, false);

  // Resend verification email rate limit check
  const immediateResend = canResendVerificationEmail(
    pending1,
    new Date('2026-10-29T10:00:05.000Z')
  );
  assert.equal(immediateResend.allowed, false);
  assert.ok(immediateResend.waitSeconds > 0);

  const allowedResend = canResendVerificationEmail(
    pending1,
    new Date('2026-10-29T10:00:35.000Z')
  );
  assert.equal(allowedResend.allowed, true);

  // Interrupted registration resumed idempotently with same organizationId
  const pendingResumedResult = createOrResumePendingRegistration(
    {
      organizationName: 'Acme Global Holdings',
      organizationEmail: 'admin@acmeglobal.com',
      contactPerson: 'Elena Vance',
      contactMobile: '+1 (555) 890-1234',
      createdByUid: 'usr_acme_admin',
    },
    pendingResult1.updatedPendingList,
    new Date('2026-10-29T10:01:00.000Z')
  );
  assert.equal(pendingResumedResult.resumedExisting, true);
  assert.equal(pendingResumedResult.registration.organizationId, pending1.organizationId);

  // Two organizations with the same name get distinct organizationIds
  const secondSameNameOrgId = generateUniqueOrganizationId();
  assert.notEqual(secondSameNameOrgId, pending1.organizationId);

  // Cannot activate before email verification
  const unverifiedActivation = activateVerifiedOrganizationRegistration({
    registration: pendingResumedResult.registration,
    isEmailVerified: false,
    existingOrganizations: [],
    existingMembersByOrg: {},
    now: new Date('2026-10-29T10:01:30.000Z'),
  });
  assert.equal(unverifiedActivation.success, false);

  // Activate organization after email verification
  const activation1 = activateVerifiedOrganizationRegistration({
    registration: pendingResumedResult.registration,
    isEmailVerified: true,
    existingOrganizations: [],
    existingMembersByOrg: {},
    now: new Date('2026-10-29T10:02:00.000Z'),
  });

  assert.equal(activation1.success, true);
  assert.ok(activation1.organization);
  assert.ok(activation1.adminMember);
  assert.equal(activation1.organization!.organizationId, pending1.organizationId);
  assert.equal(activation1.organization!.status, 'Active');
  assert.equal(activation1.adminMember!.uid, 'usr_acme_admin');
  assert.equal(activation1.adminMember!.role, 'admin');
  assert.equal(activation1.adminMember!.status, 'Active');

  // Repeated verification / page reload does not create duplicate organization or membership
  const activation2 = activateVerifiedOrganizationRegistration({
    registration: pendingResumedResult.registration,
    isEmailVerified: true,
    existingOrganizations: activation1.organizations,
    existingMembersByOrg: activation1.membersByOrg,
    now: new Date('2026-10-29T10:03:00.000Z'),
  });
  assert.equal(activation2.success, true);
  assert.equal(activation2.organizations.length, 1);
  assert.equal(
    activation2.membersByOrg[pending1.organizationId].length,
    1
  );
});

test('7-14. Team Member Invitations: Token hashing, 48-hour expiry, Duplicate checks, Resend invalidation, Revocation, and Email template', () => {
  const now = new Date('2026-10-29T12:00:00.000Z');
  const horizonOrg: OrganizationRecord = {
    id: 'org_horizon_1',
    organizationId: 'org_horizon_1',
    organizationName: 'Horizon Corp',
    name: 'Horizon Corp',
    registeredEmail: 'admin@horizon.io',
    contactEmail: 'admin@horizon.io',
    contactPerson: 'Elena Vance',
    contactMobile: '',
    contactPhone: '',
    status: 'Active',
    createdByUid: 'usr_admin_1',
    initialAdminEmail: 'admin@horizon.io',
    memberCount: 1,
    templateCount: 0,
    isTestOrg: false,
    ownerId: 'usr_admin_1',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  const activeMembers: OrganizationMemberRecord[] = [
    {
      id: 'usr_admin_1',
      organizationId: 'org_horizon_1',
      uid: 'usr_admin_1',
      name: 'Elena Vance',
      email: 'admin@horizon.io',
      role: 'admin',
      status: 'Active',
      joinedAt: '2026-10-29T10:00:00.000Z',
      invitedBy: 'usr_admin_1',
      addedBy: 'usr_admin_1',
      createdAt: '2026-10-29T10:00:00.000Z',
      updatedAt: '2026-10-29T10:00:00.000Z',
    },
  ];

  // Cannot invite an existing active member
  const dupMemberInvite = createOrganizationInvitation({
    organization: horizonOrg,
    invitedEmail: 'ADMIN@horizon.io',
    role: 'user',
    invitedByUid: 'usr_admin_1',
    invitedByName: 'Elena Vance',
    invitedByEmail: 'admin@horizon.io',
    existingMembers: activeMembers,
    existingInvitations: [],
    baseOrigin: 'https://doczi.app',
    now,
  });
  assert.equal(dupMemberInvite.success, false);
  assert.ok(dupMemberInvite.error?.includes('already an active member'));

  // Create valid invitation for User role
  const invite1 = createOrganizationInvitation({
    organization: horizonOrg,
    invitedEmail: 'Employee.One@Horizon.io',
    role: 'user',
    invitedByUid: 'usr_admin_1',
    invitedByName: 'Elena Vance',
    invitedByEmail: 'admin@horizon.io',
    existingMembers: activeMembers,
    existingInvitations: [],
    baseOrigin: 'https://doczi.app',
    now,
  });

  assert.equal(invite1.success, true);
  assert.ok(invite1.rawToken);
  assert.ok(invite1.invitation);
  assert.equal(invite1.invitation!.invitedEmail, 'employee.one@horizon.io');
  assert.equal(invite1.invitation!.role, 'user');
  assert.equal(invite1.invitation!.status, 'Pending');

  // Ensure raw token is NOT stored in the invitation record — only SHA-256 tokenHash
  assert.notEqual(invite1.invitation!.tokenHash, invite1.rawToken);
  assert.equal(invite1.invitation!.tokenHash, hashInvitationToken(invite1.rawToken!));
  assert.equal(invite1.invitation!.tokenHash.length, 64);
  assert.equal(
    JSON.stringify(invite1.invitation).includes(invite1.rawToken!),
    false
  );

  // Verify 48-hour expiry calculation
  const expectedExpiry = new Date(
    now.getTime() + INVITATION_EXPIRY_HOURS * 60 * 60 * 1000
  ).toISOString();
  assert.equal(invite1.invitation!.expiresAt, expectedExpiry);

  // Verify branded email content
  assert.ok(invite1.emailContent);
  assert.equal(
    invite1.emailContent!.subject,
    "You're invited to join Horizon Corp on Doczi!"
  );
  assert.ok(invite1.emailContent!.bodyText.includes('You have been invited to join Horizon Corp on Doczi.'));
  assert.ok(invite1.emailContent!.bodyText.includes('This invitation will expire in 48 hours.'));
  assert.ok(invite1.emailContent!.bodyText.includes('— The Doczi Team'));

  // Prevent duplicate active pending invitation for the same email
  const dupPendingInvite = createOrganizationInvitation({
    organization: horizonOrg,
    invitedEmail: 'employee.one@horizon.io',
    role: 'user',
    invitedByUid: 'usr_admin_1',
    invitedByName: 'Elena Vance',
    invitedByEmail: 'admin@horizon.io',
    existingMembers: activeMembers,
    existingInvitations: [invite1.invitation!],
    baseOrigin: 'https://doczi.app',
    now,
  });
  assert.equal(dupPendingInvite.success, false);
  assert.ok(dupPendingInvite.error?.includes('pending invitation already exists'));

  // Resend invitation invalidates old token hash and issues new 48h token
  const laterTime = new Date('2026-10-29T18:00:00.000Z');
  const resent = resendOrganizationInvitation({
    invitationId: invite1.invitation!.invitationId,
    organization: horizonOrg,
    invitations: [invite1.invitation!],
    baseOrigin: 'https://doczi.app',
    now: laterTime,
  });
  assert.equal(resent.success, true);
  assert.notEqual(resent.rawToken, invite1.rawToken);
  assert.notEqual(resent.invitation!.tokenHash, invite1.invitation!.tokenHash);
  assert.equal(resent.invitation!.status, 'Pending');

  // Old token no longer matches updated invitation
  const oldTokenValidation = validateInvitationForAcceptance({
    rawToken: invite1.rawToken!,
    invitation: resent.invitation!,
    organization: horizonOrg,
    now: laterTime,
  });
  assert.equal(oldTokenValidation.valid, false);
  assert.equal(oldTokenValidation.errorCode, 'invalid_token');

  // Revoke invitation prevents acceptance
  const revokedResult = revokeOrganizationInvitation({
    invitationId: resent.invitation!.invitationId,
    invitations: resent.updatedInvitations,
  });
  assert.equal(revokedResult.success, true);
  const revokedInvitation = revokedResult.updatedInvitations[0];
  assert.equal(revokedInvitation.status, 'Revoked');

  const revokedValidation = validateInvitationForAcceptance({
    rawToken: resent.rawToken!,
    invitation: revokedInvitation,
    organization: horizonOrg,
    now: new Date('2026-10-29T19:05:00.000Z'),
  });
  assert.equal(revokedValidation.valid, false);
  assert.equal(revokedValidation.errorCode, 'revoked');
});

test('15-24. Invitation Acceptance: New User, Existing User, Email mismatch rejection, Expired token, and Single-use enforcement', () => {
  const now = new Date('2026-10-29T12:00:00.000Z');
  const org: OrganizationRecord = {
    id: 'org_horizon_1',
    organizationId: 'org_horizon_1',
    organizationName: 'Horizon Corp',
    name: 'Horizon Corp',
    registeredEmail: 'admin@horizon.io',
    contactEmail: 'admin@horizon.io',
    contactPerson: 'Elena Vance',
    contactMobile: '',
    contactPhone: '',
    status: 'Active',
    createdByUid: 'usr_admin_1',
    initialAdminEmail: 'admin@horizon.io',
    memberCount: 1,
    templateCount: 0,
    isTestOrg: false,
    ownerId: 'usr_admin_1',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  const createdInvite = createOrganizationInvitation({
    organization: org,
    invitedEmail: 'new.user@horizon.io',
    role: 'user',
    invitedByUid: 'usr_admin_1',
    invitedByName: 'Elena Vance',
    invitedByEmail: 'admin@horizon.io',
    existingMembers: [],
    existingInvitations: [],
    baseOrigin: 'https://doczi.app',
    now,
  });

  // Expired after 49 hours
  const after49Hours = new Date(now.getTime() + 49 * 60 * 60 * 1000);
  const expiredCheck = validateInvitationForAcceptance({
    rawToken: createdInvite.rawToken!,
    invitation: createdInvite.invitation!,
    organization: org,
    now: after49Hours,
  });
  assert.equal(expiredCheck.valid, false);
  assert.equal(expiredCheck.errorCode, 'expired');

  // Wrong email signed in when accepting invitation -> rejected
  const wrongEmailRedeem = redeemOrganizationInvitation({
    rawToken: createdInvite.rawToken!,
    invitation: createdInvite.invitation!,
    organization: org,
    userUid: 'usr_wrong_99',
    userEmail: 'someone.else@horizon.io',
    userFullName: 'Wrong Person',
    emailVerified: true,
    existingMembers: [],
    existingInvitations: [createdInvite.invitation!],
    now: new Date(now.getTime() + 10 * 60 * 1000),
  });
  assert.equal(wrongEmailRedeem.success, false);
  assert.ok(wrongEmailRedeem.error?.includes('new.user@horizon.io'));

  // Valid acceptance by invited user
  const validRedeem = redeemOrganizationInvitation({
    rawToken: createdInvite.rawToken!,
    invitation: createdInvite.invitation!,
    organization: org,
    userUid: 'usr_new_employee_1',
    userEmail: 'New.User@Horizon.io',
    userFullName: 'Marcus Sterling',
    emailVerified: true,
    existingMembers: [],
    existingInvitations: [createdInvite.invitation!],
    now: new Date(now.getTime() + 15 * 60 * 1000),
  });
  assert.equal(validRedeem.success, true);
  assert.equal(validRedeem.membership?.uid, 'usr_new_employee_1');
  assert.equal(validRedeem.membership?.role, 'user');
  assert.equal(validRedeem.membership?.status, 'Active');
  assert.equal(validRedeem.updatedInvitation?.status, 'Accepted');

  // Validation on an already accepted invitation rejects second use
  const alreadyAcceptedCheck = validateInvitationForAcceptance({
    rawToken: createdInvite.rawToken!,
    invitation: validRedeem.updatedInvitation!,
    organization: org,
    now: new Date(now.getTime() + 20 * 60 * 1000),
  });
  assert.equal(alreadyAcceptedCheck.valid, false);
  assert.equal(alreadyAcceptedCheck.errorCode, 'already_accepted');
});

test('25-35. Post-Login Routing, Multi-Organization Switcher, Last-Admin Safeguard, Role Permissions, and Test Account Switcher Restriction', () => {
  const orgA: OrganizationRecord = {
    id: 'org_alpha',
    organizationId: 'org_alpha',
    organizationName: 'Alpha Engineering',
    name: 'Alpha Engineering',
    registeredEmail: 'admin@alpha.io',
    contactEmail: 'admin@alpha.io',
    contactPerson: 'Admin A',
    contactMobile: '',
    contactPhone: '',
    status: 'Active',
    createdByUid: 'usr_multi',
    initialAdminEmail: 'admin@alpha.io',
    memberCount: 1,
    templateCount: 2,
    isTestOrg: false,
    ownerId: 'usr_multi',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  };

  const orgB: OrganizationRecord = {
    id: 'org_beta',
    organizationId: 'org_beta',
    organizationName: 'Beta Logistics',
    name: 'Beta Logistics',
    registeredEmail: 'admin@beta.io',
    contactEmail: 'admin@beta.io',
    contactPerson: 'Admin B',
    contactMobile: '',
    contactPhone: '',
    status: 'Active',
    createdByUid: 'usr_beta_owner',
    initialAdminEmail: 'admin@beta.io',
    memberCount: 2,
    templateCount: 3,
    isTestOrg: false,
    ownerId: 'usr_beta_owner',
    createdAt: '2026-10-02T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z',
  };

  const suspendedOrg: OrganizationRecord = {
    ...orgB,
    id: 'org_suspended',
    organizationId: 'org_suspended',
    organizationName: 'Suspended Co',
    name: 'Suspended Co',
    status: 'Suspended',
  };

  const membersByOrg: Record<string, OrganizationMemberRecord[]> = {
    org_alpha: [
      {
        id: 'usr_multi',
        organizationId: 'org_alpha',
        uid: 'usr_multi',
        name: 'Alex Multi',
        email: 'alex@multi.io',
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-01T00:00:00.000Z',
        invitedBy: 'usr_multi',
        addedBy: 'usr_multi',
        createdAt: '2026-10-01T00:00:00.000Z',
        updatedAt: '2026-10-01T00:00:00.000Z',
      },
    ],
    org_beta: [
      {
        id: 'usr_multi',
        organizationId: 'org_beta',
        uid: 'usr_multi',
        name: 'Alex Multi',
        email: 'alex@multi.io',
        role: 'user',
        status: 'Active',
        joinedAt: '2026-10-05T00:00:00.000Z',
        invitedBy: 'usr_beta_owner',
        addedBy: 'usr_beta_owner',
        createdAt: '2026-10-05T00:00:00.000Z',
        updatedAt: '2026-10-05T00:00:00.000Z',
      },
    ],
    org_suspended: [
      {
        id: 'usr_multi',
        organizationId: 'org_suspended',
        uid: 'usr_multi',
        name: 'Alex Multi',
        email: 'alex@multi.io',
        role: 'admin',
        status: 'Active',
        joinedAt: '2026-10-06T00:00:00.000Z',
        invitedBy: 'usr_multi',
        addedBy: 'usr_multi',
        createdAt: '2026-10-06T00:00:00.000Z',
        updatedAt: '2026-10-06T00:00:00.000Z',
      },
    ],
  };

  // Multi-org resolution excludes Suspended organizations
  const authorized = resolveAuthorizedWorkspacesForUser({
    uid: 'usr_multi',
    email: 'alex@multi.io',
    emailVerified: true,
    organizations: [orgA, orgB, suspendedOrg],
    membersByOrg,
  });
  assert.equal(authorized.length, 2);

  // Multi-org user triggers Choose Organization screen
  const multiDest = determinePostLoginDestination(authorized);
  assert.equal(multiDest.destination, 'choose_organization');

  // Single-org Admin goes directly to admin_workspace
  const singleAdminDest = determinePostLoginDestination([authorized[0]]);
  assert.equal(singleAdminDest.destination, 'admin_workspace');

  // Single-org User goes directly to user_workspace
  const singleUserDest = determinePostLoginDestination([authorized[1]]);
  assert.equal(singleUserDest.destination, 'user_workspace');

  // Last active Administrator cannot be downgraded, deactivated, or removed
  const soleAdminList = membersByOrg.org_alpha;
  assert.equal(countActiveAdministrators(soleAdminList), 1);
  assert.equal(validateMemberRoleChange(soleAdminList, 'usr_multi', 'user').allowed, false);
  assert.equal(
    validateMemberStatusChange(soleAdminList, 'usr_multi', 'Deactivated').allowed,
    false
  );
  assert.equal(validateMemberRemoval(soleAdminList, 'usr_multi').allowed, false);

  // Role permissions check
  assert.equal(
    hasAdminWorkspacePermissions({
      organization: orgA,
      role: 'admin',
      memberStatus: 'Active',
    }),
    true
  );
  assert.equal(
    hasAdminWorkspacePermissions({
      organization: orgA,
      role: 'user',
      memberStatus: 'Active',
    }),
    false
  );
  assert.equal(
    hasAdminWorkspacePermissions({
      organization: orgA,
      role: 'admin',
      memberStatus: 'Deactivated',
    }),
    false
  );
  assert.equal(
    hasAdminWorkspacePermissions({
      organization: suspendedOrg,
      role: 'admin',
      memberStatus: 'Active',
    }),
    false
  );
  assert.equal(
    canAccessOrganizationWorkspace({
      organization: orgA,
      memberStatus: 'Active',
    }).allowed,
    true
  );
  assert.equal(
    canAccessOrganizationWorkspace({
      organization: orgA,
      memberStatus: 'Deactivated',
    }).allowed,
    false
  );
  assert.equal(
    canAccessOrganizationWorkspace({
      organization: suspendedOrg,
      memberStatus: 'Active',
    }).allowed,
    false
  );

  // Test role switcher is strictly restricted to test@doczi.app in Doczi Test Organization
  assert.equal(
    canUseTestRoleSwitcher(
      { email: TEST_ACCOUNT_EMAIL, isTestAccount: true },
      TEST_ORG_ID
    ),
    true
  );
  assert.equal(
    canUseTestRoleSwitcher(
      { email: 'admin@alpha.io', isTestAccount: false },
      TEST_ORG_ID
    ),
    false
  );
  assert.equal(
    canUseTestRoleSwitcher(
      { email: TEST_ACCOUNT_EMAIL, isTestAccount: true },
      'org_alpha'
    ),
    false
  );
});

test('36. Organization creator always resolves as Administrator even if local member cache is empty or stale', () => {
  const createdOrg: OrganizationRecord = {
    id: 'org_creator_99',
    organizationId: 'org_creator_99',
    organizationName: 'Design Studio LLP',
    name: 'Design Studio LLP',
    registeredEmail: 'founder@designstudio.io',
    contactEmail: 'founder@designstudio.io',
    contactPerson: 'Priya Nair',
    contactMobile: '',
    contactPhone: '',
    status: 'Active',
    createdByUid: 'firebase_uid_founder_99',
    initialAdminEmail: 'founder@designstudio.io',
    memberCount: 1,
    templateCount: 0,
    isTestOrg: false,
    ownerId: 'firebase_uid_founder_99',
    createdAt: '2026-10-29T10:00:00.000Z',
    updatedAt: '2026-10-29T10:00:00.000Z',
  };

  // Even when membersByOrg does not yet have the member array hydrated locally,
  // the verified creator resolves to 'admin' and routes directly to admin_workspace.
  const authorized = resolveAuthorizedWorkspacesForUser({
    uid: 'firebase_uid_founder_99',
    email: 'founder@designstudio.io',
    emailVerified: true,
    organizations: [createdOrg],
    membersByOrg: {},
  });

  assert.equal(authorized.length, 1);
  assert.equal(authorized[0].organization.organizationId, 'org_creator_99');
  assert.equal(authorized[0].membership.role, 'admin');

  const dest = determinePostLoginDestination(authorized);
  assert.equal(dest.destination, 'admin_workspace');
});

