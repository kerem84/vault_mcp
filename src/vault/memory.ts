import type { VaultBackend, SecretMeta } from '../types.js';

interface StoredSecret {
  value: string;
  meta: SecretMeta;
}

export class MemoryVaultBackend implements VaultBackend {
  private secrets = new Map<string, StoredSecret>();

  async get(name: string): Promise<string> {
    const entry = this.secrets.get(name);
    if (!entry) throw new Error(`Secret "${name}" not found`);
    return entry.value;
  }

  async set(
    name: string,
    value: string,
    meta: Omit<SecretMeta, 'createdAt' | 'updatedAt'>,
  ): Promise<void> {
    const now = new Date().toISOString();
    const existing = this.secrets.get(name);
    this.secrets.set(name, {
      value,
      meta: {
        ...meta,
        createdAt: existing?.meta.createdAt ?? now,
        updatedAt: now,
      },
    });
  }

  async list(): Promise<SecretMeta[]> {
    return Array.from(this.secrets.values()).map(s => ({ ...s.meta }));
  }

  async delete(name: string): Promise<void> {
    if (!this.secrets.has(name)) throw new Error(`Secret "${name}" not found`);
    this.secrets.delete(name);
  }

  async has(name: string): Promise<boolean> {
    return this.secrets.has(name);
  }
}
