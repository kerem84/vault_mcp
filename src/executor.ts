import { spawn } from 'node:child_process';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { VaultBackend, ExecuteResult, ExecuteOptions } from './types.js';
import { sanitize } from './sanitizer.js';
import { validateCode } from './validator.js';

const DEFAULT_TIMEOUT = 30_000;

export async function execute(
  vault: VaultBackend,
  options: ExecuteOptions,
): Promise<ExecuteResult> {
  const { code, secrets: secretNames, timeout = DEFAULT_TIMEOUT } = options;

  // Step 1: Validate code
  const validation = validateCode(code);
  if (!validation.valid) {
    throw new Error(`Code validation failed: ${validation.reason}`);
  }

  // Step 2: Resolve secrets
  const secretValues = new Map<string, string>();
  for (const name of secretNames) {
    const value = await vault.get(name);
    secretValues.set(name, value);
  }

  // Step 3: Create temp directory and write code file
  const tmpDir = await mkdtemp(join(tmpdir(), 'vault-mcp-'));
  const codePath = join(tmpDir, 'exec.mjs');
  await writeFile(codePath, code, 'utf-8');

  // Step 4: Build clean environment with only requested secrets
  const env: Record<string, string> = {};
  for (const [name, value] of secretValues) {
    env[name] = value;
  }
  if (process.env.NODE_PATH) {
    env.NODE_PATH = process.env.NODE_PATH;
  }
  if (process.env.PATH) {
    env.PATH = process.env.PATH;
  }

  // Step 5: Spawn isolated child process
  const start = Date.now();
  const result = await new Promise<ExecuteResult>((resolve) => {
    let stdout = '';
    let stderr = '';
    let killed = false;

    const child = spawn(process.execPath, [codePath], {
      cwd: tmpDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
    }, timeout);

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      const duration = Date.now() - start;

      if (killed) {
        stderr += '\nProcess killed: timeout exceeded';
      }

      resolve({
        stdout: sanitize(stdout, secretValues),
        stderr: sanitize(stderr, secretValues),
        exitCode: exitCode ?? -1,
        duration,
      });
    });
  });

  // Step 6: Cleanup temp directory
  await rm(tmpDir, { recursive: true, force: true }).catch(() => {});

  return result;
}
