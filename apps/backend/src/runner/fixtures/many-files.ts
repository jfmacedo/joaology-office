// Invented: many small files instead of a large one. At most 1,000.
import { writeFileSync } from 'node:fs';

for (let file = 0; file < 1000; file += 1) writeFileSync(`file-${file}`, 'x');
