import React, { useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  Users,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AuthorizedWorkspaceOption,
  DocumentTemplate,
  GeneratedDocumentRecord,
  OrganizationInvitationRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  OrgRole,
  TemplateStatus,
  UserProfileRecord,
} from '../types/doczi.ts';
import { PlayfulButton } from './PlayfulUI.tsx';
import { triggerBase64Download } from './DocumentGeneratorView.tsx';
import { createBatchZipBase64 } from '../utils/documentEngine.ts';
import { soundManager } from '../utils/soundManager.ts';
import {
  type BrandedInvitationEmail,
  buildInvitationEmailContent,
  countActiveAdministrators,
  normalizeMemberStatus,
  normalizeOrgRole,
  validateMemberRemoval,
  validateMemberRoleChange,
  validateMemberStatusChange,
} from '../utils/authOrganizationEngine.ts';
import { getInvitationPreviewUrl } from '../utils/workspaceStore.ts';

/* ============================================================================
 * 1. TEMPLATE LIBRARY VIEW ("My Templates" / "Your Template Studio")
 * ========================================================================== */

interface TemplateLibraryViewProps {
  templates: DocumentTemplate[];
  canManageTemplates: boolean;
  onStartUploadNew: () => void;
  onOpenEditTemplate: (template: DocumentTemplate) => void;
  onOpenFillTemplate: (template: DocumentTemplate) => void;
  onRenameTemplate: (templateId: string, newName: string) => Promise<void>;
  onDuplicateTemplate: (template: DocumentTemplate) => Promise<void>;
  onChangeTemplateStatus: (
    templateId: string,
    nextStatus: TemplateStatus
  ) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  reducedMotion?: boolean;
}

