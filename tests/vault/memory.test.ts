import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryVaultBackend } from '../../src/vault/memory.js';

describe('MemoryVaultBackend', () => {
  let vault: MemoryVaultBackend;

  beforeEach(() => {
    vault = new MemoryVaultBackend();
  });

  it('should store and retrieve a secret', async () => {
    await vault.set('API_KEY', 'sk-123', { name: 'API_KEY', type: 'api_key' });
    const value = await vault.get('API_KEY');
    expect(value).toBe('sk-123');
  });

  it('should throw when getting a non-existent secret', async () => {
    await expect(vault.get('MISSING')).rejects.toThrow('Secret "MISSING" not found');
  });

  it('should check existence with has()', async () => {
    expect(await vault.has('API_KEY')).toBe(false);
    await vault.set('API_KEY', 'sk-123', { name: 'API_KEY', type: 'api_key' });
    expect(await vault.has('API_KEY')).toBe(true);
  });

  it('should list secrets with metadata (no values)', async () => {
    await vault.set('A', 'val-a', { name: 'A', type: 'api_key', description: 'Key A' });
    await vault.set('B', 'val-b', { name: 'B', type: 'token' });
    const list = await vault.list();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ name: 'A', type: 'api_key', description: 'Key A' });
    expect(list[0]).toHaveProperty('createdAt');
    expect(JSON.stringify(list)).not.toContain('val-a');
    expect(JSON.stringify(list)).not.toContain('val-b');
  });

  it('should delete a secret', async () => {
    await vault.set('X', 'val-x', { name: 'X', type: 'password' });
    await vault.delete('X');
    expect(await vault.has('X')).toBe(false);
  });

  it('should throw when deleting non-existent secret', async () => {
    await expect(vault.delete('MISSING')).rejects.toThrow('Secret "MISSING" not found');
  });

  it('should update existing secret value and updatedAt', async () => {
    await vault.set('K', 'v1', { name: 'K', type: 'api_key' });
    const before = (await vault.list()).find(s => s.name === 'K')!;
    await new Promise(r => setTimeout(r, 10));
    await vault.set('K', 'v2', { name: 'K', type: 'api_key' });
    const after = (await vault.list()).find(s => s.name === 'K')!;
    expect(await vault.get('K')).toBe('v2');
    expect(after.updatedAt).not.toBe(before.updatedAt);
  });
});
