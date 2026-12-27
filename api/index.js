// Vercel serverless entry point.
// The build command (prisma generate && nest build) compiles src/ to dist/,
// and this thin handler forwards every request to the cached Nest app.
const handler = require('../dist/serverless').default;

module.exports = handler;
