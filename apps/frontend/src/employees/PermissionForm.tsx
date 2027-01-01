import {
  permissionName,
  type PermissionChoice,
  type PermissionView,
} from '@office/shared';
import { useState } from 'react';
import { teamIn } from '../i18n/content.ts';
import { useI18n } from '../i18n/I18n.ts';
import { changePermissions, loadPermissions } from '../services/employees.ts';
import { Loading, SaveState } from './FormParts.tsx';
import { useLoaded, useSaving, type Saving } from './useLoaded.ts';

type Permission = PermissionChoice['permission'];

const LEVELS = [null, 'approval', 'allowed'] as const;
const levelOf = (permission: Permission) => LEVELS.indexOf(permission);

/** What can be chosen here: never above the limit, or for a missing tool. */
export const levelsFor = ({ permission, most, canAdd }: PermissionChoice) =>
  LEVELS.filter(
    (level) => levelOf(level) <= levelOf(canAdd ? most : permission),
  );

/** What somebody could do after the change, and not before. */
export const increasesIn = (
  before: readonly PermissionChoice[],
  after: readonly PermissionChoice[],
): PermissionChoice[] =>
  after.filter((one) => {
    const name = permissionName(one);
    const old = before.find((each) => permissionName(each) === name);
    return levelOf(one.permission) > levelOf(old?.permission ?? null);
  });

export function PermissionForm({
  agentId,
  name,
}: {
  agentId: string;
  name: string;
}) {
  const { loaded, failure, again } = useLoaded(() => loadPermissions(agentId));
  const saving = useSaving();
  if (!loaded) return <Loading failure={failure} onReload={again} />;
  return (
    <PermissionFields
      key={loaded.version}
      view={loaded}
      name={name}
      saving={saving}
      onChanged={again}
    />
  );
}

interface PermissionFieldsProps {
  view: PermissionView;
  name: string;
  saving: Saving;
  onChanged: () => void;
}

/** More than before is only sent after the CEO has read exactly what it is. */
export function PermissionFields({
  view,
  name,
  saving,
  onChanged,
}: PermissionFieldsProps) {
  const { t, locale } = useI18n();
  const texts = t.employee.permissions;
  const { busy, failure, saved, touch, save } = saving;
  const [choices, setChoices] = useState(view.choices);
  const [asking, setAsking] = useState(false);
  const increases = increasesIn(view.choices, choices);
  const changed = choices.some(
    ({ permission }, index) => permission !== view.choices[index]?.permission,
  );

  const scopeName = ({ tool, scope }: PermissionChoice) => {
    const departments = teamIn(locale).departments;
    return tool === 'task.create'
      ? (departments.find(({ id }) => id === scope)?.name ?? scope)
      : (texts.scopes[scope] ??
          (t.files.areas as Readonly<Record<string, string>>)[scope] ??
          scope);
  };
  const toolName = (tool: string) => texts.tools[tool] ?? tool;
  const levelName = (permission: Permission) =>
    texts.levels[permission ?? 'denied'];

  const send = () =>
    save(
      (token) =>
        changePermissions(
          { ...view, choices },
          increases.map(permissionName),
          token,
        ),
      onChanged,
    );
  // A tool that doesn't exist is only worth a line if it can be taken away.
  const shown = choices.filter(
    ({ canAdd }, index) => canAdd || view.choices[index]?.permission,
  );
  const tools = [...new Set(shown.map(({ tool }) => tool))];

  if (asking) {
    return (
      <div className="task-detail">
        <h3>{texts.confirmTitle(name)}</h3>
        <ul>
          {increases.map((one) => (
            <li key={permissionName(one)}>
              {toolName(one.tool)}: {scopeName(one)} –{' '}
              <strong>{levelName(one.permission)}</strong>
            </li>
          ))}
        </ul>
        <p>{texts.confirmHelp}</p>
        <div className="confirm-actions">
          <button
            type="button"
            autoFocus
            onClick={() => {
              setAsking(false);
            }}
          >
            {t.settings.cancel}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => {
              setAsking(false);
              void send();
            }}
          >
            {texts.confirm}
          </button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="task-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (increases.length > 0) setAsking(true);
        else void send();
      }}
    >
      {view.damaged && (
        <p role="alert" className="problem">
          {texts.damaged}
        </p>
      )}
      <p className="secondary">{texts.help}</p>
      {tools.map((tool) => (
        <fieldset key={tool} className="permission-group">
          <legend>{toolName(tool)}</legend>
          {shown
            .filter((one) => one.tool === tool)
            .map((one) => (
              <label key={one.scope}>
                <span>{scopeName(one)}</span>
                <select
                  name={permissionName(one)}
                  value={one.permission ?? 'denied'}
                  onChange={({ target }) => {
                    touch();
                    const next = LEVELS.find(
                      (level) => (level ?? 'denied') === target.value,
                    );
                    setChoices((before) =>
                      before.map((each) =>
                        permissionName(each) === permissionName(one)
                          ? { ...each, permission: next ?? null }
                          : each,
                      ),
                    );
                  }}
                >
                  {levelsFor({
                    ...one,
                    permission:
                      view.choices.find(
                        (each) => permissionName(each) === permissionName(one),
                      )?.permission ?? null,
                  }).map((level) => (
                    <option key={level ?? 'denied'} value={level ?? 'denied'}>
                      {levelName(level)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          {tool === 'file.read' && (
            <p className="secondary">{texts.filesHelp}</p>
          )}
          {shown.some((one) => one.tool === tool && !one.canAdd) && (
            <p className="secondary">{texts.notBuilt}</p>
          )}
        </fieldset>
      ))}
      <p className="secondary">{texts.limits}</p>
      <SaveState failure={failure} saved={saved} onReload={onChanged} />
      <div className="confirm-actions">
        <button
          type="submit"
          className="primary"
          disabled={busy || !(changed || view.damaged)}
        >
          {increases.length > 0 ? texts.review : t.tasks.save}
        </button>
      </div>
    </form>
  );
}
