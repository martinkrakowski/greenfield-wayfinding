// Plan API server: POST /api/plan (trip planner), POST /api/events and GET /api/events/summary
// (anonymous measurement), GET /api/needs (tenant-need scores), POST /api/redeem and GET /api/redeem/summary
// (till check-ins), GET /api/report and /api/report.csv (leasing report, behind a shared secret), and GET /api/health. Listens on PORT (default
// 8081). createApp(deps) is exported so tests can drive the real app with an injected fetch.
const express = require('express');
const config = require('./lib/config');
const { createPlanRouter, planAvailable } = require('./routes/plan');
const { createEventsRouter } = require('./routes/events');
const { createNeedsRouter } = require('./routes/needs');
const { createRedeemRouter } = require('./routes/redeem');
const { createReportRouter } = require('./routes/report');

const createApp = (deps = {}) => {
  const cfg = deps.config || config;
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, ai: planAvailable(cfg) });
  });
  app.use('/api', createPlanRouter(deps));
  const events = createEventsRouter(deps);
  const redeem = createRedeemRouter(deps);
  app.use('/api', events);
  app.use('/api', createNeedsRouter(deps));
  app.use('/api', redeem);
  app.use('/api', createReportRouter({ ...deps, events: events.records, checkins: redeem.records }));

  // Contract answers only: a body-parser error (malformed or oversized JSON, including a 4kb+
  // body) is 400 invalid; anything else is 503 unavailable. Never an HTML page.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const bodyError = (typeof err.type === 'string' && err.type.startsWith('entity.')) || (err.status >= 400 && err.status < 500);
    if (bodyError) return res.status(400).json({ code: 'invalid' });
    return res.status(503).json({ code: 'unavailable' });
  });
  return app;
};

module.exports = { createApp };

if (require.main === module) {
  const port = config.PORT;
  const server = createApp().listen(port, () => {
    console.log(JSON.stringify({ event: 'listening', port }));
  });
  // A client that sends headers and then stalls the body is cut off after 10 s (Node's default is
  // 300 s). Streaming replies are unaffected: this bounds receiving the request, not the response.
  server.requestTimeout = 10_000;
  server.headersTimeout = 10_000;
}
