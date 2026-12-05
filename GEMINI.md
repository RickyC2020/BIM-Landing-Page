# Project Sync & Reorder Forecast Invariants

These invariants are mandatory for all edits across **BIM-Landing-Page** (Web) and **ReceiptScannerApp** (Mobile) so Ledger totals, supplier balances, and reorder forecasts remain 1:1 synchronized:

1. **Cross-Collection Invoice Deduplication:**
   - Always collapse mirror documents between `receipts` and `users/{ownerUid}/invoices` into a single canonical invoice set (preserving non-empty line items) before computing balances, unpaid counts, or reorder forecasts.
   - Never inject unlinked or deleted mirror documents from `users/{ownerUid}/invoices` on top of the authoritative `receipts` collection.

2. **Exclude Duplicates From Forecast Cadence:**
   - Never pass duplicate-flagged invoices (`isDuplicate === true` or matched by dynamic duplicate detection) into `computeReorderForecast` item order dates, or duplicate scans will create fake restock dates and shift `Overdue` items to `Stocked`.

3. **SKU Alias & Fuzzy Merge Guard:**
   - Never merge two line items via `skuAliases`, partial SKU matching, or fuzzy description matching when their pack-size tokens conflict or their non-pack-size core product tokens have similarity `< 0.75` (e.g., `MELON WATA 24X600ML` must stay separate from `WATA 24X600ML`).

4. **Web & Mobile 1:1 Parity:**
   - Any change to invoice deduplication, `computeReorderForecast`, or `pausedRestockItems` / `Dormant` urgency handling in `BIM-Landing-Page` (`src/services/portalService.ts`, `src/services/reorderForecast.ts`, `src/components/SuppliersTab.tsx`) must be mirrored identically in `ReceiptScannerApp` (`services/reorderForecast.js`, `components/SuppliersScreen.js`).

5. **Supplier Merge & Unmerge Hygiene:**
   - Always run cross-collection invoice deduplication **after** supplier merge/alias mapping resolves the canonical supplier name, and exclude `isDuplicate === true` invoices from `computeReorderForecast`.
   - When merging suppliers, filter `skuAliases` through `coreMatchScore >= 0.75` and pack-size compatibility before copying to the target supplier.
   - When unmerging a supplier, prune stale `skuAliases` whose source SKU no longer exists in the surviving supplier's invoices and prune stale `pausedRestockItems` keys (`{supplierName}::{itemKey}`) for the restored supplier.

6. **Dynamic Duplicate Invoice Detection (No False Positives on Distinct Invoice Numbers):**
   - Never trust stale persisted `isDuplicate` flags in Firestore alone—always compute duplicate status dynamically from the deduplicated canonical invoice set.
   - Two invoices with **distinct, non-empty invoice numbers** are NEVER duplicates regardless of matching supplier, date, or dollar amount.
   - Only flag a user-facing duplicate when: (a) `canonicalSupplier` and normalized `invoiceNumber` both match across two distinct records, or (b) at least one record lacks an `invoiceNumber` and `canonicalSupplier + invoiceDate + exactTotalAmount` all match.

7. **Reactive, Non-Blocking Forecasting, Price Hike & Check Price Pipeline:**
   - Reorder Forecasting (`computeReorderForecast`), Price Hike detection, and Check Price SKU lookups must derive reactively via `useMemo` from the deduplicated canonical invoice state on every invoice or line-item add, edit, status change, or delete—never from stale cached item prices or un-updated secondary invoice lists.
   - Invoice save/edit handlers must update canonical in-memory state and invalidate/update local caches immediately, while secondary mirror writes and store stats delta updates run asynchronously in the background without blocking save UI responsiveness.

8. **Store-Level Extraction Memory (`users/{ownerUid}/extractionRules/default`):**
   - Manual corrections to an invoice's `supplier` or line-item descriptions during edit (`InvoiceEditModal` on Web, `ReceiptHistoryScreen` on Mobile) must persist `{ normalizedRaw -> canonical }` mappings asynchronously into `users/{ownerUid}/extractionRules/default` (`supplierAliases` and `itemAliases`, capped at 300 `itemAliases` entries) without blocking the Save button.
   - New Gemini invoice extractions must inject the store's known supplier names into the prompt and apply `applyExtractionMemory` to normalize `supplierAliases` and `itemAliases` immediately after JSON parsing.

9. **Firestore Security Rules Sync Guardrail (`supermarket-receipt-bot`):**
   - `ReceiptScannerApp/firestore.rules` (located at `/Users/ricardocampbell/Desktop/APPS/SIM/ReceiptScannerApp/firestore.rules`) is the **sole master** Firestore Security Rules file for Firebase project `supermarket-receipt-bot` (shared across Mobile and Web).
   - Never edit or deploy `firestore.rules` independently from the `BIM Landing Page` repository.
   - Before adding or modifying any Firestore client read, write, query, or billing/staff field on the web portal, inspect `/Users/ricardocampbell/Desktop/APPS/SIM/ReceiptScannerApp/firestore.rules` for schema allowlists (`hasOnlyAllowedFields`, `affectedKeys().hasOnly`) and update both the master rules and `/Users/ricardocampbell/Desktop/APPS/SIM/ReceiptScannerApp/__tests__/firestore.rules.test.js` (`npm run test:rules`) before deploying.
