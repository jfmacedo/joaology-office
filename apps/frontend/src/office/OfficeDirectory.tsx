import { ROOMS } from './layout.ts';

/** The office layout as text, available without the 3D view. */
export function OfficeDirectory() {
  return (
    <details>
      <summary>Office directory</summary>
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
              <td>
                {room.occupant ??
                  (room.kind === 'system' ? 'System' : 'Everyone')}
              </td>
              <td>
                {room.width} × {room.depth} m
              </td>
              <td>{room.workstations?.length ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
