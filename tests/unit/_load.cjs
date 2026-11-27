/** Resolve a compiled core module from the temp build folder. */
const path = require('node:path');

const root = process.env.AEROPULSE_BUILD;
if (!root) throw new Error('Run unit tests via `npm test` (AEROPULSE_BUILD not set).');

module.exports = (relative) => require(path.join(root, relative));
