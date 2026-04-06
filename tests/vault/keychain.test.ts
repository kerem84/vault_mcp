import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { KeychainVaultBackend } from '../../src/vault/keychain.js';

const SERVICE = 'vault-mcp-test';

describe('KeychainVaultBackend', () => {
  let vault: KeychainVaultBackend;

  beforeEach(() => {
    vault = new KeychainVaultBackend(SERVICE);
  });

  afterEach(async () => {
    const list = await vault.list();
    for (const s of list) {
      await vault.delete(s.name).catch(() => {});
    }
  });

  it('should store and retrieve a secret from OS keychain', async () => {
    await vault.set('KC_TEST', 'kc-value', { name: 'KC_TEST', type: 'api_key' });
    const value = await vault.get('KC_TEST');
    expect(value).toBe('kc-value');
  });

  it('should list stored secrets with metadata', async () => {
    await vault.set('KC_A', 'val-a', { name: 'KC_A', type: 'token', description: 'Token A' });
    const list = await vault.list();
    const found = list.find(s => s.name === 'KC_A');
    expect(found).toBeDefined();
    expect(found!.type).toBe('token');
    expect(JSON.stringify(list)).not.toContain('val-a');
  });

  it('should delete a secret', async () => {
    await vault.set('KC_DEL', 'val', { name: 'KC_DEL', type: 'password' });
    await vault.delete('KC_DEL');
    expect(await vault.has('KC_DEL')).toBe(false);
  });

  it('should check existence with has()', async () => {
    expect(await vault.has('KC_NONE')).toBe(false);
    await vault.set('KC_NONE', 'x', { name: 'KC_NONE', type: 'custom' });
    expect(await vault.has('KC_NONE')).toBe(true);
  });
});
