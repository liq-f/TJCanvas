import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DATA_DIR = path.join(os.homedir(), '.tjcanvas');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const CACHE_DIR = path.join(DATA_DIR, 'cache');

fs.mkdirSync(CACHE_DIR, { recursive: true });

const DEFAULTS = {
  mode: 'none', // none | token | cookie | demo
  token: '',
  cookies: null, // playwright storageState
  csrf: '',
  user: null,
  // 教务处会话（1.tongji.edu.cn 的 sessionid + cookie），单独存，登出 Canvas 不影响
  jw: { token: '', cookie: '', savedAt: 0 },
  settings: {
    theme: 'auto',
    palette: 'tongji',
    ddlHorizonDays: 21,
    hideCompleted: true,
    gpaScale: '5.0',
    notifications: true,
    replayUrl:
      'https://look.tongji.edu.cn/education/?tenant_code=222#/home?menu_code=C-wdkc,-1',
  },
};

let state = null;

function read() {
  if (state) return state;
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    state = {
      ...DEFAULTS,
      ...raw,
      jw: { ...DEFAULTS.jw, ...(raw.jw || {}) },
      settings: { ...DEFAULTS.settings, ...(raw.settings || {}) },
    };
  } catch {
    state = structuredClone(DEFAULTS);
  }
  return state;
}

export function getConfig() {
  return read();
}

export function saveConfig(patch) {
  const next = { ...read(), ...patch };
  if (patch && patch.settings) {
    next.settings = { ...read().settings, ...patch.settings };
  }
  state = next;
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function clearAuth() {
  return saveConfig({
    mode: 'none',
    token: '',
    cookies: null,
    csrf: '',
    user: null,
  });
}

export function publicConfig() {
  const c = read();
  return {
    mode: c.mode,
    user: c.user,
    hasToken: Boolean(c.token),
    settings: c.settings,
    dataDir: DATA_DIR,
  };
}

/* ------------------------------ tiny disk cache ----------------------------- */

const memCache = new Map();

export function cacheGet(key, ttlMs = 60_000) {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  return undefined;
}

export function cacheSet(key, v) {
  memCache.set(key, { t: Date.now(), v });
  return v;
}

export function cacheClear(prefix = '') {
  for (const k of [...memCache.keys()]) {
    if (k.startsWith(prefix)) memCache.delete(k);
  }
}

export const paths = { DATA_DIR, CONFIG_FILE, CACHE_DIR };
