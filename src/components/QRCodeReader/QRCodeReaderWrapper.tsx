import { Scanner } from '@yudiel/react-qr-scanner';
import { reportSentryError } from '../../functions/sentry';

interface QRCodeReaderWrapperProps {
  onResult: (value: string) => void;
}

export default function QRCodeReaderWrapper({
  onResult,
}: QRCodeReaderWrapperProps): React.JSX.Element {
  return (
    <Scanner
      constraints={{ facingMode: 'environment' }}
      onError={(error) => {
        reportSentryError(`failed to scan: ${error}`);
      }}
      onScan={(codes) => {
        const value = codes[0]?.rawValue;
        if (value) onResult(value);
      }}
    />
  );
}
