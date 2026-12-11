import { retryableLazy } from '@components/ErrorBoundary';
import MagicBox from '@components/MagicBox';
import DirectiveAutocomplete, {
  DirectiveChips,
} from '@components/MagicBox/DirectiveAutocomplete';
import ShareLinkButton from '@components/ShareLinkButton';
import {
  activateLocalAIPrivacy,
  isPrivateInput,
} from '@functions/localAIPrivacy';
import { buildShareLink } from '@functions/shareLink';
import type React from 'react';
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import { useInputDraft } from '../../contexts/InputDraftContext';
import { useLocale } from '../../contexts/LocaleContext';
import type { HistoryItem } from '../../hooks/useSearchHistory';
import {
  MAX_HISTORY_PREVIEW_CHARS,
  useSearchHistory,
} from '../../hooks/useSearchHistory';
import { type Locale, type Translations, toIntlLocale } from '../../i18n';
import SavedInputs from './SavedInputs';
import { useFileHash } from './useFileHash';

const QRCodeReader = retryableLazy(() => import('@components/QRCodeReader'));

const readSharedInput = (search: string): string | null => {
  const params = new URLSearchParams(search);
  return params.get('input') ?? params.get('i');
};

const historyPreview = (input: string): string => {
  const characters = Array.from(input);
  if (characters.length <= MAX_HISTORY_PREVIEW_CHARS) return input;
  return `${characters.slice(0, MAX_HISTORY_PREVIEW_CHARS - 1).join('')}…`;
};

