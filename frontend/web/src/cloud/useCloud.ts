import { useSyncExternalStore } from 'react';
import { onCloudChange } from './session';

let version = 0;
onCloudChange(() => version++);

/** Re-renders when any provider signs in or out. Returns a counter to use as a dependency. */
export function useCloudVersion() {
  return useSyncExternalStore(onCloudChange, () => version);
}
