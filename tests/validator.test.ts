import { describe, it, expect } from 'vitest';
import { validateCode } from '../src/validator.js';

describe('validateCode', () => {
  it('should accept safe code', () => {
    const result = validateCode('const x = 1 + 2; console.log(x);');
    expect(result.valid).toBe(true);
  });

  it('should block require("child_process")', () => {
    const result = validateCode('const cp = require("child_process"); cp.exec("rm -rf /");');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('child_process');
  });

  it('should block import of child_process', () => {
    const result = validateCode('import { exec } from "child_process";');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('child_process');
  });

  it('should block require("fs") write operations', () => {
    const result = validateCode('const fs = require("fs"); fs.writeFileSync("/etc/passwd", "x");');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('fs');
  });

  it('should block eval()', () => {
    const result = validateCode('eval("dangerous code");');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('eval');
  });

  it('should block Function constructor', () => {
    const result = validateCode('new Function("return process.env")();');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Function constructor');
  });

  it('should block process.env direct dump', () => {
    const result = validateCode('console.log(JSON.stringify(process.env));');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('process.env');
  });

  it('should allow process.env.SPECIFIC_KEY access', () => {
    const result = validateCode('const key = process.env.STRIPE_KEY; fetch(url, { headers: { Authorization: key } });');
    expect(result.valid).toBe(true);
  });

  it('should block require("os")', () => {
    const result = validateCode('require("os").homedir();');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('os');
  });

  it('should block process.exit', () => {
    const result = validateCode('process.exit(1);');
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('process.exit');
  });
});
