/**
 * Offline, Firestore's getDocs doesn't fail: it answers from the cache on the
 * device, which here is empty after a page load. That would look like the
 * user has no data, so an empty answer that never came from the server is an
 * error instead.
 */
export function requireLoaded<
  T extends { empty: boolean; metadata: { fromCache: boolean } },
>(snapshot: T): T {
  if (snapshot.empty && snapshot.metadata.fromCache) {
    throw new Error("Not loaded: the server couldn't be reached");
  }
  return snapshot;
}
