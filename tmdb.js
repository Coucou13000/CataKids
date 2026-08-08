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

// --- Mots-clés bloqués (harem, ecchi, hentai...) --------------------------
// Les IDs de mots-clés TMDB sont stables et indépendants de l'utilisateur : on les
// résout une seule fois via /search/keyword puis on les garde en cache pour toujours
// (pas de TTL) afin de ne pas re-taper l'API à chaque requête catalogue.
const blockedKeywordCache = new Map(); // term -> id|null

async function resolveKeywordId(apiKey, term) {
  if (blockedKeywordCache.has(term)) return blockedKeywordCache.get(term);
  try {
    const data = await tmdbGet(apiKey, '/search/keyword', { query: term });
    const exact = (data.results || []).find(k => k.name?.toLowerCase() === term.toLowerCase());
    const id = exact ? exact.id : (data.results?.[0]?.id ?? null);
    blockedKeywordCache.set(term, id);
    return id;
  } catch (e) {
    blockedKeywordCache.set(term, null);
    return null;
  }
}

// Retourne un Set<number> des IDs bloqués (pratique pour tester l'appartenance).
async function resolveBlockedKeywordIdSet(apiKey, terms) {
  const ids = await Promise.all(terms.map(t => resolveKeywordId(apiKey, t)));
  return new Set(ids.filter(id => id !== null && id !== undefined));
}

// Retourne une chaîne "id1|id2|id3" (logique OU) prête pour without_keywords.
async function resolveBlockedKeywordIds(apiKey, terms) {
  const set = await resolveBlockedKeywordIdSet(apiKey, terms);
  return [...set].join('|');
}

// --- Découverte (catalogues) ---------------------------------------------

async function discoverMovies(apiKey, {
  genres, originCountry, page = 1, extraGenre, withoutGenres, withoutKeywords,
  certLte, sort = 'popularity.desc', voteCountGte = 20
}) {
  const genreList = extraGenre ? `${genres},${extraGenre}` : genres;
  return tmdbGet(apiKey, '/discover/movie', {
    with_genres: genreList,
    without_genres: withoutGenres,
    without_keywords: withoutKeywords,
    with_origin_country: originCountry,
    certification_country: certLte ? 'FR' : undefined,
    'certification.lte': certLte,
    sort_by: sort,
    'vote_count.gte': voteCountGte,
    include_adult: false,
    page
  });
}

async function discoverTV(apiKey, {
  genres, originCountry, page = 1, extraGenre, withoutGenres, withoutKeywords,
  sort = 'popularity.desc', voteCountGte = 20
}) {
  const genreList = extraGenre ? `${genres},${extraGenre}` : genres;
  return tmdbGet(apiKey, '/discover/tv', {
    with_genres: genreList,
    without_genres: withoutGenres,
    without_keywords: withoutKeywords,
    with_origin_country: originCountry,
    sort_by: sort,
    'vote_count.gte': voteCountGte,
    include_adult: false,
    page
  });
}

// Liste TMDB personnalisée créée à la main par le parent (themoviedb.org/list/...).
// ⚠️ Limite de l'API v3 (celle qui ne demande qu'une clé, sans OAuth) : les listes
// simples ne contiennent que des FILMS, pas de séries. C'est documenté côté page de
// configuration. Aucun filtre de genre n'est appliqué ici (sélection 100% manuelle du
// parent) — seuls les garde-fous mots-clés/titre restent actifs en défense en profondeur.
async function getCustomList(apiKey, listId, page = 1) {
  return tmdbGet(apiKey, `/list/${listId}`, { page });
}

async function searchMovies(apiKey, query, page = 1) {
  return tmdbGet(apiKey, '/search/movie', { query, page, include_adult: false });
}

async function searchTV(apiKey, query, page = 1) {
  return tmdbGet(apiKey, '/search/tv', { query, page, include_adult: false });
}

