<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore'
import { auth, db, isConfigured, UNIVERSITY_DOMAINS } from './firebase'
import { castVote } from './voting'

const user = ref(null), ready = ref(false), sessionLoading = ref(isConfigured)
const events = ref([]), loading = ref(false), eventsFailed = ref(false)
const error = ref(''), success = ref(''), authLoading = ref(false)
const mode = ref('login'), email = ref(''), password = ref(''), confirmPassword = ref('')
const showPassword = ref(false), voting = ref(null), voted = ref({})
const domainHint = UNIVERSITY_DOMAINS.map(domain => '@' + domain).join(' ou ')
const voteListeners = new Map()
let unsubscribeEvents, unsubscribeAuth

function clearMessages() { error.value = ''; success.value = '' }
function setError(message) { success.value = ''; error.value = message }
function setSuccess(message) { error.value = ''; success.value = message }
function validateUniversityEmail(value) {
  const [local, domain, ...rest] = value.trim().toLowerCase().split('@')
  return Boolean(local && UNIVERSITY_DOMAINS.includes(domain) && rest.length === 0)
}

async function submitAuth() {
  if (!isConfigured || authLoading.value) return
  clearMessages()
  const e = email.value.trim().toLowerCase()
  if (!validateUniversityEmail(e)) return setError('Utilisez votre adresse universitaire ' + domainHint + '.')
  const registering = mode.value === 'register'
  if (registering && password.value.length < 6) return setError('Choisissez un mot de passe d’au moins 6 caractères.')
  if (registering && password.value !== confirmPassword.value) return setError('Les mots de passe ne correspondent pas.')
  authLoading.value = true
  try {
    if (registering) {
      await createUserWithEmailAndPassword(auth, e, password.value)
    } else { await signInWithEmailAndPassword(auth, e, password.value) }
    email.value = ''; password.value = ''; confirmPassword.value = ''
  } catch (err) {
    const messages = {
      'auth/email-already-in-use': 'Cette adresse possède déjà un compte.',
      'auth/invalid-credential': 'Adresse e-mail ou mot de passe incorrect.',
      'auth/invalid-email': 'Adresse e-mail invalide.',
      'auth/weak-password': 'Mot de passe trop faible.',
      'auth/too-many-requests': 'Trop de tentatives. Patientez quelques minutes.',
      'auth/network-request-failed': 'Impossible de joindre Firebase. Vérifiez votre connexion.'
    }
    setError(messages[err.code] || 'Impossible de terminer l’authentification. Vérifiez la configuration Firebase.')
  } finally { authLoading.value = false }
}

async function logout() {
  clearMessages()
  try { await signOut(auth) } catch { setError('Déconnexion impossible. Réessayez.') }
}

function stopEvents() {
  unsubscribeEvents?.()
  unsubscribeEvents = null
  for (const stop of voteListeners.values()) stop()
  voteListeners.clear()
  voted.value = {}
  events.value = []
}

function listenEvents(uid) {
  stopEvents()
  loading.value = true
  eventsFailed.value = false
  const q = query(collection(db, 'events'), orderBy('date', 'asc'))
  unsubscribeEvents = onSnapshot(q, snap => {
    if (user.value?.uid !== uid) return
    events.value = snap.docs.map(item => ({ ...item.data(), id: item.id }))
    const ids = new Set(events.value.map(event => event.id))
    for (const [id, stop] of voteListeners) {
      if (ids.has(id)) continue
      stop(); voteListeners.delete(id); delete voted.value[id]
    }
    // Chaque état affiché vient du vote sauvegardé, y compris après actualisation.
    for (const id of ids) {
      if (voteListeners.has(id)) continue
      const path = doc(db, 'events', id, 'votes', uid)
      voteListeners.set(id, onSnapshot(path, { includeMetadataChanges: true }, snapshot => {
        if (user.value?.uid !== uid) return
        if (snapshot.metadata.hasPendingWrites || (!snapshot.exists() && snapshot.metadata.fromCache)) return
        voted.value[id] = snapshot.exists() ? snapshot.get('vote') : false
      }, () => { if (user.value?.uid === uid) voted.value[id] = 'error' }))
    }
    loading.value = false
  }, () => {
    if (user.value?.uid !== uid) return
    loading.value = false
    eventsFailed.value = true
    setError('Impossible de charger les événements. Vérifiez Firestore et la connexion.')
  })
}

