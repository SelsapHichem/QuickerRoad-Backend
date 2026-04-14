const express = require("express");
const rateLimit = require("express-rate-limit");
const { createProxyMiddleware } = require("http-proxy-middleware");
const { env, logger } = require("@quickerroad/shared");

const app = express();
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false
});

app.use(limiter);
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({
    service: 'gateway',
    status: 'ok',
    routes: [
      '/identity',
      '/shipment',
      '/payment',
      '/insurance',
      '/tracking',
      '/delivery',
      '/claims',
      '/risk',
      '/matching'
    ]
  });
});

const routes = {
  '/identity': env.services.identity,
  '/shipment': env.services.shipment,
  '/payment': env.services.payment,
  '/insurance': env.services.insurance,
  '/tracking': env.services.tracking,
  '/delivery': env.services.delivery,
  '/claims': env.services.claims,
  '/risk': env.services.risk,
  '/matching': env.services.matching
};

for (const [route, target] of Object.entries(routes)) {
  app.use(route, createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite: (path) => path.replace(route, ''),
    on: {
      error(error, req, res) {
        logger.error('gateway', 'proxy failure', { route, target, error: error.message });
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ errorCode: 'BAD_GATEWAY', message: `Proxy to ${target} failed` }));
      }
    }
  }));
}

app.listen(env.ports.gateway, () => {
  logger.info('gateway', `listening on port ${env.ports.gateway}`);
});
