import { readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { ManifestConfig, SecretEntry } from './types.js';

const MANIFEST_FILE = 'vault-mcp.json';

export async function readManifest(dir: string): Promise<ManifestConfig> {
  const path = join(dir, MANIFEST_FILE);
  try {
    await access(path);
  } catch {
    throw new Error(`vault-mcp.json not found in ${dir}`);
  }
  const content = await readFile(path, 'utf-8');
  return JSON.parse(content) as ManifestConfig;
}

export async function writeManifest(dir: string, config: ManifestConfig): Promise<void> {
  const path = join(dir, MANIFEST_FILE);
  await writeFile(path, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

export async function addSecretToManifest(dir: string, entry: SecretEntry): Promise<void> {
  const config = await readManifest(dir);
  const exists = config.secrets.some(s => s.name === entry.name);
  if (!exists) {
    config.secrets.push(entry);
    await writeManifest(dir, config);
  }
}

export async function removeSecretFromManifest(dir: string, name: string): Promise<void> {
  const config = await readManifest(dir);
  config.secrets = config.secrets.filter(s => s.name !== name);
  await writeManifest(dir, config);
}

export function createDefaultManifest(backend: 'keychain' | 'encrypted-file'): ManifestConfig {
  return {
    version: '1.0',
    secrets: [],
    backend,
    execution: {
      defaultTimeout: 30000,
      allowedModules: [],
    },
  };
}
