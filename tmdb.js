// tmdb.js — Toutes les requêtes vers l'API TMDB (v3).
// La clé API est fournie par requête (multi-utilisateur), pas via une variable d'env globale.
const fetch = require('node-fetch');

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMG_BASE = 'https://image.tmdb.org/t/p';

// Petit cache mémoire (clé+URL) pour éviter de spammer TMDB.
const cache = new Map();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6h

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.t > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.v;
}
function cacheSet(key, v) {
  cache.set(key, { v, t: Date.now() });
}

async function tmdbGet(apiKey, path, params = {}) {
  const url = new URL(TMDB_BASE + path);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', 'fr-FR');
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  }
  const cacheKey = url.toString();
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const res = await fetch(url.toString());
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`TMDB ${res.status} sur ${path} : ${body}`);
    err.status = res.status;
    throw err;
  }
  const json = await res.json();
  cacheSet(cacheKey, json);
  return json;
}

// --- Vérification de clé -----------------------------------------------
async function verifyKey(apiKey) {
  try {
    await tmdbGet(apiKey, '/configuration');
    return true;
  } catch (e) {
    return false;
  }
}

// --- Découverte (catalogues) ---------------------------------------------

async function discoverMovies(apiKey, { genres, originCountry, page = 1, extraGenre, withoutGenres, sort = 'popularity.desc' }) {
  const genreList = extraGenre ? `${genres},${extraGenre}` : genres;
  return tmdbGet(apiKey, '/discover/movie', {
    with_genres: genreList,
    without_genres: withoutGenres,
    with_origin_country: originCountry,
    sort_by: sort,
    'vote_count.gte': 20,
    include_adult: false,
    page
  });
}

async function discoverTV(apiKey, { genres, originCountry, page = 1, extraGenre, withoutGenres, sort = 'popularity.desc' }) {
  const genreList = extraGenre ? `${genres},${extraGenre}` : genres;
  return tmdbGet(apiKey, '/discover/tv', {
    with_genres: genreList,
    without_genres: withoutGenres,
    with_origin_country: originCountry,
    sort_by: sort,
    'vote_count.gte': 20,
    include_adult: false,
    page
  });
}

async function searchMovies(apiKey, query, page = 1) {
  return tmdbGet(apiKey, '/search/movie', { query, page, include_adult: false });
}

async function searchTV(apiKey, query, page = 1) {
  return tmdbGet(apiKey, '/search/tv', { query, page, include_adult: false });
}

// --- Détails ---------------------------------------------------------------

async function getMovieDetails(apiKey, id) {
  return tmdbGet(apiKey, `/movie/${id}`, { append_to_response: 'credits,videos' });
}

async function getTVDetails(apiKey, id) {
  return tmdbGet(apiKey, `/tv/${id}`, { append_to_response: 'credits,videos' });
}

async function getTVSeason(apiKey, id, seasonNumber) {
  return tmdbGet(apiKey, `/tv/${id}/season/${seasonNumber}`);
}

// --- Affiches en français (la vraie affiche FR, pas juste celle par défaut) ---

async function getBestImages(apiKey, type, id) {
  const path = type === 'movie' ? `/movie/${id}/images` : `/tv/${id}/images`;
  const data = await tmdbGet(apiKey, path, { include_image_language: 'fr,en,null' });

  const pickBest = (arr, preferLang) => {
    if (!arr || !arr.length) return null;
    const frItem = arr.find(i => i.iso_639_1 === preferLang);
    if (frItem) return frItem.file_path;
    const sorted = [...arr].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
    return sorted[0]?.file_path || null;
  };

  const poster = pickBest(data.posters, 'fr');
  const backdrop = pickBest(data.backdrops, 'fr') || pickBest(data.backdrops, null);
  return { poster, backdrop };
}

function posterUrl(path, size = 'w500') {
  return path ? `${IMG_BASE}/${size}${path}` : null;
}
function backdropUrl(path, size = 'w1280') {
  return path ? `${IMG_BASE}/${size}${path}` : null;
}

module.exports = {
  verifyKey,
  discoverMovies,
  discoverTV,
  searchMovies,
  searchTV,
  getMovieDetails,
  getTVDetails,
  getTVSeason,
  getBestImages,
  posterUrl,
  backdropUrl
};
