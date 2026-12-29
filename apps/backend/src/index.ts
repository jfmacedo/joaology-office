import { createApp } from './api/app.ts';
import { HOST, PORT } from './config.ts';

const server = createApp().listen(PORT, HOST, (error) => {
  if (error) {
    console.error(`Backend could not start: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Backend listening on http://${HOST}:${String(PORT)}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close();
    server.closeAllConnections();
  });
}
