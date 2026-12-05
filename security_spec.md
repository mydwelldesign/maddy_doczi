# Doczi Two-Role Zero-Trust Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: All paths not explicitly matched are denied (`allow read, write: if false`).
2. **Strict Two-Role Model (`admin` | `user`)**:
   - No Platform Owner or Super Admin backdoor exists.
   - `Organization Administrator` (`role == 'admin'`): Verified via `/organizations/{organizationId}/members/$(request.auth.uid)` having `role == 'admin'` and `status == 'Active'` inside an active organization (`status == 'Active'`).
   - `Organization User` (`role == 'user'`): Verified via `/organizations/{organizationId}/members/$(request.auth.uid)` having `role == 'user'` and `status == 'Active'` inside an active organization (`status == 'Active'`).
3. **Tenant & Organization Status Isolation**:
   - Every sub-resource under `/organizations/{organizationId}/...` verifies that `/organizations/{organizationId}` exists and has `status == 'Active'`, and that the requesting user is an active member (`status == 'Active'`) of `{organizationId}`.
   - Suspended or Pending Verification organizations block template modifications, invitations, and document generation.
4. **Email Verification Gate**:
   - Creating an organization or membership requires `request.auth.token.email_verified == true`.
5. **Hashed Invitation Security**:
   - `/organizations/{organizationId}/invitations/{invitationId}` stores only the 64-character hex SHA-256 `tokenHash`, never raw tokens or passwords.
   - Only active Organization Administrators of `{organizationId}` can create, resend, or revoke invitations.
   - Users cannot escalate their own role or modify another member's role unless they are an active Administrator of that organization.

## 2. The "Dirty Dozen" Payloads (Rejected with PERMISSION_DENIED)
1. **Unverified Organization Registration**: `{ auth: { uid: "u1", token: { email: "admin@org.com", email_verified: false } } }` attempting to create `/organizations/org_1`.
2. **Self-Role Escalation**: An `user` member attempting to update `/organizations/org_1/members/u2` with `role: "admin"`.
3. **Cross-Tenant Template Read**: Active member of `org_alpha` attempting `get` or `list` on `/organizations/org_beta/templates`.
4. **Raw Token or Password Injection**: Attempting to write `rawToken` or `password` into `/users/{uid}` or `/organizations/{orgId}/invitations/{invId}` (rejected by `hasOnly`).
5. **Shadow Field Injection on Template**: Org admin updating a template with `{ ..., isSuperAdmin: true }`.
6. **Value Poisoning on Update**: Org admin updating `organizationName` with a 50,000-character string.
7. **Timestamp Forgery**: User creating a generated document with a forged `createdAt` timestamp instead of `request.time`.
8. **Immutable Field Mutation**: Org admin updating `organizationId` or `createdByUid` on an existing organization.
9. **Org User Publishing Template**: Member with `role: "user"` attempting to create, update, or delete `/organizations/org_1/templates/t1`.
10. **Cross-User History Scraping**: Org user `u2` attempting `list` on `/organizations/org_1/documents` without filtering `generatedByUid == request.auth.uid`.
11. **Suspended Organization Write**: Admin of a `Suspended` organization attempting to create a template or document.
12. **ID Poisoning Attack**: Attempting to create a document with a 500-character or path-traversal ID (`id: "../../hack"`).
