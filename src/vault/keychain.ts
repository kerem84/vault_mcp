import keytar from 'keytar';
import type { VaultBackend, SecretMeta } from '../types.js';

const META_ACCOUNT = '__vault_mcp_metadata__';

interface MetadataStore {
  secrets: Record<string, Omit<SecretMeta, 'name'>>;
}

export class KeychainVaultBackend implements VaultBackend {
  constructor(private service: string = 'vault-mcp') {}

  async get(name: string): Promise<string> {
    const value = await keytar.getPassword(this.service, name);
    if (value === null) throw new Error(`Secret "${name}" not found`);
    return value;
  }

  async set(
    name: string,
    value: string,
    meta: Omit<SecretMeta, 'createdAt' | 'updatedAt'>,
  ): Promise<void> {
    await keytar.setPassword(this.service, name, value);
    const store = await this.loadMetadata();
    const now = new Date().toISOString();
    const existing = store.secrets[name];
    store.secrets[name] = {
      type: meta.type,
      description: meta.description,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.saveMetadata(store);
  }

  async list(): Promise<SecretMeta[]> {
    const store = await this.loadMetadata();
    return Object.entries(store.secrets).map(([name, rest]) => ({ name, ...rest }));
  }

  async delete(name: string): Promise<void> {
    const deleted = await keytar.deletePassword(this.service, name);
    if (!deleted) throw new Error(`Secret "${name}" not found`);
    const store = await this.loadMetadata();
    delete store.secrets[name];
    await this.saveMetadata(store);
  }

  async has(name: string): Promise<boolean> {
    const value = await keytar.getPassword(this.service, name);
    return value !== null;
  }

  private async loadMetadata(): Promise<MetadataStore> {
    const raw = await keytar.getPassword(this.service, META_ACCOUNT);
    if (!raw) return { secrets: {} };
    return JSON.parse(raw) as MetadataStore;
  }

  private async saveMetadata(store: MetadataStore): Promise<void> {
    await keytar.setPassword(this.service, META_ACCOUNT, JSON.stringify(store));
  }
}
