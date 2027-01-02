import {
  LONGEST_PERSONALITY,
  PREFERRED_LANGUAGES,
  RESPONSIBILITY_LIMITS,
  type ProfileContent,
  type ProfileVersion,
} from '@office/shared';
import { useState } from 'react';
import { DeletionDialog } from '../deletion/DeletionDialog.tsx';
import { useI18n } from '../i18n/I18n.ts';
import {
  changeProfile,
  loadVersions,
  restoreProfile,
} from '../services/employees.ts';
import { employeeStore } from './employeeStore.ts';
import { Loading, SaveState } from './FormParts.tsx';
import { useLoaded, useSaving, type Saving } from './useLoaded.ts';

/** One line for each, as the CEO writes them. */
export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** Why these can't be saved, before the backend is asked. */
export function lineProblem(
  lines: readonly string[],
): 'many' | 'long' | 'together' | 'twice' | undefined {
  const { lines: most, line, together } = RESPONSIBILITY_LIMITS;
  if (lines.length > most) return 'many';
  if (lines.some((one) => one.length > line)) return 'long';
  if (lines.join('').length > together) return 'together';
  return new Set(lines).size < lines.length ? 'twice' : undefined;
}

export function ProfileForm({ agentId }: { agentId: string }) {
  const { loaded, failure, again } = useLoaded(() => loadVersions(agentId));
  const saving = useSaving();
  const [latest] = loaded?.versions ?? [];
  if (!loaded || !latest) return <Loading failure={failure} onReload={again} />;
  return (
    <ProfileFields
      key={latest.version}
      agentId={agentId}
      latest={latest}
      versions={loaded.versions}
      saving={saving}
      onChanged={again}
    />
  );
}

interface ProfileFieldsProps {
  agentId: string;
  latest: ProfileVersion;
  versions: readonly ProfileVersion[];
  saving: Saving;
  onChanged: () => void;
}

export function ProfileFields({
  agentId,
  latest,
  versions,
  saving,
  onChanged,
}: ProfileFieldsProps) {
  const { t, format } = useI18n();
  const texts = t.employee.profile;
  const { busy, failure, saved, touch, save } = saving;
  const [content, setContent] = useState({
    personality: latest.personality,
    english: latest.responsibilities.join('\n'),
    portuguese: latest.responsibilitiesPt.join('\n'),
    preferredLanguage: latest.preferredLanguage,
  });
  const change = (part: Partial<typeof content>) => {
    touch();
    setContent((before) => ({ ...before, ...part }));
  };
  const english = linesOf(content.english);
  const portuguese = linesOf(content.portuguese);
  const problem =
    lineProblem(english) ??
    lineProblem(portuguese) ??
    (english.length + portuguese.length === 0 ? 'none' : undefined);

  const onSaved = () => {
    void employeeStore.load();
    onChanged();
  };
  const limits = texts.limits(
    format.number(RESPONSIBILITY_LIMITS.lines),
    format.number(RESPONSIBILITY_LIMITS.line),
  );
  return (
    <>
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (problem) return;
          const next: ProfileContent = {
            personality: content.personality.trim(),
            responsibilities: english,
            responsibilitiesPt: portuguese,
            preferredLanguage: content.preferredLanguage,
          };
          void save(
            (token) =>
              changeProfile(
                agentId,
                { version: latest.version, ...next },
                token,
              ),
            onSaved,
          );
        }}
      >
        <p className="secondary">{texts.fixed}</p>
        <label>
          {texts.personality}
          <input
            type="text"
            name="personality"
            required
            pattern=".*\S.*"
            maxLength={LONGEST_PERSONALITY}
            value={content.personality}
            aria-describedby="personality-help"
            onChange={({ target }) => {
              change({ personality: target.value });
            }}
          />
        </label>
        <p className="secondary" id="personality-help">
          {texts.personalityHelp}
        </p>
        <label>
          {texts.english}
          <textarea
            name="responsibilities"
            lang="en"
            rows={5}
            value={content.english}
            aria-describedby="responsibilities-help"
            onChange={({ target }) => {
              change({ english: target.value });
            }}
          />
        </label>
        <label>
          {texts.portuguese}
          <textarea
            name="responsibilities-pt"
            lang="pt-BR"
            rows={5}
            value={content.portuguese}
            aria-describedby="responsibilities-help"
            onChange={({ target }) => {
              change({ portuguese: target.value });
            }}
          />
        </label>
        <p className="secondary" id="responsibilities-help">
          {limits} {texts.languagesHelp}
        </p>
        <label>
          {texts.language}
          <select
            name="language"
            value={content.preferredLanguage}
            onChange={({ target }) => {
              const preferredLanguage = PREFERRED_LANGUAGES.find(
                (one) => one === target.value,
              );
              if (preferredLanguage) change({ preferredLanguage });
            }}
          >
            {PREFERRED_LANGUAGES.map((one) => (
              <option key={one} value={one}>
                {texts.languages[one]}
              </option>
            ))}
          </select>
        </label>
        <p role="alert" className="problem">
          {problem && texts.problems[problem]}
        </p>
        <SaveState failure={failure} saved={saved} onReload={onChanged} />
        <div className="confirm-actions">
          <button
            type="submit"
            className="primary"
            disabled={busy || problem !== undefined}
          >
            {t.tasks.save}
          </button>
        </div>
      </form>
      <History
        agentId={agentId}
        versions={versions}
        busy={busy}
        onDeleted={onChanged}
        onRestore={(from) => {
          void save(
            (token) =>
              restoreProfile(agentId, { version: latest.version, from }, token),
            onSaved,
          );
        }}
      />
    </>
  );
}

