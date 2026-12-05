import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  FileText,
  Hash,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Menu,
  Phone,
  Play,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Type,
  Upload,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import type {
  OrganizationInvitationRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  PendingOrganizationRegistration,
} from '../types/doczi.ts';
import {
  DocziBannerMascot,
  DocziHeaderWordmark,
  DocziMascotLogo,
  HeroWorkflowIllustration,
} from './DocziBrand.tsx';
import { PlayfulButton } from './PlayfulUI.tsx';
import { soundManager } from '../utils/soundManager.ts';
import {
  type CreateOrganizationFormInput,
  isValidEmailAddress,
  normalizeCanonicalEmail,
  validateInvitationForAcceptance,
} from '../utils/authOrganizationEngine.ts';
import { findAuthVerifierByEmail } from '../utils/workspaceStore.ts';

export type AuthScreenMode =
  | 'signin'
  | 'reset'
  | 'create_org'
  | 'verify_org_email'
  | 'accept_invite';

interface AuthLandingViewProps {
  organizations: OrganizationRecord[];
  membersByOrg: Record<string, OrganizationMemberRecord[]>;
  invitationsByOrg: Record<string, OrganizationInvitationRecord[]>;
  pendingRegistrations: PendingOrganizationRegistration[];
  organizationCount?: number;
  userCount?: number;
  reducedMotion?: boolean;
  initialInviteParams?: {
    rawToken: string;
    orgId: string;
    invitationId: string;
  } | null;
  onSignInWithCredentials: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string; pendingRegistration?: PendingOrganizationRegistration }>;
  onRegisterPendingOrganization: (
    input: CreateOrganizationFormInput
  ) => Promise<{
    success: boolean;
    error?: string;
    registration?: PendingOrganizationRegistration;
  }>;
  onResendVerificationEmail: (
    registrationId: string
  ) => Promise<{
    success: boolean;
    error?: string;
    updatedRegistration?: PendingOrganizationRegistration;
  }>;
  onConfirmEmailAndActivateOrganization: (
    registrationId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onAcceptInvitationNewUser: (params: {
    rawToken: string;
    orgId: string;
    invitationId: string;
    fullName: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onAcceptInvitationExistingUser: (params: {
    rawToken: string;
    orgId: string;
    invitationId: string;
    email: string;
    password: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onStartTryMeDemo: () => Promise<void> | void;
  onClearInviteParams?: () => void;
}

export const AuthLandingView: React.FC<AuthLandingViewProps> = ({
  organizations,
  invitationsByOrg,
  pendingRegistrations,
  organizationCount = 0,
  userCount = 0,
  reducedMotion = false,
  initialInviteParams = null,
  onSignInWithCredentials,
  onRegisterPendingOrganization,
  onResendVerificationEmail,
  onConfirmEmailAndActivateOrganization,
  onAcceptInvitationNewUser,
  onAcceptInvitationExistingUser,
  onStartTryMeDemo,
  onClearInviteParams,
}) => {
  const [showAuthScreen, setShowAuthScreen] = useState<boolean>(
    Boolean(initialInviteParams)
  );
  const [authMode, setAuthMode] = useState<AuthScreenMode>(
    initialInviteParams ? 'accept_invite' : 'signin'
  );

  // Common Login & Reset state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Create Organization state (Section 3)
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [orgConfirmPassword, setOrgConfirmPassword] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactMobile, setContactMobile] = useState('');
  const [activePendingReg, setActivePendingReg] =
    useState<PendingOrganizationRegistration | null>(null);

  // Invitation Acceptance state (Section 8)
  const [inviteFullName, setInviteFullName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [inviteExistingMode, setInviteExistingMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Homepage interactive states
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [ctaHovered, setCtaHovered] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => soundManager.isEnabled());

  useEffect(() => {
    return soundManager.subscribe(() => {
      setSoundEnabled(soundManager.isEnabled());
    });
  }, []);

  // Automatically open invitation acceptance screen when initialInviteParams arrive
  useEffect(() => {
    if (initialInviteParams) {
      const orgInvites = invitationsByOrg[initialInviteParams.orgId] || [];
      const foundInvite = orgInvites.find(
        (i) => i.invitationId === initialInviteParams.invitationId
      );
      if (foundInvite) {
        const existingVerifier = findAuthVerifierByEmail(foundInvite.invitedEmail);
        setInviteExistingMode(Boolean(existingVerifier));
      }
      setErrorMessage(null);
      setInfoMessage(null);
      setAuthMode('accept_invite');
      setShowAuthScreen(true);
    }
  }, [initialInviteParams, invitationsByOrg]);

  const toggleSound = () => {
    const next = !soundEnabled;
    soundManager.setEnabled(next);
    setSoundEnabled(next);
  };

  const openAuthScreen = (initialMode: AuthScreenMode = 'signin') => {
    soundManager.play('click');
    setAuthMode(initialMode);
    setErrorMessage(null);
    setInfoMessage(null);
    setMobileNavOpen(false);
    setShowAuthScreen(true);
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const scrollToSection = (sectionId: string) => {
    soundManager.play('click');
    setMobileNavOpen(false);
    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  /* ==========================================================================
   * 1. COMMON SIGN IN & FORGOT PASSWORD HANDLER (Sections 2 & 10)
   * ======================================================================== */
  const handleSignInOrResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanEmail = normalizeCanonicalEmail(email);
    if (!isValidEmailAddress(cleanEmail)) {
      soundManager.play('error');
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (authMode === 'reset') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
      } catch {
        // Section 10: Always show uniform privacy-preserving message
      } finally {
        soundManager.play('saveSuccess');
        setInfoMessage(
          'If an account exists for this email, password reset instructions will be sent.'
        );
        setLoading(false);
      }
      return;
    }

    if (!password) {
      soundManager.play('error');
      setErrorMessage('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await onSignInWithCredentials(cleanEmail, password);
      if (!res.success) {
        soundManager.play('error');
        if (res.pendingRegistration) {
          setActivePendingReg(res.pendingRegistration);
          setAuthMode('verify_org_email');
          setErrorMessage(res.error || null);
        } else {
          setErrorMessage(
            res.error || 'Invalid email or password. Please verify your credentials.'
          );
        }
      } else {
        soundManager.play('uploadSuccess');
      }
    } finally {
      setLoading(false);
    }
  };

  /* ==========================================================================
   * 2. CREATE ORGANIZATION & EMAIL VERIFICATION HANDLERS (Section 3)
   * ======================================================================== */
  const handleCreateOrgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    setLoading(true);
    try {
      const res = await onRegisterPendingOrganization({
        organizationName: orgName,
        organizationEmail: orgEmail,
        password: orgPassword,
        confirmPassword: orgConfirmPassword,
        contactPerson,
        contactMobile,
      });

      if (!res.success || !res.registration) {
        soundManager.play('error');
        setErrorMessage(
          res.error || 'Could not register organization. Please check all fields.'
        );
        return;
      }

      soundManager.play('saveSuccess');
      setActivePendingReg(res.registration);
      setAuthMode('verify_org_email');
      setInfoMessage(
        res.registration.verificationStatusNote ||
          `Verification email sent to ${res.registration.registeredEmail}. Please check your inbox and Spam/Junk folder.`
      );
    } finally {
      setLoading(false);
    }
  };

  // Auto-detect when the user clicks the Firebase email verification link in another tab
  useEffect(() => {
    if (authMode !== 'verify_org_email' || !activePendingReg || loading) return;
    let active = true;
    const intervalId = window.setInterval(async () => {
      if (!active || !auth.currentUser) return;
      try {
        await auth.currentUser.reload();
        if (
          active &&
          auth.currentUser &&
          auth.currentUser.emailVerified &&
          normalizeCanonicalEmail(auth.currentUser.email || '') ===
            normalizeCanonicalEmail(activePendingReg.registeredEmail)
        ) {
          window.clearInterval(intervalId);
          setLoading(true);
          try {
            const res = await onConfirmEmailAndActivateOrganization(
              activePendingReg.registrationId
            );
            if (res.success) {
              soundManager.play('publishSuccess');
            }
          } finally {
            if (active) setLoading(false);
          }
        }
      } catch {
        // Ignore transient network errors during background poll
      }
    }, 4000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [authMode, activePendingReg, loading, onConfirmEmailAndActivateOrganization]);

  const handleResendVerification = async () => {
    if (!activePendingReg) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const res = await onResendVerificationEmail(activePendingReg.registrationId);
      if (!res.success) {
        soundManager.play('error');
        setErrorMessage(
          res.error || 'Please wait before resending the verification email.'
        );
        return;
      }
      if (res.updatedRegistration) {
        setActivePendingReg(res.updatedRegistration);
      }
      soundManager.play('saveSuccess');
      setInfoMessage(
        res.updatedRegistration?.verificationStatusNote ||
          `A fresh verification email has been sent to ${activePendingReg.registeredEmail}. Check Inbox and Spam/Junk.`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndActivateWorkspace = async () => {
    if (!activePendingReg) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const res = await onConfirmEmailAndActivateOrganization(
        activePendingReg.registrationId
      );
      if (!res.success) {
        soundManager.play('error');
        setErrorMessage(
          res.error || 'Unable to verify email and activate workspace.'
        );
        return;
      }
      soundManager.play('publishSuccess');
    } finally {
      setLoading(false);
    }
  };

  /* ==========================================================================
   * 3. EMPLOYEE INVITATION ACCEPTANCE HANDLER (Section 8)
   * ======================================================================== */
  const handleAcceptInvitationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!initialInviteParams) return;
    setErrorMessage(null);
    setInfoMessage(null);

    const orgInvites = invitationsByOrg[initialInviteParams.orgId] || [];
    const targetInvite = orgInvites.find(
      (i) => i.invitationId === initialInviteParams.invitationId
    );
    if (!targetInvite) {
      setErrorMessage('Invitation not found.');
      return;
    }

    setLoading(true);
    try {
      if (inviteExistingMode) {
        const res = await onAcceptInvitationExistingUser({
          rawToken: initialInviteParams.rawToken,
          orgId: initialInviteParams.orgId,
          invitationId: initialInviteParams.invitationId,
          email: targetInvite.invitedEmail,
          password: invitePassword,
        });
        if (!res.success) {
          soundManager.play('error');
          setErrorMessage(
            res.error || 'Unable to sign in and accept invitation.'
          );
          return;
        }
        soundManager.play('publishSuccess');
      } else {
        const res = await onAcceptInvitationNewUser({
          rawToken: initialInviteParams.rawToken,
          orgId: initialInviteParams.orgId,
          invitationId: initialInviteParams.invitationId,
          fullName: inviteFullName,
          password: invitePassword,
          confirmPassword: inviteConfirmPassword,
        });
        if (!res.success) {
          soundManager.play('error');
          setErrorMessage(
            res.error || 'Unable to create account and accept invitation.'
          );
          return;
        }
        soundManager.play('publishSuccess');
      }
    } finally {
      setLoading(false);
    }
  };

  /* ==========================================================================
   * DEDICATED AUTHENTICATION, REGISTRATION & INVITATION SCREENS
   * ======================================================================== */
  if (showAuthScreen) {
    // Resolve invitation details if in accept_invite mode
    const inviteOrg = initialInviteParams
      ? organizations.find(
          (o) =>
            o.organizationId === initialInviteParams.orgId ||
            o.id === initialInviteParams.orgId
        )
      : undefined;
    const inviteRecord = initialInviteParams
      ? (invitationsByOrg[initialInviteParams.orgId] || []).find(
          (i) => i.invitationId === initialInviteParams.invitationId
        )
      : undefined;
    const inviteValidation =
      authMode === 'accept_invite' && initialInviteParams
        ? validateInvitationForAcceptance({
            rawToken: initialInviteParams.rawToken,
            invitation: inviteRecord,
            organization: inviteOrg,
          })
        : null;

    return (
      <div className="min-h-screen bg-[#F7F6FF] text-[#1D1645] flex flex-col justify-between relative overflow-hidden">
        {/* Soft Ambient Background Glows */}
        <div
          className="pointer-events-none absolute -top-24 left-1/3 w-96 h-96 rounded-full bg-[#7655F6]/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-1/4 w-96 h-96 rounded-full bg-[#397BFF]/15 blur-3xl"
          aria-hidden="true"
        />

        {/* Minimal Top Header */}
        <header className="relative z-10 max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between">
          <DocziHeaderWordmark
            onClick={() => {
              onClearInviteParams?.();
              setShowAuthScreen(false);
            }}
          />
          <button
            type="button"
            onClick={() => {
              soundManager.play('click');
              onClearInviteParams?.();
              setShowAuthScreen(false);
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#74718B] hover:text-[#1D1645] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
        </header>

        {/* Centered Floating White Authentication Card */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-8">
          <div className="w-full max-w-md space-y-6">
            {/* ================================================================
             * VIEW A: COMMON LOGIN PAGE & FORGOT PASSWORD (Sections 2 & 10)
             * ============================================================== */}
            {(authMode === 'signin' || authMode === 'reset') && (
              <>
                <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xl shadow-[#7655F6]/8 p-8 space-y-6">
                  {/* Doczi Brand & Required Slogan */}
                  <div className="text-center space-y-2">
                    <div className="flex justify-center mb-2">
                      <DocziMascotLogo
                        size="md"
                        showWordmark={false}
                        reducedMotion={reducedMotion}
                      />
                    </div>
                    <h1 className="font-extrabold text-2xl tracking-tight text-[#1D1645]">
                      Doczi
                    </h1>
                    <p className="text-sm font-semibold text-[#7655F6]">
                      Your Templates. Your Data. Done.
                    </p>
                    <p className="text-xs text-[#74718B]">
                      {authMode === 'signin'
                        ? 'Sign in with your email address and password to open your organization workspace.'
                        : 'Enter your email address to receive password reset instructions.'}
                    </p>
                  </div>

                  <form
                    onSubmit={handleSignInOrResetSubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold text-[#1D1645] mb-1.5"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="login-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@organization.com"
                          className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] placeholder:text-[#74718B]/60 focus:border-[#7655F6] focus:outline-none focus:ring-2 focus:ring-[#7655F6]/20 transition-all"
                        />
                      </div>
                    </div>

                    {authMode === 'signin' && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="login-password"
                            className="block text-xs font-semibold text-[#1D1645]"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthMode('reset');
                              setErrorMessage(null);
                              setInfoMessage(null);
                            }}
                            className="text-xs font-semibold text-[#7655F6] hover:underline cursor-pointer"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="login-password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] placeholder:text-[#74718B]/60 focus:border-[#7655F6] focus:outline-none focus:ring-2 focus:ring-[#7655F6]/20 transition-all"
                          />
                        </div>
                      </div>
                    )}

                    {errorMessage && (
                      <div
                        role="alert"
                        className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    {infoMessage && (
                      <div className="rounded-xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 p-3 text-xs font-semibold text-[#0F523F] flex items-start gap-2">
                        <Check className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{infoMessage}</span>
                      </div>
                    )}

                    <PlayfulButton
                      type="submit"
                      variant="primary"
                      size="lg"
                      className="w-full"
                      loading={loading}
                      reducedMotion={reducedMotion}
                      icon={
                        authMode === 'reset' ? (
                          <KeyRound className="w-4 h-4" />
                        ) : (
                          <LogIn className="w-4 h-4" />
                        )
                      }
                    >
                      {authMode === 'signin'
                        ? 'Sign In'
                        : 'Send Password Reset Instructions'}
                    </PlayfulButton>
                  </form>

                  {/* Actions Footer: Create Organization or Back to Sign In */}
                  <div className="pt-4 border-t border-[#1D1645]/8 text-center space-y-2.5">
                    {authMode === 'signin' ? (
                      <>
                        <p className="text-xs text-[#74718B]">
                          Setting up Doczi for a new company or team?
                        </p>
                        <PlayfulButton
                          type="button"
                          variant="secondary"
                          size="md"
                          className="w-full"
                          onClick={() => {
                            soundManager.play('click');
                            setErrorMessage(null);
                            setInfoMessage(null);
                            setAuthMode('create_org');
                          }}
                          reducedMotion={reducedMotion}
                          icon={<Building2 className="w-4 h-4 text-[#7655F6]" />}
                        >
                          Create Organization
                        </PlayfulButton>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('signin');
                          setErrorMessage(null);
                          setInfoMessage(null);
                        }}
                        className="text-xs font-semibold text-[#7655F6] hover:underline cursor-pointer"
                      >
                        Back to Sign In
                      </button>
                    )}
                  </div>
                </div>

                {/* Section 1 & 2: Instant One-Click "🚀 Try Me" Demo Workspace Card (No credentials exposed) */}
                <div className="rounded-3xl bg-gradient-to-br from-white via-[#F7F6FF] to-[#EEF9F5] border-2 border-[#28CFA1]/40 p-5 space-y-3 shadow-lg shadow-[#28CFA1]/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1D1645]">
                      <Sparkles className="w-4 h-4 text-[#7655F6]" />
                      <span>Instant Demo Workspace</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#28CFA1]/15 text-[#0F523F] text-[11px] font-extrabold">
                      1-Click Access
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#74718B] leading-relaxed">
                    Explore Doczi instantly. No registration required!
                  </p>
                  <motion.button
                    type="button"
                    data-testid="login-try-me-button"
                    whileHover={reducedMotion ? {} : { y: -2, scale: 1.01 }}
                    whileTap={reducedMotion ? {} : { scale: 0.97 }}
                    onClick={() => {
                      soundManager.play('click');
                      onStartTryMeDemo();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#28CFA1] via-[#18B88A] to-[#397BFF] text-white text-sm font-extrabold shadow-md shadow-[#28CFA1]/30 hover:shadow-lg hover:shadow-[#28CFA1]/40 transition-all cursor-pointer"
                  >
                    <span>🚀 Try Me</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </>
            )}

            {/* ================================================================
             * VIEW B: CREATE ORGANIZATION PAGE (Section 3)
             * ============================================================== */}
            {authMode === 'create_org' && (
              <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xl shadow-[#7655F6]/8 p-8 space-y-6">
                <div className="text-center space-y-2">
                  <div className="flex justify-center mb-2">
                    <DocziMascotLogo
                      size="md"
                      showWordmark={false}
                      reducedMotion={reducedMotion}
                    />
                  </div>
                  <h1 className="font-extrabold text-2xl tracking-tight text-[#1D1645]">
                    Create Organization
                  </h1>
                  <p className="text-xs text-[#74718B]">
                    Register your organization workspace on Doczi. After verifying your email, your account becomes the initial Organization Administrator.
                  </p>
                </div>

                <form
                  onSubmit={handleCreateOrgSubmit}
                  className="space-y-3.5"
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="reg-org-name"
                      className="block text-xs font-semibold text-[#1D1645] mb-1"
                    >
                      Organization Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-org-name"
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="e.g. Horizon Industrial Corp."
                        required
                        className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-org-email"
                      className="block text-xs font-semibold text-[#1D1645] mb-1"
                    >
                      Organization Email Address{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-org-email"
                        type="email"
                        value={orgEmail}
                        onChange={(e) => setOrgEmail(e.target.value)}
                        placeholder="admin@horizoncorp.com"
                        required
                        className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="reg-org-password"
                        className="block text-xs font-semibold text-[#1D1645] mb-1"
                      >
                        Create Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-org-password"
                          type="password"
                          value={orgPassword}
                          onChange={(e) => setOrgPassword(e.target.value)}
                          placeholder="Min. 6 characters"
                          required
                          className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reg-org-confirm-password"
                        className="block text-xs font-semibold text-[#1D1645] mb-1"
                      >
                        Confirm Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-org-confirm-password"
                          type="password"
                          value={orgConfirmPassword}
                          onChange={(e) => setOrgConfirmPassword(e.target.value)}
                          placeholder="Confirm password"
                          required
                          className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Optional Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label
                        htmlFor="reg-contact-person"
                        className="block text-xs font-semibold text-[#1D1645] mb-1"
                      >
                        Contact Person Name{' '}
                        <span className="text-[#74718B] font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-contact-person"
                          type="text"
                          value={contactPerson}
                          onChange={(e) => setContactPerson(e.target.value)}
                          placeholder="Full Name"
                          className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3 py-2 text-xs text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="reg-contact-mobile"
                        className="block text-xs font-semibold text-[#1D1645] mb-1"
                      >
                        Mobile Number{' '}
                        <span className="text-[#74718B] font-normal">(Optional)</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="reg-contact-mobile"
                          type="tel"
                          value={contactMobile}
                          onChange={(e) => setContactMobile(e.target.value)}
                          placeholder="+1 (555) 000-0000"
                          className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3 py-2 text-xs text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <PlayfulButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={loading}
                    reducedMotion={reducedMotion}
                    icon={<Building2 className="w-4 h-4" />}
                  >
                    Create Organization
                  </PlayfulButton>
                </form>

                <div className="pt-3 border-t border-[#1D1645]/8 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className="text-xs font-semibold text-[#7655F6] hover:underline cursor-pointer"
                  >
                    Already have an account? Back to Sign In
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================
             * VIEW C: EMAIL VERIFICATION SCREEN (Section 3, Step 4 & Step 5)
             * ============================================================== */}
            {authMode === 'verify_org_email' && activePendingReg && (
              <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xl shadow-[#7655F6]/8 p-8 space-y-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-[#7655F6]/12 text-[#7655F6] flex items-center justify-center mx-auto">
                  <Mail className="w-7 h-7" />
                </div>

                <div className="space-y-2">
                  <h1 className="font-extrabold text-xl sm:text-2xl tracking-tight text-[#1D1645]">
                    You&apos;re almost there! Verify your email to activate your Doczi workspace.
                  </h1>
                  <p className="text-xs text-[#74718B] leading-relaxed">
                    We sent a verification link to{' '}
                    <strong className="text-[#1D1645]">
                      {activePendingReg.registeredEmail}
                    </strong>{' '}
                    for organization{' '}
                    <strong className="text-[#7655F6]">
                      {activePendingReg.organizationName}
                    </strong>
                    . Administrator privileges are granted only after your email is verified.
                  </p>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700 flex items-start gap-2 text-left"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {infoMessage && (
                  <div className="rounded-xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 p-3 text-xs font-semibold text-[#0F523F] flex items-start gap-2 text-left">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoMessage}</span>
                  </div>
                )}

                {/* Verification Link Confirmation Box */}
                <div className="rounded-2xl bg-[#F7F6FF] border border-[#7655F6]/20 p-4 space-y-3 text-left">
                  <div className="text-xs font-bold text-[#1D1645] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#28CFA1]" />
                    <span>Confirm Email Verification</span>
                  </div>
                  <p className="text-[11px] text-[#74718B] leading-relaxed">
                    Open the verification email sent to{' '}
                    <strong className="text-[#1D1645]">{activePendingReg.registeredEmail}</strong>{' '}
                    (also check your <strong>Spam / Junk / Promotions</strong> folder). Once you
                    click the link, this screen will detect it automatically — or click below to
                    activate workspace (<code className="font-mono">{activePendingReg.organizationId}</code>) as your Organization Administrator.
                  </p>
                  <PlayfulButton
                    type="button"
                    variant="mint"
                    size="md"
                    className="w-full"
                    loading={loading}
                    onClick={handleVerifyAndActivateWorkspace}
                    reducedMotion={reducedMotion}
                    icon={<CheckCircle2 className="w-4 h-4" />}
                  >
                    Verify Email &amp; Activate Workspace
                  </PlayfulButton>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#1D1645]/8">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleResendVerification}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7655F6] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Resend Verification Email</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className="text-xs font-semibold text-[#74718B] hover:text-[#1D1645] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            )}

            {/* ================================================================
             * VIEW D: EMPLOYEE INVITATION ACCEPTANCE PAGE (Section 8)
             * ============================================================== */}
            {authMode === 'accept_invite' && (
              <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xl shadow-[#7655F6]/8 p-8 space-y-6">
                {!inviteValidation || !inviteValidation.valid || !inviteRecord || !inviteOrg ? (
                  <div className="text-center space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <h1 className="font-extrabold text-xl text-[#1D1645]">
                      Invitation Unavailable
                    </h1>
                    <p className="text-xs text-[#74718B] leading-relaxed">
                      {inviteValidation?.error ||
                        'This invitation link is invalid, expired, revoked, or has already been used.'}
                    </p>
                    <PlayfulButton
                      type="button"
                      variant="primary"
                      size="md"
                      className="w-full"
                      onClick={() => {
                        onClearInviteParams?.();
                        setAuthMode('signin');
                        setErrorMessage(null);
                      }}
                      reducedMotion={reducedMotion}
                    >
                      Back to Sign In
                    </PlayfulButton>
                  </div>
                ) : (
                  <>
                    <div className="text-center space-y-2">
                      <div className="flex justify-center mb-2">
                        <DocziMascotLogo
                          size="md"
                          showWordmark={false}
                          reducedMotion={reducedMotion}
                        />
                      </div>
                      <h1 className="font-extrabold text-2xl tracking-tight text-[#1D1645]">
                        Welcome to Doczi!
                      </h1>
                      <p className="text-sm font-semibold text-[#7655F6]">
                        You&apos;ve been invited to join{' '}
                        {inviteOrg.organizationName || inviteOrg.name}.
                      </p>
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#F7F6FF] border border-[#7655F6]/20 text-xs font-semibold text-[#1D1645]">
                        <Mail className="w-3.5 h-3.5 text-[#7655F6]" />
                        <span>{inviteRecord.invitedEmail}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize text-[#7655F6]">
                          {inviteRecord.role === 'admin' ? 'Administrator' : 'User'}
                        </span>
                      </div>
                    </div>

                    {inviteExistingMode && (
                      <div className="rounded-2xl bg-[#F7F6FF] border border-[#7655F6]/20 p-3.5 text-xs font-semibold text-[#1D1645] text-center">
                        Already using Doczi? Sign in to accept your invitation.
                      </div>
                    )}

                    <form
                      onSubmit={handleAcceptInvitationSubmit}
                      className="space-y-4"
                      noValidate
                    >
                      {!inviteExistingMode && (
                        <div>
                          <label
                            htmlFor="invite-full-name"
                            className="block text-xs font-semibold text-[#1D1645] mb-1"
                          >
                            Full Name
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="invite-full-name"
                              type="text"
                              value={inviteFullName}
                              onChange={(e) => setInviteFullName(e.target.value)}
                              placeholder="Enter your full name"
                              required
                              className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="invite-email-locked"
                          className="block text-xs font-semibold text-[#1D1645] mb-1"
                        >
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="invite-email-locked"
                            type="email"
                            value={inviteRecord.invitedEmail}
                            readOnly
                            className="w-full rounded-xl border border-[#1D1645]/12 bg-[#F7F6FF] pl-10 pr-3.5 py-2.5 text-sm font-semibold text-[#1D1645]"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="invite-password"
                          className="block text-xs font-semibold text-[#1D1645] mb-1"
                        >
                          {inviteExistingMode ? 'Password' : 'Create Password'}
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="invite-password"
                            type="password"
                            value={invitePassword}
                            onChange={(e) => setInvitePassword(e.target.value)}
                            placeholder={
                              inviteExistingMode
                                ? 'Enter your existing Doczi password'
                                : 'Create your private password (min. 6 chars)'
                            }
                            required
                            className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                          />
                        </div>
                      </div>

                      {!inviteExistingMode && (
                        <div>
                          <label
                            htmlFor="invite-confirm-password"
                            className="block text-xs font-semibold text-[#1D1645] mb-1"
                          >
                            Confirm Password
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="invite-confirm-password"
                              type="password"
                              value={inviteConfirmPassword}
                              onChange={(e) =>
                                setInviteConfirmPassword(e.target.value)
                              }
                              placeholder="Re-enter your password"
                              required
                              className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {errorMessage && (
                        <div
                          role="alert"
                          className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700 flex items-start gap-2"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <PlayfulButton
                        type="submit"
                        variant="primary"
                        size="lg"
                        className="w-full"
                        loading={loading}
                        reducedMotion={reducedMotion}
                        icon={<CheckCircle2 className="w-4 h-4" />}
                      >
                        {inviteExistingMode
                          ? 'Sign In & Accept Invitation'
                          : 'Accept Invitation'}
                      </PlayfulButton>
                    </form>

                    <div className="pt-3 border-t border-[#1D1645]/8 text-center">
                      {!inviteExistingMode ? (
                        <button
                          type="button"
                          onClick={() => {
                            setInviteExistingMode(true);
                            setErrorMessage(null);
                          }}
                          className="text-xs font-semibold text-[#7655F6] hover:underline cursor-pointer"
                        >
                          Already using Doczi? Sign in to accept your invitation.
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setInviteExistingMode(false);
                            setErrorMessage(null);
                          }}
                          className="text-xs font-semibold text-[#7655F6] hover:underline cursor-pointer"
                        >
                          New to Doczi? Create your password to accept.
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </main>

        <footer className="relative z-10 py-5 text-center text-xs text-[#74718B]">
          Doczi · Your Templates. Your Data. Done.
        </footer>
      </div>
    );
  }

  /* ==========================================================================
   * REDESIGNED PREMIUM ANIMATED HOMEPAGE (Preserved Intact)
   * ======================================================================== */
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6FF] text-[#1D1645] relative overflow-x-hidden">
      {/* Section 8: Soft Pastel Background Decorations, Glows, and Organic Shapes */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 w-[480px] h-[480px] rounded-full bg-gradient-to-br from-[#7655F6]/12 via-[#397BFF]/10 to-transparent blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-12 right-0 w-[520px] h-[460px] rounded-full bg-gradient-to-bl from-[#FB789A]/14 via-[#7655F6]/10 to-transparent blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-[45%] -left-20 w-[420px] h-[420px] rounded-full bg-gradient-to-tr from-[#397BFF]/10 via-[#28CFA1]/8 to-transparent blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute bottom-32 right-0 w-[460px] h-[420px] rounded-full bg-gradient-to-tl from-[#FFC857]/12 via-[#FB789A]/10 to-transparent blur-3xl"
        aria-hidden="true"
      />

      {/* Section 3: TOP NAVIGATION BAR */}
      <div className="sticky top-0 z-30 px-4 sm:px-8 pt-4">
        <header className="max-w-7xl mx-auto flex items-center justify-between gap-8 px-5 sm:px-7 py-3 rounded-2xl bg-white/95 backdrop-blur-md border border-[#1D1645]/8 shadow-lg shadow-[#7655F6]/6">
          {/* Zone 1: Left Logo + Colorful DOCZI Text */}
          <DocziHeaderWordmark
            onClick={() =>
              window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
            }
          />

          {/* Zone 2: Center Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-8 text-sm font-semibold text-[#1D1645]/80"
          >
            <a
              href="#how-it-works"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('how-it-works');
              }}
              className="relative py-1 hover:text-[#7655F6] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-0.5 after:bg-[#7655F6] after:transition-all hover:after:w-full"
            >
              How It Works
            </a>
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('features');
              }}
              className="relative py-1 hover:text-[#7655F6] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-0.5 after:bg-[#7655F6] after:transition-all hover:after:w-full"
            >
              Features
            </a>
            <a
              href="#security"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('security');
              }}
              className="relative py-1 hover:text-[#7655F6] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-0.5 after:bg-[#7655F6] after:transition-all hover:after:w-full"
            >
              Security
            </a>
            <button
              type="button"
              onClick={() => openAuthScreen('signin')}
              className="relative py-1 hover:text-[#7655F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-0.5 after:bg-[#7655F6] after:transition-all hover:after:w-full"
            >
              Sign In
            </button>
          </nav>

          {/* Zone 3: Right Side CTA + Optional Sound Toggle + Mobile Menu Button */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={
                soundEnabled
                  ? 'Sound effects ON'
                  : 'Sound effects OFF (click to enable)'
              }
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-[#7655F6]/10 border-[#7655F6]/30 text-[#7655F6]'
                  : 'bg-white border-[#1D1645]/10 text-[#74718B] hover:text-[#1D1645]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <motion.button
              type="button"
              data-testid="header-try-me-button"
              whileHover={reducedMotion ? {} : { y: -1.5, scale: 1.02 }}
              whileTap={reducedMotion ? {} : { scale: 0.96 }}
              onClick={() => {
                soundManager.play('click');
                onStartTryMeDemo();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#28CFA1] to-[#18B88A] hover:from-[#22BE92] hover:to-[#13A379] text-[#0A2E23] text-sm font-extrabold shadow-md shadow-[#28CFA1]/25 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28CFA1]"
            >
              <span>🚀 Try Me</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={reducedMotion ? {} : { y: -1.5 }}
              whileTap={reducedMotion ? {} : { scale: 0.96 }}
              onClick={() => openAuthScreen('create_org')}
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7655F6] to-[#5B46F4] hover:from-[#6946F0] hover:to-[#4E38E8] text-white text-sm font-bold shadow-md shadow-[#7655F6]/25 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7655F6]"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={
                mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'
              }
              aria-expanded={mobileNavOpen}
              className="md:hidden w-9 h-9 rounded-xl border border-[#1D1645]/12 bg-white text-[#1D1645] flex items-center justify-center cursor-pointer"
            >
              {mobileNavOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <Menu className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Mobile Accessible Dropdown Navigation */}
        {mobileNavOpen && (
          <div className="md:hidden max-w-7xl mx-auto mt-2 rounded-2xl bg-white border border-[#1D1645]/10 shadow-xl p-4 space-y-2">
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('security')}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
            >
              Security
            </button>
            <button
              type="button"
              onClick={() => openAuthScreen('signin')}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#7655F6] hover:bg-[#F7F6FF] cursor-pointer"
            >
              Sign In
            </button>
            <div className="pt-2 border-t border-[#1D1645]/8 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  soundManager.play('click');
                  setMobileNavOpen(false);
                  onStartTryMeDemo();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#28CFA1] to-[#18B88A] text-[#0A2E23] text-sm font-extrabold shadow-sm cursor-pointer"
              >
                <span>🚀 Try Me</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthScreen('create_org')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7655F6] to-[#5B46F4] text-white text-sm font-bold shadow-sm cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-16 space-y-20 sm:space-y-24 relative z-10">
        {/* ====================================================================
         * SECTIONS 4, 5, 6, 7: TWO-COLUMN HERO SECTION (42% Left / 58% Right)
         * ================================================================== */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center pt-1">
          {/* HERO LEFT COLUMN (~42% -> 5 of 12 cols) */}
          <div className="lg:col-span-5 space-y-5 text-left">
            {/* Small Rounded Slogan Label */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-[#7655F6]/20 shadow-xs text-xs font-bold text-[#1D1645]">
              <Sparkles className="w-3.5 h-3.5 text-[#FFC857] shrink-0" />
              <span>Your Templates. Your Data. Done.</span>
            </div>

            {/* Main Bold Display Heading */}
            <h1
              className="font-extrabold text-4xl sm:text-5xl xl:text-[56px] tracking-tight text-[#1D1645] leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Documents,
              <br />
              Done{' '}
              <span className="bg-gradient-to-r from-[#397BFF] via-[#7655F6] to-[#FB789A] bg-clip-text text-transparent">
                Differently.
              </span>
            </h1>

            {/* Compact Supporting Description */}
            <p className="text-sm sm:text-base text-[#74718B] leading-relaxed max-w-lg">
              Upload your Word and Excel templates. Doczi turns them into smart forms and generates finished documents in seconds.
            </p>

            {/* Primary, Try Me & Secondary Buttons */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <motion.button
                  type="button"
                  whileHover={reducedMotion ? {} : { y: -2 }}
                  whileTap={reducedMotion ? {} : { scale: 0.96 }}
                  onClick={() => openAuthScreen('create_org')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#7655F6] via-[#635BFF] to-[#397BFF] text-white text-sm sm:text-base font-extrabold shadow-lg shadow-[#7655F6]/30 hover:shadow-xl hover:shadow-[#7655F6]/35 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7655F6]"
                >
                  <Sparkles className="w-4 h-4 text-[#FFC857] shrink-0" />
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </motion.button>

                <motion.button
                  type="button"
                  data-testid="hero-try-me-button"
                  whileHover={reducedMotion ? {} : { y: -2, scale: 1.02 }}
                  whileTap={reducedMotion ? {} : { scale: 0.96 }}
                  onClick={() => {
                    soundManager.play('click');
                    onStartTryMeDemo();
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#28CFA1] via-[#18B88A] to-[#12A57A] text-[#07291E] text-sm sm:text-base font-extrabold shadow-lg shadow-[#28CFA1]/30 hover:shadow-xl hover:shadow-[#28CFA1]/40 transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#28CFA1]"
                >
                  <span>🚀 Try Me</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={reducedMotion ? {} : { y: -2 }}
                  whileTap={reducedMotion ? {} : { scale: 0.96 }}
                  onClick={() => scrollToSection('how-it-works')}
                  className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-white hover:bg-[#F7F6FF] border border-[#1D1645]/12 text-[#1D1645] text-sm sm:text-base font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7655F6]"
                >
                  <span className="w-5 h-5 rounded-full bg-[#7655F6] text-white flex items-center justify-center shrink-0">
                    <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                  </span>
                  <span>See How It Works</span>
                </motion.button>
              </div>

              <p
                data-testid="try-me-supporting-text"
                className="text-xs font-bold text-[#0F523F] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#28CFA1]/15 border border-[#28CFA1]/30"
              >
                <span>Explore Doczi instantly. No registration required!</span>
              </p>
            </div>

            {/* Three Compact Trust Indicators + Live Organization & User Counts (Starting from 0) */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-[#74718B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#7655F6] text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>No complex setup</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#7655F6] text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>Works with Word &amp; Excel</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#7655F6] text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>Trusted by teams</span>
                </span>
              </div>

              {/* Actual Organization Count & User Count Pill Bar (Starts at 0 on Deployment) */}
              <div
                className="inline-flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-2xl bg-white/90 border border-[#7655F6]/20 shadow-xs text-xs"
                aria-label="Live Platform Organization and User Counts"
              >
                <div className="inline-flex items-center gap-1.5 text-[#1D1645]">
                  <span className="w-2 h-2 rounded-full bg-[#28CFA1]" aria-hidden="true" />
                  <span className="text-[#74718B] font-semibold">Organizations:</span>
                  <strong
                    data-testid="live-organization-count"
                    className="font-extrabold font-mono tabular-nums text-[#7655F6]"
                  >
                    {organizationCount}
                  </strong>
                </div>
                <span className="text-[#1D1645]/20" aria-hidden="true">
                  |
                </span>
                <div className="inline-flex items-center gap-1.5 text-[#1D1645]">
                  <Users className="w-3.5 h-3.5 text-[#397BFF] shrink-0" />
                  <span className="text-[#74718B] font-semibold">Users:</span>
                  <strong
                    data-testid="live-user-count"
                    className="font-extrabold font-mono tabular-nums text-[#397BFF]"
                  >
                    {userCount}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* HERO RIGHT COLUMN (~58% -> 7 of 12 cols): Animated Product Workflow */}
          <div className="lg:col-span-7">
            <HeroWorkflowIllustration reducedMotion={reducedMotion} />
          </div>
        </section>

        {/* ====================================================================
         * SECTION 9: THREE-STEP WORKFLOW SECTION
         * ================================================================== */}
        <section id="how-it-works" className="space-y-10 scroll-mt-24">
          <div className="text-center max-w-3xl mx-auto space-y-2.5">
            <h2
              className="font-extrabold text-2xl sm:text-4xl tracking-tight text-[#1D1645]"
              style={{ textWrap: 'balance' }}
            >
              Three steps from template to finished file
            </h2>
            <p className="text-sm sm:text-base text-[#74718B] max-w-2xl mx-auto">
              Turn Word and Excel templates into beautiful smart forms. Fill once, generate instantly, and get back to what matters.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 relative items-stretch">
            {/* CARD 1: 01 Upload Word or Excel file */}
            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="relative rounded-3xl bg-white/95 border border-[#1D1645]/8 p-7 shadow-lg shadow-[#7655F6]/5 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full bg-[#F1ECFF] text-[#7655F6] font-extrabold text-sm flex items-center justify-center shrink-0">
                    01
                  </span>
                  <span className="w-10 h-10 rounded-2xl bg-[#F7F6FF] border border-[#7655F6]/15 text-[#7655F6] flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5" />
                  </span>
                </div>

                <div className="space-y-2 text-left">
                  <h3 className="font-extrabold text-lg sm:text-xl text-[#1D1645]">
                    Upload Word or Excel file
                  </h3>
                  <p className="text-xs sm:text-sm text-[#74718B] leading-relaxed">
                    Drop any <span className="font-semibold text-[#397BFF]">.docx</span> or{' '}
                    <span className="font-semibold text-[#16A34A]">.xlsx</span> template containing{' '}
                    <code className="font-mono font-bold text-[#7655F6] bg-[#F1ECFF] px-1.5 py-0.5 rounded">
                      {'{{placeholders}}'}
                    </code>
                    .
                  </p>
                </div>
              </div>

              {/* Decorative Word & Excel Mini Illustration */}
              <div className="pt-2 flex items-center gap-3">
                <svg
                  width="36"
                  height="26"
                  viewBox="0 0 36 26"
                  fill="none"
                  className="text-[#A78BFA] shrink-0"
                  aria-hidden="true"
                >
                  <path
                    d="M14 4 C 2 8, 2 22, 18 22 C 24 22, 28 20, 32 16"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M27 15 L33 15.5 L31 21"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#F5F9FF] border border-[#397BFF]/20 -rotate-3 shadow-xs">
                  <span className="w-6 h-6 rounded-md bg-[#397BFF] text-white font-extrabold text-xs flex items-center justify-center">
                    W
                  </span>
                  <span className="text-xs font-bold text-[#1D1645]">.docx</span>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#F2FBF7] border border-[#28CFA1]/25 rotate-3 shadow-xs">
                  <span className="w-6 h-6 rounded-md bg-[#28CFA1] text-white font-extrabold text-xs flex items-center justify-center">
                    X
                  </span>
                  <span className="text-xs font-bold text-[#1D1645]">.xlsx</span>
                </div>
              </div>

              <div
                className="hidden lg:flex items-center justify-center absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white shadow-sm border border-[#7655F6]/20 text-[#7655F6]"
                aria-hidden="true"
              >
                <ArrowRight className="w-4 h-4" />
              </div>
            </motion.div>

            {/* CARD 2: 02 Auto-Extract & Build Smart Form */}
            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="relative rounded-3xl bg-white/95 border border-[#1D1645]/8 p-7 shadow-lg shadow-[#7655F6]/5 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full bg-[#E8F3FF] text-[#397BFF] font-extrabold text-sm flex items-center justify-center shrink-0">
                    02
                  </span>
                  <span className="w-10 h-10 rounded-2xl bg-[#F5F9FF] border border-[#397BFF]/15 text-[#397BFF] flex items-center justify-center shrink-0">
                    <Sliders className="w-5 h-5" />
                  </span>
                </div>

                <div className="space-y-2 text-left">
                  <h3 className="font-extrabold text-lg sm:text-xl text-[#1D1645]">
                    Auto-Extract &amp; Build Smart Form
                  </h3>
                  <p className="text-xs sm:text-sm text-[#74718B] leading-relaxed">
                    Doczi finds placeholders, removes duplicates, and automatically creates a smart form.
                  </p>
                </div>
              </div>

              {/* Six Colorful Field-Type Chips */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F9FF] border border-[#397BFF]/20 text-[11px] font-bold text-[#1D1645]">
                  <Type className="w-3.5 h-3.5 text-[#397BFF] shrink-0" />
                  <span>Text</span>
                </span>
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F1ECFF] border border-[#7655F6]/20 text-[11px] font-bold text-[#1D1645]">
                  <Hash className="w-3.5 h-3.5 text-[#7655F6] shrink-0" />
                  <span>Number</span>
                </span>
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FFF0F5] border border-[#FB789A]/25 text-[11px] font-bold text-[#1D1645]">
                  <DollarSign className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                  <span>Currency</span>
                </span>
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F1ECFF] border border-[#7655F6]/20 text-[11px] font-bold text-[#1D1645]">
                  <Calendar className="w-3.5 h-3.5 text-[#7655F6] shrink-0" />
                  <span>Date</span>
                </span>
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F2FBF7] border border-[#28CFA1]/25 text-[11px] font-bold text-[#1D1645]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span>Yes/No</span>
                </span>
                <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F5F9FF] border border-[#397BFF]/20 text-[11px] font-bold text-[#1D1645]">
                  <ImageIcon className="w-3.5 h-3.5 text-[#397BFF] shrink-0" />
                  <span>Image</span>
                </span>
              </div>

              <div
                className="hidden lg:flex items-center justify-center absolute -right-5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white shadow-sm border border-[#7655F6]/20 text-[#7655F6]"
                aria-hidden="true"
              >
                <ArrowRight className="w-4 h-4" />
              </div>
            </motion.div>

            {/* CARD 3: 03 Generate & Download */}
            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="rounded-3xl bg-white/95 border border-[#1D1645]/8 p-7 shadow-lg shadow-[#7655F6]/5 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full bg-[#E6FAF3] text-[#0D946B] font-extrabold text-sm flex items-center justify-center shrink-0">
                    03
                  </span>
                  <span className="w-10 h-10 rounded-2xl bg-[#F2FBF7] border border-[#28CFA1]/25 text-[#0D946B] flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </span>
                </div>

                <div className="space-y-2 text-left">
                  <h3 className="font-extrabold text-lg sm:text-xl text-[#1D1645]">
                    Generate &amp; Download
                  </h3>
                  <p className="text-xs sm:text-sm text-[#74718B] leading-relaxed">
                    Fill once and generate completed Word and Excel documents.
                  </p>
                </div>
              </div>

              {/* Completed File Illustrations */}
              <div className="pt-2 flex items-center justify-center gap-3">
                <svg
                  width="28"
                  height="20"
                  viewBox="0 0 28 20"
                  fill="none"
                  className="text-[#A78BFA] shrink-0"
                  aria-hidden="true"
                >
                  <path
                    d="M2 6C8 14 16 15 24 12M24 12L19 8M24 12L20 17"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#F5F9FF] border border-[#397BFF]/25 -rotate-3 shadow-xs">
                  <span className="w-6 h-6 rounded-md bg-[#397BFF] text-white font-extrabold text-xs flex items-center justify-center">
                    W
                  </span>
                  <Check className="w-3.5 h-3.5 text-[#10B981] stroke-[3]" />
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#F2FBF7] border border-[#28CFA1]/30 rotate-3 shadow-xs">
                  <span className="w-6 h-6 rounded-md bg-[#28CFA1] text-white font-extrabold text-xs flex items-center justify-center">
                    X
                  </span>
                  <Check className="w-3.5 h-3.5 text-[#10B981] stroke-[3]" />
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ====================================================================
         * SECTION 10: POWERFUL FEATURES SECTION (5 Attractive Feature Cards)
         * ================================================================== */}
        <section id="features" className="space-y-10 scroll-mt-24">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <h2 className="font-extrabold text-2xl sm:text-4xl tracking-tight text-[#1D1645]">
              Powerful features for modern teams
            </h2>
            <p className="text-sm sm:text-base text-[#74718B]">
              Everything you need to turn templates into documents, built for real-world teams.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="rounded-3xl bg-white border border-[#1D1645]/8 hover:border-[#7655F6]/35 p-5 shadow-md shadow-[#7655F6]/5 flex flex-col justify-between text-left space-y-4 transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#7655F6] text-white flex items-center justify-center shadow-sm shadow-[#7655F6]/30">
                <FileText className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-base text-[#1D1645] leading-snug">
                  Fill once, generate many
                </h3>
                <p className="text-xs text-[#74718B] leading-relaxed">
                  Create multiple documents from the same data.
                </p>
              </div>
            </motion.div>

            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="rounded-3xl bg-white border border-[#1D1645]/8 hover:border-[#FFC857]/60 p-5 shadow-md shadow-[#7655F6]/5 flex flex-col justify-between text-left space-y-4 transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#FFC857] text-[#1D1645] flex items-center justify-center shadow-sm shadow-[#FFC857]/30">
                <Copy className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-base text-[#1D1645] leading-snug">
                  Duplicate placeholders shown once
                </h3>
                <p className="text-xs text-[#74718B] leading-relaxed">
                  Enter a value once and use it everywhere.
                </p>
              </div>
            </motion.div>

            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="rounded-3xl bg-white border border-[#1D1645]/8 hover:border-[#397BFF]/40 p-5 shadow-md shadow-[#7655F6]/5 flex flex-col justify-between text-left space-y-4 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="w-9 h-9 rounded-xl bg-[#397BFF] text-white font-extrabold text-xs flex items-center justify-center shadow-xs">
                  W
                </span>
                <span className="w-9 h-9 rounded-xl bg-[#28CFA1] text-white font-extrabold text-xs flex items-center justify-center shadow-xs">
                  X
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-base text-[#1D1645] leading-snug">
                  Word + Excel Support
                </h3>
                <p className="text-xs text-[#74718B] leading-relaxed">
                  Works with <span className="font-semibold text-[#397BFF]">.docx</span> and{' '}
                  <span className="font-semibold text-[#16A34A]">.xlsx</span> templates.
                </p>
              </div>
            </motion.div>

            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="rounded-3xl bg-white border border-[#1D1645]/8 hover:border-[#FB789A]/45 p-5 shadow-md shadow-[#7655F6]/5 flex flex-col justify-between text-left space-y-4 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span className="w-9 h-9 rounded-xl bg-[#FB789A] text-white flex items-center justify-center shadow-xs">
                  <ImageIcon className="w-4 h-4" />
                </span>
                <span className="w-8 h-8 rounded-full bg-[#FFEBF1] text-[#E11D48] font-extrabold text-xs flex items-center justify-center border border-[#FB789A]/30">
                  $
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-base text-[#1D1645] leading-snug">
                  Currency &amp; Image Fields
                </h3>
                <p className="text-xs text-[#74718B] leading-relaxed">
                  Support for amounts, images, dates, dropdowns, and more.
                </p>
              </div>
            </motion.div>

            <motion.div
              whileHover={reducedMotion ? {} : { y: -4 }}
              transition={{ duration: 0.2 }}
              className="rounded-3xl bg-white border border-[#1D1645]/8 hover:border-[#28CFA1]/50 p-5 shadow-md shadow-[#7655F6]/5 flex flex-col justify-between text-left space-y-4 transition-colors"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#28CFA1] text-white flex items-center justify-center shadow-sm shadow-[#28CFA1]/30">
                <Users className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-extrabold text-base text-[#1D1645] leading-snug">
                  Multi-Organization Workspace
                </h3>
                <p className="text-xs text-[#74718B] leading-relaxed">
                  Securely separate each organization&apos;s templates, users, and documents.
                </p>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ====================================================================
         * SECTION 11: BOTTOM CALL-TO-ACTION BANNER
         * ================================================================== */}
        <section id="security" className="scroll-mt-24 pt-2">
          <div className="relative rounded-[30px] bg-gradient-to-r from-[#1D1348] via-[#2C1B6B] to-[#231458] text-white px-6 sm:px-10 py-8 sm:py-9 shadow-2xl shadow-[#1D1645]/25 overflow-hidden">
            <div
              className="pointer-events-none absolute -top-20 left-1/4 w-72 h-72 rounded-full bg-[#7655F6]/25 blur-3xl"
              aria-hidden="true"
            />
            <svg
              width="48"
              height="48"
              viewBox="0 0 48 48"
              fill="none"
              className="pointer-events-none absolute bottom-4 right-5 opacity-90"
              aria-hidden="true"
            >
              <path
                d="M14 36C17 24 21 16 26 10"
                stroke="#FB789A"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M23 39C28 30 34 24 41 20"
                stroke="#FFC857"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M28 43C33 38 38 35 44 34"
                stroke="#397BFF"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            </svg>

            <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8">
              <DocziBannerMascot
                reducedMotion={reducedMotion}
                ctaHovered={ctaHovered}
              />

              <div className="flex-1 text-center lg:text-left space-y-2.5 max-w-xl">
                <div className="inline-block text-[11px] font-extrabold tracking-widest text-[#A5B4FC]">
                  BUILT FOR TEAMS
                </div>
                <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-white">
                  Create documents faster,{' '}
                  <span className="bg-gradient-to-r from-[#FB789A] to-[#C084FC] bg-clip-text text-transparent">
                    together.
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                  Give your team a secure workspace to manage templates, users, and documents — all in one place.
                </p>
              </div>

              <div className="flex flex-col items-center lg:items-end gap-3 shrink-0">
                <motion.button
                  type="button"
                  onMouseEnter={() => setCtaHovered(true)}
                  onMouseLeave={() => setCtaHovered(false)}
                  whileHover={reducedMotion ? {} : { y: -2, scale: 1.02 }}
                  whileTap={reducedMotion ? {} : { scale: 0.96 }}
                  onClick={() => openAuthScreen('signin')}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-white hover:bg-[#F7F6FF] text-[#1D1645] text-sm sm:text-base font-extrabold shadow-lg transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Users className="w-4 h-4 text-[#7655F6] shrink-0" />
                  <span>Open Workspace</span>
                  <ArrowRight className="w-4 h-4 text-[#7655F6] shrink-0" />
                </motion.button>

                <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-white/85">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>Secure</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>Scalable</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#28CFA1]" />
                    <span>Easy to use</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 font-mono tabular-nums text-white">
                    <span>{organizationCount} Orgs</span>
                    <span aria-hidden="true">·</span>
                    <span>{userCount} Users</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#1D1645]/8 bg-white/80 backdrop-blur-xs px-6 sm:px-8 py-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#74718B]">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-[#1D1645]">Doczi</span>
            <span aria-hidden="true">·</span>
            <span>Your Templates. Your Data. Done.</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => openAuthScreen('signin')}
              className="hover:text-[#1D1645] font-semibold cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => openAuthScreen('create_org')}
              className="hover:text-[#7655F6] font-semibold cursor-pointer"
            >
              Create Organization
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
