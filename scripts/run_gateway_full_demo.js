const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  return { ok: response.ok, status: response.status, body };
}

async function waitForHealth(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await request(url);
      if (res.ok) {
        return true;
      }
    } catch {
      // retry
    }
    await sleep(400);
  }
  return false;
}

function startService(scriptPath, name) {
  const child = spawn(process.execPath, [scriptPath], {
    stdio: ["ignore", "ignore", "ignore"],
    cwd: process.cwd(),
    env: process.env
  });

  return child;
}

async function run() {
  const services = [
    { name: "identity", script: "services/identity/src/index.js", health: "http://localhost:3001/health" },
    { name: "shipment", script: "services/shipment/src/index.js", health: "http://localhost:3002/health" },
    { name: "payment", script: "services/payment/src/index.js", health: "http://localhost:3003/health" },
    { name: "insurance", script: "services/insurance/src/index.js", health: "http://localhost:3004/health" },
    { name: "tracking", script: "services/tracking/src/index.js", health: "http://localhost:3005/health" },
    { name: "delivery", script: "services/delivery/src/index.js", health: "http://localhost:3006/health" },
    { name: "gateway", script: "gateway/src/index.js", health: "http://localhost:3000/health" }
  ];

  const children = [];
  const out = [];
  global.__gatewayDemoOut = out;

  try {
    for (const svc of services) {
      children.push(startService(svc.script, svc.name));
    }

    for (const svc of services) {
      const ok = await waitForHealth(svc.health);
      out.push({ step: `health.${svc.name}`, ok });
      if (!ok) {
        throw new Error(`Health check failed for ${svc.name}`);
      }
    }

    const user = await request("http://localhost:3000/identity/users", {
      method: "POST",
      body: JSON.stringify({
        email: `gateway_demo_${Date.now()}@quickerroad.local`,
        password: "123",
        role: "sender"
      })
    });
    out.push({ step: "identity.create_user.via_gateway", ...user });
    if (!user.ok) throw new Error("create user failed");

    const shipment = await request("http://localhost:3000/shipment/shipments", {
      method: "POST",
      body: JSON.stringify({
        origin: "Paris",
        destination: "Lagos",
        value: 12000,
        senderId: user.body.user.id
      })
    });
    out.push({ step: "shipment.create.via_gateway", ...shipment });
    if (!shipment.ok) throw new Error("create shipment failed");

    const matched = await request(`http://localhost:3000/shipment/shipments/${shipment.body.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "MATCHED" })
    });
    out.push({ step: "shipment.set_matched.via_gateway", ...matched });
    if (!matched.ok) throw new Error("set MATCHED failed");

    const insuranceQuote = await request("http://localhost:3000/insurance/quotes", {
      method: "POST",
      body: JSON.stringify({ shipmentValue: shipment.body.value })
    });
    out.push({ step: "insurance.quote.via_gateway", ...insuranceQuote });
    if (!insuranceQuote.ok) throw new Error("insurance quote failed");

    const payment = await request("http://localhost:3000/payment/payments", {
      method: "POST",
      body: JSON.stringify({
        shipmentId: shipment.body.id,
        amount: 1200,
        currency: "USD"
      })
    });
    out.push({ step: "payment.create.via_gateway", ...payment });
    if (!payment.ok) throw new Error("create payment failed");

    const paymentConfirm = await request(`http://localhost:3000/payment/payments/${payment.body.id}/confirm`, {
      method: "POST"
    });
    out.push({ step: "payment.confirm.via_gateway", ...paymentConfirm });
    if (!paymentConfirm.ok) throw new Error("confirm payment failed");

    await sleep(250);

    const inTransit = await request(`http://localhost:3000/shipment/shipments/${shipment.body.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "IN_TRANSIT" })
    });
    out.push({ step: "shipment.set_in_transit.via_gateway", ...inTransit });
    if (!inTransit.ok) throw new Error("set IN_TRANSIT failed");

    const deliveryJob = await request("http://localhost:3000/delivery/jobs", {
      method: "POST",
      body: JSON.stringify({
        shipmentId: shipment.body.id,
        courier: "DemoCourier"
      })
    });
    out.push({ step: "delivery.create_job.via_gateway", ...deliveryJob });
    if (!deliveryJob.ok) throw new Error("create delivery job failed");

    const deliveryComplete = await request(`http://localhost:3000/delivery/jobs/${deliveryJob.body.id}/complete`, {
      method: "POST"
    });
    out.push({ step: "delivery.complete_job.via_gateway", ...deliveryComplete });
    if (!deliveryComplete.ok) throw new Error("complete delivery job failed");

    await sleep(300);

    const shipmentAfterFlow = await request(`http://localhost:3000/shipment/shipments/${shipment.body.id}`);
    out.push({ step: "shipment.final_state.via_gateway", ...shipmentAfterFlow });

    const trackingEvents = await request(`http://localhost:3000/tracking/events/${shipment.body.id}`);
    out.push({ step: "tracking.events.via_gateway", ...trackingEvents });

    const outputPath = path.join(process.cwd(), "scripts", "gateway_demo_result.json");
    fs.writeFileSync(outputPath, JSON.stringify(out, null, 2));
    console.log(`DEMO_RESULT_WRITTEN ${outputPath}`);
  } finally {
    for (const child of children) {
      if (!child.killed) {
        child.kill();
      }
    }
  }
}

run().catch((error) => {
  const outputPath = path.join(process.cwd(), "scripts", "gateway_demo_result.json");
  const out = global.__gatewayDemoOut || [];
  out.push({ step: "error", message: error.message });
  fs.writeFileSync(outputPath, JSON.stringify(out, null, 2));
  console.error("GATEWAY_DEMO_FAILED", error.message);
  process.exitCode = 1;
});
