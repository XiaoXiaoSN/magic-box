import { isLocalAIPrivate } from '@functions/localAIPrivacy';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InputDraftProvider } from '../../contexts/InputDraftContext';
import { LocaleProvider, useLocale } from '../../contexts/LocaleContext';
import { clearLocalStorage } from '../../functions/storage';

// Mock the heavy children so the page can be tested in isolation without
// pulling in SettingsContext / WASM box sources. The mocks expose the page's
// callbacks as DOM buttons we can trigger.
vi.mock('@components/MagicBox', () => ({
  default: ({
    input,
    onPasteInput,
    onInputCommit,
  }: {
    input: string;
    onPasteInput?: (value: string) => void;
    onInputCommit?: (value: string) => void;
  }) => (
    <div>
      <div data-testid="magic-input-echo">{input}</div>
      <button
        data-testid="paste-back"
        onClick={() => {
          onInputCommit?.(input);
          onPasteInput?.('pasted-value');
        }}
        type="button"
      >
        paste back
      </button>
      <button
        data-testid="copy-result"
        onClick={() => onInputCommit?.(input)}
        type="button"
      >
        copy
      </button>
    </div>
  ),
}));

vi.mock('@components/QRCodeReader', () => ({
  default: ({ setUserInput }: { setUserInput: (value: string) => void }) => (
    <button
      data-testid="qr-trigger"
      onClick={() => setUserInput('scanned-value')}
      type="button"
    >
      scan
    </button>
  ),
}));

import MagicBoxPage from './MagicBoxPage';

const renderPage = () =>
  render(
    <BrowserRouter>
      <LocaleProvider>
        <InputDraftProvider>
          <MagicBoxPage />
        </InputDraftProvider>
      </LocaleProvider>
    </BrowserRouter>,
  );

const RouterNavigation = () => {
  const navigate = useNavigate();
  return (
    <>
      <button
        data-testid="navigate-first"
        onClick={() => navigate('/?input=first')}
        type="button"
      >
        first
      </button>
      <button
        data-testid="navigate-settings"
        onClick={() => navigate('/settings')}
        type="button"
      >
        settings
      </button>
      <button
        data-testid="navigate-list"
        onClick={() => navigate('/list')}
        type="button"
      >
        tools
      </button>
      <button
        data-testid="navigate-second"
        onClick={() => navigate('/?input=second')}
        type="button"
      >
        second
      </button>
      <button
        data-testid="navigate-empty"
        onClick={() => navigate('/?input=')}
        type="button"
      >
        empty
      </button>
      <button
        data-testid="navigate-unrelated"
        onClick={() => navigate('/?mode=plain')}
        type="button"
      >
        unrelated
      </button>
      <button
        data-testid="navigate-back"
        onClick={() => navigate(-1)}
        type="button"
      >
        back
      </button>
      <button
        data-testid="navigate-forward"
        onClick={() => navigate(1)}
        type="button"
      >
        forward
      </button>
    </>
  );
};

const renderRoutedPage = () =>
  render(
    <StrictMode>
      <BrowserRouter>
        <LocaleProvider>
          <InputDraftProvider>
            <RouterNavigation />
            <Routes>
              <Route element={<MagicBoxPage />} path="/" />
              <Route element={<p>Settings page</p>} path="/settings" />
              <Route element={<p>Tools page</p>} path="/list" />
            </Routes>
          </InputDraftProvider>
        </LocaleProvider>
      </BrowserRouter>
    </StrictMode>,
  );

const LocaleSwitcher = () => {
  const { setLocale } = useLocale();
  return (
    <button onClick={() => setLocale('tw')} type="button">
      switch locale
    </button>
  );
};

const getInput = () => screen.getByTestId('magic-input') as HTMLTextAreaElement;

const HISTORY_KEY = 'mb_search_history';

const readHistory = (): { id: string; input: string; timestamp: number }[] =>
  JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');

const typeInput = (value: string) => {
  fireEvent.change(getInput(), { target: { value } });
};

const blurInput = async () => {
  fireEvent.blur(getInput(), { relatedTarget: null });
  await act(async () => undefined);
};

