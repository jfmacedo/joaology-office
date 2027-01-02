import type { FileType } from '@office/shared';

/** Characters that are shown. The whole text is in the saved file. */
export const LONGEST_PREVIEW = 50_000;
/** Larger files are not loaded only to show them. */
export const LARGEST_PREVIEW = 5 * 1024 * 1024;

const PICTURES: Partial<Record<FileType, string>> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/** Undefined for everything that is no picture. */
export const pictureTypeOf = (type: FileType) => PICTURES[type];

/** Tables from older programs are often not UTF-8. */
export function decodeText(content: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    return new TextDecoder('windows-1252').decode(content);
  }
}

/** Saves it where the browser puts downloads. */
export function saveToComputer(content: Blob, name: string): void {
  // Without a type, so the browser never opens it as a page.
  const address = URL.createObjectURL(
    new Blob([content], { type: 'application/octet-stream' }),
  );
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(address);
  }, 60_000);
}
