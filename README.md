# 🧒 Collection Enfants (TMDB) — Addon Stremio / Nuvio

Addon auto-hébergé avec une **page de configuration façon Okoo** : chaque utilisateur
colle sa propre clé TMDB et choisit une tranche d'âge, puis obtient un lien
d'installation personnalisé pour Nuvio.

4 catalogues, **100% en français**, avec les vraies affiches françaises quand elles
existent sur TMDB :

- 🎬 **Films pour Enfants** (Animation + Famille)
- 📺 **Séries pour Enfants** (Animation + Kids)
- 🇯🇵 **Films d'Animés** (Animation, origine Japon)
- 🇯🇵 **Séries Animés** (Animation, origine Japon)

Chaque tranche d'âge exclut automatiquement certains genres TMDB jugés inadaptés
(horreur, thriller, guerre, crime, mystère…) :

| Tranche | Âge | Filtrage |
|---|---|---|
| 🐣 Les Petits | 3-5 ans | le plus strict + tag Famille/Jeunesse obligatoire sur les Animés |
| 🦊 Les Moyens | 6-9 ans | modéré + tag Famille/Jeunesse obligatoire sur les Animés |
| 🦁 Les Grands | 10-12 ans | léger |
| 🌈 Toute la Famille | Tous âges | horreur/thriller exclus seulement |

**Sécurité du filtrage — 3 couches indépendantes, quelle que soit la tranche :**
1. Genres exclus côté TMDB (`without_genres`, logique OU) : horreur, thriller, guerre, crime, mystère…
2. Mots-clés exclus côté TMDB (`without_keywords`, logique OU) : harem, ecchi, hentai, nudité, inceste, érotique — résolus dynamiquement via l'API `/search/keyword`, donc jamais codés en dur avec un mauvais ID.
3. Re-filtrage côté serveur sur les résultats reçus (y compris pour la recherche, qui ne passe pas par les filtres `discover`) : tout titre encore taggé avec un genre exclu est retiré avant l'affichage.

Pour les catalogues **Animés** (origine Japon), les tranches Petits/Moyens exigent en plus
que le titre porte le tag TMDB Famille (films) / Jeunesse (séries) — l'origine japonaise
et le genre Animation seuls ne suffisent jamais à les considérer adaptés à un jeune public.

**La recherche est filtrée aussi**, mais l'API TMDB `/search` ne supporte pas
`without_keywords` (seul `/discover` le supporte) : le filtre par genres et l'exigence
Famille/Jeunesse s'y appliquent nativement, et pour le blocage harem/ecchi/hentai, chaque
résultat de recherche est vérifié individuellement (appel `/keywords` par titre) avant
d'être affiché — un peu plus lent qu'en navigation classique, mais tout aussi sûr.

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
2. Choisis la tranche d'âge des enfants (Petits / Moyens / Grands / Toute la famille).
3. Clique sur **"Créer ma collection"** → un lien d'installation personnalisé est généré.
4. Clique sur **"Installer dans Nuvio / Stremio"**, ou copie le lien du manifest et
   colle-le dans Nuvio → Addons → "Ajouter un addon via URL".

La clé et l'âge sont encodés directement dans l'URL du manifest (aucune base de
données, aucun stockage serveur) : `https://ton-domaine/<config>/manifest.json`.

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

D'autres hébergeurs gratuits fonctionnent aussi très bien : Railway, Fly.io, Cyclic,
Vercel (avec un léger wrapper serverless), ou même un Raspberry Pi / NAS chez toi.

Chaque membre de la famille (ou chaque enfant) peut générer **son propre lien**
avec sa propre tranche d'âge — ils utilisent tous le même serveur déployé.

## 4. Structure du projet

```
nuvio-kids-tmdb-addon/
├── server.js         → serveur Express : manifest/catalog/meta + routes de config
├── tmdb.js            → tous les appels à l'API TMDB (cache mémoire, clé par requête)
├── catalogs.js         → définition des 4 catalogues + tranches d'âge (genres exclus)
├── config.js            → encodage/décodage base64url de la config dans l'URL
├── public/
│   └── configure.html    → page de configuration (clé + âge), style "Okoo"
├── package.json
└── README.md
```

## 5. Personnaliser

- **Ajouter/retirer un catalogue** : édite `catalogs.js` → tableau `CATALOGS`
  (genres TMDB : https://developer.themoviedb.org/reference/genre-movie-list).
- **Ajuster le filtrage par âge** : édite `AGE_BANDS` dans `catalogs.js`
  (`excludeMovieGenres` / `excludeTVGenres`).
- **Changer le style de la page de config** : tout est dans
  `public/configure.html` (CSS inline, facile à recolorer).

## 6. Limites connues

- Pas de flux vidéo (stream) fourni : addon de **métadonnées/catalogue** uniquement.
- Le filtrage par âge se base sur les genres TMDB (pas de certification officielle
  par pays) : c'est une aide à la découverte, pas un contrôle parental garanti.
- La clé TMDB est transportée en clair dans l'URL du manifest (comme le veut le
  protocole Stremio/Nuvio) : ne partage pas ce lien publiquement si tu préfères
  garder ta clé privée.
