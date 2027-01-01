import { useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { useI18n } from '../i18n/I18n.ts';
import type { Person } from '../people/roster.ts';
import { ModelForm } from './ModelForm.tsx';
import { PermissionForm } from './PermissionForm.tsx';
import { ProfileForm } from './ProfileForm.tsx';

const PARTS = ['profile', 'permissions', 'models'] as const;
type Part = (typeof PARTS)[number];

/** What the CEO can change about one employee, each part on its own. */
export function EmployeeDialog({
  person,
  onClose,
}: {
  person: Person;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [part, setPart] = useState<Part>('profile');
  /** Those that were open keep what was typed in. */
  const [opened, setOpened] = useState<readonly Part[]>(['profile']);
  const contents = {
    profile: <ProfileForm agentId={person.id} />,
    permissions: <PermissionForm agentId={person.id} name={person.name} />,
    models: <ModelForm agentId={person.id} />,
  };
  return (
    <Dialog
      title={t.employee.titleOf(person.name)}
      className="task-dialog employee-dialog"
      onClose={onClose}
    >
      <p className="secondary">
        {person.role} · {person.department}
      </p>
      <div className="view-switch" role="group" aria-label={t.employee.parts}>
        {PARTS.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === part}
            onClick={({ currentTarget }) => {
              currentTarget.closest('dialog')?.scrollTo(0, 0);
              setPart(one);
              setOpened((before) =>
                before.includes(one) ? before : [...before, one],
              );
            }}
          >
            {t.employee[one].title}
          </button>
        ))}
      </div>
      {opened.map((one) => (
        <div key={one} className="employee-part" hidden={one !== part}>
          {contents[one]}
        </div>
      ))}
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          {t.tasks.close}
        </button>
      </div>
    </Dialog>
  );
}
