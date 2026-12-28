// The Express app (no listening, no engine timer), so the selftest can exercise the real wiring.
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const { requireAuth } = require('./middleware/auth');
const { enforceViewOnly } = require('./middleware/roles');

const app = express();

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors({ origin: corsOrigins }));
app.use(express.json());

app.use('/api/health', require('./routes/health'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api', requireAuth, enforceViewOnly); // view-only roles (the Group head) cannot change anything
for (const r of ['core', 'data', 'quality', 'energy', 'platform', 'sia', 'factory', 'assigned', 'executive', 'benchmark', 'sustainability', 'floor']) app.use('/api', requireAuth, require(`./routes/${r}`));
app.use('/api/fleet', requireAuth, require('./fleet')); // fleet management (simulated, read only)

// In single-process deployments the API also serves the built React app.
const CLIENT_BUILD_DIR = path.join(__dirname, '..', 'client', 'build');
if (fs.existsSync(CLIENT_BUILD_DIR)) {
  app.use(express.static(CLIENT_BUILD_DIR));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(CLIENT_BUILD_DIR, 'index.html')));
}

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Try again in a moment.' });
});

module.exports = app;
