// Tests firestore.rules in the local Firestore emulator: npm run test:rules
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, setLogLevel, updateDoc, where } from 'firebase/firestore';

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
    await setDoc(doc(db, 'users/owner/profiles/shared'), { name: 'Shared', linkSharing: true });
    await setDoc(doc(db, 'users/owner/profiles/off'), { name: 'Off', linkSharing: false });
    await setDoc(doc(db, 'users/owner/profiles/older'), { name: 'Saved before link sharing existed' });
    await setDoc(doc(db, 'users/owner/profiles/email'), { name: 'Shared by email before 1.5.0', viewerEmails: [COACH] });
    await setDoc(doc(db, 'users/owner/profiles/odd'), { name: 'Not a real true', linkSharing: 'true' });
    await setDoc(doc(db, 'users/owner/blueprints/plan'), { name: 'Plan' });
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
  for (const id of ['shared', 'off', 'older', 'email', 'missing']) await assertSucceeds(getDoc(doc(db, `users/owner/profiles/${id}`)));
  await assertSucceeds(getDocs(collection(db, 'users/owner/profiles')));
  await assertSucceeds(getDocs(collection(db, 'users/owner/blueprints')));
  await assertSucceeds(setDoc(doc(db, 'users/owner/profiles/new'), { name: 'New' }));
  await assertSucceeds(updateDoc(doc(db, 'users/owner/profiles/off'), { linkSharing: true }));
  await assertSucceeds(deleteDoc(doc(db, 'users/owner/profiles/off')));
});

for (const [who, database] of Object.entries(visitors)) {
  test(`${who} can open a profile while link sharing is on`, async () => {
    await assertSucceeds(getDoc(doc(database(), 'users/owner/profiles/shared')));
  });

  test(`${who} can't open a profile that isn't shared by link`, async () => {
    for (const id of ['off', 'older', 'email', 'odd', 'missing']) await assertFails(getDoc(doc(database(), `users/owner/profiles/${id}`)));
  });

  test(`${who} loses access when sharing is turned off`, async () => {
    await assertSucceeds(updateDoc(doc(owner(), 'users/owner/profiles/shared'), { linkSharing: false }));
    await assertFails(getDoc(doc(database(), 'users/owner/profiles/shared')));
  });

  test(`${who} can't search for profiles, or see the account or blueprints`, async () => {
    const db = database();
    await assertFails(getDocs(collection(db, 'users/owner/profiles')));
    await assertFails(getDocs(query(collection(db, 'users/owner/profiles'), where('linkSharing', '==', true))));
    await assertFails(getDoc(doc(db, 'users/owner')));
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDoc(doc(db, 'users/owner/blueprints/plan')));
  });

  test(`${who} can't change, add or delete anything, shared or not`, async () => {
    const db = database();
    await assertFails(updateDoc(doc(db, 'users/owner/profiles/shared'), { name: 'Changed' }));
    await assertFails(updateDoc(doc(db, 'users/owner/profiles/off'), { linkSharing: true }));
    await assertFails(deleteDoc(doc(db, 'users/owner/profiles/shared')));
    await assertFails(setDoc(doc(db, 'users/owner/profiles/new'), { name: 'New' }));
  });
}
