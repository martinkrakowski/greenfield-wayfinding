// Plan API server: POST /api/plan (trip planner) and GET /api/health. Listens on PORT (default
// 8081). createApp(deps) is exported so tests can drive the real app with an injected fetch.
const express = require('express');
const config = require('./lib/config');
const { createPlanRouter, planAvailable } = require('./routes/plan');

const createApp = (deps = {}) => {
  const cfg = deps.config || config;
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, ai: planAvailable(cfg) });
  });
  app.use('/api', createPlanRouter(deps));

  // Malformed or oversized JSON is a client error with the contract's code, never an HTML page.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      return res.status(err.status || 400).json({ code: 'invalid' });
    }
    return res.status(500).json({ code: 'unavailable' });
  });
  return app;
};

module.exports = { createApp };

if (require.main === module) {
  const port = config.PORT;
  createApp().listen(port, () => {
    console.log(JSON.stringify({ event: 'listening', port }));
  });
}
