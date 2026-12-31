import type { PublicationDateWindow } from '../catalog/filter-catalog.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function resolveDateCutoff(window: PublicationDateWindow, referenceTime: Date = new Date()): Date {
  if (window === 'last-30-days') return new Date(referenceTime.getTime() - 30 * DAY_MS);
  if (window === 'last-6-months') {
    const target = new Date(Date.UTC(referenceTime.getUTCFullYear(), referenceTime.getUTCMonth() - 6, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(referenceTime.getUTCDate(), lastDay));
    target.setUTCHours(referenceTime.getUTCHours(), referenceTime.getUTCMinutes(), referenceTime.getUTCSeconds(), referenceTime.getUTCMilliseconds());
    return target;
  }
  const target = new Date(Date.UTC(referenceTime.getUTCFullYear() - 1, referenceTime.getUTCMonth(), 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(referenceTime.getUTCDate(), lastDay));
  target.setUTCHours(referenceTime.getUTCHours(), referenceTime.getUTCMinutes(), referenceTime.getUTCSeconds(), referenceTime.getUTCMilliseconds());
  return target;
}

/** Returns true if publicationDate falls within the window (inclusive of the cutoff), relative to referenceTime. */
export function isWithinPublicationWindow(
  publicationDate: string,
  window: PublicationDateWindow,
  referenceTime: Date = new Date(),
): boolean {
  const cutoff = resolveDateCutoff(window, referenceTime);
  const time = new Date(publicationDate).getTime();
  return Number.isFinite(time) && time >= cutoff.getTime() && time <= referenceTime.getTime();
}
