import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { validateProxyTarget } from './src/lib/proxySecurity';
import {
  BACKEND_CONTRACT_AUDIT,
  MockCommandRuntime,
  SlidingWindowRateLimiter,
} from './src/lib/testCenterEngine';
import type { MediaKind, UserRole } from './src/lib/testCenterTypes';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ANDROID_ROOT = path.resolve(__dirname, 'android');

const app = express();
app.use(express.json({ limit: '64kb' }));

function walkDir(dir: string, base: string, out: { path: string; size: number; category: string }[]) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full, base, out);
    } else if (entry.isFile()) {
      const rel = path.relative(base, full).replace(/\\/g, '/');
      const stat = fs.statSync(full);
      const category = rel.includes('/test/')
        ? 'test'
        : rel.endsWith('.kt')
        ? 'kotlin'
        : rel.endsWith('.kts') || rel.endsWith('.properties') || rel.endsWith('.pro')
        ? 'gradle'
        : rel.endsWith('.xml')
        ? 'xml'
        : 'docs';
      out.push({ path: rel, size: stat.size, category });
    }
  }
}

app.get('/api/android/tree', (_req, res) => {
  const files: { path: string; size: number; category: string }[] = [];
  walkDir(ANDROID_ROOT, ANDROID_ROOT, files);
  files.sort((a, b) => a.path.localeCompare(b.path));
  res.json({ files });
});

app.get('/api/android/file', (req, res) => {
  const rel = typeof req.query.path === 'string' ? req.query.path : '';
  if (!rel || rel.includes('..') || path.isAbsolute(rel)) {
    res.status(400).json({ error: 'Invalid file path.' });
    return;
  }
  const resolved = path.resolve(ANDROID_ROOT, rel);
  if (!resolved.startsWith(ANDROID_ROOT + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const content = fs.readFileSync(resolved, 'utf8');
  res.json({ path: rel, content });
});

app.post('/api/proxy/request', async (req, res) => {
  const { baseUrl, token, method, path: endpointPath, allowLoopback } = req.body ?? {};
  if (typeof baseUrl !== 'string' || typeof endpointPath !== 'string' || (method !== 'GET' && method !== 'POST')) {
    res.status(400).json({ error: 'Invalid proxy request payload.' });
    return;
  }

  const target = validateProxyTarget(baseUrl, method, endpointPath, Boolean(allowLoopback));
  if (!target.ok || !target.url) {
    res.status(target.error?.includes('Disallowed') ? 403 : 400).json({ error: target.error || 'Invalid target.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (typeof token === 'string' && token.trim()) {
      headers.Authorization = `Bearer ${token.trim()}`;
    }
    const upstream = await fetch(target.url, {
      method,
      headers,
      redirect: 'error',
      signal: controller.signal,
    });
    const text = await upstream.text();
    if (text.length > 512 * 1024) {
      res.status(502).json({ error: 'Remote server response exceeded 512 KB safety cap.' });
      return;
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      res.status(upstream.ok ? 502 : upstream.status).json({
        error: `Remote server did not return JSON (HTTP ${upstream.status}).`,
      });
      return;
    }
    if (endpointPath.startsWith('/api/v1/whatsapp/qr')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
    }
    res.status(upstream.status).type('application/json').send(text);
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError'
      ? 'Connection timed out after 8 seconds.'
      : 'Unable to reach remote CUYARA server.';
    res.status(502).json({ error: msg });
  } finally {
    clearTimeout(timeout);
  }
});

// Safe server-side MOCK TEST harness (never contacts real WhatsApp or remote servers)
const testCenterRuntime = new MockCommandRuntime();
const testCenterIpLimiter = new SlidingWindowRateLimiter(30, 10_000);

app.get('/api/test-center/contract-audit', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    upstreamRepo: 'https://github.com/itsmecuya/cuyara',
    upstreamHasManagementApi: false,
    items: BACKEND_CONTRACT_AUDIT,
    checkedAt: new Date().toISOString(),
  });
});

app.post('/api/test-center/mock-command', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const clientKey = req.ip || 'local';
  if (!testCenterIpLimiter.allow(clientKey)) {
    res.status(429).json({ error: 'Rate limit exceeded (max 30 mock requests per 10 seconds).' });
    return;
  }

  const body = req.body ?? {};
  const rawInput = typeof body.rawInput === 'string' ? body.rawInput.slice(0, 256) : '';
  if (!rawInput.trim()) {
    res.status(400).json({ error: 'rawInput is required and must be a non-empty string.' });
    return;
  }

  const role: UserRole =
    body.role === 'owner' || body.role === 'admin' ? body.role : 'user';
  const senderId =
    typeof body.senderId === 'string' && body.senderId.trim()
      ? body.senderId.trim().slice(0, 64)
      : `preview-${clientKey}`;
  const messageId =
    typeof body.messageId === 'string' && body.messageId.trim()
      ? body.messageId.trim().slice(0, 80)
      : undefined;
  const prefix =
    typeof body.prefix === 'string' && body.prefix.trim().length <= 3
      ? body.prefix.trim()
      : '.';
  const simulateMedia: MediaKind =
    body.simulateMedia === 'image' || body.simulateMedia === 'sticker' || body.simulateMedia === 'document'
      ? body.simulateMedia
      : 'none';

  const pluginStates: Record<string, boolean> = {};
  if (body.pluginStates && typeof body.pluginStates === 'object' && !Array.isArray(body.pluginStates)) {
    for (const [k, v] of Object.entries(body.pluginStates).slice(0, 100)) {
      if (typeof v === 'boolean' && /^[A-Za-z0-9._-]+$/.test(k)) {
        pluginStates[k] = v;
      }
    }
  }

  const result = await testCenterRuntime.execute(
    {
      rawInput,
      role,
      senderId,
      messageId,
      prefix,
      botOnline: body.botOnline !== false,
      waConnected: body.waConnected !== false,
      pluginStates,
      simulateTimeout: Boolean(body.simulateTimeout),
      simulateHandlerError: Boolean(body.simulateHandlerError),
      simulateMedia,
    },
    'MOCK TEST'
  );

  res.status(result.outcome === 'rate_limited' ? 429 : 200).json(result);
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`CUYARA Bot Manager listening on http://localhost:${port}`);
  });
}

start();
