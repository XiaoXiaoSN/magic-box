import { retryableLazy } from '@components/ErrorBoundary';
import CloseIcon from '@mui/icons-material/Close';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Modal from '@mui/material/Modal';
import type { SxProps, Theme } from '@mui/material/styles';
import React, { useEffect, useRef, useState } from 'react';
import { useLocale } from '../../contexts/LocaleContext';

const QRCodeReaderWrapper = retryableLazy(
  () => import('./QRCodeReaderWrapper'),
);

interface QRCodeReaderProps {
  closeLabel: string;
  dialogLabel: string;
  openLabel: string;
  sxReader?: SxProps<Theme>;
  sxIcon?: SxProps<Theme>;
  setUserInput: (value: string) => void;
}

const imageLabels = {
  reading: 'magicBox.qrImageReading',
  noCode: 'magicBox.qrImageNoCode',
  error: 'magicBox.qrImageError',
} as const;

const QRCodeReader = ({
  closeLabel,
  dialogLabel,
  openLabel,
  sxReader = {},
  sxIcon = {},
  setUserInput,
}: QRCodeReaderProps): React.JSX.Element => {
  const [showReader, setShowReader] = useState(false);
  const { t } = useLocale();
  const [cameraSession, setCameraSession] = useState<AbortController | null>(
    null,
  );
  const [imageStatus, setImageStatus] = useState<
    keyof typeof imageLabels | null
  >(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageReadRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => () => imageReadRef.current?.abort(), []);
  useEffect(() => () => cameraSession?.abort(), [cameraSession]);

  const stopCamera = () => {
    cameraSession?.abort();
    setCameraSession(null);
  };

  const closeReader = () => {
    imageReadRef.current?.abort();
    imageReadRef.current = null;
    stopCamera();
    setShowReader(false);
    setImageStatus(null);
  };

  const applyResult = (value: string) => {
    closeReader();
    setUserInput(value);
  };

  const handleImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    stopCamera();
    setImageStatus('reading');
    imageReadRef.current?.abort();
    const controller = new AbortController();
    imageReadRef.current = controller;
    try {
      const { readQRCodeImage } = await import('./readQRCodeImage');
      const text = await readQRCodeImage(file, controller.signal);
      if (controller.signal.aborted) return;
      if (text) applyResult(text);
      else setImageStatus('noCode');
    } catch {
      if (!controller.signal.aborted) setImageStatus('error');
    } finally {
      if (imageReadRef.current === controller) imageReadRef.current = null;
    }
  };

  useEffect(() => {
    if (!showReader) {
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showReader]);

  return (
    <React.Fragment>
      <button
        aria-haspopup="dialog"
        aria-label={openLabel}
        className="qr-reader-open"
        data-testid="qr-reader-open-button"
        onClick={() => setShowReader(true)}
        type="button"
      >
        <QrCodeScannerIcon
          aria-hidden="true"
          sx={[
            {
              '&:hover': {
                opacity: 0.8,
              },
            },
            ...(Array.isArray(sxIcon) ? sxIcon : [sxIcon]),
          ]}
        />
      </button>

      <Modal
        aria-labelledby="qr-reader-title"
        onClose={closeReader}
        open={showReader}
      >
        <Box
          aria-label={dialogLabel}
          aria-modal="true"
          data-testid="qr-reader-modal"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeReader();
            event.stopPropagation();
          }}
          ref={dialogRef}
          role="dialog"
          sx={[
            {
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              background: 'var(--scrim)',
              zIndex: 9999,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
            },
            ...(Array.isArray(sxReader) ? sxReader : [sxReader]),
          ]}
          tabIndex={-1}
        >
          <Box
            data-testid="qr-reader-container"
            sx={{
              width: 'min(320px, calc(100vw - 32px))',
              borderRadius: 2,
              p: 2,
              bgcolor: 'var(--bg-elev)',
              color: 'var(--ink)',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Box
                component="h2"
                id="qr-reader-title"
                sx={{ m: 0, fontSize: '1rem' }}
              >
                {dialogLabel}
              </Box>
              <IconButton
                aria-label={closeLabel}
                data-testid="qr-reader-close-button"
                onClick={closeReader}
                size="small"
                sx={{ color: 'inherit' }}
              >
                <CloseIcon aria-hidden="true" />
              </IconButton>
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
              <Button
                disabled={cameraSession !== null || imageStatus === 'reading'}
                onClick={() => {
                  setImageStatus(null);
                  setCameraSession(new AbortController());
                }}
                variant="outlined"
              >
                {t('magicBox.qrUseCamera')}
              </Button>
              <Button
                onClick={() => {
                  stopCamera();
                  fileInputRef.current?.click();
                }}
                variant="outlined"
              >
                {t('magicBox.qrChooseImage')}
              </Button>
              <input
                accept="image/png,image/jpeg"
                aria-label={t('magicBox.qrChooseImage')}
                hidden
                onChange={handleImage}
                ref={fileInputRef}
                type="file"
              />
            </Box>
            {imageStatus && (
              <Box component="p" role="status" sx={{ mt: 1, mb: 0 }}>
                {t(imageLabels[imageStatus])}
              </Box>
            )}
            {cameraSession && (
              <Box sx={{ mt: 1, borderRadius: 1, overflow: 'hidden' }}>
                <React.Suspense fallback={null}>
                  <QRCodeReaderWrapper
                    onResult={(value) => {
                      if (!cameraSession.signal.aborted) applyResult(value);
                    }}
                  />
                </React.Suspense>
              </Box>
            )}
          </Box>
        </Box>
      </Modal>
    </React.Fragment>
  );
};

export default QRCodeReader;
