// config.js — Validation/normalisation des réglages du parent.
// (Auparavant : encodage base64url dans l'URL. Désormais les réglages sont stockés
// côté serveur — voir storage.js — donc ce module ne fait plus que valider la forme.)

function normalizeSettings(raw) {
  if (!raw || !raw.key || typeof raw.key !== 'string') return null;
  return {
    key: raw.key.trim(),
    age: raw.age || 'famille',
    noSearch: !!raw.noSearch,
    excludedIds: Array.isArray(raw.excludedIds)
      ? raw.excludedIds.filter(n => Number.isInteger(n))
      : [],
    customListId: raw.customListId ? String(raw.customListId).trim() : '',
    // Documentaires : activés par défaut, mais désactivables par le parent. Réservés
    // aux tranches Minots et plus (jamais montrés aux Pitchouns, voir catalogs.js).
    documentaries: raw.documentaries === undefined ? true : !!raw.documentaries
  };
}

module.exports = { normalizeSettings };
