import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startApp } from './harness.mjs';

test('the sign-in screen only offers a new account where sign-up is open', async () => {
  for (const signupOpen of [false, true]) {
    const { element } = await startApp({ profiles: {}, signedIn: false, signupOpen });
    const html = element('main').innerHTML;
    assert.match(html, /Sign in with Google/);
    assert.equal(html.includes('Create one'), signupOpen);
  }
});

test('a new Google account is told that sign-up is closed', async () => {
  const { app } = await startApp({ profiles: {}, signedIn: false });
  assert.match(app.friendlyAuthError({ code: 'auth/admin-restricted-operation' }), /New accounts are closed/);
});

test('no message says whether an email address has an account', async () => {
  const { app } = await startApp({ profiles: {}, signedIn: false });
  const said = (code) => app.friendlyAuthError({ code: `auth/${code}` });
  assert.equal(said('user-not-found'), said('wrong-password'));
  assert.equal(said('invalid-credential'), said('wrong-password'));
  for (const code of ['email-already-in-use', 'admin-restricted-operation']) assert.doesNotMatch(said(code), /already exists|no account|not found/i);
});
