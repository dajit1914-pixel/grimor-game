
import {useEffect} from 'react';

const sdk = {
  startGame: () => {},
};

export function usePlayground() {
  return {sdk, isReady: true};
}

export function usePlaygroundResume({
  isReady,
  onAutoStart,
}: {
  isReady: boolean;
  onAutoStart: () => void;
}) {
  return {
    initialLevel: 1,
    initialScore: 0,
    persistenceEnabled: false,
    autoStartPending: false,
  };
}

export function usePlaygroundGameLifecycle(
  gameState: unknown,
  sdkInstance: typeof sdk,
) {
  useEffect(() => {}, [gameState, sdkInstance]);
}

