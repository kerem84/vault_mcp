import { Command } from 'commander';
import { readManifest, removeSecretFromManifest } from '../manifest.js';
import { createBackend } from '../vault/factory.js';

export const removeCommand = new Command('remove')
  .description('Remove a secret from the vault')
  .argument('<name>', 'Secret name')
  .action(async (name: string) => {
    const cwd = process.cwd();
    const manifest = await readManifest(cwd);
    const vault = createBackend(manifest, cwd);
    await vault.delete(name);
    await removeSecretFromManifest(cwd, name);
    console.log(`✓ Secret "${name}" removed`);
  });
