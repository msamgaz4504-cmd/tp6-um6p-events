import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'

// Le document de vote a pour ID l'UID : deux transactions concurrentes
// ne peuvent pas enregistrer deux votes du même compte pour cet événement.
export function castVote(db, eventId, uid, choice) {
  if (choice !== 'yes' && choice !== 'no') throw new Error('INVALID_CHOICE')
  const eventRef = doc(db, 'events', eventId)
  const voteRef = doc(eventRef, 'votes', uid)
  return runTransaction(db, async tx => {
    const [event, vote] = await Promise.all([tx.get(eventRef), tx.get(voteRef)])
    if (!event.exists()) throw new Error('EVENT_NOT_FOUND')
    if (vote.exists()) throw new Error('ALREADY_VOTED')
    const field = choice === 'yes' ? 'yesVotes' : 'noVotes'
    const current = event.get(field)
    if (!Number.isSafeInteger(current) || current < 0) throw new Error('INVALID_COUNTER')
    tx.update(eventRef, { [field]: current + 1 })
    tx.set(voteRef, { eventId, userId: uid, vote: choice, createdAt: serverTimestamp() })
  })
}

