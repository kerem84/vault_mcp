const MIN_SECRET_LENGTH = 3;

export function sanitize(output: string, secrets: Map<string, string>): string {
  if (secrets.size === 0) return output;

  let result = output;

  const replacements: Array<{ pattern: string; replacement: string }> = [];

  for (const [name, value] of secrets) {
    if (value.length < MIN_SECRET_LENGTH) continue;

    replacements.push({ pattern: value, replacement: `[REDACTED:${name}]` });

    const b64 = Buffer.from(value).toString('base64');
    if (b64 !== value) {
      replacements.push({ pattern: b64, replacement: `[REDACTED:${name}:base64]` });
    }

    const urlEnc = encodeURIComponent(value);
    if (urlEnc !== value) {
      replacements.push({ pattern: urlEnc, replacement: `[REDACTED:${name}:urlenc]` });
    }

    const partials = extractPartials(value);
    for (const partial of partials) {
      if (partial.length >= MIN_SECRET_LENGTH) {
        replacements.push({ pattern: partial, replacement: `[REDACTED:${name}:partial]` });
      }
    }
  }

  replacements.sort((a, b) => b.pattern.length - a.pattern.length);

  for (const { pattern, replacement } of replacements) {
    result = result.replaceAll(pattern, replacement);
  }

  return result;
}

function extractPartials(value: string): string[] {
  const partials: string[] = [];
  const connMatch = value.match(/^[a-z+]+:\/\/([^:]+):([^@]+)@/);
  if (connMatch) {
    partials.push(connMatch[2]);
  }
  return partials;
}
