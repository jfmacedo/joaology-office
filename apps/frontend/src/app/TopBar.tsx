import { INITIAL_TEAM } from '@office/shared';
import { DISPLAY_NAME } from '../config/brand.ts';
import { Portrait } from '../people/Portrait.tsx';
import { BackendStatus } from './BackendStatus.tsx';
import { Icon } from './Icon.tsx';
import { hrefOf, PAGE_TITLES, type PageId } from './navigation.ts';

const { avatarId, displayName, role } = INITIAL_TEAM.ceo;

export function TopBar({ page }: { page: PageId }) {
  return (
    <header className="top-bar">
      <span className="brand">
        <Icon name="office" />
        {DISPLAY_NAME}
      </span>
      <h1>{PAGE_TITLES[page]}</h1>
      <label className="search">
        <Icon name="search" />
        <span className="visually-hidden">Search, planned</span>
        <input
          type="search"
          disabled
          placeholder="Search people, tasks and files (planned)"
        />
      </label>
      <BackendStatus />
      <button
        type="button"
        className="icon-button"
        aria-disabled="true"
        aria-label="Notifications, planned"
        title="Notifications (planned)"
      >
        <Icon name="bell" />
      </button>
      <a
        className="icon-button"
        href={hrefOf('settings')}
        aria-label="Settings"
        title="Settings"
      >
        <Icon name="gear" />
      </a>
      <span
        className="ceo-badge"
        role="img"
        aria-label={`${displayName}, ${role} (you)`}
        title={`${displayName}, ${role}`}
      >
        <Portrait avatarId={avatarId} size="small" />
      </span>
    </header>
  );
}
