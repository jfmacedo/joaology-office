import {
  isRetentionRules,
  RETENTION_DAYS,
  RETENTION_KINDS,
  type CopiesPreview,
  type RetentionPreview,
  type RetentionRules,
  type UpgradeCopy,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { SessionContext } from '../auth/useSession.ts';
import { NameList } from '../deletion/DeletionDialog.tsx';
import { PreviewDialog } from '../deletion/PreviewDialog.tsx';
import { useI18n } from '../i18n/I18n.ts';
import {
  deleteCopies,
  loadRetention,
  previewCopies,
  previewRetention,
  turnOffRetention,
  turnOnRetention,
  type DeletionFailure,
} from '../services/deletion.ts';
import { When } from './SecurityParts.tsx';

const KEEP_ALL: RetentionRules = {
  conversations: null,
  work: null,
  activity: null,
  backups: null,
};

/** What goes at once, what stays, and where it can still be found. */
export function RetentionFacts({ preview }: { preview: RetentionPreview }) {
  const { t, format } = useI18n();
  const words = t.security.privacy.retention;
  const { conversations, tasks, meetings, activity, backups, kept } = preview;
  const nothing =
    conversations.length + tasks.length + meetings.length + backups.length ===
      0 && activity === 0;
  return (
    <>
      {nothing && <p>{words.nothing}</p>}
      <NameList name={words.conversations} items={conversations} />
      <NameList name={t.deletion.tasks} items={tasks} />
      <NameList name={t.deletion.meetings} items={meetings} />
      {backups.length > 0 && (
        <section>
          <h3>
            {t.backups.title} ({format.number(backups.length)})
          </h3>
          <ul className="backup-help">
            {backups.map(({ id, createdAt, kind }) => (
              <li key={id}>
                <When at={createdAt} /> · {t.backups.kinds[kind]}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="backup-help">
        {activity > 0 && <li>{words.activity(format.number(activity))}</li>}
        {kept > 0 && <li>{words.kept(format.number(kept))}</li>}
        <li>{words.remain}</li>
      </ul>
    </>
  );
}

/** Off until the CEO has seen what would go and has given the password. */
export function RetentionForm({ revision }: { revision: number }) {
  const { t, format } = useI18n();
  const words = t.security.privacy.retention;
  const { csrfToken, refresh } = use(SessionContext);
  /** What counts now. Undefined until the backend has answered. */
  const [active, setActive] = useState<RetentionRules | null>();
  /** What the CEO has chosen on this page, and not turned on yet. */
  const [chosen, setChosen] = useState<RetentionRules>();
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<DeletionFailure>();
  const [round, setRound] = useState(0);
  const rules = chosen ?? active ?? KEEP_ALL;

  const fail = (reason: DeletionFailure) => {
    setFailure(reason);
    if (reason === 'signed_out') void refresh();
  };

  useEffect(() => {
    let isWanted = true;
    void loadRetention().then((answer) => {
      if (!isWanted) return;
      if (typeof answer === 'string') {
        // Otherwise an old answer would look like the present one.
        setActive(undefined);
        setFailure(answer);
        if (answer === 'signed_out') void refresh();
      } else {
        setActive(answer.rules);
        setFailure(undefined);
      }
    });
    return () => {
      isWanted = false;
    };
  }, [revision, round, refresh]);

  const reload = () => {
    setChosen(undefined);
    setRound((before) => before + 1);
  };

  return (
    <section
      aria-labelledby="privacy-retention"
      className="dashboard-part card restore"
    >
      <h2 id="privacy-retention">{words.title}</h2>
      <p className="secondary">{words.help}</p>
      <p role="status">
        {active === undefined ? (
          !failure && t.security.loading
        ) : (
          <strong>{active ? words.on : words.off}</strong>
        )}
      </p>
      <div className="password-form retention-rules">
        {RETENTION_KINDS.map((kind) => (
          <label key={kind}>
            {words.kinds[kind]}
            <select
              name={`retention-${kind}`}
              disabled={active === undefined}
              value={rules[kind] ?? ''}
              onChange={({ target }) => {
                const days = RETENTION_DAYS.find(
                  (one) => String(one) === target.value,
                );
                setChosen({ ...rules, [kind]: days ?? null });
              }}
            >
              <option value="">{words.keep}</option>
              {RETENTION_DAYS.map((days) => (
                <option key={days} value={days}>
                  {words.days(format.number(days))}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <ul className="backup-help">
        {words.protects.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <div className="button-row">
        <button
          type="button"
          disabled={active === undefined || !isRetentionRules(rules)}
          onClick={() => {
            setChecking(true);
          }}
        >
          {words.check}
        </button>
        {active && (
          <button
            type="button"
            onClick={() => {
              void turnOffRetention(csrfToken).then((refused) => {
                if (refused) fail(refused);
                else reload();
              });
            }}
          >
            {words.turnOff}
          </button>
        )}
      </div>
      <p role="alert" className="problem">
        {failure && t.deletion.failures[failure]}
      </p>
      {checking && (
        <PreviewDialog<RetentionPreview>
          title={words.dialogTitle}
          intro={words.dialogIntro}
          confirm={words.confirm}
          load={(token) => previewRetention(rules, token)}
          submit={({ digest }, password, token) =>
            turnOnRetention({ rules, digest, password }, token)
          }
          canConfirm={() => true}
          onClose={() => {
            setChecking(false);
          }}
          onDone={() => {
            setChecking(false);
            reload();
          }}
        >
          {(preview) => <RetentionFacts preview={preview} />}
        </PreviewDialog>
      )}
    </section>
  );
}

export function CopiesFacts({ preview }: { preview: CopiesPreview }) {
  const { t, format } = useI18n();
  const words = t.security.privacy.copies;
  const list = (name: string, copies: readonly UpgradeCopy[]) =>
    copies.length > 0 && (
      <section>
        <h3>
          {name} ({format.number(copies.length)})
        </h3>
        <ul className="backup-help">
          {copies.map((copy) => (
            <li key={copy.name}>
              {copy.name} · <When at={copy.at} />
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <>
      {preview.old.length === 0 && <p>{words.none}</p>}
      {list(words.old, preview.old)}
      {list(words.kept, preview.kept)}
      {preview.unreadable > 0 && (
        <p>{words.unreadable(format.number(preview.unreadable))}</p>
      )}
    </>
  );
}

export function CopiesForm() {
  const { t } = useI18n();
  const words = t.security.privacy.copies;
  const [checking, setChecking] = useState(false);
  const [deleted, setDeleted] = useState(false);
  return (
    <section
      aria-labelledby="privacy-copies"
      className="dashboard-part card restore"
    >
      <h2 id="privacy-copies">{words.title}</h2>
      <p className="secondary">{words.help}</p>
      <button
        type="button"
        onClick={() => {
          setDeleted(false);
          setChecking(true);
        }}
      >
        {words.check}
      </button>
      <p role="status">{deleted && words.deleted}</p>
      {checking && (
        <PreviewDialog<CopiesPreview>
          title={words.dialogTitle}
          intro={words.dialogIntro}
          confirm={words.confirm}
          load={previewCopies}
          submit={({ digest }, password, token) =>
            deleteCopies({ digest, password }, token)
          }
          canConfirm={({ old }) => old.length > 0}
          onClose={() => {
            setChecking(false);
          }}
          onDone={() => {
            setChecking(false);
            setDeleted(true);
          }}
        >
          {(preview) => <CopiesFacts preview={preview} />}
        </PreviewDialog>
      )}
    </section>
  );
}
