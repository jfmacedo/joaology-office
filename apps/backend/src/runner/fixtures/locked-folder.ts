// Invented: leaves a folder that can't be opened, to get in the way of tidying.
import { mkdirSync } from 'node:fs';

mkdirSync('locked', { mode: 0 });
