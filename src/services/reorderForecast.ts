import {
  computeReorderForecast as coreComputeReorderForecast,
  type ForecastHistoryEntry as CoreForecastHistoryEntry,
  type ReorderForecastResult as CoreReorderForecastResult,
  type RestockUrgency as CoreRestockUrgency,
} from '@bim/ledger-core';

export type ForecastHistoryEntry = CoreForecastHistoryEntry;
export type RestockUrgency = CoreRestockUrgency;
export type ReorderForecastResult = CoreReorderForecastResult;

export function computeReorderForecast(
  historyEntries: ForecastHistoryEntry[],
  targetDate = new Date(),
): ReorderForecastResult {
  return coreComputeReorderForecast(historyEntries, { targetDate });
}
