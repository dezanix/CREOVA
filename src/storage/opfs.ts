export function isOPFSSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'storage' in navigator &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

export async function writeOPFSFile(path: string, blob: Blob): Promise<boolean> {
  if (!isOPFSSupported()) return false;
  try {
    const root = await navigator.storage.getDirectory();
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return false;

    let dir = root;
    for (const part of parts) {
      dir = await dir.getDirectoryHandle(part, {create: true});
    }

    const fileHandle = await dir.getFileHandle(fileName, {create: true});
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export async function readOPFSFile(path: string): Promise<Blob | null> {
  if (!isOPFSSupported()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return null;

    let dir = root;
    for (const part of parts) {
      dir = await dir.getDirectoryHandle(part, {create: false});
    }
    const fileHandle = await dir.getFileHandle(fileName, {create: false});
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

export async function deleteOPFSFile(path: string): Promise<void> {
  if (!isOPFSSupported()) return;
  try {
    const root = await navigator.storage.getDirectory();
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return;

    let dir = root;
    for (const part of parts) {
      dir = await dir.getDirectoryHandle(part, {create: false});
    }
    await dir.removeEntry(fileName);
  } catch {
    // Ignore missing entry
  }
}

export async function getStorageQuotaInfo(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  opfsAvailable: boolean;
}> {
  const opfsAvailable = isOPFSSupported();
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const usage = est.usage ?? 0;
      const quota = est.quota ?? 0;
      const percentUsed = quota > 0 ? Math.min(100, (usage / quota) * 100) : 0;
      return {usageBytes: usage, quotaBytes: quota, percentUsed, opfsAvailable};
    } catch {
      return {usageBytes: 0, quotaBytes: 0, percentUsed: 0, opfsAvailable};
    }
  }
  return {usageBytes: 0, quotaBytes: 0, percentUsed: 0, opfsAvailable};
}
