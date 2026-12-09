import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SEED_DATA } from './domain.js';
import { migrateState } from './stage2.js';

/**
 * StorageRepository interface implemented by JsonStore.
 * A future PostgreSQL + S3/GCS adapter can implement these exact methods
 * without changing domain or HTTP route logic.
 */
export class JsonStore {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.storeFile = path.join(this.dataDir, 'store.json');
    this.lkgFile = path.join(this.dataDir, 'store.lkg.json');
    this.uploadsDir = path.join(this.dataDir, 'uploads');
    this.state = null;
    this._writeQueue = Promise.resolve();
    this.recoveredFromCorrupt = false;
  }

  async init() {
    await fs.mkdir(this.dataDir, { recursive: true });
    await fs.mkdir(this.uploadsDir, { recursive: true });

    let exists = true;
    try {
      await fs.access(this.storeFile);
    } catch {
      exists = false;
    }

    if (!exists) {
      this.state = migrateState(DEFAULT_SEED_DATA());
      await this.save();
      await this.createLkgBackup();
      return this.state;
    }

    try {
      const raw = await fs.readFile(this.storeFile, 'utf8');
      const parsed = JSON.parse(raw);
      const prevVersion = parsed?.meta?.schemaVersion || 1;
      if (prevVersion < 3) {
        await this.createLkgBackup(raw);
      }
      this.state = migrateState(parsed);
      if (prevVersion < 3) {
        await this.save();
      }
      return this.state;
    } catch (err) {
      // Corruption detected: quarantine corrupt file and recover from last-known-good
      const corruptPath = path.join(this.dataDir, `store.corrupt.${Date.now()}.json`);
      await fs.copyFile(this.storeFile, corruptPath).catch(() => {});
      try {
        const lkgRaw = await fs.readFile(this.lkgFile, 'utf8');
        this.state = migrateState(JSON.parse(lkgRaw));
        this.recoveredFromCorrupt = true;
        await this.save();
        return this.state;
      } catch {
        throw new Error(`Store file corrupted (${err.message}) and no valid last-known-good backup found.`);
      }
    }
  }

  getState() {
    return this.state;
  }

  async createLkgBackup(rawOverride = null) {
    const content = rawOverride ?? JSON.stringify(this.state, null, 2);
    const tmp = `${this.lkgFile}.tmp`;
    await fs.writeFile(tmp, content, 'utf8');
    await fs.rename(tmp, this.lkgFile);
  }

  async setState(nextState) {
    await this.createLkgBackup().catch(() => {});
    this.state = migrateState(nextState);
    await this.save();
    return this.state;
  }

  async resetToDemo({ preserveAuth = false } = {}) {
    await this.createLkgBackup().catch(() => {});
    const prevUsers = preserveAuth ? (this.state?.users || []) : [];
    const prevSessions = preserveAuth ? (this.state?.sessions || []) : [];
    const prevInvites = preserveAuth ? (this.state?.invites || []) : [];
    const prevResets = preserveAuth ? (this.state?.passwordResets || []) : [];
    const prevAudit = preserveAuth ? (this.state?.auditLog || []) : [];

    this.state = migrateState(DEFAULT_SEED_DATA());
    if (preserveAuth) {
      this.state.users = prevUsers;
      this.state.sessions = prevSessions;
      this.state.invites = prevInvites;
      this.state.passwordResets = prevResets;
      this.state.auditLog = prevAudit;
    }
    await this.save();
    return this.state;
  }

  async save() {
    const payload = JSON.stringify(this.state, null, 2);
    this._writeQueue = this._writeQueue.then(async () => {
      const tmp = `${this.storeFile}.tmp`;
      await fs.writeFile(tmp, payload, 'utf8');
      await fs.rename(tmp, this.storeFile);
    });
    return this._writeQueue;
  }

  async isWritable() {
    try {
      await fs.access(this.dataDir, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  async saveUploadFile(storedName, buffer) {
    const safeBase = path.basename(storedName);
    const target = path.resolve(this.uploadsDir, safeBase);
    if (!target.startsWith(this.uploadsDir + path.sep)) {
      throw new Error('Invalid upload path');
    }
    await fs.writeFile(target, buffer);
    return target;
  }

  resolveUploadPath(storedName) {
    if (!storedName || storedName.includes('\0')) return null;
    const safeBase = path.basename(storedName);
    if (safeBase !== storedName) return null;
    const target = path.resolve(this.uploadsDir, safeBase);
    if (!target.startsWith(this.uploadsDir + path.sep)) return null;
    return target;
  }

  async deleteUploadFile(storedName) {
    const target = this.resolveUploadPath(storedName);
    if (!target) return;
    await fs.unlink(target).catch(() => {});
  }
}
