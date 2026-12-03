import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDocFromServer, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { castVote } from '../src/voting.js'

let env
const eventId = 'concert'
const student = (uid, email = uid + '@um6p.ma', verified = true) =>
  env.authenticatedContext(uid, { email, email_verified: verified }).firestore()
const eventRef = db => doc(db, 'events', eventId)
const voteRef = (db, uid) => doc(db, 'events', eventId, 'votes', uid)

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-um6p-events',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') }
  })
})
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore()
    await setDoc(eventRef(db), { title: 'Concert', date: new Date(), yesVotes: 0, noVotes: 0 })
    await setDoc(doc(db, 'events', 'hackathon'), { title: 'Hackathon', date: new Date(), yesVotes: 0, noVotes: 0 })
  })
})
after(async () => { if (env) await env.cleanup() })

test('les événements exigent une session et un domaine universitaire', async () => {
  await assertFails(getDocFromServer(eventRef(env.unauthenticatedContext().firestore())))
  await assertFails(getDocFromServer(eventRef(student('alice', 'alice@example.com'))))
  await assertSucceeds(getDocFromServer(eventRef(student('alice', 'alice@um6p.ma', false))))
  await assertSucceeds(getDocFromServer(eventRef(student('bob', 'bob@uca.ac.ma', false))))
  await assertSucceeds(getDocFromServer(eventRef(student('alice'))))
})

test('les deux choix sont enregistrés et consultables par leur auteur', async () => {
  const alice = student('alice'), bob = student('bob')
  await castVote(alice, eventId, 'alice', 'yes')
  await castVote(bob, eventId, 'bob', 'no')
  const event = await getDocFromServer(eventRef(alice))
  assert.equal(event.get('yesVotes'), 1)
  assert.equal(event.get('noVotes'), 1)
  assert.equal((await getDocFromServer(voteRef(alice, 'alice'))).get('vote'), 'yes')
  await assertFails(getDocFromServer(voteRef(bob, 'alice')))
  await castVote(alice, 'hackathon', 'alice', 'no')
  assert.equal((await getDocFromServer(doc(alice, 'events', 'hackathon'))).get('noVotes'), 1)
})

test('deux transactions concurrentes du même compte donnent un seul vote', async () => {
  const alice = student('alice')
  const results = await Promise.allSettled([
    castVote(alice, eventId, 'alice', 'yes'),
    castVote(alice, eventId, 'alice', 'no')
  ])
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  const event = await getDocFromServer(eventRef(alice))
  assert.equal(event.get('yesVotes') + event.get('noVotes'), 1)
  await assert.rejects(castVote(alice, eventId, 'alice', 'no'), /ALREADY_VOTED/)
})

test('les règles exigent une transaction complète et interdisent la modification du vote', async () => {
  const db = student('alice')
  await assertFails(updateDoc(eventRef(db), { yesVotes: 1 }))
  await assertFails(setDoc(voteRef(db, 'alice'), {
    eventId, userId: 'alice', vote: 'yes', createdAt: serverTimestamp()
  }))
  await castVote(db, eventId, 'alice', 'yes')
  await assertFails(updateDoc(voteRef(db, 'alice'), { vote: 'no' }))
  await assertFails(updateDoc(eventRef(db), { yesVotes: 2 }))
})

function waitForYes(ref, count) {
  let stop, timer
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Compteur non reçu')), 8000)
    stop = onSnapshot(ref, snap => {
      if (snap.get('yesVotes') === count) resolve()
    }, reject)
  }).finally(() => { clearTimeout(timer); stop?.() })
}

test('un autre élève reçoit la mise à jour temps réel', async () => {
  const alice = student('alice'), bob = student('bob')
  await waitForYes(eventRef(bob), 0)
  await Promise.all([
    waitForYes(eventRef(bob), 1),
    castVote(alice, eventId, 'alice', 'yes')
  ])
})

