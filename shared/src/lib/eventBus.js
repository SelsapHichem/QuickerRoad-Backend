const { env } = require("../config/env");
const logger = require("./logger");

const subscriberMap = {
  "payment.confirmed": [() => `${env.services.shipment}/internal/events/payment-confirmed`],
  "delivery.completed": [() => `${env.services.shipment}/internal/events/delivery-completed`],
  "shipment.status_changed": [() => `${env.services.tracking}/internal/events/shipment-status-changed`]
};

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Failed to POST ${url}: ${response.status} ${body}`);
  }
}

async function publish(serviceName, topic, payload) {
  const subscribers = subscriberMap[topic] || [];
  const deliveries = [];

  for (const createUrl of subscribers) {
    const url = createUrl();
    try {
      await postJson(url, { topic, payload, emittedBy: serviceName, emittedAt: new Date().toISOString() });
      deliveries.push({ url, delivered: true });
    } catch (error) {
      deliveries.push({ url, delivered: false, error: error.message });
      logger.warn(serviceName, `event delivery failed for ${topic}`, { url, error: error.message });
    }
  }

  return { topic, subscriberCount: subscribers.length, deliveries };
}

module.exports = { publish };
