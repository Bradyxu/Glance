import { execFile } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { desktopCapturer, screen, nativeImage } from 'electron';

const execFileAsync = promisify(execFile);

async function captureWithScreencapture(): Promise<Buffer> {
  // Use -t jpg directly for JPEG compression, no sharp needed
  const tmpFile = path.join(os.tmpdir(), `glance-${Date.now()}.jpg`);
  try {
    await execFileAsync('/usr/sbin/screencapture', ['-x', '-t', 'jpg', tmpFile]);
    const buffer = fs.readFileSync(tmpFile);
    return buffer;
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

async function captureWithDesktopCapturer(): Promise<Buffer> {
  const primaryDisplay = screen.getPrimaryDisplay();
  const scaleFactor = primaryDisplay.scaleFactor || 1;
  const { width, height } = primaryDisplay.size;
  const realWidth = Math.round(width * scaleFactor);
  const realHeight = Math.round(height * scaleFactor);

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: realWidth, height: realHeight },
  });

  if (!sources.length) {
    throw new Error('No screen source found. Grant Screen Recording permission.');
  }

  const displayId = primaryDisplay.id.toString();
  const source = sources.find(s => s.display_id === displayId) || sources[0];
  const thumbnail = source.thumbnail;

  if (thumbnail.isEmpty()) {
    throw new Error('Screenshot is empty. Grant Screen Recording permission and restart.');
  }

  return thumbnail.toJPEG(70);
}

export async function captureAndCompress(): Promise<string> {
  let rawBuffer: Buffer;

  // Try screencapture first (captures all windows), fallback to desktopCapturer
  try {
    rawBuffer = await captureWithScreencapture();
    console.log(`[Capturer] screencapture OK: ${Math.round(rawBuffer.length / 1024)} KB`);
  } catch (err) {
    console.log(`[Capturer] screencapture failed, using desktopCapturer:`, err);
    rawBuffer = await captureWithDesktopCapturer();
    console.log(`[Capturer] desktopCapturer OK: ${Math.round(rawBuffer.length / 1024)} KB`);
  }

  // Resize to ~1080p using nativeImage
  const img = nativeImage.createFromBuffer(rawBuffer);
  const size = img.getSize();

  let finalBuffer: Buffer;
  if (size.height > 1080) {
    const scale = 1080 / size.height;
    const resized = img.resize({
      width: Math.round(size.width * scale),
      height: 1080,
      quality: 'good',
    });
    finalBuffer = resized.toJPEG(70);
  } else {
    // Already small enough, just ensure JPEG
    finalBuffer = img.toJPEG(70);
  }

  console.log(`[Capturer] Final: ${Math.round(finalBuffer.length / 1024)} KB (${size.width}x${size.height} → 1080p)`);
  return finalBuffer.toString('base64');
}
