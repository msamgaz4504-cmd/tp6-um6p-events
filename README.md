
# UM6P Events — TP 6 DBJS

**Réalisé par : Meryem SAMGAZ et Maroua OUFIK**

Application web qui permet aux étudiants de consulter les événements universitaires et de voter **Yes** ou **No**. Chaque étudiant peut voter une seule fois par événement, et les résultats se mettent à jour en temps réel.

**Application en ligne :** [UM6P Events](https://tp6-um6p-events.web.app)

## Technologies

- **Vue.js et Vite** : interface web
- **Firebase Authentication** : inscription et connexion par e-mail universitaire (`@um6p.ma` ou `@uca.ac.ma`)
- **Cloud Firestore** : événements, votes et compteurs en temps réel
- **Firebase Hosting** : déploiement

## Lancement local

Copier `.env.example` vers `.env` et renseigner la configuration de l’application Web Firebase. Dans le dossier du projet, exécuter `npm install`, puis `npm run dev`.
