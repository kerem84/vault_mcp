import type { VaultBackend, ManifestConfig } from '../types.js';
import { KeychainVaultBackend } from './keychain.js';
import { EncryptedFileVaultBackend } from './encrypted-file.js';
import { MemoryVaultBackend } from './memory.js';

export function createBackend(config: ManifestConfig, projectDir: string): VaultBackend {
  switch (config.backend) {
    case 'keychain':
      return new KeychainVaultBackend();
    case 'encrypted-file':
      throw new Error('Encrypted file backend requires master key setup. Run vault-mcp init first.');
    default:
      throw new Error(`Unknown backend: ${(config as ManifestConfig).backend}`);
  }
}

export { MemoryVaultBackend } from './memory.js';
export { KeychainVaultBackend } from './keychain.js';
export { EncryptedFileVaultBackend } from './encrypted-file.js';
