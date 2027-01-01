/** Loopback only: the API must not be reachable from the network. */
export const HOST = '127.0.0.1';

/** Must match the development proxy in apps/frontend/vite.config.ts. */
export const PORT = 3001;

/**
 * Pages that may use the API: the interface on its development and preview
 * ports. Must match apps/frontend/vite.config.ts.
 */
export const TRUSTED_ORIGINS: readonly string[] = [5173, 4173].flatMap(
  (port) => [`http://127.0.0.1:${port}`, `http://localhost:${port}`],
);