async function vote(event, choice) {
  const uid = user.value?.uid
  if (!ready.value || !uid || voting.value || voted.value[event.id] !== false) return
  clearMessages()
  voting.value = event.id
  try {
    await castVote(db, event.id, uid, choice)
    if (user.value?.uid !== uid) return
    voted.value[event.id] = choice
    setSuccess('Votre vote a été enregistré.')
  } catch (err) {
    if (user.value?.uid !== uid) return
    if (err.message === 'ALREADY_VOTED') setError('Vous avez déjà voté pour cet événement.')
    else if (err.message === 'EVENT_NOT_FOUND') setError('Cet événement n’est plus disponible.')
    else if (err.message === 'INVALID_COUNTER') setError('Les compteurs de cet événement sont mal configurés.')
    else setError('Le vote n’a pas pu être enregistré. Vérifiez votre connexion et réessayez.')
  } finally { voting.value = null }
}

onMounted(() => {
  if (!isConfigured) {
    setError('Firebase n’est pas configuré. Suivez les étapes du fichier README.')
    return
  }
  unsubscribeAuth = onAuthStateChanged(auth, account => {
    stopEvents()
    user.value = account
    ready.value = Boolean(account && validateUniversityEmail(account.email || ''))
    sessionLoading.value = false
    if (ready.value) listenEvents(account.uid)
    else loading.value = false
  }, () => {
    sessionLoading.value = false
    setError('Impossible de restaurer la session Firebase.')
  })
})
onUnmounted(() => { stopEvents(); unsubscribeAuth?.() })

function eventDate(value, options) {
  const date = value?.toDate ? value.toDate() : value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('fr-MA', { ...options, timeZone: 'Africa/Casablanca' }).format(date)
}
function yesPercent(event) {
  const yes = event.yesVotes || 0
  const total = yes + (event.noVotes || 0)
  return total ? Math.round(yes / total * 100) : 0
}
</script>



