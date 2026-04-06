import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import type { VaultBackend, SecretMeta, ExecuteResult } from './types.js';
import { execute } from './executor.js';

export function createToolHandlers(vault: VaultBackend) {
  return {
    async listSecrets(): Promise<SecretMeta[]> {
      return vault.list();
    },

    async secretInfo(name: string): Promise<SecretMeta> {
      const list = await vault.list();
      const found = list.find(s => s.name === name);
      if (!found) throw new Error(`Secret "${name}" not found`);
      return found;
    },

    async execute(options: { code: string; secrets: string[]; timeout?: number }): Promise<ExecuteResult> {
      return execute(vault, options);
    },

    async health(): Promise<{ status: string; backend: string; secretCount: number; version: string }> {
      const secrets = await vault.list();
      return {
        status: 'healthy',
        backend: vault.constructor.name,
        secretCount: secrets.length,
        version: '0.1.0',
      };
    },
  };
}

function log(msg: string): void {
  const ts = new Date().toISOString().slice(11, 19);
  process.stderr.write(`[vault-mcp ${ts}] ${msg}\n`);
}

export async function startServer(vault: VaultBackend): Promise<void> {
  const secrets = await vault.list();
  log(`Starting MCP server...`);
  log(`Backend: ${vault.constructor.name}`);
  log(`Secrets loaded: ${secrets.length} (${secrets.map(s => s.name).join(', ') || 'none'})`);

  const server = new McpServer({
    name: '@intellica/vault-mcp',
    version: '0.1.0',
  });

  const handlers = createToolHandlers(vault);

  server.tool(
    'vault_list_secrets',
    'List available secrets (metadata only, never values)',
    {},
    async () => {
      log('Tool called: vault_list_secrets');
      const secrets = await handlers.listSecrets();
      log(`  Listed ${secrets.length} secrets`);
      return { content: [{ type: 'text' as const, text: JSON.stringify(secrets, null, 2) }] };
    },
  );

  server.tool(
    'vault_secret_info',
    'Get metadata for a single secret (never the value)',
    { name: z.string().describe('Secret name') },
    async ({ name }) => {
      log(`Tool called: vault_secret_info("${name}")`);
      const info = await handlers.secretInfo(name);
      return { content: [{ type: 'text' as const, text: JSON.stringify(info, null, 2) }] };
    },
  );

  server.tool(
    'vault_execute',
    'Execute Node.js code in an isolated process with secrets injected as env vars. Output is sanitized -- secret values are replaced with [REDACTED]. The LLM never sees actual secret values.',
    {
      code: z.string().describe('Node.js code to execute'),
      secrets: z.array(z.string()).describe('Secret names to inject as environment variables'),
      timeout: z.number().optional().describe('Max execution time in ms (default: 30000)'),
    },
    async ({ code, secrets, timeout }) => {
      log(`Tool called: vault_execute (secrets: [${secrets.join(', ')}], code: ${code.length} chars)`);
      const result = await handlers.execute({ code, secrets, timeout });
      log(`  Execution done: exitCode=${result.exitCode}, duration=${result.duration}ms`);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'vault_remove_secret',
    'Remove a secret from the vault',
    { name: z.string().describe('Secret name to remove') },
    async ({ name }) => {
      log(`Tool called: vault_remove_secret("${name}")`);
      await vault.delete(name);
      log(`  Secret "${name}" removed`);
      return { content: [{ type: 'text' as const, text: `Secret "${name}" removed.` }] };
    },
  );

  server.tool(
    'vault_health',
    'Check vault and server health status',
    {},
    async () => {
      log('Tool called: vault_health');
      const health = await handlers.health();
      return { content: [{ type: 'text' as const, text: JSON.stringify(health, null, 2) }] };
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  log('MCP server connected via stdio. Waiting for tool calls...');
}
