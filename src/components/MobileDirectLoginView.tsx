import React, { useEffect, useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import type {
  OrganizationInvitationRecord,
  OrganizationRecord,
  PendingOrganizationRegistration,
} from '../types/doczi.ts';
import {
  type CreateOrganizationFormInput,
  isValidEmailAddress,
  normalizeCanonicalEmail,
  validateInvitationForAcceptance,
} from '../utils/authOrganizationEngine.ts';
import {
  getAvatarInitials,
  type SavedDeviceAccountEntry,
} from '../utils/mobileAccountAndPwaEngine.ts';
import { findAuthVerifierByEmail } from '../utils/workspaceStore.ts';
import { soundManager } from '../utils/soundManager.ts';

type MobileAuthMode =
  | 'signin'
  | 'reset'
  | 'create_org'
  | 'verify_org_email'
  | 'accept_invite';

interface MobileDirectLoginViewProps {
  organizations: OrganizationRecord[];
  invitationsByOrg: Record<string, OrganizationInvitationRecord[]>;
  initialEmail?: string;
  initialInviteParams?: {
    rawToken: string;
    orgId: string;
    invitationId: string;
  } | null;
  savedDeviceAccounts: SavedDeviceAccountEntry[];
  onRemoveSavedDeviceAccount: (accountKey: string) => void;
  onSignInWithCredentials: (
    email: string,
    password: string
  ) => Promise<{
    success: boolean;
    error?: string;
    pendingRegistration?: PendingOrganizationRegistration;
  }>;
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

export const MobileDirectLoginView: React.FC<MobileDirectLoginViewProps> = ({
  organizations,
  invitationsByOrg,
  initialEmail = '',
  initialInviteParams = null,
  savedDeviceAccounts,
  onRemoveSavedDeviceAccount,
  onSignInWithCredentials,
  onRegisterPendingOrganization,
  onResendVerificationEmail,
  onConfirmEmailAndActivateOrganization,
  onAcceptInvitationNewUser,
  onAcceptInvitationExistingUser,
  onStartTryMeDemo,
  onClearInviteParams,
}) => {
  const [mode, setMode] = useState<MobileAuthMode>(
    initialInviteParams ? 'accept_invite' : 'signin'
  );
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showSavedAccountsSheet, setShowSavedAccountsSheet] = useState(false);

  // Create Organization state
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [orgConfirmPassword, setOrgConfirmPassword] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactMobile, setContactMobile] = useState('');
  const [activePendingReg, setActivePendingReg] =
    useState<PendingOrganizationRegistration | null>(null);

  // Invitation Acceptance state
  const [inviteFullName, setInviteFullName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [inviteExistingMode, setInviteExistingMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  useEffect(() => {
    if (initialInviteParams) {
      const orgInvites = invitationsByOrg[initialInviteParams.orgId] || [];
      const foundInvite = orgInvites.find(
        (i) => i.invitationId === initialInviteParams.invitationId
      );
      if (foundInvite) {
        const existingVerifier = findAuthVerifierByEmail(
          foundInvite.invitedEmail
        );
        setInviteExistingMode(Boolean(existingVerifier));
      }
      setErrorMessage(null);
      setInfoMessage(null);
      setMode('accept_invite');
    }
  }, [initialInviteParams, invitationsByOrg]);

  // Support Android Back button on login sub-screens and saved accounts bottom sheet
  useEffect(() => {
    const handlePopState = () => {
      if (showSavedAccountsSheet) {
        setShowSavedAccountsSheet(false);
        return;
      }
      if (mode !== 'signin') {
        setMode('signin');
        setErrorMessage(null);
        setInfoMessage(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [showSavedAccountsSheet, mode]);

  const handleSignInOrReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanEmail = normalizeCanonicalEmail(email);
    if (!isValidEmailAddress(cleanEmail)) {
      soundManager.play('error');
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
      } catch {
        // Uniform privacy-preserving confirmation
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
          setMode('verify_org_email');
          setErrorMessage(res.error || null);
        } else {
          setErrorMessage(
            res.error ||
              'Invalid email or password. Please verify your credentials.'
          );
        }
      } else {
        soundManager.play('uploadSuccess');
      }
    } finally {
      setLoading(false);
    }
  };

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
          res.error ||
            'Could not register organization. Please check all fields.'
        );
        return;
      }

      soundManager.play('saveSuccess');
      setActivePendingReg(res.registration);
      setMode('verify_org_email');
      setInfoMessage(
        res.registration.verificationStatusNote ||
          `Verification email sent to ${res.registration.registeredEmail}.`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!activePendingReg) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const res = await onResendVerificationEmail(
        activePendingReg.registrationId
      );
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
          `A fresh verification email has been sent to ${activePendingReg.registeredEmail}.`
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

  const handleTapAddAnotherAccount = () => {
    soundManager.play('click');
    setErrorMessage(null);
    setInfoMessage(null);
    if (savedDeviceAccounts.length > 0) {
      setShowSavedAccountsSheet(true);
    } else {
      setEmail('');
      setPassword('');
      setMode('signin');
      window.setTimeout(() => {
        emailInputRef.current?.focus();
      }, 60);
    }
  };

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
    mode === 'accept_invite' && initialInviteParams
      ? validateInvitationForAcceptance({
          rawToken: initialInviteParams.rawToken,
          invitation: inviteRecord,
          organization: inviteOrg,
        })
      : null;

  return (
    <div
      data-testid="mobile-direct-login-screen"
      className="min-h-screen bg-[#FAF9FF] text-[#1D1645] flex flex-col justify-between relative overflow-x-hidden select-none"
    >
      {/* Main Centered Android Login Container */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-6 pt-8 pb-24 max-w-md w-full mx-auto">
        {/* Top Brand Icon + Doczi Wordmark + Tagline (Matches Screen 1 in Proposal) */}
        <div className="text-center space-y-1.5 mb-7">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#7C58F8] to-[#5E38E0] text-white shadow-lg shadow-[#7048F8]/25 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-8 h-8 stroke-[2.2]" />
          </div>
          <h1
            data-testid="mobile-login-brand-title"
            className="font-extrabold text-3xl tracking-tight text-[#1D1645]"
          >
            Doczi
          </h1>
          <p className="text-xs font-medium text-[#6B6785]">
            Your Templates. Your Data. Done.
          </p>
        </div>

        {/* ==================================================================
         * MODE 1: DIRECT SIGN IN OR PASSWORD RESET (Screen 1)
         * ================================================================ */}
        {(mode === 'signin' || mode === 'reset') && (
          <div className="space-y-4">
            <form
              onSubmit={handleSignInOrReset}
              className="space-y-3.5"
              noValidate
            >
              {/* Email Input Pill */}
              <div>
                <label htmlFor="mobile-login-email" className="sr-only">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#7048F8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={emailInputRef}
                    id="mobile-login-email"
                    data-testid="mobile-login-email-input"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full h-12 rounded-2xl border border-[#1D1645]/12 bg-white pl-11 pr-4 text-sm font-medium text-[#1D1645] placeholder:text-[#74718B]/70 shadow-2xs focus:border-[#7048F8] focus:outline-none focus:ring-2 focus:ring-[#7048F8]/20 transition-all"
                  />
                </div>
              </div>

              {/* Password Input Pill with Show/Hide Eye Toggle */}
              {mode === 'signin' && (
                <div>
                  <label htmlFor="mobile-login-password" className="sr-only">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#7048F8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={passwordInputRef}
                      id="mobile-login-password"
                      data-testid="mobile-login-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full h-12 rounded-2xl border border-[#1D1645]/12 bg-white pl-11 pr-11 text-sm font-medium text-[#1D1645] placeholder:text-[#74718B]/70 shadow-2xs focus:border-[#7048F8] focus:outline-none focus:ring-2 focus:ring-[#7048F8]/20 transition-all"
                    />
                    <button
                      type="button"
                      data-testid="mobile-login-toggle-password"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 text-[#74718B] hover:text-[#1D1645] rounded-lg cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  data-testid="mobile-login-error"
                  className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {infoMessage && (
                <div
                  data-testid="mobile-login-info"
                  className="rounded-2xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 p-3 text-xs font-semibold text-[#0F523F] flex items-start gap-2"
                >
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              {/* Primary Purple Sign In Button */}
              <button
                type="submit"
                data-testid="mobile-login-signin-btn"
                disabled={loading}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#7655F6] to-[#6342E8] hover:from-[#6846EB] hover:to-[#5635D9] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#7048F8]/25 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>
                  {loading
                    ? mode === 'signin'
                      ? 'Signing In...'
                      : 'Sending...'
                    : mode === 'signin'
                      ? 'Sign In'
                      : 'Send Reset Link'}
                </span>
              </button>
            </form>

            {/* Centered Forgot Password Link */}
            <div className="text-center pt-0.5">
              {mode === 'signin' ? (
                <button
                  type="button"
                  data-testid="mobile-login-forgot-password-btn"
                  onClick={() => {
                    soundManager.play('click');
                    setMode('reset');
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                  className="text-xs font-bold text-[#7048F8] hover:underline py-1 cursor-pointer"
                >
                  Forgot Password?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.play('click');
                    setMode('signin');
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                  className="text-xs font-bold text-[#7048F8] hover:underline py-1 cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
            </div>

            {/* Outlined Add Another Account Button (Matches Screen 1 in Proposal) */}
            <div className="pt-1">
              <button
                type="button"
                data-testid="mobile-login-add-account-btn"
                onClick={handleTapAddAnotherAccount}
                className="w-full h-11 rounded-2xl border border-[#7048F8]/35 bg-white hover:bg-[#F7F6FF] active:scale-[0.99] text-xs font-bold text-[#7048F8] transition-all cursor-pointer flex items-center justify-center gap-2 shadow-2xs"
              >
                <span>Add Another Account</span>
                {savedDeviceAccounts.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#7048F8]/12 text-[#7048F8] text-[10px] font-extrabold">
                    {savedDeviceAccounts.length} saved
                  </span>
                )}
              </button>
            </div>

            {/* Secondary Actions: Create Organization & Instant Demo ("🚀 Try Me") */}
            <div className="pt-4 mt-2 border-t border-[#1D1645]/8 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="mobile-login-create-org-btn"
                  onClick={() => {
                    soundManager.play('click');
                    setErrorMessage(null);
                    setInfoMessage(null);
                    setMode('create_org');
                  }}
                  className="h-10 px-3 rounded-xl border border-[#1D1645]/12 bg-white hover:bg-[#F7F6FF] text-xs font-bold text-[#1D1645] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#7048F8] shrink-0" />
                  <span className="truncate">New Organization</span>
                </button>

                <button
                  type="button"
                  data-testid="login-try-me-button"
                  onClick={() => {
                    soundManager.play('click');
                    onStartTryMeDemo();
                  }}
                  className="h-10 px-3 rounded-xl bg-gradient-to-r from-[#28CFA1] to-[#18B88A] text-white text-xs font-extrabold shadow-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span>🚀 Try Me</span>
                </button>
              </div>
              <p className="text-[11px] text-center text-[#74718B]">
                Explore Doczi instantly with <strong>🚀 Try Me</strong> — no
                registration required.
              </p>
            </div>
          </div>
        )}

        {/* ==================================================================
         * MODE 2: CREATE ORGANIZATION (Mobile Friendly Single-Column)
         * ================================================================ */}
        {mode === 'create_org' && (
          <div className="rounded-3xl bg-white border border-[#1D1645]/10 shadow-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7048F8] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Sign In</span>
              </button>
              <span className="text-xs font-extrabold text-[#1D1645]">
                Create Organization
              </span>
            </div>

            <form
              onSubmit={handleCreateOrgSubmit}
              className="space-y-3"
              noValidate
            >
              <div>
                <label
                  htmlFor="mobile-reg-org-name"
                  className="block text-xs font-bold text-[#1D1645] mb-1"
                >
                  Organization Name *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="mobile-reg-org-name"
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. My Dwell Design"
                    required
                    className="w-full h-11 rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 text-sm text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="mobile-reg-org-email"
                  className="block text-xs font-bold text-[#1D1645] mb-1"
                >
                  Organization Email *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="mobile-reg-org-email"
                    type="email"
                    inputMode="email"
                    value={orgEmail}
                    onChange={(e) => setOrgEmail(e.target.value)}
                    placeholder="admin@organization.com"
                    required
                    className="w-full h-11 rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 text-sm text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label
                    htmlFor="mobile-reg-org-pwd"
                    className="block text-xs font-bold text-[#1D1645] mb-1"
                  >
                    Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="mobile-reg-org-pwd"
                      type="password"
                      value={orgPassword}
                      onChange={(e) => setOrgPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      required
                      className="w-full h-11 rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 text-sm text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="mobile-reg-org-confirm-pwd"
                    className="block text-xs font-bold text-[#1D1645] mb-1"
                  >
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="mobile-reg-org-confirm-pwd"
                      type="password"
                      value={orgConfirmPassword}
                      onChange={(e) => setOrgConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      required
                      className="w-full h-11 rounded-xl border border-[#1D1645]/12 bg-white pl-10 pr-3.5 text-sm text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="mobile-reg-contact-person"
                    className="block text-[11px] font-bold text-[#1D1645] mb-1"
                  >
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-[#74718B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="mobile-reg-contact-person"
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="Full Name"
                      className="w-full h-10 rounded-xl border border-[#1D1645]/12 bg-white pl-8 pr-2.5 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="mobile-reg-contact-mobile"
                    className="block text-[11px] font-bold text-[#1D1645] mb-1"
                  >
                    Mobile
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-[#74718B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="mobile-reg-contact-mobile"
                      type="tel"
                      inputMode="tel"
                      value={contactMobile}
                      onChange={(e) => setContactMobile(e.target.value)}
                      placeholder="+91 / +1"
                      className="w-full h-10 rounded-xl border border-[#1D1645]/12 bg-white pl-8 pr-2.5 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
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

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-2xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                {loading ? 'Creating...' : 'Create Organization'}
              </button>
            </form>
          </div>
        )}

        {/* ==================================================================
         * MODE 3: VERIFY ORGANIZATION EMAIL
         * ================================================================ */}
        {mode === 'verify_org_email' && activePendingReg && (
          <div className="rounded-3xl bg-white border border-[#1D1645]/10 shadow-md p-5 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-extrabold text-lg text-[#1D1645]">
                Verify Your Email
              </h2>
              <p className="text-xs text-[#6B6785] leading-relaxed">
                Verification sent to{' '}
                <strong className="text-[#1D1645]">
                  {activePendingReg.registeredEmail}
                </strong>{' '}
                for{' '}
                <strong className="text-[#7048F8]">
                  {activePendingReg.organizationName}
                </strong>
                .
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700 text-left"
              >
                {errorMessage}
              </div>
            )}

            {infoMessage && (
              <div className="rounded-xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 p-3 text-xs font-semibold text-[#0F523F] text-left">
                {infoMessage}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={handleVerifyAndActivateWorkspace}
              className="w-full h-11 rounded-2xl bg-[#28CFA1] hover:bg-[#22B88E] text-[#0D3B2E] text-xs font-extrabold shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Verify Email &amp; Activate Workspace</span>
            </button>

            <div className="flex items-center justify-between pt-2 border-t border-[#1D1645]/8">
              <button
                type="button"
                disabled={loading}
                onClick={handleResendVerification}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#7048F8] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Resend Email</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('signin')}
                className="text-xs font-semibold text-[#6B6785] cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        )}

        {/* ==================================================================
         * MODE 4: ACCEPT INVITATION
         * ================================================================ */}
        {mode === 'accept_invite' && (
          <div className="rounded-3xl bg-white border border-[#1D1645]/10 shadow-md p-5 space-y-4">
            {!inviteValidation ||
            !inviteValidation.valid ||
            !inviteRecord ||
            !inviteOrg ? (
              <div className="text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
                <h2 className="font-extrabold text-base text-[#1D1645]">
                  Invitation Unavailable
                </h2>
                <p className="text-xs text-[#6B6785]">
                  {inviteValidation?.error ||
                    'This invitation link is invalid or expired.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClearInviteParams?.();
                    setMode('signin');
                  }}
                  className="w-full h-11 rounded-2xl bg-[#7048F8] text-white text-xs font-bold cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleAcceptInvitationSubmit}
                className="space-y-3.5"
                noValidate
              >
                <div className="text-center space-y-1">
                  <h2 className="font-extrabold text-lg text-[#1D1645]">
                    Join {inviteOrg.organizationName}
                  </h2>
                  <p className="text-xs text-[#7048F8] font-semibold">
                    {inviteRecord.invitedEmail} ·{' '}
                    {inviteRecord.role === 'admin' ? 'Admin' : 'User'}
                  </p>
                </div>

                {!inviteExistingMode && (
                  <div>
                    <label
                      htmlFor="mobile-invite-name"
                      className="block text-xs font-bold text-[#1D1645] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="mobile-invite-name"
                      type="text"
                      value={inviteFullName}
                      onChange={(e) => setInviteFullName(e.target.value)}
                      placeholder="Your full name"
                      required
                      className="w-full h-11 rounded-xl border border-[#1D1645]/12 px-3.5 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="mobile-invite-pwd"
                    className="block text-xs font-bold text-[#1D1645] mb-1"
                  >
                    {inviteExistingMode ? 'Account Password' : 'Create Password'}
                  </label>
                  <input
                    id="mobile-invite-pwd"
                    type="password"
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full h-11 rounded-xl border border-[#1D1645]/12 px-3.5 text-sm"
                  />
                </div>

                {!inviteExistingMode && (
                  <div>
                    <label
                      htmlFor="mobile-invite-confirm"
                      className="block text-xs font-bold text-[#1D1645] mb-1"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="mobile-invite-confirm"
                      type="password"
                      value={inviteConfirmPassword}
                      onChange={(e) => setInviteConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      required
                      className="w-full h-11 rounded-xl border border-[#1D1645]/12 px-3.5 text-sm"
                    />
                  </div>
                )}

                {errorMessage && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                    {errorMessage}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-2xl bg-[#7048F8] text-white text-sm font-bold cursor-pointer"
                >
                  {loading ? 'Joining...' : 'Accept & Open Workspace'}
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {/* Soft Lavender Bottom Wave (Matches Screen 1 in Proposal) */}
      <div
        className="pointer-events-none fixed bottom-0 inset-x-0 z-0 overflow-hidden leading-none"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 390 90"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-20 object-cover"
          preserveAspectRatio="none"
        >
          <path
            d="M0 42C72 12 135 68 215 44C295 20 342 4 390 26V90H0V42Z"
            fill="#7048F8"
            fillOpacity="0.10"
          />
          <path
            d="M0 58C95 82 185 26 278 52C335 68 368 54 390 45V90H0V58Z"
            fill="#7048F8"
            fillOpacity="0.16"
          />
        </svg>
      </div>

      {/* Saved Accounts Bottom Sheet when tapping "Add Another Account" */}
      {showSavedAccountsSheet && (
        <div
          data-testid="mobile-login-saved-accounts-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Switch or Add Account"
          className="fixed inset-0 z-50 bg-[#1D1645]/50 backdrop-blur-xs flex flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowSavedAccountsSheet(false);
            }
          }}
        >
          <div className="w-full max-w-md mx-auto rounded-t-3xl bg-white p-5 pb-7 space-y-4 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="w-10 h-1 rounded-full bg-[#1D1645]/15 mx-auto" />
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base text-[#1D1645]">
                Switch Account
              </h2>
              <button
                type="button"
                onClick={() => setShowSavedAccountsSheet(false)}
                className="text-xs font-bold text-[#6B6785] px-2 py-1 rounded-lg hover:bg-[#F7F6FF]"
              >
                Close
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {savedDeviceAccounts.map((acct) => (
                <div
                  key={acct.accountKey}
                  className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-[#1D1645]/10 bg-[#FAF9FF] hover:border-[#7048F8]/40 transition-all"
                >
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('select');
                      setEmail(acct.email);
                      setPassword('');
                      setMode('signin');
                      setShowSavedAccountsSheet(false);
                      window.setTimeout(() => {
                        passwordInputRef.current?.focus();
                      }, 60);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#7048F8]/15 text-[#7048F8] font-extrabold text-xs flex items-center justify-center shrink-0">
                      {getAvatarInitials(acct.organizationName || acct.displayName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-xs text-[#1D1645] truncate">
                        {acct.organizationName}
                      </div>
                      <div className="text-[11px] text-[#6B6785] truncate">
                        {acct.email}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      onRemoveSavedDeviceAccount(acct.accountKey);
                    }}
                    aria-label={`Remove ${acct.email} from this device`}
                    className="p-2 rounded-xl text-[#74718B] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.play('click');
                setEmail('');
                setPassword('');
                setMode('signin');
                setShowSavedAccountsSheet(false);
                window.setTimeout(() => {
                  emailInputRef.current?.focus();
                }, 60);
              }}
              className="w-full h-11 rounded-2xl border border-[#7048F8]/35 bg-white hover:bg-[#F7F6FF] text-xs font-bold text-[#7048F8] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Another Account</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
