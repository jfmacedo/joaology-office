import { useState } from 'react';
import { Icon } from './Icon.tsx';
import {
  hrefOf,
  NAVIGATION,
  type NavigationItem,
  type PageId,
} from './navigation.ts';
import { useTooltip } from './Tooltip.tsx';

/** Narrower windows start with icons only, to leave room for the office. */
const EXPANDED_FROM = 1600;

interface SidebarProps {
  page: PageId;
  startExpanded?: boolean;
}

export function Sidebar({
  page,
  startExpanded = window.innerWidth >= EXPANDED_FROM,
}: SidebarProps) {
  const [expanded, setExpanded] = useState(startExpanded);
  const { tooltip, propsFor, hide } = useTooltip('right');
  /** Labels are hidden when collapsed, so they appear beside the icon. */
  const tooltipFor = (text: string) => (expanded ? {} : propsFor(text));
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
      {tooltip}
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
      <span className="nav-label">
        {item.label}
        <span className="planned">Planned</span>
      </span>
    </button>
  );
}
