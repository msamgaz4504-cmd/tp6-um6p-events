import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'

const emulator = process.argv.includes('--emulator')
const projectIndex = process.argv.indexOf('--project')
const projectId = emulator ? 'demo-um6p-events' : projectIndex >= 0 && process.argv[projectIndex + 1]
if (!projectId || String(projectId).startsWith('-')) {
  console.error('Indiquez le projet explicitement : npm run seed -- --project ID_PROJET')
  process.exit(1)
}
if (emulator) process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
else if (process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Retirez FIRESTORE_EMULATOR_HOST pour cibler Firebase.')
const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() })
const db = getFirestore(app)

const events = [
  ['concert-campus', {
    title: 'Concert de fin d’année',
    description: 'Une soirée musicale organisée pour les étudiants du campus.',
    date: '2027-01-15T18:00:00+01:00',
    isFree: true, price: 0
  }],
  ['hackathon-etudiant', {
    title: 'Hackathon étudiant',
    description: 'Une journée en équipe pour prototyper des projets numériques.',
    date: '2027-02-05T09:00:00+01:00',
    isFree: true, price: 0
  }]
]
for (const [id, data] of events) {
  try {
    // Ne réinitialise jamais les votes d’un événement déjà présent.
    await db.collection('events').doc(id).create({
      ...data, date: Timestamp.fromDate(new Date(data.date)),
      yesVotes: 0, noVotes: 0,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    })
    console.log('Créé :', id)
  } catch (err) {
    if (err.code !== 6 && err.code !== 'already-exists') throw err
    console.log('Déjà présent :', id)
  }
}

