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

async function run() {
  const out = [];

  const identityHealth = await request("http://localhost:3001/health");
  const shipmentHealth = await request("http://localhost:3002/health");
  const paymentHealth = await request("http://localhost:3003/health");
  out.push({ step: "health.identity", ...identityHealth });
  out.push({ step: "health.shipment", ...shipmentHealth });
  out.push({ step: "health.payment", ...paymentHealth });

  const user = await request("http://localhost:3001/users", {
    method: "POST",
    body: JSON.stringify({
      email: `demo_${Date.now()}@quickerroad.local`,
      password: "123",
      role: "sender"
    })
  });
  out.push({ step: "identity.create_user", ...user });
  if (!user.ok) {
    throw new Error("Failed to create user");
  }

  const shipment = await request("http://localhost:3002/shipments", {
    method: "POST",
    body: JSON.stringify({
      origin: "Paris",
      destination: "Lagos",
      value: 12000,
      senderId: user.body.user.id
    })
  });
  out.push({ step: "shipment.create", ...shipment });
  if (!shipment.ok) {
    throw new Error("Failed to create shipment");
  }

  const setMatched = await request(`http://localhost:3002/shipments/${shipment.body.id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: "MATCHED" })
  });
  out.push({ step: "shipment.set_matched", ...setMatched });
  if (!setMatched.ok) {
    throw new Error("Failed to transition shipment to MATCHED");
  }

  const payment = await request("http://localhost:3003/payments", {
    method: "POST",
    body: JSON.stringify({
      shipmentId: shipment.body.id,
      amount: 1200,
      currency: "USD"
    })
  });
  out.push({ step: "payment.create", ...payment });
  if (!payment.ok) {
    throw new Error("Failed to create payment");
  }

  const confirmPayment = await request(`http://localhost:3003/payments/${payment.body.id}/confirm`, {
    method: "POST"
  });
  out.push({ step: "payment.confirm", ...confirmPayment });
  if (!confirmPayment.ok) {
    throw new Error("Failed to confirm payment");
  }

  await new Promise((resolve) => setTimeout(resolve, 300));

  const shipmentAfterPayment = await request(`http://localhost:3002/shipments/${shipment.body.id}`);
  out.push({ step: "shipment.after_payment_event", ...shipmentAfterPayment });

  console.log(JSON.stringify(out, null, 2));
}

run().catch((error) => {
  console.error("DEMO_FAILED", error.message);
  process.exitCode = 1;
});
