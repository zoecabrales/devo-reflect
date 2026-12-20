// Which gardens the daily sweep may delete. Pure, so it can be tested.

/** The most gardens one run deletes; the rest wait for the next day. */
export const MAX_DELETES_PER_RUN = 200;

/** Below this many gardens, the share check is skipped (a few is normal). */
const SHARE_CHECK_FROM = 20;

/** A run that would delete more than this share of all gardens is refused. */
const MAX_SHARE = 0.25;

/**
 * The gardens to delete, from the uids the auth server said it has no login
 * for. Answers null when that is suspiciously many (a wrong project or a bad
 * lookup would look the same), so nothing is deleted.
 */
export function chooseOrphans(totalGardens: number, notFound: string[]): string[] | null {
  if (totalGardens >= SHARE_CHECK_FROM && notFound.length > totalGardens * MAX_SHARE) {
    return null;
  }
  return notFound.slice(0, MAX_DELETES_PER_RUN);
}
