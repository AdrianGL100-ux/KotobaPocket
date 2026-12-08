/**
 * Imported episodes live in the Origin Private File System: private to the
 * app, never uploaded anywhere, survives restarts. Falls back to keeping only
 * the subtitles (and re-picking the file) if OPFS isn't available.
 */
async function dir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle("videos", { create: true });
}

export function opfsAvailable(): boolean {
  return typeof navigator !== "undefined" && !!navigator.storage?.getDirectory;
}

export async function storeVideo(id: string, file: File, onProgress?: (ratio: number) => void): Promise<void> {
  const d = await dir();
  const handle = await d.getFileHandle(id, { create: true });
  const writable = await handle.createWritable();
  const reader = file.stream().getReader();
  let written = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await writable.write(value);
      written += value.byteLength;
      onProgress?.(written / file.size);
    }
    await writable.close();
  } catch (e) {
    await writable.abort().catch(() => {});
    await d.removeEntry(id).catch(() => {});
    throw e;
  }
}

export async function loadVideo(id: string): Promise<File | null> {
  try {
    const d = await dir();
    const handle = await d.getFileHandle(id);
    return await handle.getFile();
  } catch {
    return null;
  }
}

export async function deleteVideo(id: string): Promise<void> {
  try {
    const d = await dir();
    await d.removeEntry(id);
  } catch {
    /* already gone */
  }
}

/** Asks the browser not to evict our data under storage pressure. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage.estimate();
    return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
  } catch {
    return null;
  }
}
