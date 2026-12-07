# Ledger & Sync Integrity Policy

These rules are mandatory for all Ledger rendering, deduplication, duplicate detection, and Firestore receipt/invoice query changes in `ReceiptScannerApp` and `BIM Landing Page`:

1. **Never Deduplicate Synced Firestore Documents by Content:**
   - Client-side deduplication in `ReceiptHistoryScreen.js` (mobile) and `portalService.ts` (web) MUST only collapse an unsynced/offline placeholder (`offline-` ID prefix, `pendingSync === true`, or `cloudSynced === false`) with its newly synced Firestore record.
   - Never collapse or hide two distinct Firestore documents that already have separate server `doc.id` values—even if they share identical `supplier`, `invoiceNumber`, `invoiceDate`, `total`, and `createdAt` timestamps.

2. **Separate Duplicate Detection from Ledger Rendering & KPI Sums:**
   - Duplicate invoices (`annotateDuplicateReceipts` / duplicate flags) MUST remain visible as distinct rows in the Ledger list (so rendered card count always equals the summary header count) with their `Duplicate` badge and resolution actions (`Not a Duplicate` / `Remove Duplicate`), while remaining excluded from `TOTAL` / KPI financial sums unless marked `Not a Duplicate`.

3. **Maintain Single-Source-of-Truth Owner Scoping Across Web & Mobile:**
   - Any Firestore query that reads or checks receipts/invoices (`fetchAllKnownReceipts` in `ReceiptScannerApp/services/receiptSafeguards.js`, `ReceiptHistoryScreen.js`, and `portalService.ts` in `BIM Landing Page`) MUST scope queries strictly to the active signed-in user/workspace across all supported owner fields (`uid`, `ownerUid`, `userId`, `adminUid`, `ownerId`, `companyId`, and `userEmail`) and both `users/{uid}/receipts` and `users/{uid}/invoices`.
   - Never execute an unfiltered `collection(db, 'receipts')` query without an owner `where(...)` clause.
