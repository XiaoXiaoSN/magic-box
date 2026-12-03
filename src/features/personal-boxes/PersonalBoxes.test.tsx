import { readFileSync } from 'node:fs';

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { parsePackage } from '../../../packages/magic-box-sdk/schema';
import { LocaleProvider } from '../../contexts/LocaleContext';
import { PreferencesProvider } from '../../contexts/PreferencesContext';
import HomeRun from './HomeRun';
import PersonalBoxes from './PersonalBoxes';
import RunPanel from './RunPanel';
import type { Installed } from './storage';

const mocks = vi.hoisted(() => ({
  change: vi.fn(),
  download: vi.fn(),
  installed: vi.fn(),
  run: vi.fn(),
  useInstalled: vi.fn(),
}));
vi.mock('./client', () => ({ runPersonal: mocks.run }));
vi.mock('./storage', () => ({
  installed: mocks.installed,
  change: mocks.change,
}));
vi.mock('./useInstalled', () => ({ useInstalled: mocks.useInstalled }));
vi.mock('../../functions/download', () => ({ downloadFile: mocks.download }));

const pkg = parsePackage(
  readFileSync('public/examples/personal-boxes/unique-js.box.json', 'utf8'),
);
const tool: Installed = { ...pkg, enabled: true, params: {}, revision: 'one' };
const result = {
  status: 'ok',
  card: 'lines',
  plaintextOutput: 'A',
  data: { count: 1, body: 'A' },
};
const input = pkg.manifest.defaultInput;

const providers = (child: React.ReactNode) => (
  <MemoryRouter>
    <LocaleProvider>
      <PreferencesProvider>{child}</PreferencesProvider>
    </LocaleProvider>
  </MemoryRouter>
);

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  mocks.installed.mockResolvedValue([tool]);
});

it('clears old results on package replacement even when the manifest version is reused', async () => {
  mocks.useInstalled.mockReturnValue({ items: [tool], ready: true });
  mocks.run.mockResolvedValueOnce([result]);
  const view = render(providers(<HomeRun input={input} onPaste={vi.fn()} />));
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  await screen.findByRole('button', { name: 'Copy' });

  const { lines } = tool.manifest.cards;
  const newer = {
    ...tool,
    revision: 'two',
    manifest: { ...tool.manifest, cards: { renamed: lines } },
  };
  mocks.useInstalled.mockReturnValue({ items: [newer], ready: true });
  view.rerender(providers(<HomeRun input={input} onPaste={vi.fn()} />));
  expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
  mocks.run.mockResolvedValueOnce([{ ...result, card: 'renamed' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  await screen.findByRole('button', { name: 'Copy' });
});

it('toggles by ID and leaves package replacement to installation', async () => {
  mocks.change.mockResolvedValue(undefined);
  render(providers(<PersonalBoxes />));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Enabled' }));
  await screen.findByText('Changes saved');
  expect(mocks.change).toHaveBeenCalledExactlyOnceWith(tool.manifest.id, {
    type: 'toggle',
    enabled: false,
  });
});

it('revokes installation eligibility while a new trial is pending and after it fails', async () => {
  const trial = Promise.withResolvers<never>();
  mocks.run.mockResolvedValueOnce([result]).mockReturnValueOnce(trial.promise);
  render(providers(<PersonalBoxes />));
  fireEvent.click(
    await screen.findByRole('button', { name: tool.manifest.name }),
  );
  const install = screen.getByRole('button', { name: 'Update installation' });
  expect(install).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  await waitFor(() => expect(install).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  expect(install).toBeDisabled();
  await act(async () => trial.reject(new Error('Trial failed')));
  await screen.findByText(/Trial failed/);
  expect(install).toBeDisabled();
});

it.each([
  ['::my-wrap', 60],
  ['::my-wrap\n::my-wrapalias=80', 80],
])('resolves the numeric parameter for %s', async (directives, width) => {
  const wrap = {
    ...pkg,
    manifest: {
      ...pkg.manifest,
      params: {
        width: { type: 'number' as const, label: 'Width', default: 40 },
      },
      operations: [
        {
          id: 'wrap',
          label: 'Wrap',
          directive: 'my-wrap',
          aliases: ['my-wrapalias'],
          valueParam: 'width',
        },
      ],
    },
  };
  const passed = vi.fn();
  mocks.run.mockResolvedValueOnce([]);
  render(
    providers(
      <RunPanel
        pkg={wrap}
        raw={`hello\n${directives}`}
        values={{ width: 60 }}
        onPaste={vi.fn()}
        onPass={passed}
        preview={false}
      />,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  await waitFor(() => expect(passed).toHaveBeenCalledOnce());
  expect(mocks.run).toHaveBeenCalledExactlyOnceWith(
    wrap,
    expect.objectContaining({ params: { width } }),
    expect.any(AbortSignal),
  );
});

it('round-trips form values through export and import', async () => {
  const configured: Installed = {
    ...tool,
    manifest: {
      ...tool.manifest,
      params: {
        ...tool.manifest.params,
        width: { type: 'number', label: 'Width', default: 40 },
      },
    },
  };
  mocks.installed.mockResolvedValueOnce([configured]);
  render(providers(<PersonalBoxes />));
  fireEvent.click(
    await screen.findByRole('button', { name: tool.manifest.name }),
  );
  const ignoreCase = screen.getByLabelText('Ignore ASCII case');
  fireEvent.change(ignoreCase, { target: { value: 'false' } });
  fireEvent.change(screen.getByLabelText('Width'), { target: { value: '80' } });
  fireEvent.click(screen.getByRole('button', { name: 'Export package' }));
  const [blob, name] = mocks.download.mock.calls[0];

  fireEvent.change(ignoreCase, { target: { value: 'true' } });
  fireEvent.change(screen.getByLabelText('Width'), { target: { value: '40' } });
  const backup = Object.assign(new File([blob], name), {
    text: () =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      }),
  });
  fireEvent.change(screen.getByLabelText('Import package or script'), {
    target: { files: [backup] },
  });
  await waitFor(() =>
    expect(screen.getByLabelText('Ignore ASCII case')).toHaveValue('false'),
  );
  expect(screen.getByLabelText('Width')).toHaveValue(80);
});
