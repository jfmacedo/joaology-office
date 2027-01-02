import { INITIAL_TEAM } from '@office/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SignInPage } from './auth/SignInPage.tsx';
import { SessionContext, useSession } from './auth/useSession.ts';
import { Sidebar } from './app/Sidebar.tsx';
import { TopBar } from './app/TopBar.tsx';
import { usePage } from './app/usePage.ts';
import { buildStore } from './office/buildMode/buildStore.ts';
import { backupStore } from './backups/backupStore.ts';
import { chatStore } from './chat/chatStore.ts';
import { usePreference } from './config/usePreference.ts';
import { useSettingsCopy } from './config/useSettingsCopy.ts';
import { useLive } from './live/useLive.ts';
import { I18N, I18nContext, useI18n } from './i18n/I18n.ts';
import { ConversationsPage } from './pages/ConversationsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { MeetingsPage } from './pages/MeetingsPage.tsx';
import { OfficePage } from './pages/OfficePage.tsx';
import { SecurityPage } from './pages/SecurityPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { FilesPage } from './pages/FilesPage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';
import { TeamPage } from './pages/TeamPage.tsx';
import { fileStore } from './files/fileStore.ts';
import { meetingStore } from './meetings/meetingStore.ts';
import { employeeStore } from './employees/employeeStore.ts';
import { memoryStore } from './memories/memoryStore.ts';
import { figureStore } from './figures/figureStore.ts';
import { securityStore } from './security/securityStore.ts';
import { taskStore } from './tasks/taskStore.ts';
import { BACKDROP } from './theme.ts';

/** Shows the office only to the signed-in CEO. */
export function App() {
  const { session, refresh, signIn, setUp, changePassword, signOut } =
    useSession();
  const [theme] = usePreference('theme');
  const [locale] = usePreference('language');
  const [{ palette, name }] = usePreference('brand');
  const { t } = I18N[locale];
  const { status } = session;

  // Before anything is painted, so a saved theme doesn't flash.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = palette;
  }, [theme, palette]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if (status !== 'signed_in') document.title = `${t.signIn.title} · ${name}`;
  }, [status, t, name]);

  return (
    <I18nContext value={I18N[locale]}>
      {status === 'signed_in' ? (
        <SessionContext
          value={{
            csrfToken: session.csrfToken,
            refresh,
            changePassword,
            signOut,
          }}
        >
          <Office />
        </SessionContext>
      ) : (
        <SignInPage status={status} onSignIn={signIn} onSetUp={setUp} />
      )}
    </I18nContext>
  );
}

function Office() {
  const { t } = useI18n();
  const page = usePage();
  const [theme] = usePreference('theme');
  const [brand] = usePreference('brand');
  const [focusMode, setFocusMode] = useState(false);
  /** In the office. It starts with the CEO. */
  const [selectedId, setSelectedId] = useState<string | null>(
    INITIAL_TEAM.ceo.id,
  );
  // Other pages need the navigation, and leaving ends Focus Mode.
  if (focusMode && page !== 'office') setFocusMode(false);
  /** Both show the same 3D view. */
  const inOffice = page === 'office' || page === 'build';
  const mainRef = useRef<HTMLElement>(null);
  const shownRef = useRef(page);

  useLive();
  useSettingsCopy();

  // Nothing of the CEO's may stay in the page after signing out.
  useEffect(
    () => () => {
      chatStore.reset();
      taskStore.reset();
      meetingStore.reset();
      fileStore.reset();
      memoryStore.reset();
      employeeStore.reset();
      figureStore.reset();
      backupStore.reset();
      securityStore.reset();
      buildStore.reset();
    },
    [],
  );

  useEffect(() => {
    document.title = `${t.navigation[page]} · ${brand.name}`;
  }, [page, t, brand.name]);

  useEffect(() => {
    // Keyboard and screen reader users continue in the page they opened.
    if (shownRef.current !== page) mainRef.current?.focus();
    shownRef.current = page;
  }, [page]);

  return (
    <div className="app" data-focus-mode={focusMode}>
      <button
        type="button"
        className="skip-link"
        onClick={() => {
          mainRef.current?.focus();
        }}
      >
        {t.skipToContent}
      </button>
      <TopBar page={page} onSelectPerson={setSelectedId} />
      <Sidebar page={page} />
      <main ref={mainRef} tabIndex={-1} aria-label={t.navigation[page]}>
        {/* Stays in place while hidden, so João keeps his position and the 3D
            view doesn't load again. */}
        <OfficePage
          active={inOffice}
          building={page === 'build'}
          selectedId={selectedId}
          onSelect={setSelectedId}
          backdrop={BACKDROP[theme]}
          focusMode={focusMode}
          onFocusModeChange={setFocusMode}
        />
        {!inOffice && (
          <div className="page" data-active="true">
            {page === 'dashboard' && <DashboardPage />}
            {page === 'tasks' && <TasksPage />}
            {page === 'conversations' && <ConversationsPage />}
            {page === 'meetings' && <MeetingsPage />}
            {page === 'files' && <FilesPage />}
            {page === 'team' && <TeamPage />}
            {page === 'security' && <SecurityPage />}
            {page === 'settings' && <SettingsPage />}
          </div>
        )}
      </main>
    </div>
  );
}
