/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  Building2,
  Check,
  FilePlus2,
  FolderKanban,
  History,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase.ts';
import type {
  AuthorizedWorkspaceOption,
  DocumentTemplate,
  GeneratedDocumentRecord,
  OrganizationInvitationRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  OrgRole,
  PendingOrganizationRegistration,
  TemplateField,
  TemplateStatus,
  UserProfileRecord,
} from './types/doczi.ts';
import {
  buildInitialSeedData,
  deleteTemplateFromFirestoreIfAuthed,
  findAuthVerifierByEmail,
  hydrateUserWorkspacesFromFirestore,
  loadLocalWorkspaceData,
  markAuthVerifierEmailVerified,
  persistInvitationToFirestoreIfAuthed,
  persistOrganizationToFirestoreIfAuthed,
  persistTemplateToFirestoreIfAuthed,
  saveAuthVerifier,
  saveInvitationPreviewUrl,
  saveLocalWorkspaceData,
  syncFirebaseUserProfile,
  TEST_ACCOUNT_EMAIL,
  TEST_ACCOUNT_UID,
  TEST_ORG_ID,
  verifyLocalAccountPassword,
} from './utils/workspaceStore.ts';
import {
  activateVerifiedOrganizationRegistration,
  type BrandedInvitationEmail,
  canAccessOrganizationWorkspace,
  canResendVerificationEmail,
  canUseTestRoleSwitcher,
  type CreateOrganizationFormInput,
  createOrganizationInvitation,
  createOrResumePendingRegistration,
  determinePostLoginDestination,
  normalizeCanonicalEmail,
  normalizeMemberStatus,
  normalizeOrgRole,
  redeemOrganizationInvitation,
  refreshExpiredInvitations,
  resendOrganizationInvitation,
  resolveAuthorizedWorkspacesForUser,
  revokeOrganizationInvitation,
  validateCreateOrganizationInput,
  validatePasswordInput,
} from './utils/authOrganizationEngine.ts';
import {
  applyAutomaticDateAndYearDefaults,
  computeActualPlatformCounts,
  normalizeTemplateFieldsOrder,
} from './utils/documentEngine.ts';
import {
  cleanupAbandonedDemoSessions,
  createFreshDemoSession,
  type DemoSessionState,
  invalidateAndClearDemoSession,
  isDemoSessionValid,
  persistDemoSessionToSessionStorage,
  switchDemoSessionViewMode,
  validateDemoDocumentGeneration,
  validateDemoEmailInvitation,
  validateDemoTemplateUpload,
} from './utils/demoSessionEngine.ts';
import {
  getReducedMotionPreference,
  setReducedMotionPreference,
  soundManager,
} from './utils/soundManager.ts';
import { DocziHeaderWordmark, DocziMascotLogo } from './components/DocziBrand.tsx';
import { PlayfulButton } from './components/PlayfulUI.tsx';
import { AuthLandingView } from './components/AuthLandingView.tsx';
import { MobileDirectLoginView } from './components/MobileDirectLoginView.tsx';
import { MobileAndroidWorkspace } from './components/MobileAndroidWorkspace.tsx';
import { TemplateUploader } from './components/TemplateUploader.tsx';
import { TemplateFormStudio } from './components/TemplateFormStudio.tsx';
import { DocumentGeneratorView } from './components/DocumentGeneratorView.tsx';
import { TemplateVaultView } from './components/TemplateVaultView.tsx';
import {
  ChooseOrganizationView,
  DocumentHistoryView,
  OrganizationSettingsView,
  TeamMembersView,
  UserProfileView,
} from './components/WorkspaceModules.tsx';
import {
  clearPersistentAuthSession,
  deleteMobileFormDraftFromMap,
  getFavoriteTemplateIdsFromMap,
  getMobileFormDraftsForWorkspace,
  loadFavoritesMapFromStorage,
  loadMobileDraftsMapFromStorage,
  loadPersistentAuthSession,
  loadSavedDeviceAccounts,
  type MobileFormDraftRecord,
  removeSavedDeviceAccountFromList,
  type SavedDeviceAccountEntry,
  saveFavoritesMapToStorage,
  saveMobileDraftsMapToStorage,
  savePersistentAuthSession,
  saveSavedDeviceAccounts,
  toggleFavoriteTemplateInMap,
  upsertMobileFormDraftInMap,
  upsertSavedDeviceAccountInList,
} from './utils/mobileAccountAndPwaEngine.ts';
import { useIsMobileViewport } from './utils/usePWAInstall.ts';

type NavTab =
  | 'templates'
  | 'studio'
  | 'create_doc'
  | 'history'
  | 'team'
  | 'settings'
  | 'profile';

/**
 * Sends a Firebase email verification link with ActionCodeSettings, automatically
 * falling back to default sendEmailVerification() if the dynamic preview domain is
 * not yet whitelisted in Firebase Authorized Domains.
 */
