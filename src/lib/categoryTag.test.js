import { describe, expect, it } from 'vitest';
import { categoryTagError, categoryTagFromName, UNCATEGORIZED_TAG } from './categoryTag';

describe('category tags', () => {
  it('builds a tag from the category name', () => {
    expect(categoryTagFromName('Apps Script')).toBe('apps-script');
    expect(categoryTagFromName('  Kazi  ')).toBe('kazi');
  });

  it('reserves Other for requests with no category', () => {
    expect(categoryTagFromName('Other')).toBe(UNCATEGORIZED_TAG);
    expect(categoryTagError('Other', [])).toMatch(/reserved/i);
  });

  it('refuses a second category that produces the same tag', () => {
    const existing = [{ name: 'Apps Script', tag: 'apps-script' }];
    expect(categoryTagError('apps script', existing)).toMatch(/already exists/i);
  });
});
