import type {
  Package,
  ParamValues,
} from '../../../packages/magic-box-sdk/schema';
export type Installed = Package & {
  enabled: boolean;
  params: ParamValues;
  revision?: string;
};
export type InstallationChange =
  | { type: 'install'; pkg: Package }
  | { type: 'toggle'; enabled: boolean }
  | { type: 'remove' };
async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('magic-box-personal-v1', 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore('packages', { keyPath: 'manifest.id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function installed(): Promise<Installed[]> {
  const db = await database();
  try {
    return await new Promise<Installed[]>((resolve, reject) => {
      const req = db.transaction('packages').objectStore('packages').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
export async function change(
  id: string,
  update: InstallationChange,
): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('packages', 'readwrite'),
        store = tx.objectStore('packages');
      tx.oncomplete = () => resolve();
      tx.onabort = () =>
        reject(tx.error ?? Error('Conflicting personal directive'));
      if (update.type === 'remove') {
        store.delete(id);
        return;
      }
      if (update.type === 'toggle') {
        const request = store.get(id);
        request.onsuccess = () => {
          const latest: Installed | undefined = request.result;
          if (latest) store.put({ ...latest, enabled: update.enabled });
        };
        return;
      }
      const keys = (item: Package) =>
        item.manifest.operations
          .flatMap((op) => [op.directive, ...(op.aliases ?? [])])
          .concat(
            Object.values(item.manifest.params).flatMap((p) =>
              p.directive ? [p.directive] : [],
            ),
          );
      const all = store.getAll();
      all.onsuccess = () => {
        const taken = new Set(
          (all.result as Installed[])
            .filter((p) => p.manifest.id !== id)
            .flatMap(keys),
        );
        const { pkg } = update;
        if (keys(pkg).some((k) => taken.has(k))) tx.abort();
        else {
          store.put({
            ...pkg,
            enabled: true,
            params: pkg.params ?? {},
            revision: crypto.randomUUID(),
          } satisfies Installed);
        }
      };
    });
    window.dispatchEvent(new Event('personal-boxes-changed'));
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel('magic-box-personal');
      channel.postMessage('changed');
      channel.close();
    }
  } finally {
    db.close();
  }
}