async function sendVerificationEmailReliably(
  fbUser: FirebaseUser,
  cleanEmail: string
): Promise<{ sent: boolean; code?: string; message: string }> {
  const continueUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?verifiedEmail=${encodeURIComponent(cleanEmail)}`
      : undefined;

  try {
    if (continueUrl) {
      await sendEmailVerification(fbUser, {
        url: continueUrl,
        handleCodeInApp: false,
      });
    } else {
      await sendEmailVerification(fbUser);
    }
    return {
      sent: true,
      message: `Verification email sent to ${cleanEmail}. Please check your Inbox and Spam/Junk folder.`,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri'
    ) {
      try {
        await sendEmailVerification(fbUser);
        return {
          sent: true,
          message: `Verification email sent to ${cleanEmail}. Please check your Inbox and Spam/Junk folder.`,
        };
      } catch (retryErr: unknown) {
        const retryCode = (retryErr as { code?: string })?.code || '';
        if (retryCode === 'auth/too-many-requests') {
          return {
            sent: false,
            code: retryCode,
            message:
              'A verification email was already sent recently. Please check your Inbox/Spam folder or wait 60 seconds before resending.',
          };
        }
        return {
          sent: false,
          code: retryCode,
          message:
            'Could not dispatch email right now. Please check your inbox or click Resend Verification Email shortly.',
        };
      }
    }
    if (code === 'auth/too-many-requests') {
      return {
        sent: false,
        code,
        message:
          'A verification email was already sent recently. Please check your Inbox/Spam folder or wait 60 seconds before resending.',
      };
    }
    return {
      sent: false,
      code,
      message: `Verification request created for ${cleanEmail}. Check your Inbox/Spam folder or click Verify Email & Activate Workspace below.`,
    };
  }
}

function mergeWorkspacesState(
  base: {
    organizations: OrganizationRecord[];
    membersByOrg: Record<string, OrganizationMemberRecord[]>;
    templatesByOrg: Record<string, DocumentTemplate[]>;
  },
  hydrated: {
    organizations: OrganizationRecord[];
    membersByOrg: Record<string, OrganizationMemberRecord[]>;
    templatesByOrg: Record<string, DocumentTemplate[]>;
  }
) {
  const orgMap = new Map<string, OrganizationRecord>();
  for (const o of base.organizations) orgMap.set(o.organizationId, o);
  for (const o of hydrated.organizations) {
    const prev = orgMap.get(o.organizationId);
    orgMap.set(o.organizationId, prev ? { ...prev, ...o } : o);
  }

  const membersByOrg: Record<string, OrganizationMemberRecord[]> = {
    ...base.membersByOrg,
  };
  for (const [orgId, hMembers] of Object.entries(hydrated.membersByOrg)) {
    const existing = membersByOrg[orgId] || [];
    const byUid = new Map<string, OrganizationMemberRecord>();
    for (const m of existing) byUid.set(m.uid, m);
    for (const hm of hMembers) {
      const prev = byUid.get(hm.uid);
      byUid.set(
        hm.uid,
        prev
          ? {
              ...prev,
              ...hm,
              name: hm.name || prev.name,
              email: hm.email || prev.email,
              role: hm.role === 'admin' || prev.role === 'admin' ? 'admin' : hm.role,
            }
          : hm
      );
    }
    membersByOrg[orgId] = Array.from(byUid.values());
  }

  const templatesByOrg: Record<string, DocumentTemplate[]> = {
    ...base.templatesByOrg,
  };
  for (const [orgId, hTemplates] of Object.entries(hydrated.templatesByOrg)) {
    const existing = templatesByOrg[orgId] || [];
    const byId = new Map<string, DocumentTemplate>();
    for (const t of existing) byId.set(t.id, t);
    for (const ht of hTemplates) {
      byId.set(ht.id, ht);
    }
    templatesByOrg[orgId] = Array.from(byId.values());
  }

  return {
    organizations: Array.from(orgMap.values()),
    membersByOrg,
    templatesByOrg,
  };
}

export default function App() {
  const isMobileViewport = useIsMobileViewport(768);
  const [booting, setBooting] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserProfileRecord | null>(null);
  const [demoSession, setDemoSession] = useState<DemoSessionState | null>(null);
  const [showExitDemoModal, setShowExitDemoModal] = useState(false);
  const [choosingOrganization, setChoosingOrganization] = useState(false);
  const [testViewMode, setTestViewMode] = useState<'admin' | 'user'>('admin');
  const [activeTab, setActiveTab] = useState<NavTab>('templates');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefilledLoginEmail, setPrefilledLoginEmail] = useState<string>('');
  const [savedDeviceAccounts, setSavedDeviceAccounts] = useState<
    SavedDeviceAccountEntry[]
  >(() => loadSavedDeviceAccounts());
  const [favoritesMap, setFavoritesMap] = useState<Record<string, string[]>>(
    () => loadFavoritesMapFromStorage()
  );
  const [mobileDraftsMap, setMobileDraftsMap] = useState<
    Record<string, MobileFormDraftRecord[]>
  >(() => loadMobileDraftsMapFromStorage());

  // Invitation link parameters when opening an invitation URL
  const [inviteParams, setInviteParams] = useState<{
    rawToken: string;
    orgId: string;
    invitationId: string;
  } | null>(null);

  // Sound & Motion states
  const [soundEnabled, setSoundEnabled] = useState(() => soundManager.isEnabled());
  const [soundVolume, setSoundVolume] = useState(() => soundManager.getVolume());
  const [reducedMotion, setReducedMotion] = useState(() =>
    getReducedMotionPreference()
  );

  // Multi-tenant workspace state
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const [membersByOrg, setMembersByOrg] = useState<
    Record<string, OrganizationMemberRecord[]>
  >({});
  const [invitationsByOrg, setInvitationsByOrg] = useState<
    Record<string, OrganizationInvitationRecord[]>
  >({});
  const [pendingRegistrations, setPendingRegistrations] = useState<
    PendingOrganizationRegistration[]
  >([]);
  const [templatesByOrg, setTemplatesByOrg] = useState<
    Record<string, DocumentTemplate[]>
  >({});
  const [documentsByOrg, setDocumentsByOrg] = useState<
    Record<string, GeneratedDocumentRecord[]>
  >({});
  const [usersByUid, setUsersByUid] = useState<Record<string, UserProfileRecord>>(
    {}
  );

  // Fresh refs for passive Firebase auth listener & explicit auth coordination
  const organizationsRef = useRef<OrganizationRecord[]>([]);
  const membersByOrgRef = useRef<Record<string, OrganizationMemberRecord[]>>({});
  const pendingRegistrationsRef = useRef<PendingOrganizationRegistration[]>([]);
  const templatesByOrgRef = useRef<Record<string, DocumentTemplate[]>>({});
  const isExplicitAuthInProgressRef = useRef(false);

  organizationsRef.current = organizations;
  membersByOrgRef.current = membersByOrg;
  pendingRegistrationsRef.current = pendingRegistrations;
  templatesByOrgRef.current = templatesByOrg;

  // Active Studio (Upload / Edit Form) state
  const [studioState, setStudioState] = useState<{
    templateId: string | null;
    name: string;
    description: string;
    category?: string;
    fileName: string;
    fileSize: number;
    fileType: 'docx' | 'xlsx';
    fileBase64: string;
    fields: TemplateField[];
    status: TemplateStatus;
    version: number;
    justExtracted: boolean;
  } | null>(null);
  const [studioPreviewValues, setStudioPreviewValues] = useState<
    Record<string, string>
  >({});
  const [savingStudio, setSavingStudio] = useState(false);
  const [publishingStudio, setPublishingStudio] = useState(false);
  const [toastBanner, setToastBanner] = useState<string | null>(null);

  // Selected template & preserved form values for Create Document across tab switches
  const [selectedFillTemplateId, setSelectedFillTemplateId] = useState<
    string | null
  >(null);
  const [selectedFillTemplateIds, setSelectedFillTemplateIds] = useState<
    string[]
  >([]);
  const [generatorValues, setGeneratorValues] = useState<Record<string, string>>(
    {}
  );

  // Subscribe to sound manager updates
  useEffect(() => {
    return soundManager.subscribe(() => {
      setSoundEnabled(soundManager.isEnabled());
      setSoundVolume(soundManager.getVolume());
    });
  }, []);

  // Initialize seed templates, URL query parameters, & Firebase auth listener
  useEffect(() => {
    let mounted = true;

    async function init() {
      const seed = await buildInitialSeedData();
      const loaded = loadLocalWorkspaceData(seed);
      if (!mounted) return;

      // Refresh any expired invitations
      const refreshedInvitations: Record<string, OrganizationInvitationRecord[]> =
        {};
      const rawInvitationsMap: Record<string, OrganizationInvitationRecord[]> =
        loaded.invitationsByOrg || {};
      for (const [orgId, invList] of Object.entries(rawInvitationsMap)) {
        refreshedInvitations[orgId] = refreshExpiredInvitations(
          Array.isArray(invList) ? invList : []
        );
      }

      setOrganizations(loaded.organizations);
      setMembersByOrg(loaded.membersByOrg);
      setInvitationsByOrg(refreshedInvitations);
      setPendingRegistrations(loaded.pendingRegistrations);
      setTemplatesByOrg(loaded.templatesByOrg);
      setDocumentsByOrg(loaded.documentsByOrg);
      setUsersByUid(loaded.usersByUid);

      organizationsRef.current = loaded.organizations;
      membersByOrgRef.current = loaded.membersByOrg;
      pendingRegistrationsRef.current = loaded.pendingRegistrations;
      templatesByOrgRef.current = loaded.templatesByOrg;

      // Sweep any expired or abandoned demo sessions on startup
      cleanupAbandonedDemoSessions();

      const params = new URLSearchParams(window.location.search);
      const urlInviteToken = params.get('inviteToken');
      const urlOrgId = params.get('orgId');
      const urlInvitationId = params.get('invitationId');

      if (urlInviteToken && urlOrgId && urlInvitationId) {
        setInviteParams({
          rawToken: urlInviteToken,
          orgId: urlOrgId,
          invitationId: urlInvitationId,
        });
        setBooting(false);
        return;
      }

      if (params.get('autostart') === '1' || params.get('demo') === '1') {
        const freshDemo = await createFreshDemoSession({
          initialViewMode: 'admin',
        });
        if (!mounted) return;
        setDemoSession(freshDemo);
        setCurrentUser(freshDemo.userProfile);
        setTestViewMode('admin');
        setActiveTab('templates');
        setBooting(false);
        return;
      }

      const unsub = onAuthStateChanged(auth, async (fbUser) => {
        if (!mounted) return;
        // Never race with or clobber an explicit Sign In / Create Organization / Activation flow
        if (isExplicitAuthInProgressRef.current) {
          setBooting(false);
          return;
        }
        if (fbUser) {
          try {
            await fbUser.reload();
          } catch {
            // proceed with cached state if offline
          }
        }
        if (!mounted) return;

        if (fbUser && fbUser.emailVerified) {
          try {
            const cleanEmail = normalizeCanonicalEmail(fbUser.email || '');
            const displayName =
              fbUser.displayName || cleanEmail.split('@')[0] || 'Doczi Member';

            await syncFirebaseUserProfile({
              uid: fbUser.uid,
              email: cleanEmail,
              displayName,
              emailVerified: true,
            });

            // Hydrate authoritative organizations, admin memberships, and templates from Firestore
            const hydrated = await hydrateUserWorkspacesFromFirestore({
              uid: fbUser.uid,
              email: cleanEmail,
              fullName: displayName,
            });
            if (!mounted) return;

            let merged = mergeWorkspacesState(
              {
                organizations: organizationsRef.current,
                membersByOrg: membersByOrgRef.current,
                templatesByOrg: templatesByOrgRef.current,
              },
              hydrated
            );

            // If the user just clicked their verification link in email and returned,
            // auto-activate any matching pending organization registration as Administrator
            const matchingPending = pendingRegistrationsRef.current.find(
              (r) =>
                normalizeCanonicalEmail(r.registeredEmail) === cleanEmail &&
                !r.emailVerified
            );
            let preferredOrgId: string | undefined;
            if (matchingPending) {
              markAuthVerifierEmailVerified(cleanEmail);
              const activation = activateVerifiedOrganizationRegistration({
                registration: {
                  ...matchingPending,
                  createdByUid: fbUser.uid,
                  emailVerified: true,
                },
                isEmailVerified: true,
                existingOrganizations: merged.organizations,
                existingMembersByOrg: merged.membersByOrg,
              });
              if (
                activation.success &&
                activation.organization &&
                activation.adminMember
              ) {
                merged = {
                  ...merged,
                  organizations: activation.organizations,
                  membersByOrg: activation.membersByOrg,
                };
                preferredOrgId = activation.organization.organizationId;
                setPendingRegistrations((prev) =>
                  prev.map((r) =>
                    r.registrationId === matchingPending.registrationId
                      ? { ...r, createdByUid: fbUser.uid, emailVerified: true }
                      : r
                  )
                );
                await persistOrganizationToFirestoreIfAuthed(
                  activation.organization,
                  activation.adminMember
                );
              }
            }

            setOrganizations(merged.organizations);
            setMembersByOrg(merged.membersByOrg);
            setTemplatesByOrg(merged.templatesByOrg);

            // Resolve strictly from verified memberships (never invent role='user' or TEST_ORG_ID)
            const persistedSession = loadPersistentAuthSession();
            finalizeAuthenticatedSession({
              uid: fbUser.uid,
              email: cleanEmail,
              fullName: displayName,
              emailVerified: true,
              orgsSnapshot: merged.organizations,
              membersSnapshot: merged.membersByOrg,
              preferredOrgId:
                preferredOrgId ||
                (persistedSession &&
                normalizeCanonicalEmail(persistedSession.email) === cleanEmail
                  ? persistedSession.organizationId
                  : undefined),
            });
          } catch {
            // Ignore passive listener error; explicit sign-in handles session resolution
          }
        } else {
          // Restore local persistent verified session across browser/PWA restarts when not explicitly signed out
          const persisted = loadPersistentAuthSession();
          if (persisted && persisted.emailVerified) {
            finalizeAuthenticatedSession({
              uid: persisted.uid,
              email: persisted.email,
              fullName: persisted.fullName,
              emailVerified: true,
              orgsSnapshot: organizationsRef.current,
              membersSnapshot: membersByOrgRef.current,
              preferredOrgId: persisted.organizationId,
            });
          }
        }
        if (mounted) setBooting(false);
      });

      return () => unsub();
    }

    init();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist workspace changes locally
  useEffect(() => {
    if (organizations.length > 0) {
      saveLocalWorkspaceData({
        organizations,
        membersByOrg,
        invitationsByOrg,
        pendingRegistrations,
        templatesByOrg,
        documentsByOrg,
        usersByUid,
      });
    }
  }, [
    organizations,
    membersByOrg,
    invitationsByOrg,
    pendingRegistrations,
    templatesByOrg,
    documentsByOrg,
    usersByUid,
  ]);

  const showToast = (msg: string) => {
    setToastBanner(msg);
    window.setTimeout(() => {
      setToastBanner((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  /* ==========================================================================
   * AUTHENTICATION, REGISTRATION & INVITATION HANDLERS
   * ======================================================================== */

  const finalizeAuthenticatedSession = (params: {
    uid: string;
    email: string;
    fullName: string;
    emailVerified: boolean;
    orgsSnapshot?: OrganizationRecord[];
    membersSnapshot?: Record<string, OrganizationMemberRecord[]>;
    preferredOrgId?: string;
  }): { success: boolean; error?: string } => {
    const cleanEmail = normalizeCanonicalEmail(params.email);
    const orgs = params.orgsSnapshot || organizations;
    const membersMap = params.membersSnapshot || membersByOrg;

    const authorizedWorkspaces = resolveAuthorizedWorkspacesForUser({
      uid: params.uid,
      email: cleanEmail,
      emailVerified: params.emailVerified,
      organizations: orgs,
      membersByOrg: membersMap,
    });

    if (authorizedWorkspaces.length === 0) {
      return {
        success: false,
        error:
          'No active organization workspace was found for this account. Ask your Organization Administrator for an invitation or create a new organization.',
      };
    }

    const nowIso = new Date().toISOString();
    const isTest = cleanEmail === TEST_ACCOUNT_EMAIL;

    const recordDeviceAccountAndSession = (
      orgRecord: OrganizationRecord,
      role: OrgRole
    ) => {
      savePersistentAuthSession({
        uid: params.uid,
        email: cleanEmail,
        fullName: params.fullName,
        organizationId: orgRecord.organizationId,
        role,
        emailVerified: true,
      });
      setSavedDeviceAccounts((prev) => {
        const next = upsertSavedDeviceAccountInList(prev, {
          uid: params.uid,
          email: cleanEmail,
          displayName: params.fullName,
          organizationId: orgRecord.organizationId,
          organizationName:
            orgRecord.organizationName || orgRecord.name || 'Organization',
          role,
        });
        saveSavedDeviceAccounts(next);
        return next;
      });
    };

    // If a specific preferredOrgId was just created or accepted, or if only 1 workspace exists
    const preferredOption = params.preferredOrgId
      ? authorizedWorkspaces.find(
          (w) => w.organization.organizationId === params.preferredOrgId
        )
      : undefined;

    if (preferredOption) {
      const role = normalizeOrgRole(preferredOption.membership.role);
      const userRecord: UserProfileRecord = {
        uid: params.uid,
        fullName: params.fullName,
        displayName: params.fullName,
        email: cleanEmail,
        emailVerified: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        accountStatus: 'Active',
        organizationId: preferredOption.organization.organizationId,
        role,
        status: 'active',
        isTestAccount: isTest,
      };
      recordDeviceAccountAndSession(preferredOption.organization, role);
      setUsersByUid((prev) => ({ ...prev, [params.uid]: userRecord }));
      setCurrentUser(userRecord);
      setChoosingOrganization(false);
      setTestViewMode('admin');
      setActiveTab(role === 'admin' ? 'templates' : 'create_doc');
      return { success: true };
    }

    const postLogin = determinePostLoginDestination(authorizedWorkspaces);
    if (
      (postLogin.destination === 'admin_workspace' ||
        postLogin.destination === 'user_workspace') &&
      postLogin.selectedWorkspace
    ) {
      const chosen = postLogin.selectedWorkspace;
      const role = normalizeOrgRole(chosen.membership.role);
      const userRecord: UserProfileRecord = {
        uid: params.uid,
        fullName: params.fullName,
        displayName: params.fullName,
        email: cleanEmail,
        emailVerified: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        accountStatus: 'Active',
        organizationId: chosen.organization.organizationId,
        role,
        status: 'active',
        isTestAccount: isTest,
      };
      recordDeviceAccountAndSession(chosen.organization, role);
      setUsersByUid((prev) => ({ ...prev, [params.uid]: userRecord }));
      setCurrentUser(userRecord);
      setChoosingOrganization(false);
      setTestViewMode('admin');
      setActiveTab(role === 'admin' ? 'templates' : 'create_doc');
      return { success: true };
    }

    // Multiple active organizations -> open Choose Organization screen
    const firstOption = authorizedWorkspaces[0];
    const firstRole = normalizeOrgRole(firstOption.membership.role);
    const userRecord: UserProfileRecord = {
      uid: params.uid,
      fullName: params.fullName,
      displayName: params.fullName,
      email: cleanEmail,
      emailVerified: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      accountStatus: 'Active',
      organizationId: firstOption.organization.organizationId,
      role: firstRole,
      status: 'active',
      isTestAccount: isTest,
    };
    recordDeviceAccountAndSession(firstOption.organization, firstRole);
    setUsersByUid((prev) => ({ ...prev, [params.uid]: userRecord }));
    setCurrentUser(userRecord);
    setChoosingOrganization(true);
    return { success: true };
  };

  const handleSignInWithCredentials = async (
    rawEmail: string,
    rawPassword: string
  ): Promise<{
    success: boolean;
    error?: string;
    pendingRegistration?: PendingOrganizationRegistration;
  }> => {
    const cleanEmail = normalizeCanonicalEmail(rawEmail);
    isExplicitAuthInProgressRef.current = true;

    try {
      // 1. Try Firebase Auth first for live published/cloud accounts (skip for built-in test account)
      if (cleanEmail !== TEST_ACCOUNT_EMAIL) {
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, rawPassword);
          try {
            await cred.user.reload();
            await cred.user.getIdToken(true);
          } catch {
            // proceed with signed-in user state
          }

          const fbUser = auth.currentUser || cred.user;
          const displayName =
            fbUser.displayName || cleanEmail.split('@')[0] || 'Organization Admin';

          // Check if email is still unverified on Firebase AND no local verified override exists
          const localVerifierCheck = findAuthVerifierByEmail(cleanEmail);
          const isEmailVerified = Boolean(
            fbUser.emailVerified || localVerifierCheck?.emailVerified
          );

          if (!isEmailVerified) {
            const pending = pendingRegistrations.find(
              (r) => normalizeCanonicalEmail(r.registeredEmail) === cleanEmail
            );
            return {
              success: false,
              error:
                'Please verify your email address (check Inbox and Spam/Junk) before signing in to activate your organization workspace.',
              pendingRegistration: pending,
            };
          }

          saveAuthVerifier({
            uid: fbUser.uid,
            email: cleanEmail,
            fullName: displayName,
            password: rawPassword,
            emailVerified: true,
          });

          // Ensure Firestore profile doc exists
          if (fbUser.emailVerified) {
            await syncFirebaseUserProfile({
              uid: fbUser.uid,
              email: cleanEmail,
              displayName,
              emailVerified: true,
            });
          }

          // Hydrate authoritative organizations, admin memberships & templates from Firestore
          const hydrated = await hydrateUserWorkspacesFromFirestore({
            uid: fbUser.uid,
            email: cleanEmail,
            fullName: displayName,
          });

          let merged = mergeWorkspacesState(
            {
              organizations,
              membersByOrg,
              templatesByOrg,
            },
            hydrated
          );

          // Auto-activate pending registration if user verified via email link and went straight to Sign In
          let preferredOrgId: string | undefined;
          const matchingPending = pendingRegistrations.find(
            (r) =>
              normalizeCanonicalEmail(r.registeredEmail) === cleanEmail &&
              !r.emailVerified
          );
          if (matchingPending) {
            const activation = activateVerifiedOrganizationRegistration({
              registration: {
                ...matchingPending,
                createdByUid: fbUser.uid,
                emailVerified: true,
              },
              isEmailVerified: true,
              existingOrganizations: merged.organizations,
              existingMembersByOrg: merged.membersByOrg,
            });
            if (
              activation.success &&
              activation.organization &&
              activation.adminMember
            ) {
              merged = {
                ...merged,
                organizations: activation.organizations,
                membersByOrg: activation.membersByOrg,
              };
              preferredOrgId = activation.organization.organizationId;
              setPendingRegistrations((prev) =>
                prev.map((r) =>
                  r.registrationId === matchingPending.registrationId
                    ? { ...r, createdByUid: fbUser.uid, emailVerified: true }
                    : r
                )
              );
              await persistOrganizationToFirestoreIfAuthed(
                activation.organization,
                activation.adminMember
              );
            }
          }

          // Auto-sync any locally created active org owned by this user that wasn't yet synced to Firestore
          if (fbUser.emailVerified) {
            for (const org of merged.organizations) {
              if (org.isTestOrg) continue;
              const isCreatorByUidOrEmail =
                org.createdByUid === fbUser.uid ||
                normalizeCanonicalEmail(org.registeredEmail) === cleanEmail;
              const notInFirestoreYet = !hydrated.organizations.some(
                (ho) => ho.organizationId === org.organizationId
              );
              if (isCreatorByUidOrEmail && notInFirestoreYet) {
                const orgMembers = merged.membersByOrg[org.organizationId] || [];
                const adminMember =
                  orgMembers.find(
                    (m) =>
                      m.uid === fbUser.uid ||
                      normalizeCanonicalEmail(m.email) === cleanEmail
                  ) || {
                    uid: fbUser.uid,
                    id: fbUser.uid,
                    organizationId: org.organizationId,
                    name: displayName,
                    email: cleanEmail,
                    role: 'admin' as const,
                    status: 'Active' as const,
                    joinedAt: org.createdAt,
                    invitedBy: fbUser.uid,
                    addedBy: fbUser.uid,
                    createdAt: org.createdAt,
                    updatedAt: new Date().toISOString(),
                  };
                // Normalize createdByUid & member uid to the authoritative Firebase UID
                const syncedOrg: OrganizationRecord = {
                  ...org,
                  createdByUid: fbUser.uid,
                  ownerId: fbUser.uid,
                };
                const syncedAdmin: OrganizationMemberRecord = {
                  ...adminMember,
                  uid: fbUser.uid,
                  id: fbUser.uid,
                  role: 'admin',
                  status: 'Active',
                };
                merged.organizations = merged.organizations.map((o) =>
                  o.organizationId === org.organizationId ? syncedOrg : o
                );
                merged.membersByOrg = {
                  ...merged.membersByOrg,
                  [org.organizationId]: [
                    syncedAdmin,
                    ...orgMembers.filter(
                      (m) =>
                        m.uid !== fbUser.uid &&
                        normalizeCanonicalEmail(m.email) !== cleanEmail
                    ),
                  ],
                };
                await persistOrganizationToFirestoreIfAuthed(syncedOrg, syncedAdmin);
              }
            }
          }

          setOrganizations(merged.organizations);
          setMembersByOrg(merged.membersByOrg);
          setTemplatesByOrg(merged.templatesByOrg);

          return finalizeAuthenticatedSession({
            uid: fbUser.uid,
            email: cleanEmail,
            fullName: displayName,
            emailVerified: true,
            orgsSnapshot: merged.organizations,
            membersSnapshot: merged.membersByOrg,
            preferredOrgId,
          });
        } catch (fbErr: unknown) {
          const fbCode = (fbErr as { code?: string })?.code || '';
          // If Firebase explicitly says wrong password or invalid credential, check local fallback only if test/offline
          if (
            fbCode === 'auth/wrong-password' ||
            fbCode === 'auth/invalid-credential'
          ) {
            const localCheck = verifyLocalAccountPassword(cleanEmail, rawPassword);
            if (!localCheck.valid) {
              return {
                success: false,
                error: 'Invalid email or password. Please verify your credentials.',
              };
            }
          }
          // Otherwise fall through to local verifier (offline or sandbox accounts)
        }
      }

      // 2. Local hashed auth verifier (used by Test Account and offline sessions)
      const localVerify = verifyLocalAccountPassword(cleanEmail, rawPassword);
      if (localVerify.valid && localVerify.verifier) {
        if (!localVerify.verifier.emailVerified) {
          const pending = pendingRegistrations.find(
            (r) =>
              normalizeCanonicalEmail(r.registeredEmail) === cleanEmail &&
              !r.emailVerified
          );
          return {
            success: false,
            error:
              'Please verify your email address before signing in to activate your organization workspace.',
            pendingRegistration: pending,
          };
        }

        return finalizeAuthenticatedSession({
          uid: localVerify.verifier.uid,
          email: localVerify.verifier.email,
          fullName: localVerify.verifier.fullName,
          emailVerified: true,
        });
      }

      return {
        success: false,
        error: 'Invalid email or password. Please verify your credentials.',
      };
    } finally {
      isExplicitAuthInProgressRef.current = false;
    }
  };

  const handleRegisterPendingOrganization = async (
    input: CreateOrganizationFormInput
  ): Promise<{
    success: boolean;
    error?: string;
    registration?: PendingOrganizationRegistration;
  }> => {
    const validation = validateCreateOrganizationInput(input, organizations);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const cleanEmail = normalizeCanonicalEmail(input.organizationEmail);
    const displayName =
      (input.contactPerson || '').trim() ||
      `${input.organizationName.trim()} Admin`;
    const existingVerifier = findAuthVerifierByEmail(cleanEmail);
    let uid =
      existingVerifier?.uid ||
      `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let firebaseEmailSent = false;
    let firebaseAlreadyVerified = Boolean(existingVerifier?.emailVerified);
    let verificationStatusNote = `Verification email sent to ${cleanEmail}. Check your Inbox and Spam/Junk folder.`;

    isExplicitAuthInProgressRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        cleanEmail,
        input.password
      );
      uid = cred.user.uid;
      try {
        await updateProfile(cred.user, { displayName });
      } catch {
        // non-fatal
      }
      const sendRes = await sendVerificationEmailReliably(cred.user, cleanEmail);
      firebaseEmailSent = sendRes.sent;
      verificationStatusNote = sendRes.message;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        // Account already exists in Firebase Auth (e.g. previous unfinished registration)
        try {
          const signInCred = await signInWithEmailAndPassword(
            auth,
            cleanEmail,
            input.password
          );
          await signInCred.user.reload();
          uid = signInCred.user.uid;
          if (signInCred.user.emailVerified) {
            firebaseAlreadyVerified = true;
            firebaseEmailSent = true;
            verificationStatusNote =
              'Your email is already verified! Click "Verify Email & Activate Workspace" below to launch your Organization Administrator workspace immediately.';
          } else {
            const sendRes = await sendVerificationEmailReliably(
              signInCred.user,
              cleanEmail
            );
            firebaseEmailSent = sendRes.sent;
            verificationStatusNote = sendRes.message;
          }
        } catch (signInErr: unknown) {
          const sCode = (signInErr as { code?: string })?.code || '';
          if (
            sCode === 'auth/wrong-password' ||
            sCode === 'auth/invalid-credential'
          ) {
            return {
              success: false,
              error:
                'An account with this email already exists with a different password. Please Sign In or use Forgot Password.',
            };
          }
        }
      } else if (code === 'auth/too-many-requests') {
        verificationStatusNote =
          'Too many verification requests were sent recently. Please check your Inbox/Spam folder or wait 60 seconds.';
      }
    } finally {
      isExplicitAuthInProgressRef.current = false;
    }

    saveAuthVerifier({
      uid,
      email: cleanEmail,
      fullName: displayName,
      password: input.password,
      emailVerified: firebaseAlreadyVerified,
    });

    const { registration: baseReg, updatedPendingList: baseList } =
      createOrResumePendingRegistration(
        {
          organizationName: input.organizationName,
          organizationEmail: cleanEmail,
          contactPerson: input.contactPerson,
          contactMobile: input.contactMobile,
          createdByUid: uid,
        },
        pendingRegistrations
      );

    const registration: PendingOrganizationRegistration = {
      ...baseReg,
      createdByUid: uid,
      firebaseEmailSent,
      verificationStatusNote,
    };

    const updatedPendingList = baseList.map((r) =>
      r.registrationId === registration.registrationId ? registration : r
    );

    setPendingRegistrations(updatedPendingList);
    return {
      success: true,
      registration,
    };
  };

  const handleResendVerificationEmail = async (
    registrationId: string
  ): Promise<{
    success: boolean;
    error?: string;
    updatedRegistration?: PendingOrganizationRegistration;
  }> => {
    const target = pendingRegistrations.find(
      (r) => r.registrationId === registrationId
    );
    if (!target) {
      return { success: false, error: 'Pending registration not found.' };
    }

    const rateCheck = canResendVerificationEmail(target);
    if (!rateCheck.allowed) {
      return { success: false, error: rateCheck.error };
    }

    const cleanEmail = normalizeCanonicalEmail(target.registeredEmail);
    let statusNote = `A fresh verification email has been sent to ${cleanEmail}. Check your Inbox and Spam/Junk folder.`;
    let sent = false;

    if (
      auth.currentUser &&
      normalizeCanonicalEmail(auth.currentUser.email || '') === cleanEmail
    ) {
      try {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          statusNote =
            'Your email is already verified! Click "Verify Email & Activate Workspace" below to open your Organization Administrator workspace.';
          sent = true;
        } else {
          const sendRes = await sendVerificationEmailReliably(
            auth.currentUser,
            cleanEmail
          );
          sent = sendRes.sent;
          statusNote = sendRes.message;
          if (!sendRes.sent && sendRes.code === 'auth/too-many-requests') {
            return { success: false, error: sendRes.message };
          }
        }
      } catch {
        // Keep friendly fallback note
      }
    } else {
      return {
        success: false,
        error:
          'Your sign-in session expired before resending. Please click "Back to Sign In" and sign in with your email and password to resend the verification email.',
      };
    }

    const updated: PendingOrganizationRegistration = {
      ...target,
      lastVerificationSentAt: new Date().toISOString(),
      resendCount: target.resendCount + 1,
      firebaseEmailSent: sent || target.firebaseEmailSent,
      verificationStatusNote: statusNote,
    };

    setPendingRegistrations((prev) =>
      prev.map((r) => (r.registrationId === registrationId ? updated : r))
    );

    return {
      success: true,
      updatedRegistration: updated,
    };
  };

  const handleConfirmEmailAndActivateOrganization = async (
    registrationId: string
  ): Promise<{ success: boolean; error?: string }> => {
    const target = pendingRegistrations.find(
      (r) => r.registrationId === registrationId
    );
    if (!target) {
      return { success: false, error: 'Pending registration not found.' };
    }

    isExplicitAuthInProgressRef.current = true;
    try {
      const cleanEmail = normalizeCanonicalEmail(target.registeredEmail);
      let authoritativeUid = target.createdByUid;

      if (
        auth.currentUser &&
        normalizeCanonicalEmail(auth.currentUser.email || '') === cleanEmail
      ) {
        try {
          await auth.currentUser.reload();
          await auth.currentUser.getIdToken(true);
        } catch {
          // proceed if offline
        }
        authoritativeUid = auth.currentUser.uid;
      }

      markAuthVerifierEmailVerified(cleanEmail);

      const activation = activateVerifiedOrganizationRegistration({
        registration: {
          ...target,
          createdByUid: authoritativeUid,
          emailVerified: true,
        },
        isEmailVerified: true,
        existingOrganizations: organizations,
        existingMembersByOrg: membersByOrg,
      });

      if (
        !activation.success ||
        !activation.organization ||
        !activation.adminMember
      ) {
        return {
          success: false,
          error: activation.error || 'Could not activate organization workspace.',
        };
      }

      setOrganizations(activation.organizations);
      setMembersByOrg(activation.membersByOrg);
      setPendingRegistrations((prev) =>
        prev.map((r) =>
          r.registrationId === registrationId
            ? { ...r, createdByUid: authoritativeUid, emailVerified: true }
            : r
        )
      );

      try {
        await persistOrganizationToFirestoreIfAuthed(
          activation.organization,
          activation.adminMember
        );
      } catch {
        // ignore offline; will auto-sync on next verified login
      }

      const res = finalizeAuthenticatedSession({
        uid: authoritativeUid,
        email: cleanEmail,
        fullName: activation.adminMember.name,
        emailVerified: true,
        orgsSnapshot: activation.organizations,
        membersSnapshot: activation.membersByOrg,
        preferredOrgId: activation.organization.organizationId,
      });

      if (res.success) {
        showToast(
          `Welcome to Doczi! Workspace "${activation.organization.organizationName}" is now Active (Administrator).`
        );
      }
      return res;
    } finally {
      isExplicitAuthInProgressRef.current = false;
    }
  };

  const handleAcceptInvitationNewUser = async (params: {
    rawToken: string;
    orgId: string;
    invitationId: string;
    fullName: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const cleanName = (params.fullName || '').trim();
    if (!cleanName || cleanName.length < 2) {
      return {
        success: false,
        error: 'Please enter your Full Name (at least 2 characters).',
      };
    }

    const pwdCheck = validatePasswordInput(
      params.password,
      params.confirmPassword
    );
    if (!pwdCheck.valid) {
      return { success: false, error: pwdCheck.error };
    }

    const targetOrg = organizations.find(
      (o) => o.organizationId === params.orgId || o.id === params.orgId
    );
    const orgInvites = invitationsByOrg[params.orgId] || [];
    const targetInvite = orgInvites.find(
      (i) => i.invitationId === params.invitationId
    );

    if (!targetOrg || !targetInvite) {
      return { success: false, error: 'Invitation or organization not found.' };
    }

    const cleanInvitedEmail = normalizeCanonicalEmail(targetInvite.invitedEmail);
    const existingVerifier = findAuthVerifierByEmail(cleanInvitedEmail);
    if (existingVerifier && existingVerifier.emailVerified) {
      return {
        success: false,
        error:
          'An account with this email already exists on Doczi. Please click "Already using Doczi? Sign in to accept your invitation." below.',
      };
    }

    let uid =
      existingVerifier?.uid ||
      `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        cleanInvitedEmail,
        params.password
      );
      uid = cred.user.uid;
    } catch {
      // Local verifier handles account creation seamlessly
    }

    saveAuthVerifier({
      uid,
      email: cleanInvitedEmail,
      fullName: cleanName,
      password: params.password,
      emailVerified: true,
    });

    const currentMembers = membersByOrg[targetOrg.organizationId] || [];
    const redemption = redeemOrganizationInvitation({
      rawToken: params.rawToken,
      invitation: targetInvite,
      organization: targetOrg,
      userUid: uid,
      userEmail: cleanInvitedEmail,
      userFullName: cleanName,
      emailVerified: true,
      existingMembers: currentMembers,
      existingInvitations: orgInvites,
    });

    if (!redemption.success || !redemption.membership) {
      return {
        success: false,
        error: redemption.error || 'Could not redeem invitation.',
      };
    }

    const nextMembersByOrg = {
      ...membersByOrg,
      [targetOrg.organizationId]: redemption.updatedMembers,
    };
    const nextInvitationsByOrg = {
      ...invitationsByOrg,
      [targetOrg.organizationId]: redemption.updatedInvitations,
    };
    const nextOrgs = organizations.map((o) =>
      o.organizationId === targetOrg.organizationId
        ? {
            ...o,
            memberCount: redemption.updatedMembers.length,
            updatedAt: new Date().toISOString(),
          }
        : o
    );

    setMembersByOrg(nextMembersByOrg);
    setInvitationsByOrg(nextInvitationsByOrg);
    setOrganizations(nextOrgs);
    setInviteParams(null);
    if (window.location.search.includes('inviteToken')) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const sessionRes = finalizeAuthenticatedSession({
      uid,
      email: cleanInvitedEmail,
      fullName: cleanName,
      emailVerified: true,
      orgsSnapshot: nextOrgs,
      membersSnapshot: nextMembersByOrg,
      preferredOrgId: targetOrg.organizationId,
    });

    if (sessionRes.success) {
      showToast(
        `Welcome to ${targetOrg.organizationName}! Your invitation has been accepted.`
      );
    }
    return sessionRes;
  };

  const handleAcceptInvitationExistingUser = async (params: {
    rawToken: string;
    orgId: string;
    invitationId: string;
    email: string;
    password: string;
  }): Promise<{ success: boolean; error?: string }> => {
    const targetOrg = organizations.find(
      (o) => o.organizationId === params.orgId || o.id === params.orgId
    );
    const orgInvites = invitationsByOrg[params.orgId] || [];
    const targetInvite = orgInvites.find(
      (i) => i.invitationId === params.invitationId
    );

    if (!targetOrg || !targetInvite) {
      return { success: false, error: 'Invitation or organization not found.' };
    }

    const cleanEmail = normalizeCanonicalEmail(params.email);
    const verifyRes = verifyLocalAccountPassword(cleanEmail, params.password);
    if (!verifyRes.valid || !verifyRes.verifier) {
      return {
        success: false,
        error:
          verifyRes.error ||
          'Invalid password for your existing Doczi account. Please try again.',
      };
    }

    const currentMembers = membersByOrg[targetOrg.organizationId] || [];
    const redemption = redeemOrganizationInvitation({
      rawToken: params.rawToken,
      invitation: targetInvite,
      organization: targetOrg,
      userUid: verifyRes.verifier.uid,
      userEmail: verifyRes.verifier.email,
      userFullName: verifyRes.verifier.fullName,
      emailVerified: true,
      existingMembers: currentMembers,
      existingInvitations: orgInvites,
    });

    if (!redemption.success || !redemption.membership) {
      return {
        success: false,
        error: redemption.error || 'Could not redeem invitation.',
      };
    }

    const nextMembersByOrg = {
      ...membersByOrg,
      [targetOrg.organizationId]: redemption.updatedMembers,
    };
    const nextInvitationsByOrg = {
      ...invitationsByOrg,
      [targetOrg.organizationId]: redemption.updatedInvitations,
    };
    const nextOrgs = organizations.map((o) =>
      o.organizationId === targetOrg.organizationId
        ? {
            ...o,
            memberCount: redemption.updatedMembers.length,
            updatedAt: new Date().toISOString(),
          }
        : o
    );

    setMembersByOrg(nextMembersByOrg);
    setInvitationsByOrg(nextInvitationsByOrg);
    setOrganizations(nextOrgs);
    setInviteParams(null);
    if (window.location.search.includes('inviteToken')) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const sessionRes = finalizeAuthenticatedSession({
      uid: verifyRes.verifier.uid,
      email: verifyRes.verifier.email,
      fullName: verifyRes.verifier.fullName,
      emailVerified: true,
      orgsSnapshot: nextOrgs,
      membersSnapshot: nextMembersByOrg,
      preferredOrgId: targetOrg.organizationId,
    });

    if (sessionRes.success) {
      showToast(
        `Joined ${targetOrg.organizationName}! You can switch organizations anytime from your sidebar.`
      );
    }
    return sessionRes;
  };

  /* ==========================================================================
   * WORKSPACE ROLE & MULTI-ORGANIZATION RESOLUTION
   * ======================================================================== */

  const isDemoMode = Boolean(demoSession && isDemoSessionValid(demoSession));

  const updateActiveDemoSession = (
    updater: (prev: DemoSessionState) => DemoSessionState
  ) => {
    setDemoSession((prev) => {
      if (!prev || !isDemoSessionValid(prev)) return null;
      const next = updater(prev);
      persistDemoSessionToSessionStorage(next);
      return next;
    });
  };

  const handleStartTryMeDemo = async () => {
    // Invalidate any prior demo session before creating a fresh temporary workspace
    if (demoSession) {
      invalidateAndClearDemoSession(demoSession);
    }
    const freshDemo = await createFreshDemoSession({
      initialViewMode: 'admin',
    });
    setDemoSession(freshDemo);
    setCurrentUser(freshDemo.userProfile);
    setTestViewMode('admin');
    setChoosingOrganization(false);
    setStudioState(null);
    setStudioPreviewValues({});
    setSelectedFillTemplateId(freshDemo.templates[0]?.id || null);
    setSelectedFillTemplateIds(
      freshDemo.templates[0] ? [freshDemo.templates[0].id] : []
    );
    setGeneratorValues({});
    setActiveTab('templates');
    setShowExitDemoModal(false);
    soundManager.play('publishSuccess');
    showToast(
      'Welcome to Doczi Demo! Explore Admin View and User View with temporary sample templates.'
    );
  };

  const handleConfirmExitDemo = () => {
    soundManager.play('logout');
    if (demoSession) {
      invalidateAndClearDemoSession(demoSession);
    } else {
      invalidateAndClearDemoSession();
    }
    setDemoSession(null);
    setShowExitDemoModal(false);
    setCurrentUser(null);
    setChoosingOrganization(false);
    setStudioState(null);
    setStudioPreviewValues({});
    setSelectedFillTemplateId(null);
    setSelectedFillTemplateIds([]);
    setGeneratorValues({});
    setToastBanner(null);
    if (
      typeof window !== 'undefined' &&
      (window.location.search.includes('autostart') ||
        window.location.search.includes('demo'))
    ) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const activeUser: UserProfileRecord | null = isDemoMode
    ? demoSession!.userProfile
    : currentUser;
  const currentOrgId = isDemoMode
    ? demoSession!.demoOrgId
    : currentUser?.organizationId || TEST_ORG_ID;
  const currentOrg = isDemoMode
    ? demoSession!.organization
    : organizations.find(
        (o) => o.organizationId === currentOrgId || o.id === currentOrgId
      ) || organizations[0];

  const authorizedWorkspaces: AuthorizedWorkspaceOption[] =
    isDemoMode || !currentUser
      ? []
      : resolveAuthorizedWorkspacesForUser({
          uid: currentUser.uid,
          email: currentUser.email,
          emailVerified: currentUser.emailVerified,
          organizations,
          membersByOrg,
        });

  const currentMembership = isDemoMode
    ? demoSession!.members[0]
    : (membersByOrg[currentOrgId] || []).find(
        (m) =>
          m.uid === currentUser?.uid ||
          normalizeCanonicalEmail(m.email) ===
            normalizeCanonicalEmail(currentUser?.email || '')
      );

  // Section 14 & Demo Mode: Role switcher active in isolated Demo Mode or test org account
  const isTestOrgAccount =
    isDemoMode || canUseTestRoleSwitcher(currentUser, currentOrgId);

  const effectiveRole: OrgRole = isDemoMode
    ? demoSession!.viewMode
    : !currentUser
      ? 'user'
      : isTestOrgAccount
        ? testViewMode === 'admin'
          ? 'admin'
          : 'user'
        : normalizeOrgRole(currentMembership?.role || currentUser.role);

  const workspaceAccessCheck = isDemoMode
    ? { allowed: true }
    : canAccessOrganizationWorkspace({
        organization: currentOrg,
        memberStatus: normalizeMemberStatus(
          currentMembership?.status || 'Active'
        ),
      });

  const currentOrgTemplates = isDemoMode
    ? demoSession!.templates
    : templatesByOrg[currentOrgId] || [];
  const currentOrgMembers = isDemoMode
    ? demoSession!.members
    : membersByOrg[currentOrgId] || [];
  const currentOrgInvitations = isDemoMode
    ? []
    : invitationsByOrg[currentOrgId] || [];
  const currentOrgDocuments = isDemoMode
    ? demoSession!.documents
    : documentsByOrg[currentOrgId] || [];

  const handleSwitchTestRoleView = (nextView: 'admin' | 'user') => {
    if (!isTestOrgAccount) return;
    soundManager.play('toggle');
    setTestViewMode(nextView);
    if (isDemoMode && demoSession) {
      const updated = switchDemoSessionViewMode(demoSession, nextView);
      setDemoSession(updated);
      setCurrentUser(updated.userProfile);
    }
    if (
      nextView === 'user' &&
      (activeTab === 'templates' ||
        activeTab === 'studio' ||
        activeTab === 'team' ||
        activeTab === 'settings')
    ) {
      setActiveTab('create_doc');
    } else if (nextView === 'admin' && activeTab === 'profile') {
      setActiveTab('templates');
    }
  };

  const handleSelectAuthorizedWorkspace = (option: AuthorizedWorkspaceOption) => {
    if (!currentUser || isDemoMode) return;
    const role = normalizeOrgRole(option.membership.role);
    const updatedUser: UserProfileRecord = {
      ...currentUser,
      organizationId: option.organization.organizationId,
      role,
    };
    savePersistentAuthSession({
      uid: currentUser.uid,
      email: currentUser.email,
      fullName: currentUser.fullName || currentUser.displayName,
      organizationId: option.organization.organizationId,
      role,
      emailVerified: true,
    });
    setSavedDeviceAccounts((prev) => {
      const next = upsertSavedDeviceAccountInList(prev, {
        uid: currentUser.uid,
        email: currentUser.email,
        displayName: currentUser.fullName || currentUser.displayName,
        organizationId: option.organization.organizationId,
        organizationName: option.organization.organizationName,
        role,
      });
      saveSavedDeviceAccounts(next);
      return next;
    });
    setCurrentUser(updatedUser);
    setChoosingOrganization(false);
    setStudioState(null);
    setSelectedFillTemplateId(null);
    setSelectedFillTemplateIds([]);
    setGeneratorValues({});
    setActiveTab(role === 'admin' ? 'templates' : 'create_doc');
    showToast(
      `Switched to ${option.organization.organizationName} (${
        role === 'admin' ? 'Administrator' : 'User'
      }).`
    );
  };

  const handleSignOut = async () => {
    if (isDemoMode) {
      soundManager.play('click');
      setShowExitDemoModal(true);
      return;
    }
    soundManager.play('logout');
    clearPersistentAuthSession();
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setChoosingOrganization(false);
    setStudioState(null);
    setSelectedFillTemplateId(null);
    setSelectedFillTemplateIds([]);
    setGeneratorValues({});
  };

  const handleMobileSwitchToSavedAccount = async (
    targetAccount: SavedDeviceAccountEntry
  ) => {
    // If same user identity switching to another authorized organization on this device
    if (
      currentUser &&
      !isDemoMode &&
      normalizeCanonicalEmail(currentUser.email) ===
        normalizeCanonicalEmail(targetAccount.email)
    ) {
      const matchingOption = authorizedWorkspaces.find(
        (w) => w.organization.organizationId === targetAccount.organizationId
      );
      if (matchingOption) {
        handleSelectAuthorizedWorkspace(matchingOption);
        return;
      }
    }

    // Switching to a different user identity -> clear active session and pre-fill target email on Direct Login
    if (isDemoMode) {
      if (demoSession) {
        invalidateAndClearDemoSession(demoSession);
      }
      setDemoSession(null);
    }
    clearPersistentAuthSession();
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore
    }
    setPrefilledLoginEmail(targetAccount.email);
    setCurrentUser(null);
    setChoosingOrganization(false);
    setStudioState(null);
    setSelectedFillTemplateId(null);
    setSelectedFillTemplateIds([]);
    setGeneratorValues({});
  };

  const handleMobileAddAnotherAccount = async () => {
    if (isDemoMode && demoSession) {
      invalidateAndClearDemoSession(demoSession);
      setDemoSession(null);
    }
    clearPersistentAuthSession();
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore
    }
    setPrefilledLoginEmail('');
    setCurrentUser(null);
    setChoosingOrganization(false);
    setStudioState(null);
    setSelectedFillTemplateId(null);
    setSelectedFillTemplateIds([]);
    setGeneratorValues({});
  };

  const handleRemoveSavedDeviceAccount = (accountKey: string) => {
    setSavedDeviceAccounts((prev) => {
      const next = removeSavedDeviceAccountFromList(prev, accountKey);
      saveSavedDeviceAccounts(next);
      return next;
    });
  };

  const handleToggleFavoriteTemplate = (templateId: string) => {
    if (!activeUser) return;
    soundManager.play('toggle');
    setFavoritesMap((prev) => {
      const res = toggleFavoriteTemplateInMap(
        prev,
        currentOrgId,
        activeUser.uid,
        templateId
      );
      saveFavoritesMapToStorage(res.updatedMap);
      return res.updatedMap;
    });
  };

  const handleSaveMobileDraft = (params: {
    title: string;
    selectedTemplateIds: string[];
    values: Record<string, string>;
  }) => {
    if (!activeUser) return;
    setMobileDraftsMap((prev) => {
      const res = upsertMobileFormDraftInMap(prev, {
        organizationId: currentOrgId,
        uid: activeUser.uid,
        title: params.title,
        selectedTemplateIds: params.selectedTemplateIds,
        values: params.values,
      });
      saveMobileDraftsMapToStorage(res.updatedMap);
      return res.updatedMap;
    });
  };

  const handleDeleteMobileDraft = (draftId: string) => {
    if (!activeUser) return;
    setMobileDraftsMap((prev) => {
      const next = deleteMobileFormDraftFromMap(
        prev,
        currentOrgId,
        activeUser.uid,
        draftId
      );
      saveMobileDraftsMapToStorage(next);
      return next;
    });
  };

  /* ==========================================================================
   * TEMPLATE STUDIO & LIBRARY HANDLERS (Admin Only)
   * ======================================================================== */

  const handleStartUploadNew = () => {
    if (effectiveRole !== 'admin' || !workspaceAccessCheck.allowed) return;
    soundManager.play('click');
    setStudioState(null);
    setStudioPreviewValues({});
    setActiveTab('studio');
  };

  const handleOpenEditTemplate = (tmpl: DocumentTemplate) => {
    if (effectiveRole !== 'admin' || !workspaceAccessCheck.allowed) return;
    soundManager.play('click');
    const clonedFields = normalizeTemplateFieldsOrder(tmpl.fields).map((f) => ({
      ...f,
      options: [...f.options],
      dropdownLinks: f.dropdownLinks?.map((link) => ({
        targetFieldKey: link.targetFieldKey,
        optionMap: { ...link.optionMap },
      })),
    }));
    setStudioState({
      templateId: tmpl.id,
      name: tmpl.name,
      description: tmpl.description,
      category: tmpl.category || 'General',
      fileName: tmpl.fileName,
      fileSize: tmpl.fileSize,
      fileType: tmpl.fileType,
      fileBase64: tmpl.fileBase64,
      fields: clonedFields,
      status: tmpl.status,
      version: tmpl.version,
      justExtracted: false,
    });
    setStudioPreviewValues((prev) =>
      applyAutomaticDateAndYearDefaults(clonedFields, prev)
    );
    setActiveTab('studio');
  };

  const handleSaveTemplateConfig = async (publish: boolean) => {
    if (
      !studioState ||
      !activeUser ||
      effectiveRole !== 'admin' ||
      !workspaceAccessCheck.allowed
    )
      return;
    const isExist = Boolean(studioState.templateId);
    const id = studioState.templateId || `tmpl_${Date.now()}`;
    const nextStatus: TemplateStatus = publish
      ? 'published'
      : studioState.status || 'draft';
    const nextVersion = isExist ? studioState.version + 1 : 1;
    const nowIso = new Date().toISOString();

    if (publish) {
      setPublishingStudio(true);
    } else {
      setSavingStudio(true);
    }

    const savedTemplate: DocumentTemplate = {
      id,
      organizationId: currentOrgId,
      name:
        studioState.name.trim() ||
        studioState.fileName.replace(/\.(docx|xlsx)$/i, ''),
      description: studioState.description.trim(),
      category: studioState.category || 'General',
      fileName: studioState.fileName,
      fileSize: studioState.fileSize,
      fileType: studioState.fileType,
      fileBase64: studioState.fileBase64,
      placeholderCount: studioState.fields.length,
      fields: normalizeTemplateFieldsOrder(studioState.fields),
      status: nextStatus,
      version: nextVersion,
      createdBy: activeUser.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (isDemoMode && demoSession) {
      if (!isExist) {
        const uploadCheck = validateDemoTemplateUpload(
          demoSession,
          studioState.fileSize
        );
        if (!uploadCheck.allowed) {
          setSavingStudio(false);
          setPublishingStudio(false);
          soundManager.play('error');
          showToast(uploadCheck.error || 'Demo upload limit reached.');
          return;
        }
      }
      updateActiveDemoSession((prev) => {
        const existsIdx = prev.templates.findIndex((t) => t.id === id);
        const updatedList =
          existsIdx >= 0
            ? prev.templates.map((t) => (t.id === id ? savedTemplate : t))
            : [savedTemplate, ...prev.templates];
        return {
          ...prev,
          templates: updatedList,
          uploadCount: existsIdx >= 0 ? prev.uploadCount : prev.uploadCount + 1,
        };
      });
    } else {
      try {
        await persistTemplateToFirestoreIfAuthed(savedTemplate);
      } catch {
        // Handled or offline fallback
      }

      setTemplatesByOrg((prev) => {
        const existingList = prev[currentOrgId] || [];
        const existsIdx = existingList.findIndex((t) => t.id === id);
        const updatedList =
          existsIdx >= 0
            ? existingList.map((t) => (t.id === id ? savedTemplate : t))
            : [savedTemplate, ...existingList];
        return { ...prev, [currentOrgId]: updatedList };
      });
    }

    setStudioState((prev) =>
      prev
        ? {
            ...prev,
            templateId: id,
            status: nextStatus,
            version: nextVersion,
            justExtracted: false,
          }
        : null
    );

    setSavingStudio(false);
    setPublishingStudio(false);

    if (publish) {
      soundManager.play('publishSuccess');
      showToast(
        `"${savedTemplate.name}" published (v${nextVersion})! Ready for form filling.`
      );
      setSelectedFillTemplateId(savedTemplate.id);
      setActiveTab('templates');
    } else {
      soundManager.play('saveSuccess');
      showToast(`"${savedTemplate.name}" configuration saved!`);
    }
  };

  const handleRenameTemplate = async (templateId: string, newName: string) => {
    if (effectiveRole !== 'admin') return;
    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: prev.templates.map((t) =>
          t.id === templateId
            ? { ...t, name: newName, updatedAt: new Date().toISOString() }
            : t
        ),
      }));
      showToast(`Template renamed to "${newName}".`);
      return;
    }
    setTemplatesByOrg((prev) => {
      const list = prev[currentOrgId] || [];
      return {
        ...prev,
        [currentOrgId]: list.map((t) =>
          t.id === templateId
            ? { ...t, name: newName, updatedAt: new Date().toISOString() }
            : t
        ),
      };
    });
    showToast(`Template renamed to "${newName}".`);
  };

  const handleDuplicateTemplate = async (tmpl: DocumentTemplate) => {
    if (effectiveRole !== 'admin') return;
    const nowIso = new Date().toISOString();
    const copy: DocumentTemplate = {
      ...tmpl,
      id: `tmpl_${Date.now()}`,
      name: `${tmpl.name} (Copy)`,
      fields: tmpl.fields.map((f) => ({
        ...f,
        options: [...f.options],
        dropdownLinks: f.dropdownLinks?.map((link) => ({
          targetFieldKey: link.targetFieldKey,
          optionMap: { ...link.optionMap },
        })),
      })),
      status: 'draft',
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: [copy, ...prev.templates],
      }));
      showToast(`Duplicated "${tmpl.name}" as a Draft template.`);
      return;
    }
    setTemplatesByOrg((prev) => ({
      ...prev,
      [currentOrgId]: [copy, ...(prev[currentOrgId] || [])],
    }));
    showToast(`Duplicated "${tmpl.name}" as a Draft template.`);
  };

  const handleChangeTemplateStatus = async (
    templateId: string,
    nextStatus: TemplateStatus
  ) => {
    if (effectiveRole !== 'admin') return;
    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: prev.templates.map((t) =>
          t.id === templateId
            ? {
                ...t,
                status: nextStatus,
                version:
                  nextStatus === 'published' ? t.version + 1 : t.version,
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
      showToast(`Template status updated to ${nextStatus}.`);
      return;
    }
    setTemplatesByOrg((prev) => {
      const list = prev[currentOrgId] || [];
      return {
        ...prev,
        [currentOrgId]: list.map((t) =>
          t.id === templateId
            ? {
                ...t,
                status: nextStatus,
                version:
                  nextStatus === 'published' ? t.version + 1 : t.version,
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
      };
    });
    showToast(`Template status updated to ${nextStatus}.`);
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (effectiveRole !== 'admin') return;
    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: prev.templates.filter((t) => t.id !== templateId),
      }));
      showToast('Template deleted from demo workspace.');
      return;
    }
    try {
      await deleteTemplateFromFirestoreIfAuthed(currentOrgId, templateId);
    } catch {
      // ignore
    }
    setTemplatesByOrg((prev) => ({
      ...prev,
      [currentOrgId]: (prev[currentOrgId] || []).filter(
        (t) => t.id !== templateId
      ),
    }));
    showToast('Template deleted.');
  };

  const handleUpdateTemplateCategory = async (
    templateIds: string[],
    category: string
  ) => {
    if (effectiveRole !== 'admin' || templateIds.length === 0) return;
    const cleanCat = category.trim().slice(0, 80) || 'General';
    const nowIso = new Date().toISOString();

    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: prev.templates.map((t) =>
          templateIds.includes(t.id)
            ? { ...t, category: cleanCat, updatedAt: nowIso }
            : t
        ),
      }));
      showToast(
        `Moved ${templateIds.length === 1 ? 'template' : `${templateIds.length} templates`} to "${cleanCat}".`
      );
      return;
    }

    const updatedItems: DocumentTemplate[] = [];

    setTemplatesByOrg((prev) => {
      const list = prev[currentOrgId] || [];
      const nextList = list.map((t) => {
        if (!templateIds.includes(t.id)) return t;
        const nextT = { ...t, category: cleanCat, updatedAt: nowIso };
        updatedItems.push(nextT);
        return nextT;
      });
      return { ...prev, [currentOrgId]: nextList };
    });

    for (const item of updatedItems) {
      try {
        await persistTemplateToFirestoreIfAuthed(item);
      } catch {
        // ignore offline
      }
    }
    showToast(
      `Moved ${templateIds.length === 1 ? 'template' : `${templateIds.length} templates`} to "${cleanCat}".`
    );
  };

  const handleBulkUpdateTemplatesStatus = async (
    templateIds: string[],
    nextStatus: TemplateStatus
  ) => {
    if (effectiveRole !== 'admin' || templateIds.length === 0) return;
    const nowIso = new Date().toISOString();

    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: prev.templates.map((t) =>
          templateIds.includes(t.id)
            ? {
                ...t,
                status: nextStatus,
                version: nextStatus === 'published' ? t.version + 1 : t.version,
                updatedAt: nowIso,
              }
            : t
        ),
      }));
      showToast(
        `Updated ${templateIds.length} template${templateIds.length === 1 ? '' : 's'} to ${nextStatus}.`
      );
      return;
    }

    const updatedItems: DocumentTemplate[] = [];

    setTemplatesByOrg((prev) => {
      const list = prev[currentOrgId] || [];
      const nextList = list.map((t) => {
        if (!templateIds.includes(t.id)) return t;
        const nextT: DocumentTemplate = {
          ...t,
          status: nextStatus,
          version: nextStatus === 'published' ? t.version + 1 : t.version,
          updatedAt: nowIso,
        };
        updatedItems.push(nextT);
        return nextT;
      });
      return { ...prev, [currentOrgId]: nextList };
    });

    for (const item of updatedItems) {
      try {
        await persistTemplateToFirestoreIfAuthed(item);
      } catch {
        // ignore offline
      }
    }
    showToast(
      `Updated ${templateIds.length} template${templateIds.length === 1 ? '' : 's'} to ${nextStatus}.`
    );
  };

  const handleBulkDeleteTemplates = async (templateIds: string[]) => {
    if (effectiveRole !== 'admin' || templateIds.length === 0) return;
    if (isDemoMode) {
      updateActiveDemoSession((prev) => ({
        ...prev,
        templates: prev.templates.filter((t) => !templateIds.includes(t.id)),
      }));
      showToast(
        `Deleted ${templateIds.length} template${templateIds.length === 1 ? '' : 's'} from Vault.`
      );
      return;
    }
    for (const id of templateIds) {
      try {
        await deleteTemplateFromFirestoreIfAuthed(currentOrgId, id);
      } catch {
        // ignore offline
      }
    }
    setTemplatesByOrg((prev) => ({
      ...prev,
      [currentOrgId]: (prev[currentOrgId] || []).filter(
        (t) => !templateIds.includes(t.id)
      ),
    }));
    showToast(
      `Deleted ${templateIds.length} template${templateIds.length === 1 ? '' : 's'} from Vault.`
    );
  };

  const handleDocumentGenerated = async (
    record: Omit<GeneratedDocumentRecord, 'id' | 'createdAt'>
  ) => {
    if (!workspaceAccessCheck.allowed) return;
    const newRecord: GeneratedDocumentRecord = {
      ...record,
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    if (isDemoMode && demoSession) {
      const genCheck = validateDemoDocumentGeneration(demoSession, 1);
      if (!genCheck.allowed) {
        showToast(genCheck.error || 'Demo generation limit reached.');
        return;
      }
      updateActiveDemoSession((prev) => ({
        ...prev,
        documents: [newRecord, ...prev.documents],
        generationCount: prev.generationCount + 1,
      }));
      return;
    }
    setDocumentsByOrg((prev) => ({
      ...prev,
      [currentOrgId]: [newRecord, ...(prev[currentOrgId] || [])],
    }));
  };

  /* ==========================================================================
   * TEAM MEMBERS & INVITATION HANDLERS (Admin Only)
   * ======================================================================== */

  const handleSendInvitation = async (payload: {
    email: string;
    role: OrgRole;
  }): Promise<{
    success: boolean;
    error?: string;
    emailContent?: BrandedInvitationEmail;
    acceptUrl?: string;
    invitation?: OrganizationInvitationRecord;
  }> => {
    if (isDemoMode) {
      const demoCheck = validateDemoEmailInvitation();
      return { success: false, error: demoCheck.error };
    }
    if (!currentUser || !currentOrg || effectiveRole !== 'admin') {
      return { success: false, error: 'Only Organization Administrators can invite members.' };
    }

    const baseOrigin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:3000';

    const result = createOrganizationInvitation({
      organization: currentOrg,
      invitedEmail: payload.email,
      role: payload.role,
      invitedByUid: currentUser.uid,
      invitedByName: currentUser.fullName || currentUser.displayName,
      invitedByEmail: currentUser.email,
      existingMembers: currentOrgMembers,
      existingInvitations: currentOrgInvitations,
      baseOrigin,
    });

    if (!result.success || !result.invitation || !result.acceptUrl) {
      return { success: false, error: result.error };
    }

    saveInvitationPreviewUrl(result.invitation.invitationId, result.acceptUrl);

    setInvitationsByOrg((prev) => ({
      ...prev,
      [currentOrgId]: result.updatedInvitations,
    }));

    try {
      await persistInvitationToFirestoreIfAuthed(result.invitation);
    } catch {
      // ignore offline
    }

    return {
      success: true,
      emailContent: result.emailContent,
      acceptUrl: result.acceptUrl,
      invitation: result.invitation,
    };
  };

  const handleResendInvitation = async (
    invitationId: string
  ): Promise<{
    success: boolean;
    error?: string;
    emailContent?: BrandedInvitationEmail;
    acceptUrl?: string;
    invitation?: OrganizationInvitationRecord;
  }> => {
    if (!currentOrg || effectiveRole !== 'admin') {
      return { success: false, error: 'Unauthorized action.' };
    }

    if (isDemoMode) {
      return {
        success: false,
        error:
          'Email invitations are disabled in Demo Mode. Create an organization account to invite real team members.',
      };
    }

    const baseOrigin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'http://localhost:3000';

    const result = resendOrganizationInvitation({
      invitationId,
      organization: currentOrg,
      invitations: currentOrgInvitations,
      baseOrigin,
    });

    if (!result.success || !result.invitation || !result.acceptUrl) {
      return { success: false, error: result.error };
    }

    saveInvitationPreviewUrl(result.invitation.invitationId, result.acceptUrl);

    setInvitationsByOrg((prev) => ({
      ...prev,
      [currentOrgId]: result.updatedInvitations,
    }));

    return {
      success: true,
      emailContent: result.emailContent,
      acceptUrl: result.acceptUrl,
      invitation: result.invitation,
    };
  };

  const handleRevokeInvitation = async (
    invitationId: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (effectiveRole !== 'admin') {
      return { success: false, error: 'Unauthorized action.' };
    }
    const result = revokeOrganizationInvitation({
      invitationId,
      invitations: currentOrgInvitations,
    });
    if (!result.success) {
      return { success: false, error: result.error };
    }
    if (isDemoMode) {
      updateActiveDemoSession((s) => ({
        ...s,
        invitations: result.updatedInvitations,
      }));
      return { success: true };
    }
    setInvitationsByOrg((prev) => ({
      ...prev,
      [currentOrgId]: result.updatedInvitations,
    }));
    return { success: true };
  };

  const handleUpdateMemberRole = async (memberId: string, role: OrgRole) => {
    if (effectiveRole !== 'admin') return;
    if (isDemoMode) {
      updateActiveDemoSession((s) => ({
        ...s,
        members: s.members.map((m) =>
          m.uid === memberId || m.id === memberId
            ? { ...m, role, updatedAt: new Date().toISOString() }
            : m
        ),
      }));
      return;
    }
    setMembersByOrg((prev) => ({
      ...prev,
      [currentOrgId]: (prev[currentOrgId] || []).map((m) =>
        m.uid === memberId || m.id === memberId
          ? { ...m, role, updatedAt: new Date().toISOString() }
          : m
      ),
    }));
  };

  const handleToggleMemberStatus = async (
    memberId: string,
    nextStatus: 'Active' | 'Deactivated'
  ) => {
    if (effectiveRole !== 'admin') return;
    if (isDemoMode) {
      updateActiveDemoSession((s) => ({
        ...s,
        members: s.members.map((m) =>
          m.uid === memberId || m.id === memberId
            ? { ...m, status: nextStatus, updatedAt: new Date().toISOString() }
            : m
        ),
      }));
      return;
    }
    setMembersByOrg((prev) => ({
      ...prev,
      [currentOrgId]: (prev[currentOrgId] || []).map((m) =>
        m.uid === memberId || m.id === memberId
          ? { ...m, status: nextStatus, updatedAt: new Date().toISOString() }
          : m
      ),
    }));
  };

  const handleRemoveMember = async (memberId: string) => {
    if (effectiveRole !== 'admin') return;
    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      updateActiveDemoSession((s) => {
        const nextMembers = s.members.filter(
          (m) => m.uid !== memberId && m.id !== memberId
        );
        return {
          ...s,
          members: nextMembers,
          organization: {
            ...s.organization,
            memberCount: nextMembers.length,
            updatedAt: nowIso,
          },
        };
      });
      return;
    }
    const nextOrgMembers = (membersByOrg[currentOrgId] || []).filter(
      (m) => m.uid !== memberId && m.id !== memberId
    );
    setMembersByOrg((prev) => ({
      ...prev,
      [currentOrgId]: nextOrgMembers,
    }));
    setOrganizations((prev) =>
      prev.map((o) =>
        o.organizationId === currentOrgId || o.id === currentOrgId
          ? { ...o, memberCount: nextOrgMembers.length, updatedAt: nowIso }
          : o
      )
    );
  };

  const handleUpdateOrganizationSettings = async (payload: {
    organizationName: string;
    contactPerson: string;
    contactMobile: string;
  }) => {
    if (effectiveRole !== 'admin') return;
    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      updateActiveDemoSession((s) => ({
        ...s,
        organization: {
          ...s.organization,
          organizationName: payload.organizationName,
          name: payload.organizationName,
          contactPerson: payload.contactPerson,
          contactMobile: payload.contactMobile,
          contactPhone: payload.contactMobile,
          updatedAt: nowIso,
        },
      }));
      showToast(
        `Demo workspace settings updated for "${payload.organizationName}".`
      );
      return;
    }
    setOrganizations((prev) =>
      prev.map((o) =>
        o.organizationId === currentOrgId || o.id === currentOrgId
          ? {
              ...o,
              organizationName: payload.organizationName,
              name: payload.organizationName,
              contactPerson: payload.contactPerson,
              contactMobile: payload.contactMobile,
              contactPhone: payload.contactMobile,
              updatedAt: nowIso,
            }
          : o
      )
    );
    showToast(`Organization settings updated for "${payload.organizationName}".`);
  };

  const handleUpdateUserProfileName = async (fullName: string) => {
    const nowIso = new Date().toISOString();
    if (isDemoMode) {
      updateActiveDemoSession((s) => ({
        ...s,
        userProfile: {
          ...s.userProfile,
          fullName,
          displayName: fullName,
          updatedAt: nowIso,
        },
        members: s.members.map((m) =>
          m.uid === s.demoUserUid ? { ...m, name: fullName, updatedAt: nowIso } : m
        ),
      }));
      showToast('Demo profile name updated for this session.');
      return;
    }
    if (!currentUser) return;
    setCurrentUser((prev) =>
      prev ? { ...prev, fullName, displayName: fullName, updatedAt: nowIso } : null
    );
    setMembersByOrg((prev) => ({
      ...prev,
      [currentOrgId]: (prev[currentOrgId] || []).map((m) =>
        m.uid === currentUser.uid
          ? { ...m, name: fullName, updatedAt: nowIso }
          : m
      ),
    }));
    showToast('Your profile name has been updated.');
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F7F6FF] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <DocziMascotLogo size="lg" />
        <p className="font-bold text-sm text-[#74718B]">
          Loading Doczi Smart Document Workspace...
        </p>
      </div>
    );
  }

  const platformCounts = computeActualPlatformCounts(organizations, membersByOrg);

  // Show Direct Mobile Login (< 768px) or Desktop Homepage/Login (>= 768px) when unauthenticated
  if ((!currentUser && !isDemoMode) || inviteParams) {
    if (isMobileViewport) {
      return (
        <MobileDirectLoginView
          organizations={organizations}
          invitationsByOrg={invitationsByOrg}
          initialEmail={prefilledLoginEmail}
          initialInviteParams={inviteParams}
          savedDeviceAccounts={savedDeviceAccounts}
          onRemoveSavedDeviceAccount={handleRemoveSavedDeviceAccount}
          onSignInWithCredentials={handleSignInWithCredentials}
          onRegisterPendingOrganization={handleRegisterPendingOrganization}
          onResendVerificationEmail={handleResendVerificationEmail}
          onConfirmEmailAndActivateOrganization={
            handleConfirmEmailAndActivateOrganization
          }
          onAcceptInvitationNewUser={handleAcceptInvitationNewUser}
          onAcceptInvitationExistingUser={handleAcceptInvitationExistingUser}
          onStartTryMeDemo={handleStartTryMeDemo}
          onClearInviteParams={() => setInviteParams(null)}
        />
      );
    }

    return (
      <AuthLandingView
        organizations={organizations}
        membersByOrg={membersByOrg}
        invitationsByOrg={invitationsByOrg}
        pendingRegistrations={pendingRegistrations}
        organizationCount={platformCounts.organizationCount}
        userCount={platformCounts.userCount}
        reducedMotion={reducedMotion}
        initialInviteParams={inviteParams}
        onStartTryMeDemo={handleStartTryMeDemo}
        onSignInWithCredentials={handleSignInWithCredentials}
        onRegisterPendingOrganization={handleRegisterPendingOrganization}
        onResendVerificationEmail={handleResendVerificationEmail}
        onConfirmEmailAndActivateOrganization={
          handleConfirmEmailAndActivateOrganization
        }
        onAcceptInvitationNewUser={handleAcceptInvitationNewUser}
        onAcceptInvitationExistingUser={handleAcceptInvitationExistingUser}
        onClearInviteParams={() => setInviteParams(null)}
      />
    );
  }

  if (!activeUser) {
    return null;
  }

  // Dedicated Android-Style Mobile App UI (< 768px) — Desktop (>= 768px) remains completely unchanged below
  if (isMobileViewport) {
    const currentFavorites = getFavoriteTemplateIdsFromMap(
      favoritesMap,
      currentOrgId,
      activeUser.uid
    );
    const currentDrafts = getMobileFormDraftsForWorkspace(
      mobileDraftsMap,
      currentOrgId,
      activeUser.uid
    );

    return (
      <>
        <MobileAndroidWorkspace
          activeUser={activeUser}
          currentOrg={currentOrg}
          currentOrgId={currentOrgId}
          effectiveRole={effectiveRole}
          isDemoMode={isDemoMode}
          isTestOrgAccount={isTestOrgAccount}
          demoViewMode={isDemoMode ? demoSession!.viewMode : testViewMode}
          onSwitchTestRoleView={handleSwitchTestRoleView}
          onRequestExitDemo={() => {
            soundManager.play('click');
            setShowExitDemoModal(true);
          }}
          authorizedWorkspaces={authorizedWorkspaces}
          onSelectAuthorizedWorkspace={handleSelectAuthorizedWorkspace}
          templates={currentOrgTemplates}
          documents={currentOrgDocuments}
          members={currentOrgMembers}
          invitations={currentOrgInvitations}
          selectedFillTemplateId={selectedFillTemplateId}
          onSelectFillTemplate={setSelectedFillTemplateId}
          selectedFillTemplateIds={selectedFillTemplateIds}
          onSelectedFillTemplateIdsChange={setSelectedFillTemplateIds}
          generatorValues={generatorValues}
          onGeneratorValuesChange={setGeneratorValues}
          onDocumentGenerated={handleDocumentGenerated}
          studioState={studioState}
          setStudioState={setStudioState}
          onStartUploadNew={handleStartUploadNew}
          onOpenEditTemplate={handleOpenEditTemplate}
          onSaveTemplateConfig={handleSaveTemplateConfig}
          onDeleteTemplate={handleDeleteTemplate}
          onTemplateExtractedInMobile={(payload) => {
            if (isDemoMode && demoSession) {
              const uploadCheck = validateDemoTemplateUpload(
                demoSession,
                payload.fileSize
              );
              if (!uploadCheck.allowed) {
                showToast(uploadCheck.error || 'Demo upload limit reached.');
                return;
              }
            }
            const defaultName = payload.fileName
              .replace(/\.(docx|xlsx)$/i, '')
              .replace(/[_\-]+/g, ' ');
            setStudioState({
              templateId: null,
              name: defaultName,
              description: `Automated ${payload.fileType.toUpperCase()} form with ${payload.extraction.placeholderCount} smart fields.`,
              category: 'General',
              fileName: payload.fileName,
              fileSize: payload.fileSize,
              fileType: payload.fileType,
              fileBase64: payload.fileBase64,
              fields: payload.extraction.fields,
              status: 'draft',
              version: 1,
              justExtracted: true,
            });
            setStudioPreviewValues(
              applyAutomaticDateAndYearDefaults(payload.extraction.fields, {})
            );
          }}
          savingStudio={savingStudio}
          publishingStudio={publishingStudio}
          onSendInvitation={handleSendInvitation}
          onResendInvitation={handleResendInvitation}
          onRevokeInvitation={handleRevokeInvitation}
          onUpdateMemberRole={handleUpdateMemberRole}
          onToggleMemberStatus={handleToggleMemberStatus}
          onRemoveMember={handleRemoveMember}
          onOpenAcceptInvitationFlow={(params) => {
            if (isDemoMode) {
              showToast(
                'Email invitations are disabled in Demo Mode. Create an organization account to invite real team members.'
              );
              return;
            }
            soundManager.play('click');
            setCurrentUser(null);
            setInviteParams(params);
          }}
          onUpdateOrganizationSettings={handleUpdateOrganizationSettings}
          savedDeviceAccounts={savedDeviceAccounts}
          onSwitchToSavedAccount={handleMobileSwitchToSavedAccount}
          onAddAnotherAccount={handleMobileAddAnotherAccount}
          onRemoveSavedDeviceAccount={handleRemoveSavedDeviceAccount}
          onSignOut={handleSignOut}
          favoriteTemplateIds={currentFavorites}
          onToggleFavoriteTemplate={handleToggleFavoriteTemplate}
          workspaceDrafts={currentDrafts}
          onSaveMobileDraft={handleSaveMobileDraft}
          onDeleteMobileDraft={handleDeleteMobileDraft}
          soundEnabled={soundEnabled}
          soundVolume={soundVolume}
          onToggleSound={() => soundManager.setEnabled(!soundEnabled)}
          onVolumeChange={(v) => soundManager.setVolume(v)}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={() => {
            const next = !reducedMotion;
            setReducedMotion(next);
            setReducedMotionPreference(next);
          }}
          toastBanner={toastBanner}
          onDismissToast={() => setToastBanner(null)}
        />

        {showExitDemoModal && (
          <div
            data-testid="exit-demo-confirmation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-demo-dialog-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1D1645]/60 backdrop-blur-xs"
          >
            <div className="w-full max-w-md rounded-3xl bg-white border border-[#1D1645]/12 p-6 shadow-xl space-y-4">
              <h3
                id="exit-demo-dialog-title"
                className="text-lg font-extrabold text-[#1D1645]"
              >
                Exit Demo?
              </h3>
              <p
                data-testid="exit-demo-confirmation-message"
                className="text-sm text-[#6B6785]"
              >
                Exit Demo? All changes made during this session will be cleared.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  data-testid="exit-demo-cancel-button"
                  onClick={() => setShowExitDemoModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#1D1645]/15 text-xs font-extrabold text-[#1D1645] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="exit-demo-confirm-button"
                  onClick={handleConfirmExitDemo}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  Exit and Clear Data
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Multi-Organization Login Selector (Sections 2 & 8)
  if (!isDemoMode && choosingOrganization && authorizedWorkspaces.length > 1) {
    return (
      <ChooseOrganizationView
        userEmail={activeUser.email}
        authorizedWorkspaces={authorizedWorkspaces}
        onSelectWorkspace={handleSelectAuthorizedWorkspace}
        onSignOut={handleSignOut}
        reducedMotion={reducedMotion}
      />
    );
  }

  // Navigation items strictly tailored to the two roles (Sections 4 & 9)
  const navItems: {
    id: NavTab;
    label: string;
    description: string;
    icon: React.ReactNode;
    iconBg: string;
  }[] =
    effectiveRole === 'admin'
      ? [
          {
            id: 'templates',
            label: 'My Templates & Vault',
            description:
              'Upload Word and Excel templates, configure smart forms, organize folders, and manage publishing or bulk actions.',
            icon: <FolderKanban className="w-4 h-4 text-[#7048F8]" />,
            iconBg: 'bg-[#7048F8]/12',
          },
          {
            id: 'create_doc',
            label: 'Create Document',
            description:
              'Fill a published smart form and generate your finished file.',
            icon: <FilePlus2 className="w-4 h-4 text-[#148F6C]" />,
            iconBg: 'bg-[#28CFA1]/15',
          },
          {
            id: 'history',
            label: 'Document History',
            description:
              'Review and download completed documents across your organization.',
            icon: <History className="w-4 h-4 text-[#B27B16]" />,
            iconBg: 'bg-[#FFCA55]/20',
          },
          {
            id: 'team',
            label: 'Team Members',
            description:
              'Invite administrators and users to your organization workspace.',
            icon: <Users className="w-4 h-4 text-[#FF648A]" />,
            iconBg: 'bg-[#FF648A]/12',
          },
          {
            id: 'settings',
            label: 'Organization Settings',
            description:
              'Edit organization profile, contact details, and workspace preferences.',
            icon: <Settings className="w-4 h-4 text-[#397BFF]" />,
            iconBg: 'bg-[#397BFF]/12',
          },
        ]
      : [
          {
            id: 'create_doc',
            label: 'Create Document',
            description:
              'Fill a published smart form and generate your finished file.',
            icon: <FilePlus2 className="w-4 h-4 text-[#148F6C]" />,
            iconBg: 'bg-[#28CFA1]/15',
          },
          {
            id: 'history',
            label: 'My Documents',
            description: 'Download and review documents you have generated.',
            icon: <History className="w-4 h-4 text-[#397BFF]" />,
            iconBg: 'bg-[#397BFF]/12',
          },
          {
            id: 'profile',
            label: 'Profile',
            description:
              'View your organization membership and personal preferences.',
            icon: <User className="w-4 h-4 text-[#7048F8]" />,
            iconBg: 'bg-[#7048F8]/12',
          },
        ];

  const activeNavObj =
    navItems.find(
      (n) => n.id === (activeTab === 'studio' ? 'templates' : activeTab)
    ) || navItems[0];

  const userInitials = (activeUser.fullName || activeUser.displayName || 'D')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F7F6FF] text-[#1D1645]">
      {/* Modern Redesigned Sidebar */}
      <aside className="w-full lg:w-68 bg-white border-b lg:border-b-0 lg:border-r border-[#1D1645]/8 flex flex-col justify-between shrink-0">
        <div className="p-5 space-y-6">
          {/* Compact Doczi Logo + Mobile Menu Toggle */}
          <div className="flex items-center justify-between">
            <DocziHeaderWordmark
              onClick={() =>
                setActiveTab(
                  effectiveRole === 'admin' ? 'templates' : 'create_doc'
                )
              }
            />

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl border border-[#1D1645]/12 text-[#1D1645]"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Organization Context, Multi-Org Switcher & Test Role Switcher */}
          <div
            className={`${
              mobileMenuOpen ? 'block' : 'hidden'
            } lg:block rounded-2xl bg-[#F7F6FF] border border-[#7048F8]/15 p-3.5 space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#1D1645] truncate">
                {currentOrg?.organizationName ||
                  currentOrg?.name ||
                  'Doczi Test Workspace'}
              </span>
              <span className="text-[11px] font-semibold text-[#7048F8] shrink-0">
                {effectiveRole === 'admin' ? 'Admin' : 'User'}
              </span>
            </div>

            {/* Multi-Organization Workspace Switcher (Section 8) */}
            {!isDemoMode && authorizedWorkspaces.length > 1 && (
              <div className="pt-2 border-t border-[#1D1645]/8 space-y-1">
                <label
                  htmlFor="workspace-org-switcher"
                  className="block text-[10px] font-bold text-[#74718B]"
                >
                  Switch Organization ({authorizedWorkspaces.length})
                </label>
                <select
                  id="workspace-org-switcher"
                  value={currentOrgId}
                  onChange={(e) => {
                    const found = authorizedWorkspaces.find(
                      (w) => w.organization.organizationId === e.target.value
                    );
                    if (found) {
                      handleSelectAuthorizedWorkspace(found);
                    }
                  }}
                  className="w-full rounded-xl border border-[#1D1645]/12 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1D1645]"
                >
                  {authorizedWorkspaces.map((w) => (
                    <option
                      key={w.organization.organizationId}
                      value={w.organization.organizationId}
                    >
                      {w.organization.organizationName} (
                      {normalizeOrgRole(w.membership.role) === 'admin'
                        ? 'Admin'
                        : 'User'}
                      )
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Demo View Mode Switcher in Sidebar (Admin View | User View) */}
            {(isDemoMode || isTestOrgAccount) && (
              <div className="pt-2 border-t border-[#1D1645]/8 space-y-1.5">
                <div className="text-[10px] font-bold text-[#74718B]">
                  {isDemoMode ? 'Demo Workspace View' : 'Test Account View Mode'}
                </div>
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#1D1645]/10"
                  role="group"
                  aria-label="Demo View Switcher"
                >
                  <button
                    type="button"
                    data-testid="sidebar-demo-admin-view-btn"
                    onClick={() => handleSwitchTestRoleView('admin')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      (isDemoMode ? demoSession?.viewMode : testViewMode) === 'admin'
                        ? 'bg-[#7048F8] text-white shadow-2xs'
                        : 'text-[#74718B] hover:text-[#1D1645]'
                    }`}
                  >
                    Admin View
                  </button>
                  <button
                    type="button"
                    data-testid="sidebar-demo-user-view-btn"
                    onClick={() => handleSwitchTestRoleView('user')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      (isDemoMode ? demoSession?.viewMode : testViewMode) === 'user'
                        ? 'bg-[#28CFA1] text-[#0D3B2E] shadow-2xs'
                        : 'text-[#74718B] hover:text-[#1D1645]'
                    }`}
                  >
                    User View
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Navigation Items */}
          <nav
            aria-label="Workspace Navigation"
            className={`${
              mobileMenuOpen ? 'block' : 'hidden'
            } lg:block space-y-1.5`}
          >
            {navItems.map((item) => {
              const active =
                activeTab === item.id ||
                (activeTab === 'studio' && item.id === 'templates');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundManager.play('click');
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#7048F8]/12 text-[#7048F8] shadow-2xs'
                      : 'text-[#74718B] hover:bg-[#F7F6FF] hover:text-[#1D1645]'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-white shadow-2xs' : item.iconBg
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {effectiveRole === 'user' && (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-bold text-[#74718B] hover:bg-rose-50 hover:text-rose-600 transition-all cursor-pointer"
              >
                <span className="w-8 h-8 rounded-xl bg-rose-50 flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4 text-rose-600" />
                </span>
                <span className="truncate">
                  {isDemoMode ? 'Exit Demo' : 'Logout'}
                </span>
              </button>
            )}
          </nav>
        </div>

        {/* Account Menu at Bottom of Sidebar */}
        <div
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block p-5 border-t border-[#1D1645]/8 space-y-3`}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7048F8] to-[#397BFF] text-white font-bold text-xs flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#1D1645] truncate">
                {activeUser.fullName || activeUser.displayName}
              </div>
              <div className="text-[11px] text-[#74718B] truncate">
                {isDemoMode ? 'Isolated Temporary Demo Session' : activeUser.email}
              </div>
            </div>
          </div>

          {!isDemoMode && authorizedWorkspaces.length > 1 && (
            <button
              type="button"
              onClick={() => setChoosingOrganization(true)}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#F7F6FF] border border-[#7048F8]/20 text-xs font-bold text-[#7048F8] hover:bg-[#7048F8]/10 transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Choose Organization</span>
            </button>
          )}

          <button
            type="button"
            data-testid="sidebar-exit-or-signout-button"
            onClick={handleSignOut}
            className={`w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
              isDemoMode
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-[#1D1645]/12 text-[#1D1645] hover:bg-[#F7F6FF]'
            }`}
          >
            <LogOut
              className={`w-3.5 h-3.5 ${
                isDemoMode ? 'text-rose-600' : 'text-[#74718B]'
              }`}
            />
            <span>{isDemoMode ? 'Exit Demo' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Section 3 & 4: Prominent Welcome to Doczi Demo Banner with Admin View | User View & Exit Demo */}
        {isDemoMode && demoSession && (
          <div
            data-testid="doczi-demo-workspace-banner"
            className="bg-gradient-to-r from-[#1D1645] via-[#2C1F68] to-[#1D1645] text-white px-6 lg:px-8 py-3.5 border-b border-white/15"
          >
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3">
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF548E] via-[#FF7A45] to-[#7048F8] flex items-center justify-center text-base shadow-sm shrink-0"
                >
                  🚀
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      data-testid="demo-welcome-heading"
                      className="text-sm sm:text-base font-extrabold tracking-tight text-white"
                    >
                      Welcome to Doczi Demo!
                    </h2>
                    <span className="text-[11px] font-bold text-[#28CFA1] bg-[#28CFA1]/15 border border-[#28CFA1]/30 px-2 py-0.5 rounded-md">
                      Temporary Session · Isolated Data
                    </span>
                  </div>
                  <p
                    data-testid="demo-welcome-subtitle"
                    className="text-xs text-white/80 mt-0.5"
                  >
                    Explore all the features of Doczi before creating your organization.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Admin View | User View Toggle */}
                <div
                  className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15"
                  role="group"
                  aria-label="Demo Workspace View Switcher"
                >
                  <button
                    type="button"
                    data-testid="demo-banner-admin-view-btn"
                    onClick={() => handleSwitchTestRoleView('admin')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      demoSession.viewMode === 'admin'
                        ? 'bg-[#7048F8] text-white shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    Admin View
                  </button>
                  <span
                    className="text-white/30 px-1 text-xs select-none"
                    aria-hidden="true"
                  >
                    |
                  </span>
                  <button
                    type="button"
                    data-testid="demo-banner-user-view-btn"
                    onClick={() => handleSwitchTestRoleView('user')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      demoSession.viewMode === 'user'
                        ? 'bg-[#28CFA1] text-[#0D3B2E] shadow-xs'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    User View
                  </button>
                </div>

                {/* Exit Demo Button */}
                <button
                  type="button"
                  data-testid="exit-demo-button"
                  onClick={() => {
                    soundManager.play('click');
                    setShowExitDemoModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit Demo</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Workspace Header */}
        <header className="bg-white/90 backdrop-blur-md border-b border-[#1D1645]/8 px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-20">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#74718B]">
              <span>
                {currentOrg?.organizationName || currentOrg?.name || 'Doczi'}
              </span>
              <span aria-hidden="true">/</span>
              <span className="text-[#7048F8] font-bold">
                {activeNavObj.label}
              </span>
            </div>
            <p className="text-xs text-[#74718B] hidden sm:block mt-0.5">
              {activeNavObj.description}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Actual Organization & User Counts Badge (Starts from 0) */}
            <div
              className="hidden md:inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#F7F6FF] border border-[#7048F8]/15 text-xs font-semibold text-[#1D1645] tabular-nums"
              aria-label="Actual Organization and User Counts"
            >
              <span>
                Organizations:{' '}
                <strong
                  data-testid="header-organization-count"
                  className="font-extrabold font-mono text-[#7048F8]"
                >
                  {platformCounts.organizationCount}
                </strong>
              </span>
              <span className="text-[#1D1645]/20" aria-hidden="true">
                ·
              </span>
              <span>
                Users:{' '}
                <strong
                  data-testid="header-user-count"
                  className="font-extrabold font-mono text-[#397BFF]"
                >
                  {platformCounts.userCount}
                </strong>
              </span>
            </div>

            {/* Sound On / Off Toggle */}
            <button
              type="button"
              onClick={() => soundManager.setEnabled(!soundEnabled)}
              aria-label={
                soundEnabled
                  ? 'Sound: On (Click to mute)'
                  : 'Sound: Off (Click to enable)'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                soundEnabled
                  ? 'bg-[#FFCA55]/25 border-[#FFCA55] text-[#1D1645]'
                  : 'bg-[#F7F6FF] border-[#1D1645]/10 text-[#74718B] hover:text-[#1D1645]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#7048F8]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>Sound: {soundEnabled ? 'On' : 'Off'}</span>
            </button>

            {/* User Avatar Badge */}
            <div
              className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#1D1645]/10"
              title={`${activeUser.fullName || activeUser.displayName} (${
                activeUser.email
              })`}
            >
              <div className="w-8 h-8 rounded-xl bg-[#7048F8]/12 text-[#7048F8] font-bold text-xs flex items-center justify-center">
                {userInitials}
              </div>
            </div>
          </div>
        </header>

        {/* Friendly Toast Notification */}
        {toastBanner && (
          <div className="mx-6 lg:mx-8 mt-4 rounded-2xl bg-[#28CFA1]/15 border border-[#28CFA1]/50 px-4 py-3 text-xs font-bold text-[#0F523F] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{toastBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastBanner(null)}
              aria-label="Dismiss notification"
              className="p-1 hover:bg-[#28CFA1]/25 rounded-lg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active View Content */}
        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {!workspaceAccessCheck.allowed ? (
            <div className="rounded-3xl bg-white border border-rose-200 p-10 text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h2 className="font-extrabold text-xl text-[#1D1645]">
                Workspace Access Restricted
              </h2>
              <p className="text-xs text-[#74718B] max-w-md mx-auto">
                {workspaceAccessCheck.error}
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'templates' && effectiveRole === 'admin' && (
                <TemplateVaultView
                  organizationName={
                    currentOrg?.organizationName || currentOrg?.name || 'Doczi'
                  }
                  templates={currentOrgTemplates}
                  onUploadNew={handleStartUploadNew}
                  onOpenInStudio={handleOpenEditTemplate}
                  onOpenFillTemplate={(tmpl) => {
                    soundManager.play('click');
                    setSelectedFillTemplateId(tmpl.id);
                    setActiveTab('create_doc');
                  }}
                  onRenameTemplate={handleRenameTemplate}
                  onChangeTemplateStatus={handleChangeTemplateStatus}
                  onUpdateTemplateCategory={handleUpdateTemplateCategory}
                  onUpdateTemplatesStatus={handleBulkUpdateTemplatesStatus}
                  onDuplicateTemplate={handleDuplicateTemplate}
                  onDeleteTemplates={handleBulkDeleteTemplates}
                  reducedMotion={reducedMotion}
                />
              )}

              {activeTab === 'studio' && effectiveRole === 'admin' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-[#1D1645]">
                        {studioState
                          ? `Smart Form Studio · ${studioState.name}`
                          : 'Upload Word or Excel Template'}
                      </h2>
                      <p className="text-sm text-[#74718B] mt-0.5">
                        {studioState
                          ? 'Customize display labels inline, pick field types beside each input, link related dropdowns, or preview the clean user form.'
                          : 'Upload any .docx or .xlsx file containing {{placeholders}} to automatically generate your smart form.'}
                      </p>
                    </div>

                    <PlayfulButton
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab('templates')}
                      reducedMotion={reducedMotion}
                    >
                      Back to My Templates
                    </PlayfulButton>
                  </div>

                  {!studioState ? (
                    <TemplateUploader
                      reducedMotion={reducedMotion}
                      onTemplateExtracted={(payload) => {
                        if (isDemoMode && demoSession) {
                          const uploadCheck = validateDemoTemplateUpload(
                            demoSession,
                            payload.fileSize
                          );
                          if (!uploadCheck.allowed) {
                            showToast(
                              uploadCheck.error || 'Demo upload limit reached.'
                            );
                            return;
                          }
                        }
                        const defaultName = payload.fileName
                          .replace(/\.(docx|xlsx)$/i, '')
                          .replace(/[_\-]+/g, ' ');
                        setStudioState({
                          templateId: null,
                          name: defaultName,
                          description: `Automated ${payload.fileType.toUpperCase()} form with ${payload.extraction.placeholderCount} smart fields.`,
                          category: 'General',
                          fileName: payload.fileName,
                          fileSize: payload.fileSize,
                          fileType: payload.fileType,
                          fileBase64: payload.fileBase64,
                          fields: payload.extraction.fields,
                          status: 'draft',
                          version: 1,
                          justExtracted: true,
                        });
                        setStudioPreviewValues(
                          applyAutomaticDateAndYearDefaults(
                            payload.extraction.fields,
                            {}
                          )
                        );
                      }}
                    />
                  ) : (
                    <TemplateFormStudio
                      templateName={studioState.name}
                      onTemplateNameChange={(name) =>
                        setStudioState((prev) =>
                          prev ? { ...prev, name } : null
                        )
                      }
                      templateDescription={studioState.description}
                      onTemplateDescriptionChange={(description) =>
                        setStudioState((prev) =>
                          prev ? { ...prev, description } : null
                        )
                      }
                      fileName={studioState.fileName}
                      fileSize={studioState.fileSize}
                      fileType={studioState.fileType}
                      fields={studioState.fields}
                      onFieldsChange={(fields) =>
                        setStudioState((prev) =>
                          prev ? { ...prev, fields } : null
                        )
                      }
                      previewValues={studioPreviewValues}
                      onPreviewValuesChange={setStudioPreviewValues}
                      onSaveDraft={() => handleSaveTemplateConfig(false)}
                      onPublishTemplate={() => handleSaveTemplateConfig(true)}
                      onReplaceFile={() => setStudioState(null)}
                      saving={savingStudio}
                      publishing={publishingStudio}
                      reducedMotion={reducedMotion}
                      justExtractedBanner={studioState.justExtracted}
                    />
                  )}
                </div>
              )}

              {activeTab === 'create_doc' && (
                <DocumentGeneratorView
                  templates={currentOrgTemplates}
                  selectedTemplateId={selectedFillTemplateId}
                  onSelectTemplate={setSelectedFillTemplateId}
                  selectedTemplateIds={selectedFillTemplateIds}
                  onSelectedTemplateIdsChange={setSelectedFillTemplateIds}
                  onDocumentGenerated={handleDocumentGenerated}
                  currentUser={{
                    uid: activeUser.uid,
                    displayName:
                      activeUser.fullName || activeUser.displayName,
                    email: activeUser.email,
                    organizationId: currentOrgId,
                  }}
                  values={generatorValues}
                  onValuesChange={setGeneratorValues}
                  reducedMotion={reducedMotion}
                />
              )}

              {activeTab === 'history' && (
                <DocumentHistoryView
                  documents={currentOrgDocuments}
                  isAdminView={effectiveRole === 'admin'}
                  currentUserUid={activeUser.uid}
                  reducedMotion={reducedMotion}
                />
              )}

              {activeTab === 'team' && effectiveRole === 'admin' && currentOrg && (
                <TeamMembersView
                  organization={currentOrg}
                  members={currentOrgMembers}
                  invitations={currentOrgInvitations}
                  onSendInvitation={handleSendInvitation}
                  onResendInvitation={handleResendInvitation}
                  onRevokeInvitation={handleRevokeInvitation}
                  onUpdateMemberRole={handleUpdateMemberRole}
                  onToggleMemberStatus={handleToggleMemberStatus}
                  onRemoveMember={handleRemoveMember}
                  onOpenAcceptInvitationFlow={(params) => {
                    if (isDemoMode) {
                      showToast(
                        'Email invitations are disabled in Demo Mode. Create an organization account to invite real team members.'
                      );
                      return;
                    }
                    soundManager.play('click');
                    setCurrentUser(null);
                    setInviteParams(params);
                  }}
                  reducedMotion={reducedMotion}
                />
              )}

              {activeTab === 'settings' &&
                effectiveRole === 'admin' &&
                currentOrg && (
                  <OrganizationSettingsView
                    organization={currentOrg}
                    onUpdateOrganizationSettings={
                      handleUpdateOrganizationSettings
                    }
                    soundEnabled={soundEnabled}
                    soundVolume={soundVolume}
                    onToggleSound={() => soundManager.setEnabled(!soundEnabled)}
                    onVolumeChange={(v) => soundManager.setVolume(v)}
                    reducedMotion={reducedMotion}
                    onToggleReducedMotion={() => {
                      const next = !reducedMotion;
                      setReducedMotion(next);
                      setReducedMotionPreference(next);
                    }}
                  />
                )}

              {activeTab === 'profile' && currentOrg && (
                <UserProfileView
                  user={activeUser}
                  organization={currentOrg}
                  membership={currentMembership}
                  onUpdateProfileName={handleUpdateUserProfileName}
                  soundEnabled={soundEnabled}
                  onToggleSound={() => soundManager.setEnabled(!soundEnabled)}
                  reducedMotion={reducedMotion}
                  onToggleReducedMotion={() => {
                    const next = !reducedMotion;
                    setReducedMotion(next);
                    setReducedMotionPreference(next);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Section 4 & 7: Exit Demo Confirmation Dialog */}
      {showExitDemoModal && (
        <div
          data-testid="exit-demo-confirmation-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-demo-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1D1645]/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-[#1D1645]/12 p-6 sm:p-7 shadow-[0_24px_64px_-16px_rgba(29,22,69,0.35)] space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="exit-demo-dialog-title"
                  className="text-lg font-extrabold text-[#1D1645]"
                >
                  Exit Demo?
                </h3>
                <p
                  data-testid="exit-demo-confirmation-message"
                  className="text-sm font-medium text-[#6B6785] leading-relaxed"
                >
                  Exit Demo? All changes made during this session will be cleared.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F7F6FF] border border-[#7048F8]/15 p-3.5 text-xs text-[#6B6785] space-y-1">
              <div className="font-bold text-[#1D1645]">
                Temporary Demo Session Reset
              </div>
              <p>
                Uploaded templates, form configurations, dropdown links, and generated documents created in this demo workspace will be permanently deleted. Clicking{' '}
                <strong className="text-[#1D1645]">🚀 Try Me</strong> again will start a fresh demo session.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                data-testid="exit-demo-cancel-button"
                onClick={() => setShowExitDemoModal(false)}
                className="px-4 py-2.5 rounded-xl border border-[#1D1645]/15 bg-white text-xs font-extrabold text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="exit-demo-confirm-button"
                onClick={handleConfirmExitDemo}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
              >
                Exit and Clear Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

