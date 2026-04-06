import { Command } from 'commander';
import { spawn } from 'node:child_process';
import { readManifest } from '../manifest.js';
import { createBackend } from '../vault/factory.js';

export const runCommand = new Command('run')
  .description('Run a script with secrets injected (manual use, no sanitization)')
  .argument('<file>', 'Script file to run')
  .action(async (file: string) => {
    const cwd = process.cwd();
    const manifest = await readManifest(cwd);
    const vault = createBackend(manifest, cwd);
    const secrets = await vault.list();
    const env = { ...process.env };
    for (const s of secrets) {
      env[s.name] = await vault.get(s.name);
    }
    const child = spawn(process.execPath, [file], { cwd, env, stdio: 'inherit' });
    child.on('close', (code) => { process.exit(code ?? 0); });
  });
