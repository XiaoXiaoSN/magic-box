import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MAX_PACKAGE_BYTES,
  type Package,
  type ParamValues,
  parsePackage,
} from '../../../packages/magic-box-sdk/schema';
import { useLocale } from '../../contexts/LocaleContext';
import { downloadFile } from '../../functions/download';
import { activateLocalAIPrivacy } from '../../functions/localAIPrivacy';
import CardEditor from './CardEditor';
import RunPanel from './RunPanel';
import {
  change,
  type InstallationChange,
  type Installed,
  installed,
} from './storage';
import './personal.css';

function starter(file: File): Package['manifest'] {
  const runtime = file.name.split('.').pop();
  if (runtime !== 'js' && runtime !== 'ts' && runtime !== 'wasm')
    throw Error('Expected .box.json, .js, .ts or .wasm');
  const id =
    'my-' +
    (file.name
      .slice(0, -runtime.length - 1)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .slice(0, 42) || 'tool');
  return {
    apiVersion: 1,
    id,
    version: '1.0.0',
    runtime,
    entry: file.name,
    name: file.name,
    description: '',
    kind: 'Transform',
    tag: '#',
    defaultInput: `hello\n::${id}`,
    operations: [{ id: 'run', label: 'Run', directive: id }],
    params: {},
    templates: {},
    cards: { result: { title: file.name, view: 'text' } },
  };
}
export default function PersonalBoxes() {
  const { locale } = useLocale(),
    tw = locale === 'tw';
  const [saved, setSaved] = useState<Installed[]>([]),
    [manifest, setManifest] = useState(''),
    [source, setSource] = useState(''),
    [input, setInput] = useState(''),
    [values, setValues] = useState<ParamValues>({});
  const [passed, setPassed] = useState(false),
    [notice, setNotice] = useState(''),
    [revision, setRevision] = useState(0);
  const serial = useRef(0);
  const parsed = useMemo(() => {
    try {
      return {
        pkg: parsePackage(
          JSON.stringify({ manifest: JSON.parse(manifest), source }),
        ),
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Invalid package' };
    }
  }, [manifest, source]);
  const pkg = parsed.pkg;
  useEffect(() => {
    activateLocalAIPrivacy();
    let active = true;
    installed()
      .then((s) => {
        if (active) setSaved(s);
      })
      .catch(() => {
        if (active) setNotice('IndexedDB unavailable');
      });
    return () => {
      active = false;
      serial.current++;
    };
  }, []);
  function edited() {
    serial.current++;
    setPassed(false);
    setNotice('');
    setRevision((n) => n + 1);
  }
  function open(p: Package) {
    edited();
    setManifest(JSON.stringify(p.manifest, null, 2));
    setSource(p.source);
    setValues(p.params ?? {});
    setInput(p.manifest.defaultInput);
  }
  async function load(read: () => Promise<Package>) {
    const seq = ++serial.current;
    try {
      const p = await read();
      if (seq === serial.current) open(p);
    } catch (e) {
      if (seq === serial.current) setNotice(String(e));
    }
  }
  async function readFile(file: File) {
    if (file.size > MAX_PACKAGE_BYTES) throw Error('File exceeds 1 MB');
    if (file.name.endsWith('.json')) return parsePackage(await file.text());
    const m = starter(file);
    let code = '';
    if (m.runtime === 'wasm') {
      const bytes = new Uint8Array(await file.arrayBuffer());
      for (const b of bytes) code += String.fromCharCode(b);
      code = btoa(code);
    } else code = await file.text();
    return parsePackage(JSON.stringify({ manifest: m, source: code }));
  }
  async function mutate(id: string, update: InstallationChange) {
    try {
      await change(id, update);
      setSaved(await installed());
      setNotice(tw ? '已儲存變更' : 'Changes saved');
    } catch (e) {
      setNotice(String(e));
    }
  }
  function savePackage(p: Package, action: 'install' | 'export') {
    try {
      const params = Object.fromEntries(
        Object.entries(values).filter(([key]) =>
          Object.hasOwn(p.manifest.params, key),
        ),
      );
      const json = JSON.stringify({ ...p, params }, null, 2);
      const configured = parsePackage(json);
      if (action === 'install') {
        void mutate(p.manifest.id, { type: 'install', pkg: configured });
      } else {
        downloadFile(
          new Blob([json], { type: 'application/json' }),
          `${p.manifest.id}.box.json`,
        );
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Invalid package');
    }
  }
  return (
    <main className="personal-boxes">
      <Link to="/boxes">← {tw ? '工具庫' : 'Boxes'}</Link>
      <h1>{tw ? '我的 Box' : 'My Boxes'}</h1>
      <label>
        {tw ? '匯入套件或腳本' : 'Import package or script'}{' '}
        <input
          type="file"
          accept=".json,.js,.ts,.wasm"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void load(() => readFile(f));
          }}
        />
      </label>
      <fieldset>
        <legend>{tw ? '開啟範例' : 'Open example'}</legend>
        {['js', 'ts', 'wasm', 'base32'].map((lang) => (
          <button
            type="button"
            key={lang}
            onClick={() =>
              load(async () => {
                const r = await fetch(
                  `/examples/personal-boxes/${lang === 'base32' ? 'base32' : `unique-${lang}`}.box.json`,
                );
                if (!r.ok) throw Error('Example unavailable');
                return parsePackage(await r.text());
              })
            }
          >
            {lang.toUpperCase()}
          </button>
        ))}
      </fieldset>
      {saved.length > 0 && (
        <section>
          <h2>{tw ? '此瀏覽器的工具' : 'Installed in this browser'}</h2>
          {saved.map((p) => (
            <div key={p.manifest.id}>
              <button type="button" onClick={() => open(p)}>
                {p.manifest.name}
              </button>{' '}
              <label>
                <input
                  type="checkbox"
                  checked={p.enabled}
                  onChange={(e) =>
                    mutate(p.manifest.id, {
                      type: 'toggle',
                      enabled: e.target.checked,
                    })
                  }
                />
                {tw ? '啟用' : 'Enabled'}
              </label>{' '}
              <button
                type="button"
                onClick={() => mutate(p.manifest.id, { type: 'remove' })}
              >
                {tw ? '移除' : 'Remove'}
              </button>
            </div>
          ))}
        </section>
      )}
      <p role="status">{notice}</p>
      {manifest !== '' && (
        <>
          <div className="personal-editor">
            <label>
              Manifest (JSON)
              <textarea
                rows={15}
                value={manifest}
                onChange={(e) => {
                  edited();
                  setManifest(e.target.value);
                }}
              />
            </label>
            <label>
              {tw ? '入口程式' : 'Entry source'}
              <textarea
                rows={15}
                spellCheck={false}
                value={source}
                onChange={(e) => {
                  edited();
                  setSource(e.target.value);
                }}
              />
            </label>
          </div>
          {parsed.error && <p role="alert">{parsed.error.slice(0, 500)}</p>}
          {pkg && (
            <>
              <h2>{pkg.manifest.name}</h2>
              <p>{pkg.manifest.description}</p>
              <CardEditor
                manifest={pkg.manifest}
                onChange={(next) => {
                  edited();
                  setManifest(JSON.stringify(next, null, 2));
                }}
              />
              {Object.entries(pkg.manifest.params).map(([key, p]) => (
                <label key={key} htmlFor={`personal-param-${key}`}>
                  {p.label}{' '}
                  {p.type === 'select' ? (
                    <select
                      id={`personal-param-${key}`}
                      value={String(values[key] ?? p.default ?? '')}
                      onChange={(e) => {
                        edited();
                        setValues({ ...values, [key]: e.target.value });
                      }}
                    >
                      <option value="" />
                      {p.choices.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : p.type === 'boolean' ? (
                    <select
                      id={`personal-param-${key}`}
                      value={String(values[key] ?? p.default ?? '')}
                      onChange={(e) => {
                        edited();
                        setValues({ ...values, [key]: e.target.value });
                      }}
                    >
                      <option value="" />
                      <option>true</option>
                      <option>false</option>
                    </select>
                  ) : (
                    <input
                      id={`personal-param-${key}`}
                      type={p.type === 'number' ? 'number' : 'text'}
                      value={String(values[key] ?? p.default ?? '')}
                      onChange={(e) => {
                        edited();
                        setValues({ ...values, [key]: e.target.value });
                      }}
                    />
                  )}
                </label>
              ))}
              <label>
                {tw ? '測試輸入' : 'Test input'}
                <textarea
                  value={input}
                  onChange={(e) => {
                    edited();
                    setInput(e.target.value);
                  }}
                />
              </label>
              <RunPanel
                key={revision}
                pkg={pkg}
                raw={input}
                values={values}
                preview
                onStart={() => setPassed(false)}
                onPaste={(v) => {
                  edited();
                  setInput(v);
                }}
                onPass={() => setPassed(true)}
              />
              <button
                type="button"
                disabled={!passed}
                onClick={() => savePackage(pkg, 'install')}
              >
                {saved.some((p) => p.manifest.id === pkg.manifest.id)
                  ? tw
                    ? '更新已安裝版本'
                    : 'Update installation'
                  : tw
                    ? '安裝並啟用'
                    : 'Install and enable'}
              </button>
              <button type="button" onClick={() => savePackage(pkg, 'export')}>
                {tw ? '匯出套件' : 'Export package'}
              </button>
            </>
          )}
        </>
      )}
    </main>
  );
}
