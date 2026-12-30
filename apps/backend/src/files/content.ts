import type { FileType } from '@office/shared';

const startsWith = (content: Buffer, start: string, at = 0) =>
  content.subarray(at, at + start.length).equals(Buffer.from(start, 'latin1'));

/**
 * Without the bytes that only programs and other binary files have. Any
 * encoding that keeps ordinary letters is accepted, because tables from older
 * programs are often not UTF-8.
 */
const isText = (content: Buffer) =>
  !content.some(
    (byte) =>
      byte === 0x7f ||
      (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d),
  );

/** A document of Office, which is a ZIP file, and without macros. */
const isOffice = (content: Buffer, folder: string) =>
  startsWith(content, 'PK\x03\x04') &&
  content.includes('[Content_Types].xml') &&
  content.includes(folder) &&
  !content.includes('vbaProject.bin');

const CHECKS: Record<FileType, (content: Buffer) => boolean> = {
  text: isText,
  markdown: isText,
  csv: isText,
  json: isText,
  pdf: (content) => startsWith(content, '%PDF-'),
  word: (content) => isOffice(content, 'word/'),
  excel: (content) => isOffice(content, 'xl/'),
  powerpoint: (content) => isOffice(content, 'ppt/'),
  png: (content) => startsWith(content, '\x89PNG\r\n\x1a\n'),
  jpeg: (content) => startsWith(content, '\xff\xd8\xff'),
  webp: (content) =>
    startsWith(content, 'RIFF') && startsWith(content, 'WEBP', 8),
  gif: (content) =>
    startsWith(content, 'GIF87a') || startsWith(content, 'GIF89a'),
};

/**
 * Whether the content is what the name says. This notices mistakes and
 * disguised programs. It doesn't prove that a file is harmless.
 */
export const isContentOf = (type: FileType, content: Buffer) =>
  content.length > 0 && CHECKS[type](content);
