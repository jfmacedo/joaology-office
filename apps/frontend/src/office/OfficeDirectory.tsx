import { INITIAL_TEAM } from '@office/shared';
import { ROOMS, type Room } from './layout.ts';

function usedBy({ kind, departmentId }: Room): string {
  const { ceo, employees } = INITIAL_TEAM;
  if (kind === 'ceo') return `${ceo.displayName}, ${ceo.role} (you)`;
  if (kind === 'system') return 'System';
  if (kind === 'shared') return 'Everyone';
  return employees
    .filter((one) => one.active && one.departmentId === departmentId)
    .map(({ displayName, role }) => `${displayName}, ${role}`)
    .join('; ');
}

/** The office layout as text, available without the 3D view. */
export function OfficeDirectory() {
  return (
    <section className="card office-directory" aria-labelledby="rooms">
      <h2 id="rooms">Rooms</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Room</th>
            <th scope="col">Used by</th>
            <th scope="col">Size</th>
            <th scope="col">Workstations planned</th>
          </tr>
        </thead>
        <tbody>
          {ROOMS.map((room) => (
            <tr key={room.id}>
              <th scope="row">{room.name}</th>
              <td>{usedBy(room)}</td>
              <td>
                {room.width} × {room.depth} m
              </td>
              <td>{room.workstations?.length ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
