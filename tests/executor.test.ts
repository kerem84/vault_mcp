import { describe, it, expect, beforeEach } from 'vitest';
import { execute } from '../src/executor.js';
import { MemoryVaultBackend } from '../src/vault/memory.js';

describe('execute', () => {
  let vault: MemoryVaultBackend;

  beforeEach(async () => {
    vault = new MemoryVaultBackend();
    await vault.set('TEST_KEY', 'secret-value-123', { name: 'TEST_KEY', type: 'api_key' });
    await vault.set('DB_URL', 'postgresql://user:p4ss@host:5432/db', { name: 'DB_URL', type: 'db_connection' });
  });

  it('should execute simple code and return stdout', async () => {
    const result = await execute(vault, {
      code: 'console.log("hello world");',
      secrets: [],
    });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe('hello world');
    expect(result.stderr).toBe('');
  });

  it('should inject secrets as env vars', async () => {
    const result = await execute(vault, {
      code: 'console.log(process.env.TEST_KEY ? "has key" : "no key");',
      secrets: ['TEST_KEY'],
    });
    expect(result.stdout.trim()).toBe('has key');
  });

  it('should sanitize secret values from stdout', async () => {
    const result = await execute(vault, {
      code: 'console.log("The key is: " + process.env.TEST_KEY);',
      secrets: ['TEST_KEY'],
    });
    expect(result.stdout).toContain('[REDACTED:TEST_KEY]');
    expect(result.stdout).not.toContain('secret-value-123');
  });

  it('should sanitize secret values from stderr', async () => {
    const result = await execute(vault, {
      code: 'console.error("Error with " + process.env.TEST_KEY);',
      secrets: ['TEST_KEY'],
    });
    expect(result.stderr).toContain('[REDACTED:TEST_KEY]');
    expect(result.stderr).not.toContain('secret-value-123');
  });

  it('should respect timeout', async () => {
    const result = await execute(vault, {
      code: 'setTimeout(() => {}, 60000);',
      secrets: [],
      timeout: 500,
    });
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain('timeout');
  }, 10000);

  it('should return syntax errors', async () => {
    const result = await execute(vault, {
      code: 'const x = {;',
      secrets: [],
    });
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain('SyntaxError');
  });

  it('should throw if requested secret does not exist', async () => {
    await expect(
      execute(vault, { code: 'console.log(1);', secrets: ['NONEXISTENT'] }),
    ).rejects.toThrow('Secret "NONEXISTENT" not found');
  });

  it('should reject code with blocked patterns', async () => {
    await expect(
      execute(vault, { code: 'require("child_process").exec("ls");', secrets: [] }),
    ).rejects.toThrow('child_process');
  });

  it('should not leak secrets via process.env dump', async () => {
    const result = await execute(vault, {
      code: 'console.log(Object.keys(process.env).join(","));',
      secrets: ['TEST_KEY'],
    });
    expect(result.stdout).not.toContain('DB_URL');
  });

  it('should include duration in result', async () => {
    const result = await execute(vault, {
      code: 'console.log("fast");',
      secrets: [],
    });
    expect(result.duration).toBeGreaterThanOrEqual(0);
    expect(result.duration).toBeLessThan(5000);
  });
});
