import { AVATARS } from './avatars.ts';

interface PeoplePickerProps {
  selectedId: string | null;
  onSelect: (personId: string | null) => void;
}

/** Selects a character without a mouse, and says who is selected. */
export function PeoplePicker({ selectedId, onSelect }: PeoplePickerProps) {
  const selected = AVATARS.find(({ personId }) => personId === selectedId);
  return (
    <div className="office-toolbar" role="group" aria-label="People">
      {AVATARS.map(({ personId, displayName }) => (
        <button
          key={personId}
          type="button"
          aria-pressed={personId === selectedId}
          onClick={() => {
            onSelect(personId === selectedId ? null : personId);
          }}
        >
          {displayName}
        </button>
      ))}
      <span className="selected-person" aria-live="polite">
        {selected &&
          (selected.controlledByOwner
            ? `${selected.role} (you)`
            : `${selected.role}, ${selected.department}. AI features are not available yet.`)}
      </span>
    </div>
  );
}
