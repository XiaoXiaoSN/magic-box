// biome-ignore-all lint/suspicious/noArrayIndexKey: Template blocks and table cells are immutable, positional presentation data within one run.
import { useEffect, useRef, useState } from 'react';
import {
  type Package,
  type ParamValues,
  parseParam,
  type Result,
} from '../../../packages/magic-box-sdk/schema';
import { useLocale } from '../../contexts/LocaleContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import copy from '../../functions/clipboard';
import { parseInput } from '../../functions/parseOptions';
import { runPersonal } from './client';

function ResultBody({ pkg, result }: { pkg: Package; result: Result }) {
  if (result.status === 'error') return <p role="alert">{result.message}</p>;
  const card = pkg.manifest.cards[result.card];
  if (card.view !== 'template')
    return (
      <pre>
        {card.view === 'code' ? (
          <code>{result.plaintextOutput}</code>
        ) : (
          result.plaintextOutput
        )}
      </pre>
    );
  return (
    <>
      {pkg.manifest.templates[card.templateId].blocks.map((b, i) => {
        const v = result.data?.[b.field];
        if (b.type === 'code')
          return (
            <pre key={i}>
              <code>{String(v)}</code>
            </pre>
          );
        if (b.type === 'text')
          return (
            <p key={i}>
              {b.label && <strong>{b.label} </strong>}
              {String(v)}
            </p>
          );
        if (b.type === 'keyValue')
          return (
            <dl key={i}>
              {(v as { label: string; value: string }[]).map((p, j) => (
                <div key={j}>
                  <dt>{p.label}</dt>
                  <dd>{p.value}</dd>
                </div>
              ))}
            </dl>
          );
        return (
          <table key={i}>
            <thead>
              <tr>
                {b.columns.map((c, j) => (
                  <th key={j}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(v as string[][]).map((row, j) => (
                <tr key={j}>
                  {row.map((c, k) => (
                    <td key={k}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </>
  );
}
export default function RunPanel({
  pkg,
  raw,
  values,
  onStart,
  onPass,
  onPaste,
  preview,
}: {
  pkg: Package;
  raw: string;
  values: ParamValues;
  onStart?: () => void;
  onPass?: () => void;
  onPaste: (text: string) => void;
  preview: boolean;
}) {
  const { locale } = useLocale(),
    tw = locale === 'tw',
    { prefs } = usePreferences();
  const [rows, setRows] = useState<{ id: string; r: Result }[]>([]),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function run() {
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    onStart?.();
    setRows([]);
    setBusy(true);
    setNotice('');
    try {
      const [input, options] = parseInput(raw);
      const m = pkg.manifest;
      if (
        input.length > (m.input?.maxCodeUnits ?? 100000) ||
        (!m.input?.allowBlank && !input.trim())
      )
        throw Error(tw ? '輸入為空或超過長度限制' : 'Empty or oversized input');
      const ops = m.operations.filter((op) =>
        [op.directive, ...(op.aliases ?? [])].some((d) =>
          Object.hasOwn(options ?? {}, d),
        ),
      );
      if (!ops.length)
        throw Error(
          tw
            ? '請在獨立一行輸入啟動指令'
            : 'Add an operation directive on its own line',
        );
      const results: { id: string; r: Result }[] = [];
      const errors: string[] = [];
      const now = Date.now(),
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const context = {
        now,
        locale,
        timezone,
        timezoneOffset:
          prefs.timezoneMode === 'system'
            ? -new Date(now).getTimezoneOffset() / 60
            : prefs.timezoneOffset,
        preview,
      };
      for (const op of ops) {
        try {
          const params: ParamValues = Object.create(null);
          for (const [key, p] of Object.entries(m.params)) {
            const inputKeys = [
              ...(p.directive ? [p.directive] : []),
              ...(op.valueParam === key
                ? [op.directive, ...(op.aliases ?? [])]
                : []),
            ];
            const provided = inputKeys
              .filter(
                (k) =>
                  Object.hasOwn(options ?? {}, k) &&
                  (k === p.directive || options?.[k] !== true),
              )
              .map((k) => options?.[k]);
            if (new Set(provided).size > 1)
              throw Error(`Conflicting parameter ${key}`);
            params[key] = parseParam(
              key,
              p,
              provided[0] ?? values[key] ?? p.default,
            );
          }
          const list = await runPersonal(
            pkg,
            { input, operation: op.id, context, params },
            ac.signal,
          );
          for (const r of list)
            results.push({ id: JSON.stringify([op.id, r.card, r.key]), r });
        } catch (e) {
          if (ac.signal.aborted) return;
          errors.push(
            `${op.label} · ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
      if (ac.signal.aborted) return;
      setRows(results);
      setNotice(
        errors.join('\n') ||
          (!results.length ? (tw ? '沒有結果' : 'No results') : ''),
      );
      if (!errors.length && results.every((row) => row.r.status === 'ok'))
        onPass?.();
    } catch (e) {
      if (!ac.signal.aborted)
        setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      if (controller.current === ac) setBusy(false);
    }
  }
  return (
    <section>
      <button type="button" disabled={busy} onClick={run}>
        {busy ? (tw ? '執行中…' : 'Running…') : tw ? '執行' : 'Run'}
      </button>
      {busy && (
        <button type="button" onClick={() => controller.current?.abort()}>
          {tw ? '取消' : 'Cancel'}
        </button>
      )}
      <p role="status">{notice}</p>
      {rows.map(({ id, r }) => {
        const c = pkg.manifest.cards[r.card];
        const title = r.title ?? c.title;
        return (
          <article key={id}>
            <header>
              {c.tag ?? pkg.manifest.tag} · {c.kind ?? pkg.manifest.kind}
            </header>
            {c.expand === false ? (
              <>
                <h3>{title}</h3>
                <ResultBody pkg={pkg} result={r} />
              </>
            ) : (
              <details open>
                <summary>{title}</summary>
                <ResultBody pkg={pkg} result={r} />
              </details>
            )}
            {r.status === 'ok' && (
              <>
                <button
                  type="button"
                  onClick={async () =>
                    setNotice(
                      (await copy(r.plaintextOutput))
                        ? tw
                          ? '已複製'
                          : 'Copied'
                        : tw
                          ? '複製失敗'
                          : 'Copy failed',
                    )
                  }
                >
                  {tw ? '複製' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => onPaste(r.plaintextOutput)}
                >
                  {tw ? '貼回輸入框' : 'Use as input'}
                </button>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
