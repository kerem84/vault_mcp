import { Command } from 'commander';
import { readManifest } from '../manifest.js';
import { createBackend } from '../vault/factory.js';

export const listCommand = new Command('list')
  .description('List all secrets (names and types only)')
  .action(async () => {
    const cwd = process.cwd();
    const manifest = await readManifest(cwd);
    const vault = createBackend(manifest, cwd);
    const secrets = await vault.list();
    if (secrets.length === 0) {
      console.log('No secrets configured.');
      return;
    }
    console.log('Secrets:\n');
    for (const s of secrets) {
      const desc = s.description ? ` — ${s.description}` : '';
      console.log(`  ${s.name} (${s.type})${desc}`);
    }
  });
