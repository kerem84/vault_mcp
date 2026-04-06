import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readManifest, writeManifest, addSecretToManifest, removeSecretFromManifest } from '../src/manifest.js';
import { writeFile, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('manifest', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'vault-mcp-test-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('should read a valid manifest', async () => {
    const manifest = {
      version: '1.0',
      secrets: [{ name: 'KEY', type: 'api_key', required: true }],
      backend: 'keychain',
      execution: { defaultTimeout: 30000, allowedModules: [] },
    };
    await writeFile(join(dir, 'vault-mcp.json'), JSON.stringify(manifest));
    const result = await readManifest(dir);
    expect(result.secrets).toHaveLength(1);
    expect(result.secrets[0].name).toBe('KEY');
  });

  it('should throw if manifest does not exist', async () => {
    await expect(readManifest(dir)).rejects.toThrow('vault-mcp.json not found');
  });

  it('should write a manifest', async () => {
    const manifest = {
      version: '1.0',
      secrets: [],
      backend: 'keychain' as const,
      execution: { defaultTimeout: 30000, allowedModules: [] },
    };
    await writeManifest(dir, manifest);
    const result = await readManifest(dir);
    expect(result.version).toBe('1.0');
  });

  it('should add a secret entry to manifest', async () => {
    const manifest = {
      version: '1.0',
      secrets: [],
      backend: 'keychain' as const,
      execution: { defaultTimeout: 30000, allowedModules: [] },
    };
    await writeManifest(dir, manifest);
    await addSecretToManifest(dir, { name: 'NEW', type: 'token', required: true });
    const result = await readManifest(dir);
    expect(result.secrets).toHaveLength(1);
    expect(result.secrets[0].name).toBe('NEW');
  });

  it('should not duplicate secret entries', async () => {
    const manifest = {
      version: '1.0',
      secrets: [{ name: 'X', type: 'api_key' as const, required: true }],
      backend: 'keychain' as const,
      execution: { defaultTimeout: 30000, allowedModules: [] },
    };
    await writeManifest(dir, manifest);
    await addSecretToManifest(dir, { name: 'X', type: 'api_key', required: true });
    const result = await readManifest(dir);
    expect(result.secrets).toHaveLength(1);
  });

  it('should remove a secret entry from manifest', async () => {
    const manifest = {
      version: '1.0',
      secrets: [{ name: 'A', type: 'api_key' as const, required: true }],
      backend: 'keychain' as const,
      execution: { defaultTimeout: 30000, allowedModules: [] },
    };
    await writeManifest(dir, manifest);
    await removeSecretFromManifest(dir, 'A');
    const result = await readManifest(dir);
    expect(result.secrets).toHaveLength(0);
  });
});