/** Every earlier profile. Bringing one back keeps the present one too. */
function History({
  agentId,
  versions,
  busy,
  onRestore,
  onDeleted,
}: {
  agentId: string;
  versions: readonly ProfileVersion[];
  busy: boolean;
  onRestore: (version: number) => void;
  onDeleted: () => void;
}) {
  const { t, format } = useI18n();
  const texts = t.employee.profile;
  const [asking, setAsking] = useState<number>();
  /** One earlier version, or null for all of them. */
  const [deleting, setDeleting] = useState<number | null>();
  return (
    <details>
      <summary>
        {texts.history} ({format.number(versions.length)})
      </summary>
      <ol className="task-history profile-history">
        {versions.map((one, index) => {
          const { version, createdAt, restoredFrom } = one;
          const name = texts.version(format.number(version));
          return (
            <li key={version}>
              <strong>
                {name}
                {index === 0 && ` (${texts.current})`}
              </strong>
              <span className="secondary">
                <time dateTime={new Date(createdAt).toISOString()}>
                  {format.shortDateTime(new Date(createdAt))}
                </time>
                {restoredFrom !== undefined &&
                  ` · ${texts.restoredFrom(format.number(restoredFrom))}`}
              </span>
              <span>{one.personality}</span>
              {[
                ['en', one.responsibilities] as const,
                ['pt-BR', one.responsibilitiesPt] as const,
              ].map(
                ([lang, lines]) =>
                  lines.length > 0 && (
                    <span key={lang} lang={lang}>
                      {lines.join(' · ')}
                    </span>
                  ),
              )}
              <span>{texts.languages[one.preferredLanguage]}</span>
              {index > 0 &&
                (asking === version ? (
                  <span className="button-row">
                    <span>{texts.restoreHelp}</span>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        setAsking(undefined);
                      }}
                    >
                      {t.settings.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setAsking(undefined);
                        onRestore(version);
                      }}
                    >
                      {texts.confirmRestore}
                    </button>
                  </span>
                ) : (
                  <span className="button-row">
                    <button
                      type="button"
                      aria-label={`${texts.restore}: ${name}`}
                      onClick={() => {
                        setAsking(version);
                      }}
                    >
                      {texts.restore}
                    </button>
                    <button
                      type="button"
                      aria-label={`${t.deletion.open} ${name}`}
                      onClick={() => {
                        setDeleting(version);
                      }}
                    >
                      {t.deletion.open}
                    </button>
                  </span>
                ))}
            </li>
          );
        })}
      </ol>
      {versions.length > 1 && (
        <button
          type="button"
          onClick={() => {
            setDeleting(null);
          }}
        >
          {t.deletion.allVersions}
        </button>
      )}
      {deleting !== undefined && (
        <DeletionDialog
          title={
            deleting === null
              ? t.deletion.allVersions
              : t.deletion.title(texts.version(format.number(deleting)))
          }
          target={{ type: 'profile', agentId, version: deleting }}
          onClose={() => {
            setDeleting(undefined);
          }}
          onDeleted={() => {
            setDeleting(undefined);
            onDeleted();
          }}
        />
      )}
    </details>
  );
}
