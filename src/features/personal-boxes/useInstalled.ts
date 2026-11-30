import { useEffect, useState } from 'react';
import { type Installed, installed } from './storage';
export function useInstalled(enabled = true) {
  const [items, setItems] = useState<Installed[]>([]),
    [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let revision = 0;
    function refresh() {
      const seq = ++revision;
      installed()
        .then((list) => {
          if (seq === revision) setItems(list);
        })
        .catch(() => {
          if (seq === revision) setItems([]);
        })
        .finally(() => {
          if (seq === revision) setReady(true);
        });
    }
    refresh();
    const channel =
      typeof BroadcastChannel === 'function'
        ? new BroadcastChannel('magic-box-personal')
        : null;
    channel?.addEventListener('message', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('personal-boxes-changed', refresh);
    return () => {
      revision++;
      channel?.close();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('personal-boxes-changed', refresh);
    };
  }, [enabled]);
  return { items, ready };
}
