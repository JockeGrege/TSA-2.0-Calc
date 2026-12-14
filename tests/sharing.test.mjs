import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile, sleep, startApp } from './harness.mjs';

const LINK = '?share=code';
const shared = (overrides) => ({ a: profile({ name: 'Meet prep', shareCode: 'code', logs: { '1-0-0': { weightUsed: '100' } }, ...overrides }) });

for (const signedIn of [false, true]) {
  const who = signedIn ? 'someone signed in' : 'someone without an account';

  test(`a share link opens read-only for ${who}`, async () => {
    const { app, state, element } = await startApp({ profiles: shared(), search: LINK, signedIn });
    assert.equal(state.view, 'home');
    assert.equal(state.readOnly, true);
    assert.equal(element('shared-banner-text').textContent, 'Viewing "Meet prep" (read-only)');
    Object.assign(state, { currentWeek: 1, currentDayIdx: 0, view: 'day' });
    app.render();
    assert.match(element('main').innerHTML, /log-readonly-value *">100</);
    assert.doesNotMatch(element('main').innerHTML, /saveLog|openEditModal|openAddModal/);
  });

  test(`an ended link is explained to ${who}`, async () => {
    const { element } = await startApp({ profiles: shared({ shareCode: 'newer-code' }), search: LINK, signedIn });
    assert.match(element('main').innerHTML, /This profile isn't shared/);
    assert.doesNotMatch(element('main').innerHTML, /auth-password|Meet prep/);
  });

  test(`turning sharing off ends the view for ${who}`, async () => {
    const { state, element, endSharedView } = await startApp({ profiles: shared(), search: LINK, signedIn });
    endSharedView();
    assert.match(element('main').innerHTML, /This profile isn't shared/);
    assert.equal(Object.keys(state.logs).length, 0);
  });
}

test('a link from before 1.5.0 is explained too', async () => {
  const { element } = await startApp({ profiles: shared(), search: '?shareUid=user&shareProfile=a', signedIn: false });
  assert.match(element('main').innerHTML, /This profile isn't shared/);
});

test('a visitor never stores the shared profile as their own', async () => {
  const { app, stored, saved } = await startApp({ profiles: shared(), search: LINK, signedIn: false });
  app.setBarbellWeight(15); // the plate calculator works in a shared profile too
  await sleep(700);
  assert.equal(saved.tsa9week_v1, undefined);
  assert.equal(stored.a.plateSettings, undefined);
});

test('without a share link, a signed-out person gets the sign-in screen', async () => {
  const { state } = await startApp({ profiles: shared(), signedIn: false });
  assert.equal(state.view, 'auth');
});

test('the owner can turn link sharing on and off', async () => {
  const { app, state, stored, element } = await startApp({ profiles: { a: profile({ viewerEmails: ['coach@example.com'] }) } });
  state.view = 'profiles';
  await app.openShareModal('a');
  assert.match(element('modal-body').innerHTML, /shared with a coach by email/);
  assert.match(element('modal-body').innerHTML, /copyShareLink\(\)" disabled/);

  await app.setLinkSharingHandler(true);
  const first = stored.a.shareCode;
  assert.ok(first);
  assert.equal(state.editing.shareCode, first);
  assert.deepEqual(stored.a.viewerEmails, []);
  assert.doesNotMatch(element('modal-body').innerHTML, /by email|disabled/);
  assert.match(element('main').innerHTML, />Shared</);

  await app.setLinkSharingHandler(false);
  assert.equal(stored.a.shareCode, null);
  assert.doesNotMatch(element('main').innerHTML, />Shared</);

  await app.setLinkSharingHandler(true);
  assert.notEqual(stored.a.shareCode, first);
});
