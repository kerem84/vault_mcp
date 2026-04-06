interface ValidationResult {
  valid: boolean;
  reason?: string;
}

const BLOCKED_MODULES = ['child_process', 'fs', 'os', 'cluster', 'worker_threads', 'dgram', 'net', 'tls', 'vm'];

const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  ...BLOCKED_MODULES.flatMap(mod => [
    { pattern: new RegExp(`require\\s*\\(\\s*['"\`]${mod}['"\`]\\s*\\)`), reason: `Blocked module: ${mod}` },
    { pattern: new RegExp(`from\\s+['"\`]${mod}['"\`]`), reason: `Blocked module: ${mod}` },
    { pattern: new RegExp(`import\\s+['"\`]${mod}['"\`]`), reason: `Blocked module: ${mod}` },
  ]),
  { pattern: /\beval\s*\(/, reason: 'eval() is not allowed' },
  { pattern: /new\s+Function\s*\(/, reason: 'Function constructor is not allowed' },
  { pattern: /process\.exit\s*\(/, reason: 'process.exit is not allowed' },
  // Block direct access to process.env as a whole object (logging/serializing it),
  // but allow property access like process.env.KEY or safe methods like Object.keys(process.env)
  { pattern: /console\s*\.\s*\w+\s*\(\s*process\.env\s*[),]/, reason: 'Dumping entire process.env is not allowed' },
  { pattern: /JSON\.stringify\s*\(\s*process\.env\s*\)/, reason: 'Dumping entire process.env is not allowed' },
  { pattern: /=\s*process\.env\s*[;,)\]]/, reason: 'Dumping entire process.env is not allowed' },
  { pattern: /process\.env\s*$/, reason: 'Dumping entire process.env is not allowed' },
];

export function validateCode(code: string): ValidationResult {
  for (const { pattern, reason } of BLOCKED_PATTERNS) {
    if (pattern.test(code)) {
      return { valid: false, reason };
    }
  }
  return { valid: true };
}
