import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';

export const WORK_ROOT = path.join(os.tmpdir(), 'flipkit-jobs');

export function execFileAsync(bin, args, { timeoutMs = 45000, cwd, isolateNetwork = false, env } = {}) {
  const useNetNs = isolateNetwork && process.platform === 'linux' && process.env.ISOLATE_NET !== '0';
  const execBin = useNetNs ? 'unshare' : bin;
  const execArgs = useNetNs ? ['-rn', '--', bin, ...args] : args;
  const mergedEnv = env ? { ...process.env, ...env } : process.env;

  return new Promise((resolve, reject) => {
    execFile(
      execBin,
      execArgs,
      { timeout: timeoutMs, cwd, env: mergedEnv, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          const msg = (stderr || stdout || err.message || 'Subprocess failed').trim();
          const e = new Error(msg.length > 500 ? msg.slice(-500) : msg);
          e.code = err.code;
          e.killed = err.killed;
          return reject(e);
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

export class JobManager {
  constructor({ maxHeavyConcurrency = 2, ttlMs = 15 * 60 * 1000 } = {}) {
    this.maxHeavy = maxHeavyConcurrency;
    this.activeHeavy = 0;
    this.waiters = [];
    this.ttlMs = ttlMs;
    this.jobs = new Map();
    fs.mkdirSync(WORK_ROOT, { recursive: true });
    this.reapTimer = setInterval(() => {
      this.reapExpired().catch(() => {});
    }, 5 * 60 * 1000);
    this.reapTimer.unref();
  }

  async runHeavy(fn) {
    if (this.activeHeavy >= this.maxHeavy) {
      await new Promise((resolve) => this.waiters.push(resolve));
    }
    this.activeHeavy += 1;
    try {
      return await fn();
    } finally {
      this.activeHeavy -= 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }

  async createWorkDir() {
    const id = crypto.randomUUID();
    const dir = path.join(WORK_ROOT, id);
    await fsp.mkdir(dir, { recursive: true });
    return { id, dir };
  }

  registerResult({ dir, outputPath, downloadName, mime }) {
    const token = crypto.randomUUID();
    this.jobs.set(token, {
      dir,
      outputPath,
      downloadName,
      mime,
      expiresAt: Date.now() + this.ttlMs,
    });
    return token;
  }

  getResult(token) {
    const item = this.jobs.get(token);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.deleteResult(token).catch(() => {});
      return null;
    }
    return item;
  }

  async deleteResult(token) {
    const item = this.jobs.get(token);
    if (!item) return false;
    this.jobs.delete(token);
    await fsp.rm(item.dir, { recursive: true, force: true });
    return true;
  }

  async cleanupDir(dir) {
    if (dir) await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }

  async reapExpired() {
    const now = Date.now();
    for (const [token, item] of this.jobs.entries()) {
      if (now > item.expiresAt) {
        this.jobs.delete(token);
        await fsp.rm(item.dir, { recursive: true, force: true }).catch(() => {});
      }
    }
    // Sweep orphaned dirs older than ttlMs
    const entries = await fsp.readdir(WORK_ROOT, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const p = path.join(WORK_ROOT, entry.name);
      const stat = await fsp.stat(p).catch(() => null);
      if (stat && now - stat.mtimeMs > this.ttlMs) {
        await fsp.rm(p, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  stop() {
    clearInterval(this.reapTimer);
  }
}
