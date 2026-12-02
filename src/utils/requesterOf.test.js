import { describe, expect, it } from 'vitest';
import { requesterOf } from './requestUtils';

describe('requesterOf', () => {
  it('turns an email into a readable name and keeps the email', () => {
    expect(requesterOf({ requesterEmail: 'Jane.Wanjiru@SunKing.com' })).toEqual({ name: 'Jane Wanjiru', email: 'jane.wanjiru@sunking.com' });
    expect(requesterOf({ requestor: 'peter_okafor2@sunking.com' })).toEqual({ name: 'Peter Okafor', email: 'peter_okafor2@sunking.com' });
  });

  it('shows a plain name as it is, and nothing when unknown', () => {
    expect(requesterOf({ requestedBy: 'Grace Banda' })).toEqual({ name: 'Grace Banda', email: '' });
    expect(requesterOf({})).toEqual({ name: '', email: '' });
    expect(requesterOf({ requestor: '123@x.com' }).name).toBe('123@x.com');
  });
});
