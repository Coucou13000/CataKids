// config.js — Encode/décode la configuration utilisateur dans l'URL.
// Chaque configuration donne un lien indépendant : tu peux en générer plusieurs et
// les envoyer à des personnes différentes, chacune avec ses propres réglages, sans
// qu'ils interfèrent entre eux (contrairement à un stockage serveur partagé).
function encodeConfig(cfg) {
  return Buffer.from(JSON.stringify(cfg)).toString('base64url');
}

function decodeConfig(str) {
  try {
    const json = Buffer.from(str, 'base64url').toString('utf8');
    const cfg = JSON.parse(json);
    if (!cfg.k) return null; // clé TMDB obligatoire
    return {
      key: cfg.k,
      age: cfg.a || 'famille',
      // Mode strict : désactive complètement la recherche libre (recommandé pour les
      // tout-petits — aucun filtre automatique n'est fiable à 100%, seule l'absence de
      // champ de recherche l'est vraiment).
      noSearch: !!cfg.s,
      // Liste noire personnelle : IDs TMDB que le parent bannit explicitement, en plus
      // de tous les filtres automatiques (genres, mots-clés, regex titre...).
      excludedIds: Array.isArray(cfg.x) ? cfg.x.filter(n => Number.isInteger(n)) : [],
      // ID d'une liste TMDB créée à la main par le parent (themoviedb.org/list/...) :
      // si fourni, un catalogue "Ma Sélection ⭐" affiche exactement ces titres, sans
      // aucun filtre algorithmique — sélection 100% manuelle et donc 100% sûre.
      customListId: cfg.l ? String(cfg.l).trim() : '',
      // Documentaires : activés par défaut, désactivables par le parent. Jamais
      // proposés aux Pitchouns (3-5 ans), voir catalogs.js / server.js.
      documentaries: cfg.d === undefined ? true : !!cfg.d
    };
  } catch (e) {
    return null;
  }
}

module.exports = { encodeConfig, decodeConfig };
