import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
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
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(startExpanded);
  const { tooltip, propsFor, hide } = useTooltip('right');
  /** Labels are hidden when collapsed, so they appear beside the icon. */
  const tooltipFor = (text: string) => (expanded ? {} : propsFor(text));
  const toggleLabel = expanded
    ? t.navigation.collapseSidebar
    : t.navigation.expandSidebar;
  return (
    <nav
      className="sidebar"
      aria-label={t.navigation.label}
      data-expanded={expanded}
      onKeyDown={({ key }) => {
        if (key === 'Escape') hide();
      }}
    >
      <ul onScroll={hide}>
        {NAVIGATION.map((item) => (
          <li key={item.id}>
            <Entry
              item={item}
              current={item.id === page}
              tooltip={tooltipFor(
                item.planned
                  ? `${t.navigation[item.id]} (${t.planned.toLowerCase()})`
                  : t.navigation[item.id],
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
        <span className="nav-label">{t.navigation.collapse}</span>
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
  const { t } = useI18n();
  const label = t.navigation[item.id];
  if (!item.planned) {
    return (
      <a
        className="nav-item"
        href={hrefOf(item.id)}
        aria-label={label}
        aria-current={current ? 'page' : undefined}
        {...tooltip}
      >
        <Icon name={item.icon} />
        <span className="nav-label">{label}</span>
      </a>
    );
  }
  // Stays focusable, so keyboard users can find out what it is.
  return (
    <button
      type="button"
      className="nav-item"
      aria-disabled="true"
      aria-label={`${label}, ${t.planned.toLowerCase()}`}
      {...tooltip}
    >
      <Icon name={item.icon} />
      <span className="nav-label">
        {label}
        <span className="planned">{t.planned}</span>
      </span>
    </button>
  );
}
