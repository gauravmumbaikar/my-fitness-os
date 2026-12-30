import { useCallback, useEffect, useState } from 'react';

export type UpdateCheckResult = 'up_to_date' | 'update_found' | 'unsupported' | 'offline_or_error';

/**
 * Monitors the active PWA Service Worker for updates without requiring virtual:pwa-register types.
 * Avoids showing a false "update ready" banner on the very first installation.
 */
export function usePwaUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (hadControllerAtBoot) {
        setUpdateAvailable(true);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    let cleanupStateListener: (() => void) | undefined;

    void navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;
      if (reg.waiting && hadControllerAtBoot) {
        setUpdateAvailable(true);
      }
      const onUpdateFound = () => {
        const installing = reg.installing;
        if (!installing) return;
        const onStateChange = () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            setUpdateAvailable(true);
          }
        };
        installing.addEventListener('statechange', onStateChange);
        cleanupStateListener = () => installing.removeEventListener('statechange', onStateChange);
      };
      reg.addEventListener('updatefound', onUpdateFound);
      const prevCleanup = cleanupStateListener;
      cleanupStateListener = () => {
        reg.removeEventListener('updatefound', onUpdateFound);
        prevCleanup?.();
      };
    });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      cleanupStateListener?.();
    };
  }, []);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return 'unsupported';
    }
    setIsChecking(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        return 'unsupported';
      }
      await reg.update();

      if (reg.waiting) {
        setUpdateAvailable(true);
        return 'update_found';
      }

      if (reg.installing) {
        setUpdateAvailable(true);
        return 'update_found';
      }

      return 'up_to_date';
    } catch {
      return 'offline_or_error';
    } finally {
      setIsChecking(false);
    }
  }, []);

  const applyUpdate = useCallback(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        window.location.reload();
      });
    } else {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  return {
    updateAvailable,
    isChecking,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
  };
}
