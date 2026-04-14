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

function forwardJsonBody(proxyReq, req) {
  if (!req.body || Object.keys(req.body).length === 0) {
    return;
  }
  const body = JSON.stringify(req.body);
  proxyReq.setHeader('Content-Type', 'application/json');
  proxyReq.setHeader('Content-Length', Buffer.byteLength(body));
  proxyReq.write(body);
}

for (const [route, target] of Object.entries(routes)) {
  app.use(route, createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite: (path, req) => {
      const original = req.originalUrl || path;
      if (original.startsWith(route)) {
        const rewritten = original.slice(route.length);
        return rewritten || "/";
      }
      return path;
    },
    on: {
      proxyReq(proxyReq, req) {
        forwardJsonBody(proxyReq, req);
      },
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
