// catalogs.js — Catalogues "Enfants" + tranches d'âge (façon Okoo) qui filtrent le contenu.
//
// IMPORTANT sur la syntaxe TMDB (source du bug remonté) :
//   - virgule "," entre deux IDs   => logique ET   (exclut seulement si TOUS présents à la fois)
//   - pipe    "|" entre deux IDs   => logique OU   (exclut si AU MOINS UN est présent)
// Pour une liste d'exclusion ("without_genres", "without_keywords"), on veut quasi
// toujours du OU ("exclure si le titre a CE genre/mot-clé OU CET AUTRE..."). On utilise
// donc systématiquement le pipe "|" ci-dessous.

const EXTRA_GENRE_MOVIE = [
  { name: 'Tous', value: '' },
  { name: 'Aventure', value: '12' },
  { name: 'Comédie', value: '35' },
  { name: 'Fantastique', value: '14' },
  { name: 'Famille', value: '10751' }
];

const EXTRA_GENRE_TV = [
  { name: 'Tous', value: '' },
  { name: 'Comédie', value: '35' },
  { name: 'Aventure & Action', value: '10759' },
  { name: 'Science-Fiction & Fantastique', value: '10765' }
];

const CATALOGS = [
  {
    id: 'tmdb-kids-films',
    type: 'movie',
    name: 'Films pour Enfants',
    tmdbType: 'movie',
    genres: '16,10751',
    originCountry: undefined,
    isAnime: false,
    extraGenres: EXTRA_GENRE_MOVIE
  },
  {
    id: 'tmdb-kids-series',
    type: 'series',
    name: 'Séries pour Enfants',
    tmdbType: 'tv',
    genres: '16,10762',
    originCountry: undefined,
    isAnime: false,
    extraGenres: EXTRA_GENRE_TV
  },
  {
    id: 'tmdb-kids-anime-films',
    type: 'movie',
    name: "Films d'Animés",
    tmdbType: 'movie',
    genres: '16',
    originCountry: 'JP',
    isAnime: true,
    // Genre ajouté en plus pour les tranches d'âge "strictes" (voir strictKidsGenre) :
    strictExtraGenre: '10751', // Famille
    extraGenres: EXTRA_GENRE_MOVIE
  },
  {
    id: 'tmdb-kids-anime-series',
    type: 'series',
    name: 'Séries Animés',
    tmdbType: 'tv',
    genres: '16',
    originCountry: 'JP',
    isAnime: true,
    strictExtraGenre: '10762', // Kids
    extraGenres: EXTRA_GENRE_TV
  }
];

// Genres films : Horreur=27, Thriller=53, Guerre=10752, Crime=80, Mystère=9648
// Genres séries : Crime=80, Mystère=9648, War & Politics=10768, Soap=10766
//
// strictKidsGenre : pour les bandes les plus jeunes, on EXIGE en plus que le titre
// porte le tag "Famille" (films) / "Jeunesse" (séries) — indispensable pour les
// catalogues Animés, sinon "Animation + origine Japon" seul ramène n'importe quel
// anime grand public (y compris harem/ecchi typés ados-adultes).
//
// movieCertLte : certification FR utilisée en plus pour les films (la donnée existe
// rarement pour les séries/anime, donc pas utilisée côté TV).
const AGE_BANDS = {
  petits: {
    id: 'petits',
    label: 'Les Petits',
    range: '3-5 ans',
    emoji: '🐣',
    color: '#FF6B6B',
    excludeMovieGenres: '27|53|10752|80|9648',
    excludeTVGenres: '80|9648|10768|10766',
    strictKidsGenre: true,
    movieCertLte: 'U'
  },
  moyens: {
    id: 'moyens',
    label: 'Les Moyens',
    range: '6-9 ans',
    emoji: '🦊',
    color: '#FFA93E',
    excludeMovieGenres: '27|53|10752|80',
    excludeTVGenres: '80|10768',
    strictKidsGenre: true,
    movieCertLte: '10'
  },
  grands: {
    id: 'grands',
    label: 'Les Grands',
    range: '10-12 ans',
    emoji: '🦁',
    color: '#4EC9B0',
    excludeMovieGenres: '27|53|10752',
    excludeTVGenres: '10768',
    strictKidsGenre: false,
    movieCertLte: '12'
  },
  famille: {
    id: 'famille',
    label: 'Toute la Famille',
    range: 'Tous âges',
    emoji: '🌈',
    color: '#7C6FF0',
    excludeMovieGenres: '27|53',
    excludeTVGenres: '',
    strictKidsGenre: false,
    movieCertLte: '12'
  }
};

// Mots-clés TMDB systématiquement exclus de TOUS les catalogues, quelle que soit la
// tranche d'âge : ce sont des marqueurs de contenu ados/adultes qui n'ont rien à faire
// dans une collection "Enfants", même dans "Toute la Famille". Les IDs sont résolus au
// premier appel via /search/keyword (voir tmdb.js: resolveBlockedKeywordIds) puis mis
// en cache, car ils sont stables et indépendants de la clé API utilisée.
const BLOCKED_KEYWORD_TERMS = ['harem', 'ecchi', 'hentai', 'nudity', 'incest', 'erotic'];

function getAgeBand(id) {
  return AGE_BANDS[id] || AGE_BANDS.famille;
}

module.exports = { CATALOGS, AGE_BANDS, BLOCKED_KEYWORD_TERMS, getAgeBand };
