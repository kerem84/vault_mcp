import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EncryptedFileVaultBackend } from '../../src/vault/encrypted-file.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('EncryptedFileVaultBackend', () => {
  let dir: string;
  let vault: EncryptedFileVaultBackend;
  const masterKey = 'test-master-key-32chars-exactly!';

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'vault-mcp-enc-'));
    vault = new EncryptedFileVaultBackend(dir, masterKey);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('should store and retrieve a secret', async () => {
    await vault.set('ENC_KEY', 'encrypted-val', { name: 'ENC_KEY', type: 'api_key' });
    const value = await vault.get('ENC_KEY');
    expect(value).toBe('encrypted-val');
  });

  it('should persist across instances', async () => {
    await vault.set('PERSIST', 'pval', { name: 'PERSIST', type: 'token' });
    const vault2 = new EncryptedFileVaultBackend(dir, masterKey);
    const value = await vault2.get('PERSIST');
    expect(value).toBe('pval');
  });

  it('should fail with wrong master key', async () => {
    await vault.set('WRONG', 'wval', { name: 'WRONG', type: 'password' });
    const vault2 = new EncryptedFileVaultBackend(dir, 'wrong-key-32chars-exactly!!!!!!!');
    await expect(vault2.get('WRONG')).rejects.toThrow();
  });

  it('should list secrets without values', async () => {
    await vault.set('A', 'va', { name: 'A', type: 'api_key' });
    await vault.set('B', 'vb', { name: 'B', type: 'token' });
    const list = await vault.list();
    expect(list).toHaveLength(2);
    expect(JSON.stringify(list)).not.toContain('va');
    expect(JSON.stringify(list)).not.toContain('vb');
  });

  it('should delete a secret', async () => {
    await vault.set('DEL', 'dv', { name: 'DEL', type: 'custom' });
    await vault.delete('DEL');
    expect(await vault.has('DEL')).toBe(false);
  });
});
