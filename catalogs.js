// catalogs.js — Catalogues "Enfants" + tranches d'âge (façon Okoo) qui filtrent le contenu.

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
    extraGenres: EXTRA_GENRE_MOVIE
  },
  {
    id: 'tmdb-kids-series',
    type: 'series',
    name: 'Séries pour Enfants',
    tmdbType: 'tv',
    genres: '16,10762',
    originCountry: undefined,
    extraGenres: EXTRA_GENRE_TV
  },
  {
    id: 'tmdb-kids-anime-films',
    type: 'movie',
    name: 'Films d\'Animés',
    tmdbType: 'movie',
    genres: '16',
    originCountry: 'JP',
    extraGenres: EXTRA_GENRE_MOVIE
  },
  {
    id: 'tmdb-kids-anime-series',
    type: 'series',
    name: 'Séries Animés',
    tmdbType: 'tv',
    genres: '16',
    originCountry: 'JP',
    extraGenres: EXTRA_GENRE_TV
  }
];

// Tranches d'âge façon Okoo : chaque tranche exclut certains genres TMDB
// jugés pas adaptés (horreur, thriller, guerre, crime, mystère...).
// Genres films : Horreur=27, Thriller=53, Guerre=10752, Crime=80, Mystère=9648
// Genres séries : Crime=80, Mystère=9648, War & Politics=10768
const AGE_BANDS = {
  petits: {
    id: 'petits',
    label: 'Les Petits',
    range: '3-5 ans',
    emoji: '🐣',
    color: '#FF6B6B',
    excludeMovieGenres: '27,53,10752,80,9648',
    excludeTVGenres: '80,9648,10768'
  },
  moyens: {
    id: 'moyens',
    label: 'Les Moyens',
    range: '6-9 ans',
    emoji: '🦊',
    color: '#FFA93E',
    excludeMovieGenres: '27,53,10752,80',
    excludeTVGenres: '80,10768'
  },
  grands: {
    id: 'grands',
    label: 'Les Grands',
    range: '10-12 ans',
    emoji: '🦁',
    color: '#4EC9B0',
    excludeMovieGenres: '27,53,10752',
    excludeTVGenres: '10768'
  },
  famille: {
    id: 'famille',
    label: 'Toute la Famille',
    range: 'Tous âges',
    emoji: '🌈',
    color: '#7C6FF0',
    excludeMovieGenres: '27,53',
    excludeTVGenres: ''
  }
};

function getAgeBand(id) {
  return AGE_BANDS[id] || AGE_BANDS.famille;
}

module.exports = { CATALOGS, AGE_BANDS, getAgeBand };
