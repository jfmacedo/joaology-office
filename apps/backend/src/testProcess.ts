// The office as it really runs, for tests that stop and start it. Only with a
// temporary folder and invented keys: it never reaches the CEO's data or the
// Keychain.
import { tmpdir } from 'node:os';
import { runOffice } from './run.ts';
import { isInside } from './storage/dataDirectory.ts';
import { createKeyFile } from './testKeys.ts';

const [port, origin, keys] = process.argv.slice(2);
const folder = process.env.OFFICE_DATA_DIR;
if (!port || !origin || !keys || !folder) throw new Error('Only for tests');
for (const path of [folder, keys]) {
  if (!isInside(path, tmpdir())) throw new Error('Only in a temporary folder');
}

const end = runOffice({
  port: Number(port),
  trustedOrigins: [origin],
  store: createKeyFile(keys),
});
process.once('SIGTERM', end);
