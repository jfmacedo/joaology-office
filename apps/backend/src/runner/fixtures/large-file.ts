// Invented: a file that is larger than the system allows here. At most 20 MB.
import { statSync, writeFileSync } from 'node:fs';

try {
  writeFileSync('large', Buffer.alloc(20_000_000, 1));
} catch (error) {
  console.log((error as NodeJS.ErrnoException).code);
}
console.log(statSync('large').size);
