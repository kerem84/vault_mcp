# @intellica/vault-mcp Design Spec

**Date:** 2026-04-06
**Status:** Draft
**Package:** `@intellica/vault-mcp`
**CLI command:** `vault-mcp`

## Problem

LLM coding assistants (Claude Code, Cursor, Copilot, etc.) have access to the filesystem, environment variables, and shell execution. Any secret stored in `.env` files, config files, or environment variables can be read by the LLM and ends up in the model's context window -- potentially transmitted to the LLM provider's servers.

Developers need a way to let LLMs write and execute code that uses secrets (API keys, DB credentials, tokens) **without the secret values ever appearing in the LLM's context**.

## Solution

An MCP (Model Context Protocol) server that acts as a secure gateway between LLMs and secrets. The LLM writes normal Node.js code referencing `process.env.SECRET_NAME`, submits it via an MCP tool call, and the gateway:

1. Resolves secrets from an encrypted vault
2. Executes the code in an isolated child process with secrets injected as env vars
3. Sanitizes all output (replacing secret values with `[REDACTED:NAME]`)
4. Returns clean output to the LLM

The secret value never enters the LLM's context at any point.

## Architecture

```
┌──────────────────────────────────────────────┐
│              LLM (any MCP client)             │
│                                               │
│  Tool call: vault_execute({                   │
│    code: "..process.env.STRIPE_KEY..",        │
│    secrets: ["STRIPE_KEY"]                    │
│  })                                           │
└─────────────────────┬────────────────────────┘
                      │ MCP Protocol (stdio/SSE)
                      ▼
┌──────────────────────────────────────────────┐
│           vault-mcp MCP Server                │
│                                               │
│  1. Receive code + requested secret names     │
│  2. Resolve secrets from vault backend        │
│  3. Spawn isolated child process              │
│  4. Inject secrets as env vars                │
│  5. Execute code with timeout                 │
│  6. Capture stdout/stderr                     │
│  7. Sanitize output (redact secret values)    │
│  8. Return clean result to LLM               │
└──────────────┬──────────────┬────────────────┘
               │              │
               ▼              ▼
     ┌──────────────┐  ┌──────────────┐
     │ Secret Vault  │  │ Child Process│
     │ (keychain /   │  │ (isolated,   │
     │  encrypted    │  │  sandboxed,  │
     │  file /       │  │  timeout)    │
     │  plugin)      │  │              │
     └──────────────┘  └──────────────┘
```

### Secret Value Presence

Secret values exist in plaintext in exactly two places, both ephemeral:

1. **Vault backend memory** -- during decrypt, briefly held in server process memory
2. **Child process env vars** -- alive only for execution duration, then process is killed

The LLM never sees plaintext values. Files on disk are always encrypted. MCP responses are always sanitized.

## MCP Tools

### Core Tools

#### `vault_execute`

Executes code in an isolated child process with secrets injected.

**Parameters:**
- `code` (string, required) -- Node.js code to execute
- `secrets` (string[], required) -- Secret names to inject as env vars
- `timeout` (number, optional) -- Max execution time in ms (default: 30000)

**Returns:**
```json
{
  "stdout": "sanitized output...",
  "stderr": "sanitized errors...",
  "exitCode": 0,
  "duration": 1234
}
```

All occurrences of secret values in stdout/stderr are replaced with `[REDACTED:SECRET_NAME]`.

#### `vault_list_secrets`

Lists available secrets (metadata only, never values).

**Parameters:** none

**Returns:**
```json
[
  { "name": "STRIPE_KEY", "type": "api_key", "description": "Stripe secret key" },
  { "name": "DB_MAIN", "type": "db_connection", "description": "Production PostgreSQL" }
]
```

#### `vault_secret_info`

Returns metadata for a single secret.

**Parameters:**
- `name` (string, required)

**Returns:**
```json
{
  "name": "DB_MAIN",
  "type": "db_connection",
  "description": "Production PostgreSQL connection string",
  "createdAt": "2026-04-06T10:00:00Z",
  "updatedAt": "2026-04-06T10:00:00Z"
}
```

### Management Tools

#### `vault_add_secret`

Registers a new secret. The value is NOT provided by the LLM -- the MCP server prompts the user for masked input in the terminal.

