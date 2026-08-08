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

// Tri disponible sur tous les catalogues (déclaré comme extra "tri" dans le manifest,
// Nuvio/Stremio affiche alors un sélecteur). "Nouveautés" utilise un seuil de votes
// plus bas, sinon les sorties très récentes (peu de votes le temps qu'elles s'accumulent)
// n'apparaîtraient quasiment jamais.
const SORT_OPTIONS = [
  { name: 'Popularité', sortMovie: 'popularity.desc', sortTV: 'popularity.desc', voteCountGte: 20 },
  { name: 'Mieux notés', sortMovie: 'vote_average.desc', sortTV: 'vote_average.desc', voteCountGte: 100 },
  { name: 'Nouveautés', sortMovie: 'primary_release_date.desc', sortTV: 'first_air_date.desc', voteCountGte: 5 }
];

function getSortOption(name) {
  return SORT_OPTIONS.find(s => s.name === name) || SORT_OPTIONS[0];
}

// Catalogue "Ma Sélection ⭐" : basé sur une liste TMDB créée à la main par le parent
// (themoviedb.org/list/...), affichée telle quelle, sans aucun filtre algorithmique —
// seuls les garde-fous mots-clés/titre restent actifs en défense en profondeur (voir
// server.js). N'apparaît dans le manifest que si un ID de liste a été renseigné sur la
// page de configuration.
//
// ⚠️ Limite technique : l'API TMDB v3 "liste simple" (celle qui ne demande qu'une clé
// API, sans OAuth) ne contient que des FILMS — pas de séries. C'est expliqué sur la
// page de configuration.
const CUSTOM_LIST_CATALOG = {
  id: 'tmdb-custom-list',
  type: 'movie',
  name: 'Ma Sélection',
  tmdbType: 'movie',
  isCustomList: true,
  extraGenres: EXTRA_GENRE_MOVIE
};

const CATALOGS = [
  {
    // Nom volontairement court : Nuvio ajoute déjà lui-même le suffixe " - Films" /
    // " - Séries" selon le type. Un nom "Films pour Enfants" donnerait donc l'affichage
    // redondant "Films pour Enfants - Films" — d'où le renommage en simplement "Enfants".
    id: 'tmdb-kids-films',
    type: 'movie',
    name: 'Enfants',
    tmdbType: 'movie',
    genres: '16,10751',
    originCountry: undefined,
    isAnime: false,
    extraGenres: EXTRA_GENRE_MOVIE
  },
  {
    id: 'tmdb-kids-series',
    type: 'series',
    name: 'Enfants',
    tmdbType: 'tv',
    genres: '16,10762',
    originCountry: undefined,
    isAnime: false,
    extraGenres: EXTRA_GENRE_TV
  },
  {
    id: 'tmdb-kids-anime-films',
    type: 'movie',
    name: 'Animés',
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
    name: 'Animés',
    tmdbType: 'tv',
    genres: '16',
    originCountry: 'JP',
    isAnime: true,
    strictExtraGenre: '10762', // Kids
    extraGenres: EXTRA_GENRE_TV
  },
  {
    // Documentaires : genre TMDB 99, aucune tranche d'âge stricte requise (les
    // documentaires ne portent quasiment jamais le tag Famille/Jeunesse chez TMDB,
    // l'exiger viderait le catalogue). Réservé aux tranches Minots et plus — jamais
    // proposé aux Pitchouns (3-5 ans), voir la logique de manifest dans server.js.
    // Désactivable par le parent sur la page de configuration.
    id: 'tmdb-kids-documentaires-films',
    type: 'movie',
    name: 'Documentaires',
    tmdbType: 'movie',
    genres: '99',
    originCountry: undefined,
    isAnime: false,
    isDocumentary: true,
    extraGenres: [{ name: 'Tous', value: '' }]
  },
  {
    id: 'tmdb-kids-documentaires-series',
    type: 'series',
    name: 'Documentaires',
    tmdbType: 'tv',
    genres: '99',
    originCountry: undefined,
    isAnime: false,
    isDocumentary: true,
    extraGenres: [{ name: 'Tous', value: '' }]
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
    label: 'Les Pitchouns',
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
    label: 'Les Minots',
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
    label: 'Les Grands Minots',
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
    label: 'Tous les Minots',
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
//
// Deux familles de mots-clés :
//  - Contenu sexuel : harem, ecchi, hentai, nudité, inceste, érotique.
//  - Violence extrême/gore : indispensable pour les Animés, où TMDB n'a PAS de genre
//    "Horreur" côté séries (contrairement aux films) — un exclude_genres ne suffit pas
//    à écarter un titre très violent tagué juste "Animation, Action, Drame, Science-
//    Fiction" (ex. L'Attaque des Titans : gore/survie, aucun genre "interdit" chez
//    TMDB). Ciblé sur des mots-clés précis pour éviter de bannir tout le contenu
//    d'action légitime (One Piece, Naruto...).
const BLOCKED_KEYWORD_TERMS = [
  'harem', 'ecchi', 'hentai', 'nudity', 'incest', 'erotic',
  'gore', 'graphic violence', 'cannibalism'
];

function getAgeBand(id) {
  return AGE_BANDS[id] || AGE_BANDS.famille;
}

module.exports = {
  CATALOGS,
  AGE_BANDS,
  BLOCKED_KEYWORD_TERMS,
  SORT_OPTIONS,
  CUSTOM_LIST_CATALOG,
  getAgeBand,
  getSortOption
};
