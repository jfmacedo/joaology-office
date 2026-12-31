import { usePreference } from '../config/usePreference.ts';
import { NotificationCenter } from '../events/NotificationCenter.tsx';
import { teamIn } from '../i18n/content.ts';
import { useI18n } from '../i18n/I18n.ts';
import { Portrait } from '../people/Portrait.tsx';
import { PauseControl } from '../supervision/PauseControl.tsx';
import { BackendStatus } from './BackendStatus.tsx';
import { Icon } from './Icon.tsx';
import { hrefOf, type PageId } from './navigation.ts';
import { Search } from './Search.tsx';

interface TopBarProps {
  page: PageId;
  onSelectPerson: (id: string) => void;
}

export function TopBar({ page, onSelectPerson }: TopBarProps) {
  const { t, locale } = useI18n();
  const [brand] = usePreference('brand');
  const { avatarId, displayName, role } = teamIn(locale).ceo;
  return (
    <header className="top-bar">
      <span className="brand">
        {brand.logo ? (
          <img src={brand.logo} alt="" className="brand-logo" />
        ) : (
          <Icon name="office" />
        )}
        <span>
          {brand.name}
          {brand.slogan && <span className="slogan">{brand.slogan}</span>}
        </span>
      </span>
      <h1>{t.navigation[page]}</h1>
      <Search onSelectPerson={onSelectPerson} />
      <BackendStatus />
      <PauseControl />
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
