import type { OrgRole } from '../types/doczi.ts';
import {
  normalizeCanonicalEmail,
  normalizeOrgRole,
} from './authOrganizationEngine.ts';

export const PERSISTENT_SESSION_STORAGE_KEY = 'doczi_persistent_session_v1';
export const SAVED_DEVICE_ACCOUNTS_STORAGE_KEY =
  'doczi_saved_device_accounts_v1';
export const MOBILE_FAVORITES_STORAGE_KEY = 'doczi_mobile_favorites_v1';
export const MOBILE_DRAFTS_STORAGE_KEY = 'doczi_mobile_drafts_v1';

export interface PersistentAuthSessionMetadata {
  uid: string;
  email: string;
  fullName: string;
  organizationId: string;
  role: OrgRole;
  emailVerified: boolean;
  savedAt: string;
}

export interface SavedDeviceAccountEntry {
  accountKey: string;
  uid: string;
  email: string;
  displayName: string;
  organizationId: string;
  organizationName: string;
  role: OrgRole;
  lastActiveAt: string;
}

export interface MobileFormDraftRecord {
  draftId: string;
  organizationId: string;
  uid: string;
  title: string;
  selectedTemplateIds: string[];
  values: Record<string, string>;
  updatedAt: string;
}

export function buildDeviceAccountKey(
  email: string,
  organizationId: string
): string {
  return `${normalizeCanonicalEmail(email)}::${(organizationId || '').trim()}`;
}

export function buildWorkspaceUserScopeKey(
  organizationId: string,
  uid: string
): string {
  return `${(organizationId || '').trim()}::${(uid || '').trim()}`;
}

/**
 * Sanitizes a device account entry to guarantee that NO password, token, or secret
 * field can ever be persisted in localStorage.
 */
export function sanitizeSavedDeviceAccountInput(input: {
  uid: string;
  email: string;
  displayName: string;
  organizationId: string;
  organizationName: string;
  role: OrgRole;
  lastActiveAt?: string;
}): SavedDeviceAccountEntry {
  const cleanEmail = normalizeCanonicalEmail(input.email);
  const cleanOrgId = (input.organizationId || '').trim();
  const cleanDisplayName =
    (input.displayName || '').trim() || cleanEmail.split('@')[0] || 'Doczi User';
  const cleanOrgName =
    (input.organizationName || '').trim() || 'Organization Workspace';

  return {
    accountKey: buildDeviceAccountKey(cleanEmail, cleanOrgId),
    uid: (input.uid || '').trim(),
    email: cleanEmail,
    displayName: cleanDisplayName,
    organizationId: cleanOrgId,
    organizationName: cleanOrgName,
    role: normalizeOrgRole(input.role),
    lastActiveAt: input.lastActiveAt || new Date().toISOString(),
  };
}

export function upsertSavedDeviceAccountInList(
  existingList: SavedDeviceAccountEntry[],
  input: {
    uid: string;
    email: string;
    displayName: string;
    organizationId: string;
    organizationName: string;
    role: OrgRole;
    lastActiveAt?: string;
  }
): SavedDeviceAccountEntry[] {
  const sanitized = sanitizeSavedDeviceAccountInput(input);
  if (!sanitized.email || !sanitized.organizationId) {
    return existingList;
  }

  const filtered = existingList.filter(
    (item) => item.accountKey !== sanitized.accountKey
  );
  return [sanitized, ...filtered].slice(0, 12);
}

export function removeSavedDeviceAccountFromList(
  existingList: SavedDeviceAccountEntry[],
  accountKey: string
): SavedDeviceAccountEntry[] {
  return existingList.filter((item) => item.accountKey !== accountKey);
}

export function loadSavedDeviceAccounts(): SavedDeviceAccountEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_DEVICE_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.email === 'string' &&
          typeof item.organizationId === 'string'
      )
      .map((item) =>
        sanitizeSavedDeviceAccountInput({
          uid: String(item.uid || ''),
          email: String(item.email || ''),
          displayName: String(item.displayName || ''),
          organizationId: String(item.organizationId || ''),
          organizationName: String(item.organizationName || ''),
          role: normalizeOrgRole(item.role),
          lastActiveAt:
            typeof item.lastActiveAt === 'string'
              ? item.lastActiveAt
              : new Date().toISOString(),
        })
      );
  } catch {
    return [];
  }
}

export function saveSavedDeviceAccounts(
  accounts: SavedDeviceAccountEntry[]
): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized = accounts.map((a) => sanitizeSavedDeviceAccountInput(a));
    window.localStorage.setItem(
      SAVED_DEVICE_ACCOUNTS_STORAGE_KEY,
      JSON.stringify(sanitized)
    );
  } catch {
    // ignore storage errors
  }
}

/* ============================================================================
 * PERSISTENT AUTH SESSION METADATA (Restores authenticated workspace on reopen)
 * ========================================================================== */

export function savePersistentAuthSession(
  meta: Omit<PersistentAuthSessionMetadata, 'savedAt'> & { savedAt?: string }
): PersistentAuthSessionMetadata {
  const cleanRecord: PersistentAuthSessionMetadata = {
    uid: (meta.uid || '').trim(),
    email: normalizeCanonicalEmail(meta.email),
    fullName:
      (meta.fullName || '').trim() ||
      normalizeCanonicalEmail(meta.email).split('@')[0] ||
      'Doczi Member',
    organizationId: (meta.organizationId || '').trim(),
    role: normalizeOrgRole(meta.role),
    emailVerified: Boolean(meta.emailVerified),
    savedAt: meta.savedAt || new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        PERSISTENT_SESSION_STORAGE_KEY,
        JSON.stringify(cleanRecord)
      );
    } catch {
      // ignore
    }
  }
  return cleanRecord;
}

