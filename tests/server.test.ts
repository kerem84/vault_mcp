import { describe, it, expect, beforeEach } from 'vitest';
import { createToolHandlers } from '../src/server.js';
import { MemoryVaultBackend } from '../src/vault/memory.js';

describe('MCP tool handlers', () => {
  let vault: MemoryVaultBackend;
  let handlers: ReturnType<typeof createToolHandlers>;

  beforeEach(async () => {
    vault = new MemoryVaultBackend();
    await vault.set('TEST_KEY', 'secret-abc', { name: 'TEST_KEY', type: 'api_key', description: 'Test' });
    handlers = createToolHandlers(vault);
  });

  describe('vault_list_secrets', () => {
    it('should return secret metadata without values', async () => {
      const result = await handlers.listSecrets();
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('TEST_KEY');
      expect(result[0].type).toBe('api_key');
      expect(JSON.stringify(result)).not.toContain('secret-abc');
    });
  });

  describe('vault_secret_info', () => {
    it('should return single secret metadata', async () => {
      const result = await handlers.secretInfo('TEST_KEY');
      expect(result.name).toBe('TEST_KEY');
      expect(result.description).toBe('Test');
    });

    it('should throw for non-existent secret', async () => {
      await expect(handlers.secretInfo('NOPE')).rejects.toThrow();
    });
  });

  describe('vault_execute', () => {
    it('should execute code and return sanitized output', async () => {
      const result = await handlers.execute({
        code: 'console.log("value: " + process.env.TEST_KEY);',
        secrets: ['TEST_KEY'],
      });
      expect(result.stdout).toContain('[REDACTED:TEST_KEY]');
      expect(result.stdout).not.toContain('secret-abc');
      expect(result.exitCode).toBe(0);
    });

    it('should reject dangerous code', async () => {
      await expect(
        handlers.execute({
          code: 'require("child_process").exec("ls");',
          secrets: [],
        }),
      ).rejects.toThrow();
    });
  });

  describe('vault_health', () => {
    it('should return health status', async () => {
      const result = await handlers.health();
      expect(result.status).toBe('healthy');
      expect(result.secretCount).toBe(1);
    });
  });
});