describe('<MagicBoxPage />', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('saves, renames, loads and deletes a preset independently of recent history', () => {
    const input = '{"value":42}\n::jsonpointer=/value';
    const first = renderPage();
    typeInput(input);
    fireEvent.click(screen.getByTestId('history-toggle'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Preset name' }), {
      target: { value: 'JSON lookup' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save input' }));
    expect(screen.getByRole('button', { name: 'JSON lookup' })).toBeEnabled();
    first.unmount();

    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(
        Array.from({ length: 55 }, (_, index) => ({
          id: String(index),
          timestamp: index,
          input: `recent ${index}`,
        })),
      ),
    );
    renderPage();
    fireEvent.click(screen.getByTestId('history-toggle'));
    fireEvent.click(screen.getByRole('button', { name: 'Rename JSON lookup' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Preset name' }), {
      target: { value: 'Read a value' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.click(screen.getByRole('button', { name: 'Read a value' }));
    expect(getInput()).toHaveValue(input);
    fireEvent.click(screen.getByTestId('history-toggle'));
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Read a value' }),
    );
    expect(screen.queryByRole('button', { name: 'Read a value' })).toBeNull();
  });

  it('does not offer to save sensitive inputs', () => {
    renderPage();
    typeInput('payload\n::secret=test-key');
    fireEvent.click(screen.getByTestId('history-toggle'));
    expect(screen.getByRole('textbox', { name: 'Preset name' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save input' })).toBeDisabled();
    expect(localStorage.getItem('mb_saved_inputs')).toBeNull();
  });

  it('saves a preset without the secure-context UUID helper', () => {
    vi.stubGlobal('crypto', {});
    try {
      renderPage();
      typeInput('hello');
      fireEvent.click(screen.getByTestId('history-toggle'));
      fireEvent.change(screen.getByRole('textbox', { name: 'Preset name' }), {
        target: { value: 'Example' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save input' }));
      expect(screen.getByRole('button', { name: 'Example' })).toBeEnabled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('prefills state from the ?input query param on mount', () => {
    window.history.replaceState({}, '', '/?input=hello%20world');

    renderPage();

    expect(getInput().value).toBe('hello world');
  });

  it('prefills state from the short ?i query param on mount', () => {
    window.history.replaceState({}, '', '/?i=short');

    renderPage();

    expect(getInput().value).toBe('short');
  });

  it('uses an explicit empty query value instead of a restored draft', () => {
    sessionStorage.setItem(
      'mb_input_draft',
      JSON.stringify({ version: 1, input: 'restored draft' }),
    );
    window.history.replaceState({}, '', '/?input=');

    renderPage();

    expect(getInput().value).toBe('');
  });

  it('restores the session draft when the URL omits shared input', () => {
    sessionStorage.setItem(
      'mb_input_draft',
      JSON.stringify({ version: 1, input: 'restored draft' }),
    );

    renderPage();

    expect(getInput()).toHaveValue('restored draft');
  });

  it('applies explicit query changes and browser history on the same route', async () => {
    window.history.replaceState({}, '', '/?input=first');

    renderRoutedPage();

    expect(getInput().value).toBe('first');

    fireEvent.click(screen.getByTestId('navigate-second'));
    await waitFor(() => expect(getInput().value).toBe('second'));
    expect(screen.getByTestId('magic-input-echo')).toHaveTextContent('second');

    fireEvent.click(screen.getByTestId('navigate-empty'));
    await waitFor(() => expect(getInput().value).toBe(''));
    expect(screen.getByTestId('magic-input-echo')).toHaveTextContent('');

    fireEvent.click(screen.getByTestId('navigate-back'));
    await waitFor(() => expect(getInput().value).toBe('second'));
    fireEvent.click(screen.getByTestId('navigate-forward'));
    await waitFor(() => expect(getInput().value).toBe(''));
  });

  it.each([
    'settings',
    'list',
  ])('restores edits after navigating from a shared input to %s and back', async (page) => {
    window.history.replaceState({}, '', '/?input=first');
    renderRoutedPage();
    expect(getInput()).toHaveValue('first');
    typeInput('edited draft');

    fireEvent.click(screen.getByTestId(`navigate-${page}`));
    expect(screen.queryByTestId('magic-input')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('navigate-back'));

    const input = await screen.findByTestId('magic-input');
    expect(input).toHaveValue('edited draft');
    expect(screen.getByTestId('magic-input-echo')).toHaveTextContent(
      'edited draft',
    );
  });

  it('imports an explicit seed when a new entry has the same query', () => {
    window.history.replaceState({}, '', '/?input=first');
    renderRoutedPage();
    typeInput('edited draft');

    fireEvent.click(screen.getByTestId('navigate-first'));

    expect(getInput()).toHaveValue('first');
    expect(screen.getByTestId('magic-input-echo')).toHaveTextContent('first');
  });

  it('keeps a cleared draft empty when returning to the consumed share entry', async () => {
    window.history.replaceState({}, '', '/?input=first');
    renderRoutedPage();
    expect(getInput()).toHaveValue('first');

    fireEvent.click(screen.getByTestId('navigate-settings'));
    act(() => clearLocalStorage());
    fireEvent.click(screen.getByTestId('navigate-back'));

    expect(await screen.findByTestId('magic-input')).toHaveValue('');
  });

  it('keeps private shared input out of drafts when returning to its entry', async () => {
    const privateInput = 'jwt body\n::secret=dont-share';
    window.history.replaceState(
      {},
      '',
      `/?input=${encodeURIComponent(privateInput)}`,
    );
    renderRoutedPage();

    expect(getInput()).toHaveValue(privateInput);
    expect(isLocalAIPrivate()).toBe(true);
    expect(screen.getByTestId('copy-share-link')).toBeDisabled();
    expect(sessionStorage.getItem('mb_input_draft')).toBeNull();

    fireEvent.click(screen.getByTestId('navigate-settings'));
    fireEvent.click(screen.getByTestId('navigate-back'));

    expect(await screen.findByTestId('magic-input')).toHaveValue('');
  });

  it('keeps active input when navigation has no explicit input query', async () => {
    window.history.replaceState({}, '', '/?input=first');

    renderRoutedPage();
    typeInput('actively editing');

    fireEvent.click(screen.getByTestId('navigate-unrelated'));
    await waitFor(() => expect(window.location.search).toBe('?mode=plain'));

    expect(getInput().value).toBe('actively editing');
  });

  it('keeps the textarea controlled when typing', () => {
    renderPage();
    const input = getInput();

    fireEvent.change(input, { target: { value: 'typed text' } });

    expect(input.value).toBe('typed text');
  });

  it('updates state and caret when a QR scan result is applied', async () => {
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByTestId('qr-trigger'));
    });

    const input = getInput();
    expect(input.value).toBe('scanned-value');
    // caret should land at the end of the inserted text
    await waitFor(() => {
      expect(input.selectionStart).toBe('scanned-value'.length);
      expect(input.selectionEnd).toBe('scanned-value'.length);
    });
  });

  it('updates state and caret when output is pasted back into the input', async () => {
    window.history.replaceState({}, '', '/?input=source');
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getByTestId('paste-back'));
    });

    const input = getInput();
    expect(input.value).toBe('pasted-value');
    await waitFor(() => {
      expect(input.selectionStart).toBe('pasted-value'.length);
      expect(input.selectionEnd).toBe('pasted-value'.length);
    });
    expect(readHistory().map((entry) => entry.input)).toEqual(['source']);
  });

  describe('search history', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('does not record input merely because typing pauses', async () => {
      renderPage();

      typeInput('hello world');
      await act(async () => {
        vi.advanceTimersByTime(600);
      });

      expect(readHistory()).toEqual([]);
    });

    it('records ordinary input when editing completes with blur', async () => {
      renderPage();

      typeInput('hello world');
      await blurInput();

      expect(readHistory().map((entry) => entry.input)).toEqual([
        'hello world',
      ]);
    });

    it('does not treat focus moving to a control as an input completion', async () => {
      renderPage();

      typeInput('hello world');
      fireEvent.blur(getInput(), {
        relatedTarget: screen.getByTestId('history-toggle'),
      });
      await act(async () => undefined);

      expect(readHistory()).toEqual([]);
    });

    it('records a successful result copy once and deduplicates repeats', async () => {
      renderPage();

      typeInput('hello world');
      await act(async () => {
        vi.advanceTimersByTime(600);
      });
      fireEvent.click(screen.getByTestId('copy-result'));
      fireEvent.click(screen.getByTestId('copy-result'));

      expect(readHistory().map((entry) => entry.input)).toEqual([
        'hello world',
      ]);
    });

    it('restores the exact copied input and distinguishes boundary whitespace', async () => {
      renderPage();
      const padded = ' abc\n';
      for (const value of [padded, 'abc']) {
        typeInput(value);
        await act(async () => {
          vi.advanceTimersByTime(600);
        });
        fireEvent.click(screen.getByTestId('copy-result'));
      }
      expect(readHistory().map((entry) => entry.input)).toEqual([
        'abc',
        padded,
      ]);
      fireEvent.click(screen.getByTestId('history-toggle'));
      fireEvent.click(
        screen.getByTitle(padded, { normalizer: (value) => value }),
      );
      expect(getInput()).toHaveValue(padded);
    });

    it('withdraws entries from the same edit session when ::ai is typed', async () => {
      renderPage();

      typeInput('my medical question');
      await blurInput();
      typeInput('my medical question\n::');
      await blurInput();
      expect(readHistory()).toHaveLength(2);

      typeInput('my medical question\n::ai');

      expect(readHistory()).toEqual([]);
      expect(isLocalAIPrivate()).toBe(true);
    });

    it.each([
      '::ai',
      '::secret=test-key',
      '::sha256=test-key',
      '::pbkdf2=salt',
    ])('withdraws draft history after returning from Settings with %s', async (directive) => {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify([{ id: 'older', timestamp: 1, input: 'prior input' }]),
      );
      renderRoutedPage();
      typeInput('prior input');
      await blurInput();
      typeInput('private draft');
      await blurInput();
      expect(readHistory().map((entry) => entry.input)).toEqual([
        'private draft',
        'prior input',
      ]);

      fireEvent.click(screen.getByTestId('navigate-settings'));
      expect(screen.getByText('Settings page')).toBeInTheDocument();
      vi.useRealTimers();
      fireEvent.click(screen.getByTestId('navigate-back'));
      await screen.findByTestId('magic-input');
      expect(getInput()).toHaveValue('private draft');
      typeInput(`private draft\n${directive}`);

      expect(readHistory().map((entry) => entry.id)).toEqual(['older']);
      expect(sessionStorage.getItem('mb_input_draft')).toBeNull();
      expect(screen.getByTestId('copy-share-link')).toBeDisabled();
    });

    it('removes previously stored sensitive history and draft inputs', () => {
      const input = 'message\n::hmac=test-key';
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify([{ id: 'old', timestamp: 1, input }]),
      );
      sessionStorage.setItem(
        'mb_input_draft',
        JSON.stringify({ version: 1, input }),
      );
      renderPage();
      expect(getInput()).toHaveValue('');
      expect(readHistory()).toEqual([]);
      expect(sessionStorage.getItem('mb_input_draft')).toBeNull();
    });

    it('withdraws a draft when a Kubernetes Secret is recognized', async () => {
      renderPage();
      const partial = 'apiVersion: v1\nstringData:\n  token: dummy';
      typeInput(partial);
      await blurInput();
      expect(readHistory().map((entry) => entry.input)).toEqual([partial]);
      typeInput(`${partial}\nkind: Secret`);
      await blurInput();
      expect(readHistory()).toEqual([]);
      expect(sessionStorage.getItem('mb_input_draft')).toBeNull();
      expect(screen.getByTestId('copy-share-link')).toBeDisabled();
    });

    it('masks HMAC key values without treating bare hash options as private', () => {
      renderPage();
      typeInput('message\n::sha256');
      expect(screen.getByTestId('copy-share-link')).toBeEnabled();
      typeInput('message\n::SHA256=test-key');
      expect(screen.getByTestId('directive-chip-sha256')).not.toHaveTextContent(
        'test-key',
      );
      expect(screen.getByTestId('copy-share-link')).toBeDisabled();
    });

    it('withdraws partial input before a secret directive and hides its value', async () => {
      renderPage();

      typeInput('jwt body');
      await blurInput();
      typeInput('jwt body\n::se');
      await blurInput();
      expect(readHistory()).toHaveLength(2);

      typeInput('jwt body\n::SECRET = top-secret');

      expect(readHistory()).toEqual([]);
      expect(screen.getByTestId('input-options')).toHaveTextContent('secret');
      expect(screen.getByTestId('input-options')).not.toHaveTextContent(
        'top-secret',
      );

      const shareButton = screen.getByTestId('copy-share-link');
      expect(shareButton).toBeDisabled();
      expect(shareButton).toHaveAccessibleName(
        'Sharing is disabled for sensitive input',
      );
    });

    it('masks local AI option values in chips and sharing', () => {
      renderPage();

      typeInput('private prompt\n::ai=hidden prompt');

      expect(screen.getByTestId('input-options')).toHaveTextContent('ai');
      expect(screen.getByTestId('input-options')).not.toHaveTextContent(
        'hidden prompt',
      );
      expect(screen.getByTestId('copy-share-link')).toBeDisabled();
    });

    it('keeps entries that existed before this edit session', async () => {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify([{ id: 'old', timestamp: 1, input: 'hello' }]),
      );
      renderPage();

      typeInput('hello');
      await blurInput();
      typeInput('');
      typeInput('base64 me');
      await blurInput();
      typeInput('');
      typeInput('say hi');
      await blurInput();
      typeInput('say hi\n::ai');

      // `hello` was only moved to the top, and `base64 me` belonged to an
      // earlier session; only the partial prompt goes.
      expect(readHistory().map((entry) => entry.input)).toEqual([
        'base64 me',
        'hello',
      ]);
    });

    it('drops malformed entries before rendering the history panel', () => {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify([
          { id: 'valid', timestamp: 1, input: 'valid input' },
          { id: 'missing-input', timestamp: 2 },
          { id: 3, timestamp: 3, input: 'bad id' },
          {
            id: 'bad-time',
            timestamp: Number.POSITIVE_INFINITY,
            input: 'bad time',
          },
          { id: 'bad-input', timestamp: 5, input: 5 },
        ]),
      );

      renderPage();
      fireEvent.click(screen.getByTestId('history-toggle'));

      expect(screen.getByText('valid input')).toBeInTheDocument();
      expect(screen.queryByText('bad id')).not.toBeInTheDocument();
      expect(screen.queryByText('bad time')).not.toBeInTheDocument();
      expect(screen.queryByText('missing-input')).not.toBeInTheDocument();
    });

    it('bounds history previews and titles without exposing the full input', () => {
      const longInput = '😀'.repeat(300);
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify([{ id: 'long', timestamp: 1, input: longInput }]),
      );

      renderPage();
      fireEvent.click(screen.getByTestId('history-toggle'));

      const historyButton = screen
        .getByTestId('history-panel')
        .querySelector('button.history-item-btn') as HTMLButtonElement;
      expect(historyButton).toHaveAttribute('title');
      const title = historyButton.getAttribute('title') ?? '';
      expect(Array.from(title)).toHaveLength(256);
      expect(title.endsWith('…')).toBe(true);
      expect(title).not.toBe(longInput);
      expect(screen.getByText(title)).toBeInTheDocument();
    });

    it('keeps the history panel usable when storage reads fail', () => {
      const getItem = vi
        .spyOn(localStorage, 'getItem')
        .mockImplementation(() => {
          throw new DOMException('blocked', 'SecurityError');
        });

      renderPage();
      fireEvent.click(screen.getByTestId('history-toggle'));

      expect(screen.getByTestId('history-panel')).toBeInTheDocument();
      getItem.mockRestore();
    });

    it('keeps new entries in memory when storage writes fail', async () => {
      const setItem = vi
        .spyOn(localStorage, 'setItem')
        .mockImplementation(() => {
          throw new DOMException('full', 'QuotaExceededError');
        });

      renderPage();
      typeInput('memory only');
      await blurInput();
      fireEvent.click(screen.getByTestId('history-toggle'));

      expect(screen.getByTitle('memory only')).toBeInTheDocument();
      setItem.mockRestore();
    });

    it('uses a unique fallback id when randomUUID is unavailable', async () => {
      const descriptor = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
      Object.defineProperty(crypto, 'randomUUID', {
        configurable: true,
        value: undefined,
      });

      try {
        renderPage();
        typeInput('first');
        await blurInput();
        typeInput('second');
        await blurInput();

        const ids = readHistory().map((entry) => entry.id);
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(2);
        expect(ids.every((id) => id.length > 0)).toBe(true);
      } finally {
        if (descriptor) Object.defineProperty(crypto, 'randomUUID', descriptor);
      }
    });
  });

  it('does not write through the DOM ref directly (value driven by state)', () => {
    // typing flows through React state: the rendered value must reflect the
    // controlled `userInput`, proving the DOM value is not mutated out of band.
    renderPage();
    const input = getInput();

    fireEvent.change(input, { target: { value: 'abc' } });
    expect(input.value).toBe('abc');

    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
  });

  it('formats history dates with the active app locale', () => {
    const timestamp = Date.UTC(2024, 0, 2, 12);
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([{ id: 'old', timestamp, input: 'old input' }]),
    );
    render(
      <BrowserRouter>
        <LocaleProvider>
          <LocaleSwitcher />
          <MagicBoxPage />
        </LocaleProvider>
      </BrowserRouter>,
    );
    fireEvent.click(screen.getByTestId('history-toggle'));

    const englishDate = new Date(timestamp).toLocaleDateString('en');
    const taiwanDate = new Date(timestamp).toLocaleDateString('zh-TW');
    expect(screen.getByText(englishDate)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'switch locale' }));
    expect(screen.getByText(taiwanDate)).toBeInTheDocument();
    expect(englishDate).not.toBe(taiwanDate);
  });
});
