import { Command } from 'commander';
import { readManifest } from '../manifest.js';
import { createBackend } from '../vault/factory.js';

export const doctorCommand = new Command('doctor')
  .description('Check vault health and configuration')
  .action(async () => {
    const cwd = process.cwd();
    let ok = true;

    try {
      const manifest = await readManifest(cwd);
      console.log(`✓ vault-mcp.json found (${manifest.secrets.length} secrets configured)`);
      console.log(`  Backend: ${manifest.backend}`);
      console.log(`  Timeout: ${manifest.execution.defaultTimeout}ms`);
      console.log(`  Allowed modules: ${manifest.execution.allowedModules.join(', ') || '(none)'}`);
    } catch (e) {
      console.log(`✗ vault-mcp.json: ${(e as Error).message}`);
      ok = false;
      return;
    }

    try {
      const manifest = await readManifest(cwd);
      const vault = createBackend(manifest, cwd);
      const secrets = await vault.list();
      console.log(`✓ Vault backend accessible (${secrets.length} secrets stored)`);
      for (const entry of manifest.secrets) {
        const exists = await vault.has(entry.name);
        if (exists) {
          console.log(`  ✓ ${entry.name}: found`);
        } else {
          console.log(`  ✗ ${entry.name}: NOT FOUND in vault`);
          ok = false;
        }
      }
    } catch (e) {
      console.log(`✗ Vault backend: ${(e as Error).message}`);
      ok = false;
    }

    console.log(ok ? '\nAll checks passed.' : '\nSome checks failed.');
    process.exit(ok ? 0 : 1);
  });
