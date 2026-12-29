/**
 * Shared test harness.
 *
 * Each test file runs in its own process (node --test), so importing this
 * module gives every file an isolated JSON database (temp directory) and
 * its own HTTP server on an ephemeral port. Real data is never touched.
 */
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { after } from 'node:test';

// Must be set BEFORE importing anything that reads it (db.ts reads it at import time)
const dataDir = mkdtempSync(path.join(tmpdir(), 'encheres-test-'));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const { default: app } = await import('../server.ts');

const httpServer = app.listen(0);
await new Promise<void>(resolve => httpServer.once('listening', () => resolve()));
const port = (httpServer.address() as any).port;

export const baseUrl = `http://127.0.0.1:${port}`;

export type ApiResponse<T = any> = {
  status: number;
  body: T;
};

/** Thin fetch wrapper returning { status, body } with JSON parsed when possible. */
export async function api<T = any>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const response = await fetch(`${baseUrl}${endpoint}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const text = await response.text();
  let body: any = text;
  if (text) {
    try { body = JSON.parse(text); } catch { /* keep raw text */ }
  }
  return { status: response.status, body: body as T };
}

/** Convenience: POST JSON and assert nothing (many tests only care about side effects). */
export async function post(endpoint: string, body: unknown) {
  return api(endpoint, { method: 'POST', body: JSON.stringify(body) });
}

export async function put(endpoint: string, body: unknown) {
  return api(endpoint, { method: 'PUT', body: JSON.stringify(body) });
}

export async function patch(endpoint: string, body: unknown) {
  return api(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function del(endpoint: string) {
  return api(endpoint, { method: 'DELETE' });
}

after(() => {
  httpServer.close();
  rmSync(dataDir, { recursive: true, force: true });
});
