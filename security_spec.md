# Security Specification — EduCloud Storage

## 1. Data Invariants
1. **Admin-Only Cloud Management**: Only verified administrators (`request.auth.token.email_verified == true` and either the bootstrapped admin email `dimasajja983@gmail.com` or an entry in `/admins/{request.auth.uid}`) may read, list, create, update, or delete cloud buckets, folders, files, or activity logs. Public anonymous/unauthenticated access to Firestore is strictly denied.
2. **Relational Referential Integrity (Master Gate)**:
   - A `/buckets/{bucketId}/folders/{folderId}` document cannot be created unless the parent `/buckets/{bucketId}` exists (`exists(...)`) and `incoming().bucketId == bucketId`.
   - A `/files/{fileId}` document cannot be created unless its referenced `/buckets/{incoming().bucketId}` and `/buckets/{incoming().bucketId}/folders/{incoming().folderId}` exist.
3. **Strict Schema & Key Whitelisting**: Every entity (`AdminUser`, `Bucket`, `Folder`, `StoredFile`, `ActivityLog`, `SystemSeedStatus`) validates `keys().hasAll(...)` and `keys().hasOnly(...)`, strict types, string length caps, regex ID/slug patterns, and server-side timestamps (`request.time`).
4. **Immutability & Ownership**: `ownerId` / `actorId` must equal `request.auth.uid` on create, and `createdAt` / `ownerId` cannot be mutated on update.
5. **PII Isolation**: No email addresses, phone numbers, or addresses are stored inside `/buckets`, `/folders`, `/files`, or `/activityLogs`. Only non-PII `ownerId` and `uploadedByName` / `actorName` are stored.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Bucket List**: Anonymous client calls `list('/buckets')`.
2. **Unverified Email Admin Spoof**: User signs in with `email: 'dimasajja983@gmail.com'` and `email_verified: false`.
3. **Self-Assigned Admin Escalation**: Non-admin user attempts `create('/admins/attackerUid', { uid: 'attackerUid', role: 'admin', ... })`.
4. **Shadow Field Injection on Bucket**: Admin sends `{ ...validBucket, isPublicOverride: true }`.
5. **ID Poisoning on Bucket**: Admin attempts `create('/buckets/INVALID_UPPERCASE!!', ...)` or 200-char ID.
6. **Orphaned Folder Write**: Admin attempts `create('/buckets/nonexistent-bucket/folders/f1', ...)` where parent bucket does not exist.
7. **Orphaned File Metadata Write**: Admin creates `/files/f1` pointing to a nonexistent `bucketId` or `folderId`.
8. **File Format Bypass**: Admin attempts to upload `/files/malware` with `format: 'EXE'` or `sizeBytes: 999999999`.
9. **Identity Spoofing on File**: User sets `ownerId: 'victim_uid'` instead of `request.auth.uid`.
10. **Timestamp Backdating**: Admin creates bucket with `createdAt` set to a client-chosen past date (`!= request.time`).
11. **Immutable Field Mutation**: Admin updates `/buckets/bucket-akademik` attempting to change `ownerId` or `createdAt`.
12. **Blanket Query Scraping**: Non-admin authenticated user attempts `list('/files')` or `list('/activityLogs')`.
