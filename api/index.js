// api/index.js — Point d'entrée serverless pour Vercel.
// Une app Express est directement utilisable comme handler de fonction serverless
// (elle a la même signature (req, res) qu'un handler Node natif), donc pas besoin
// de wrapper supplémentaire : on réexporte simplement l'app déjà définie dans server.js.
module.exports = require('../server');
