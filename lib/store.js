import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Tiny file-backed user store.
 * Users are kept in memory and mirrored to a JSON file when a path is given.
 * Writes are serialized so concurrent registrations cannot interleave.
 */
export class UserStore {
  constructor({ file = null } = {}) {
    this.file = file;
    this.users = new Map(); // email -> user record
    this.ready = this.#load();
    this.writeQueue = Promise.resolve();
  }

  async #load() {
    if (!this.file) return;
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const user of parsed) {
          if (user && typeof user.email === 'string') {
            this.users.set(user.email, user);
          }
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }

  async #persist() {
    if (!this.file) return;
    const snapshot = JSON.stringify([...this.users.values()], null, 2);
    const tmp = `${this.file}.${process.pid}.tmp`;
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(tmp, snapshot, 'utf8');
    await fs.rename(tmp, this.file);
  }

  async findByEmail(email) {
    await this.ready;
    return this.users.get(String(email).toLowerCase()) ?? null;
  }

  /**
   * Create a user. Returns { created: true, user } or { created: false } on duplicate email.
   */
  async create({ name, email, passwordHash }) {
    await this.ready;
    const normalized = String(email).toLowerCase();
    const task = this.writeQueue.then(async () => {
      if (this.users.has(normalized)) return { created: false };
      const user = {
        id: crypto.randomUUID(),
        name,
        email: normalized,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      this.users.set(normalized, user);
      await this.#persist();
      return { created: true, user };
    });
    this.writeQueue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  async count() {
    await this.ready;
    return this.users.size;
  }
}
