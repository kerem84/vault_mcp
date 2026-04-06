import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import type { VaultBackend, SecretMeta } from '../types.js';

interface VaultData {
  secrets: Record<string, { value: string; meta: Omit<SecretMeta, 'name'> }>;
}

const VAULT_DIR = '.vault-mcp';
const VAULT_FILE = 'vault.enc';
const ALGORITHM = 'aes-256-gcm';

export class EncryptedFileVaultBackend implements VaultBackend {
  private vaultPath: string;

  constructor(
    private dir: string,
    private masterKey: string,
  ) {
    this.vaultPath = join(dir, VAULT_DIR, VAULT_FILE);
  }

  async get(name: string): Promise<string> {
    const data = await this.load();
    const entry = data.secrets[name];
    if (!entry) throw new Error(`Secret "${name}" not found`);
    return entry.value;
  }

  async set(name: string, value: string, meta: Omit<SecretMeta, 'createdAt' | 'updatedAt'>): Promise<void> {
    const data = await this.load();
    const now = new Date().toISOString();
    const existing = data.secrets[name];
    data.secrets[name] = {
      value,
      meta: {
        type: meta.type,
        description: meta.description,
        createdAt: existing?.meta.createdAt ?? now,
        updatedAt: now,
      },
    };
    await this.save(data);
  }

  async list(): Promise<SecretMeta[]> {
    const data = await this.load();
    return Object.entries(data.secrets).map(([name, entry]) => ({
      name,
      ...entry.meta,
    }));
  }

  async delete(name: string): Promise<void> {
    const data = await this.load();
    if (!data.secrets[name]) throw new Error(`Secret "${name}" not found`);
    delete data.secrets[name];
    await this.save(data);
  }

  async has(name: string): Promise<boolean> {
    const data = await this.load();
    return name in data.secrets;
  }

  private deriveKey(): Buffer {
    return scryptSync(this.masterKey, 'vault-mcp-salt', 32);
  }

  private encrypt(plaintext: string): Buffer {
    const key = this.deriveKey();
    const iv = randomBytes(16);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf-8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return Buffer.concat([iv, authTag, encrypted]);
  }

  private decrypt(data: Buffer): string {
    const key = this.deriveKey();
    const iv = data.subarray(0, 16);
    const authTag = data.subarray(16, 32);
    const encrypted = data.subarray(32);
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    return decipher.update(encrypted) + decipher.final('utf-8');
  }

  private async load(): Promise<VaultData> {
    try {
      await access(this.vaultPath);
    } catch {
      return { secrets: {} };
    }
    const raw = await readFile(this.vaultPath);
    const json = this.decrypt(raw);
    return JSON.parse(json) as VaultData;
  }

  private async save(data: VaultData): Promise<void> {
    const dirPath = join(this.dir, VAULT_DIR);
    await mkdir(dirPath, { recursive: true });
    const json = JSON.stringify(data);
    const encrypted = this.encrypt(json);
    await writeFile(this.vaultPath, encrypted);
  }
}
