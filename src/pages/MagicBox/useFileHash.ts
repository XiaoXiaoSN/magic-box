import {
  type FileHashResult,
  MAX_HASH_FILE_BYTES,
} from '@functions/fileSha256';
import { type Box, BoxBuilder } from '@modules/Box';
import { useCallback, useEffect, useRef, useState } from 'react';

type State =
  | { kind: 'running'; name: string }
  | { kind: 'complete'; box: Box }
  | {
      kind: 'error';
      message: 'fileHash.limit' | 'fileHash.oneFile' | 'fileHash.failed';
    };

export function useFileHash() {
  const workerRef = useRef<Worker | null>(null);
  const [state, setState] = useState<State | null>(null);

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const reset = useCallback(() => {
    stop();
    setState(null);
  }, [stop]);

  function run(files: FileList | null) {
    if (!files?.length) return;
    stop();
    if (files.length !== 1) {
      setState({ kind: 'error', message: 'fileHash.oneFile' });
      return;
    }
    const file = files[0];
    if (file.size > MAX_HASH_FILE_BYTES) {
      setState({ kind: 'error', message: 'fileHash.limit' });
      return;
    }
    try {
      const worker = new Worker(
        new URL('../../functions/fileSha256.worker.ts', import.meta.url),
        { type: 'module' },
      );
      workerRef.current = worker;
      const complete = (result: FileHashResult) => {
        if (workerRef.current !== worker) return;
        stop();
        setState(
          result.ok
            ? {
                kind: 'complete',
                box: new BoxBuilder(`SHA-256 · ${file.name}`, result.digest)
                  .setTag('#')
                  .setKind('Hash')
                  .setShowExpandButton(false)
                  .build(),
              }
            : { kind: 'error', message: 'fileHash.failed' },
        );
      };
      worker.onmessage = (event: MessageEvent<FileHashResult>) =>
        complete(event.data);
      worker.onerror = () => complete({ ok: false });
      worker.onmessageerror = () => complete({ ok: false });
      setState({ kind: 'running', name: file.name });
      worker.postMessage(file);
    } catch {
      stop();
      setState({ kind: 'error', message: 'fileHash.failed' });
    }
  }

  return { state, run, reset };
}
