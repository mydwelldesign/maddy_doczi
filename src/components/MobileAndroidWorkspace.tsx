import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  BookmarkCheck,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Folder,
  GripVertical,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AuthorizedWorkspaceOption,
  DocumentTemplate,
  FieldDataType,
  GeneratedDocumentRecord,
  OrganizationInvitationRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  OrgRole,
  TemplateField,
  TemplateStatus,
  UserProfileRecord,
} from '../types/doczi.ts';
import type { BrandedInvitationEmail } from '../utils/authOrganizationEngine.ts';
import {
  applyAutomaticDateAndYearDefaults,
  buildCombinedTemplateFields,
  executeBatchDocumentGeneration,
  extractAndMatchFormValuesFromReferenceFile,
  type FileDataMappingItem,
  getCurrentLocalDateDdMmYyyy,
  getCurrentLocalYearYyyy,
  groupTemplatesByVaultFolders,
  isDateField,
  isYearField,
  moveTemplateFieldByOffset,
  normalizeDateToDdMmYyyy,
  normalizeTemplateFieldsOrder,
  reorderTemplateFields,
  resolveDropdownLinksAutoFill,
  validateCombinedBatchValues,
} from '../utils/documentEngine.ts';
import {
  base64ToOfficeBlob,
  triggerBlobDownload,
} from '../utils/docxPreviewHelpers.ts';
import {
  buildDeviceAccountKey,
  extractFirstNameForGreeting,
  getAvatarInitials,
  getTimeOfDayGreeting,
  type MobileFormDraftRecord,
  type SavedDeviceAccountEntry,
} from '../utils/mobileAccountAndPwaEngine.ts';
import { soundManager } from '../utils/soundManager.ts';
import { useOnlineStatus, usePWAInstall } from '../utils/usePWAInstall.ts';
import { DatePickerInput } from './DatePickerInput.tsx';
import {
  createSamplePngBase64,
  ImageUploadFieldControl,
  triggerBase64Download,
} from './DocumentGeneratorView.tsx';
import {
  DocumentPreviewModal,
  type PreviewDocumentItem,
  type PreviewProcessingStage,
} from './DocumentPreviewModal.tsx';
import { TemplateUploader } from './TemplateUploader.tsx';
import {
  OrganizationSettingsView,
  TeamMembersView,
} from './WorkspaceModules.tsx';

export type MobileNavTab = 'home' | 'create' | 'templates' | 'account';
export type MobileSubScreen =
  | 'none'
  | 'history'
  | 'drafts'
  | 'favorites'
  | 'switch_account'
  | 'my_organization'
  | 'users'
  | 'settings'
  | 'help'
  | 'admin_studio';

interface MobileAndroidWorkspaceProps {
  activeUser: UserProfileRecord;
  currentOrg: OrganizationRecord | undefined;
  currentOrgId: string;
  effectiveRole: OrgRole;
  isDemoMode: boolean;
  isTestOrgAccount: boolean;
  demoViewMode: 'admin' | 'user';
  onSwitchTestRoleView: (nextView: 'admin' | 'user') => void;
  onRequestExitDemo: () => void;
  authorizedWorkspaces: AuthorizedWorkspaceOption[];
  onSelectAuthorizedWorkspace: (option: AuthorizedWorkspaceOption) => void;
  templates: DocumentTemplate[];
  documents: GeneratedDocumentRecord[];
  members: OrganizationMemberRecord[];
  invitations: OrganizationInvitationRecord[];
  selectedFillTemplateId: string | null;
  onSelectFillTemplate: (id: string | null) => void;
  selectedFillTemplateIds: string[];
  onSelectedFillTemplateIdsChange: React.Dispatch<
    React.SetStateAction<string[]>
  >;
  generatorValues: Record<string, string>;
  onGeneratorValuesChange: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  onDocumentGenerated: (
    record: Omit<GeneratedDocumentRecord, 'id' | 'createdAt'>
  ) => Promise<void>;
  // Studio / Admin Template Handlers
  studioState: {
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
  } | null;
  setStudioState: React.Dispatch<
    React.SetStateAction<{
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
    } | null>
  >;
  onStartUploadNew: () => void;
  onOpenEditTemplate: (tmpl: DocumentTemplate) => void;
  onSaveTemplateConfig: (publish: boolean) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onTemplateExtractedInMobile: (payload: {
    fileName: string;
    fileSize: number;
    fileType: 'docx' | 'xlsx';
    fileBase64: string;
    extraction: {
      placeholderCount: number;
      fields: TemplateField[];
    };
  }) => void;
  savingStudio: boolean;
  publishingStudio: boolean;
  // Team & Org Settings Handlers
  onSendInvitation: (payload: {
    email: string;
    role: OrgRole;
  }) => Promise<{
    success: boolean;
    error?: string;
    emailContent?: BrandedInvitationEmail;
    acceptUrl?: string;
    invitation?: OrganizationInvitationRecord;
  }>;
  onResendInvitation: (invitationId: string) => Promise<{
    success: boolean;
    error?: string;
    emailContent?: BrandedInvitationEmail;
    acceptUrl?: string;
    invitation?: OrganizationInvitationRecord;
  }>;
  onRevokeInvitation: (
    invitationId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onUpdateMemberRole: (memberId: string, role: OrgRole) => Promise<void>;
  onToggleMemberStatus: (
    memberId: string,
    nextStatus: 'Active' | 'Deactivated'
  ) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onOpenAcceptInvitationFlow: (params: {
    rawToken: string;
    orgId: string;
    invitationId: string;
  }) => void;
  onUpdateOrganizationSettings: (payload: {
    organizationName: string;
    contactPerson: string;
    contactMobile: string;
  }) => Promise<void>;
  // Multi-account & session handlers
  savedDeviceAccounts: SavedDeviceAccountEntry[];
  onSwitchToSavedAccount: (account: SavedDeviceAccountEntry) => void;
  onAddAnotherAccount: () => void;
  onRemoveSavedDeviceAccount: (accountKey: string) => void;
  onSignOut: () => void;
  // Favorites & Drafts
  favoriteTemplateIds: string[];
  onToggleFavoriteTemplate: (templateId: string) => void;
  workspaceDrafts: MobileFormDraftRecord[];
  onSaveMobileDraft: (params: {
    title: string;
    selectedTemplateIds: string[];
    values: Record<string, string>;
  }) => void;
  onDeleteMobileDraft: (draftId: string) => void;
  // Sound & Motion
  soundEnabled: boolean;
  soundVolume: number;
  onToggleSound: () => void;
  onVolumeChange: (v: number) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  toastBanner: string | null;
  onDismissToast: () => void;
}

export const MobileAndroidWorkspace: React.FC<MobileAndroidWorkspaceProps> = ({
  activeUser,
  currentOrg,
  currentOrgId,
  effectiveRole,
  isDemoMode,
  isTestOrgAccount,
  demoViewMode,
  onSwitchTestRoleView,
  onRequestExitDemo,
  authorizedWorkspaces,
  onSelectAuthorizedWorkspace,
  templates,
  documents,
  members,
  invitations,
  selectedFillTemplateId,
  onSelectFillTemplate,
  selectedFillTemplateIds,
  onSelectedFillTemplateIdsChange,
  generatorValues,
  onGeneratorValuesChange,
  onDocumentGenerated,
  studioState,
  setStudioState,
  onStartUploadNew,
  onOpenEditTemplate,
  onSaveTemplateConfig,
  onDeleteTemplate,
  onTemplateExtractedInMobile,
  savingStudio,
  publishingStudio,
  onSendInvitation,
  onResendInvitation,
  onRevokeInvitation,
  onUpdateMemberRole,
  onToggleMemberStatus,
  onRemoveMember,
  onOpenAcceptInvitationFlow,
  onUpdateOrganizationSettings,
  savedDeviceAccounts,
  onSwitchToSavedAccount,
  onAddAnotherAccount,
  onRemoveSavedDeviceAccount,
  onSignOut,
  favoriteTemplateIds,
  onToggleFavoriteTemplate,
  workspaceDrafts,
  onSaveMobileDraft,
  onDeleteMobileDraft,
  soundEnabled,
  soundVolume,
  onToggleSound,
  onVolumeChange,
  reducedMotion,
  onToggleReducedMotion,
  toastBanner,
  onDismissToast,
}) => {
  const [mobileTab, setMobileTab] = useState<MobileNavTab>('home');
  const [subScreen, setSubScreen] = useState<MobileSubScreen>('none');
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [sheetSearchQuery, setSheetSearchQuery] = useState('');
  const [expandedSheetFolders, setExpandedSheetFolders] = useState<
    Record<string, boolean>
  >({});

  // Templates tab filters
  const [templatesTabSearch, setTemplatesTabSearch] = useState('');
  const [templatesTabFilter, setTemplatesTabFilter] = useState<
    'all' | 'favorites' | 'published' | 'drafts'
  >('all');

  // Admin Studio mobile step
  const [studioMobileSection, setStudioMobileSection] = useState<
    'details' | 'fields' | 'settings'
  >('fields');
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null);
  const [draggedFieldIndex, setDraggedFieldIndex] = useState<number | null>(
    null
  );

  // Mobile Create Document form state
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [stepByStepMode, setStepByStepMode] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [localBannerMessage, setLocalBannerMessage] = useState<string | null>(
    null
  );

  // Map data from file modal state on mobile
  const [showMapModal, setShowMapModal] = useState(false);
  const [mapFileName, setMapFileName] = useState<string | null>(null);
  const [mapCandidates, setMapCandidates] = useState<
    Array<FileDataMappingItem & { selected: boolean }>
  >([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const mapFileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview Modal state for mobile generation & history viewing
  const [generating, setGenerating] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewItems, setPreviewItems] = useState<PreviewDocumentItem[]>([]);
  const [previewActiveIndex, setPreviewActiveIndex] = useState(0);
  const [previewStage, setPreviewStage] =
    useState<PreviewProcessingStage>('preparing');
  const [previewStageDetail, setPreviewStageDetail] = useState('');
  const [previewFatalError, setPreviewFatalError] = useState<string | null>(
    null
  );
  const [batchZipData, setBatchZipData] = useState<{
    zipBase64?: string;
    zipFileName?: string;
  }>({});

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, isEmbeddedInIframe, install } =
    usePWAInstall();
  const [showIOSInstallGuide, setShowIOSInstallGuide] = useState(false);

  const openInstallAndroidGuide = async () => {
    soundManager.play('click');
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    try {
      window.history.pushState({ docziInstallSheet: true }, '');
    } catch {}
    setShowIOSInstallGuide(true);
  };

