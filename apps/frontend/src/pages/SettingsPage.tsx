import { useI18n } from '../i18n/I18n.ts';
import { LOCALE_NAMES, LOCALES, type Locale } from '../i18n/locales.ts';
import { THEMES, type Theme } from '../theme.ts';

interface SettingsPageProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onLocaleChange: (locale: Locale) => void;
}

export function SettingsPage({
  theme,
  onThemeChange,
  onLocaleChange,
}: SettingsPageProps) {
  const { t, locale } = useI18n();
  return (
    <div className="page-content">
      <fieldset className="card">
        <legend>{t.settings.language}</legend>
        {LOCALES.map((option) => (
          <label key={option} lang={option}>
            <input
              type="radio"
              name="language"
              value={option}
              checked={option === locale}
              onChange={() => {
                onLocaleChange(option);
              }}
            />
            {LOCALE_NAMES[option]}
          </label>
        ))}
        <p className="secondary">{t.settings.languageHelp}</p>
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
                onThemeChange(option);
              }}
            />
            {t.settings[option]}
          </label>
        ))}
        <p className="secondary">{t.settings.themeHelp}</p>
      </fieldset>
      <p className="secondary">{t.settings.viewHelp}</p>
    </div>
  );
}
