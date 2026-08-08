require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const tmdb = require('./tmdb');
const {
  CATALOGS, AGE_BANDS, BLOCKED_KEYWORD_TERMS, SORT_OPTIONS, CUSTOM_LIST_CATALOG,
  getAgeBand, getSortOption
} = require('./catalogs');
const { encodeConfig, decodeConfig } = require('./config');

const app = express();
const PORT = process.env.PORT || 7000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Page d'accueil / configuration
// ---------------------------------------------------------------------------
app.get('/', (req, res) => res.redirect('/configure'));
app.get('/configure', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'configure.html'));
});

// Route indispensable pour que le bouton "⚙️ Configure" d'un addon déjà installé dans
// Nuvio/Stremio fonctionne : ce bouton ouvre {base-du-manifest-installé}/configure,
// c'est-à-dire /<config>/configure ici. Sans cette route, Nuvio affichait "Cannot GET".
// On sert la même page ; c'est le JS côté client qui détecte le segment <config> dans
// l'URL et précharge les réglages correspondants (voir public/configure.html).
app.get('/:config/configure', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'configure.html'));
});

// Petite API utilitaire utilisée par la page de configuration (JS front)
// pour construire le lien final sans exposer de logique métier côté client.
app.get('/api/build-link', (req, res) => {
  const { key, age, noSearch, excludedIds, listId, documentaries } = req.query;
  if (!key || !age || !AGE_BANDS[age]) {
    return res.status(400).json({ error: 'Paramètres manquants ou invalides.' });
  }
  const parsedExcluded = (excludedIds || '')
    .split(',')
    .map(s => parseInt(s.trim(), 10))
    .filter(n => !Number.isNaN(n));

  const configStr = encodeConfig({
    k: key,
    a: age,
    s: noSearch === '1',
    x: parsedExcluded,
    l: (listId || '').trim(),
    d: documentaries !== '0'
  });
  const base = `${req.protocol}://${req.get('host')}`;
  const manifestUrl = `${base}/${configStr}/manifest.json`;
  const stremioLink = manifestUrl.replace(/^https?:\/\//, 'stremio://');
  res.json({ manifestUrl, stremioLink });
});

// ---------------------------------------------------------------------------
// Manifest "nu" (sans config) : indique à Stremio/Nuvio qu'une configuration
// est nécessaire et redirige automatiquement vers /configure.
// ---------------------------------------------------------------------------
function baseManifest(req) {
  const base = `${req.protocol}://${req.get('host')}`;
  return {
    id: 'org.nuvio.catalogue.enfants',
    version: '2.0.0',
    name: 'Catalogue Enfants',
    description:
      "Films, séries, animés et documentaires pour enfants — catalogues et fiches en français, filtrés selon l'âge, affiches TMDB de qualité.",
    logo: `${base}/icon-512.png`,
    resources: ['catalog', 'meta'],
    types: ['movie', 'series'],
    idPrefixes: ['tmdb:'],
    catalogs: [],
    behaviorHints: { configurable: true, configurationRequired: true }
  };
}

app.get('/manifest.json', (req, res) => {
  res.json(baseManifest(req));
});

// ---------------------------------------------------------------------------
// Manifest configuré (avec clé + âge + options encodés dans l'URL)
// ---------------------------------------------------------------------------
app.get('/:config/manifest.json', (req, res) => {
  const cfg = decodeConfig(req.params.config);
  if (!cfg) return res.status(400).json(baseManifest(req));

  const band = getAgeBand(cfg.age);
  const showDocumentaries = cfg.documentaries && cfg.age !== 'petits';

  const manifest = {
    ...baseManifest(req),
    name: `Catalogue Enfants — ${band.label}${cfg.noSearch ? ' 🔒' : ''}`,
    description: cfg.noSearch
      ? `Films, séries, animés et documentaires pour enfants (${band.range}) — en français, avec les bonnes affiches TMDB. Mode strict : recherche libre désactivée, navigation par catalogues uniquement.`
      : `Films, séries, animés et documentaires pour enfants (${band.range}) — en français, avec les bonnes affiches TMDB.`,
    behaviorHints: { configurable: true, configurationRequired: false },
    catalogs: [
      ...CATALOGS
        .filter(c => !c.isDocumentary || showDocumentaries)
        .map(c => ({
          id: c.id,
          type: c.type,
          name: `${c.name} ${band.emoji}`,
          extra: [
            { name: 'skip', isRequired: false },
            // En mode strict, on ne déclare même pas l'extra "search" : Stremio/Nuvio
            // n'affiche alors aucun champ de recherche pour ce catalogue.
            ...(cfg.noSearch ? [] : [{ name: 'search', isRequired: false }]),
            { name: 'genre', isRequired: false, options: c.extraGenres.map(g => g.name) },
            { name: 'tri', isRequired: false, options: SORT_OPTIONS.map(s => s.name) }
          ]
        })),
      // "Ma Sélection ⭐" n'apparaît que si le parent a renseigné une liste TMDB perso.
      ...(cfg.customListId
        ? [{
            id: CUSTOM_LIST_CATALOG.id,
            type: CUSTOM_LIST_CATALOG.type,
            name: `${CUSTOM_LIST_CATALOG.name} ⭐`,
            extra: [{ name: 'skip', isRequired: false }]
          }]
        : [])
    ]
  };
  res.json(manifest);
});

// ---------------------------------------------------------------------------
// Utilitaires communs catalog/meta
// ---------------------------------------------------------------------------
async function mapWithLimit(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(new Array(Math.min(limit, items.length)).fill(0).map(worker));
  return results;
}

function genreNameToValue(catalogConfig, genreName) {
  if (!genreName) return '';
  const found = catalogConfig.extraGenres.find(g => g.name === genreName);
  return found ? found.value : '';
}

function parsePipeList(str) {
  if (!str) return [];
  return str.split('|').map(n => parseInt(n, 10)).filter(n => !Number.isNaN(n));
}

function parseCommaList(str) {
  if (!str) return [];
  return str.split(',').map(n => parseInt(n, 10)).filter(n => !Number.isNaN(n));
}

// Nombre de "pages" TMDB différentes sur lesquelles on fait tourner le point de départ
// de chaque catalogue — casse l'effet "toujours les mêmes titres ultra-populaires en
// premier" (ex. Pokémon qui écrase tout le reste dans les Animés) sans rendre la
// pagination incohérente pendant qu'on scrolle.
const ROTATION_SPAN = 5;

function getRotatedPage(skip) {
  const dayIndex = Math.floor(Date.now() / 86400000) % ROTATION_SPAN;
  return Math.floor(skip / 20) + 1 + dayIndex;
}

// Filet de sécurité textuel, en plus du filtrage par genre/mots-clés : si TMDB a mal
// classé un titre (genres manquants ou erronés — la base est communautaire), on bloque
// quand même sur la base du titre lui-même.
const ADULT_TITLE_PATTERNS = [
  /\bsex\w*\b/i, /\bsexe\b/i, /\bporn\w*\b/i, /\bxxx\b/i, /\berotic\w*\b/i,
  /\bérotiq\w*\b/i, /\bnud(e|ity|ité)\b/i, /\bhentai\b/i, /\becchi\b/i, /\bharem\b/i
];

function hasAdultTitleTerm(item) {
  const text = [item.title, item.name, item.original_title, item.original_name]
    .filter(Boolean)
    .join(' ');
  return ADULT_TITLE_PATTERNS.some(re => re.test(text));
}

// Deuxième filtrage, appliqué côté serveur sur les résultats reçus de TMDB — même en
// cas de souci avec les paramètres with_genres/without_genres/without_keywords côté
// API, ou pour les résultats de recherche (qui ne passent PAS par /discover et donc
// pas par ces paramètres du tout).
function postFilterItems(items, catalogConfig, band, baseGenres, excludedIds = []) {
  const excludeIds = parsePipeList(
    catalogConfig.tmdbType === 'movie' ? band.excludeMovieGenres : band.excludeTVGenres
  );
  const requiredIds = parseCommaList(baseGenres);
  const excludedIdSet = new Set(excludedIds);

  return items.filter(item => {
    if (excludedIdSet.has(item.id)) return false; // liste noire personnelle du parent
    const genreIds = item.genre_ids || (item.genres ? item.genres.map(g => g.id) : []);
    if (excludeIds.length && excludeIds.some(id => genreIds.includes(id))) return false;
    if (requiredIds.length && !requiredIds.every(id => genreIds.includes(id))) return false;
    if (hasAdultTitleTerm(item)) return false;
    return true;
  });
}

function parseExtra(extraParam) {
  const out = {};
  if (!extraParam) return out;
  extraParam.split('&').forEach(pair => {
    const [k, v] = pair.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return out;
}

async function toPreview(apiKey, item, type) {
  let posterPath = item.poster_path;
  try {
    const imgs = await tmdb.getBestImages(apiKey, type, item.id);
    if (imgs.poster) posterPath = imgs.poster;
  } catch (e) {
    // fallback silencieux sur le poster par défaut
  }
  const title = type === 'movie' ? item.title : item.name;
  const releaseDate = type === 'movie' ? item.release_date : item.first_air_date;
  return {
    id: `tmdb:${item.id}`,
    type,
    name: title || 'Sans titre',
    poster: tmdb.posterUrl(posterPath, 'w500'),
    posterShape: 'poster',
    background: tmdb.backdropUrl(item.backdrop_path, 'w1280'),
    description: item.overview || '',
    releaseInfo: releaseDate ? releaseDate.slice(0, 4) : undefined,
    imdbRating: item.vote_average ? item.vote_average.toFixed(1) : undefined
  };
}

// ---------------------------------------------------------------------------
// Catalog handler
// ---------------------------------------------------------------------------
async function handleCatalog(req, res) {
  const cfg = decodeConfig(req.params.config);
  if (!cfg) return res.status(400).json({ metas: [] });

  const { type, id } = req.params;
  const extra = parseExtra(req.params.extra);
  const skip = parseInt(extra.skip, 10) || 0;

  // --- Catalogue "Ma Sélection ⭐" : liste TMDB perso, aucun algorithme -----------
  if (id === CUSTOM_LIST_CATALOG.id && type === CUSTOM_LIST_CATALOG.type) {
    if (!cfg.customListId) return res.json({ metas: [] });
    const page = Math.floor(skip / 20) + 1; // pas de rotation ici : sélection déjà manuelle
    let listData;
    try {
      listData = await tmdb.getCustomList(cfg.key, cfg.customListId, page);
    } catch (err) {
      console.error('Erreur liste TMDB perso:', err.message);
      return res.json({ metas: [] });
    }
    let items = postFilterItems(listData.items || [], CUSTOM_LIST_CATALOG, {}, '', cfg.excludedIds);
    if (items.length) {
      const blockedSet = await tmdb.resolveBlockedKeywordIdSet(cfg.key, BLOCKED_KEYWORD_TERMS);
      if (blockedSet.size) {
        const flags = await mapWithLimit(items, 5, async item => {
          const kwIds = await tmdb.getItemKeywordIds(cfg.key, 'movie', item.id);
          return kwIds.some(kwId => blockedSet.has(kwId));
        });
        items = items.filter((_, idx) => !flags[idx]);
      }
    }
    const metas = await mapWithLimit(items.slice(0, 20), 5, item => toPreview(cfg.key, item, 'movie'));
    return res.json({ metas: metas.filter(Boolean) });
  }

  // --- Catalogues standards (Enfants, Animés, Documentaires) ----------------------
  const catalogConfig = CATALOGS.find(c => c.id === id && c.type === type);
  if (!catalogConfig) return res.json({ metas: [] });
  if (catalogConfig.isDocumentary && (!cfg.documentaries || cfg.age === 'petits')) {
    return res.json({ metas: [] }); // désactivé par le parent, ou tranche Pitchouns
  }

  const band = getAgeBand(cfg.age);
  // En mode strict, on ignore volontairement tout paramètre "search", même si
  // quelqu'un le forge à la main dans l'URL : Nuvio ne propose déjà plus de champ de
  // recherche pour ce manifest, ceci est la deuxième barrière côté serveur.
  const search = cfg.noSearch ? undefined : extra.search;
  const extraGenreValue = genreNameToValue(catalogConfig, extra.genre);
  const sortOption = getSortOption(extra.tri);
  const page = (search || sortOption.name !== 'Popularité')
    ? Math.floor(skip / 20) + 1
    : getRotatedPage(skip);

  // Genre de base : pour les Animés, on exige en plus le tag Famille/Jeunesse sur les
  // tranches d'âge "strictes" (Pitchouns, Minots) — sinon "Animation + Japon" seul
  // ramène n'importe quel anime grand public (y compris harem/ecchi ados-adultes).
  const baseGenres =
    catalogConfig.isAnime && band.strictKidsGenre && catalogConfig.strictExtraGenre
      ? `${catalogConfig.genres},${catalogConfig.strictExtraGenre}`
      : catalogConfig.genres;

  let tmdbResults;
  let isSearch = false;
  try {
    const withoutKeywords = await tmdb.resolveBlockedKeywordIds(cfg.key, BLOCKED_KEYWORD_TERMS);

    if (search) {
      isSearch = true;
      tmdbResults =
        catalogConfig.tmdbType === 'movie'
          ? await tmdb.searchMovies(cfg.key, search, page)
          : await tmdb.searchTV(cfg.key, search, page);
    } else if (catalogConfig.tmdbType === 'movie') {
      tmdbResults = await tmdb.discoverMovies(cfg.key, {
        genres: baseGenres,
        originCountry: catalogConfig.originCountry,
        page,
        extraGenre: extraGenreValue,
        withoutGenres: band.excludeMovieGenres,
        withoutKeywords,
        certLte: band.movieCertLte,
        sort: sortOption.sortMovie,
        voteCountGte: sortOption.voteCountGte
      });
    } else {
      tmdbResults = await tmdb.discoverTV(cfg.key, {
        genres: baseGenres,
        originCountry: catalogConfig.originCountry,
        page,
        extraGenre: extraGenreValue,
        withoutGenres: band.excludeTVGenres,
        withoutKeywords,
        sort: sortOption.sortTV,
        voteCountGte: sortOption.voteCountGte
      });
    }
  } catch (err) {
    console.error('Erreur catalogue TMDB:', err.message);
    return res.json({ metas: [] });
  }

  let safeItems = postFilterItems(tmdbResults.results || [], catalogConfig, band, baseGenres, cfg.excludedIds);

  // La recherche (/search/movie, /search/tv) ne supporte pas without_keywords côté
  // TMDB (seul /discover le supporte) : un enfant qui tape directement le nom d'un
  // titre problématique pourrait sinon le voir apparaître. On vérifie donc les
  // mots-clés de chaque résultat de recherche individuellement avant affichage.
  if (isSearch && safeItems.length) {
    const blockedSet = await tmdb.resolveBlockedKeywordIdSet(cfg.key, BLOCKED_KEYWORD_TERMS);
    if (blockedSet.size) {
      const flags = await mapWithLimit(safeItems, 5, async item => {
        const kwIds = await tmdb.getItemKeywordIds(cfg.key, catalogConfig.type, item.id);
        return kwIds.some(id => blockedSet.has(id));
      });
      safeItems = safeItems.filter((_, idx) => !flags[idx]);
    }
  }

  const items = safeItems.slice(0, 20);
  const metas = await mapWithLimit(items, 5, item => toPreview(cfg.key, item, catalogConfig.type));

  res.json({ metas: metas.filter(Boolean) });
}

app.get('/:config/catalog/:type/:id.json', handleCatalog);
app.get('/:config/catalog/:type/:id/:extra.json', handleCatalog);

// ---------------------------------------------------------------------------
// Meta handler (fiche détaillée)
// ---------------------------------------------------------------------------
app.get('/:config/meta/:type/:id.json', async (req, res) => {
  const cfg = decodeConfig(req.params.config);
  if (!cfg) return res.status(400).json({ meta: null });

  const { type } = req.params;
  const id = req.params.id.replace(/\.json$/, '');
  if (!id.startsWith('tmdb:')) return res.json({ meta: null });
  const tmdbId = id.replace('tmdb:', '');

  try {
    const [details, images, frOverviewFallback, trailer] = await Promise.all([
      type === 'movie' ? tmdb.getMovieDetails(cfg.key, tmdbId) : tmdb.getTVDetails(cfg.key, tmdbId),
      tmdb.getBestImages(cfg.key, type, tmdbId),
      tmdb.getFrenchOverviewFallback(cfg.key, type, tmdbId),
      tmdb.getBestTrailer(cfg.key, type, tmdbId)
    ]);

    const title = type === 'movie' ? details.title : details.name;
    const releaseDate = type === 'movie' ? details.release_date : details.first_air_date;
    const runtime = type === 'movie' ? details.runtime : details.episode_run_time?.[0];
    // On préfère systématiquement la traduction FR issue de /translations quand elle
    // existe, même si l'endpoint principal a renvoyé un texte non vide (parfois en
    // anglais par défaut côté TMDB pour les titres peu traduits) — voir tmdb.js.
    const overview = frOverviewFallback || details.overview;

    const meta = {
      id,
      type,
      name: title,
      poster: tmdb.posterUrl(images.poster || details.poster_path, 'w780'),
      background: tmdb.backdropUrl(images.backdrop || details.backdrop_path, 'original'),
      description: overview,
      releaseInfo: releaseDate ? releaseDate.slice(0, 4) : undefined,
      imdbRating: details.vote_average ? details.vote_average.toFixed(1) : undefined,
      runtime: runtime ? `${runtime} min` : undefined,
      genres: (details.genres || []).map(g => g.name),
      cast: (details.credits?.cast || []).slice(0, 8).map(c => c.name),
      director:
        type === 'movie'
          ? (details.credits?.crew || []).filter(c => c.job === 'Director').map(c => c.name)
          : undefined
    };

    // Bande-annonce : priorité à la VF si disponible chez TMDB, sinon meilleure
    // qualité trouvée. On expose les deux champs du standard Stremio pour une
    // compatibilité maximale selon la version de Nuvio.
    if (trailer) {
      meta.trailers = [{ source: trailer.key, type: 'Trailer' }];
      meta.trailerStreams = [{
        title: trailer.isFrench ? `${trailer.name} (VF)` : trailer.name,
        ytId: trailer.key
      }];
    }

    if (type === 'series' && details.seasons?.length) {
      const seasons = details.seasons.filter(s => s.season_number !== 0);
      const seasonData = await mapWithLimit(seasons, 3, s =>
        tmdb.getTVSeason(cfg.key, tmdbId, s.season_number).catch(() => null)
      );

      const videos = [];
      seasonData.forEach(season => {
        if (!season || !season.episodes) return;
        season.episodes.forEach(ep => {
          videos.push({
            id: `tmdb:${tmdbId}:${season.season_number}:${ep.episode_number}`,
            title: ep.name || `Épisode ${ep.episode_number}`,
            season: season.season_number,
            episode: ep.episode_number,
            released: ep.air_date ? new Date(ep.air_date).toISOString() : undefined,
            overview: ep.overview,
            thumbnail: tmdb.posterUrl(ep.still_path, 'w300')
          });
        });
      });

      // Les traductions au niveau épisode sont bien moins complètes que celles des
      // séries chez TMDB : on vérifie systématiquement une source de secours dédiée
      // par épisode et on la préfère quand elle existe, même si "overview" n'était
      // pas vide (TMDB peut renvoyer l'anglais par défaut sans laisser le champ vide).
      // Mis en cache 6h côté tmdb.js : seul le tout premier chargement d'une série
      // paie ce coût, les suivants sont quasi instantanés.
      await mapWithLimit(videos, 5, async video => {
        const frOverview = await tmdb.getEpisodeFrenchOverviewFallback(
          cfg.key, tmdbId, video.season, video.episode
        );
        if (frOverview) video.overview = frOverview;
      });

      meta.videos = videos;
    }

    res.json({ meta });
  } catch (err) {
    console.error('Erreur fiche TMDB:', err.message);
    res.status(500).json({ meta: null });
  }
});

// Sur Render/Railway/local : on démarre un vrai serveur qui écoute en continu.
// Sur Vercel (serverless) : ce fichier est simplement importé comme "handler" par
// api/index.js, sans jamais appeler listen() — Vercel gère l'écoute lui-même.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`✅ Addon "Catalogue Enfants" démarré sur le port ${PORT}`);
    console.log(`   Page de configuration : http://127.0.0.1:${PORT}/configure`);
  });
}

module.exports = app;
