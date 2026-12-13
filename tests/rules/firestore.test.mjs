// Tests firestore.rules in the local Firestore emulator: npm run test:rules
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, setLogLevel, updateDoc, where, writeBatch } from 'firebase/firestore';

setLogLevel('silent'); // refused requests are expected here

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-anvil',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') }
  });
});
after(() => env.cleanup());

const COACH = 'coach@example.com';
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/owner'), { email: 'owner@example.com' });
    await setDoc(doc(db, 'users/owner/profiles/shared'), { name: 'Shared', shareCode: 'current', viewerEmails: [COACH] });
    await setDoc(doc(db, 'users/owner/profiles/off'), { name: 'Off', shareCode: null });
    await setDoc(doc(db, 'users/owner/profiles/older'), { name: 'Saved before link sharing existed' });
    await setDoc(doc(db, 'users/owner/blueprints/plan'), { name: 'Plan' });
    const copy = (code, profileId) => setDoc(doc(db, `shares/${code}`), { ownerUid: 'owner', profileId, name: 'Copy' });
    await copy('current', 'shared');
    // Copies left behind, e.g. by a device that was offline. None of these may open.
    await copy('replaced', 'shared');
    await copy('turned-off', 'off');
    await copy('never-shared', 'older');
    await copy('deleted-profile', 'gone');
  });
});

const owner = () => env.authenticatedContext('owner', { email: 'owner@example.com' }).firestore();
const visitors = {
  'a signed-out visitor': () => env.unauthenticatedContext().firestore(),
  'a signed-in stranger': () => env.authenticatedContext('stranger', { email: 'stranger@example.com', email_verified: true }).firestore(),
  'a coach on the old email list': () => env.authenticatedContext('coach', { email: COACH, email_verified: true }).firestore()
};

test('the owner can read, list, create, change and delete everything of their own', async () => {
  const db = owner();
  await assertSucceeds(getDoc(doc(db, 'users/owner')));
  await assertSucceeds(getDocs(collection(db, 'users/owner/profiles')));
  await assertSucceeds(getDocs(collection(db, 'users/owner/blueprints')));
  await assertSucceeds(setDoc(doc(db, 'users/owner/profiles/new'), { name: 'New' }));
  await assertSucceeds(updateDoc(doc(db, 'shares/current'), { name: 'Renamed' }));
  await assertSucceeds(deleteDoc(doc(db, 'users/owner/profiles/off')));
});

test('the owner can turn sharing on, replace the link, and turn it off', async () => {
  const db = owner();
  const profile = doc(db, 'users/owner/profiles/off');
  const visitor = visitors['a signed-out visitor']();
  const change = (oldCode, newCode) => {
    const batch = writeBatch(db);
    batch.update(profile, { shareCode: newCode });
    if (oldCode) batch.delete(doc(db, `shares/${oldCode}`));
    if (newCode) batch.set(doc(db, `shares/${newCode}`), { ownerUid: 'owner', profileId: 'off', name: 'Off' });
    return batch.commit();
  };
  await assertSucceeds(change(null, 'first'));
  await assertSucceeds(getDoc(doc(visitor, 'shares/first')));
  await assertSucceeds(change('first', null));
  await assertFails(getDoc(doc(visitor, 'shares/first')));
  await assertSucceeds(change('first', 'second')); // removing a copy that is already gone is fine
  await assertSucceeds(getDoc(doc(visitor, 'shares/second')));
  await assertFails(getDoc(doc(visitor, 'shares/first')));
});

for (const [who, database] of Object.entries(visitors)) {
  test(`${who} can open the current link, and no other`, async () => {
    const db = database();
    await assertSucceeds(getDoc(doc(db, 'shares/current')));
    for (const code of ['replaced', 'turned-off', 'never-shared', 'deleted-profile', 'unknown']) await assertFails(getDoc(doc(db, `shares/${code}`)));
  });

  test(`${who} can't search for shared copies`, async () => {
    const db = database();
    await assertFails(getDocs(collection(db, 'shares')));
    await assertFails(getDocs(query(collection(db, 'shares'), where('ownerUid', '==', 'owner'))));
  });

  test(`${who} can't open the profile itself, the account or blueprints`, async () => {
    const db = database();
    for (const id of ['shared', 'off', 'older']) await assertFails(getDoc(doc(db, `users/owner/profiles/${id}`)));
    await assertFails(getDocs(collection(db, 'users/owner/profiles')));
    await assertFails(getDoc(doc(db, 'users/owner')));
    await assertFails(getDoc(doc(db, 'users/owner/blueprints/plan')));
  });

  test(`${who} can't change, add or delete anything of the owner's`, async () => {
    const db = database();
    await assertFails(updateDoc(doc(db, 'shares/current'), { name: 'Changed' }));
    await assertFails(deleteDoc(doc(db, 'shares/current')));
    await assertFails(setDoc(doc(db, 'shares/current'), { ownerUid: 'stranger', profileId: 'x' }));
    await assertFails(setDoc(doc(db, 'shares/new'), { ownerUid: 'owner', profileId: 'shared' }));
    await assertFails(updateDoc(doc(db, 'users/owner/profiles/off'), { shareCode: 'new' }));
    await assertFails(setDoc(doc(db, 'users/owner/profiles/new'), { name: 'New' }));
  });
}

for (const name of ['exercises', 'schemes', 'equipment']) {
  test(`only the owner can use their ${name}`, async () => {
    const path = `users/owner/${name}/one`;
    await assertSucceeds(setDoc(doc(owner(), path), { name: 'One' }));
    await assertSucceeds(getDocs(collection(owner(), `users/owner/${name}`)));
    for (const visitor of Object.values(visitors)) {
      await assertFails(getDoc(doc(visitor(), path)));
      await assertFails(getDocs(collection(visitor(), `users/owner/${name}`)));
      await assertFails(setDoc(doc(visitor(), path), { name: 'Changed' }));
      await assertFails(deleteDoc(doc(visitor(), path)));
    }
  });
}
