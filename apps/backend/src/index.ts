import { PORT, TRUSTED_ORIGINS } from './config.ts';
import { runOffice } from './run.ts';

const end = runOffice({ port: PORT, trustedOrigins: TRUSTED_ORIGINS });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, end);
