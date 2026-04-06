import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryVaultBackend } from '../src/vault/memory.js';
import { createToolHandlers } from '../src/server.js';

describe('Integration: Full MCP flow', () => {
  let vault: MemoryVaultBackend;
  let tools: ReturnType<typeof createToolHandlers>;

  beforeEach(async () => {
    vault = new MemoryVaultBackend();
    await vault.set('STRIPE_KEY', 'sk-live-realkey123', {
      name: 'STRIPE_KEY',
      type: 'api_key',
      description: 'Stripe secret key',
    });
    await vault.set('DB_URL', 'postgresql://admin:supersecret@db.example.com:5432/prod', {
      name: 'DB_URL',
      type: 'db_connection',
      description: 'Production database',
    });
    tools = createToolHandlers(vault);
  });

  it('should list secrets without values', async () => {
    const secrets = await tools.listSecrets();
    expect(secrets).toHaveLength(2);
    const json = JSON.stringify(secrets);
    expect(json).not.toContain('sk-live-realkey123');
    expect(json).not.toContain('supersecret');
  });

  it('should execute code that uses secrets without leaking values', async () => {
    const result = await tools.execute({
      code: `
        const key = process.env.STRIPE_KEY;
        console.log("Key starts with:", key.substring(0, 3));
        console.log("Full key:", key);
      `,
      secrets: ['STRIPE_KEY'],
    });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Key starts with: sk-');
    expect(result.stdout).toContain('[REDACTED:STRIPE_KEY]');
    expect(result.stdout).not.toContain('sk-live-realkey123');
  });

  it('should sanitize db connection password from output', async () => {
    const result = await tools.execute({
      code: `
        const url = process.env.DB_URL;
        console.log("Connecting to:", url);
      `,
      secrets: ['DB_URL'],
    });
    expect(result.stdout).not.toContain('supersecret');
    expect(result.stdout).toContain('[REDACTED:DB_URL]');
  });

  it('should not allow code to dump entire process.env', async () => {
    await expect(
      tools.execute({
        code: 'console.log(JSON.stringify(process.env));',
        secrets: ['STRIPE_KEY'],
      }),
    ).rejects.toThrow('process.env');
  });

  it('should not inject unrequested secrets', async () => {
    const result = await tools.execute({
      code: `
        console.log("has STRIPE:", !!process.env.STRIPE_KEY);
        console.log("has DB:", !!process.env.DB_URL);
      `,
      secrets: ['STRIPE_KEY'],
    });
    expect(result.stdout).toContain('has STRIPE: true');
    expect(result.stdout).toContain('has DB: false');
  });

  it('should provide health status', async () => {
    const health = await tools.health();
    expect(health.status).toBe('healthy');
    expect(health.secretCount).toBe(2);
  });
});