export const TemplateLibraryView: React.FC<TemplateLibraryViewProps> = ({
  templates,
  canManageTemplates,
  onStartUploadNew,
  onOpenEditTemplate,
  onOpenFillTemplate,
  onRenameTemplate,
  onDuplicateTemplate,
  onChangeTemplateStatus,
  onDeleteTemplate,
  reducedMotion = false,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | TemplateStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleTemplates = templates.filter((tmpl) => {
    if (!canManageTemplates && tmpl.status !== 'published') return false;
    if (statusFilter !== 'all' && tmpl.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        tmpl.name.toLowerCase().includes(q) ||
        tmpl.description.toLowerCase().includes(q) ||
        tmpl.fileName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleConfirmRename = async (templateId: string) => {
    const trimmed = renameText.trim();
    if (!trimmed) return;
    await onRenameTemplate(templateId, trimmed);
    soundManager.play('saveSuccess');
    setRenamingId(null);
    setRenameText('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-[#1D1645]">
            {canManageTemplates ? 'My Templates' : 'Published Templates'}
          </h2>
          <p className="text-sm text-[#74718B] mt-0.5">
            {canManageTemplates
              ? 'Upload Word (.docx) and Excel (.xlsx) templates, configure smart form fields, and publish for your organization.'
              : 'Choose a published template to fill and generate your document.'}
          </p>
        </div>

        {canManageTemplates && (
          <PlayfulButton
            variant="primary"
            celebratory
            onClick={onStartUploadNew}
            reducedMotion={reducedMotion}
          >
            + Upload Template
          </PlayfulButton>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="rounded-2xl bg-white border border-[#1D1645]/8 shadow-2xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates by name or filename..."
            aria-label="Search templates"
            className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-9 pr-3.5 py-2 text-xs text-[#1D1645] placeholder:text-[#74718B]/70 focus:border-[#7048F8] focus:outline-none focus:ring-2 focus:ring-[#7048F8]/20"
          />
        </div>

        {canManageTemplates && (
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F7F6FF] border border-[#1D1645]/8"
            role="group"
            aria-label="Filter templates by status"
          >
            {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  soundManager.play('select');
                  setStatusFilter(st);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-[#1D1645] shadow-2xs'
                    : 'text-[#74718B] hover:text-[#1D1645]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Template Grid */}
      {visibleTemplates.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#1D1645]/8 p-12 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="font-extrabold text-lg text-[#1D1645]">
            No matching templates found
          </h3>
          <p className="text-xs text-[#74718B] max-w-md mx-auto">
            {canManageTemplates
              ? 'Upload a Microsoft Word (.docx) or Excel (.xlsx) file with {{placeholders}} to build your first smart form.'
              : 'No published templates match your search right now.'}
          </p>
          {canManageTemplates && (
            <div className="pt-2">
              <PlayfulButton
                variant="primary"
                size="sm"
                onClick={onStartUploadNew}
                reducedMotion={reducedMotion}
                icon={<Plus className="w-4 h-4" />}
              >
                + Upload Template
              </PlayfulButton>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleTemplates.map((tmpl) => {
            const isRenaming = renamingId === tmpl.id;
            const isConfirmingDelete = confirmDeleteId === tmpl.id;

            return (
              <div
                key={tmpl.id}
                className="rounded-3xl bg-white border border-[#1D1645]/8 p-6 flex flex-col justify-between gap-5 shadow-xs hover:shadow-md hover:border-[#7048F8]/35 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        tmpl.fileType === 'docx'
                          ? 'bg-[#397BFF]/12 text-[#397BFF]'
                          : 'bg-[#28CFA1]/15 text-[#148F6C]'
                      }`}
                    >
                      {tmpl.fileType === 'docx' ? (
                        <FileText className="w-6 h-6" />
                      ) : (
                        <FileSpreadsheet className="w-6 h-6" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      {isRenaming ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            aria-label={`New name for ${tmpl.name}`}
                            autoFocus
                            className="flex-1 rounded-lg border border-[#7048F8] px-2.5 py-1 text-sm font-bold text-[#1D1645] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmRename(tmpl.id)}
                            className="p-1.5 rounded-lg bg-[#28CFA1] text-[#0D3B2E] cursor-pointer"
                            aria-label="Save template name"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="p-1.5 rounded-lg bg-[#1D1645]/10 text-[#1D1645] cursor-pointer"
                            aria-label="Cancel rename"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="font-extrabold text-lg tracking-tight text-[#1D1645] truncate">
                          {tmpl.name}
                        </h3>
                      )}

                      <p className="text-xs text-[#74718B] line-clamp-2 mt-1">
                        {tmpl.description ||
                          'Smart document template ready for automated form filling.'}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#74718B] mt-2.5 tabular-nums">
                        <span
                          className={`font-bold capitalize ${
                            tmpl.status === 'published'
                              ? 'text-[#148F6C]'
                              : tmpl.status === 'draft'
                                ? 'text-[#B27B16]'
                                : 'text-[#74718B]'
                          }`}
                        >
                          {tmpl.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tmpl.fileType.toUpperCase()}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tmpl.placeholderCount} fields</span>
                        <span aria-hidden="true">·</span>
                        <span>v{tmpl.version}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {isConfirmingDelete ? (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-800">
                      Permanently delete &quot;{tmpl.name}&quot;?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          soundManager.play('click');
                          await onDeleteTemplate(tmpl.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-white text-[#1D1645] text-xs font-semibold border border-[#1D1645]/15 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3.5 border-t border-[#1D1645]/8">
                    <div className="flex flex-wrap items-center gap-2">
                      {tmpl.status === 'published' && (
                        <PlayfulButton
                          variant="mint"
                          size="sm"
                          onClick={() => onOpenFillTemplate(tmpl)}
                          reducedMotion={reducedMotion}
                          icon={<Sparkles className="w-3.5 h-3.5" />}
                        >
                          Fill &amp; Generate
                        </PlayfulButton>
                      )}
                      {canManageTemplates && (
                        <PlayfulButton
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenEditTemplate(tmpl)}
                          reducedMotion={reducedMotion}
                          icon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          Configure Form
                        </PlayfulButton>
                      )}
                    </div>

                    {canManageTemplates && (
                      <div className="flex flex-wrap items-center gap-1">
                        {tmpl.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.play('publishSuccess');
                              onChangeTemplateStatus(tmpl.id, 'published');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#7048F8] hover:bg-[#7048F8]/10 transition-colors cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.play('click');
                              onChangeTemplateStatus(tmpl.id, 'draft');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
                          >
                            <span>Unpublish</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            soundManager.play('click');
                            setRenamingId(tmpl.id);
                            setRenameText(tmpl.name);
                          }}
                          aria-label={`Rename ${tmpl.name}`}
                          className="px-2 py-1.5 rounded-lg text-xs font-semibold text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                        >
                          Rename
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            soundManager.play('saveSuccess');
                            onDuplicateTemplate(tmpl);
                          }}
                          aria-label={`Duplicate ${tmpl.name}`}
                          className="p-1.5 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                          title="Duplicate Template"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        {tmpl.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={() => {
                              soundManager.play('click');
                              onChangeTemplateStatus(tmpl.id, 'archived');
                            }}
                            aria-label={`Archive ${tmpl.name}`}
                            className="p-1.5 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                            title="Archive Template"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            soundManager.play('click');
                            setConfirmDeleteId(tmpl.id);
                          }}
                          aria-label={`Delete ${tmpl.name}`}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete Template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. DOCUMENT HISTORY VIEW ("Document History" / "My Documents")
 * ========================================================================== */

interface DocumentHistoryViewProps {
  documents: GeneratedDocumentRecord[];
  isAdminView: boolean;
  currentUserUid: string;
  reducedMotion?: boolean;
}

export const DocumentHistoryView: React.FC<DocumentHistoryViewProps> = ({
  documents,
  isAdminView,
  currentUserUid,
  reducedMotion = false,
}) => {
  const [search, setSearch] = useState('');

  const scopedDocs = documents.filter((docRecord) => {
    if (!isAdminView && docRecord.generatedByUid !== currentUserUid) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        docRecord.templateName.toLowerCase().includes(q) ||
        docRecord.outputFileName.toLowerCase().includes(q) ||
        docRecord.generatedByName.toLowerCase().includes(q) ||
        docRecord.valuesSummary.toLowerCase().includes(q) ||
        (docRecord.batchId && docRecord.batchId.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleDownloadBatchZip = async (batchId: string) => {
    const batchDocs = scopedDocs.filter(
      (d) => d.batchId === batchId && d.fileBase64
    );
    if (batchDocs.length === 0) return;
    soundManager.play('download');
    const zipB64 = await createBatchZipBase64(
      batchDocs.map((d) => ({
        fileName: d.outputFileName,
        base64: d.fileBase64,
      }))
    );
    triggerBase64Download(
      zipB64,
      `Doczi_${batchId}_${batchDocs.length}_Documents.zip`,
      'zip'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-[#1D1645]">
            {isAdminView ? 'Document History' : 'My Documents'}
          </h2>
          <p className="text-sm text-[#74718B] mt-0.5">
            {isAdminView
              ? 'Audit log of individual and multi-template batch documents generated across your organization.'
              : 'Download or review individual and batch documents you have generated.'}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history or batch ID..."
            aria-label="Search document history"
            className="w-full rounded-xl border border-[#1D1645]/12 bg-white pl-9 pr-3.5 py-2 text-xs text-[#1D1645] focus:border-[#7048F8] focus:outline-none"
          />
        </div>
      </div>

      {scopedDocs.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#1D1645]/8 p-12 text-center space-y-2 shadow-xs">
          <p className="font-bold text-lg text-[#1D1645]">
            No generated documents yet
          </p>
          <p className="text-xs text-[#74718B] max-w-md mx-auto">
            Fill one or more published templates in Create Document and your completed Word and Excel files will appear here for instant download.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1D1645]/8 bg-[#F7F6FF]/80 text-xs font-bold text-[#74718B]">
                  <th className="py-3.5 px-5">Document &amp; Template</th>
                  <th className="py-3.5 px-5">Entered Values Summary</th>
                  <th className="py-3.5 px-5">Generated By</th>
                  <th className="py-3.5 px-5">Date</th>
                  <th className="py-3.5 px-5 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1645]/8 text-xs">
                {scopedDocs.map((docItem) => {
                  const batchCount = docItem.batchId
                    ? scopedDocs.filter((d) => d.batchId === docItem.batchId).length
                    : 1;
                  return (
                    <tr
                      key={docItem.id}
                      className="hover:bg-[#F7F6FF]/50 transition-colors"
                    >
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          {docItem.outputFormat === 'docx' ? (
                            <FileText className="w-4 h-4 text-[#397BFF] shrink-0" />
                          ) : (
                            <FileSpreadsheet className="w-4 h-4 text-[#148F6C] shrink-0" />
                          )}
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-[#1D1645]">
                                {docItem.outputFileName}
                              </span>
                              {docItem.batchId &&
                                (docItem.batchSize || batchCount) > 1 && (
                                  <span
                                    className="px-2 py-0.5 rounded-md bg-[#7048F8]/10 text-[#7048F8] font-mono text-[10px] font-bold"
                                    title={`Batch ID: ${docItem.batchId}`}
                                  >
                                    Batch ({docItem.batchSize || batchCount} docs)
                                  </span>
                                )}
                            </div>
                            <div className="text-[#74718B]">
                              {docItem.templateName} · v{docItem.templateVersion} · .
                              {docItem.outputFormat.toUpperCase()}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5 text-[#74718B] max-w-xs truncate">
                        {docItem.valuesSummary}
                      </td>
                      <td className="py-4 px-5 text-[#1D1645]">
                        <div className="font-semibold">{docItem.generatedByName}</div>
                        <div className="text-[#74718B]">
                          {docItem.generatedByEmail}
                        </div>
                      </td>
                      <td className="py-4 px-5 text-[#74718B] font-mono tabular-nums whitespace-nowrap">
                        {docItem.createdAt.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-4 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <PlayfulButton
                            variant="secondary"
                            size="sm"
                            soundEvent="download"
                            reducedMotion={reducedMotion}
                            onClick={() =>
                              triggerBase64Download(
                                docItem.fileBase64,
                                docItem.outputFileName,
                                docItem.outputFormat
                              )
                            }
                            icon={<Download className="w-3.5 h-3.5" />}
                          >
                            .{docItem.outputFormat.toUpperCase()}
                          </PlayfulButton>
                          {docItem.batchId && batchCount > 1 && (
                            <PlayfulButton
                              variant="mint"
                              size="sm"
                              soundEvent={null}
                              reducedMotion={reducedMotion}
                              onClick={() =>
                                handleDownloadBatchZip(docItem.batchId!)
                              }
                              icon={<Archive className="w-3.5 h-3.5" />}
                            >
                              ZIP ({batchCount})
                            </PlayfulButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. TEAM MEMBERS MANAGEMENT & EMAIL INVITATION SYSTEM (Sections 5, 6, 7)
 * ========================================================================== */

interface TeamMembersViewProps {
  organization: OrganizationRecord;
  members: OrganizationMemberRecord[];
  invitations: OrganizationInvitationRecord[];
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
  onOpenAcceptInvitationFlow?: (params: {
    rawToken: string;
    orgId: string;
    invitationId: string;
  }) => void;
  reducedMotion?: boolean;
}

export const TeamMembersView: React.FC<TeamMembersViewProps> = ({
  organization,
  members,
  invitations,
  onSendInvitation,
  onResendInvitation,
  onRevokeInvitation,
  onUpdateMemberRole,
  onToggleMemberStatus,
  onRemoveMember,
  onOpenAcceptInvitationFlow,
  reducedMotion = false,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'members' | 'invitations'>(
    'members'
  );
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgRole>('user');
  const [inviting, setInviting] = useState(false);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [latestDispatchedEmail, setLatestDispatchedEmail] = useState<{
    emailContent: BrandedInvitationEmail;
    acceptUrl: string;
    invitationId: string;
    orgId: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const activeAdminCount = countActiveAdministrators(members);
  const pendingInviteCount = invitations.filter(
    (i) => i.status === 'Pending'
  ).length;

  const parseInviteParamsFromUrl = (url: string) => {
    try {
      const parsed = new URL(url, window.location.origin);
      const rawToken = parsed.searchParams.get('inviteToken') || '';
      const orgId = parsed.searchParams.get('orgId') || '';
      const invitationId = parsed.searchParams.get('invitationId') || '';
      if (rawToken && orgId && invitationId) {
        return { rawToken, orgId, invitationId };
      }
    } catch {
      // ignore
    }
    return null;
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackSuccess(null);

    setInviting(true);
    try {
      const res = await onSendInvitation({
        email: inviteEmail,
        role: inviteRole,
      });
      if (!res.success) {
        soundManager.play('error');
        setFeedbackError(res.error || 'Could not send invitation.');
        return;
      }

      soundManager.play('saveSuccess');
      setInviteEmail('');
      setInviteRole('user');
      setFeedbackSuccess(
        `Invitation created and prepared for ${res.invitation?.invitedEmail}. This single-use invitation expires in 48 hours.`
      );
      if (res.emailContent && res.acceptUrl && res.invitation) {
        setLatestDispatchedEmail({
          emailContent: res.emailContent,
          acceptUrl: res.acceptUrl,
          invitationId: res.invitation.invitationId,
          orgId: res.invitation.organizationId,
        });
      }
      setActiveSubTab('invitations');
    } finally {
      setInviting(false);
    }
  };

  const handleSafeRoleChange = async (
    member: OrganizationMemberRecord,
    nextRole: OrgRole
  ) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const check = validateMemberRoleChange(
      members,
      member.uid || member.id,
      nextRole
    );
    if (!check.allowed) {
      soundManager.play('error');
      setFeedbackError(check.error || 'Cannot change member role.');
      return;
    }
    soundManager.play('select');
    await onUpdateMemberRole(member.uid || member.id, nextRole);
    setFeedbackSuccess(
      `Updated role for ${member.name} to ${
        nextRole === 'admin' ? 'Administrator' : 'User'
      }.`
    );
  };

  const handleSafeStatusToggle = async (member: OrganizationMemberRecord) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const currentStatus = normalizeMemberStatus(member.status);
    const nextStatus = currentStatus === 'Active' ? 'Deactivated' : 'Active';
    const check = validateMemberStatusChange(
      members,
      member.uid || member.id,
      nextStatus
    );
    if (!check.allowed) {
      soundManager.play('error');
      setFeedbackError(check.error || 'Cannot update member status.');
      return;
    }
    soundManager.play('toggle');
    await onToggleMemberStatus(member.uid || member.id, nextStatus);
    setFeedbackSuccess(
      `${nextStatus === 'Active' ? 'Reactivated' : 'Deactivated'} ${member.name}.`
    );
  };

  const handleSafeRemove = async (member: OrganizationMemberRecord) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const check = validateMemberRemoval(members, member.uid || member.id);
    if (!check.allowed) {
      soundManager.play('error');
      setFeedbackError(check.error || 'Cannot remove member.');
      return;
    }
    soundManager.play('click');
    await onRemoveMember(member.uid || member.id);
    setFeedbackSuccess(`Removed ${member.name} from the organization.`);
  };

  const handleResendInviteClick = async (invitationId: string) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const res = await onResendInvitation(invitationId);
    if (!res.success) {
      soundManager.play('error');
      setFeedbackError(res.error || 'Unable to resend invitation.');
      return;
    }
    soundManager.play('saveSuccess');
    setFeedbackSuccess(
      `Resent invitation to ${res.invitation?.invitedEmail} with a new 48-hour single-use token (prior link invalidated).`
    );
    if (res.emailContent && res.acceptUrl && res.invitation) {
      setLatestDispatchedEmail({
        emailContent: res.emailContent,
        acceptUrl: res.acceptUrl,
        invitationId: res.invitation.invitationId,
        orgId: res.invitation.organizationId,
      });
    }
  };

  const handleRevokeInviteClick = async (invitationId: string) => {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const res = await onRevokeInvitation(invitationId);
    if (!res.success) {
      soundManager.play('error');
      setFeedbackError(res.error || 'Unable to revoke invitation.');
      return;
    }
    soundManager.play('click');
    setFeedbackSuccess('Invitation revoked. Its link can no longer be used.');
    if (latestDispatchedEmail?.invitationId === invitationId) {
      setLatestDispatchedEmail(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + "+ Invite Member" Primary Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-[#1D1645]">
            Team Members
          </h2>
          <p className="text-sm text-[#74718B] mt-0.5">
            Manage Administrators and Users for{' '}
            <strong className="text-[#1D1645]">
              {organization.organizationName || organization.name}
            </strong>
            . Active Administrators: {activeAdminCount}.
          </p>
        </div>

        <PlayfulButton
          variant="primary"
          size="md"
          onClick={() => {
            soundManager.play('click');
            setShowInviteForm((prev) => !prev);
            setFeedbackError(null);
          }}
          reducedMotion={reducedMotion}
          icon={<UserPlus className="w-4 h-4" />}
        >
          + Invite Member
        </PlayfulButton>
      </div>

      {/* Section 6: Invite Member Form */}
      {showInviteForm && (
        <form
          onSubmit={handleInviteSubmit}
          className="rounded-3xl bg-white border border-[#7655F6]/25 shadow-md p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base text-[#1D1645] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#7655F6]" />
              <span>Invite Member by Email</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowInviteForm(false)}
              className="p-1.5 rounded-lg text-[#74718B] hover:text-[#1D1645] cursor-pointer"
              aria-label="Close invite form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-[#74718B]">
            Doczi generates a single-use, 48-hour expiring invitation link and stores only its SHA-256 token hash. Employees set their own private password when accepting.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6">
              <label
                htmlFor="invite-employee-email"
                className="block text-xs font-semibold text-[#1D1645] mb-1.5"
              >
                Employee Email Address
              </label>
              <input
                id="invite-employee-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="employee@company.com"
                required
                className="w-full rounded-xl border border-[#1D1645]/12 bg-white px-3.5 py-2.5 text-xs text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="invite-assign-role"
                className="block text-xs font-semibold text-[#1D1645] mb-1.5"
              >
                Assign Role
              </label>
              <select
                id="invite-assign-role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                className="w-full rounded-xl border border-[#1D1645]/12 bg-[#F7F6FF] px-3 py-2.5 text-xs font-bold text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
              >
                <option value="user">User</option>
                <option value="admin">Administrator</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <PlayfulButton
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                loading={inviting}
                soundEvent={null}
                reducedMotion={reducedMotion}
                icon={<Send className="w-3.5 h-3.5" />}
              >
                Send Invitation
              </PlayfulButton>
            </div>
          </div>
        </form>
      )}

      {/* Feedback Banners */}
      {feedbackError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{feedbackError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="p-1 hover:bg-rose-100 rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {feedbackSuccess && (
        <div className="rounded-2xl bg-[#28CFA1]/15 border border-[#28CFA1]/40 px-4 py-3 text-xs font-semibold text-[#0F523F] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{feedbackSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackSuccess(null)}
            className="p-1 hover:bg-[#28CFA1]/25 rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Branded Invitation Email Dispatch & Preview Card (Section 6) */}
      {latestDispatchedEmail && (
        <div
          data-testid="branded-invitation-email-card"
          className="rounded-3xl bg-white border-2 border-[#7655F6]/25 shadow-lg p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D1645]/8 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#7655F6]/12 text-[#7655F6] flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </span>
              <div>
                <div className="text-xs font-extrabold text-[#1D1645]">
                  Invitation Email Dispatched · Ready for Recipient
                </div>
                <div className="text-[11px] text-[#74718B]">
                  To: <strong>{latestDispatchedEmail.emailContent.to}</strong> · Subject:{' '}
                  <strong>{latestDispatchedEmail.emailContent.subject}</strong>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLatestDispatchedEmail(null)}
              className="text-xs font-semibold text-[#74718B] hover:text-[#1D1645] cursor-pointer"
            >
              Dismiss Preview
            </button>
          </div>

          <div className="rounded-2xl bg-[#F7F6FF] border border-[#1D1645]/10 p-5 space-y-3 text-xs text-[#1D1645]">
            <p>Hello,</p>
            <p>
              You have been invited to join{' '}
              <strong>
                {organization.organizationName || organization.name}
              </strong>{' '}
              on Doczi.
            </p>
            <p>
              Doczi helps your team fill smart forms and generate Word and Excel documents in seconds.
            </p>
            <p>
              Click the button below to accept your invitation and set up your account:
            </p>
            <div className="py-1 flex flex-wrap items-center gap-3">
              {onOpenAcceptInvitationFlow && (
                <PlayfulButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const params = parseInviteParamsFromUrl(
                      latestDispatchedEmail.acceptUrl
                    );
                    if (params) {
                      onOpenAcceptInvitationFlow(params);
                    }
                  }}
                  reducedMotion={reducedMotion}
                  icon={<ExternalLink className="w-3.5 h-3.5" />}
                >
                  Accept Invitation
                </PlayfulButton>
              )}

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(latestDispatchedEmail.acceptUrl);
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#1D1645]/15 text-xs font-bold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#7655F6]" />
                <span>{copiedLink ? 'Copied Link!' : 'Copy Invitation Link'}</span>
              </button>
            </div>
            <p className="text-[#74718B]">
              This invitation will expire in 48 hours.
            </p>
            <p className="text-[#74718B]">
              If you were not expecting this invitation, you can safely ignore this email.
            </p>
            <p className="font-bold text-[#1D1645]">— The Doczi Team</p>
          </div>
        </div>
      )}

      {/* Section 5: Two Tabs — Members | Pending Invitations */}
      <div
        className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-[#1D1645]/8 shadow-2xs"
        role="tablist"
        aria-label="Team Members Tabs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'members'}
          onClick={() => {
            soundManager.play('select');
            setActiveSubTab('members');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            activeSubTab === 'members'
              ? 'bg-[#7655F6] text-white shadow-xs'
              : 'text-[#74718B] hover:text-[#1D1645]'
          }`}
        >
          Members ({members.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'invitations'}
          onClick={() => {
            soundManager.play('select');
            setActiveSubTab('invitations');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            activeSubTab === 'invitations'
              ? 'bg-[#7655F6] text-white shadow-xs'
              : 'text-[#74718B] hover:text-[#1D1645]'
          }`}
        >
          Pending Invitations ({pendingInviteCount})
        </button>
      </div>

      {/* TAB 1: MEMBERS TABLE (Section 5) */}
      {activeSubTab === 'members' && (
        <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1D1645]/8 bg-[#F7F6FF]/80 text-xs font-bold text-[#74718B]">
                  <th className="py-3.5 px-5">Member Name</th>
                  <th className="py-3.5 px-5">Email Address</th>
                  <th className="py-3.5 px-5">Role</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5">Date Joined</th>
                  <th className="py-3.5 px-5 text-right">Available Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D1645]/8 text-xs">
                {members.map((member) => {
                  const normalizedRole = normalizeOrgRole(member.role);
                  const normalizedStatus = normalizeMemberStatus(member.status);
                  return (
                    <tr
                      key={member.uid || member.id}
                      className="hover:bg-[#F7F6FF]/50"
                    >
                      <td className="py-4 px-5 font-bold text-[#1D1645]">
                        {member.name}
                      </td>
                      <td className="py-4 px-5 text-[#74718B]">{member.email}</td>
                      <td className="py-4 px-5">
                        <select
                          value={normalizedRole}
                          onChange={(e) =>
                            handleSafeRoleChange(
                              member,
                              e.target.value as OrgRole
                            )
                          }
                          aria-label={`Change Member Role for ${member.name}`}
                          className="rounded-lg border border-[#1D1645]/12 bg-[#F7F6FF] px-2.5 py-1 text-xs font-bold text-[#1D1645]"
                        >
                          <option value="admin">Administrator</option>
                          <option value="user">User</option>
                        </select>
                      </td>
                      <td className="py-4 px-5">
                        <span
                          className={`font-bold ${
                            normalizedStatus === 'Active'
                              ? 'text-[#148F6C]'
                              : 'text-rose-600'
                          }`}
                        >
                          {normalizedStatus}
                        </span>
                      </td>
                      <td className="py-4 px-5 font-mono tabular-nums text-[#74718B]">
                        {(member.joinedAt || member.createdAt).slice(0, 10)}
                      </td>
                      <td className="py-4 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSafeStatusToggle(member)}
                            className="px-2.5 py-1 rounded-lg border border-[#1D1645]/12 text-xs font-semibold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                          >
                            {normalizedStatus === 'Active'
                              ? 'Deactivate Member'
                              : 'Reactivate Member'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSafeRemove(member)}
                            aria-label={`Remove Membership for ${member.name}`}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            Remove Membership
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PENDING INVITATIONS TABLE (Section 7) */}
      {activeSubTab === 'invitations' && (
        <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs overflow-hidden">
          {invitations.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="font-bold text-base text-[#1D1645]">
                No invitations sent yet
              </p>
              <p className="text-xs text-[#74718B] max-w-md mx-auto">
                Click &quot;+ Invite Member&quot; above to invite an employee or administrator by email.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1D1645]/8 bg-[#F7F6FF]/80 text-xs font-bold text-[#74718B]">
                    <th className="py-3.5 px-5">Email Address</th>
                    <th className="py-3.5 px-5">Assigned Role</th>
                    <th className="py-3.5 px-5">Invited By</th>
                    <th className="py-3.5 px-5">Date Sent</th>
                    <th className="py-3.5 px-5">Expiration Date</th>
                    <th className="py-3.5 px-5">Invitation Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D1645]/8 text-xs">
                  {invitations.map((inv) => {
                    const previewUrl = getInvitationPreviewUrl(inv.invitationId);
                    return (
                      <tr
                        key={inv.invitationId}
                        className="hover:bg-[#F7F6FF]/50"
                      >
                        <td className="py-4 px-5 font-bold text-[#1D1645]">
                          {inv.invitedEmail}
                        </td>
                        <td className="py-4 px-5 font-semibold text-[#7655F6]">
                          {normalizeOrgRole(inv.role) === 'admin'
                            ? 'Administrator'
                            : 'User'}
                        </td>
                        <td className="py-4 px-5 text-[#74718B]">
                          {inv.invitedByName || inv.invitedByEmail || inv.invitedBy}
                        </td>
                        <td className="py-4 px-5 font-mono tabular-nums text-[#74718B]">
                          {inv.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-4 px-5 font-mono tabular-nums text-[#74718B]">
                          {inv.expiresAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`font-bold ${
                              inv.status === 'Pending'
                                ? 'text-[#397BFF]'
                                : inv.status === 'Accepted'
                                  ? 'text-[#148F6C]'
                                  : inv.status === 'Expired'
                                    ? 'text-[#B27B16]'
                                    : 'text-rose-600'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {inv.status === 'Pending' && previewUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  const emailContent = buildInvitationEmailContent({
                                    organizationName:
                                      organization.organizationName ||
                                      organization.name,
                                    invitedEmail: inv.invitedEmail,
                                    acceptUrl: previewUrl,
                                  });
                                  setLatestDispatchedEmail({
                                    emailContent,
                                    acceptUrl: previewUrl,
                                    invitationId: inv.invitationId,
                                    orgId: inv.organizationId,
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#7655F6]/10 text-[#7655F6] text-xs font-bold hover:bg-[#7655F6]/20 cursor-pointer"
                              >
                                View Email
                              </button>
                            )}

                            {inv.status !== 'Accepted' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleResendInviteClick(inv.invitationId)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#1D1645]/12 text-xs font-semibold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Resend Invitation</span>
                              </button>
                            )}

                            {inv.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRevokeInviteClick(inv.invitationId)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Revoke Invitation</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. ORGANIZATION SETTINGS VIEW (Section 4 — Administrator Workspace)
 * ========================================================================== */

interface OrganizationSettingsViewProps {
  organization: OrganizationRecord;
  onUpdateOrganizationSettings: (payload: {
    organizationName: string;
    contactPerson: string;
    contactMobile: string;
  }) => Promise<void>;
  soundEnabled: boolean;
  soundVolume: number;
  onToggleSound: () => void;
  onVolumeChange: (val: number) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
}

export const OrganizationSettingsView: React.FC<
  OrganizationSettingsViewProps
> = ({
  organization,
  onUpdateOrganizationSettings,
  soundEnabled,
  soundVolume,
  onToggleSound,
  onVolumeChange,
  reducedMotion,
  onToggleReducedMotion,
}) => {
  const [orgName, setOrgName] = useState(
    organization.organizationName || organization.name
  );
  const [contactPerson, setContactPerson] = useState(
    organization.contactPerson || ''
  );
  const [contactMobile, setContactMobile] = useState(
    organization.contactMobile || organization.contactPhone || ''
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    setSaving(true);
    try {
      await onUpdateOrganizationSettings({
        organizationName: orgName.trim(),
        contactPerson: contactPerson.trim(),
        contactMobile: contactMobile.trim(),
      });
      soundManager.play('saveSuccess');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-[#1D1645]">
          Organization Settings
        </h2>
        <p className="text-sm text-[#74718B] mt-0.5">
          Manage your organization profile, contact details, and workspace preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Organization Details Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#1D1645]/8 pb-3">
            <h3 className="font-extrabold text-lg text-[#1D1645] flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#7655F6]" />
              <span>Organization Profile</span>
            </h3>
            <span className="px-2.5 py-1 rounded-lg bg-[#28CFA1]/15 text-[#0F523F] text-xs font-bold">
              {organization.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="settings-org-name"
                className="block text-xs font-semibold text-[#1D1645] mb-1"
              >
                Organization Name
              </label>
              <input
                id="settings-org-name"
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                required
                className="w-full rounded-xl border border-[#1D1645]/12 bg-white px-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-org-id"
                className="block text-xs font-semibold text-[#1D1645] mb-1"
              >
                Organization ID (Auto-Generated)
              </label>
              <input
                id="settings-org-id"
                type="text"
                value={organization.organizationId}
                readOnly
                className="w-full rounded-xl border border-[#1D1645]/10 bg-[#F7F6FF] px-3.5 py-2.5 text-xs font-mono text-[#74718B]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-org-email"
                className="block text-xs font-semibold text-[#1D1645] mb-1"
              >
                Registered Email Address
              </label>
              <input
                id="settings-org-email"
                type="email"
                value={organization.registeredEmail || organization.contactEmail}
                readOnly
                className="w-full rounded-xl border border-[#1D1645]/10 bg-[#F7F6FF] px-3.5 py-2.5 text-xs text-[#74718B]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-contact-person"
                className="block text-xs font-semibold text-[#1D1645] mb-1"
              >
                Contact Person Name
              </label>
              <input
                id="settings-contact-person"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Contact Person"
                className="w-full rounded-xl border border-[#1D1645]/12 bg-white px-3.5 py-2.5 text-xs text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-contact-mobile"
                className="block text-xs font-semibold text-[#1D1645] mb-1"
              >
                Mobile Number
              </label>
              <input
                id="settings-contact-mobile"
                type="tel"
                value={contactMobile}
                onChange={(e) => setContactMobile(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="w-full rounded-xl border border-[#1D1645]/12 bg-white px-3.5 py-2.5 text-xs text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <PlayfulButton
              type="submit"
              variant="primary"
              size="md"
              loading={saving}
              reducedMotion={reducedMotion}
              icon={<Check className="w-4 h-4" />}
            >
              Save Organization Settings
            </PlayfulButton>
          </div>
        </form>

        {/* Sound & Accessibility Settings */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs p-6 space-y-4">
            <h3 className="font-extrabold text-lg text-[#1D1645] flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-[#7048F8]" />
              <span>Sound &amp; Motion</span>
            </h3>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1D1645]">
                Sound Effects ({soundEnabled ? 'Enabled' : 'Muted'})
              </span>
              <button
                type="button"
                onClick={onToggleSound}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  soundEnabled
                    ? 'bg-[#28CFA1] text-[#0D3B2E]'
                    : 'bg-[#F7F6FF] text-[#1D1645] border border-[#1D1645]/10'
                }`}
              >
                {soundEnabled ? 'Turn Sound Off' : 'Turn Sound On'}
              </button>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="org-sound-volume"
                className="flex items-center justify-between text-xs font-bold text-[#1D1645]"
              >
                <span>Effect Volume</span>
                <span className="font-mono tabular-nums">
                  {Math.round(soundVolume * 100)}%
                </span>
              </label>
              <input
                id="org-sound-volume"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="w-full accent-[#7048F8]"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#1D1645]/8">
              <span className="text-xs font-bold text-[#1D1645]">
                Reduced Motion ({reducedMotion ? 'On' : 'Off'})
              </span>
              <button
                type="button"
                onClick={onToggleReducedMotion}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  reducedMotion
                    ? 'bg-[#7048F8] text-white'
                    : 'bg-[#F7F6FF] text-[#1D1645] border border-[#1D1645]/10'
                }`}
              >
                {reducedMotion ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. USER PROFILE VIEW (Section 9 — Organization User Workspace "Profile")
 * ========================================================================== */

interface UserProfileViewProps {
  user: UserProfileRecord;
  organization: OrganizationRecord;
  membership: OrganizationMemberRecord | undefined;
  onUpdateProfileName: (fullName: string) => Promise<void>;
  soundEnabled: boolean;
  onToggleSound: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  user,
  organization,
  membership,
  onUpdateProfileName,
  soundEnabled,
  onToggleSound,
  reducedMotion,
  onToggleReducedMotion,
}) => {
  const [fullName, setFullName] = useState(user.fullName || user.displayName);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      await onUpdateProfileName(fullName.trim());
      soundManager.play('saveSuccess');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-extrabold text-2xl sm:text-3xl tracking-tight text-[#1D1645]">
          Profile
        </h2>
        <p className="text-sm text-[#74718B] mt-0.5">
          View your account details, organization membership, and personal workspace preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs p-6 space-y-4"
        >
          <h3 className="font-extrabold text-lg text-[#1D1645] flex items-center gap-2">
            <User className="w-5 h-5 text-[#7655F6]" />
            <span>Personal Details</span>
          </h3>

          <div>
            <label
              htmlFor="profile-full-name"
              className="block text-xs font-semibold text-[#1D1645] mb-1"
            >
              Full Name
            </label>
            <input
              id="profile-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[#1D1645]/12 bg-white px-3.5 py-2.5 text-sm text-[#1D1645] focus:border-[#7655F6] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-[#1D1645] mb-1"
            >
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              value={user.email}
              readOnly
              className="w-full rounded-xl border border-[#1D1645]/10 bg-[#F7F6FF] px-3.5 py-2.5 text-xs text-[#74718B]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs pt-1">
            <div className="rounded-xl bg-[#F7F6FF] p-3">
              <div className="text-[#74718B]">Organization</div>
              <div className="font-bold text-[#1D1645] mt-0.5">
                {organization.organizationName || organization.name}
              </div>
            </div>
            <div className="rounded-xl bg-[#F7F6FF] p-3">
              <div className="text-[#74718B]">Role</div>
              <div className="font-bold text-[#7655F6] mt-0.5">
                {normalizeOrgRole(membership?.role || user.role) === 'admin'
                  ? 'Organization Administrator'
                  : 'Organization User'}
              </div>
            </div>
          </div>

          <PlayfulButton
            type="submit"
            variant="primary"
            size="sm"
            loading={saving}
            reducedMotion={reducedMotion}
          >
            Save Profile
          </PlayfulButton>
        </form>

        <div className="rounded-3xl bg-white border border-[#1D1645]/8 shadow-xs p-6 space-y-4">
          <h3 className="font-extrabold text-lg text-[#1D1645] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FF648A]" />
            <span>Workspace Preferences</span>
          </h3>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1D1645]">
              Sound Effects ({soundEnabled ? 'On' : 'Off'})
            </span>
            <button
              type="button"
              onClick={onToggleSound}
              className="px-3.5 py-1.5 rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 text-xs font-bold text-[#1D1645] cursor-pointer"
            >
              Toggle Sound
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#1D1645]/8">
            <span className="text-xs font-bold text-[#1D1645]">
              Reduced Motion ({reducedMotion ? 'On' : 'Off'})
            </span>
            <button
              type="button"
              onClick={onToggleReducedMotion}
              className="px-3.5 py-1.5 rounded-xl bg-[#F7F6FF] border border-[#1D1645]/10 text-xs font-bold text-[#1D1645] cursor-pointer"
            >
              Toggle Motion
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. CHOOSE ORGANIZATION VIEW (Sections 2 & 8 — Multi-Organization Support)
 * ========================================================================== */

interface ChooseOrganizationViewProps {
  userEmail: string;
  authorizedWorkspaces: AuthorizedWorkspaceOption[];
  onSelectWorkspace: (option: AuthorizedWorkspaceOption) => void;
  onSignOut: () => void;
  reducedMotion?: boolean;
}

export const ChooseOrganizationView: React.FC<ChooseOrganizationViewProps> = ({
  userEmail,
  authorizedWorkspaces,
  onSelectWorkspace,
  onSignOut,
  reducedMotion = false,
}) => {
  return (
    <div className="min-h-screen bg-[#F7F6FF] text-[#1D1645] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-3xl bg-white border border-[#1D1645]/8 shadow-xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#7655F6]/12 text-[#7655F6] flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h1 className="font-extrabold text-2xl tracking-tight text-[#1D1645]">
            Choose Organization
          </h1>
          <p className="text-xs text-[#74718B]">
            Signed in as <strong className="text-[#1D1645]">{userEmail}</strong>. Select an active organization workspace to continue:
          </p>
        </div>

        <div className="space-y-3">
          {authorizedWorkspaces.map((item) => {
            const roleLabel =
              normalizeOrgRole(item.membership.role) === 'admin'
                ? 'Organization Administrator'
                : 'Organization User';
            return (
              <button
                key={item.organization.organizationId}
                type="button"
                onClick={() => {
                  soundManager.play('uploadSuccess');
                  onSelectWorkspace(item);
                }}
                className="w-full text-left rounded-2xl bg-[#F7F6FF] hover:bg-[#7655F6]/8 border border-[#1D1645]/10 hover:border-[#7655F6]/40 p-4 flex items-center justify-between gap-4 transition-all cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="font-extrabold text-base text-[#1D1645]">
                    {item.organization.organizationName || item.organization.name}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#74718B]">
                    <span className="font-semibold text-[#7655F6]">
                      {roleLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">
                      {item.organization.organizationId}
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#7655F6] shrink-0" />
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#1D1645]/8 text-center">
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs font-semibold text-[#74718B] hover:text-[#1D1645] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
