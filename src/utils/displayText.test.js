import { describe, expect, it } from 'vitest';
import { displayText } from './displayText';

describe('displayText', () => {
  it('keeps strings and joins lists', () => {
    expect(displayText('  note ')).toBe('  note ');
    expect(displayText(['Tracker', 'Sheets'])).toBe('Tracker, Sheets');
  });

  it('does not return an object React would refuse to render', () => {
    expect(displayText({ seconds: 1, nanoseconds: 0 })).toBe('');
    expect(displayText({ userEmail: 'member@example.com' })).toBe('member@example.com');
    expect(typeof displayText({ body: { text: 'Saved' } })).toBe('string');
  });

  it('stops on a circular value', () => {
    const box = { body: null };
    box.body = box;
    expect(displayText(box)).toBe('');
  });
});
