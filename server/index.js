require('dotenv').config(); // before anything reads the environment (JWT secret, flags)
const ENGINE = require('./sim/engine');
const app = require('./app');

const PORT = process.env.PORT || 4000;
ENGINE.start();
app.listen(PORT, () => console.log(`S!aP ClinkerIQ API listening on http://localhost:${PORT}`));