**Parameters:**
- `name` (string, required) -- Secret identifier
- `type` (string, required) -- One of: `api_key`, `db_connection`, `token`, `password`, `connection_string`, `custom`
- `description` (string, optional) -- Human-readable description

**Returns:**
```json
{ "status": "awaiting_input", "message": "User must enter the value in the terminal" }
```

The server then prompts in the terminal:
```
Enter value for "DB_MAIN": ••••••••••••••
✓ Secret saved
```

#### `vault_remove_secret`

Removes a secret from the vault.

**Parameters:**
- `name` (string, required)

#### `vault_health`

Returns server and vault health status.

**Returns:**
```json
{
  "status": "healthy",
  "backend": "keychain",
  "secretCount": 5,
  "version": "1.0.0"
}
```

## Secret Vault

### Interface

All vault backends implement this interface:

```typescript
interface VaultBackend {
  get(name: string): Promise<string>;
  set(name: string, value: string): Promise<void>;
  list(): Promise<SecretMeta[]>;
  delete(name: string): Promise<void>;
  has(name: string): Promise<boolean>;
}

interface SecretMeta {
  name: string;
  type: SecretType;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

type SecretType = 'api_key' | 'db_connection' | 'token' | 'password' | 'connection_string' | 'custom';
```

### Backend: OS Keychain (default)

- Windows: Credential Manager
- macOS: Keychain
- Linux: libsecret / Secret Service API
- Cross-platform via `keytar` npm package
- Most secure -- OS-level protection, no plaintext on disk
- Secrets stored with service name `vault-mcp` and account name matching the secret name

### Backend: Encrypted File

- Stored at `.vault-mcp/vault.enc` in project directory
- Encrypted with AES-256-GCM
- Master key stored in OS keychain (so this backend also depends on keychain)
- Portable -- file can be copied to another machine if master key is available
- Automatically added to `.gitignore`

### Backend: Custom Plugin

- Users can implement the `VaultBackend` interface for custom backends
- Example use cases: HashiCorp Vault, AWS Secrets Manager, Azure Key Vault
- Configured via `vault-mcp.json` backend field

## Manifest File: `vault-mcp.json`

Located at project root. Contains secret metadata (never values). LLM can read this file to understand available secrets.

```json
{
  "version": "1.0",
  "secrets": [
    {
      "name": "DB_MAIN",
      "type": "db_connection",
      "description": "Production PostgreSQL connection string",
      "required": true
    },
    {
      "name": "STRIPE_KEY",
      "type": "api_key",
      "description": "Stripe secret key for payment processing",
      "required": true
    }
  ],
  "backend": "keychain",
  "execution": {
    "defaultTimeout": 30000,
    "allowedModules": ["stripe", "pg", "node-fetch"]
  }
}
```

## Isolated Execution Engine

### Execution Pipeline

1. **Code Validation** -- Static analysis blocks dangerous patterns: `child_process`, `eval()`, `fs.writeFile`, `require('fs')` writes, network exfiltration attempts
2. **Secret Resolution** -- Requested secrets fetched from vault into memory (never written to disk)
3. **Child Process Spawn** -- `node` child process with clean environment (only requested secrets + `NODE_PATH`)
4. **Output Capture** -- stdout and stderr captured via pipe
5. **Output Sanitization** -- All secret value occurrences replaced with `[REDACTED:SECRET_NAME]`
6. **Response** -- Clean result returned to LLM

### Sanitization Depth

Simple string replacement is insufficient. The sanitizer checks multiple encodings:

- **Direct match:** `output.replaceAll(value, "[REDACTED:name]")`
- **Base64 encoded:** `output.replaceAll(btoa(value), "[REDACTED:name:base64]")`
- **URL encoded:** `output.replaceAll(encodeURIComponent(value), "[REDACTED:name:urlenc]")`
- **Partial leak for structured secrets:** For `db_connection` type, the connection string is parsed and individual components (password, host, etc.) are also scanned

### Sandbox Constraints

| Constraint | Implementation |
|-----------|---------------|
| File system | Temp directory only (`os.tmpdir()`), no project dir access |
| Modules | Only modules listed in `vault-mcp.json` `allowedModules`. Enforced by providing a custom `NODE_PATH` pointing to a temp `node_modules` symlink directory containing only allowed packages. Unlisted `require()` calls throw `MODULE_NOT_FOUND`. |
| Timeout | Default 30s, configurable per-call |
| Memory | `--max-old-space-size` limit |
| Environment | Clean -- only requested secrets + `NODE_PATH` |
| Network | Outbound allowed (needed for API calls), inbound blocked |

