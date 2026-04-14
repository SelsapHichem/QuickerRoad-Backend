module.exports = {
  apps: [
    { name: "gateway", script: "gateway/src/index.js", env: { PORT: 3000 } },
    { name: "identity", script: "services/identity/src/index.js", env: { PORT: 3001 } },
    { name: "shipment", script: "services/shipment/src/index.js", env: { PORT: 3002 } },
    { name: "payment", script: "services/payment/src/index.js", env: { PORT: 3003 } },
    { name: "insurance", script: "services/insurance/src/index.js", env: { PORT: 3004 } },
    { name: "tracking", script: "services/tracking/src/index.js", env: { PORT: 3005 } },
    { name: "delivery", script: "services/delivery/src/index.js", env: { PORT: 3006 } },
    { name: "claims", script: "services/claims/src/index.js", env: { PORT: 3007 } },
    { name: "risk", script: "services/risk/src/index.js", env: { PORT: 3008 } },
    { name: "matching", script: "services/matching/src/index.js", env: { PORT: 3009 } }
  ]
};
