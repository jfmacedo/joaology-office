import { use, useState, type ReactNode } from 'react';
import { BackupSettings } from '../backups/BackupSettings.tsx';
import { hrefOf } from '../app/navigation.ts';
import { usePanelOpen, type PanelName } from '../app/usePanelOpen.ts';
import { SecuritySettings } from '../auth/SecuritySettings.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { MOTIONS, preferences, SETTINGS } from '../config/preferences.ts';
import { usePreference } from '../config/usePreference.ts';
import { OfficeModel } from '../employees/ModelForm.tsx';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.ts';
import { useI18n } from '../i18n/I18n.ts';
import { LOCALE_NAMES, LOCALES } from '../i18n/locales.ts';
import { isQuality, QUALITY_LEVELS } from '../office/quality.ts';
import { securityStore } from '../security/securityStore.ts';
import { THEMES } from '../theme.ts';
import { BrandForm } from './BrandForm.tsx';

/** Every change applies at once, and is saved in this browser. */
export function SettingsPage() {
  const { t, format } = useI18n();
  const [language, setLanguage] = usePreference('language');
  const [theme, setTheme] = usePreference('theme');
  const [quality, setQuality] = usePreference('quality');
  const [names, setNames] = usePreference('names');
  const [guides, setGuides] = usePreference('guides');
  const [motion, setMotion] = usePreference('motion');
  const [idleMovement, setIdleMovement] = usePreference('idleMovement');
  const reducedMotion = usePrefersReducedMotion();
  const [muted, setMuted] = usePreference('muted');
  const [volume, setVolume] = usePreference('volume');
  const [unreadCount, setUnreadCount] = usePreference('unreadCount');
  return (
    <div className="page-content">
      <p className="secondary">{t.settings.saved}</p>
      <div className="settings">
        <fieldset className="card">
          <legend>{t.settings.language}</legend>
          {LOCALES.map((option) => (
            <label key={option} lang={option}>
              <input
                type="radio"
                name="language"
                value={option}
                checked={option === language}
                onChange={() => {
                  setLanguage(option);
                }}
              />
              {LOCALE_NAMES[option]}
            </label>
          ))}
        </fieldset>
        <fieldset className="card">
          <legend>{t.settings.appearance}</legend>
          {THEMES.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="theme"
                value={option}
                checked={option === theme}
                onChange={() => {
                  setTheme(option);
                }}
              />
              {t.settings[option]}
            </label>
          ))}
        </fieldset>
        <fieldset className="card">
          <legend>{t.settings.view}</legend>
          <label>
            {t.toolbar.quality}
            <select
              value={quality}
              onChange={({ target }) => {
                if (isQuality(target.value)) setQuality(target.value);
              }}
            >
              {QUALITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t.quality[level]}
                </option>
              ))}
            </select>
          </label>
          <Check checked={names} onChange={setNames}>
            {t.toolbar.names}
          </Check>
          <Check checked={guides} onChange={setGuides}>
            {t.toolbar.guides}
          </Check>
        </fieldset>
        <fieldset className="card">
          <legend>{t.settings.accessibility}</legend>
          <div role="radiogroup" aria-label={t.settings.motion}>
            <p>{t.settings.motion}</p>
            {MOTIONS.map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name="motion"
                  value={option}
                  checked={option === motion}
                  onChange={() => {
                    setMotion(option);
                    // An earlier choice must not keep the characters moving.
                    setIdleMovement(null);
                  }}
                />
                {t.settings.motions[option]}
              </label>
            ))}
          </div>
          <Check
            checked={idleMovement ?? !reducedMotion}
            onChange={setIdleMovement}
          >
            {t.toolbar.idleMovement}
          </Check>
          <p className="secondary">{t.settings.motionHelp}</p>
        </fieldset>
        <fieldset className="card">
          <legend>{t.settings.sound}</legend>
          <Check checked={muted} onChange={setMuted}>
            {t.settings.muted}
          </Check>
          <label>
            {t.settings.volume}
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volume}
              disabled={muted}
              onChange={({ target }) => {
                setVolume(target.valueAsNumber);
              }}
            />
            <span className="setting-value">{format.percent(volume)}</span>
          </label>
          <p className="secondary">{t.settings.soundHelp}</p>
        </fieldset>
        <fieldset className="card">
          <legend>{t.settings.layout}</legend>
          <PanelCheck panel="sidebar">{t.settings.wideSidebar}</PanelCheck>
          <PanelCheck panel="directory">{t.panels.directory.title}</PanelCheck>
          <PanelCheck panel="profile">{t.panels.profile.title}</PanelCheck>
          <PanelCheck panel="activity">{t.panels.activity.title}</PanelCheck>
          <p className="secondary">{t.settings.layoutHelp}</p>
        </fieldset>
        <fieldset className="card">
          <legend>{t.settings.notifications}</legend>
          <Check checked={unreadCount} onChange={setUnreadCount}>
            {t.settings.unreadCount}
          </Check>
        </fieldset>
        <BrandForm />
      </div>
      <OfficeModel />
      <BackupSettings />
      <PrivacySettings />
      <RestoreSettings />
      <SecuritySettings />
      <Account />
    </div>
  );
}

interface CheckProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

function Check({ checked, onChange, children }: CheckProps) {
  return (
    <label>
      <input
        type="checkbox"
        checked={checked}
        onChange={({ target }) => {
          onChange(target.checked);
        }}
      />
      {children}
    </label>
  );
}

function PanelCheck({
  panel,
  children,
}: {
  panel: PanelName;
  children: ReactNode;
}) {
  const [open, setOpen] = usePanelOpen(panel);
  return (
    <Check checked={open} onChange={setOpen}>
      {children}
    </Check>
  );
}

function PrivacySettings() {
  const { t } = useI18n();
  const words = t.security.privacy;
  return (
    <section className="card restore" aria-label={words.settingsTitle}>
      <h2>{words.settingsTitle}</h2>
      <p className="secondary">{words.settingsHelp}</p>
      <button
        type="button"
        onClick={() => {
          securityStore.show('privacy');
          window.location.hash = hrefOf('security');
        }}
      >
        {words.settingsOpen}
      </button>
    </section>
  );
}

function Account() {
  const { t } = useI18n();
  const { signOut } = use(SessionContext);
  const [failed, setFailed] = useState(false);
  return (
    <section className="card restore" aria-label={t.settings.account}>
      <h2>{t.settings.account}</h2>
      <p className="secondary">{t.settings.accountHelp}</p>
      <button
        type="button"
        onClick={() => {
          void signOut().then((problem) => {
            setFailed(problem !== undefined);
          });
        }}
      >
        {t.settings.signOut}
      </button>
      <p role="alert" className="problem">
        {failed && t.signIn.errors.unreachable}
      </p>
    </section>
  );
}

/** Asks first, because the earlier choices cannot be brought back. */
function RestoreSettings() {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'asking' | 'done'>('idle');
  return (
    <section className="card restore" aria-label={t.settings.restore}>
      <p className="secondary">{t.settings.restoreHelp}</p>
      {state === 'asking' ? (
        <div className="button-row">
          <button
            type="button"
            autoFocus
            onClick={() => {
              setState('idle');
            }}
          >
            {t.settings.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              preferences.restore(SETTINGS);
              setState('done');
            }}
          >
            {t.settings.confirmRestore}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setState('asking');
          }}
        >
          {t.settings.restore}
        </button>
      )}
      <p role="status">{state === 'done' && t.settings.restored}</p>
    </section>
  );
}
