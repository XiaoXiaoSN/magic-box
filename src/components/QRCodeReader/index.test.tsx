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
import { readQRCodeImage } from './readQRCodeImage';

vi.mock('./readQRCodeImage', () => ({ readQRCodeImage: vi.fn() }));

const camera = vi.hoisted(() => ({
  onResult: (_value: string): void => {},
}));
vi.mock('./QRCodeReaderWrapper', () => ({
  default: ({ onResult }: { onResult: (value: string) => void }) => {
    camera.onResult = onResult;
    return <div>Camera feed</div>;
  },
}));

function renderReader(setUserInput = vi.fn()) {
  return render(
    <LocaleProvider>
      <QRCodeReader
        closeLabel="Close QR scanner"
        dialogLabel="QR scanner"
        openLabel="Open QR scanner"
        setUserInput={setUserInput}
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

  it('ignores results from an earlier camera session after reopening', async () => {
    const setUserInput = vi.fn();
    renderReader(setUserInput);

    fireEvent.click(screen.getByRole('button', { name: 'Open QR scanner' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use camera' }));
    await screen.findByText('Camera feed');
    const previousResult = camera.onResult;
    fireEvent.click(screen.getByRole('button', { name: 'Close QR scanner' }));
    act(() => previousResult('late frame after close'));

    fireEvent.click(screen.getByRole('button', { name: 'Open QR scanner' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use camera' }));
    await screen.findByText('Camera feed');
    act(() => previousResult('late frame after reopening'));
    expect(setUserInput).not.toHaveBeenCalled();

    act(() => camera.onResult('current frame'));
    expect(setUserInput).toHaveBeenCalledExactlyOnceWith('current frame');
  });

  it('ignores a camera result once the image picker opens', async () => {
    const setUserInput = vi.fn();
    renderReader(setUserInput);
    fireEvent.click(screen.getByRole('button', { name: 'Open QR scanner' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use camera' }));
    await screen.findByText('Camera feed');

    fireEvent.click(screen.getByRole('button', { name: 'Choose image' }));
    act(() => camera.onResult('late frame while choosing an image'));
    expect(setUserInput).not.toHaveBeenCalled();
    expect(
      screen.getByRole('dialog', { name: 'QR scanner' }),
    ).toBeInTheDocument();
  });

  it('discards a pending image as soon as the picker reopens', async () => {
    const setUserInput = vi.fn();
    const firstRead = Promise.withResolvers<string>();
    vi.mocked(readQRCodeImage)
      .mockReturnValueOnce(firstRead.promise)
      .mockResolvedValueOnce('second QR');
    renderReader(setUserInput);
    fireEvent.click(screen.getByRole('button', { name: 'Open QR scanner' }));
    const chooseImage = screen.getByRole('button', { name: 'Choose image' });
    const picker = screen.getByLabelText('Choose image', { selector: 'input' });
    fireEvent.click(chooseImage);
    fireEvent.change(picker, {
      target: { files: [new File([], 'first.png')] },
    });
    await waitFor(() => expect(readQRCodeImage).toHaveBeenCalledOnce());

    fireEvent.click(chooseImage);
    await act(async () => firstRead.resolve('first QR'));
    expect(setUserInput).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Use camera' })).toBeEnabled();

    fireEvent.change(picker, {
      target: { files: [new File([], 'second.png')] },
    });
    await waitFor(() =>
      expect(setUserInput).toHaveBeenCalledExactlyOnceWith('second QR'),
    );
  });
});
