import { useEffect, useRef, useState } from 'react';
import { PAGE_TITLES } from './app/navigation.ts';
import { Sidebar } from './app/Sidebar.tsx';
import { TopBar } from './app/TopBar.tsx';
import { usePage } from './app/usePage.ts';
import { DISPLAY_NAME } from './config/brand.ts';
import { OfficePage } from './pages/OfficePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';
import { TeamPage } from './pages/TeamPage.tsx';
import { BACKDROP, DEFAULT_THEME, type Theme } from './theme.ts';

export function App() {
  const page = usePage();
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [focusMode, setFocusMode] = useState(false);
  // Other pages need the navigation, and leaving ends Focus Mode.
  if (focusMode && page !== 'office') setFocusMode(false);
  const mainRef = useRef<HTMLElement>(null);
  const shownRef = useRef(page);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.title = `${PAGE_TITLES[page]} · ${DISPLAY_NAME}`;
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
        Skip to content
      </button>
      <TopBar page={page} />
      <Sidebar page={page} />
      <main ref={mainRef} tabIndex={-1} aria-label={PAGE_TITLES[page]}>
        {/* Stays in place while hidden, so João keeps his position and the 3D
            view doesn't load again. */}
        <OfficePage
          active={page === 'office'}
          backdrop={BACKDROP[theme]}
          focusMode={focusMode}
          onFocusModeChange={setFocusMode}
        />
        {page !== 'office' && (
          <div className="page" data-active="true">
            {page === 'tasks' && <TasksPage />}
            {page === 'team' && <TeamPage />}
            {page === 'settings' && (
              <SettingsPage theme={theme} onThemeChange={setTheme} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
