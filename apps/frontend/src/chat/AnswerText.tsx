import type { ReactNode } from 'react';

/** Bold text and short code. Everything else stays as it was written. */
function withMarks(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/).map((part, index) => {
    if (index % 2 === 0) return part;
    return part.startsWith('`') ? (
      <code key={index}>{part.slice(1, -1)}</code>
    ) : (
      <strong key={index}>{part.slice(2, -2)}</strong>
    );
  });
}

/** Models like headings, which would be too large here. */
const headingsAsBold = (text: string) =>
  text.replaceAll(/^#{1,6} +(.+)$/gm, (_line, title: string) =>
    title.includes('**') ? title : `**${title}**`,
  );

/**
 * The answer of a model, which is untrusted. It only ever becomes text: there
 * are no links, pictures or HTML.
 */
export function AnswerText({ text }: { text: string }) {
  // Also right while the end of a code block is still missing.
  return text.split('```').map((part, index) => {
    if (index % 2 === 1) {
      return (
        <pre key={index} tabIndex={0}>
          <code>{part.replace(/^[\w+-]*\n/, '').trimEnd()}</code>
        </pre>
      );
    }
    const words = headingsAsBold(part).trim();
    return words && <p key={index}>{withMarks(words)}</p>;
  });
}
