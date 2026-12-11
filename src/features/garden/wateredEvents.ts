// Lets any screen hear that the garden was just watered, so the "Plant
// watered" note can show and the plant on screen can refresh.

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribes; returns the function that unsubscribes. */
export function onWatered(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitWatered(): void {
  listeners.forEach((listener) => listener());
}
