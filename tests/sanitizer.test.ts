import { describe, it, expect } from 'vitest';
import { sanitize } from '../src/sanitizer.js';

describe('sanitize', () => {
  it('should replace direct secret value occurrences', () => {
    const secrets = new Map([['API_KEY', 'sk-live-abc123']]);
    const output = 'Response with sk-live-abc123 in it';
    expect(sanitize(output, secrets)).toBe('Response with [REDACTED:API_KEY] in it');
  });

  it('should replace multiple occurrences', () => {
    const secrets = new Map([['TOKEN', 'xyz']]);
    const output = 'xyz and then xyz again';
    expect(sanitize(output, secrets)).toBe('[REDACTED:TOKEN] and then [REDACTED:TOKEN] again');
  });

  it('should replace base64 encoded secrets', () => {
    const value = 'my-secret-value';
    const b64 = Buffer.from(value).toString('base64');
    const secrets = new Map([['KEY', value]]);
    const output = `Encoded: ${b64}`;
    expect(sanitize(output, secrets)).toBe('Encoded: [REDACTED:KEY:base64]');
  });

  it('should replace URL encoded secrets', () => {
    const value = 'pass word&special=chars';
    const encoded = encodeURIComponent(value);
    const secrets = new Map([['PASS', value]]);
    const output = `Query: key=${encoded}`;
    expect(sanitize(output, secrets)).toBe('Query: key=[REDACTED:PASS:urlenc]');
  });

  it('should handle multiple secrets', () => {
    const secrets = new Map([
      ['A', 'alpha'],
      ['B', 'beta'],
    ]);
    const output = 'alpha and beta mixed';
    expect(sanitize(output, secrets)).toBe('[REDACTED:A] and [REDACTED:B] mixed');
  });

  it('should return unchanged output when no secrets match', () => {
    const secrets = new Map([['X', 'nothere']]);
    const output = 'clean output';
    expect(sanitize(output, secrets)).toBe('clean output');
  });

  it('should handle empty secrets map', () => {
    expect(sanitize('anything', new Map())).toBe('anything');
  });

  it('should parse db_connection strings and redact password component', () => {
    const connStr = 'postgresql://admin:s3cretP4ss@db.host.com:5432/mydb';
    const secrets = new Map([['DB', connStr]]);
    const output = 'password is s3cretP4ss';
    expect(sanitize(output, secrets)).toBe('password is [REDACTED:DB:partial]');
  });

  it('should parse JDBC connection strings and redact password component', () => {
    const connStr = 'jdbc:sqlserver://;serverName=172.23.9.182;databaseName=RiskDB;user=sa;password=GizliSifre123';
    const secrets = new Map([['DB_RISK', connStr]]);
    const output = 'login failed for GizliSifre123';
    expect(sanitize(output, secrets)).toBe('login failed for [REDACTED:DB_RISK:partial]');
  });

  it('should redact JDBC server IP from output', () => {
    const connStr = 'jdbc:sqlserver://;serverName=172.23.9.182;databaseName=RiskDB;user=sa;password=Secret1';
    const secrets = new Map([['DB', connStr]]);
    const output = 'connecting to 172.23.9.182';
    expect(sanitize(output, secrets)).toBe('connecting to [REDACTED:DB:partial]');
  });

  it('should redact JDBC user from output', () => {
    const connStr = 'jdbc:sqlserver://;serverName=10.0.0.1;user=admin_user;password=pass123';
    const secrets = new Map([['DB', connStr]]);
    const output = 'auth failed for admin_user';
    expect(sanitize(output, secrets)).toBe('auth failed for [REDACTED:DB:partial]');
  });

  it('should skip very short secret values to avoid false positives', () => {
    const secrets = new Map([['SHORT', 'ab']]);
    const output = 'the tab above';
    expect(sanitize(output, secrets)).toBe('the tab above');
  });
});
