// storage.js — Stockage persistant des réglages (clé TMDB, âge, options...).
//
// Un seul jeu de réglages par déploiement : chaque famille héberge sa propre instance
// de l'addon, donc pas besoin de gérer plusieurs comptes. Les réglages sont stockés
// dans un simple fichier JSON local — pas de base de données à faire tourner.
//
// ⚠️ Sur un hébergeur gratuit sans disque persistant (ex. Render free tier qui redéploie
// un conteneur neuf après une mise en veille), ce fichier peut être réinitialisé après
// une période d'inactivité. Dans ce cas, il suffit de retourner sur /configure pour
// ressaisir les réglages une fois — voir le README pour les options d'hébergement avec
// stockage persistant garanti.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'settings.json');

function getSettings() {
  try {
    const raw = fs.readFileSync(FILE, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return null; // pas encore configuré, ou fichier illisible/absent
  }
}

function saveSettings(settings) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(settings, null, 2), 'utf8');
  return settings;
}

module.exports = { getSettings, saveSettings };
