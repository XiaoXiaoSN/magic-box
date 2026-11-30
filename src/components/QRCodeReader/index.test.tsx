import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '../../contexts/LocaleContext';
import QRCodeReader from './index';

vi.mock('./QRCodeReaderWrapper', () => ({
  default: () => <div>Camera feed</div>,
}));

function renderReader() {
  return render(
    <LocaleProvider>
      <QRCodeReader
        closeLabel="Close QR scanner"
        dialogLabel="QR scanner"
        openLabel="Open QR scanner"
        setUserInput={vi.fn()}
      />
    </LocaleProvider>,
  );
}

describe('QRCodeReader', () => {
  it('opens an accessible dialog and restores focus on dismissal', async () => {
    renderReader();

    const openButton = screen.getByRole('button', {
      name: 'Open QR scanner',
    });
    openButton.focus();
    fireEvent.click(openButton);

    const dialog = await screen.findByRole('dialog', { name: 'QR scanner' });
    fireEvent.click(screen.getByTestId('qr-reader-container'));
    expect(screen.getByRole('dialog', { name: 'QR scanner' })).toBe(dialog);

    fireEvent.click(dialog);
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'QR scanner' }),
      ).not.toBeInTheDocument(),
    );
    expect(openButton).toHaveFocus();
  });

  it('exposes labelled keyboard controls and closes on Escape', async () => {
    renderReader();

    const openButton = screen.getByRole('button', {
      name: 'Open QR scanner',
    });
    expect(openButton).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(openButton);

    const dialog = await screen.findByRole('dialog', { name: 'QR scanner' });
    const closeButton = screen.getByRole('button', {
      name: 'Close QR scanner',
    });
    act(() => closeButton.focus());
    expect(closeButton).toHaveFocus();
    fireEvent.keyDown(dialog, { code: 'Escape', key: 'Escape' });

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'QR scanner' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('mounts the camera only when requested', async () => {
    renderReader();
    fireEvent.click(screen.getByRole('button', { name: 'Open QR scanner' }));
    expect(screen.queryByText('Camera feed')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use camera' }));
    expect(await screen.findByText('Camera feed')).toBeInTheDocument();
  });
});
