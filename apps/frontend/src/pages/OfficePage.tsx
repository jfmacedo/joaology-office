import { INITIAL_TEAM } from '@office/shared';
import { useState } from 'react';
import { Indicators } from '../app/Indicators.tsx';
import { SidePanel } from '../app/SidePanel.tsx';
import { ActivityPanel } from '../events/ActivityPanel.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { OfficeView } from '../office/OfficeView.tsx';
import { EmployeeDirectory } from '../people/EmployeeDirectory.tsx';
import { EmployeeProfile } from '../people/EmployeeProfile.tsx';
import { findPerson } from '../people/roster.ts';

const DIRECTORY = { min: 200, max: 380, start: 240 };
const PROFILE = { min: 230, max: 440, start: 272 };
/** Narrower windows start without these panels, to leave room for the 3D view. */
const DIRECTORY_FROM = 900;
const PROFILE_FROM = 1200;
/** Lower windows start with the activity collapsed, for the same reason. */
const ACTIVITY_FROM = 760;

interface OfficePageProps {
  active: boolean;
  backdrop: string;
  /** Shows only the 3D view. The panels keep their state meanwhile. */
  focusMode: boolean;
  onFocusModeChange: (focusMode: boolean) => void;
}

/**
 * One selection for the directory, the 3D view and the profile. It starts with
 * the CEO and is then changed only by the owner.
 */
export function OfficePage({
  active,
  backdrop,
  focusMode,
  onFocusModeChange,
}: OfficePageProps) {
  const { t, locale } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(
    INITIAL_TEAM.ceo.id,
  );
  const selected = findPerson(selectedId, locale);
  return (
    <div className="page office-page" data-active={active}>
      <SidePanel
        id="directory"
        labels={t.panels.directory}
        side="left"
        limits={DIRECTORY}
        startOpen={window.innerWidth >= DIRECTORY_FROM}
      >
        <EmployeeDirectory selectedId={selectedId} onSelect={setSelectedId} />
      </SidePanel>
      <Indicators />
      <OfficeView
        active={active}
        backdrop={backdrop}
        selectedId={selectedId}
        onSelect={setSelectedId}
        focusMode={focusMode}
        onFocusModeChange={onFocusModeChange}
      />
      <SidePanel
        id="profile"
        labels={t.panels.profile}
        side="right"
        limits={PROFILE}
        startOpen={window.innerWidth >= PROFILE_FROM}
      >
        <EmployeeProfile selectedId={selectedId} />
      </SidePanel>
      <ActivityPanel startOpen={window.innerHeight >= ACTIVITY_FROM} />
      <p className="visually-hidden" role="status">
        {selected && t.people.selected(selected.name, selected.role)}
      </p>
    </div>
  );
}