const formatRelativeTime = (
  timestamp: number,
  locale: Locale,
  t: (
    key: keyof Translations,
    params?: Record<string, string | number>,
  ) => string,
): string => {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return t('time.justNow');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('time.minutesAgo', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hoursAgo', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('time.daysAgo', { n: days });
  return new Date(timestamp).toLocaleDateString(toIntlLocale(locale));
};

const MagicBoxPage = (): React.JSX.Element => {
  const location = useLocation();
  const { locale, t } = useLocale();
  const {
    applySharedInput,
    clearVersion,
    draft,
    rememberDraftHistoryEntry,
    shareEntryKey,
    takeDraftHistoryEntries,
    updateDraft,
  } = useInputDraft();
  const sharedInput = useMemo(
    () => readSharedInput(location.search),
    [location.search],
  );
  const initialInput =
    shareEntryKey === location.key ? draft : (sharedInput ?? draft);
  const [userInput, setUserInput] = useState(initialInput);
  const [magicIn, setMagicIn] = useState(initialInput);
  const [resetCounter, setResetCounter] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { state: fileHash, run: hashFiles, reset: resetFile } = useFileHash();
  const lastRecordedRef = useRef<string>('');
  const editedRef = useRef(false);
  const handledClearVersionRef = useRef(clearVersion);
  // caret index to restore after a programmatic (non-typing) value update;
  // null means "leave the caret where the browser puts it" (normal typing).
  const pendingCaretRef = useRef<number | null>(null);

  const { history, addEntry, removeEntry, removeEntries, clearHistory } =
    useSearchHistory();

  // Focus the textarea on first load so users can start typing without an
  // extra click.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Debounce input → magicIn so MagicBox doesn't run on every keystroke.
  useEffect(() => {
    const timeoutID = window.setTimeout(() => setMagicIn(userInput), 500);
    return () => window.clearTimeout(timeoutID);
  }, [userInput]);

  const privateInput = useMemo(() => isPrivateInput(userInput), [userInput]);

  useEffect(() => {
    if (handledClearVersionRef.current === clearVersion) return;
    handledClearVersionRef.current = clearVersion;
    lastRecordedRef.current = '';
    editedRef.current = false;
    pendingCaretRef.current = null;
    resetFile();
    setUserInput('');
    setMagicIn('');
    setResetCounter((counter) => counter + 1);
  }, [clearVersion, resetFile]);

  const resetEditSession = useCallback((): void => {
    takeDraftHistoryEntries();
    lastRecordedRef.current = '';
  }, [takeDraftHistoryEntries]);

  useLayoutEffect(() => {
    if (sharedInput === null || !applySharedInput(location.key, sharedInput)) {
      return;
    }
    resetEditSession();
    editedRef.current = false;
    pendingCaretRef.current = sharedInput.length;
    resetFile();
    setUserInput(sharedInput);
    setMagicIn(sharedInput);
  }, [
    applySharedInput,
    location.key,
    resetEditSession,
    resetFile,
    sharedInput,
  ]);

  const applyInput = useCallback(
    (value: string): void => {
      if (value === '') resetEditSession();
      editedRef.current = value !== '';

      if (isPrivateInput(value)) {
        removeEntries(takeDraftHistoryEntries());
        lastRecordedRef.current = '';
      }

      updateDraft(value);
      resetFile();
      setUserInput(value);
    },
    [
      removeEntries,
      resetEditSession,
      resetFile,
      takeDraftHistoryEntries,
      updateDraft,
    ],
  );

  const recordInput = useCallback(
    (rawInput: string): void => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        resetEditSession();
        return;
      }

      if (isPrivateInput(trimmed)) {
        removeEntries(takeDraftHistoryEntries());
        lastRecordedRef.current = '';
        updateDraft(rawInput);
        return;
      }

      if (rawInput === lastRecordedRef.current) return;
      lastRecordedRef.current = rawInput;
      const id = addEntry(rawInput);
      if (id !== undefined) rememberDraftHistoryEntry(id);
    },
    [
      addEntry,
      rememberDraftHistoryEntry,
      removeEntries,
      resetEditSession,
      takeDraftHistoryEntries,
      updateDraft,
    ],
  );

  useEffect(() => {
    if (privateInput) activateLocalAIPrivacy();
  }, [privateInput]);

  const replaceDirective = useCallback(
    (value: string, caret: number): void => {
      pendingCaretRef.current = caret;
      applyInput(value);
    },
    [applyInput],
  );

  // After a programmatic value replacement, the controlled textarea re-renders
  // with the new value but the browser would otherwise leave the caret at a
  // stale offset. Restore the intended caret position once the DOM reflects
  // the new value, using the ref only for selection (never as the value
  // source). Runs synchronously before paint to avoid a visible caret jump.
  // userInput is the intended trigger: the effect reads refs but must re-run
  // after every value commit so the caret is restored against the freshly
  // rendered DOM value.
  // biome-ignore lint/correctness/useExhaustiveDependencies: userInput is a deliberate trigger, not a read dependency
  useLayoutEffect(() => {
    const caret = pendingCaretRef.current;
    if (caret === null) return;
    pendingCaretRef.current = null;
    const el = inputRef.current;
    if (!el) return;
    const pos = Math.min(caret, el.value.length);
    el.setSelectionRange(pos, pos);
  }, [userInput]);

  // Replaces the whole input programmatically (QR scan, history pick, paste
  // back). Marks the caret to land at the end of the inserted text so the
  // next keystroke continues naturally.
  const replaceInput = useCallback(
    (value: string): void => {
      // a wholesale replacement starts a new edit session
      resetEditSession();
      editedRef.current = false;
      pendingCaretRef.current = value.length;
      updateDraft(value);
      resetFile();
      setUserInput(value);
    },
    [resetEditSession, resetFile, updateDraft],
  );

  const handleScannedInput = replaceInput;

  const handleHistorySelect = useCallback(
    (input: string): void => {
      replaceInput(input);
      setHistoryOpen(false);
      inputRef.current?.focus();
    },
    [replaceInput],
  );

  const handleHistoryDelete = (item: HistoryItem): void => {
    if (lastRecordedRef.current === item.input) lastRecordedRef.current = '';
    removeEntry(item.id);
  };

  const handleHistoryClear = (): void => {
    lastRecordedRef.current = '';
    clearHistory();
  };

  const handleInputBlur = useCallback(
    (event: React.FocusEvent<HTMLTextAreaElement>): void => {
      if (!editedRef.current) return;
      const target = event.relatedTarget;
      if (
        target instanceof Element &&
        target.closest('button, a, [role="button"]')
      ) {
        return;
      }
      recordInput(userInput);
    },
    [recordInput, userInput],
  );

  const handleShareCopied = useCallback(
    (copyKey: string | undefined): void => {
      if (copyKey === userInput) recordInput(userInput);
    },
    [recordInput, userInput],
  );

  return (
    <div className="home">
      <div className="home-inner">
        <div className="home-col">
          <div className="home-col-head">
            <span aria-hidden="true" className="dot" />
            <span>{t('magicBox.input')}</span>
            <DirectiveChips input={userInput} onReplace={replaceDirective} />
            <ShareLinkButton
              data-testid="copy-share-link"
              disabled={privateInput}
              disabledLabel={t('shareLink.privateInput')}
              getShareLink={() =>
                buildShareLink({ input: userInput, pathname: '/' })
              }
              copyKey={userInput}
              onCopySuccess={handleShareCopied}
            />
            <button
              aria-label={
                historyOpen
                  ? t('magicBox.closeHistory')
                  : t('magicBox.openHistory')
              }
              className={`history-toggle${historyOpen ? ' active' : ''}`}
              data-testid="history-toggle"
              onClick={() => setHistoryOpen((o) => !o)}
              type="button"
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="14"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="14"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </button>
          </div>

          {historyOpen ? (
            <div className="history-panel" data-testid="history-panel">
              <SavedInputs input={userInput} onLoad={handleHistorySelect} />
              {history.length > 0 ? (
                <>
                  <div className="history-list">
                    {history.map((item: HistoryItem) => {
                      const preview = historyPreview(item.input);
                      return (
                        <div className="history-item" key={item.id}>
                          <button
                            className="history-item-btn"
                            onClick={() => handleHistorySelect(item.input)}
                            title={preview}
                            type="button"
                          >
                            <span className="history-item-input">
                              {preview}
                            </span>
                            <span className="history-item-time">
                              {formatRelativeTime(item.timestamp, locale, t)}
                            </span>
                          </button>
                          <button
                            aria-label={t('magicBox.deleteEntry', {
                              input: item.input.slice(0, 30),
                            })}
                            className="history-item-del"
                            onClick={() => handleHistoryDelete(item)}
                            type="button"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    className="history-clear"
                    onClick={handleHistoryClear}
                    type="button"
                  >
                    {t('magicBox.clearHistory')}
                  </button>
                </>
              ) : (
                <div className="history-empty">{t('magicBox.noHistory')}</div>
              )}
            </div>
          ) : null}

          <section
            aria-label={t('magicBox.input')}
            className="input-card"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes('Files'))
                event.preventDefault();
            }}
            onDrop={(event) => {
              if (!event.dataTransfer.files.length) return;
              event.preventDefault();
              hashFiles(event.dataTransfer.files);
            }}
          >
            <DirectiveAutocomplete
              aria-label={t('magicBox.inputLabel')}
              className="magic-main-input"
              data-magic-input="true"
              data-testid="magic-input"
              name="magicInput"
              onBlur={handleInputBlur}
              onChange={applyInput}
              onFocus={() => setResetCounter((c) => c + 1)}
              onReplace={replaceDirective}
              placeholder={t('magicBox.placeholder')}
              rows={8}
              spellCheck={false}
              textareaRef={inputRef}
              value={userInput}
            />
            <input
              hidden
              type="file"
              ref={fileInputRef}
              onChange={(event) => {
                hashFiles(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              className="input-upload-btn"
              aria-label={t('fileHash.choose')}
              title={t('fileHash.choose')}
              onClick={() => fileInputRef.current?.click()}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4" />
              </svg>
            </button>
            <Suspense fallback={<div />}>
              <QrButton
                closeLabel={t('magicBox.closeQrReader')}
                dialogLabel={t('magicBox.qrDialog')}
                openLabel={t('magicBox.openQrReader')}
                setUserInput={handleScannedInput}
              />
            </Suspense>
          </section>
        </div>

        <div className="home-col">
          <div className="home-col-head">
            <span aria-hidden="true" className="dot" />
            <span>{t('magicBox.output')}</span>
            <span className="swap">
              <span className="kbd">Alt</span>
              <span className="kbd">↓</span>
              <span className="swap-label">{t('magicBox.next')}</span>
              <span className="swap-sep" />
              <span className="kbd">↵</span>
              <span className="swap-label">{t('magicBox.copy')}</span>
            </span>
          </div>
          <div className="boxes" data-testid="magic-output">
            {fileHash?.kind === 'running' ? (
              <div className="cloud-actions">
                <span role="status">
                  {t('fileHash.running', { name: fileHash.name })}
                </span>
                <button
                  type="button"
                  className="btn-subtle"
                  onClick={resetFile}
                >
                  {t('fileHash.cancel')}
                </button>
              </div>
            ) : fileHash?.kind === 'error' ? (
              <p role="alert">{t(fileHash.message)}</p>
            ) : (
              <MagicBox
                fileBox={fileHash?.box}
                input={fileHash ? '' : magicIn}
                liveInput={fileHash ? '' : userInput}
                onInputCommit={fileHash ? undefined : recordInput}
                onPasteInput={replaceInput}
                resetTrigger={resetCounter}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface QrButtonProps {
  closeLabel: string;
  dialogLabel: string;
  openLabel: string;
  setUserInput: (value: string) => void;
}

// QR scanner button pinned bottom-right of the input card.
const QrButton = ({
  closeLabel,
  dialogLabel,
  openLabel,
  setUserInput,
}: QrButtonProps) => (
  <div className="input-qr-btn" data-testid="qr-reader-launcher">
    <QRCodeReader
      setUserInput={
        setUserInput as React.Dispatch<React.SetStateAction<string>>
      }
      closeLabel={closeLabel}
      dialogLabel={dialogLabel}
      openLabel={openLabel}
      sxIcon={{ fontSize: 18, color: 'inherit' }}
    />
  </div>
);

export default MagicBoxPage;
