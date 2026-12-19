// Vercel Function entry: the whole Express API runs as one function.
// vercel.json rewrites every /api/* request here, keeping the original path.
module.exports = require('../app');
