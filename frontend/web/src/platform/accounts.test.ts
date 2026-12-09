import { beforeEach, describe, expect, it } from 'vitest';
import { chooseOrganisation, currentOrganisation, forgetAccount, knownAccounts, organisationHeader, rememberAccount, switchAccount, TENANT_HEADER } from './accounts';

beforeEach(() => localStorage.clear());

describe('accounts on this device', () => {
  it('names the organisation on requests, and nothing for the personal account', () => {
    expect(organisationHeader()).toEqual({});
    chooseOrganisation('  Acme ');
    expect(currentOrganisation()).toBe('acme');
    expect(organisationHeader()).toEqual({ [TENANT_HEADER]: 'acme' });
    chooseOrganisation('personal');
    expect(organisationHeader()).toEqual({});
  });

  it('remembers each account once, newest first, for the switcher', () => {
    rememberAccount({ organisation: null, name: '', email: 'ada@example.test' });
    rememberAccount({ organisation: 'acme', name: 'Acme', email: 'ada@acme.test' });
    rememberAccount({ organisation: null, name: '', email: 'ada@example.test' });
    expect(knownAccounts().map((a) => a.organisation)).toEqual([null, 'acme']);
  });

  it('signing out of the account in use moves the device to another one', () => {
    rememberAccount({ organisation: null, name: '', email: 'ada@example.test' });
    rememberAccount({ organisation: 'acme', name: 'Acme', email: 'ada@acme.test' });
    chooseOrganisation('acme');
    forgetAccount('acme');
    expect(currentOrganisation()).toBeNull();
    expect(knownAccounts().map((a) => a.organisation)).toEqual([null]);
  });

  it('switching chooses the account and starts again there', () => {
    let reloaded = false;
    switchAccount('acme', () => (reloaded = true));
    expect(currentOrganisation()).toBe('acme');
    expect(reloaded).toBe(true);
  });
});
