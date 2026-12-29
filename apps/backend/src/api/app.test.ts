import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { HEALTH_PATH } from '@office/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOST } from '../config.ts';
import { createApp } from './app.ts';

describe('API', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApp().listen(0, HOST);
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://${HOST}:${String(port)}`;
  });

  afterAll(async () => {
    server.close();
    await once(server, 'close');
  });

  it('is configured for loopback only', () => {
    expect(HOST).toBe('127.0.0.1');
  });

  it('reports its health without identifying the framework', async () => {
    const response = await fetch(baseUrl + HEALTH_PATH);
    expect(response.status).toBe(200);
    expect(response.headers.has('x-powered-by')).toBe(false);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('returns a JSON error for unknown routes', async () => {
    const response = await fetch(`${baseUrl}/api/unknown`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
  });
});
