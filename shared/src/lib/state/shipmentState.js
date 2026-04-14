const transitions = {
  CREATED: ["MATCHED"],
  MATCHED: ["FUNDED"],
  FUNDED: ["IN_TRANSIT"],
  IN_TRANSIT: ["DELIVERED"],
  DELIVERED: ["VERIFIED"],
  VERIFIED: ["CLOSED"]
};

function assertTransition(current, next) {
  const allowed = transitions[current] || [];
  if (!allowed.includes(next)) {
    throw new Error(`INVALID_STATE_TRANSITION:${current}->${next}`);
  }
}

module.exports = {
  transitions,
  assertTransition
};
