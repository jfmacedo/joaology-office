import { useCallback, useEffect, useState } from 'react';
import { Indicators } from '../app/Indicators.tsx';
import { SidePanel } from '../app/SidePanel.tsx';
import { ActivityPanel } from '../events/ActivityPanel.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { BuildPanel } from '../office/buildMode/BuildPanel.tsx';
import { buildStore, hasChanges } from '../office/buildMode/buildStore.ts';
import { OfficeView } from '../office/OfficeView.tsx';
import { EmployeeDirectory } from '../people/EmployeeDirectory.tsx';
import { EmployeeProfile } from '../people/EmployeeProfile.tsx';
import { findPerson } from '../people/roster.ts';

interface OfficePageProps {
  active: boolean;
  /** Build Mode: the same office, with its own panel. */
  building: boolean;
  selectedId: string | null;
  onSelect: (personId: string | null) => void;
  backdrop: string;
  /** Shows only the 3D view. The panels keep their state meanwhile. */
  focusMode: boolean;
  onFocusModeChange: (focusMode: boolean) => void;
}

/** The browser asks before a reload or a closed tab loses the draft. */
function useUnsavedWarning() {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (hasChanges(buildStore.get())) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, []);
}

/**
 * One selection for the directory, the 3D view and the profile. Only the owner
 * changes it.
 */
export function OfficePage({
  active,
  building,
  selectedId,
  onSelect,
  backdrop,
  focusMode,
  onFocusModeChange,
}: OfficePageProps) {
  const { t, locale } = useI18n();
  /** The camera follows this employee, who is always the selected one. */
  const [followed, setFollowedId] = useState<string | null>(null);
  const followedId = followed === selectedId ? followed : null;
  if (building && followed) setFollowedId(null);
  const select = useCallback(
    (personId: string | null) => {
      onSelect(personId);
      setFollowedId((one) => (one === personId ? one : null));
    },
    [onSelect],
  );
  const stopFollowing = useCallback(() => {
    setFollowedId(null);
  }, []);
  const selected = findPerson(selectedId, locale);
  useUnsavedWarning();
  useEffect(() => {
    // The draft stays, but nothing is left hanging over the floor.
    if (!building) buildStore.cancel();
  }, [building]);
  return (
    <div
      className="page office-page"
      data-active={active}
      data-building={building}
    >
      <SidePanel id="directory" side="left">
        <EmployeeDirectory selectedId={selectedId} onSelect={select} />
      </SidePanel>
      <Indicators />
      <OfficeView
        active={active}
        backdrop={backdrop}
        selectedId={building ? null : selectedId}
        onSelect={select}
        followedId={followedId}
        onFollowEnd={stopFollowing}
        focusMode={focusMode}
        onFocusModeChange={onFocusModeChange}
        building={building}
      />
      {building && <BuildPanel />}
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
