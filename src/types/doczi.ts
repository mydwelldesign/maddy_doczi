export type FieldDataType =
  | 'short_text'
  | 'long_text'
  | 'number'
  | 'currency'
  | 'date'
  | 'year'
  | 'dropdown'
  | 'yes_no_na'
  | 'image_upload';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface ImageValuePayload {
  base64: string; // pure base64 or data URL
  fileName: string;
  fileSize: number;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
  aspectRatio: string;
  dpi?: number;
  hasDpiMetadata: boolean;
  insertWidth: number;
  insertHeight: number;
  unit: 'in' | 'px';
  lockAspectRatio: boolean;
}

export interface TemplateField {
  /** Stable unique identifier for this form field across reordering */
  id?: string;
  /** Explicit 0-based display order configured by the administrator */
  displayOrder?: number;
  key: string;
  label: string;
  type: FieldDataType;
  required: boolean;
  options: string[];
  defaultValue?: string;
  precision?: number;
  locations: string[];
  // Currency configuration
  currencyCode?: CurrencyCode;
  allowNegative?: boolean;
  // Image Upload configuration
  imageMaxFileSizeMb?: number; // default 5 MB
  imageDefaultWidth?: number; // in inches
  imageDefaultHeight?: number; // in inches
  imageDefaultUnit?: 'in' | 'px'; // default 'in'
  imageLockAspectRatio?: boolean; // default true
  imageFallbackDpi?: number; // default 96
  // Direct Dropdown Linking (within the same form: source option -> target dropdown option)
  dropdownLinks?: DropdownFieldLink[];
}

export interface DropdownFieldLink {
  /** Key of another dropdown field in the same form */
  targetFieldKey: string;
  /** Mapping from source dropdown option value -> target dropdown option value */
  optionMap: Record<string, string>;
}

export type TemplateStatus = 'draft' | 'published' | 'archived';

export interface DocumentTemplate {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  category?: string;
  fileName: string;
  fileSize: number;
  fileType: 'docx' | 'xlsx';
  fileBase64: string;
  placeholderCount: number;
  fields: TemplateField[];
  status: TemplateStatus;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedDocumentRecord {
  id: string;
  organizationId: string;
  templateId: string;
  templateName: string;
  templateVersion: number;
  outputFormat: 'docx' | 'xlsx';
  outputFileName: string;
  fileBase64: string;
  valuesSummary: string;
  fieldValues?: Record<string, string>;
  generatedByUid: string;
  generatedByName: string;
  generatedByEmail: string;
  createdAt: string;
  batchId?: string;
  batchSize?: number;
  batchTemplateNames?: string[];
  status?: 'success' | 'failed';
  errorMessage?: string;
}

export interface FieldTemplateUsage {
  templateId: string;
  templateName: string;
  fileName: string;
  fileType: 'docx' | 'xlsx';
  fieldConfig: TemplateField;
}

export type FieldConflictSeverity = 'blocking' | 'resolvable';

export type FieldConflictKind =
  | 'type_mismatch'
  | 'dropdown_mismatch'
  | 'currency_mismatch'
  | 'precision_mismatch'
  | 'negative_mismatch'
  | 'image_settings_mismatch';

export interface FieldConflictInfo {
  key: string;
  label: string;
  severity: FieldConflictSeverity;
  conflictKind: FieldConflictKind;
  reason: string;
  affectedTemplates: {
    templateId: string;
    templateName: string;
    fileName: string;
    fileType?: 'docx' | 'xlsx';
    summary: string;
  }[];
  availableCurrencyChoices?: CurrencyCode[];
  availablePrecisionChoices?: number[];
  availableDropdownOptions?: string[];
}

export interface CombinedTemplateField {
  key: string;
  mergedField: TemplateField;
  usedInTemplates: FieldTemplateUsage[];
  conflicts: FieldConflictInfo[];
  hasBlockingConflict: boolean;
}

export interface BatchDocumentResult {
  templateId: string;
  templateName: string;
  templateFileName: string;
  templateVersion: number;
  fileType: 'docx' | 'xlsx';
  outputFileName: string;
  status: 'success' | 'failed';
  fileBase64?: string;
  errorMessage?: string;
  valuesSummary: string;
}

export interface GenerationBatchSummary {
  batchId: string;
  createdAt: string;
  totalRequested: number;
  successCount: number;
  failedCount: number;
  results: BatchDocumentResult[];
  zipBase64?: string;
  zipFileName?: string;
}

/**
 * Strict Two-Role Account Model:
 * - 'admin': Organization Administrator
 * - 'user': Organization User
 * (Also supports legacy 'org_admin' | 'org_user' aliases normalized to 'admin' | 'user')
 */
export type OrgRole = 'admin' | 'user';
export type AccountRole = 'admin' | 'user' | 'org_admin' | 'org_user';

export type OrganizationLifecycleStatus =
  | 'Pending Verification'
  | 'Active'
  | 'Suspended';

export type MemberLifecycleStatus = 'Active' | 'Deactivated';

export type InvitationLifecycleStatus =
  | 'Pending'
  | 'Accepted'
  | 'Expired'
  | 'Revoked';

export interface OrganizationRecord {
  organizationId: string;
  organizationName: string;
  registeredEmail: string;
  contactPerson: string;
  contactMobile: string;
  createdAt: string;
  status: OrganizationLifecycleStatus;
  createdByUid: string;
  // Compatibility properties used across UI & document engine
  id: string;
  name: string;
  contactEmail: string;
  contactPhone: string;
  initialAdminEmail: string;
  memberCount: number;
  templateCount: number;
  isTestOrg: boolean;
  ownerId: string;
  updatedAt: string;
}

export interface OrganizationMemberRecord {
  uid: string;
  organizationId: string;
  role: OrgRole;
  status: MemberLifecycleStatus;
  joinedAt: string;
  invitedBy: string;
  // Display fields for Team Members table
  id: string;
  name: string;
  email: string;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationInvitationRecord {
  invitationId: string;
  organizationId: string;
  organizationName: string;
  invitedEmail: string;
  role: OrgRole;
  invitedBy: string;
  invitedByName: string;
  invitedByEmail: string;
  createdAt: string;
  expiresAt: string;
  status: InvitationLifecycleStatus;
  tokenHash: string;
  emailDeliveryStatus?: 'sent' | 'simulated_preview' | 'failed';
  emailDeliveryMessage?: string;
}

export interface UserProfileRecord {
  uid: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  accountStatus: 'Active' | 'Pending Verification' | 'Deactivated';
  // Active workspace context & compatibility fields
  displayName: string;
  organizationId: string;
  role: OrgRole;
  status: 'active' | 'deactivated';
  isTestAccount: boolean;
  updatedAt: string;
}

export interface PendingOrganizationRegistration {
  registrationId: string;
  organizationId: string;
  organizationName: string;
  registeredEmail: string;
  contactPerson: string;
  contactMobile: string;
  createdByUid: string;
  createdAt: string;
  emailVerified: boolean;
  lastVerificationSentAt: string;
  resendCount: number;
  firebaseEmailSent?: boolean;
  verificationStatusNote?: string;
}

export interface AuthorizedWorkspaceOption {
  organization: OrganizationRecord;
  membership: OrganizationMemberRecord;
}


