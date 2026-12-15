import jsQR from 'jsqr';

const MAX_SCAN_EDGE = 2048;

export async function readQRCodeImage(
  file: File,
  signal: AbortSignal,
): Promise<string | null> {
  signal.throwIfAborted();
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    signal.throwIfAborted();

    const scale = Math.min(
      1,
      MAX_SCAN_EDGE / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image canvas is unavailable');
    context.fillStyle = 'white';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    return jsQR(data, width, height)?.data ?? null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
