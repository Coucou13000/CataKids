# 🧒 Catalogue Enfants — Addon Stremio / Nuvio

Addon auto-hébergé avec une **page de configuration façon Okoo** : chaque personne
colle sa propre clé TMDB, choisit une tranche d'âge et quelques options, puis obtient
un **lien d'installation personnalisé et indépendant**. Tu peux en générer plusieurs
(un par enfant, ou pour quelqu'un d'autre) : chacun fonctionne séparément, sans
interférer avec les autres.

Catalogues, **100% en français**, avec les vraies affiches françaises quand elles
existent sur TMDB :

- 🎬📺 **Enfants** (Animation + Famille/Jeunesse)
- 🇯🇵 **Animés** (Animation, origine Japon)
- 🎥 **Documentaires** *(Minots et plus, désactivable par le parent)*
- ⭐ **Ma Sélection** *(optionnel : une liste TMDB créée à la main par le parent)*

Chaque tranche d'âge exclut automatiquement certains genres TMDB jugés inadaptés
(horreur, thriller, guerre, crime, mystère…) :

| Tranche | Âge | Filtrage |
|---|---|---|
| 🐣 Les Pitchouns | 3-5 ans | le plus strict + tag Famille/Jeunesse obligatoire sur les Animés + pas de Documentaires |
| 🦊 Les Minots | 6-9 ans | modéré + tag Famille/Jeunesse obligatoire sur les Animés |
| 🦁 Les Grands Minots | 10-12 ans | léger |
| 🌈 Tous les Minots | Tous âges | horreur/thriller exclus seulement |

**Sécurité du filtrage — 4 couches indépendantes, quelle que soit la tranche :**
1. **Genre requis (obligatoire, y compris en recherche)** : chaque catalogue exige que le titre porte TOUS les genres qui le définissent. C'est ce qui empêche une recherche texte libre ("sex" par exemple) de faire remonter n'importe quel titre juste parce qu'aucun genre "interdit" ne matchait.
2. Genres exclus côté TMDB (`without_genres`, logique OU) : horreur, thriller, guerre, crime, mystère…
3. Mots-clés exclus côté TMDB (`without_keywords` en navigation, vérification titre par titre en recherche) : harem, ecchi, hentai, nudité, inceste, érotique.
4. Filtre textuel de secours sur le titre (regex) — au cas où TMDB aurait mal catégorisé un titre (base communautaire, parfois imparfaite).

**🔒 Mode strict** — désactive complètement la recherche libre (recommandé pour les
plus jeunes). **🚫 Liste noire personnelle** — bannir un titre précis par son ID TMDB.
**⭐ Ma Sélection** — un catalogue basé sur une liste TMDB créée à la main par le
parent, zéro filtre algorithmique. **🔀 Tri** — Popularité / Mieux notés / Nouveautés,
sélectionnable directement dans Nuvio. Tout ça se configure dans "Options avancées"
sur `/configure`.

**🔀 Rotation quotidienne du contenu.** Par défaut (tri "Popularité"), le point de
départ du classement tourne chaque jour sur 5 pages différentes — ça évite l'effet
"toujours les mêmes titres ultra-populaires" (ex. Pokémon qui écrase tout le reste
dans les Animés) tout en gardant une pagination cohérente pendant qu'on scrolle.

Cet addon fournit uniquement **catalogue + fiches détaillées** (pas de liens de
streaming) : il se combine avec tes addons de streaming habituels dans Nuvio,
exactement comme Cinemeta.

---

## 1. Installation locale

```bash
cd nuvio-kids-tmdb-addon
npm install
npm start
```

Le serveur démarre sur `http://127.0.0.1:7000`.
Ouvre la page de configuration : **http://127.0.0.1:7000/configure**

## 2. Utiliser la page de configuration

1. Colle une clé TMDB (gratuite, voir ci-dessous) — elle est vérifiée en direct.
2. Choisis la tranche d'âge des minots, active/désactive la recherche libre et les
   documentaires, ajuste les options avancées si besoin.
3. Clique sur **"Créer ma collection"** → un lien d'installation personnalisé est généré.
4. Clique sur **"Installer dans Nuvio / Stremio"**, ou copie le lien et colle-le dans
   Nuvio → Addons → "Ajouter un addon via URL".

