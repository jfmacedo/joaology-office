import type { Team } from '@office/shared';
import { roomName, teamIn } from '../i18n/content.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { ROOMS, type Room } from '@office/shared/office/layout.ts';

function usedBy(
  { kind, departmentId }: Room,
  { ceo, employees }: Team,
  t: Messages,
): string {
  if (kind === 'ceo') return `${ceo.displayName}, ${ceo.role} (${t.you})`;
  if (kind === 'system') return t.team.system;
  if (kind === 'shared') return t.team.everyone;
  return employees
    .filter((one) => one.active && one.departmentId === departmentId)
    .map(({ displayName, role }) => `${displayName}, ${role}`)
    .join('; ');
}

/** The office layout as text, available without the 3D view. */
export function OfficeDirectory() {
  const { t, locale, format } = useI18n();
  const team = teamIn(locale);
  return (
    <section className="card office-directory" aria-labelledby="rooms">
      <h2 id="rooms">{t.team.rooms}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{t.team.room}</th>
            <th scope="col">{t.team.usedBy}</th>
            <th scope="col">{t.team.size}</th>
            <th scope="col">{t.team.workstations}</th>
          </tr>
        </thead>
        <tbody>
          {ROOMS.map((room) => (
            <tr key={room.id}>
              <th scope="row">{roomName(room, locale)}</th>
              <td>{usedBy(room, team, t)}</td>
              <td>
                {format.number(room.width)} × {format.number(room.depth)} m
              </td>
              <td>{room.workstations?.length ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
