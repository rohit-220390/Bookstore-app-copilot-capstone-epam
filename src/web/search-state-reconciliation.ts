import { readSnapshot, writeSnapshot, type StorageLike } from './search-state-storage.js';
import type { SearchSnapshot } from './search-state.js';
import { classifyAndParseUrl, encodeSnapshot, replaceBsUrl, validateSnapshot } from './search-state-url.js';

/**
 * Reconcile the current in-memory state to both persistence sinks and verify
 * the source that would actually win on refresh. A valid URL is authoritative:
 * storage cannot compensate for a stale valid URL.
 */
export function reconcileSnapshot(
  snapshot: SearchSnapshot,
  storage: StorageLike | undefined,
  readCurrentUrl: () => URL,
  replaceCurrentUrl: (next: URL) => void,
): boolean {
  if (!validateSnapshot(snapshot)) return false;

  try {
    replaceCurrentUrl(replaceBsUrl(readCurrentUrl(), snapshot));
  } catch {
    // Continue to write storage even if URL construction/history mutation fails.
  }

  let classification: ReturnType<typeof classifyAndParseUrl> | undefined;
  try {
    classification = classifyAndParseUrl(readCurrentUrl());
  } catch {
    // An unreadable URL cannot be considered a durable source.
  }

  const storageWritten = writeSnapshot(storage, snapshot);
  if (classification?.classification === 'valid') {
    return encodeSnapshot(classification.snapshot) === encodeSnapshot(snapshot);
  }
  if (classification?.classification === 'absent' && storageWritten) {
    const readBack = readSnapshot(storage);
    return readBack !== undefined && encodeSnapshot(readBack) === encodeSnapshot(snapshot);
  }
  return false;
}
