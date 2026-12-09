/**
 * Resolves with the promise's value, or with `fallback` if the promise
 * rejects or takes longer than `ms`. Never rejects.
 *
 * Used where a slow or unreachable server must not hold up something that
 * works without it, e.g. opening a Bible chapter (the text is on the device)
 * while the bookmark list (Firestore) is unreachable offline.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  fallback: T,
): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

/**
 * Waits for the promise, but gives up after `ms` and says so (the promise
 * itself keeps going). A rejection still rejects.
 *
 * Used for saving: offline, a write only finishes once the server confirms
 * it, so without a limit the Save button would spin forever.
 */
export function raceTimeout<T>(
  promise: Promise<T>,
  ms: number,
): Promise<{ timedOut: false; value: T } | { timedOut: true }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ timedOut: true }), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve({ timedOut: false, value });
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
