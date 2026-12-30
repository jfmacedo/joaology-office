import { useState, type FocusEvent, type MouseEvent } from 'react';
import { Icon } from './Icon.tsx';
import {
  hrefOf,
  NAVIGATION,
  type NavigationItem,
  type PageId,
} from './navigation.ts';

/** Narrower windows start with icons only, to leave room for the office. */
const EXPANDED_FROM = 1100;

interface SidebarProps {
  page: PageId;
  startExpanded?: boolean;
}

interface Tooltip {
  text: string;
  top: number;
  left: number;
}

export function Sidebar({
  page,
  startExpanded = window.innerWidth >= EXPANDED_FROM,
}: SidebarProps) {
  const [expanded, setExpanded] = useState(startExpanded);
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const hide = () => {
    setTooltip(null);
  };
  /** Labels are hidden when collapsed, so they appear beside the icon. */
  const tooltipFor = (text: string) => {
    const show = ({ currentTarget }: MouseEvent | FocusEvent) => {
      if (expanded) return;
      const { top, height, right } = currentTarget.getBoundingClientRect();
      setTooltip({ text, top: top + height / 2, left: right + 10 });
    };
    return {
      onMouseEnter: show,
      onFocus: show,
      onMouseLeave: hide,
      onBlur: hide,
    };
  };
  const toggleLabel = expanded ? 'Collapse sidebar' : 'Expand sidebar';
  return (
    <nav
      className="sidebar"
      aria-label="Main"
      data-expanded={expanded}
      onKeyDown={({ key }) => {
        if (key === 'Escape') hide();
      }}
    >
      <ul onScroll={hide}>
        {NAVIGATION.map((item) => (
          <li key={item.label}>
            <Entry
              item={item}
              current={'page' in item && item.page === page}
              tooltip={tooltipFor(
                'planned' in item ? `${item.label} (planned)` : item.label,
              )}
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="nav-item"
        aria-label={toggleLabel}
        aria-expanded={expanded}
        {...tooltipFor(toggleLabel)}
        onClick={() => {
          hide();
          setExpanded(!expanded);
        }}
      >
        <Icon name={expanded ? 'chevrons-left' : 'chevrons-right'} />
        <span className="nav-label">Collapse</span>
      </button>
      {tooltip && (
        <span
          className="tooltip"
          aria-hidden="true"
          style={{ top: tooltip.top, left: tooltip.left }}
        >
          {tooltip.text}
        </span>
      )}
    </nav>
  );
}

interface EntryProps {
  item: NavigationItem;
  current: boolean;
  tooltip: object;
}

function Entry({ item, current, tooltip }: EntryProps) {
  if ('page' in item) {
    return (
      <a
        className="nav-item"
        href={hrefOf(item.page)}
        aria-label={item.label}
        aria-current={current ? 'page' : undefined}
        {...tooltip}
      >
        <Icon name={item.icon} />
        <span className="nav-label">{item.label}</span>
      </a>
    );
  }
  // Stays focusable, so keyboard users can find out what it is.
  return (
    <button
      type="button"
      className="nav-item"
      aria-disabled="true"
      aria-label={`${item.label}, planned`}
      {...tooltip}
    >
      <Icon name={item.icon} />
      <span className="nav-label">{item.label}</span>
      <span className="planned">Planned</span>
    </button>
  );
}
