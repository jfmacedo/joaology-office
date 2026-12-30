import { useState, type FocusEvent, type MouseEvent } from 'react';

const GAP = 10;

/**
 * Names for buttons that show only an icon, on hover and on keyboard focus.
 * The button still needs its own label for screen readers.
 */
export function useTooltip(side: 'right' | 'above') {
  const [shown, setShown] = useState<{
    text: string;
    top: number;
    left: number;
  }>();
  const hide = () => {
    setShown(undefined);
  };
  const propsFor = (text: string) => {
    const show = ({ currentTarget }: MouseEvent | FocusEvent) => {
      const box = currentTarget.getBoundingClientRect();
      setShown(
        side === 'right'
          ? { text, top: box.top + box.height / 2, left: box.right + GAP }
          : { text, top: box.top - GAP, left: box.left + box.width / 2 },
      );
    };
    return {
      onMouseEnter: show,
      onFocus: show,
      onMouseLeave: hide,
      onBlur: hide,
    };
  };
  const tooltip = shown && (
    <span
      className="tooltip"
      data-side={side}
      aria-hidden="true"
      style={{ top: shown.top, left: shown.left }}
    >
      {shown.text}
    </span>
  );
  return { tooltip, propsFor, hide };
}
