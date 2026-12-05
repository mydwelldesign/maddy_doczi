import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DocumentTemplate, TemplateStatus } from '../types/doczi.ts';
import { triggerBase64Download } from './DocumentGeneratorView.tsx';
import { PlayfulButton } from './PlayfulUI.tsx';
import { soundManager } from '../utils/soundManager.ts';

interface TemplateVaultViewProps {
  organizationName: string;
  templates: DocumentTemplate[];
  onUploadNew: () => void;
  onOpenInStudio: (template: DocumentTemplate) => void;
  onOpenFillTemplate?: (template: DocumentTemplate) => void;
  onRenameTemplate?: (templateId: string, newName: string) => Promise<void> | void;
  onChangeTemplateStatus?: (
    templateId: string,
    nextStatus: TemplateStatus
  ) => Promise<void> | void;
  onUpdateTemplateCategory: (templateIds: string[], category: string) => void;
  onUpdateTemplatesStatus: (templateIds: string[], status: TemplateStatus) => void;
  onDuplicateTemplate: (template: DocumentTemplate) => void;
  onDeleteTemplates: (templateIds: string[]) => void;
  reducedMotion?: boolean;
}

type SortOption = 'updated_desc' | 'name_asc' | 'name_desc' | 'fields_desc';

export const TemplateVaultView: React.FC<TemplateVaultViewProps> = ({
  organizationName,
  templates,
  onUploadNew,
  onOpenInStudio,
  onOpenFillTemplate,
  onRenameTemplate,
  onChangeTemplateStatus,
  onUpdateTemplateCategory,
  onUpdateTemplatesStatus,
  onDuplicateTemplate,
  onDeleteTemplates,
  reducedMotion = false,
}) => {
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [customFolders, setCustomFolders] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('doczi_custom_vault_folders_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [newFolderInput, setNewFolderInput] = useState('');
  const [showNewFolderBox, setShowNewFolderBox] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TemplateStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'docx' | 'xlsx'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated_desc');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkMoveTarget, setBulkMoveTarget] = useState<string>('');
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Derive all folders from templates + custom folders created during session
  const allFolders = useMemo(() => {
    const set = new Set<string>(['General']);
    for (const t of templates) {
      const cat = (t.category || 'General').trim() || 'General';
      set.add(cat);
    }
    for (const f of customFolders) {
      if (f.trim()) set.add(f.trim());
    }
    return Array.from(set).sort((a, b) =>
      a === 'General' ? -1 : b === 'General' ? 1 : a.localeCompare(b)
    );
  }, [templates, customFolders]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of allFolders) counts[f] = 0;
    for (const t of templates) {
      const cat = (t.category || 'General').trim() || 'General';
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [templates, allFolders]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = templates.filter((t) => {
      const cat = (t.category || 'General').trim() || 'General';
      if (selectedFolder !== 'ALL' && cat !== selectedFolder) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (typeFilter !== 'all' && t.fileType !== typeFilter) return false;
      if (q) {
        const hay = `${t.name} ${t.description} ${t.fileName} ${cat}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
      if (sortBy === 'fields_desc') return b.placeholderCount - a.placeholderCount;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [templates, selectedFolder, statusFilter, typeFilter, searchQuery, sortBy]);

  const visibleIds = useMemo(() => filteredTemplates.map((t) => t.id), [filteredTemplates]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderInput.trim().slice(0, 80);
    if (!clean) return;
    if (!allFolders.includes(clean)) {
      setCustomFolders((prev) => {
        const next = Array.from(new Set([...prev, clean]));
        try {
          window.localStorage.setItem(
            'doczi_custom_vault_folders_v1',
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });
    }
    setSelectedFolder(clean);
    setNewFolderInput('');
    setShowNewFolderBox(false);
  };

  const handleApplyBulkMove = () => {
    if (!bulkMoveTarget || selectedIds.length === 0) return;
    onUpdateTemplateCategory(selectedIds, bulkMoveTarget);
    setSelectedIds([]);
    setBulkMoveTarget('');
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    onDeleteTemplates(confirmDeleteIds);
    setSelectedIds((prev) => prev.filter((id) => !confirmDeleteIds.includes(id)));
    setConfirmDeleteIds(null);
  };

  const handleConfirmRename = async (templateId: string) => {
    const trimmed = renameText.trim();
    if (!trimmed) return;
    if (onRenameTemplate) {
      await onRenameTemplate(templateId, trimmed);
      soundManager.play('saveSuccess');
    }
    setRenamingId(null);
    setRenameText('');
  };

  const handleStatusChange = async (templateId: string, nextStatus: TemplateStatus) => {
    if (onChangeTemplateStatus) {
      await onChangeTemplateStatus(templateId, nextStatus);
    } else {
      onUpdateTemplatesStatus([templateId], nextStatus);
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const statusCounts = useMemo(
    () => ({
      published: templates.filter((t) => t.status === 'published').length,
      draft: templates.filter((t) => t.status === 'draft').length,
      archived: templates.filter((t) => t.status === 'archived').length,
    }),
    [templates]
  );

  return (
    <div className="space-y-6">
      {/* Unified Header Banner: My Templates & Template Vault */}
      <div className="bg-white border border-[#1D1645]/10 rounded-3xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7048F8] mb-1">
            <FolderOpen className="w-4 h-4" />
            My Templates &amp; Template Vault · {organizationName}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1D1645] tracking-tight">
            My Templates &amp; Vault
          </h2>
          <p className="text-sm text-[#74718B] mt-1">
            Upload Word (.docx) and Excel (.xlsx) templates, configure smart forms, organize folders, and manage publishing or bulk actions in one unified workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="grid grid-cols-3 gap-2 text-center bg-[#F7F6FF] border border-[#1D1645]/10 rounded-2xl px-3.5 py-2">
            <div>
              <div className="text-sm font-extrabold text-[#148F6C] tabular-nums">
                {statusCounts.published}
              </div>
              <div className="text-[10px] font-bold uppercase text-[#74718B]">
                Published
              </div>
            </div>
            <div className="border-x border-[#1D1645]/10 px-3">
              <div className="text-sm font-extrabold text-[#B27B16] tabular-nums">
                {statusCounts.draft}
              </div>
              <div className="text-[10px] font-bold uppercase text-[#74718B]">
                Draft
              </div>
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#74718B] tabular-nums">
                {statusCounts.archived}
              </div>
              <div className="text-[10px] font-bold uppercase text-[#74718B]">
                Archived
              </div>
            </div>
          </div>

          <PlayfulButton
            variant="primary"
            celebratory
            onClick={onUploadNew}
            reducedMotion={reducedMotion}
            icon={<Upload className="w-4 h-4" />}
          >
            + Upload Template
          </PlayfulButton>
        </div>
      </div>

      {/* Main Split: Folder Sidebar + Unified Template Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Folder Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-[#1D1645]/10 rounded-3xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#74718B]">
              Template Folders
            </h3>
            <button
              type="button"
              data-testid="vault-new-folder-btn"
              onClick={() => setShowNewFolderBox((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#7048F8] hover:text-[#5B35D5] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              New Folder
            </button>
          </div>

          {showNewFolderBox && (
            <form
              onSubmit={handleCreateFolder}
              className="space-y-2 p-2.5 rounded-2xl bg-[#F7F6FF] border border-[#7048F8]/20"
            >
              <input
                type="text"
                data-testid="vault-new-folder-input"
                value={newFolderInput}
                onChange={(e) => setNewFolderInput(e.target.value)}
                placeholder="e.g. Municipal Permits"
                maxLength={80}
                autoFocus
                className="w-full px-2.5 py-1.5 rounded-xl border border-[#1D1645]/15 bg-white text-xs text-[#1D1645] focus:outline-none focus:border-[#7048F8]"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewFolderBox(false);
                    setNewFolderInput('');
                  }}
                  className="px-2 py-1 text-xs font-semibold text-[#74718B] hover:text-[#1D1645] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-[#7048F8] hover:bg-[#5B35D5] text-white text-xs font-bold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          )}

          <nav className="space-y-1" aria-label="Template Folders">
            <button
              type="button"
              onClick={() => setSelectedFolder('ALL')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                selectedFolder === 'ALL'
                  ? 'bg-[#7048F8] text-white shadow-xs'
                  : 'text-[#1D1645] hover:bg-[#F7F6FF]'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <FolderOpen className="w-4 h-4 shrink-0" />
                All Templates
              </span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-md tabular-nums ${
                  selectedFolder === 'ALL'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#F7F6FF] text-[#74718B]'
                }`}
              >
                {templates.length}
              </span>
            </button>

            {allFolders.map((folder) => {
              const isSelected = selectedFolder === folder;
              return (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setSelectedFolder(folder)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#7048F8]/12 text-[#7048F8] border border-[#7048F8]/25 font-bold'
                      : 'text-[#1D1645] hover:bg-[#F7F6FF] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Folder
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#7048F8]' : 'text-[#74718B]'
                      }`}
                    />
                    <span className="truncate">{folder}</span>
                  </span>
                  <span className="text-xs font-bold text-[#74718B] tabular-nums">
                    {folderCounts[folder] || 0}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Unified Templates & Vault Inventory */}
        <section className="lg:col-span-9 space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="bg-white border border-[#1D1645]/10 rounded-3xl p-4 shadow-xs flex flex-col gap-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#74718B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates by name, filename, or folder..."
                  aria-label="Search templates"
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#1D1645]/12 text-xs text-[#1D1645] placeholder:text-[#74718B]/70 focus:outline-none focus:border-[#7048F8]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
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
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-white text-[#1D1645] shadow-2xs'
                          : 'text-[#74718B] hover:text-[#1D1645]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | 'docx' | 'xlsx')}
                  aria-label="Filter by file type"
                  className="px-3 py-1.5 rounded-xl border border-[#1D1645]/12 bg-[#F7F6FF] text-xs font-bold text-[#1D1645] focus:outline-none focus:border-[#7048F8]"
                >
                  <option value="all">Word &amp; Excel</option>
                  <option value="docx">Word (.docx)</option>
                  <option value="xlsx">Excel (.xlsx)</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort templates"
                  className="px-3 py-1.5 rounded-xl border border-[#1D1645]/12 bg-[#F7F6FF] text-xs font-bold text-[#1D1645] focus:outline-none focus:border-[#7048F8]"
                >
                  <option value="updated_desc">Recently Updated</option>
                  <option value="name_asc">Name (A–Z)</option>
                  <option value="name_desc">Name (Z–A)</option>
                  <option value="fields_desc">Most Fields</option>
                </select>
              </div>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="bg-[#1D1645] text-white rounded-2xl p-4 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#7048F8] text-xs font-extrabold">
                  {selectedIds.length}
                </span>
                <span className="text-sm font-bold">
                  {selectedIds.length === 1
                    ? '1 template selected'
                    : `${selectedIds.length} templates selected`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs text-white/75 hover:text-white underline cursor-pointer"
                >
                  Clear selection
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <select
                    value={bulkMoveTarget}
                    onChange={(e) => setBulkMoveTarget(e.target.value)}
                    aria-label="Move selected to folder"
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white focus:outline-none"
                  >
                    <option value="" className="text-slate-900">
                      Move to folder...
                    </option>
                    {allFolders.map((f) => (
                      <option key={f} value={f} className="text-slate-900">
                        {f}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!bulkMoveTarget}
                    onClick={handleApplyBulkMove}
                    className="px-3 py-1.5 rounded-lg bg-[#7048F8] hover:bg-[#5B35D5] disabled:opacity-40 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Move
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateTemplatesStatus(selectedIds, 'published');
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#28CFA1] text-[#0D3B2E] hover:bg-[#22b88e] text-xs font-extrabold transition-colors cursor-pointer"
                >
                  Publish
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onUpdateTemplatesStatus(selectedIds, 'archived');
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors cursor-pointer"
                >
                  Archive
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteIds([...selectedIds])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              </div>
            </div>
          )}

          {/* Templates List / Table */}
          <div className="bg-white border border-[#1D1645]/10 rounded-3xl shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1D1645]/10 bg-[#F7F6FF] flex items-center justify-between">
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                disabled={filteredTemplates.length === 0}
                className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1D1645] hover:text-[#7048F8] disabled:opacity-40 cursor-pointer"
              >
                {allVisibleSelected ? (
                  <CheckSquare className="w-4 h-4 text-[#7048F8]" />
                ) : (
                  <Square className="w-4 h-4 text-[#74718B]" />
                )}
                Select All ({filteredTemplates.length})
              </button>
              <span className="text-xs font-semibold text-[#74718B] tabular-nums">
                Showing {filteredTemplates.length} of {templates.length} templates
              </span>
            </div>

            {filteredTemplates.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#7048F8]/10 text-[#7048F8] flex items-center justify-center mx-auto">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-extrabold text-[#1D1645]">
                  No matching templates found
                </h3>
                <p className="text-xs text-[#74718B] max-w-md mx-auto">
                  Try clearing your search filter, selecting another folder, or upload a Microsoft Word (.docx) or Excel (.xlsx) template with {'{{placeholders}}'}.
                </p>
                <div className="pt-2">
                  <PlayfulButton
                    variant="primary"
                    size="sm"
                    onClick={onUploadNew}
                    reducedMotion={reducedMotion}
                    icon={<Upload className="w-4 h-4" />}
                  >
                    + Upload Template
                  </PlayfulButton>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#1D1645]/8">
                {filteredTemplates.map((tmpl) => {
                  const isChecked = selectedIds.includes(tmpl.id);
                  const currentFolder = (tmpl.category || 'General').trim() || 'General';
                  const isDocx = tmpl.fileType === 'docx';
                  const isRenaming = renamingId === tmpl.id;

                  return (
                    <div
                      key={tmpl.id}
                      className={`p-5 flex flex-col gap-4 transition-colors ${
                        isChecked ? 'bg-[#7048F8]/5' : 'hover:bg-[#F7F6FF]/60'
                      }`}
                    >
                      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => toggleSelectId(tmpl.id)}
                            aria-label={`Select ${tmpl.name}`}
                            className="mt-1 text-[#74718B] hover:text-[#7048F8] cursor-pointer shrink-0"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[#7048F8]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>

                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                              isDocx
                                ? 'bg-[#397BFF]/12 text-[#397BFF]'
                                : 'bg-[#28CFA1]/15 text-[#148F6C]'
                            }`}
                          >
                            {isDocx ? (
                              <FileText className="w-5 h-5" />
                            ) : (
                              <FileSpreadsheet className="w-5 h-5" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            {isRenaming ? (
                              <div className="flex items-center gap-2 max-w-md">
                                <input
                                  type="text"
                                  value={renameText}
                                  onChange={(e) => setRenameText(e.target.value)}
                                  aria-label={`New name for ${tmpl.name}`}
                                  autoFocus
                                  className="flex-1 rounded-xl border border-[#7048F8] px-2.5 py-1 text-sm font-bold text-[#1D1645] focus:outline-none"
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
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-[#1D1645] truncate">
                                  {tmpl.name}
                                </h3>
                                <span
                                  className={`text-[11px] font-bold capitalize px-2 py-0.5 rounded-md ${
                                    tmpl.status === 'published'
                                      ? 'bg-[#28CFA1]/20 text-[#0D3B2E]'
                                      : tmpl.status === 'draft'
                                        ? 'bg-[#FFCA55]/30 text-[#7D5300]'
                                        : 'bg-[#1D1645]/10 text-[#74718B]'
                                  }`}
                                >
                                  {tmpl.status}
                                </span>
                                <span className="text-xs font-semibold text-[#74718B] tabular-nums">
                                  · {tmpl.fileType.toUpperCase()} · {tmpl.placeholderCount} fields · v{tmpl.version}
                                </span>
                              </div>
                            )}

                            <p className="text-xs text-[#74718B] line-clamp-2 mt-1">
                              {tmpl.description ||
                                'Smart document template ready for automated form filling.'}
                            </p>
                            <p className="text-[11px] text-[#74718B]/80 truncate mt-1 font-mono tabular-nums">
                              {tmpl.fileName} ({formatBytes(tmpl.fileSize)})
                            </p>
                          </div>
                        </div>

                        {/* Folder Assignment Dropdown */}
                        <div className="flex items-center gap-1.5 pl-7 xl:pl-0 shrink-0">
                          <Folder className="w-3.5 h-3.5 text-[#7048F8]" />
                          <select
                            value={currentFolder}
                            onChange={(e) =>
                              onUpdateTemplateCategory([tmpl.id], e.target.value)
                            }
                            aria-label={`Folder for ${tmpl.name}`}
                            className="px-2.5 py-1.5 rounded-xl border border-[#1D1645]/12 bg-[#F7F6FF] text-xs font-bold text-[#1D1645] focus:outline-none focus:border-[#7048F8]"
                          >
                            {allFolders.map((folder) => (
                              <option key={folder} value={folder}>
                                {folder}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Primary & Secondary Action Bar (Merged from My Templates + Template Vault) */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1D1645]/8 pl-7">
                        <div className="flex flex-wrap items-center gap-2">
                          {tmpl.status === 'published' && onOpenFillTemplate && (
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
                          <PlayfulButton
                            variant="secondary"
                            size="sm"
                            onClick={() => onOpenInStudio(tmpl)}
                            reducedMotion={reducedMotion}
                            icon={<Edit3 className="w-3.5 h-3.5" />}
                          >
                            Configure Form
                          </PlayfulButton>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {tmpl.status !== 'published' ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundManager.play('publishSuccess');
                                handleStatusChange(tmpl.id, 'published');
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
                                handleStatusChange(tmpl.id, 'draft');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
                            >
                              <span>Unpublish</span>
                            </button>
                          )}

                          {onRenameTemplate && (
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
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              soundManager.play('saveSuccess');
                              onDuplicateTemplate(tmpl);
                            }}
                            className="p-1.5 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
                            title="Duplicate Template"
                            aria-label={`Duplicate ${tmpl.name}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              triggerBase64Download(
                                tmpl.fileBase64,
                                tmpl.fileName,
                                tmpl.fileType
                              )
                            }
                            className="p-1.5 rounded-lg text-[#74718B] hover:text-[#1D1645] hover:bg-[#F7F6FF] transition-colors cursor-pointer"
                            title="Download raw template file"
                            aria-label={`Download ${tmpl.fileName}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          {tmpl.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                soundManager.play('click');
                                handleStatusChange(tmpl.id, 'archived');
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
                            onClick={() => setConfirmDeleteIds([tmpl.id])}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete Template"
                            aria-label={`Delete ${tmpl.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteIds && confirmDeleteIds.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#1D1645]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#1D1645]/12 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#1D1645]">
                    Delete{' '}
                    {confirmDeleteIds.length === 1
                      ? 'Template'
                      : `${confirmDeleteIds.length} Templates`}
                    ?
                  </h3>
                  <p className="text-xs text-[#74718B] mt-0.5">
                    This permanently removes the selected template(s) from your workspace.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                className="p-1 text-[#74718B] hover:text-[#1D1645] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#F7F6FF] border border-[#1D1645]/10 rounded-2xl p-3 max-h-40 overflow-y-auto space-y-1">
              {confirmDeleteIds.map((id) => {
                const found = templates.find((t) => t.id === id);
                return (
                  <div key={id} className="text-xs font-bold text-[#1D1645] truncate">
                    • {found?.name || id}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                className="px-4 py-2 rounded-xl border border-[#1D1645]/15 text-xs font-extrabold text-[#1D1645] hover:bg-[#F7F6FF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
