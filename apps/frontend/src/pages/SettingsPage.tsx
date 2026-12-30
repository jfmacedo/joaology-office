import { THEME_LABELS, THEMES, type Theme } from '../theme.ts';

interface SettingsPageProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}

export function SettingsPage({ theme, onThemeChange }: SettingsPageProps) {
  return (
    <div className="page-content">
      <fieldset className="card">
        <legend>Appearance</legend>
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
            {THEME_LABELS[option]}
          </label>
        ))}
        <p className="secondary">
          The theme returns to {THEME_LABELS.dark} when the page is reloaded.
          Saved preferences are planned.
        </p>
      </fieldset>
      <p className="secondary">
        Graphics quality and movement settings are in the 3D view, under View
        options.
      </p>
    </div>
  );
}
