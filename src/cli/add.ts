import { Command } from 'commander';
import inquirer from 'inquirer';
import { readManifest, addSecretToManifest } from '../manifest.js';
import { createBackend } from '../vault/factory.js';
import type { SecretType } from '../types.js';

export const addCommand = new Command('add')
  .description('Add a secret to the vault')
  .argument('<name>', 'Secret name (e.g. STRIPE_KEY)')
  .option('--type <type>', 'Secret type', 'custom')
  .option('--desc <description>', 'Description')
  .action(async (name: string, opts: { type: string; desc?: string }) => {
    const cwd = process.cwd();
    const manifest = await readManifest(cwd);
    const vault = createBackend(manifest, cwd);

    const { value } = await inquirer.prompt([
      { type: 'password', name: 'value', message: `Enter value for "${name}":`, mask: '•' },
    ]);

    const { confirm } = await inquirer.prompt([
      { type: 'password', name: 'confirm', message: 'Confirm value:', mask: '•' },
    ]);

    if (value !== confirm) {
      console.error('Values do not match. Aborted.');
      process.exit(1);
    }

    await vault.set(name, value, { name, type: opts.type as SecretType, description: opts.desc });
    await addSecretToManifest(cwd, { name, type: opts.type as SecretType, description: opts.desc, required: true });

    console.log(`✓ Secret "${name}" saved`);
    console.log('✓ vault-mcp.json updated');
  });
