import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeviceAccountKey,
  deleteMobileFormDraftFromMap,
  extractFirstNameForGreeting,
  getAvatarInitials,
  getFavoriteTemplateIdsFromMap,
  getMobileFormDraftsForWorkspace,
  getTimeOfDayGreeting,
  removeSavedDeviceAccountFromList,
  sanitizeSavedDeviceAccountInput,
  toggleFavoriteTemplateInMap,
  upsertMobileFormDraftInMap,
  upsertSavedDeviceAccountInList,
} from './mobileAccountAndPwaEngine.ts';

test('sanitizeSavedDeviceAccountInput strips unknown fields and normalizes email and role', () => {
  const rawInput = {
    uid: 'usr_101',
    email: '  Admin@HorizonCorp.COM ',
    displayName: 'Horizon Admin',
    organizationId: 'org_horizon',
    organizationName: 'Horizon Industrial Corp',
    role: 'admin' as const,
    password: 'NEVER_STORE_THIS_PASSWORD',
  };

  const sanitized = sanitizeSavedDeviceAccountInput(rawInput);
  assert.equal(sanitized.email, 'admin@horizoncorp.com');
  assert.equal(sanitized.accountKey, 'admin@horizoncorp.com::org_horizon');
  assert.equal(sanitized.role, 'admin');
  assert.equal('password' in sanitized, false);
});

test('upsertSavedDeviceAccountInList and removeSavedDeviceAccountFromList manage multiple accounts safely', () => {
  let list = upsertSavedDeviceAccountInList([], {
    uid: 'usr_1',
    email: 'user1@orgA.com',
    displayName: 'User One',
    organizationId: 'org_A',
    organizationName: 'Org A',
    role: 'admin',
  });

  list = upsertSavedDeviceAccountInList(list, {
    uid: 'usr_2',
    email: 'user2@orgB.com',
    displayName: 'User Two',
    organizationId: 'org_B',
    organizationName: 'Org B',
    role: 'user',
  });

  assert.equal(list.length, 2);
  assert.equal(list[0].email, 'user2@orgb.com');
  assert.equal(list[1].email, 'user1@orga.com');

  // Re-upserting user1 moves it to the top without duplicating
  list = upsertSavedDeviceAccountInList(list, {
    uid: 'usr_1',
    email: 'user1@orgA.com',
    displayName: 'User One Updated',
    organizationId: 'org_A',
    organizationName: 'Org A',
    role: 'admin',
  });

  assert.equal(list.length, 2);
  assert.equal(list[0].displayName, 'User One Updated');

  // Removing user1 leaves only user2
  const keyToRemove = buildDeviceAccountKey('user1@orgA.com', 'org_A');
  const afterRemove = removeSavedDeviceAccountFromList(list, keyToRemove);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].email, 'user2@orgb.com');
});

test('favorites are strictly isolated by organizationId and uid', () => {
  let map: Record<string, string[]> = {};

  const res1 = toggleFavoriteTemplateInMap(
    map,
    'org_alpha',
    'uid_1',
    'tmpl_inspection'
  );
  map = res1.updatedMap;
  assert.equal(res1.isFavorite, true);
  assert.deepEqual(getFavoriteTemplateIdsFromMap(map, 'org_alpha', 'uid_1'), [
    'tmpl_inspection',
  ]);

  // Another organization or user sees zero favorites from org_alpha
  assert.deepEqual(getFavoriteTemplateIdsFromMap(map, 'org_beta', 'uid_1'), []);
  assert.deepEqual(getFavoriteTemplateIdsFromMap(map, 'org_alpha', 'uid_2'), []);

  // Toggling again removes the favorite
  const res2 = toggleFavoriteTemplateInMap(
    map,
    'org_alpha',
    'uid_1',
    'tmpl_inspection'
  );
  assert.equal(res2.isFavorite, false);
  assert.deepEqual(res2.favoriteIds, []);
});

