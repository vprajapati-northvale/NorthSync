# Security Specification — Norfolk Master Tracker (Firestore)

## 1. Data Invariants
1. **Default Deny**: Every unmatched Firestore path denies read and write.
2. **Email Verification Gate**: All authenticated writes require `request.auth.token.email_verified == true`.
3. **PII Isolation**: User email addresses are stored exclusively inside `/users/{uid}/private/info` and are readable only by the owning user or a verified admin. Team directory docs in `/workspaces/{workspaceId}/members/{memberId}` contain no emails or phone numbers.
4. **Admin Bootstrap & RBAC Protection**: Only the verified runtime admin (`vprajapati@northvale.ae`) or an existing admin doc in `/admins/{uid}` can create admin markers. Standard members cannot self-promote `canApproveFinal`, `canManageUsers`, or `canManageCompanies`.
5. **Master Gate**: All subcollections under `/workspaces/{workspaceId}/...` check membership via `isMember(workspaceId)` or `isAdmin()`.
6. **Append-Only Audit Log**: Documents in `/workspaces/{workspaceId}/activities/{activityId}` cannot be updated or deleted after creation (`allow update, delete: if false`).
7. **Server Timestamps**: `createdAt` on create and `updatedAt` on update must equal `request.time`. `createdAt` and `createdByUid` / `ownerId` are immutable on update.
8. **ID Poisoning & Payload Size Guards**: Single-document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Every string and array enforces an explicit `.size()` maximum.
9. **Approval Gate**: Tasks requiring final approval (`requiresFinalApproval == true`) cannot transition to `status == 'completed'` unless `approvalStatus == 'approved'` (or user is admin).

## 2. The "Dirty Dozen" Attack Payloads (All Expected: `PERMISSION_DENIED`)
1. Unauthenticated read of `/workspaces/norfolk/tasks/task-101`.
2. Verified non-admin user reading another user's `/users/other-uid/private/info`.
3. Unverified email spoof `{ email: "vprajapati@northvale.ae", email_verified: false }` creating `/admins/spoof-uid`.
4. Shadow field injection on task create: `{ ..., isVerified: true, secretBackdoor: 1 }`.
5. Identity spoofing on task create: `{ ..., createdByUid: "someone-else" }`.
6. Modifying immutable `createdAt` or `createdByUid` on task update.
7. Deleting or updating an audit event in `/workspaces/norfolk/activities/act-1`.
8. Non-admin setting `canManageUsers: true` or `canApproveFinal: true` on their own member doc.
9. Oversized document ID poisoning: `/workspaces/norfolk/tasks/` + `"a".repeat(500)`.
10. Completing a mandatory-approval task with `approvalStatus: "awaiting"` as a non-admin.
11. Injecting client-forged timestamp `createdAt: Timestamp(1999)` instead of `serverTimestamp()`.
12. Unscoped `list` attempt by a user who is NOT a member of `/workspaces/norfolk`.
