import { Command } from 'commander';
import { writeFile, readFile, appendFile, mkdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import { createDefaultManifest, writeManifest } from '../manifest.js';
import inquirer from 'inquirer';

export const initCommand = new Command('init')
  .description('Initialize vault-mcp in current project')
  .action(async () => {
    const cwd = process.cwd();
    const manifestPath = join(cwd, 'vault-mcp.json');

    try {
      await access(manifestPath);
      console.log('vault-mcp.json already exists. Skipping init.');
      return;
    } catch {
      // Not initialized
    }

    const { backend } = await inquirer.prompt([
      {
        type: 'list',
        name: 'backend',
        message: 'Vault backend:',
        choices: ['keychain', 'encrypted-file'],
        default: 'keychain',
      },
    ]);

    const manifest = createDefaultManifest(backend);
    await writeManifest(cwd, manifest);
    console.log('✓ vault-mcp.json created');

    const vaultDir = join(cwd, '.vault-mcp');
    await mkdir(vaultDir, { recursive: true });
    console.log('✓ .vault-mcp/ directory created');

    const gitignorePath = join(cwd, '.gitignore');
    try {
      const content = await readFile(gitignorePath, 'utf-8');
      if (!content.includes('.vault-mcp/')) {
        await appendFile(gitignorePath, '\n.vault-mcp/\n');
        console.log('✓ .gitignore updated');
      }
    } catch {
      await writeFile(gitignorePath, '.vault-mcp/\n');
      console.log('✓ .gitignore created');
    }

    console.log('\n✓ MCP config snippet:\n');
    console.log('  Add to your MCP client config:');
    console.log(JSON.stringify({
      mcpServers: {
        vault: {
          command: 'npx',
          args: ['@intellica/vault-mcp', 'serve'],
          cwd,
        },
      },
    }, null, 2));
  });
