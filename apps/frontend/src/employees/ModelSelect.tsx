import {
  isModelChoice,
  isSameModel,
  type ModelChoice,
  type ProviderView,
} from '@office/shared';
import { useI18n } from '../i18n/I18n.ts';

const keyOf = (choice: ModelChoice | undefined) =>
  choice ? JSON.stringify([choice.provider, choice.model]) : '';

interface ModelSelectProps {
  label: string;
  name: string;
  value: ModelChoice | undefined;
  providers: readonly ProviderView[];
  /** What counts without a choice. Missing if there has to be one. */
  usual?: string;
  disabled?: boolean;
  onChange: (choice: ModelChoice | undefined) => void;
}

/** Only what is installed. What was chosen before stays visible without it. */
export function ModelSelect({
  label,
  name,
  value,
  providers,
  usual,
  disabled = false,
  onChange,
}: ModelSelectProps) {
  const { t } = useI18n();
  const choices = providers.flatMap(({ id, models }) =>
    models.map((one): ModelChoice => ({ provider: id, model: one.name })),
  );
  const isMissing =
    value !== undefined && !choices.some((one) => isSameModel(one, value));
  return (
    <label>
      {label}
      <select
        name={name}
        value={keyOf(value)}
        disabled={disabled}
        onChange={({ target }) => {
          const all = value ? [...choices, value] : choices;
          const choice = all.find((one) => keyOf(one) === target.value);
          onChange(isModelChoice(choice) ? choice : undefined);
        }}
      >
        {usual !== undefined && <option value="">{usual}</option>}
        {isMissing && (
          <option value={keyOf(value)}>
            {t.employee.models.missing(value.model)}
          </option>
        )}
        {providers.map(({ id, service, simulated, models }) => (
          <optgroup
            key={id}
            label={simulated ? `${service} (${t.chat.simulated})` : service}
          >
            {models.map((one) => (
              <option
                key={one.name}
                value={keyOf({ provider: id, model: one.name })}
              >
                {one.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