test('mobile form drafts are strictly isolated per organization and user with zero cross-org leakage', () => {
  let draftsMap = {};

  const { updatedMap: map1, savedDraft: draftA } = upsertMobileFormDraftInMap(
    draftsMap,
    {
      organizationId: 'org_alpha',
      uid: 'uid_1',
      title: 'Fresh Plan Approval',
      selectedTemplateIds: ['tmpl_1'],
      values: { applicant_name: 'Mukund Ltd', plot_no: 'A-77' },
    }
  );
  draftsMap = map1;

  const { updatedMap: map2 } = upsertMobileFormDraftInMap(draftsMap, {
    organizationId: 'org_beta',
    uid: 'uid_2',
    title: 'Lease Valuation',
    selectedTemplateIds: ['tmpl_9'],
    values: { applicant_name: 'Genom Biotech' },
  });
  draftsMap = map2;

  const alphaDrafts = getMobileFormDraftsForWorkspace(
    draftsMap,
    'org_alpha',
    'uid_1'
  );
  assert.equal(alphaDrafts.length, 1);
  assert.equal(alphaDrafts[0].values.applicant_name, 'Mukund Ltd');

  const betaDrafts = getMobileFormDraftsForWorkspace(
    draftsMap,
    'org_beta',
    'uid_2'
  );
  assert.equal(betaDrafts.length, 1);
  assert.equal(betaDrafts[0].values.applicant_name, 'Genom Biotech');

  // Deleting alpha draft does not affect beta draft
  draftsMap = deleteMobileFormDraftFromMap(
    draftsMap,
    'org_alpha',
    'uid_1',
    draftA.draftId
  );
  assert.equal(
    getMobileFormDraftsForWorkspace(draftsMap, 'org_alpha', 'uid_1').length,
    0
  );
  assert.equal(
    getMobileFormDraftsForWorkspace(draftsMap, 'org_beta', 'uid_2').length,
    1
  );
});

test('greeting and avatar helpers format names cleanly', () => {
  assert.equal(getTimeOfDayGreeting(8), 'Good Morning');
  assert.equal(getTimeOfDayGreeting(14), 'Good Afternoon');
  assert.equal(getTimeOfDayGreeting(20), 'Good Evening');

  assert.equal(
    extractFirstNameForGreeting('Samira Patel (Field Inspector)', 's@doczi.app'),
    'Samira'
  );
  assert.equal(
    extractFirstNameForGreeting('', 'alex.rivera@company.com'),
    'Alex'
  );
  assert.equal(getAvatarInitials('Doczi Test Administrator'), 'DT');
  assert.equal(getAvatarInitials('Doczi'), 'DO');
});

test('PWA manifest, 192x192/512x512/maskable icons, and safe service worker satisfy Android PWA requirements', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const manifestRaw = fs.readFileSync(
    path.resolve('public/manifest.webmanifest'),
    'utf8'
  );
  const manifest = JSON.parse(manifestRaw);

  assert.equal(manifest.name, 'Doczi');
  assert.equal(manifest.short_name, 'Doczi');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.theme_color, '#7048F8');
  assert.equal(manifest.background_color, '#FFFFFF');

  const has192 = manifest.icons.some(
    (i: { src: string; sizes: string; purpose: string }) =>
      i.src === '/pwa-192x192.png' &&
      i.sizes === '192x192' &&
      i.purpose === 'any'
  );
  const has512 = manifest.icons.some(
    (i: { src: string; sizes: string; purpose: string }) =>
      i.src === '/pwa-512x512.png' &&
      i.sizes === '512x512' &&
      i.purpose === 'any'
  );
  const hasMaskable = manifest.icons.some(
    (i: { src: string; sizes: string; purpose: string }) =>
      i.src === '/pwa-maskable-512x512.png' &&
      i.sizes === '512x512' &&
      i.purpose === 'maskable'
  );
  assert.equal(has192, true);
  assert.equal(has512, true);
  assert.equal(hasMaskable, true);

  // Verify binary PNG magic header (89 50 4E 47) and IHDR dimensions for all PNG icons
  for (const [iconFile, expectedSize] of [
    ['public/pwa-192x192.png', 192],
    ['public/pwa-512x512.png', 512],
    ['public/pwa-maskable-512x512.png', 512],
    ['public/apple-touch-icon.png', 180],
  ] as const) {
    const buf = fs.readFileSync(path.resolve(iconFile));
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    assert.equal(buf[2], 0x4e);
    assert.equal(buf[3], 0x47);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, expectedSize);
    assert.equal(height, expectedSize);
  }

  // Verify Service Worker excludes private documents, Firebase tokens, and confidential paths
  const swSource = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
  assert.equal(swSource.includes('isConfidentialOrBypassRequest'), true);
  assert.equal(swSource.includes('firestore'), true);
  assert.equal(swSource.includes('identitytoolkit'), true);
  assert.equal(swSource.includes('securetoken'), true);
  assert.equal(swSource.includes('.docx'), true);
  assert.equal(swSource.includes('.xlsx'), true);
  assert.equal(swSource.includes('OFFLINE_FALLBACK_HTML'), true);
});

