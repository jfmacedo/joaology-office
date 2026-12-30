import { DISPLAY_NAME } from '../config/brand.ts';
import { NotificationCenter } from '../events/NotificationCenter.tsx';
import { teamIn } from '../i18n/content.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from '../people/Portrait.tsx';
import { BackendStatus } from './BackendStatus.tsx';
import { Icon } from './Icon.tsx';
import { hrefOf, type PageId } from './navigation.ts';

export function TopBar({ page }: { page: PageId }) {
  const { t, locale } = useI18n();
  const { avatarId, displayName, role } = teamIn(locale).ceo;
  return (
    <header className="top-bar">
      <span className="brand">
        <Icon name="office" />
        {DISPLAY_NAME}
      </span>
      <h1>{t.navigation[page]}</h1>
      <label className="search">
        <Icon name="search" />
        <span className="visually-hidden">{t.topBar.search}</span>
        <input type="search" disabled placeholder={t.topBar.searchHint} />
      </label>
      <BackendStatus />
      <NotificationCenter />
      <a
        className="icon-button"
        href={hrefOf('settings')}
        aria-label={t.navigation.settings}
        title={t.navigation.settings}
      >
        <Icon name="gear" />
      </a>
      <span
        className="ceo-badge"
        role="img"
        aria-label={`${displayName}, ${role} (${t.you})`}
        title={`${displayName}, ${role}`}
      >
        <Portrait avatarId={avatarId} size="small" />
      </span>
    </header>
  );
}
