// Invented: ignores every request to end, also that of the processor limit,
// and waits. The minute is a safety net, as in `endless.ts`.
const signals = ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGXCPU', 'SIGALRM'] as const;
for (const signal of signals) process.on(signal, () => undefined);
setTimeout(() => undefined, 60_000);
