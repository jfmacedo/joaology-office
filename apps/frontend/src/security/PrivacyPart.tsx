import {
  DATA_KINDS,
  type DataKind,
  type PrivacyOverview,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { hrefOf, type PageId } from '../app/navigation.ts';
import { SessionContext } from '../auth/useSession.ts';
import { saveToComputer } from '../files/content.ts';
import { useI18n } from '../i18n/I18n.ts';
import { openMemories } from '../memories/memoryStore.ts';
import {
  exportData,
  loadPrivacy,
  type PrivacyFailure,
} from '../services/privacy.ts';
import { CopiesForm, RetentionForm } from './RetentionPart.tsx';
import { When } from './SecurityParts.tsx';
import { securityStore } from './securityStore.ts';

const goTo = (page: PageId) => () => {
  window.location.hash = hrefOf(page);
};
/** Where the CEO sees, corrects and deletes it today. */
const OPEN: Record<DataKind, () => void> = {
  conversations: goTo('conversations'),
  tasks: goTo('tasks'),
  meetings: goTo('meetings'),
  memories: () => {
    openMemories();
  },
  files: goTo('files'),
  employees: goTo('team'),
  approvals: () => {
    securityStore.show('approvals');
  },
  audit: () => {
    securityStore.show('log');
  },
  activity: goTo('dashboard'),
  settings: goTo('settings'),
};

export function StoredDataList({ data }: PrivacyOverview) {
  const { t, format } = useI18n();
  const words = t.security.privacy;
  return (
    <ul className="privacy-list">
      {DATA_KINDS.map((kind) => {
        const found = data.find((one) => one.kind === kind);
        const { name, users, encrypted, change, remove } = words.kinds[kind];
        return (
          <li key={kind} className="card">
            <h3>{name}</h3>
            <dl className="backup-facts">
              <div>
                <dt>{words.amount}</dt>
                <dd>{format.number(found?.count ?? 0)}</dd>
              </div>
              <div>
                <dt>{words.oldest}</dt>
                <dd>
                  {found?.since == null ? '—' : <When at={found.since} />}
                </dd>
              </div>
              {(
                [
                  [words.users, users],
                  [words.encrypted, encrypted],
                  [words.change, change],
                  [words.remove, remove],
                ] as const
              ).map(([label, text]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              aria-label={`${words.open}: ${name}`}
              onClick={OPEN[kind]}
            >
              {words.open}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Nothing that was typed stays in the page. */
export function ExportForm() {
  const { t, format } = useI18n();
  const words = t.security.privacy;
  const { csrfToken, refresh } = use(SessionContext);
  const [kinds, setKinds] = useState<readonly DataKind[]>([]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<PrivacyFailure>();
  /** How many entries of the saved file could not be read. */
  const [damaged, setDamaged] = useState<number>();
  const ready = kinds.length > 0 && password !== '' && !busy;

  const save = async () => {
    setBusy(true);
    setFailure(undefined);
    setDamaged(undefined);
    const answer = await exportData({ kinds, password }, csrfToken);
    setBusy(false);
    setPassword('');
    if (typeof answer === 'string') {
      setFailure(answer);
      if (answer === 'signed_out') await refresh();
      return;
    }
    const day = new Date().toLocaleDateString('sv-SE');
    saveToComputer(answer.content, `joaology-office-${day}.json`);
    setDamaged(answer.damaged);
  };

  return (
    <form
      className="password-form"
      aria-labelledby="privacy-export"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void save();
      }}
    >
      <fieldset className="privacy-kinds">
        <legend>{words.choose}</legend>
        {DATA_KINDS.map((kind) => (
          <label key={kind}>
            <input
              type="checkbox"
              checked={kinds.includes(kind)}
              onChange={({ target }) => {
                setKinds(
                  target.checked
                    ? [...kinds, kind]
                    : kinds.filter((one) => one !== kind),
                );
              }}
            />
            {words.kinds[kind].name}
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        onClick={() => {
          setKinds(DATA_KINDS);
        }}
      >
        {words.chooseAll}
      </button>
      <p className="problem" id="privacy-warning">
        <strong>{words.warningTitle}</strong> {words.warning}
      </p>
      <label>
        {t.backups.password}
        <input
          type="password"
          name="export-password"
          autoComplete="current-password"
          aria-describedby="privacy-warning"
          value={password}
          onChange={({ target }) => {
            setPassword(target.value);
          }}
        />
      </label>
      <button type="submit" className="primary" disabled={!ready}>
        {words.save}
      </button>
      <p role="status">
        {busy
          ? words.preparing
          : damaged !== undefined &&
            (damaged > 0
              ? words.savedDamaged(format.number(damaged))
              : words.saved)}
      </p>
      <p role="alert" className="problem">
        {failure && words.failures[failure]}
      </p>
    </form>
  );
}

/** What is stored about the CEO, a readable copy of it, and where it stays. */
export function PrivacyPart({ revision }: { revision: number }) {
  const { t } = useI18n();
  const words = t.security.privacy;
  const { refresh } = use(SessionContext);
  const [overview, setOverview] = useState<PrivacyOverview>();
  const [failure, setFailure] = useState<PrivacyFailure>();

  useEffect(() => {
    let isWanted = true;
    void loadPrivacy().then((answer) => {
      if (!isWanted) return;
      if (typeof answer === 'string') {
        setFailure(answer);
        if (answer === 'signed_out') void refresh();
      } else {
        setOverview(answer);
        setFailure(undefined);
      }
    });
    return () => {
      isWanted = false;
    };
  }, [revision, refresh]);

  return (
    <>
      <section aria-labelledby="privacy-data" className="dashboard-part">
        <h2 id="privacy-data">{words.title}</h2>
        <p className="secondary">{words.help}</p>
        {failure && (
          <p role="alert" className="problem">
            {words.failures[failure]}
          </p>
        )}
        {overview ? (
          <StoredDataList {...overview} />
        ) : (
          !failure && <p className="empty">{t.security.loading}</p>
        )}
      </section>
      <section aria-labelledby="privacy-deletion" className="dashboard-part">
        <h2 id="privacy-deletion">{words.deletion.title}</h2>
        <dl className="card backup-facts">
          {words.deletion.places.map(([place, text]) => (
            <div key={place}>
              <dt>{place}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <RetentionForm revision={revision} />
      <CopiesForm />
      <section
        aria-labelledby="privacy-export"
        className="dashboard-part card restore"
      >
        <h2 id="privacy-export">{words.exportTitle}</h2>
        <p className="secondary">{words.exportHelp}</p>
        <p className="secondary">{words.never}</p>
        <ExportForm />
      </section>
    </>
  );
}
