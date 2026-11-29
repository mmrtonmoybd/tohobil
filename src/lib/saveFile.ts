import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Hands a file to the person. On a phone the WebView ignores <a download>, so
 * the file is written to the app cache and offered through the share sheet,
 * where "Save to Files", Drive or WhatsApp are all choices. In a browser it
 * downloads normally. Returns false when the person closes the share sheet.
 */
export async function saveFile(name: string, data: Blob | string, mime: string): Promise<boolean> {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  if (Capacitor.isNativePlatform()) {
    const safeName = name.replace(/[^\w.-]+/g, '_');
    const written = await Filesystem.writeFile({
      path: `exports/${safeName}`,
      data: await toBase64(blob),
      directory: Directory.Cache,
      recursive: true,
    });
    try {
      await Share.share({ title: safeName, files: [written.uri], dialogTitle: safeName });
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
