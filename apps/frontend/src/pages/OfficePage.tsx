import { INITIAL_TEAM } from '@office/shared';
import { useCallback, useState } from 'react';
import { Indicators } from '../app/Indicators.tsx';
import { SidePanel } from '../app/SidePanel.tsx';
import { ActivityPanel } from '../events/ActivityPanel.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { OfficeView } from '../office/OfficeView.tsx';
import { EmployeeDirectory } from '../people/EmployeeDirectory.tsx';
import { EmployeeProfile } from '../people/EmployeeProfile.tsx';
import { findPerson } from '../people/roster.ts';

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
  /** The camera follows this employee, who is always the selected one. */
  const [followedId, setFollowedId] = useState<string | null>(null);
  const select = useCallback((personId: string | null) => {
    setSelectedId(personId);
    setFollowedId((followed) => (followed === personId ? followed : null));
  }, []);
  const stopFollowing = useCallback(() => {
    setFollowedId(null);
  }, []);
  const selected = findPerson(selectedId, locale);
  return (
    <div className="page office-page" data-active={active}>
      <SidePanel id="directory" side="left">
        <EmployeeDirectory selectedId={selectedId} onSelect={select} />
      </SidePanel>
      <Indicators />
      <OfficeView
        active={active}
        backdrop={backdrop}
        selectedId={selectedId}
        onSelect={select}
        followedId={followedId}
        onFollowEnd={stopFollowing}
        focusMode={focusMode}
        onFocusModeChange={onFocusModeChange}
      />
      <SidePanel id="profile" side="right">
        <EmployeeProfile
          selectedId={selectedId}
          followed={followedId !== null}
          onFollow={(follow) => {
            setFollowedId(follow ? selectedId : null);
          }}
        />
      </SidePanel>
      <ActivityPanel />
      <p className="visually-hidden" role="status">
        {selected && t.people.selected(selected.name, selected.role)}
      </p>
    </div>
  );
}
