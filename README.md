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

## Fonctionnement

- Au lancement, l'app vérifie immédiatement tes horaires sur Notion.
- Elle revérifie automatiquement à chaque fois que tu la rouvres ou reviens
  dessus, et toutes les 5 minutes si elle reste ouverte.
- Un bouton de rafraîchissement manuel est disponible en haut à droite.
- Les derniers horaires connus restent affichés hors connexion (mise en
  cache locale sur le téléphone).

## Développement local

```bash
npm install
cp .env.example .env.local   # puis renseigne NOTION_TOKEN et NOTION_DATABASE_ID
npm run dev
```

Ouvre http://localhost:3000.