<template>
  <main class="app-shell">
    <section class="hero">
      <nav class="nav container">
        <div class="brand"><span class="brand-mark">U</span><div><strong>UM6P</strong><small>EVENTS</small></div></div>
        <div v-if="user" class="user-area"><span class="user-email">{{ user.email }}</span><button class="ghost" @click="logout">Déconnexion</button></div>
      </nav>

      <div class="hero-content container">
        <div class="hero-copy">
          <span class="eyebrow">ESPACE ÉTUDIANT · VOTE EN TEMPS RÉEL</span>
          <h1>Votre voix.<br><em>Vos événements.</em></h1>
          <p>Découvrez les événements proposés et dites simplement <strong>Yes</strong> ou <strong>No</strong>. Un étudiant, un vote par événement.</p>
        </div>
        <div class="hero-orbit" aria-hidden="true"><div class="orbit-card"><span>LIVE</span><strong>01</strong><small>VOTE PAR ÉVÉNEMENT</small></div></div>
      </div>
    </section>

    <section class="container content">
      <div v-if="error" class="alert error" role="alert">{{ error }}</div>
      <div v-if="success" class="alert success" role="status">{{ success }}</div>

      <div v-if="sessionLoading" class="loading" role="status">Chargement de la session&hellip;</div>
      <section v-else-if="!user" class="auth-card">
        <div class="auth-intro"><span class="section-number">01</span><h2>{{ mode === 'login' ? 'Se connecter' : 'Créer un compte' }}</h2><p>Utilisez votre adresse universitaire {{ domainHint }}.</p></div>
        <form @submit.prevent="submitAuth" class="auth-form">
          <label>E-mail universitaire<input v-model="email" type="email" :placeholder="'prenom.nom@uca.ac.ma'" autocomplete="email" required /></label>
          <label>Mot de passe<div class="password-wrap"><input v-model="password" :type="showPassword ? 'text' : 'password'" placeholder="••••••••" required /><button type="button" @click="showPassword = !showPassword">{{ showPassword ? 'Masquer' : 'Afficher' }}</button></div></label>
          <label v-if="mode === 'register'">Confirmer le mot de passe<input v-model="confirmPassword" type="password" placeholder="••••••••" required /></label>
          <button class="primary"  :disabled="authLoading || !isConfigured">{{ authLoading ? 'Veuillez patienter…' : mode === 'login' ? 'Se connecter →' : 'Créer mon compte →' }}</button>
        </form>
        <button class="switch" @click="mode = mode === 'login' ? 'register' : 'login'; clearMessages()">{{ mode === 'login' ? 'Pas encore de compte ? Créer un compte' : 'Déjà inscrit ? Se connecter' }}</button>
      </section>

      <section v-else-if="!ready" class="empty">
        <h2>Adresse universitaire requise</h2>
        <p>Déconnectez-vous et utilisez une adresse {{ domainHint }}.</p>
      </section>


      <template v-else>
        <div class="section-heading"><div><span class="section-number">02</span><h2>Événements proposés</h2></div><p>{{ events.length }} événement{{ events.length > 1 ? 's' : '' }}</p></div>
        <div v-if="loading" class="loading">Chargement des événements…</div>
        <div v-else-if="eventsFailed" class="empty"><button class="primary" @click="listenEvents(user.uid)">Relancer le chargement</button></div>
        <div v-else-if="!events.length" class="empty"><h3>Aucun événement pour le moment.</h3><p>Ajoutez des documents dans la collection <code>events</code> de Firestore pour les afficher ici.</p></div>
        <div v-else class="event-grid">
          <article v-for="event in events" :key="event.id" class="event-card">
            <div class="event-image" :style="event.img ? { backgroundImage: `url(${event.img})` } : {}"><span class="date-badge">{{ eventDate(event.date, { dateStyle: 'long' }) || 'Date non renseignée' }}</span></div>
            <div class="event-body">
              <div class="event-meta"><span>{{ event.isFree ? 'GRATUIT' : `${event.Price ?? event.price ?? 0} DH` }}</span><span>{{ eventDate(event.date, { timeStyle: 'short' }) }}</span></div>
              <h3>{{ event.title }}</h3><p>{{ event.description }}</p>
              <div class="vote-stats"><div><span>YES</span><strong>{{ event.yesVotes || 0 }}</strong></div><div><span>NO</span><strong>{{ event.noVotes || 0 }}</strong></div><div class="bar"><i :style="{ width: yesPercent(event) + '%' }"></i></div></div>
              <div class="vote-actions">
                <button :class="['yes', { selected: voted[event.id] === 'yes' }]" :disabled="Boolean(voting) || voted[event.id] !== false" @click="vote(event, 'yes')">✓ {{ voted[event.id] === 'yes' ? 'Voté YES' : 'YES' }}</button>
                <button :class="['no', { selected: voted[event.id] === 'no' }]" :disabled="Boolean(voting) || voted[event.id] !== false" @click="vote(event, 'no')">✕ {{ voted[event.id] === 'no' ? 'Voté NO' : 'NO' }}</button>
              </div>
              <small v-if="voted[event.id] === 'error'" role="alert">Impossible de lire votre vote. Rechargez cette page.</small>
            </div>
          </article>
        </div>
      </template>
    </section>

    <footer><div class="container"><span>UM6P EVENTS</span><span>Vue.js · Firebase Authentication · Firestore</span></div></footer>
  </main>
</template>
