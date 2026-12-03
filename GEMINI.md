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