La clé et les réglages sont encodés directement dans l'URL du manifest (aucune base de
données, aucun stockage serveur) : `https://ton-domaine/<config>/manifest.json`.

**Envoyer ce lien à quelqu'un d'autre :** ça fonctionne, et sa configuration lui est
propre — si toi ou lui modifiez vos réglages respectifs plus tard, ça n'affecte pas
l'autre personne (contrairement à un stockage partagé sur le serveur).

**Modifier une config existante :** dans Nuvio, le bouton "⚙️ Configure" sur l'addon
déjà installé rouvre directement `/configure` avec tous les champs préremplis (clé,
âge, options...) — modifie ce qu'il faut et reclique sur "Créer ma collection" pour
générer le lien mis à jour. ⚠️ Comme la config est encodée dans l'URL et non stockée
sur le serveur, ce nouveau lien est différent de l'ancien : il faut réinstaller avec
ce nouveau lien pour que Nuvio applique le changement (l'ancien lien continue de
fonctionner tel quel, avec les anciens réglages).

### Récupérer une clé TMDB (gratuite)

1. Crée un compte sur https://www.themoviedb.org/
2. Va dans **Paramètres → API** : https://www.themoviedb.org/settings/api
3. Demande une clé "Developer" (gratuite), copie la **clé API (v3 auth)**.

## 3. Déployer en ligne (gratuit) — exemple avec Render.com

1. Pousse ce dossier sur un repo GitHub.
2. Sur https://render.com → New → Web Service → connecte ton repo.
3. Build command : `npm install` — Start command : `npm start`.
4. Une fois déployé, va sur `https://ton-addon.onrender.com/configure` pour générer
   ton lien personnalisé.

D'autres hébergeurs gratuits fonctionnent aussi très bien : Railway, Fly.io,
Vercel (avec un léger wrapper serverless), ou même un Raspberry Pi / NAS chez toi.

Chaque membre de la famille (ou chaque enfant) peut générer **son propre lien**
avec sa propre tranche d'âge — ils utilisent tous le même serveur déployé, mais
fonctionnent indépendamment.

## 4. Structure du projet

```
nuvio-kids-tmdb-addon/
├── server.js         → serveur Express : manifest/catalog/meta + routes de config
├── tmdb.js            → tous les appels à l'API TMDB (cache mémoire, clé par requête)
├── catalogs.js         → définition des catalogues + tranches d'âge (genres exclus)
├── config.js            → encodage/décodage base64url de la config dans l'URL
├── public/
│   ├── configure.html    → page de configuration (clé + âge), style "Okoo"
│   ├── favicon.svg, favicon.ico, favicon-*.png, apple-touch-icon.png
│   └── icon-192.png, icon-512.png → aussi utilisée comme logo de l'addon dans Nuvio
├── package.json
└── README.md
```

## 5. Personnaliser

- **Ajouter/retirer un catalogue** : édite `catalogs.js` → tableau `CATALOGS`
  (genres TMDB : https://developer.themoviedb.org/reference/genre-movie-list).
- **Ajuster le filtrage par âge** : édite `AGE_BANDS` dans `catalogs.js`.
- **Changer la vitesse de rotation du contenu** : `ROTATION_SPAN` dans `server.js`.
- **Changer le style de la page de config** : tout est dans
  `public/configure.html` (CSS inline, facile à recolorer).

## 6. Limites connues

- Pas de flux vidéo (stream) fourni : addon de **métadonnées/catalogue** uniquement.
- Le filtrage par âge se base sur les genres TMDB (pas de certification officielle
  par pays) : c'est une aide à la découverte, pas un contrôle parental garanti.
- La clé TMDB est transportée en clair dans l'URL du manifest (comme le veut le
  protocole Stremio/Nuvio) : ne partage pas ce lien publiquement si tu préfères
  garder ta clé privée.
- Modifier des réglages génère un **nouveau lien** à réinstaller (la config n'étant
  pas stockée côté serveur, il n'y a pas de mise à jour "en place" d'un lien déjà
  installé) — l'ancien lien continue de fonctionner avec ses anciens réglages tant
  que tu ne le remplaces pas.
- Les catalogues "Ma Sélection" perso (via l'API TMDB v3 sans OAuth) ne supportent
  que les films, pas les séries.
