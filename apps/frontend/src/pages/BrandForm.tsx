import { useRef, useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import {
  BRAND_LENGTH,
  cleanBrand,
  DEFAULT_BRAND,
  loadLogo,
  LOGO_TYPES,
  PALETTES,
  type Brand,
} from '../config/brand.ts';
import { preferences } from '../config/preferences.ts';
import { usePreference } from '../config/usePreference.ts';
import { useI18n } from '../i18n/I18n.ts';

type Message = 'brandSaved' | 'brandNotSaved' | 'brandRestored' | 'logoFailed';

/** Applies when saved, because the signs in the 3D office are drawn again. */
export function BrandForm() {
  const { t } = useI18n();
  const [brand, setBrand] = usePreference('brand');
  const [draft, setDraft] = useState<Brand>(brand);
  const [message, setMessage] = useState<Message>();
  const fileRef = useRef<HTMLInputElement>(null);
  const change = (part: Partial<Brand>) => {
    setDraft((before) => ({ ...before, ...part }));
    setMessage(undefined);
  };
  const chooseLogo = async (file: File) => {
    try {
      change({ logo: await loadLogo(file) });
    } catch {
      setMessage('logoFailed');
    }
  };
  const textField = (
    field: 'name' | 'company' | 'slogan',
    label: string,
    help?: string,
  ) => (
    <label>
      {label}
      <input
        type="text"
        name={`brand-${field}`}
        value={draft[field]}
        maxLength={BRAND_LENGTH[field]}
        autoComplete="off"
        onChange={({ target }) => {
          change({ [field]: target.value });
        }}
      />
      {help && <span className="secondary">{help}</span>}
    </label>
  );
  return (
    <form
      className="card brand-form"
      aria-labelledby="brand-title"
      onSubmit={(event) => {
        event.preventDefault();
        const next = cleanBrand(draft);
        setDraft(next);
        setMessage(setBrand(next) ? 'brandSaved' : 'brandNotSaved');
      }}
    >
      <h2 id="brand-title">{t.settings.brand}</h2>
      <div className="brand-fields">
        {textField('name', t.settings.brandName)}
        {textField('company', t.settings.company, t.settings.companyHelp)}
        {textField('slogan', t.settings.slogan)}
        <label>
          {t.settings.palette}
          <select
            name="brand-palette"
            value={draft.palette}
            onChange={({ target }) => {
              const palette = PALETTES.find((one) => one === target.value);
              if (palette) change({ palette });
            }}
          >
            {PALETTES.map((palette) => (
              <option key={palette} value={palette}>
                {t.settings.palettes[palette]}
              </option>
            ))}
          </select>
        </label>
        <div role="group" aria-label={t.settings.logo}>
          <span>{t.settings.logo}</span>
          <div className="logo-choice">
            {draft.logo ? (
              <img src={draft.logo} alt="" />
            ) : (
              <Icon name="office" />
            )}
            <button type="button" onClick={() => fileRef.current?.click()}>
              {t.settings.chooseLogo}
            </button>
            {draft.logo && (
              <button
                type="button"
                onClick={() => {
                  change({ logo: null });
                }}
              >
                {t.settings.removeLogo}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              hidden
              accept={LOGO_TYPES.join()}
              onChange={({ target }) => {
                const file = target.files?.[0];
                if (file) void chooseLogo(file);
                // The same file can then be chosen again.
                target.value = '';
              }}
            />
          </div>
          <span className="secondary">{t.settings.logoHelp}</span>
        </div>
      </div>
      <p className="secondary">{t.settings.brandHelp}</p>
      <div className="button-row">
        <button type="submit">{t.settings.saveBrand}</button>
        <button
          type="button"
          onClick={() => {
            preferences.restore(['brand']);
            setDraft(DEFAULT_BRAND);
            setMessage('brandRestored');
          }}
        >
          {t.settings.restoreBrand}
        </button>
      </div>
      <p role="status">{message && t.settings[message]}</p>
    </form>
  );
}
