/**
 * Extracts a normalized lowercase Firebase/Firestore error code from an unknown
 * thrown value. Returns an empty string when no code is present.
 */
export function getFirestoreErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? code.trim().toLowerCase() : '';
}

/**
 * Returns true when an error indicates a missing Firestore document.
 */
export function isFirestoreNotFoundError(err: unknown): boolean {
  const code = getFirestoreErrorCode(err);
  return code === 'not-found' || code === 'firestore/not-found';
}

/**
 * Returns true when an error indicates Firestore denied access.
 */
export function isFirestorePermissionDeniedError(err: unknown): boolean {
  const code = getFirestoreErrorCode(err);
  return code === 'permission-denied' || code === 'firestore/permission-denied';
}
