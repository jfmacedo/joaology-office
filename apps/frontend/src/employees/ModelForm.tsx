import {
  AI_ACTIVITIES,
  isSameModel,
  modelFor,
  type AgentModels,
  type AiSettingsView,
} from '@office/shared';
import { useState } from 'react';
import { useI18n } from '../i18n/I18n.ts';
import { changeAiSettings, loadAiSettings } from '../services/employees.ts';
import { Loading, SaveState } from './FormParts.tsx';
import { ModelSelect } from './ModelSelect.tsx';
import { useLoaded, useSaving, type Saving } from './useLoaded.ts';

/** Why nothing can be chosen, or what to know about it. */
function ModelNotes({ view }: { view: AiSettingsView }) {
  const { t } = useI18n();
  const texts = t.employee.models;
  return (
    <>
      <p className="secondary">{texts.help}</p>
      {!view.enabled && !view.problem && (
        <p className="problem">{t.chat.problems.disabled}</p>
      )}
      {view.problem && (
        <p className="problem">{texts.settingsProblems[view.problem]}</p>
      )}
      {view.providers.map(
        ({ id, service, problem }) =>
          problem && (
            <p key={id} className="problem">
              {service}: {texts.notListed}
            </p>
          ),
      )}
    </>
  );
}

export function ModelForm({ agentId }: { agentId: string }) {
  const { loaded, failure, again } = useLoaded(loadAiSettings);
  const saving = useSaving();
  if (!loaded) return <Loading failure={failure} onReload={again} />;
  return (
    <ModelFields
      key={loaded.version}
      view={loaded}
      agentId={agentId}
      saving={saving}
      onChanged={again}
    />
  );
}

interface ModelFieldsProps {
  view: AiSettingsView;
  agentId: string;
  saving: Saving;
  onChanged: () => void;
}

/** The model of one employee, and another one for each kind of work. */
export function ModelFields({
  view,
  agentId,
  saving,
  onChanged,
}: ModelFieldsProps) {
  const { t } = useI18n();
  const texts = t.employee.models;
  const { busy, failure, saved, touch, save } = saving;
  const [own, setOwn] = useState<AgentModels>(
    view.agents[agentId] ?? { activities: {} },
  );
  const disabled = view.problem !== undefined;
  const usual = own.model ?? view.defaultModel;
  return (
    <form
      className="task-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save(
          (token) =>
            changeAiSettings({ version: view.version, agentId, ...own }, token),
          onChanged,
        );
      }}
    >
      <ModelNotes view={view} />
      <ModelSelect
        label={texts.employee}
        name="model"
        value={own.model}
        providers={view.providers}
        usual={texts.office(view.defaultModel.model)}
        disabled={disabled}
        onChange={(model) => {
          touch();
          setOwn(({ activities }) => ({ activities, ...(model && { model }) }));
        }}
      />
      <fieldset className="model-activities">
        <legend>{texts.byActivity}</legend>
        {AI_ACTIVITIES.map((activity) => (
          <ModelSelect
            key={activity}
            label={texts.activities[activity]}
            name={activity}
            value={own.activities[activity]}
            providers={view.providers}
            usual={texts.usual(usual.model)}
            disabled={disabled}
            onChange={(model) => {
              touch();
              setOwn((before) => {
                const activities = { ...before.activities };
                if (model) activities[activity] = model;
                else delete activities[activity];
                return { ...before, activities };
              });
            }}
          />
        ))}
      </fieldset>
      <p className="secondary">{texts.order}</p>
      <SaveState failure={failure} saved={saved} onReload={onChanged} />
      <div className="confirm-actions">
        <button type="submit" className="primary" disabled={busy || disabled}>
          {t.tasks.save}
        </button>
      </div>
    </form>
  );
}

/** On the settings page: the model for everybody who has no other one. */
export function OfficeModel() {
  const { t } = useI18n();
  const { loaded, failure, again } = useLoaded(loadAiSettings);
  const saving = useSaving();
  return (
    <section
      className="card restore office-model"
      aria-label={t.employee.models.title}
    >
      <h2>{t.employee.models.title}</h2>
      {loaded ? (
        <OfficeModelFields
          key={loaded.version}
          view={loaded}
          saving={saving}
          onChanged={again}
        />
      ) : (
        <Loading failure={failure} onReload={again} />
      )}
    </section>
  );
}

export function OfficeModelFields({
  view,
  saving,
  onChanged,
}: {
  view: AiSettingsView;
  saving: Saving;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const { busy, failure, saved, touch, save } = saving;
  const [model, setModel] = useState(view.defaultModel);
  return (
    <form
      className="task-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save(
          (token) =>
            changeAiSettings(
              { version: view.version, defaultModel: model },
              token,
            ),
          onChanged,
        );
      }}
    >
      <ModelNotes view={view} />
      <ModelSelect
        label={t.employee.models.officeDefault}
        name="office-model"
        value={model}
        providers={view.providers}
        disabled={view.problem !== undefined}
        onChange={(next) => {
          touch();
          if (next) setModel(next);
        }}
      />
      <SaveState failure={failure} saved={saved} onReload={onChanged} />
      <div className="confirm-actions">
        <button
          type="submit"
          className="primary"
          disabled={
            busy ||
            view.problem !== undefined ||
            isSameModel(model, view.defaultModel)
          }
        >
          {t.tasks.save}
        </button>
      </div>
    </form>
  );
}

/** Which model a task gets without a choice of its own. */
export const usualFor = (
  view: AiSettingsView,
  agentId: string,
  coordinate: boolean,
) => modelFor(view, agentId, coordinate ? 'plan' : 'task').choice.model;
