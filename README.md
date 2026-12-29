# Enchères — gestionnaire de ventes aux enchères

App locale pour une étude de commissaires de justice : gérer les ventes, les lots,
les participants, enregistrer les adjudications, et générer les factures (.pdf) et
procès-verbaux (.docx). Mono-utilisateur, sans authentification, tournant sur le
portable de l'opérateur (127.0.0.1:8080).

## Démarrer

Node >= 20.11 (le flake fournit Node 24).

```bash
npm start          # backend (sert aussi le frontend compilé) sur http://localhost:8080
npm run dev        # idem, avec rechargement à chaud (tsx watch)
npm run build      # compile le frontend (CRA) vers backend/public/
npm test           # suite de tests backend (node:test)
npm run typecheck  # tsc --noEmit sur tout le repo
```

Tests frontend : `cd frontend && CI=true npx react-scripts test --watchAll=false`.

Développement frontend seul : `cd frontend && npm start` ; le frontend appelle
le backend directement (`REACT_APP_URL`, défaut http://localhost:8080), donc le
backend doit tourner en parallèle.

Windows : `start.bat` lance le serveur et ouvre le navigateur.

## Déploiement sur le PC client (Windows)

Le PC client n'a besoin que de Node LTS, de git, et d'un checkout **sparse** du
dépôt — pas de la toolchain frontend. Le frontend compilé (`backend/public/`)
est commité dans le dépôt à des fins de déploiement.

Installation initiale (une seule fois) :

```powershell
git clone --filter=blob:none --sparse git@github.com:Whitebowfr/auctions.git
cd auctions
git sparse-checkout set /backend /types.ts /start.bat /update.bat
cd backend ; npm install --omit=dev
```

Ensuite : `start.bat` pour lancer, `update.bat` pour mettre à jour
(`git pull` + `npm install --omit=dev`). Les données (`backend/data/`) sont
localles et gitignorées : un pull ne les touche jamais.

**Avant de fusionner dans `master`** (version déployée chez le client) :
`npm run build` puis commiter `backend/public/`, sinon le client gardera
l'ancienne interface.

## Architecture

- `backend/` — Express + `tsx` (ESM, imports avec extension `.ts`). Pas de base de
  données : un fichier JSON unique (`backend/data/db.backup.json`, nom historique).
  `db.ts` met en cache en mémoire et réécrit le fichier de façon atomique
  (tmp + rename) à chaque écriture. Les lignes `participation` ne stockent que
  `clientId` : l'objet `client` des réponses API est résolu depuis la table
  `clients` au chargement (jamais persisté, pour ne pas devenir périmé). Migration automatique au démarrage via
  `DB_VERSION` (les vieilles données en snake_case sont normalisées en camelCase
  au chargement). `DATA_DIR` (env) surcharge le dossier de données — les tests
  l'utilisent pour isoler leur base.
- `frontend/` — React 18 + MUI + CRA. Le build part dans `backend/public/`
  (gitignoré), que le backend sert avec un fallback SPA.
- `types.ts` — types partagés backend/frontend (racine du repo).
- Routes : `/api/clients`, `/api/encheres`, `/api/lots`, `/api` (participations
  imbriquées). Les réponses d'erreur sont `{ message }`, en français — les
  messages français font partie du contrat testé.

## Conventions et pièges

- **UI en français.** Tout texte visible et tout message d'erreur est en français.
- **client id ≠ participation id.** Les endpoints participants sont indexés par
  *client id* (`/encheres/:id/participants/:clientId`), alors que les lignes de
  la table `participation` ont leur propre `id`. Ne jamais melanger les deux —
  c'est la source des bugs les plus coûteux déjà corrigés (transfert de
  participants, sélection des lots à facturer). Un test de non-régression existe
  dans `frontend/src/utils/participantUtils.test.ts`.
- **Calcul des prix (facture)** : chaque prix adjugé est **TTC** (sa TVA
  incluse = `prix × 0,2/1,2` ; la facture affiche une colonne « Dont TVA » par
  lot). Les honoraires (% du total TTC des lots, défaut 11,9 %) sont eux aussi
  **TTC** : leur TVA est incluse dans le montant des honoraires
  (`honoraires × 0,2/1,2`), pas ajoutée. Total = total TTC des lots + honoraires
  TTC (+ frais en sus éventuels, HT avec TVA 20 % ajoutée). Implémentation :
  `computeBillTotals` dans `frontend/src/utils/formatters.ts`.
- **Frais de vente** : le taux (défaut 11,9 %) est fourni par le backend
  (`normalizeEnchere` dans `db.ts`). Ne pas le recopier côté frontend.
- **Garde-fous métier** : on ne supprime ni un client ni un participant ayant des
  lots adjugés (sauf `DELETE /api/participation/:id?force=true`). Le transfert de
  participants entre ventes passe par `POST /api/encheres/:id/participants/transfer`
  (une seule écriture : la liste cible est remplacée en entier).
- **Tri des lots** : les numéros de catalogue acceptent les suffixes français
  (9, 9bis, 9ter, 9quater) — voir `frontend/src/utils/lotSorting.ts`. Le backend
  l'importe en relatif : le fichier ne peut pas monter à la racine, car CRA
  interdit aux imports de valeur de sortie de `frontend/src/` (ModuleScopePlugin).
- Le serveur écoute uniquement sur 127.0.0.1 : ne pas exposer le port sans
  ajouter d'authentification (aucune n'existe).
- Les données réelles (`backend/data/`) sont gitignorées ; ne jamais commit er
  une db ni la réinitialiser.

## Branches

`dev` est la branche de travail ; `master` porte la version déployée sur le PC
du client. Travailler sur `dev`, fusionner dans `master` à chaque livraison.

## Idées en attente

Ancien todo list (plutôt que de le perdre) : cliquabilité des tuiles de la page
principale, alignement du bouton « ajouter », tableau récap plus large,
compilation en un seul .exe, « bouton ajouter ne marche plus » et « flèche
retour du navigateur » à revérifier. Voir l'historique git de l'ancien README.