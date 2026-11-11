import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cwd } from 'node:process';

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.jsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

function stripComments(source) {
  return source.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function isDeclared(source, name) {
  const word = `\\b${name}\\b`;
  return [
    new RegExp(`import[^;]*${word}[^;]*from`),
    new RegExp(`function\\s+${name}\\b`),
    new RegExp(`(const|let|var|class)\\s+${name}\\b`),
    new RegExp(`\\{[^}]*${word}[^}]*\\}\\s*=`),
    new RegExp(`\\(\\s*\\{[^)]*${word}[^)]*\\}\\s*\\)`),
    new RegExp(`${name}\\s*:\\s*\\w`),
  ].some((pattern) => pattern.test(source));
}

describe('JSX components', () => {
  it('are imported or declared in every file that renders them', () => {
    const missing = [];
    for (const file of sourceFiles(join(cwd(), 'src'))) {
      const source = stripComments(readFileSync(file, 'utf8'));
      const tags = new Set([...source.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>.]/g)].map((m) => m[1]));
      for (const tag of tags) {
        if (!isDeclared(source, tag)) missing.push(`${file.split('/src/')[1]}: <${tag}>`);
      }
    }
    expect(missing).toEqual([]);
  });
});