  // Support Android hardware / browser Back button for bottom sheets, modals, sub-screens, and tabs
  useEffect(() => {
    const handlePopState = () => {
      if (previewModalOpen) {
        setPreviewModalOpen(false);
        return;
      }
      if (templateSheetOpen) {
        setTemplateSheetOpen(false);
        return;
      }
      if (showMapModal) {
        setShowMapModal(false);
        return;
      }
      if (showIOSInstallGuide) {
        setShowIOSInstallGuide(false);
        return;
      }
      if (subScreen !== 'none') {
        setSubScreen('none');
        return;
      }
      if (mobileTab !== 'home') {
        setMobileTab('home');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    previewModalOpen,
    templateSheetOpen,
    showMapModal,
    showIOSInstallGuide,
    subScreen,
    mobileTab,
  ]);

  const navigateToTab = (tab: MobileNavTab, resetSubScreen = true) => {
    soundManager.play('click');
    if (resetSubScreen) {
      setSubScreen('none');
    }
    if (tab !== mobileTab && tab !== 'home') {
      try {
        window.history.pushState({ docziMobileTab: tab }, '');
      } catch {}
    }
    setMobileTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openSubScreen = (target: MobileSubScreen) => {
    soundManager.play('click');
    try {
      window.history.pushState({ docziMobileSub: target }, '');
    } catch {
      // ignore
    }
    setSubScreen(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  // Published templates accessible to current organization
  const publishedTemplates = useMemo(
    () =>
      templates.filter(
        (t) =>
          t.status === 'published' &&
          (!t.organizationId || t.organizationId === currentOrgId)
      ),
    [templates, currentOrgId]
  );

  // Ensure at least one published template is selected initially if none selected
  useEffect(() => {
    if (
      selectedFillTemplateIds.length === 0 &&
      publishedTemplates.length > 0
    ) {
      const initialId =
        selectedFillTemplateId &&
        publishedTemplates.some((t) => t.id === selectedFillTemplateId)
          ? selectedFillTemplateId
          : publishedTemplates[0].id;
      onSelectedFillTemplateIdsChange([initialId]);
      onSelectFillTemplate(initialId);
    }
  }, [
    publishedTemplates,
    selectedFillTemplateId,
    selectedFillTemplateIds.length,
    onSelectedFillTemplateIdsChange,
    onSelectFillTemplate,
  ]);

  const selectedTemplates = useMemo(
    () =>
      publishedTemplates.filter((t) => selectedFillTemplateIds.includes(t.id)),
    [publishedTemplates, selectedFillTemplateIds]
  );

  // Group published templates by actual workspace folders for the Bottom Sheet (Screen 3)
  const customVaultFolders = useMemo(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('doczi_custom_vault_folders_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, []);

  const sheetFolderData = useMemo(
    () =>
      groupTemplatesByVaultFolders(publishedTemplates, {
        searchQuery: sheetSearchQuery,
        customFolders: customVaultFolders,
      }),
    [publishedTemplates, sheetSearchQuery, customVaultFolders]
  );

  // Auto-expand the first folder (or folders with selected templates) when opening the bottom sheet
  const handleOpenTemplateBottomSheet = () => {
    soundManager.play('click');
    const nextExpanded: Record<string, boolean> = { ...expandedSheetFolders };
    if (Object.keys(nextExpanded).length === 0) {
      sheetFolderData.folders.forEach((folder, idx) => {
        const hasSelected = folder.templates.some((t) =>
          selectedFillTemplateIds.includes(t.id)
        );
        if (idx === 0 || hasSelected) {
          nextExpanded[folder.folderName] = true;
        }
      });
    }
    setExpandedSheetFolders(nextExpanded);
    try {
      window.history.pushState({ docziSheet: 'templates' }, '');
    } catch {}
    setTemplateSheetOpen(true);
  };

  // Combined deduplicated fields in administrator-defined custom field order (Screen 4)
  const { combinedFields, hasBlockingConflicts } = useMemo(
    () => buildCombinedTemplateFields(selectedTemplates, {}),
    [selectedTemplates]
  );

  const effectiveFormValues = useMemo(
    () =>
      applyAutomaticDateAndYearDefaults(
        combinedFields.map((cf) => cf.mergedField),
        generatorValues
      ),
    [combinedFields, generatorValues]
  );

  const handleToggleTemplateSelection = (templateId: string) => {
    soundManager.play('select');
    const exists = selectedFillTemplateIds.includes(templateId);
    const next = exists
      ? selectedFillTemplateIds.filter((id) => id !== templateId)
      : [...selectedFillTemplateIds, templateId];
    onSelectedFillTemplateIdsChange(next);
    if (next[0]) {
      onSelectFillTemplate(next[0]);
    }
  };

  const handleMobileFieldChange = (key: string, val: string) => {
    const mergedFields = combinedFields.map((cf) => cf.mergedField);
    const { updatedValues } = resolveDropdownLinksAutoFill(
      key,
      val,
      mergedFields,
      effectiveFormValues
    );
    onGeneratorValuesChange((prev) => ({
      ...prev,
      ...updatedValues,
    }));
    if (formErrors[key]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const showTemporaryNotice = (msg: string) => {
    setLocalBannerMessage(msg);
    window.setTimeout(() => {
      setLocalBannerMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleSaveCurrentDraft = () => {
    if (selectedTemplates.length === 0) return;
    soundManager.play('saveSuccess');
    const draftTitle =
      selectedTemplates.length === 1
        ? selectedTemplates[0].name
        : `${selectedTemplates[0].name} + ${selectedTemplates.length - 1} more`;
    onSaveMobileDraft({
      title: draftTitle,
      selectedTemplateIds: selectedFillTemplateIds,
      values: effectiveFormValues,
    });
    showTemporaryNotice('Draft saved! You can resume it anytime from Drafts.');
  };

  const handleFillSampleOnMobile = () => {
    if (combinedFields.length === 0) return;
    soundManager.play('click');
    const next: Record<string, string> = { ...effectiveFormValues };
    const mergedList = combinedFields.map((c) => c.mergedField);
    const autoFilledInPass = new Set<string>();

    for (const cf of combinedFields) {
      const f = cf.mergedField;
      const k = f.key.toLowerCase();
      if (f.type === 'currency') {
        next[f.key] = '1250000.00';
      } else if (f.type === 'image_upload') {
        const sampleB64 = createSamplePngBase64();
        next[f.key] = JSON.stringify({
          base64: sampleB64,
          fileName: `${f.key}_seal.png`,
          fileSize: 15420,
          mimeType: 'image/png',
          originalWidth: 400,
          originalHeight: 300,
          aspectRatio: '4:3',
          dpi: 96,
          hasDpiMetadata: false,
          insertWidth: 3.5,
          insertHeight: 2.6,
          unit: 'in',
          lockAspectRatio: true,
        });
      } else if (f.type === 'year' || isYearField(f)) {
        next[f.key] = f.defaultValue || getCurrentLocalYearYyyy();
      } else if (f.type === 'date' || isDateField(f)) {
        next[f.key] = f.defaultValue
          ? normalizeDateToDdMmYyyy(f.defaultValue)
          : getCurrentLocalDateDdMmYyyy();
      } else if (f.type === 'number') {
        next[f.key] = k.includes('area') ? '2850.50' : '14500';
      } else if (f.type === 'dropdown') {
        if (autoFilledInPass.has(f.key) && next[f.key]) continue;
        const opts = (f.options || []).map((o) => o.trim()).filter(Boolean);
        const picked = opts[0] || 'Standard';
        const { updatedValues, autoFilledKeys } = resolveDropdownLinksAutoFill(
          f.key,
          picked,
          mergedList,
          next
        );
        Object.assign(next, updatedValues);
        for (const fk of autoFilledKeys) autoFilledInPass.add(fk);
      } else if (f.type === 'yes_no_na') {
        next[f.key] = 'Yes';
      } else if (k.includes('company') || k.includes('applicant')) {
        next[f.key] = 'M/s Mukund Ltd.';
      } else if (k.includes('plot')) {
        next[f.key] = 'A-77';
      } else {
        next[f.key] = `Sample ${f.label}`;
      }
    }
    onGeneratorValuesChange(next);
    setFormErrors({});
    showTemporaryNotice('Sample values filled.');
  };

  const handleLoadSampleReferenceForMapping = async () => {
    soundManager.play('click');
    setMapError(null);
    setMapFileName('Sample_Project_Data_Sheet.txt');
    const mergedList = combinedFields.map((cf) => cf.mergedField);
    const sampleLines: string[] = [];
    for (const f of mergedList) {
      if (f.type === 'image_upload') continue;
      if (f.type === 'dropdown' && (f.options || []).length > 0) {
        sampleLines.push(`${f.label}: ${f.options[0]}`);
      } else if (f.type === 'date' || isDateField(f)) {
        sampleLines.push(`${f.label}: ${getCurrentLocalDateDdMmYyyy()}`);
      } else if (f.type === 'year' || isYearField(f)) {
        sampleLines.push(`${f.label}: ${getCurrentLocalYearYyyy()}`);
      } else if (f.type === 'currency' || f.type === 'number') {
        sampleLines.push(`${f.label}: 2450.50`);
      } else {
        sampleLines.push(`${f.label}: Verified ${f.label}`);
      }
    }
    const textContent = sampleLines.join('\n');
    const base64 = btoa(
      Array.from(new TextEncoder().encode(textContent))
        .map((b) => String.fromCharCode(b))
        .join('')
    );
    const result = await extractAndMatchFormValuesFromReferenceFile({
      fileName: 'Sample_Project_Data_Sheet.txt',
      fileBase64: base64,
      fields: mergedList,
      currentValues: effectiveFormValues,
    });
    setMapCandidates(
      result.matchedItems.map((item) => ({ ...item, selected: true }))
    );
  };

  const handleApplyMappedCandidates = () => {
    const selectedItems = mapCandidates.filter((c) => c.selected);
    if (selectedItems.length === 0) {
      setShowMapModal(false);
      return;
    }
    soundManager.play('publishSuccess');
    const mergedList = combinedFields.map((cf) => cf.mergedField);
    let nextVals = { ...effectiveFormValues };
    for (const item of selectedItems) {
      const res = resolveDropdownLinksAutoFill(
        item.fieldKey,
        item.suggestedValue,
        mergedList,
        nextVals
      );
      nextVals = res.updatedValues;
    }
    onGeneratorValuesChange(nextVals);
    setFormErrors({});
    setShowMapModal(false);
    showTemporaryNotice(
      `Mapped ${selectedItems.length} fields from reference file.`
    );
  };

  const handleRunMobileGeneration = async () => {
    if (selectedTemplates.length === 0 || generating) return;

    const validation = validateCombinedBatchValues(
      selectedTemplates,
      effectiveFormValues,
      {}
    );

    if (!validation.valid) {
      setFormErrors(validation.errors);
      soundManager.play('error');
      showTemporaryNotice('Please fill in all required fields highlighted below.');
      return;
    }

    const batchTimestamp = Date.now();
    const initialItems: PreviewDocumentItem[] = selectedTemplates.map(
      (tmpl, idx) => ({
        id: `${tmpl.id}-${batchTimestamp}-${idx}`,
        templateId: tmpl.id,
        templateName: tmpl.name,
        fileType: tmpl.fileType,
        outputFileName: `${tmpl.name.replace(/[^\w\-. ]+/g, '_')}_Completed.${tmpl.fileType}`,
        generationStatus: 'generating',
      })
    );

    soundManager.play('click');
    setGenerating(true);
    setPreviewItems(initialItems);
    setPreviewActiveIndex(0);
    setPreviewFatalError(null);
    setPreviewStage('preparing');
    setPreviewStageDetail('Preparing your document...');
    setBatchZipData({});
    try {
      window.history.pushState({ docziPreview: true }, '');
    } catch {}
    setPreviewModalOpen(true);

    try {
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => resolve())
      );

      setPreviewStage('filling');
      setPreviewStageDetail('Filling your template...');

      const summary = await executeBatchDocumentGeneration(
        selectedTemplates,
        effectiveFormValues,
        {}
      );

      setBatchZipData({
        zipBase64: summary.zipBase64,
        zipFileName: summary.zipFileName,
      });

      const resolvedItems: PreviewDocumentItem[] = summary.results.map(
        (res, idx) => {
          const tmpl =
            selectedTemplates.find((t) => t.id === res.templateId) ||
            selectedTemplates[idx];
          const blob =
            res.status === 'success' && res.fileBase64
              ? base64ToOfficeBlob(res.fileBase64, res.fileType)
              : undefined;
          return {
            id: `${res.templateId}-${batchTimestamp}-${idx}`,
            templateId: res.templateId,
            templateName: res.templateName,
            fileType: res.fileType,
            outputFileName: res.outputFileName,
            generationStatus: res.status,
            generationError: res.errorMessage,
            fileBase64: res.fileBase64,
            fileBlob: blob,
            sourceTemplateBase64: tmpl?.fileBase64,
            effectiveFields: tmpl?.fields,
            formValues: effectiveFormValues,
          };
        }
      );

      setPreviewItems(resolvedItems);
      setPreviewStage('ready');
      setPreviewStageDetail('Preview ready');

      // Record each successful document into workspace history
      for (const res of summary.results) {
        if (res.status === 'success' && res.fileBase64) {
          const tmpl = selectedTemplates.find((t) => t.id === res.templateId);
          const summaryPairs = Object.entries(effectiveFormValues)
            .filter(([, v]) => v && !v.startsWith('{"base64"'))
            .slice(0, 4)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ');

          await onDocumentGenerated({
            organizationId: currentOrgId,
            templateId: res.templateId,
            templateName: res.templateName,
            templateVersion: tmpl?.version || 1,
            outputFormat: res.fileType,
            outputFileName: res.outputFileName,
            fileBase64: res.fileBase64,
            valuesSummary: summaryPairs || 'Completed document',
            generatedByUid: activeUser.uid,
            generatedByName: activeUser.fullName || activeUser.displayName,
            generatedByEmail: activeUser.email,
          });
        }
      }
    } catch (err) {
      setPreviewFatalError(
        err instanceof Error
          ? err.message
          : 'Unable to generate document. Please check your inputs.'
      );
      setPreviewStage('error');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenHistoryDocumentPreview = (doc: GeneratedDocumentRecord) => {
    soundManager.play('click');
    const fileType = doc.outputFormat === 'xlsx' ? 'xlsx' : 'docx';
    const blob = doc.fileBase64
      ? base64ToOfficeBlob(doc.fileBase64, fileType)
      : undefined;
    const matchedTemplate = templates.find((t) => t.id === doc.templateId);

    setPreviewItems([
      {
        id: doc.id,
        templateId: doc.templateId,
        templateName: doc.templateName,
        fileType,
        outputFileName: doc.outputFileName,
        generationStatus: 'success',
        fileBase64: doc.fileBase64,
        fileBlob: blob,
        sourceTemplateBase64: matchedTemplate?.fileBase64 || doc.fileBase64,
        effectiveFields: matchedTemplate?.fields || [],
        formValues: {},
      },
    ]);
    setPreviewActiveIndex(0);
    setPreviewFatalError(null);
    setPreviewStage('ready');
    setPreviewStageDetail('Preview ready');
    setBatchZipData({});
    try {
      window.history.pushState({ docziPreview: true }, '');
    } catch {}
    setPreviewModalOpen(true);
  };

  // Filtered documents for current user/org
  const visibleDocuments = useMemo(() => {
    if (effectiveRole === 'admin') return documents;
    return documents.filter((d) => d.generatedByUid === activeUser.uid);
  }, [documents, effectiveRole, activeUser.uid]);

  const greetingText = getTimeOfDayGreeting();
  const userFirstName = extractFirstNameForGreeting(
    activeUser.fullName || activeUser.displayName,
    activeUser.email
  );
  const organizationDisplayName =
    currentOrg?.organizationName || currentOrg?.name || 'Doczi Workspace';
  const currentAccountKey = buildDeviceAccountKey(
    activeUser.email,
    currentOrgId
  );

  /* ==========================================================================
   * RENDER: MOBILE FIELD INPUT CONTROL (Single-Column Touch Friendly)
   * ======================================================================== */
  const renderMobileFieldInput = (field: TemplateField) => {
    const val = effectiveFormValues[field.key] ?? '';
    const err = formErrors[field.key];
    const hasErr = Boolean(err);

    if (field.type === 'image_upload') {
      return (
        <ImageUploadFieldControl
          field={field}
          value={val}
          onChange={(v) => handleMobileFieldChange(field.key, v)}
          hasErr={hasErr}
          fieldError={err}
          reducedMotion={reducedMotion}
        />
      );
    }

    if (field.type === 'date' || isDateField(field)) {
      return (
        <div className="space-y-1">
          <DatePickerInput
            value={val}
            onChange={(v) => handleMobileFieldChange(field.key, v)}
            hasError={hasErr}
            ariaLabel={field.label}
          />
          {hasErr && (
            <p className="text-xs font-semibold text-rose-600">{err}</p>
          )}
        </div>
      );
    }

    if (field.type === 'dropdown') {
      const options = (field.options || [])
        .map((o) => o.trim())
        .filter(Boolean);
      return (
        <div className="space-y-1">
          <div className="relative">
            <select
              id={`mobile-field-${field.key}`}
              value={val}
              onChange={(e) => handleMobileFieldChange(field.key, e.target.value)}
              className={`w-full h-11 rounded-xl border bg-white px-3.5 pr-9 text-sm font-medium text-[#1D1645] appearance-none focus:outline-none focus:ring-2 transition-all ${
                hasErr
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-[#1D1645]/15 focus:border-[#7048F8] focus:ring-[#7048F8]/20'
              }`}
            >
              <option value="">Select {field.label}...</option>
              {options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#6B6785] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          {hasErr && (
            <p className="text-xs font-semibold text-rose-600">{err}</p>
          )}
        </div>
      );
    }

    if (field.type === 'yes_no_na') {
      const choices = ['Yes', 'No', 'N/A'];
      return (
        <div className="space-y-1">
          <div className="grid grid-cols-3 gap-2">
            {choices.map((c) => {
              const active = val === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleMobileFieldChange(field.key, c)}
                  className={`h-10 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#7048F8] border-[#7048F8] text-white shadow-2xs'
                      : 'bg-white border-[#1D1645]/15 text-[#1D1645] hover:bg-[#F7F6FF]'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
          {hasErr && (
            <p className="text-xs font-semibold text-rose-600">{err}</p>
          )}
        </div>
      );
    }

    if (field.type === 'long_text') {
      return (
        <div className="space-y-1">
          <textarea
            id={`mobile-field-${field.key}`}
            rows={3}
            value={val}
            onChange={(e) => handleMobileFieldChange(field.key, e.target.value)}
            placeholder={field.defaultValue || `Enter ${field.label}`}
            className={`w-full rounded-xl border bg-white p-3.5 text-sm font-medium text-[#1D1645] placeholder:text-[#74718B]/60 focus:outline-none focus:ring-2 transition-all ${
              hasErr
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                : 'border-[#1D1645]/15 focus:border-[#7048F8] focus:ring-[#7048F8]/20'
            }`}
          />
          {hasErr && (
            <p className="text-xs font-semibold text-rose-600">{err}</p>
          )}
        </div>
      );
    }

    const isNumericType =
      field.type === 'number' ||
      field.type === 'currency' ||
      field.type === 'year';

    return (
      <div className="space-y-1">
        <input
          id={`mobile-field-${field.key}`}
          type="text"
          inputMode={
            field.type === 'year'
              ? 'numeric'
              : isNumericType
                ? 'decimal'
                : 'text'
          }
          value={val}
          onChange={(e) => handleMobileFieldChange(field.key, e.target.value)}
          placeholder={field.defaultValue || `Enter ${field.label}`}
          className={`w-full h-11 rounded-xl border bg-white px-3.5 text-sm font-medium text-[#1D1645] placeholder:text-[#74718B]/60 focus:outline-none focus:ring-2 transition-all ${
            hasErr
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
              : 'border-[#1D1645]/15 focus:border-[#7048F8] focus:ring-[#7048F8]/20'
          }`}
        />
        {hasErr && <p className="text-xs font-semibold text-rose-600">{err}</p>}
      </div>
    );
  };

  /* ==========================================================================
   * MAIN MOBILE ANDROID SHELL RENDER
   * ======================================================================== */
  return (
    <div
      data-testid="mobile-android-workspace"
      className="min-h-screen bg-[#FAF9FF] text-[#1D1645] flex flex-col pb-20 overflow-x-hidden"
    >
      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div
          data-testid="mobile-offline-banner"
          className="bg-amber-500 text-white px-4 py-1.5 text-xs font-bold flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline Mode — Using cached workspace &amp; local drafts</span>
        </div>
      )}

      {/* Compact Demo Mode Bar on Mobile */}
      {isDemoMode && (
        <div
          data-testid="doczi-demo-workspace-banner"
          className="bg-[#1D1645] text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span aria-hidden="true">🚀</span>
            <span
              data-testid="demo-welcome-heading"
              className="font-extrabold truncate"
            >
              Welcome to Doczi Demo!
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex rounded-lg bg-white/10 p-0.5">
              <button
                type="button"
                data-testid="demo-banner-admin-view-btn"
                onClick={() => onSwitchTestRoleView('admin')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                  demoViewMode === 'admin'
                    ? 'bg-[#7048F8] text-white'
                    : 'text-white/75'
                }`}
              >
                Admin
              </button>
              <button
                type="button"
                data-testid="demo-banner-user-view-btn"
                onClick={() => onSwitchTestRoleView('user')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                  demoViewMode === 'user'
                    ? 'bg-[#28CFA1] text-[#0D3B2E]'
                    : 'text-white/75'
                }`}
              >
                User
              </button>
            </div>
            <button
              type="button"
              data-testid="exit-demo-button"
              onClick={onRequestExitDemo}
              className="px-2 py-1 rounded-lg bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Toast or Local Feedback Banner */}
      {(toastBanner || localBannerMessage) && (
        <div className="mx-4 mt-3 rounded-2xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 px-3.5 py-2.5 text-xs font-bold text-[#0F523F] flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 shrink-0 text-[#148F6C]" />
            <span className="truncate">
              {toastBanner || localBannerMessage}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onDismissToast();
              setLocalBannerMessage(null);
            }}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-[#28CFA1]/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ====================================================================
       * SUB-SCREENS (Opened from Home shortcuts or Account menu)
       * ================================================================== */}
      {subScreen !== 'none' ? (
        <div className="flex-1 flex flex-col">
          {/* Sub-screen Sticky Top App Bar */}
          <header className="sticky top-0 z-20 bg-white border-b border-[#1D1645]/10 px-4 py-3 flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="mobile-subscreen-back-btn"
              onClick={() => {
                soundManager.play('click');
                setSubScreen('none');
              }}
              aria-label="Back"
              className="p-2 -ml-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <h1 className="font-extrabold text-base text-[#1D1645] truncate">
              {subScreen === 'history' && 'Document History'}
              {subScreen === 'drafts' && 'Saved Drafts'}
              {subScreen === 'favorites' && 'Favorite Templates'}
              {subScreen === 'switch_account' && 'Switch Account'}
              {subScreen === 'my_organization' && 'My Organization'}
              {subScreen === 'users' && 'Organization Users'}
              {subScreen === 'settings' && 'Organization Settings'}
              {subScreen === 'help' && 'Help & Support'}
              {subScreen === 'admin_studio' &&
                (studioState ? 'Template Setup' : 'Upload Template')}
            </h1>

            <div className="w-8" />
          </header>

          <main className="flex-1 p-4 space-y-4 max-w-md w-full mx-auto">
            {/* SUB-SCREEN 1: SWITCH ACCOUNT (Matches "Switch Account" mockup in Proposal) */}
            {subScreen === 'switch_account' && (
              <div
                data-testid="mobile-switch-account-sheet"
                className="space-y-4"
              >
                <div className="rounded-3xl bg-white border border-[#1D1645]/10 shadow-2xs divide-y divide-[#1D1645]/8 overflow-hidden">
                  {/* Active Account Row */}
                  <div className="p-4 flex items-center justify-between gap-3 bg-[#FAF9FF]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#7655F6] to-[#5E38E0] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                        {getAvatarInitials(organizationDisplayName)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-[#1D1645] truncate">
                          {organizationDisplayName}
                        </div>
                        <div className="text-xs text-[#6B6785] truncate">
                          {activeUser.email}
                        </div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-[#7048F8]/12 text-[#7048F8] text-[10px] font-bold">
                          {effectiveRole === 'admin'
                            ? 'Organization Admin'
                            : 'Organization User'}
                        </span>
                      </div>
                    </div>
                    <div
                      data-testid="mobile-active-account-checkmark"
                      className="w-6 h-6 rounded-full bg-[#7048F8] text-white flex items-center justify-center shrink-0"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                    </div>
                  </div>

                  {/* Other Authorized Organizations for Current User */}
                  {authorizedWorkspaces
                    .filter(
                      (w) => w.organization.organizationId !== currentOrgId
                    )
                    .map((w) => (
                      <button
                        key={w.organization.organizationId}
                        type="button"
                        onClick={() => {
                          soundManager.play('select');
                          onSelectAuthorizedWorkspace(w);
                          setSubScreen('none');
                          setMobileTab('home');
                        }}
                        className="w-full p-4 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-full bg-[#7048F8]/15 text-[#7048F8] font-extrabold text-sm flex items-center justify-center shrink-0">
                            {getAvatarInitials(w.organization.organizationName)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm text-[#1D1645] truncate">
                              {w.organization.organizationName}
                            </div>
                            <div className="text-xs text-[#6B6785] truncate">
                              {activeUser.email}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#6B6785] shrink-0" />
                      </button>
                    ))}

                  {/* Other Saved Device Accounts */}
                  {savedDeviceAccounts
                    .filter((a) => a.accountKey !== currentAccountKey)
                    .map((acct) => (
                      <div
                        key={acct.accountKey}
                        className="p-4 flex items-center justify-between gap-2 hover:bg-[#FAF9FF] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            soundManager.play('select');
                            onSwitchToSavedAccount(acct);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-full bg-[#1D1645]/10 text-[#1D1645] font-extrabold text-sm flex items-center justify-center shrink-0">
                            {getAvatarInitials(
                              acct.organizationName || acct.displayName
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-extrabold text-sm text-[#1D1645] truncate">
                              {acct.organizationName}
                            </div>
                            <div className="text-xs text-[#6B6785] truncate">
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
                          aria-label={`Remove ${acct.email} from device`}
                          className="p-2 rounded-xl text-[#74718B] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                </div>

                {/* + Add Another Account Button */}
                <button
                  type="button"
                  data-testid="mobile-switch-add-account-btn"
                  onClick={() => {
                    soundManager.play('click');
                    onAddAnotherAccount();
                  }}
                  className="w-full h-12 rounded-2xl border border-[#7048F8]/35 bg-white hover:bg-[#F7F6FF] text-xs font-extrabold text-[#7048F8] flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Another Account</span>
                </button>
              </div>
            )}

            {/* SUB-SCREEN 2: DOCUMENT HISTORY */}
            {subScreen === 'history' && (
              <div className="space-y-3">
                {visibleDocuments.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-8 text-center space-y-3">
                    <Clock className="w-8 h-8 text-[#7048F8] mx-auto" />
                    <h2 className="font-extrabold text-base text-[#1D1645]">
                      No Generated Documents Yet
                    </h2>
                    <p className="text-xs text-[#6B6785]">
                      Documents you generate will appear here for instant
                      preview and download.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateToTab('create')}
                      className="px-4 py-2.5 rounded-xl bg-[#7048F8] text-white text-xs font-bold cursor-pointer"
                    >
                      Create Document
                    </button>
                  </div>
                ) : (
                  visibleDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="rounded-2xl bg-white border border-[#1D1645]/10 p-3.5 flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenHistoryDocumentPreview(doc)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-extrabold text-xs ${
                            doc.outputFormat === 'xlsx'
                              ? 'bg-[#28CFA1]/15 text-[#148F6C]'
                              : 'bg-[#397BFF]/15 text-[#2563EB]'
                          }`}
                        >
                          {doc.outputFormat === 'xlsx' ? 'X' : 'W'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-extrabold text-xs text-[#1D1645] truncate">
                            {doc.outputFileName}
                          </div>
                          <div className="text-[11px] text-[#6B6785] truncate">
                            {doc.templateName} ·{' '}
                            {new Date(doc.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenHistoryDocumentPreview(doc)}
                          aria-label={`Preview ${doc.outputFileName}`}
                          className="p-2 rounded-xl bg-[#F7F6FF] text-[#7048F8] hover:bg-[#7048F8]/15 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundManager.play('download');
                            triggerBase64Download(
                              doc.fileBase64,
                              doc.outputFileName,
                              doc.outputFormat === 'xlsx' ? 'xlsx' : 'docx'
                            );
                          }}
                          aria-label={`Download ${doc.outputFileName}`}
                          className="p-2 rounded-xl bg-[#28CFA1]/15 text-[#148F6C] hover:bg-[#28CFA1]/25 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* SUB-SCREEN 3: SAVED DRAFTS */}
            {subScreen === 'drafts' && (
              <div className="space-y-3">
                {workspaceDrafts.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-8 text-center space-y-3">
                    <Edit3 className="w-8 h-8 text-[#7048F8] mx-auto" />
                    <h2 className="font-extrabold text-base text-[#1D1645]">
                      No Saved Drafts
                    </h2>
                    <p className="text-xs text-[#6B6785]">
                      Tap &ldquo;Save Draft&rdquo; while filling any form to
                      save your progress and resume later.
                    </p>
                  </div>
                ) : (
                  workspaceDrafts.map((draft) => (
                    <div
                      key={draft.draftId}
                      className="rounded-2xl bg-white border border-[#1D1645]/10 p-4 flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.play('select');
                          onSelectedFillTemplateIdsChange(
                            draft.selectedTemplateIds
                          );
                          if (draft.selectedTemplateIds[0]) {
                            onSelectFillTemplate(draft.selectedTemplateIds[0]);
                          }
                          onGeneratorValuesChange(draft.values);
                          setSubScreen('none');
                          setMobileTab('create');
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="font-extrabold text-xs text-[#1D1645] truncate">
                          {draft.title}
                        </div>
                        <div className="text-[11px] text-[#6B6785] mt-0.5">
                          {draft.selectedTemplateIds.length} template
                          {draft.selectedTemplateIds.length === 1 ? '' : 's'} ·
                          Saved{' '}
                          {new Date(draft.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          onDeleteMobileDraft(draft.draftId);
                        }}
                        aria-label={`Delete draft ${draft.title}`}
                        className="p-2 rounded-xl text-[#74718B] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* SUB-SCREEN 4: FAVORITE TEMPLATES */}
            {subScreen === 'favorites' && (
              <div className="space-y-3">
                {publishedTemplates.filter((t) =>
                  favoriteTemplateIds.includes(t.id)
                ).length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-8 text-center space-y-3">
                    <Star className="w-8 h-8 text-amber-400 mx-auto" />
                    <h2 className="font-extrabold text-base text-[#1D1645]">
                      No Favorite Templates Yet
                    </h2>
                    <p className="text-xs text-[#6B6785]">
                      Tap the star icon beside any template in the Templates tab
                      for one-tap access here.
                    </p>
                  </div>
                ) : (
                  publishedTemplates
                    .filter((t) => favoriteTemplateIds.includes(t.id))
                    .map((tmpl) => (
                      <div
                        key={tmpl.id}
                        className="rounded-2xl bg-white border border-[#1D1645]/10 p-3.5 flex items-center justify-between gap-3 shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            soundManager.play('select');
                            onSelectedFillTemplateIdsChange([tmpl.id]);
                            onSelectFillTemplate(tmpl.id);
                            setSubScreen('none');
                            setMobileTab('create');
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-extrabold text-xs text-[#1D1645] truncate">
                              {tmpl.name}
                            </div>
                            <div className="text-[11px] text-[#6B6785] truncate">
                              {tmpl.category || 'General'} · {tmpl.fields.length}{' '}
                              fields
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleFavoriteTemplate(tmpl.id)}
                          aria-label={`Remove ${tmpl.name} from favorites`}
                          className="p-2 text-amber-400 cursor-pointer"
                        >
                          <Star className="w-4 h-4 fill-amber-400" />
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}

            {/* SUB-SCREEN 5: MY ORGANIZATION */}
            {subScreen === 'my_organization' && (
              <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-5 space-y-4 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center shrink-0">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-extrabold text-base text-[#1D1645] truncate">
                      {organizationDisplayName}
                    </h2>
                    <p className="text-xs text-[#6B6785] truncate">
                      {currentOrg?.registeredEmail || activeUser.email}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <div className="rounded-2xl bg-[#FAF9FF] border border-[#1D1645]/8 p-3">
                    <div className="text-[11px] text-[#6B6785]">Your Role</div>
                    <div className="font-extrabold text-xs text-[#7048F8] mt-0.5">
                      {effectiveRole === 'admin'
                        ? 'Organization Admin'
                        : 'Organization User'}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#FAF9FF] border border-[#1D1645]/8 p-3">
                    <div className="text-[11px] text-[#6B6785]">Templates</div>
                    <div className="font-extrabold text-xs text-[#1D1645] mt-0.5">
                      {publishedTemplates.length} Published
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SUB-SCREEN 6: USERS (Admin Only) */}
            {subScreen === 'users' && effectiveRole === 'admin' && currentOrg && (
              <TeamMembersView
                organization={currentOrg}
                members={members}
                invitations={invitations}
                onSendInvitation={onSendInvitation}
                onResendInvitation={onResendInvitation}
                onRevokeInvitation={onRevokeInvitation}
                onUpdateMemberRole={onUpdateMemberRole}
                onToggleMemberStatus={onToggleMemberStatus}
                onRemoveMember={onRemoveMember}
                onOpenAcceptInvitationFlow={onOpenAcceptInvitationFlow}
                reducedMotion={reducedMotion}
              />
            )}

            {/* SUB-SCREEN 7: SETTINGS (Admin Only) */}
            {subScreen === 'settings' &&
              effectiveRole === 'admin' &&
              currentOrg && (
                <OrganizationSettingsView
                  organization={currentOrg}
                  onUpdateOrganizationSettings={onUpdateOrganizationSettings}
                  soundEnabled={soundEnabled}
                  soundVolume={soundVolume}
                  onToggleSound={onToggleSound}
                  onVolumeChange={onVolumeChange}
                  reducedMotion={reducedMotion}
                  onToggleReducedMotion={onToggleReducedMotion}
                />
              )}

            {/* SUB-SCREEN 8: HELP & SUPPORT */}
            {subScreen === 'help' && (
              <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-5 space-y-3 shadow-2xs text-xs text-[#6B6785] leading-relaxed">
                <h2 className="font-extrabold text-sm text-[#1D1645]">
                  How Doczi Mobile Works
                </h2>
                <p>
                  1. Tap <strong>Create Document</strong> on the Home screen or
                  bottom navigation bar.
                </p>
                <p>
                  2. Select one or more Word (.docx) or Excel (.xlsx) templates
                  from your organization folders.
                </p>
                <p>
                  3. Fill the smart form fields in your custom order and tap{' '}
                  <strong>Generate Document</strong> to preview and download
                  instantly.
                </p>
              </div>
            )}

            {/* SUB-SCREEN 9: ADMIN STUDIO — UPLOAD & FIELD ORDER (Matches "Template Setup — Field Order (Admin)" in Proposal) */}
            {subScreen === 'admin_studio' && effectiveRole === 'admin' && (
              <div
                data-testid="mobile-admin-template-studio"
                className="space-y-4"
              >
                {!studioState ? (
                  <TemplateUploader
                    reducedMotion={reducedMotion}
                    onTemplateExtracted={onTemplateExtractedInMobile}
                  />
                ) : (
                  <div className="space-y-4">
                    {/* Horizontal Step Pill Tabs matching "Template Setup — Field Order (Admin)" */}
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white border border-[#1D1645]/10">
                      <button
                        type="button"
                        onClick={() => setStudioMobileSection('details')}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          studioMobileSection === 'details'
                            ? 'bg-[#7048F8]/12 text-[#7048F8]'
                            : 'text-[#6B6785]'
                        }`}
                      >
                        Template Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioMobileSection('fields')}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          studioMobileSection === 'fields'
                            ? 'bg-[#7048F8]/12 text-[#7048F8]'
                            : 'text-[#6B6785]'
                        }`}
                      >
                        Form Fields
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioMobileSection('settings')}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          studioMobileSection === 'settings'
                            ? 'bg-[#7048F8]/12 text-[#7048F8]'
                            : 'text-[#6B6785]'
                        }`}
                      >
                        Field Settings
                      </button>
                    </div>

                    {studioMobileSection === 'details' && (
                      <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-4 space-y-3 shadow-2xs">
                        <div>
                          <label className="block text-xs font-bold text-[#1D1645] mb-1">
                            Template Name
                          </label>
                          <input
                            type="text"
                            value={studioState.name}
                            onChange={(e) =>
                              setStudioState((prev) =>
                                prev ? { ...prev, name: e.target.value } : null
                              )
                            }
                            className="w-full h-11 rounded-xl border border-[#1D1645]/15 px-3.5 text-sm font-semibold text-[#1D1645]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#1D1645] mb-1">
                            Folder Name
                          </label>
                          <input
                            type="text"
                            value={studioState.category || 'General'}
                            onChange={(e) =>
                              setStudioState((prev) =>
                                prev
                                  ? { ...prev, category: e.target.value }
                                  : null
                              )
                            }
                            placeholder="e.g. MIDC Documents"
                            className="w-full h-11 rounded-xl border border-[#1D1645]/15 px-3.5 text-sm font-medium text-[#1D1645]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#1D1645] mb-1">
                            Description
                          </label>
                          <textarea
                            rows={2}
                            value={studioState.description}
                            onChange={(e) =>
                              setStudioState((prev) =>
                                prev
                                  ? { ...prev, description: e.target.value }
                                  : null
                              )
                            }
                            className="w-full rounded-xl border border-[#1D1645]/15 p-3 text-xs text-[#1D1645]"
                          />
                        </div>
                      </div>
                    )}

                    {(studioMobileSection === 'fields' ||
                      studioMobileSection === 'settings') && (
                      <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-4 space-y-3 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-extrabold text-sm text-[#1D1645]">
                              Form Fields{' '}
                              <span className="font-normal text-xs text-[#6B6785]">
                                (Drag to reorder)
                              </span>
                            </h3>
                          </div>
                          <span className="text-[11px] font-bold text-[#7048F8]">
                            {studioState.fields.length} fields
                          </span>
                        </div>

                        <div className="space-y-2">
                          {normalizeTemplateFieldsOrder(studioState.fields).map(
                            (field, idx) => {
                              const isEditing = editingFieldKey === field.key;
                              return (
                                <div
                                  key={field.id || field.key}
                                  draggable
                                  onDragStart={() => setDraggedFieldIndex(idx)}
                                  onDragOver={(e) => e.preventDefault()}
                                  onDrop={() => {
                                    if (
                                      draggedFieldIndex !== null &&
                                      draggedFieldIndex !== idx
                                    ) {
                                      const reordered = reorderTemplateFields(
                                        studioState.fields,
                                        draggedFieldIndex,
                                        idx
                                      );
                                      setStudioState((prev) =>
                                        prev
                                          ? { ...prev, fields: reordered }
                                          : null
                                      );
                                    }
                                    setDraggedFieldIndex(null);
                                  }}
                                  className="rounded-2xl border border-[#1D1645]/10 bg-[#FAF9FF] p-3 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <GripVertical
                                        className="w-4 h-4 text-[#74718B] shrink-0 cursor-grab"
                                        aria-hidden="true"
                                      />
                                      <span className="font-extrabold text-xs text-[#1D1645] truncate">
                                        {field.label}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="px-2 py-0.5 rounded-md bg-[#7048F8]/10 text-[#7048F8] text-[10px] font-bold capitalize">
                                        {field.type.replace('_', ' ')}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => {
                                          const moved =
                                            moveTemplateFieldByOffset(
                                              studioState.fields,
                                              idx,
                                              -1
                                            );
                                          setStudioState((prev) =>
                                            prev
                                              ? { ...prev, fields: moved }
                                              : null
                                          );
                                        }}
                                        aria-label={`Move ${field.label} up`}
                                        className="p-1.5 rounded-lg text-[#6B6785] hover:bg-white disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          idx === studioState.fields.length - 1
                                        }
                                        onClick={() => {
                                          const moved =
                                            moveTemplateFieldByOffset(
                                              studioState.fields,
                                              idx,
                                              1
                                            );
                                          setStudioState((prev) =>
                                            prev
                                              ? { ...prev, fields: moved }
                                              : null
                                          );
                                        }}
                                        aria-label={`Move ${field.label} down`}
                                        className="p-1.5 rounded-lg text-[#6B6785] hover:bg-white disabled:opacity-30 cursor-pointer"
                                      >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingFieldKey(
                                            isEditing ? null : field.key
                                          )
                                        }
                                        aria-label={`Edit ${field.label}`}
                                        className="p-1.5 rounded-lg text-[#7048F8] hover:bg-white cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {(isEditing ||
                                    studioMobileSection === 'settings') && (
                                    <div className="pt-2 border-t border-[#1D1645]/8 space-y-2.5">
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <label className="block text-[10px] font-bold text-[#6B6785] mb-1">
                                            Display Label
                                          </label>
                                          <input
                                            type="text"
                                            value={field.label}
                                            onChange={(e) => {
                                              const nextLabel = e.target.value;
                                              setStudioState((prev) =>
                                                prev
                                                  ? {
                                                      ...prev,
                                                      fields: prev.fields.map(
                                                        (f) =>
                                                          f.key === field.key
                                                            ? {
                                                                ...f,
                                                                label:
                                                                  nextLabel,
                                                              }
                                                            : f
                                                      ),
                                                    }
                                                  : null
                                              );
                                            }}
                                            className="w-full h-9 rounded-lg border border-[#1D1645]/15 bg-white px-2.5 text-xs font-semibold"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[10px] font-bold text-[#6B6785] mb-1">
                                            Field Type
                                          </label>
                                          <select
                                            value={field.type}
                                            onChange={(e) => {
                                              const nextType = e.target
                                                .value as FieldDataType;
                                              setStudioState((prev) =>
                                                prev
                                                  ? {
                                                      ...prev,
                                                      fields: prev.fields.map(
                                                        (f) =>
                                                          f.key === field.key
                                                            ? {
                                                                ...f,
                                                                type: nextType,
                                                              }
                                                            : f
                                                      ),
                                                    }
                                                  : null
                                              );
                                            }}
                                            className="w-full h-9 rounded-lg border border-[#1D1645]/15 bg-white px-2 text-xs font-semibold"
                                          >
                                            <option value="short_text">
                                              Text
                                            </option>
                                            <option value="long_text">
                                              Long Text
                                            </option>
                                            <option value="number">
                                              Number
                                            </option>
                                            <option value="currency">
                                              Currency
                                            </option>
                                            <option value="date">Date</option>
                                            <option value="year">Year</option>
                                            <option value="dropdown">
                                              Dropdown
                                            </option>
                                            <option value="yes_no_na">
                                              Yes / No / N/A
                                            </option>
                                            <option value="image_upload">
                                              Image Upload
                                            </option>
                                          </select>
                                        </div>
                                      </div>

                                      {field.type === 'dropdown' && (
                                        <div>
                                          <label className="block text-[10px] font-bold text-[#6B6785] mb-1">
                                            Dropdown Options (comma separated)
                                          </label>
                                          <input
                                            type="text"
                                            value={(field.options || []).join(
                                              ', '
                                            )}
                                            onChange={(e) => {
                                              const opts = e.target.value
                                                .split(',')
                                                .map((s) => s.trim());
                                              setStudioState((prev) =>
                                                prev
                                                  ? {
                                                      ...prev,
                                                      fields: prev.fields.map(
                                                        (f) =>
                                                          f.key === field.key
                                                            ? {
                                                                ...f,
                                                                options: opts,
                                                              }
                                                            : f
                                                      ),
                                                    }
                                                  : null
                                              );
                                            }}
                                            className="w-full h-9 rounded-lg border border-[#1D1645]/15 bg-white px-2.5 text-xs"
                                          />
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={savingStudio || publishingStudio}
                        onClick={async () => {
                          await onSaveTemplateConfig(false);
                        }}
                        className="h-11 rounded-2xl border border-[#1D1645]/15 bg-white text-xs font-extrabold text-[#1D1645] cursor-pointer"
                      >
                        {savingStudio ? 'Saving...' : 'Save Draft'}
                      </button>
                      <button
                        type="button"
                        data-testid="mobile-studio-publish-btn"
                        disabled={savingStudio || publishingStudio}
                        onClick={async () => {
                          await onSaveTemplateConfig(true);
                          setSubScreen('none');
                          setMobileTab('templates');
                        }}
                        className="h-11 rounded-2xl bg-[#7048F8] text-white text-xs font-extrabold shadow-sm cursor-pointer"
                      >
                        {publishingStudio ? 'Publishing...' : 'Save & Publish'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      ) : (
        /* ====================================================================
         * PRIMARY 4 BOTTOM-NAV TABS (Home, Create, Templates, Account)
         * ================================================================== */
        <>
          {/* ================================================================
           * TAB 1: MOBILE HOME SCREEN (Matches Screen 2 in Proposal)
           * ============================================================== */}
          {mobileTab === 'home' && (
            <div data-testid="mobile-home-screen" className="flex-1 flex flex-col">
              {/* Top App Bar: Menu Icon | Doczi | Bell Icon */}
              <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-[#1D1645]/8 px-4 py-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => navigateToTab('account')}
                  aria-label="Open Account Menu"
                  className="p-2 -ml-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                </button>

                <span className="font-extrabold text-lg tracking-tight text-[#1D1645]">
                  Doczi
                </span>

                <button
                  type="button"
                  onClick={() => openSubScreen('history')}
                  aria-label="Recent activity"
                  className="p-2 -mr-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] relative cursor-pointer"
                >
                  <Bell className="w-5 h-5" />
                  {visibleDocuments.length > 0 && (
                    <span className="w-2 h-2 rounded-full bg-[#FF548E] absolute top-2 right-2" />
                  )}
                </button>
              </header>

              <main className="flex-1 px-4 py-5 space-y-5 max-w-md w-full mx-auto">
                {/* User Greeting & Current Organization Name */}
                <div className="space-y-0.5">
                  <h1
                    data-testid="mobile-home-greeting"
                    className="font-extrabold text-xl tracking-tight text-[#1D1645]"
                  >
                    {greetingText}, {userFirstName}!
                  </h1>
                  <p
                    data-testid="mobile-home-org-name"
                    className="text-xs font-semibold text-[#6B6785]"
                  >
                    {organizationDisplayName}
                  </p>
                </div>

                {/* Primary Hero Button: + Create Document (Matches Screen 2) */}
                <button
                  type="button"
                  data-testid="mobile-home-create-doc-card"
                  onClick={() => {
                    navigateToTab('create');
                    handleOpenTemplateBottomSheet();
                  }}
                  className="w-full rounded-3xl bg-gradient-to-r from-[#7655F6] to-[#6342E8] hover:from-[#6846EB] hover:to-[#5635D9] active:scale-[0.99] p-4 text-left text-white shadow-lg shadow-[#7048F8]/25 flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full bg-white text-[#7048F8] flex items-center justify-center shrink-0 shadow-xs">
                    <Plus className="w-6 h-6 stroke-[2.6]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-base leading-snug">
                      Create Document
                    </div>
                    <div className="text-xs text-white/85 font-medium">
                      Select template &amp; generate
                    </div>
                  </div>
                </button>

                {/* 2x2 Quick Shortcut Grid: Templates, History, Drafts, Favorites */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-testid="mobile-shortcut-templates"
                    onClick={() => navigateToTab('templates')}
                    className="rounded-2xl bg-white border border-[#1D1645]/10 hover:border-[#7048F8]/40 p-4 flex flex-col items-center justify-center gap-2 shadow-2xs active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center">
                      <Folder className="w-5 h-5" />
                    </div>
                    <span className="font-extrabold text-xs text-[#1D1645]">
                      Templates
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-shortcut-history"
                    onClick={() => openSubScreen('history')}
                    className="rounded-2xl bg-white border border-[#1D1645]/10 hover:border-[#7048F8]/40 p-4 flex flex-col items-center justify-center gap-2 shadow-2xs active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center">
                      <Clock className="w-5 h-5" />
                    </div>
                    <span className="font-extrabold text-xs text-[#1D1645]">
                      History
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-shortcut-drafts"
                    onClick={() => openSubScreen('drafts')}
                    className="rounded-2xl bg-white border border-[#1D1645]/10 hover:border-[#7048F8]/40 p-4 flex flex-col items-center justify-center gap-2 shadow-2xs active:scale-[0.98] transition-all relative cursor-pointer"
                  >
                    {workspaceDrafts.length > 0 && (
                      <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-[#7048F8]/12 text-[#7048F8] text-[10px] font-extrabold">
                        {workspaceDrafts.length}
                      </span>
                    )}
                    <div className="w-10 h-10 rounded-xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center">
                      <Edit3 className="w-5 h-5" />
                    </div>
                    <span className="font-extrabold text-xs text-[#1D1645]">
                      Drafts
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-shortcut-favorites"
                    onClick={() => openSubScreen('favorites')}
                    className="rounded-2xl bg-white border border-[#1D1645]/10 hover:border-[#7048F8]/40 p-4 flex flex-col items-center justify-center gap-2 shadow-2xs active:scale-[0.98] transition-all relative cursor-pointer"
                  >
                    {favoriteTemplateIds.length > 0 && (
                      <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                        {favoriteTemplateIds.length}
                      </span>
                    )}
                    <div className="w-10 h-10 rounded-xl bg-amber-400/15 text-amber-500 flex items-center justify-center">
                      <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
                    </div>
                    <span className="font-extrabold text-xs text-[#1D1645]">
                      Favorites
                    </span>
                  </button>
                </div>

                {/* Recent Documents Section (Matches Screen 2 in Proposal) */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-extrabold text-sm text-[#1D1645]">
                      Recent Documents
                    </h2>
                    <button
                      type="button"
                      onClick={() => openSubScreen('history')}
                      className="text-xs font-bold text-[#7048F8] hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>

                  {visibleDocuments.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-[#1D1645]/10 p-4 text-center text-xs text-[#6B6785]">
                      No documents generated yet. Tap{' '}
                      <strong>Create Document</strong> above to get started!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {visibleDocuments.slice(0, 3).map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-2xl bg-white border border-[#1D1645]/10 p-3.5 flex items-center justify-between gap-3 shadow-2xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenHistoryDocumentPreview(doc)
                            }
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-extrabold text-xs ${
                                doc.outputFormat === 'xlsx'
                                  ? 'bg-[#28CFA1]/15 text-[#148F6C]'
                                  : 'bg-[#397BFF]/15 text-[#2563EB]'
                              }`}
                            >
                              {doc.outputFormat === 'xlsx' ? 'X' : 'W'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-extrabold text-xs text-[#1D1645] truncate">
                                {doc.outputFileName}
                              </div>
                              <div className="text-[11px] text-[#6B6785] truncate">
                                {new Date(doc.createdAt).toLocaleDateString()}{' '}
                                ·{' '}
                                {new Date(doc.createdAt).toLocaleTimeString(
                                  [],
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  }
                                )}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleOpenHistoryDocumentPreview(doc)
                            }
                            aria-label={`Open ${doc.outputFileName}`}
                            className="p-2 rounded-xl text-[#6B6785] hover:bg-[#F7F6FF] hover:text-[#1D1645] cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Install Android App (PWA) Card */}
                {!isInstalled && (
                  <div
                    data-testid="mobile-home-pwa-install-card"
                    className="rounded-2xl bg-gradient-to-r from-[#F7F6FF] to-white border border-[#7048F8]/25 p-3.5 flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center shrink-0">
                        <Smartphone className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-xs text-[#1D1645]">
                          Install Doczi Android App
                        </div>
                        <div className="text-[11px] text-[#6B6785] truncate">
                          {isInstallable
                            ? 'One-tap install to your Android home screen'
                            : 'Add standalone Doczi app to your phone'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="mobile-pwa-install-btn"
                      onClick={openInstallAndroidGuide}
                      className="px-3.5 py-1.5 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold shrink-0 cursor-pointer"
                    >
                      Install
                    </button>
                  </div>
                )}
              </main>
            </div>
          )}

          {/* ================================================================
           * TAB 2: MOBILE CREATE DOCUMENT (Matches Screen 3 & Screen 4)
           * ============================================================== */}
          {mobileTab === 'create' && (
            <div
              data-testid="mobile-create-document-screen"
              className="flex-1 flex flex-col"
            >
              {/* Top App Bar: <- Create Document */}
              <header className="sticky top-0 z-20 bg-white border-b border-[#1D1645]/10 px-4 py-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigateToTab('home')}
                  aria-label="Back to Home"
                  className="p-2 -ml-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <h1 className="font-extrabold text-base text-[#1D1645]">
                  Create Document
                </h1>

                <button
                  type="button"
                  data-testid="mobile-save-draft-btn"
                  onClick={handleSaveCurrentDraft}
                  title="Save Draft"
                  className="px-2.5 py-1.5 rounded-xl bg-[#F7F6FF] border border-[#7048F8]/20 text-[11px] font-extrabold text-[#7048F8] cursor-pointer"
                >
                  Save Draft
                </button>
              </header>

              <main className="flex-1 px-4 py-4 space-y-4 max-w-md w-full mx-auto">
                {/* Compact Template Selection Trigger Bar (Opens Screen 3 Bottom Sheet) */}
                <button
                  type="button"
                  data-testid="mobile-create-template-trigger"
                  onClick={handleOpenTemplateBottomSheet}
                  className="w-full py-2.5 px-4 rounded-2xl bg-[#F2EEFF] hover:bg-[#EAE3FF] border border-[#7048F8]/25 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Folder className="w-4 h-4 text-[#7048F8] shrink-0" />
                    <span
                      data-testid="mobile-selected-templates-count-label"
                      className="font-extrabold text-xs text-[#7048F8] truncate"
                    >
                      {selectedTemplates.length === 0
                        ? 'Select Templates'
                        : `${selectedTemplates.length} Template${
                            selectedTemplates.length === 1 ? '' : 's'
                          } Selected`}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-[#7048F8] flex items-center gap-1 shrink-0">
                    <span>Change</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                </button>

                {selectedTemplates.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-8 text-center space-y-3 shadow-2xs">
                    <Folder className="w-9 h-9 text-[#7048F8] mx-auto" />
                    <h2 className="font-extrabold text-base text-[#1D1645]">
                      Select a Template to Begin
                    </h2>
                    <p className="text-xs text-[#6B6785]">
                      Choose one or more templates from your workspace folders
                      to load the form fields.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenTemplateBottomSheet}
                      className="px-5 py-2.5 rounded-2xl bg-[#7048F8] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Select Templates
                    </button>
                  </div>
                ) : (
                  <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-4 space-y-4 shadow-2xs">
                    {/* Form Section Header + Quick Tools (Map Data / Sample Fill) */}
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1D1645]/8">
                      <div className="min-w-0">
                        <h2 className="font-extrabold text-sm text-[#1D1645] truncate">
                          {selectedTemplates.length === 1
                            ? selectedTemplates[0].name
                            : 'Application Details'}
                        </h2>
                        <p className="text-[11px] text-[#6B6785]">
                          {combinedFields.length} fields in custom order
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid="mobile-map-from-file-btn"
                          onClick={() => {
                            soundManager.play('click');
                            setMapError(null);
                            setMapCandidates([]);
                            setShowMapModal(true);
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-[#1D1645]/12 bg-[#FAF9FF] text-[11px] font-bold text-[#1D1645] flex items-center gap-1 cursor-pointer"
                        >
                          <FileUp className="w-3.5 h-3.5 text-[#7048F8]" />
                          <span>Map File</span>
                        </button>

                        <button
                          type="button"
                          data-testid="mobile-fill-sample-btn"
                          onClick={handleFillSampleOnMobile}
                          className="px-2.5 py-1.5 rounded-xl border border-[#1D1645]/12 bg-[#FAF9FF] text-[11px] font-bold text-[#7048F8] cursor-pointer"
                        >
                          Sample
                        </button>
                      </div>
                    </div>

                    {/* Optional Step-by-Step toggle for longer forms */}
                    {combinedFields.length > 5 && (
                      <div className="flex items-center justify-between text-xs bg-[#FAF9FF] px-3 py-2 rounded-xl border border-[#1D1645]/8">
                        <span className="font-bold text-[#6B6785]">
                          {stepByStepMode
                            ? `Step ${currentStepIndex + 1} of ${Math.ceil(
                                combinedFields.length / 4
                              )}`
                            : 'Showing all fields'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setStepByStepMode((prev) => !prev);
                            setCurrentStepIndex(0);
                          }}
                          className="font-extrabold text-[#7048F8] cursor-pointer"
                        >
                          {stepByStepMode ? 'Show All Fields' : 'Step-by-Step'}
                        </button>
                      </div>
                    )}

                    {/* Form Fields List in Custom Display Order */}
                    <div
                      data-testid="mobile-ordered-form-fields"
                      className="space-y-3.5"
                    >
                      {(stepByStepMode
                        ? combinedFields.slice(
                            currentStepIndex * 4,
                            currentStepIndex * 4 + 4
                          )
                        : combinedFields
                      ).map((cf) => {
                        const field = cf.mergedField;
                        return (
                          <div
                            key={field.key}
                            data-testid={`mobile-form-field-row-${field.key}`}
                            className="space-y-1.5"
                          >
                            <label
                              htmlFor={`mobile-field-${field.key}`}
                              className="block text-xs font-bold text-[#1D1645]"
                            >
                              {field.label}
                              {field.required && (
                                <span className="text-rose-500 ml-0.5">*</span>
                              )}
                            </label>
                            {renderMobileFieldInput(field)}
                          </div>
                        );
                      })}
                    </div>

                    {/* Step-by-Step Navigation Controls */}
                    {stepByStepMode && combinedFields.length > 5 && (
                      <div className="flex items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          disabled={currentStepIndex === 0}
                          onClick={() =>
                            setCurrentStepIndex((i) => Math.max(0, i - 1))
                          }
                          className="px-4 py-2 rounded-xl border border-[#1D1645]/15 text-xs font-bold text-[#1D1645] disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={
                            (currentStepIndex + 1) * 4 >= combinedFields.length
                          }
                          onClick={() => setCurrentStepIndex((i) => i + 1)}
                          className="px-4 py-2 rounded-xl bg-[#F2EEFF] text-xs font-bold text-[#7048F8] disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    )}

                    {/* Prominent Purple Generate Document Button (Matches Screen 4 in Proposal) */}
                    <div className="pt-2">
                      <button
                        type="button"
                        data-testid="mobile-generate-doc-btn"
                        disabled={
                          generating ||
                          hasBlockingConflicts ||
                          selectedTemplates.length === 0
                        }
                        onClick={handleRunMobileGeneration}
                        className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#7655F6] to-[#6342E8] hover:from-[#6846EB] hover:to-[#5635D9] active:scale-[0.99] disabled:opacity-50 text-white text-sm font-extrabold shadow-md shadow-[#7048F8]/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <FileText className="w-4 h-4 shrink-0" />
                        <span>
                          {generating
                            ? 'Generating...'
                            : 'Generate Document'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </main>
            </div>
          )}

          {/* ================================================================
           * TAB 3: MOBILE TEMPLATES SCREEN (Browse, Favorite & Admin Setup)
           * ============================================================== */}
          {mobileTab === 'templates' && (
            <div
              data-testid="mobile-templates-screen"
              className="flex-1 flex flex-col"
            >
              <header className="sticky top-0 z-20 bg-white border-b border-[#1D1645]/10 px-4 py-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigateToTab('home')}
                  aria-label="Back to Home"
                  className="p-2 -ml-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <h1 className="font-extrabold text-base text-[#1D1645]">
                  Templates
                </h1>

                {effectiveRole === 'admin' ? (
                  <button
                    type="button"
                    data-testid="mobile-upload-template-btn"
                    onClick={() => {
                      onStartUploadNew();
                      openSubScreen('admin_studio');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#7048F8] text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Upload</span>
                  </button>
                ) : (
                  <div className="w-8" />
                )}
              </header>

              <main className="flex-1 px-4 py-4 space-y-4 max-w-md w-full mx-auto">
                {/* Search Input */}
                <div className="relative">
                  <Search className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={templatesTabSearch}
                    onChange={(e) => setTemplatesTabSearch(e.target.value)}
                    placeholder="Search templates..."
                    className="w-full h-11 rounded-2xl border border-[#1D1645]/12 bg-white pl-10 pr-4 text-sm text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
                  />
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'favorites', label: 'Favorites ★' },
                      ...(effectiveRole === 'admin'
                        ? [
                            { id: 'published', label: 'Published' },
                            { id: 'drafts', label: 'Drafts' },
                          ]
                        : []),
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setTemplatesTabFilter(
                          tab.id as
                            | 'all'
                            | 'favorites'
                            | 'published'
                            | 'drafts'
                        )
                      }
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        templatesTabFilter === tab.id
                          ? 'bg-[#7048F8] text-white shadow-2xs'
                          : 'bg-white border border-[#1D1645]/10 text-[#6B6785]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Template Cards List */}
                <div className="space-y-2.5">
                  {(effectiveRole === 'admin' ? templates : publishedTemplates)
                    .filter((t) => {
                      if (
                        templatesTabFilter === 'favorites' &&
                        !favoriteTemplateIds.includes(t.id)
                      ) {
                        return false;
                      }
                      if (
                        templatesTabFilter === 'published' &&
                        t.status !== 'published'
                      ) {
                        return false;
                      }
                      if (
                        templatesTabFilter === 'drafts' &&
                        t.status !== 'draft'
                      ) {
                        return false;
                      }
                      if (templatesTabSearch.trim()) {
                        const q = templatesTabSearch.toLowerCase();
                        return (
                          t.name.toLowerCase().includes(q) ||
                          (t.category || '').toLowerCase().includes(q)
                        );
                      }
                      return true;
                    })
                    .map((tmpl) => {
                      const isFav = favoriteTemplateIds.includes(tmpl.id);
                      return (
                        <div
                          key={tmpl.id}
                          className="rounded-2xl bg-white border border-[#1D1645]/10 p-4 space-y-3 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                  tmpl.fileType === 'xlsx'
                                    ? 'bg-[#28CFA1]/15 text-[#148F6C]'
                                    : 'bg-[#7048F8]/12 text-[#7048F8]'
                                }`}
                              >
                                {tmpl.fileType === 'xlsx' ? (
                                  <FileSpreadsheet className="w-5 h-5" />
                                ) : (
                                  <FileText className="w-5 h-5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-extrabold text-xs text-[#1D1645] leading-snug">
                                  {tmpl.name}
                                </div>
                                <div className="text-[11px] text-[#6B6785] mt-0.5">
                                  📁 {tmpl.category || 'General'} ·{' '}
                                  {tmpl.fields.length} fields
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => onToggleFavoriteTemplate(tmpl.id)}
                              aria-label={
                                isFav
                                  ? `Unfavorite ${tmpl.name}`
                                  : `Favorite ${tmpl.name}`
                              }
                              className="p-1.5 rounded-lg hover:bg-[#FAF9FF] cursor-pointer shrink-0"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  isFav
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-[#74718B]'
                                }`}
                              />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1D1645]/8">
                            {tmpl.status === 'published' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.play('select');
                                  onSelectedFillTemplateIdsChange([tmpl.id]);
                                  onSelectFillTemplate(tmpl.id);
                                  navigateToTab('create');
                                }}
                                className="flex-1 h-9 rounded-xl bg-[#7048F8] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" />
                                <span>Use Template</span>
                              </button>
                            ) : (
                              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold">
                                Draft Template
                              </span>
                            )}

                            {effectiveRole === 'admin' && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid={`mobile-configure-template-${tmpl.id}`}
                                  onClick={() => {
                                    onOpenEditTemplate(tmpl);
                                    setStudioMobileSection('fields');
                                    openSubScreen('admin_studio');
                                  }}
                                  className="h-9 px-3 rounded-xl border border-[#1D1645]/15 bg-[#FAF9FF] text-xs font-bold text-[#1D1645] flex items-center gap-1 cursor-pointer"
                                >
                                  <GripVertical className="w-3.5 h-3.5 text-[#7048F8]" />
                                  <span>Field Order</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTemplate(tmpl.id)}
                                  aria-label={`Delete ${tmpl.name}`}
                                  className="h-9 px-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </main>
            </div>
          )}

          {/* ================================================================
           * TAB 4: MOBILE ACCOUNT MENU (Matches Screen 7 in Proposal)
           * ============================================================== */}
          {mobileTab === 'account' && (
            <div
              data-testid="mobile-account-screen"
              className="flex-1 flex flex-col"
            >
              <header className="sticky top-0 z-20 bg-white border-b border-[#1D1645]/10 px-4 py-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => navigateToTab('home')}
                  aria-label="Back to Home"
                  className="p-2 -ml-1.5 rounded-xl text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <h1 className="font-extrabold text-base text-[#1D1645]">
                  Account
                </h1>

                <div className="w-8" />
              </header>

              <main className="flex-1 px-4 py-5 space-y-4 max-w-md w-full mx-auto">
                {/* User Identity & Current Organization Card (Matches Screen 7) */}
                <div className="rounded-3xl bg-white border border-[#1D1645]/10 p-4 space-y-4 shadow-2xs">
                  {/* Row 1: User Avatar, Name & Email */}
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#7655F6] to-[#5E38E0] text-white font-extrabold text-base flex items-center justify-center shrink-0">
                      {getAvatarInitials(
                        activeUser.fullName || activeUser.displayName
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        data-testid="mobile-account-user-name"
                        className="font-extrabold text-sm text-[#1D1645] truncate"
                      >
                        {activeUser.fullName || activeUser.displayName}
                      </div>
                      <div
                        data-testid="mobile-account-user-email"
                        className="text-xs text-[#6B6785] truncate"
                      >
                        {activeUser.email}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Organization & Role Pill */}
                  <div className="pt-3 border-t border-[#1D1645]/8 flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-2xl bg-[#7048F8]/12 text-[#7048F8] flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        data-testid="mobile-account-org-name"
                        className="font-extrabold text-xs text-[#1D1645] truncate"
                      >
                        {organizationDisplayName}
                      </div>
                      <span
                        data-testid="mobile-account-role-badge"
                        className="inline-block mt-1 px-2.5 py-0.5 rounded-lg bg-[#7048F8]/12 text-[#7048F8] text-[11px] font-bold"
                      >
                        {effectiveRole === 'admin'
                          ? 'Organization Admin'
                          : 'Organization User'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Test Account / Demo Role Switcher if applicable */}
                {(isDemoMode || isTestOrgAccount) && (
                  <div className="rounded-2xl bg-white border border-[#1D1645]/10 p-3.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D1645]">
                      Workspace View Mode
                    </span>
                    <div className="inline-flex rounded-xl bg-[#FAF9FF] p-1 border border-[#1D1645]/10">
                      <button
                        type="button"
                        onClick={() => onSwitchTestRoleView('admin')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          effectiveRole === 'admin'
                            ? 'bg-[#7048F8] text-white'
                            : 'text-[#6B6785]'
                        }`}
                      >
                        Admin View
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchTestRoleView('user')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          effectiveRole === 'user'
                            ? 'bg-[#28CFA1] text-[#0D3B2E]'
                            : 'text-[#6B6785]'
                        }`}
                      >
                        User View
                      </button>
                    </div>
                  </div>
                )}

                {/* Account Menu Actions List (Matches Screen 7 in Proposal) */}
                <div className="rounded-3xl bg-white border border-[#1D1645]/10 divide-y divide-[#1D1645]/8 overflow-hidden shadow-2xs">
                  <button
                    type="button"
                    data-testid="mobile-menu-switch-account"
                    onClick={() => openSubScreen('switch_account')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <RefreshCw className="w-4 h-4 text-[#1D1645]" />
                      <span className="font-bold text-sm text-[#1D1645]">
                        Switch Account
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B6785]" />
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-menu-my-organization"
                    onClick={() => openSubScreen('my_organization')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="w-4 h-4 text-[#1D1645]" />
                      <span className="font-bold text-sm text-[#1D1645]">
                        My Organization
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B6785]" />
                  </button>

                  {effectiveRole === 'admin' && (
                    <button
                      type="button"
                      data-testid="mobile-menu-users"
                      onClick={() => openSubScreen('users')}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <Users className="w-4 h-4 text-[#1D1645]" />
                        <span className="font-bold text-sm text-[#1D1645]">
                          Users
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#6B6785]" />
                    </button>
                  )}

                  {effectiveRole === 'admin' && (
                    <button
                      type="button"
                      data-testid="mobile-menu-settings"
                      onClick={() => openSubScreen('settings')}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <Settings className="w-4 h-4 text-[#1D1645]" />
                        <span className="font-bold text-sm text-[#1D1645]">
                          Settings
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#6B6785]" />
                    </button>
                  )}

                  {!isInstalled && (
                    <button
                      type="button"
                      data-testid="mobile-menu-install-pwa"
                      onClick={openInstallAndroidGuide}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <Smartphone className="w-4 h-4 text-[#7048F8]" />
                        <span className="font-bold text-sm text-[#7048F8]">
                          Install Android App
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7048F8]" />
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="mobile-menu-help"
                    onClick={() => openSubScreen('help')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <HelpCircle className="w-4 h-4 text-[#1D1645]" />
                      <span className="font-bold text-sm text-[#1D1645]">
                        Help &amp; Support
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6B6785]" />
                  </button>

                  <button
                    type="button"
                    data-testid="mobile-account-logout-btn"
                    onClick={onSignOut}
                    className="w-full px-4 py-3.5 flex items-center gap-3 hover:bg-rose-50 text-rose-600 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-600" />
                    <span className="font-extrabold text-sm">
                      {isDemoMode ? 'Exit Demo' : 'Logout'}
                    </span>
                  </button>
                </div>
              </main>
            </div>
          )}
        </>
      )}

      {/* ====================================================================
       * SCREEN 3: FOLDER-BASED TEMPLATE SELECTION BOTTOM SHEET
       * ================================================================== */}
      {templateSheetOpen && (
        <div
          data-testid="mobile-template-bottom-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Select Templates"
          className="fixed inset-0 z-40 bg-[#1D1645]/55 backdrop-blur-2xs flex flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setTemplateSheetOpen(false);
            }
          }}
        >
          <div
            data-testid="mobile-template-bottom-sheet"
            className="w-full max-w-md mx-auto max-h-[82dvh] rounded-t-3xl bg-white flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200"
          >
            {/* Grab Handle + Header */}
            <div className="pt-3 px-5 pb-3 border-b border-[#1D1645]/8 space-y-3 shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#1D1645]/15 mx-auto" />
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-base text-[#1D1645]">
                  Select Templates
                </h2>
                <button
                  type="button"
                  data-testid="mobile-sheet-close-btn"
                  onClick={() => setTemplateSheetOpen(false)}
                  aria-label="Close Select Templates"
                  className="p-1.5 rounded-xl text-[#6B6785] hover:bg-[#F7F6FF] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Search Input inside Bottom Sheet */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="mobile-sheet-search-input"
                  value={sheetSearchQuery}
                  onChange={(e) => setSheetSearchQuery(e.target.value)}
                  placeholder="Search templates..."
                  className="w-full h-10 rounded-xl border border-[#1D1645]/12 bg-[#FAF9FF] pl-10 pr-3.5 text-xs font-medium text-[#1D1645] focus:border-[#7048F8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Folder-Grouped Templates Scroll Area */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
              {sheetFolderData.folders.map((folder) => {
                const isExpanded =
                  Boolean(sheetSearchQuery.trim()) ||
                  Boolean(expandedSheetFolders[folder.folderName]);

                return (
                  <div
                    key={folder.folderName}
                    className="rounded-2xl border border-[#1D1645]/10 bg-[#FAF9FF]/60 overflow-hidden"
                  >
                    <button
                      type="button"
                      data-testid={`mobile-sheet-folder-${folder.folderName}`}
                      onClick={() =>
                        setExpandedSheetFolders((prev) => ({
                          ...prev,
                          [folder.folderName]: !isExpanded,
                        }))
                      }
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F2EEFF]/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-[#6B6785] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#6B6785] shrink-0" />
                        )}
                        <Folder className="w-4 h-4 text-amber-500 fill-amber-400/80 shrink-0" />
                        <span className="font-extrabold text-xs text-[#1D1645] truncate">
                          {folder.isUncategorized
                            ? 'General Documents'
                            : folder.folderName}
                        </span>
                        <span className="text-xs font-semibold text-[#6B6785] shrink-0">
                          ({folder.templates.length})
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[#6B6785] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#6B6785] shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="bg-white border-t border-[#1D1645]/8 divide-y divide-[#1D1645]/6">
                        {folder.templates.map((tmpl) => {
                          const checked = selectedFillTemplateIds.includes(
                            tmpl.id
                          );
                          return (
                            <button
                              key={tmpl.id}
                              type="button"
                              data-testid={`mobile-sheet-template-${tmpl.id}`}
                              onClick={() =>
                                handleToggleTemplateSelection(tmpl.id)
                              }
                              className="w-full pl-9 pr-4 py-3 flex items-center gap-3 text-left hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-[#7048F8] shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-[#74718B] shrink-0" />
                              )}
                              <span
                                className={`text-xs truncate flex-1 ${
                                  checked
                                    ? 'font-extrabold text-[#1D1645]'
                                    : 'font-medium text-[#1D1645]'
                                }`}
                              >
                                {tmpl.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Sheet Sticky Footer: <N> Templates Selected | [Done] */}
            <div className="px-5 py-3.5 bg-white border-t border-[#1D1645]/10 flex items-center justify-between gap-3 shrink-0">
              <span
                data-testid="mobile-sheet-selected-count"
                className="font-extrabold text-xs text-[#1D1645]"
              >
                {selectedFillTemplateIds.length} Template
                {selectedFillTemplateIds.length === 1 ? '' : 's'} Selected
              </span>

              <button
                type="button"
                data-testid="mobile-sheet-done-btn"
                onClick={() => {
                  soundManager.play('click');
                  setTemplateSheetOpen(false);
                }}
                className="px-6 py-2.5 rounded-xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Map Data from Reference File Modal on Mobile */}
      {showMapModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Map Data from File"
          className="fixed inset-0 z-50 bg-[#1D1645]/55 backdrop-blur-2xs flex flex-col justify-end"
        >
          <div className="w-full max-w-md mx-auto rounded-t-3xl bg-white p-5 space-y-4 max-h-[80dvh] flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base text-[#1D1645]">
                Map Data from File
              </h2>
              <button
                type="button"
                onClick={() => setShowMapModal(false)}
                className="p-1.5 rounded-xl text-[#6B6785]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              ref={mapFileInputRef}
              type="file"
              accept=".docx,.xlsx,.csv,.json,.txt"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setMapError(null);
                setMapFileName(file.name);
                try {
                  const ab = await file.arrayBuffer();
                  const uint8 = new Uint8Array(ab);
                  let bin = '';
                  for (let i = 0; i < uint8.byteLength; i++) {
                    bin += String.fromCharCode(uint8[i]);
                  }
                  const b64 = btoa(bin);
                  const mergedList = combinedFields.map((cf) => cf.mergedField);
                  const res =
                    await extractAndMatchFormValuesFromReferenceFile({
                      fileName: file.name,
                      fileBase64: b64,
                      fields: mergedList,
                      currentValues: effectiveFormValues,
                    });
                  setMapCandidates(
                    res.matchedItems.map((m) => ({ ...m, selected: true }))
                  );
                } catch {
                  setMapError('Could not read reference file.');
                }
              }}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => mapFileInputRef.current?.click()}
                className="h-10 rounded-xl bg-[#7048F8] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choose File</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSampleReferenceForMapping}
                className="h-10 rounded-xl border border-[#7048F8]/30 text-[#7048F8] text-xs font-bold cursor-pointer"
              >
                Load Sample Data
              </button>
            </div>

            {mapError && (
              <div className="p-3 rounded-xl bg-rose-50 text-xs text-rose-700">
                {mapError}
              </div>
            )}

            {mapCandidates.length > 0 && (
              <div className="flex-1 overflow-y-auto space-y-2 border-t border-[#1D1645]/8 pt-3">
                {mapCandidates.map((item, idx) => (
                  <label
                    key={item.fieldKey}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF9FF] text-xs cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#1D1645] truncate">
                        {item.fieldLabel}
                      </div>
                      <div className="text-[#7048F8] truncate">
                        {item.suggestedValue}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={() =>
                        setMapCandidates((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, selected: !c.selected } : c
                          )
                        )
                      }
                      className="rounded text-[#7048F8]"
                    />
                  </label>
                ))}
              </div>
            )}

            {mapCandidates.length > 0 && (
              <button
                type="button"
                onClick={handleApplyMappedCandidates}
                className="w-full h-11 rounded-2xl bg-[#28CFA1] text-[#0D3B2E] text-xs font-extrabold cursor-pointer"
              >
                Apply Mapped Values ({mapCandidates.filter((c) => c.selected).length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Android & iOS Install App Instructions Bottom Sheet */}
      {showIOSInstallGuide && (
        <div
          data-testid="mobile-install-android-guide-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Install Doczi on Android"
          className="fixed inset-0 z-50 bg-[#1D1645]/55 backdrop-blur-2xs flex flex-col justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowIOSInstallGuide(false);
            }
          }}
        >
          <div className="w-full max-w-md mx-auto rounded-t-3xl bg-white p-5 pb-7 space-y-4 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="w-10 h-1 rounded-full bg-[#1D1645]/15 mx-auto" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#7C56FF] to-[#5C32E8] text-white flex items-center justify-center shadow-xs">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#1D1645]">
                    Install Doczi on Android
                  </h3>
                  <p className="text-[11px] font-medium text-[#6B6785]">
                    Standalone Android App (PWA)
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="mobile-install-guide-close-btn"
                onClick={() => setShowIOSInstallGuide(false)}
                className="p-1.5 rounded-xl text-[#6B6785] hover:bg-[#F7F6FF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isEmbeddedInIframe && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                <div className="font-extrabold">
                  Open Deployed URL directly in Chrome
                </div>
                <p className="leading-relaxed">
                  You are currently viewing inside an embedded preview frame. To
                  install Doczi as an Android app, open{' '}
                  <strong className="font-mono">
                    https://doczi-maddy.ai.studio
                  </strong>{' '}
                  directly in Chrome on your Android phone.
                </p>
              </div>
            )}

            {isIOS ? (
              <div className="rounded-2xl bg-[#FAF9FF] border border-[#1D1645]/10 p-4 space-y-2.5 text-xs text-[#1D1645]">
                <div className="font-extrabold text-[#7048F8]">
                  iPhone / iPad Safari Steps:
                </div>
                <p className="leading-relaxed text-[#6B6785]">
                  1. Tap the <strong>Share</strong> icon at the bottom of
                  Safari.
                  <br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  <br />
                  3. Tap <strong>Add</strong> in the top-right corner.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAF9FF] border border-[#1D1645]/10 p-4 space-y-2.5 text-xs text-[#1D1645]">
                <div className="font-extrabold text-[#7048F8]">
                  Chrome on Android Installation Steps:
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-[#1D1645] font-medium leading-relaxed">
                  <li>
                    Open <strong>https://doczi-maddy.ai.studio</strong> in{' '}
                    <strong>Google Chrome</strong> on your Android phone.
                  </li>
                  <li>
                    Tap the <strong>three-dot menu (⋮)</strong> in the
                    top-right corner of Chrome.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> (or{' '}
                    <strong>Add to Home screen</strong>).
                  </li>
                  <li>
                    Confirm by tapping <strong>Install</strong> — Doczi will
                    launch full-screen from your Android home screen and app
                    drawer.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowIOSInstallGuide(false);
                  }}
                  className="flex-1 h-11 rounded-2xl bg-[#7048F8] hover:bg-[#5E38E0] text-white text-xs font-extrabold shadow-xs cursor-pointer"
                >
                  Install Now
                </button>
              )}
              <button
                type="button"
                data-testid="mobile-install-guide-got-it-btn"
                onClick={() => setShowIOSInstallGuide(false)}
                className="flex-1 h-11 rounded-2xl bg-[#1D1645] text-white text-xs font-extrabold cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
       * FIXED ANDROID-STYLE BOTTOM NAVIGATION BAR (Home, Create, Templates, Account)
       * ================================================================== */}
      <nav
        data-testid="mobile-bottom-nav"
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#1D1645]/10 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_20px_rgba(29,22,69,0.06)]"
      >
        {(
          [
            {
              id: 'home',
              label: 'Home',
              icon: Home,
              testId: 'mobile-nav-tab-home',
            },
            {
              id: 'create',
              label: 'Create',
              icon: FilePlus2,
              testId: 'mobile-nav-tab-create',
            },
            {
              id: 'templates',
              label: 'Templates',
              icon: Folder,
              testId: 'mobile-nav-tab-templates',
            },
            {
              id: 'account',
              label: 'Account',
              icon: User,
              testId: 'mobile-nav-tab-account',
            },
          ] as const
        ).map((item) => {
          const IconComponent = item.icon;
          const isActive = mobileTab === item.id && subScreen === 'none';
          return (
            <button
              key={item.id}
              type="button"
              data-testid={item.testId}
              onClick={() => navigateToTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-4 py-1.5 rounded-2xl transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#7048F8]'
                  : 'text-[#6B6785] hover:text-[#1D1645]'
              }`}
            >
              <IconComponent
                className={`w-5 h-5 ${
                  isActive ? 'stroke-[2.5]' : 'stroke-[1.9]'
                }`}
              />
              <span
                className={`text-[11px] ${
                  isActive ? 'font-extrabold' : 'font-semibold'
                }`}
              >
                {item.label}
              </span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 w-7 h-0.5 rounded-full bg-[#7048F8]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Full-Screen Mobile Generating & Direct Word Preview Modal (Screens 5 & 6) */}
      <DocumentPreviewModal
        isOpen={previewModalOpen}
        items={previewItems}
        activeIndex={previewActiveIndex}
        onSelectIndex={setPreviewActiveIndex}
        processingStage={previewStage}
        processingDetail={previewStageDetail}
        fatalError={previewFatalError}
        zipBase64={batchZipData.zipBase64}
        zipFileName={batchZipData.zipFileName}
        onDownloadOriginal={(item) => {
          if (item.fileBlob) {
            triggerBlobDownload(item.fileBlob, item.outputFileName);
          } else if (item.fileBase64) {
            triggerBase64Download(
              item.fileBase64,
              item.outputFileName,
              item.fileType
            );
          }
        }}
        onDownloadAllZip={
          batchZipData.zipBase64 && batchZipData.zipFileName
            ? () =>
                triggerBase64Download(
                  batchZipData.zipBase64!,
                  batchZipData.zipFileName!,
                  'zip'
                )
            : undefined
        }
        onRetryGeneration={handleRunMobileGeneration}
        onClose={() => setPreviewModalOpen(false)}
        reducedMotion={reducedMotion}
      />
    </div>
  );
};
