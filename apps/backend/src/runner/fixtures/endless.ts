// Invented: never comes to an end by itself. The minute is only a safety net,
// in case somebody starts this file without the runner.
const end = Date.now() + 60_000;
while (Date.now() < end);
