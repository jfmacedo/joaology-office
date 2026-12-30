/** Rendered from the characters' own models. See docs/ASSETS.md. */
const FILES = import.meta.glob<string>('./portraits/*.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});

export function portraitUrl(avatarId: string, small: boolean) {
  return FILES[`./portraits/${avatarId}${small ? '-small' : ''}.webp`];
}

interface PortraitProps {
  avatarId: string;
  /** Large for the profile, small for lists. */
  size: 'large' | 'small';
}

/** Decorative: the person's name is always written beside it. */
export function Portrait({ avatarId, size }: PortraitProps) {
  return (
    <span className="portrait" data-size={size}>
      <img
        src={portraitUrl(avatarId, size === 'small')}
        alt=""
        draggable={false}
        decoding="async"
      />
    </span>
  );
}
