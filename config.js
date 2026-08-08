// config.js — Encode/décode la configuration utilisateur (clé TMDB + âge) dans l'URL.
function encodeConfig(cfg) {
  return Buffer.from(JSON.stringify(cfg)).toString('base64url');
}

function decodeConfig(str) {
  try {
    const json = Buffer.from(str, 'base64url').toString('utf8');
    const cfg = JSON.parse(json);
    if (!cfg.k) return null; // clé TMDB obligatoire
    return { key: cfg.k, age: cfg.a || 'famille' };
  } catch (e) {
    return null;
  }
}

module.exports = { encodeConfig, decodeConfig };