export function loadPersistentAuthSession(): PersistentAuthSessionMetadata | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PERSISTENT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.organizationId !== 'string' ||
      !parsed.emailVerified
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: normalizeCanonicalEmail(parsed.email),
      fullName: String(parsed.fullName || parsed.email.split('@')[0]),
      organizationId: parsed.organizationId,
      role: normalizeOrgRole(parsed.role),
      emailVerified: true,
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearPersistentAuthSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PERSISTENT_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/* ============================================================================
 * ORGANIZATION & USER ISOLATED FAVORITE TEMPLATES
 * ========================================================================== */

export function toggleFavoriteTemplateInMap(
  favoritesByScope: Record<string, string[]>,
  organizationId: string,
  uid: string,
  templateId: string
): {
  updatedMap: Record<string, string[]>;
  favoriteIds: string[];
  isFavorite: boolean;
} {
  const scopeKey = buildWorkspaceUserScopeKey(organizationId, uid);
  const currentList = favoritesByScope[scopeKey] || [];
  const exists = currentList.includes(templateId);
  const nextList = exists
    ? currentList.filter((id) => id !== templateId)
    : [templateId, ...currentList];

  const updatedMap = {
    ...favoritesByScope,
    [scopeKey]: nextList,
  };
  return {
    updatedMap,
    favoriteIds: nextList,
    isFavorite: !exists,
  };
}

export function getFavoriteTemplateIdsFromMap(
  favoritesByScope: Record<string, string[]>,
  organizationId: string,
  uid: string
): string[] {
  const scopeKey = buildWorkspaceUserScopeKey(organizationId, uid);
  return favoritesByScope[scopeKey] || [];
}

export function loadFavoritesMapFromStorage(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MOBILE_FAVORITES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFavoritesMapToStorage(
  map: Record<string, string[]>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MOBILE_FAVORITES_STORAGE_KEY,
      JSON.stringify(map)
    );
  } catch {
    // ignore
  }
}

/* ============================================================================
 * ORGANIZATION & USER ISOLATED SAVED FORM DRAFTS
 * ========================================================================== */

export function upsertMobileFormDraftInMap(
  draftsByScope: Record<string, MobileFormDraftRecord[]>,
  params: {
    draftId?: string;
    organizationId: string;
    uid: string;
    title: string;
    selectedTemplateIds: string[];
    values: Record<string, string>;
    updatedAt?: string;
  }
): {
  updatedMap: Record<string, MobileFormDraftRecord[]>;
  savedDraft: MobileFormDraftRecord;
} {
  const scopeKey = buildWorkspaceUserScopeKey(params.organizationId, params.uid);
  const existingDrafts = draftsByScope[scopeKey] || [];
  const sortedTemplateKey = [...params.selectedTemplateIds].sort().join(',');
  const matchingExisting = existingDrafts.find(
    (d) =>
      (params.draftId && d.draftId === params.draftId) ||
      [...d.selectedTemplateIds].sort().join(',') === sortedTemplateKey
  );

  const savedDraft: MobileFormDraftRecord = {
    draftId:
      matchingExisting?.draftId ||
      params.draftId ||
      `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    organizationId: params.organizationId,
    uid: params.uid,
    title: (params.title || '').trim() || 'Untitled Document Draft',
    selectedTemplateIds: [...params.selectedTemplateIds],
    values: { ...params.values },
    updatedAt: params.updatedAt || new Date().toISOString(),
  };

  const nextList = [
    savedDraft,
    ...existingDrafts.filter((d) => d.draftId !== savedDraft.draftId),
  ].slice(0, 15);

  return {
    updatedMap: {
      ...draftsByScope,
      [scopeKey]: nextList,
    },
    savedDraft,
  };
}

export function getMobileFormDraftsForWorkspace(
  draftsByScope: Record<string, MobileFormDraftRecord[]>,
  organizationId: string,
  uid: string
): MobileFormDraftRecord[] {
  const scopeKey = buildWorkspaceUserScopeKey(organizationId, uid);
  return (draftsByScope[scopeKey] || []).filter(
    (d) => d.organizationId === organizationId && d.uid === uid
  );
}

export function deleteMobileFormDraftFromMap(
  draftsByScope: Record<string, MobileFormDraftRecord[]>,
  organizationId: string,
  uid: string,
  draftId: string
): Record<string, MobileFormDraftRecord[]> {
  const scopeKey = buildWorkspaceUserScopeKey(organizationId, uid);
  const existing = draftsByScope[scopeKey] || [];
  return {
    ...draftsByScope,
    [scopeKey]: existing.filter((d) => d.draftId !== draftId),
  };
}

export function loadMobileDraftsMapFromStorage(): Record<
  string,
  MobileFormDraftRecord[]
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MOBILE_DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMobileDraftsMapToStorage(
  map: Record<string, MobileFormDraftRecord[]>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOBILE_DRAFTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/* ============================================================================
 * UI HELPERS (Greetings, First Name Extraction, Initials)
 * ========================================================================== */

export function getTimeOfDayGreeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function extractFirstNameForGreeting(
  fullName?: string | null,
  email?: string | null
): string {
  const cleanName = (fullName || '').trim();
  if (cleanName) {
    const firstToken = cleanName.split(/\s+/)[0].replace(/[^a-zA-Z0-9'-]/g, '');
    if (firstToken) return firstToken;
  }
  const cleanEmail = normalizeCanonicalEmail(email || '');
  if (cleanEmail) {
    const localPart = cleanEmail.split('@')[0].split(/[._-]/)[0];
    if (localPart) {
      return localPart.charAt(0).toUpperCase() + localPart.slice(1);
    }
  }
  return 'There';
}

export function getAvatarInitials(label?: string | null): string {
  const clean = (label || '').trim();
  if (!clean) return 'D';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}
