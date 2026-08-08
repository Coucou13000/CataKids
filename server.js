require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const tmdb = require('./tmdb');
const { CATALOGS, AGE_BANDS, BLOCKED_KEYWORD_TERMS, getAgeBand } = require('./catalogs');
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

// Petite API utilitaire utilisée par la page de configuration (JS front)
// pour construire le lien final sans exposer de logique métier côté client.
app.get('/api/build-link', (req, res) => {
  const { key, age } = req.query;
  if (!key || !age || !AGE_BANDS[age]) {
    return res.status(400).json({ error: 'Paramètres manquants ou invalides.' });
  }
  const configStr = encodeConfig({ k: key, a: age });
  const base = `${req.protocol}://${req.get('host')}`;
  const manifestUrl = `${base}/${configStr}/manifest.json`;
  const stremioLink = manifestUrl.replace(/^https?:\/\//, 'stremio://');
  res.json({ manifestUrl, stremioLink });
});

// ---------------------------------------------------------------------------
// Manifest "nu" (sans config) : indique à Stremio/Nuvio qu'une configuration
// est nécessaire et redirige automatiquement vers /configure.
// ---------------------------------------------------------------------------
function baseManifest() {
  return {
    id: 'org.nuvio.collection.enfants.tmdb',
    version: '1.1.0',
    name: 'Collection Enfants (TMDB)',
    description:
      "Films, séries et animés pour enfants — catalogues et fiches en français, filtrés selon l'âge, affiches TMDB de qualité.",
    logo: 'https://image.tmdb.org/t/p/w200/wwemzKWzjKYJFfCeiB57q3r4Bcm.png',
    resources: ['catalog', 'meta'],
    types: ['movie', 'series'],
    idPrefixes: ['tmdb:'],
    catalogs: [],
    behaviorHints: { configurable: true, configurationRequired: true }
  };
}

app.get('/manifest.json', (req, res) => {
  res.json(baseManifest());
});

// ---------------------------------------------------------------------------
// Manifest configuré (avec clé + âge encodés dans l'URL)
// ---------------------------------------------------------------------------
app.get('/:config/manifest.json', (req, res) => {
  const cfg = decodeConfig(req.params.config);
  if (!cfg) return res.status(400).json(baseManifest());

  const band = getAgeBand(cfg.age);

  const manifest = {
    ...baseManifest(),
    name: `Collection Enfants (TMDB) — ${band.label}`,
    description: `Films, séries et animés pour enfants (${band.range}) — en français, avec les bonnes affiches TMDB.`,
    behaviorHints: { configurable: true, configurationRequired: false },
    catalogs: CATALOGS.map(c => ({
      id: c.id,
      type: c.type,
      name: `${c.name} ${band.emoji}`,
      extra: [
        { name: 'skip', isRequired: false },
        { name: 'search', isRequired: false },
        { name: 'genre', isRequired: false, options: c.extraGenres.map(g => g.name) }
      ]
    }))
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

// Deuxième filtrage, appliqué côté serveur sur les résultats reçus de TMDB — même en
// cas de souci avec les paramètres without_genres/without_keywords côté API, ou pour
// les résultats de recherche (qui ne passent pas par /discover et donc pas par ces
// paramètres). C'est le vrai garde-fou anti "harem/ecchi qui traîne dans les Petits".
function postFilterItems(items, catalogConfig, band) {
  const excludeIds = parsePipeList(
    catalogConfig.tmdbType === 'movie' ? band.excludeMovieGenres : band.excludeTVGenres
  );
  const requiredStrictId =
    catalogConfig.isAnime && band.strictKidsGenre && catalogConfig.strictExtraGenre
      ? parseInt(catalogConfig.strictExtraGenre, 10)
      : null;

  return items.filter(item => {
    const genreIds = item.genre_ids || (item.genres ? item.genres.map(g => g.id) : []);
    if (excludeIds.length && excludeIds.some(id => genreIds.includes(id))) return false;
    if (requiredStrictId !== null && !genreIds.includes(requiredStrictId)) return false;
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
  const catalogConfig = CATALOGS.find(c => c.id === id && c.type === type);
  if (!catalogConfig) return res.json({ metas: [] });

  const band = getAgeBand(cfg.age);
  const extra = parseExtra(req.params.extra);
  const skip = parseInt(extra.skip, 10) || 0;
  const page = Math.floor(skip / 20) + 1;
  const search = extra.search;
  const extraGenreValue = genreNameToValue(catalogConfig, extra.genre);

  // Genre de base : pour les Animés, on exige en plus le tag Famille/Jeunesse sur les
  // tranches d'âge "strictes" (Petits, Moyens) — sinon "Animation + Japon" seul ramène
  // n'importe quel anime grand public, harem/ecchi compris.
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
        certLte: band.movieCertLte
      });
    } else {
      tmdbResults = await tmdb.discoverTV(cfg.key, {
        genres: baseGenres,
        originCountry: catalogConfig.originCountry,
        page,
        extraGenre: extraGenreValue,
        withoutGenres: band.excludeTVGenres,
        withoutKeywords
      });
    }
  } catch (err) {
    console.error('Erreur catalogue TMDB:', err.message);
    return res.json({ metas: [] });
  }

  // Garde-fou côté serveur : on refiltre nous-mêmes les résultats reçus (genres +
  // tag Famille/Jeunesse obligatoire pour les Animés) — utile en secours si jamais
  // TMDB renvoyait un titre mal tagué malgré les filtres ci-dessus.
  let safeItems = postFilterItems(tmdbResults.results || [], catalogConfig, band);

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
    const [details, images] = await Promise.all([
      type === 'movie' ? tmdb.getMovieDetails(cfg.key, tmdbId) : tmdb.getTVDetails(cfg.key, tmdbId),
      tmdb.getBestImages(cfg.key, type, tmdbId)
    ]);

    const title = type === 'movie' ? details.title : details.name;
    const releaseDate = type === 'movie' ? details.release_date : details.first_air_date;
    const runtime = type === 'movie' ? details.runtime : details.episode_run_time?.[0];

    const meta = {
      id,
      type,
      name: title,
      poster: tmdb.posterUrl(images.poster || details.poster_path, 'w780'),
      background: tmdb.backdropUrl(images.backdrop || details.backdrop_path, 'original'),
      description: details.overview,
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
      meta.videos = videos;
    }

    res.json({ meta });
  } catch (err) {
    console.error('Erreur fiche TMDB:', err.message);
    res.status(500).json({ meta: null });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Addon "Collection Enfants (TMDB)" démarré sur le port ${PORT}`);
  console.log(`   Page de configuration : http://127.0.0.1:${PORT}/configure`);
});