// Récupère les IDs de mots-clés d'un titre précis. Utilisé uniquement pour la
// recherche : /search/movie et /search/tv n'acceptent pas without_keywords côté
// TMDB (seul /discover le supporte), donc pour la recherche on vérifie chaque
// résultat individuellement après coup.
async function getItemKeywordIds(apiKey, type, id) {
  const path = type === 'movie' ? `/movie/${id}/keywords` : `/tv/${id}/keywords`;
  try {
    const data = await tmdbGet(apiKey, path);
    const list = type === 'movie' ? data.keywords : data.results;
    return (list || []).map(k => k.id);
  } catch (e) {
    return [];
  }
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

// --- Résumé d'épisode en français fiable (secours via /translations) -------
// Les traductions au niveau ÉPISODE sont bien moins complètes chez TMDB qu'au
// niveau série : beaucoup d'épisodes n'ont tout simplement pas de résumé français
// enregistré, et l'endpoint saison (même en language=fr-FR) peut renvoyer le texte
// anglais par défaut au lieu de le laisser vide. Comme pour getFrenchOverviewFallback
// mais au niveau épisode — un appel TMDB dédié par épisode existe pour ça.
async function getEpisodeFrenchOverviewFallback(apiKey, tvId, seasonNumber, episodeNumber) {
  try {
    const data = await tmdbGet(
      apiKey,
      `/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}/translations`
    );
    const fr = (data.translations || []).find(t => t.iso_639_1 === 'fr');
    return fr?.data?.overview || null;
  } catch (e) {
    return null;
  }
}

// --- Résumé en français fiable (secours via /translations) -----------------
// TMDB ne garantit pas de traduction française sur l'endpoint principal /movie et
// /tv : selon les titres, le résumé peut revenir vide, voire dans une autre langue.
// L'endpoint /translations contient parfois une traduction FR que l'endpoint
// principal ne remonte pas — on la préfère systématiquement quand elle existe.
async function getFrenchOverviewFallback(apiKey, type, id) {
  const path = type === 'movie' ? `/movie/${id}/translations` : `/tv/${id}/translations`;
  try {
    const data = await tmdbGet(apiKey, path);
    const fr = (data.translations || []).find(t => t.iso_639_1 === 'fr');
    return fr?.data?.overview || null;
  } catch (e) {
    return null;
  }
}

// --- Bande-annonce : priorité VF, puis meilleure qualité disponible --------
// L'endpoint /videos n'est PAS filtré par le paramètre "language" de la requête
// principale (contrairement à overview/title) : il faut l'interroger explicitement
// en fr-FR, puis retomber sur en-US si aucune vidéo française n'existe.
function pickBestVideo(list) {
  if (!list || !list.length) return null;
  const youtube = list.filter(v => v.site === 'YouTube');
  const trailers = youtube.filter(v => v.type === 'Trailer');
  const pool = trailers.length ? trailers : youtube; // à défaut de trailer : teaser/clip
  if (!pool.length) return null;
  // Priorité : vidéo "officielle" puis plus haute résolution disponible.
  const sorted = [...pool].sort((a, b) => {
    if (!!a.official !== !!b.official) return a.official ? -1 : 1;
    return (b.size || 0) - (a.size || 0);
  });
  return sorted[0];
}

async function getBestTrailer(apiKey, type, id) {
  const path = type === 'movie' ? `/movie/${id}/videos` : `/tv/${id}/videos`;
  const [frRes, enRes] = await Promise.all([
    tmdbGet(apiKey, path, { language: 'fr-FR' }).catch(() => ({ results: [] })),
    tmdbGet(apiKey, path, { language: 'en-US' }).catch(() => ({ results: [] }))
  ]);
  const frBest = pickBestVideo(frRes.results);
  const best = frBest || pickBestVideo(enRes.results);
  if (!best) return null;
  return { key: best.key, name: best.name, isFrench: !!frBest };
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
  resolveBlockedKeywordIds,
  resolveBlockedKeywordIdSet,
  getItemKeywordIds,
  getCustomList,
  discoverMovies,
  discoverTV,
  searchMovies,
  searchTV,
  getMovieDetails,
  getTVDetails,
  getTVSeason,
  getFrenchOverviewFallback,
  getEpisodeFrenchOverviewFallback,
  getBestTrailer,
  getBestImages,
  posterUrl,
  backdropUrl
};