### Error Handling

| Scenario | Response |
|----------|----------|
| Timeout exceeded | `{ stdout: "...", stderr: "Process killed: timeout", exitCode: -1 }` |
| Syntax error | `{ stdout: "", stderr: "SyntaxError: ...", exitCode: 1 }` |
| Secret not found | Tool error: `"Secret 'X' not found in vault"` |
| Dangerous code pattern | Tool error: `"Blocked: child_process usage not allowed"` |
| Vault backend unavailable | Tool error: `"Vault backend 'keychain' is not available"` |

## CLI

### Commands

```
vault-mcp init                Initialize project (vault-mcp.json, .gitignore, MCP config snippet)
vault-mcp add <name>          Add secret (interactive masked input)
vault-mcp remove <name>       Remove secret
vault-mcp list                List secrets (name + type only)
vault-mcp run <file>          Run code with secrets injected (for manual use, no sanitization)
vault-mcp serve               Start MCP server (stdio mode for LLM integration)
vault-mcp doctor              Check vault health, config validity, dependencies
```

### `vault-mcp init` Flow

```
$ vault-mcp init

? Vault backend: (Use arrow keys)
> keychain
  encrypted-file

✓ vault-mcp.json created
✓ .vault-mcp/ directory created
✓ .gitignore updated (added .vault-mcp/)
✓ MCP config snippet:

  Add to your MCP client config:
  {
    "mcpServers": {
      "vault": {
        "command": "npx",
        "args": ["@intellica/vault-mcp", "serve"],
        "cwd": "/path/to/project"
      }
    }
  }
```

### `vault-mcp add` Flow

```
$ vault-mcp add STRIPE_KEY --type api_key --desc "Stripe secret key"
Enter value: ••••••••••••••••••
Confirm value: ••••••••••••••••••
✓ Secret "STRIPE_KEY" saved to keychain
✓ vault-mcp.json updated
```

### `vault-mcp run` (Manual Execution)

For developer use outside of LLM context. Injects all secrets into env and runs the script. No output sanitization (human is reading it).

```
$ vault-mcp run src/migrate.js
# All secrets from vault-mcp.json injected as env vars
# Code runs normally
```

## Project Structure

```
my-project/
├── vault-mcp.json          # Secret metadata (LLM-readable, no values)
├── .vault-mcp/
│   ├── vault.enc           # (encrypted-file backend only)
│   └── config.local        # Local settings (backend choice, etc.)
├── .gitignore              # includes .vault-mcp/
├── .mcp.json               # MCP server definition (optional)
└── src/
    └── ...
```

## Package & Distribution

| Field | Value |
|-------|-------|
| Package name | `@intellica/vault-mcp` |
| CLI binary | `vault-mcp` |
| Runtime | Node.js >= 18 |
| License | MIT |

### Key Dependencies

| Package | Purpose |
|---------|---------|
| `keytar` | OS keychain access (cross-platform) |
| `@modelcontextprotocol/sdk` | MCP server framework |
| `commander` | CLI argument parsing |
| `inquirer` | Interactive masked input |

### Installation

```bash
# Global
npm install -g @intellica/vault-mcp

# npx (no install)
npx @intellica/vault-mcp init
npx @intellica/vault-mcp serve
```

### MCP Client Configuration

```json
{
  "mcpServers": {
    "vault": {
      "command": "npx",
      "args": ["@intellica/vault-mcp", "serve"],
      "cwd": "/path/to/project"
    }
  }
}
```

## Security Considerations

1. **Secret values never in LLM context** -- enforced by architecture (isolated process + output sanitization)
2. **No plaintext on disk** -- vault is encrypted or in OS keychain
3. **Sanitization covers multiple encodings** -- direct, base64, URL-encoded, partial (structured secrets)
4. **Code validation blocks dangerous patterns** -- prevents shell escape, filesystem access, exfiltration
5. **Child process isolation** -- clean env, temp directory, timeout, memory limit
6. **vault-mcp.json contains no values** -- safe to commit to git, LLM reads only metadata
7. **`vault-mcp add` never accepts values as CLI arguments** -- always interactive masked input to avoid shell history leaks
