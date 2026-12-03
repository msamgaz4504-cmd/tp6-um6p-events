# TP 6 DBJS — UM6P Events

Application Web d’inscription et de vote pour des événements universitaires.  
**Réalisé par : Samgaz Meryem**

## Fonctionnement

- **Vue 3 + Vite** : interface responsive, connexion, inscription, liste des événements et résultats.
- **Firebase Authentication** : inscription et connexion par e-mail universitaire. Domaines autorisés : `um6p.ma` et `uca.ac.ma` ; aucun lien de confirmation à ouvrir.
- **Cloud Firestore** : lecture en temps réel, un seul vote Yes/No par compte et par événement, y compris après reconnexion. La transaction et les règles garantissent que le vote et le compteur correspondant sont enregistrés ensemble.
- **Firebase Hosting** : déploiement du dossier `dist`.

## 1. Configuration Firebase

Prérequis : **Node.js 22.12+** ou **24 LTS** et npm. Java 21 est requis uniquement pour l’émulateur Firestore.

1. Dans [Firebase Console](https://console.firebase.google.com/), créer ou sélectionner un projet.
2. Ajouter une **application Web** et récupérer sa configuration SDK.
3. Dans **Authentication → Sign-in method**, activer **Email/Password**.
4. Créer une base **Cloud Firestore** par défaut, en mode natif.
5. Dans le dossier contenant `package.json`, exécuter dans PowerShell :

```powershell
npm install
Copy-Item .env.example .env
```

Remplacer les valeurs de `.env` par celles de l’application Web. Ne pas ajouter le fichier `.env` ni une clé de compte de service au dépôt. Si le domaine réel des étudiants diffère, changer **à la fois** `UNIVERSITY_DOMAINS` dans `src/firebase.js` et la fonction `student()` de `firestore.rules` avant de déployer. Autoriser `localhost` dans les domaines Authentication si nécessaire pour tester depuis le navigateur en local.

## 2. Mettre en ligne et ajouter des événements

```powershell
npx firebase login
npx firebase use --add
npm run build
npx firebase deploy --only firestore,hosting
```

Choisir le même projet que dans `.env`. Le terminal affiche l’URL **Hosting URL** à partager. Dans **Firestore → Data**, créer la collection `events`, puis au moins deux documents de démonstration :

| Champ | Type Firestore | Exemples |
| --- | --- | --- |
| `title` | string | Concert de fin d’année / Hackathon étudiant |
| `description` | string | Soirée musicale sur le campus / Journée de prototypage |
| `date` | timestamp | 15/01/2027 à 18h00 / 05/02/2027 à 09h00 |
| `yesVotes`, `noVotes` | number — entier | 0 chacun sur un nouvel événement |
| `isFree` | boolean, facultatif | true |
| `price` | number, facultatif | 0 pour un événement gratuit |
| `img` | string, facultatif | URL de l’image |
| `createdAt`, `updatedAt` | timestamp, facultatif | Date de création / mise à jour éditoriale |

Ne pas réinitialiser les compteurs d’un événement utilisé. Chaque vote est stocké dans `events/{eventId}/votes/{uid}`, avec `eventId`, `userId`, `vote` et `createdAt`. Le sujet permet d’adapter le schéma proposé.

Alternative : le peuplement automatique utilise les Application Default Credentials d’un compte autorisé en écriture sur le projet. Il crée les documents manquants sans écraser ceux qui existent.

```powershell
npm run seed -- --project ID_DU_PROJET
```

## 3. Test de recette avant le rendu

1. Sur l’URL Firebase, essayer une adresse hors université : l’interface doit la refuser.
2. Créer un compte avec une adresse universitaire et un mot de passe. Se déconnecter puis se reconnecter.
3. Vérifier que les deux événements affichent chacun un titre, une description, une date et les compteurs.
4. Ouvrir une fenêtre normale et une autre en navigation privée avec **deux comptes universitaires**. Voter Yes avec le premier : seul Yes augmente, y compris dans la fenêtre du second sans recharger. Voter No avec le second : seul No augmente.
5. Actualiser puis se reconnecter avec le premier compte : son vote doit rester visible et les boutons doivent rester verrouillés pour cet événement. Le même compte peut encore voter sur l’autre événement.
6. Ouvrir la page sur mobile ou avec le mode responsive du navigateur et vérifier que le formulaire et les boutons restent utilisables.

## 4. Démonstration locale sans compte Firebase réel

Terminal 1 :

```powershell
npm install
npm run emulators
```

Terminal 2, une fois les émulateurs démarrés :

```powershell
npm run seed:emulator
$env:VITE_USE_EMULATORS = 'true'
npm run dev
```

Créer une adresse de test, par exemple `alice@um6p.ma`, et choisir un mot de passe. Aucun courriel n’est envoyé. Les comptes et événements sont locaux. Ce mode n’est pas activé sur le site publié.

Pour exécuter les tests des règles et de la transaction, arrêter les émulateurs déjà ouverts et lancer `npm test`. Premier lancement : la CLI doit pouvoir télécharger le binaire de l’émulateur.

## 5. Partager le code sur GitHub

Créer un dépôt GitHub vide, puis, depuis la racine du projet :

```powershell
git init
git add .
git status --short
git commit -m "Rendre le TP6 UM6P Events"
git branch -M main
git remote add origin https://github.com/VOTRE_COMPTE/tp6-um6p-events.git
git push -u origin main
```

Vérifier dans `git status` que les sources, les règles, le README, les tests et le **vrai** `package-lock.json` généré par `npm install` sont inclus, sans `.env`, clés privées, `node_modules` ni `dist`. Si le dépôt est privé, donner au professeur l’accès au code. Pour le rendu, transmettre **les deux liens** : dépôt GitHub et Firebase Hosting.


## Application déployée

https://tp6-um6p-events.web.app
