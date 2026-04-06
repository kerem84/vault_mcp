import { Command } from 'commander';
import { readManifest } from '../manifest.js';
import { createBackend } from '../vault/factory.js';
import { startServer } from '../server.js';

export const serveCommand = new Command('serve')
  .description('Start MCP server (stdio mode)')
  .action(async () => {
    const cwd = process.cwd();
    const manifest = await readManifest(cwd);
    const vault = createBackend(manifest, cwd);
    await startServer(vault);
  });
