# Mes Horaires

Application mobile (PWA) qui affiche en direct tes horaires de travail
depuis une base de données Notion. Elle se met à jour automatiquement
à chaque ouverture et toutes les 5 minutes tant qu'elle reste ouverte.

## 1. Créer une intégration Notion

1. Va sur https://www.notion.so/profile/integrations et clique sur
   **New integration**.
2. Donne-lui un nom (ex: "Mes Horaires"), associe-la à ton workspace, puis
   crée-la.
3. Copie le **Internal Integration Secret** — c'est ta valeur `NOTION_TOKEN`.

## 2. Partager ta base d'horaires avec l'intégration

1. Ouvre ta base de données Notion contenant tes horaires.
2. Clique sur **···** (en haut à droite) > **Connexions** (Connections) >
   cherche et ajoute l'intégration créée à l'étape 1.
3. Copie l'ID de la base : dans l'URL de la base
   `https://www.notion.so/xxxxxxxx?v=...`, la partie `xxxxxxxx` (32
   caractères, avec ou sans tirets) est ton `NOTION_DATABASE_ID`.

## 3. Vérifier les noms de colonnes

Par défaut, l'app cherche ces colonnes dans ta base :

- `Date`
- `Heure de début`
- `Heure de fin`
- le titre de la ligne (colonne "titre" de la base) pour le nom du poste

Si tes colonnes portent d'autres noms, tu peux les préciser avec des
variables d'environnement (voir `.env.example`) : `NOTION_PROP_DATE`,
`NOTION_PROP_START`, `NOTION_PROP_END`, `NOTION_PROP_TITLE`.

## 4. Déployer (gratuit, avec Vercel)

1. Pousse ce projet sur GitHub (déjà fait si tu es sur la branche
   `claude/notion-schedule-mobile-app-mtjdmx`).
2. Va sur https://vercel.com/new et importe le repo.
3. Dans **Environment Variables**, ajoute `NOTION_TOKEN` et
   `NOTION_DATABASE_ID` (et les `NOTION_PROP_*` si besoin).
4. Clique sur **Deploy**. Tu obtiens une URL du type
   `https://mes-horaires.vercel.app`.

## 5. Installer sur ton téléphone

- **iPhone (Safari)** : ouvre l'URL, appuie sur l'icône de partage
  (carré avec une flèche), puis **Sur l'écran d'accueil**.
- **Android (Chrome)** : ouvre l'URL, menu **⋮**, puis
  **Installer l'application** (ou **Ajouter à l'écran d'accueil**).

L'app s'ouvre alors en plein écran comme une vraie application, avec sa
propre icône.

## 6. (Optionnel) Synchroniser automatiquement avec Google Agenda

À chaque vérification (ouverture de l'app, toutes les 5 min, bouton
rafraîchir), l'app peut aussi créer/mettre à jour/supprimer automatiquement
les événements correspondants dans ton Google Agenda pour qu'il reflète
toujours exactement Notion. Ça demande de créer un petit projet Google Cloud
gratuit (une fois) :

1. Va sur https://console.cloud.google.com/, crée un nouveau projet (nom
   libre, ex: "Mes Horaires").
2. **APIs & Services > Library** : cherche **Google Calendar API** et
   active-la.
3. **APIs & Services > OAuth consent screen** :
   - Type d'utilisateur : **External**.
   - Renseigne le nom de l'app, ton email de support et ton email de contact
     développeur (les seuls champs obligatoires).
   - Sur l'écran des scopes, tu peux passer sans en ajouter (l'app le
     demandera directement lors de la connexion).
   - Une fois créé, mets le statut de publication sur **In production**
     (bouton "Publish app"). C'est important : sans ça, l'autorisation
     expire au bout de 7 jours. Comme l'app n'est utilisée que par toi,
     pas besoin de passer par la vérification Google — tu verras un écran
     "Google n'a pas vérifié cette application" lors de la connexion,
     c'est normal, clique sur **Paramètres avancés > Accéder à Mes Horaires
     (non sécurisé)**.
4. **APIs & Services > Credentials > Create Credentials > OAuth client ID** :
   - Type d'application : **Web application**.
   - Dans **Authorized redirect URIs**, ajoute :
     `https://TON-DOMAINE.vercel.app/api/google/callback`
     (remplace par ton vrai domaine Vercel), et si tu testes en local :
     `http://localhost:3000/api/google/callback`.
   - Crée, puis copie le **Client ID** et le **Client Secret**.
5. Sur Vercel, ajoute les variables d'environnement `GOOGLE_CLIENT_ID` et
   `GOOGLE_CLIENT_SECRET` avec ces valeurs, puis redéploie.
6. Ouvre `https://TON-DOMAINE.vercel.app/api/google/auth` dans ton
   navigateur, connecte-toi avec le compte Google dont tu veux utiliser
   l'agenda, accepte l'accès. La page finale affiche un **refresh token** :
   copie-le dans la variable d'environnement `GOOGLE_REFRESH_TOKEN` sur
   Vercel, puis redéploie une dernière fois.

C'est tout : à partir de là, chaque vérification des horaires pousse aussi
les événements dans ton agenda principal (modifiable via
`GOOGLE_CALENDAR_ID` si tu préfères un agenda dédié). Les événements créés
par l'app sont marqués discrètement pour que la synchronisation puisse les
retrouver et les supprimer proprement s'ils disparaissent de Notion — les
autres événements de ton agenda ne sont jamais touchés.

Par défaut les événements sont créés dans le fuseau `Europe/Paris`
(modifiable via `GOOGLE_CALENDAR_TIMEZONE`). Si Notion ne précise qu'une
heure de début ou de fin, l'app suppose un quart de 8h ; si aucune heure
n'est précisée, l'événement est créé en "journée entière".

## Fonctionnement

- Au lancement, l'app vérifie immédiatement tes horaires sur Notion.
- Elle revérifie automatiquement à chaque fois que tu la rouvres ou reviens
  dessus, et toutes les 5 minutes si elle reste ouverte.
- Un bouton de rafraîchissement manuel est disponible en haut à droite.
- Les derniers horaires connus restent affichés hors connexion (mise en
  cache locale sur le téléphone).
- Si Google Agenda est configuré, chaque vérification synchronise aussi
  l'agenda ; sinon un bouton "Connecter Google Agenda" s'affiche dans l'app.

## Développement local

```bash
npm install
cp .env.example .env.local   # puis renseigne NOTION_TOKEN et NOTION_DATABASE_ID
npm run dev
```

Ouvre http://localhost:3000.
