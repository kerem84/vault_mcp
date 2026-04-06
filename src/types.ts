export type SecretType =
  | 'api_key'
  | 'db_connection'
  | 'token'
  | 'password'
  | 'connection_string'
  | 'custom';

export interface SecretMeta {
  name: string;
  type: SecretType;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecretEntry {
  name: string;
  type: SecretType;
  description?: string;
  required: boolean;
}

export interface ManifestConfig {
  version: string;
  secrets: SecretEntry[];
  backend: 'keychain' | 'encrypted-file';
  execution: {
    defaultTimeout: number;
    allowedModules: string[];
  };
}

export interface VaultBackend {
  get(name: string): Promise<string>;
  set(name: string, value: string, meta: Omit<SecretMeta, 'createdAt' | 'updatedAt'>): Promise<void>;
  list(): Promise<SecretMeta[]>;
  delete(name: string): Promise<void>;
  has(name: string): Promise<boolean>;
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  duration: number;
}

export interface ExecuteOptions {
  code: string;
  secrets: string[];
  timeout?: number;
  allowedModules?: string[];
}
