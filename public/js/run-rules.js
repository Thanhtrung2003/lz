// Shared by the browser and the room server. Rates follow RARITY_ORDER.
(function (root) {
  'use strict';
  const tiers = {
    easy:   { name: 'Dễ',         multiplier: 0.75, power: 1,   rates: [60, 30, 10,  0,  0] },
    normal: { name: 'Trung bình', multiplier: 1,    power: 1.8, rates: [25, 35, 32,  8,  0] },
    hard:   { name: 'Khó',        multiplier: 1.5,  power: 3,   rates: [ 0,  0, 70, 25,  5] },
    hell:   { name: 'Địa ngục',   multiplier: 2.2,  power: 5,   rates: [ 0,  0, 35, 45, 20] },
  };
  const objectives = ['hunt', 'treasure', 'seals', 'ritual'];
  function objectiveFor(seed, stage) {
    // Decode one of the 24 permutations, shared across all players.
    const pool = objectives.slice();
    let index = seed;
    for (let i = 1; i < stage; i++) {
      const choice = index % pool.length;
      index = Math.floor(index / pool.length);
      pool.splice(choice, 1);
    }
    return pool[index % pool.length];
  }
  function difficulty(tier, stage, players, bots) {
    const playerCount = players.length + bots;
    const avgLevel = players.reduce((n, p) => n + (p.level || 1), 0) / players.length;
    const avgGear = players.reduce((n, p) => n + (p.gearScore || 10), 0) / players.length;
    const base = 1 + (stage - 1) * 0.35 + (avgLevel - 1) * 0.14 +
      Math.max(0, avgGear - 16) * 0.014 + (playerCount - 1) * 0.24;
    return { tier, playerCount, avgLevel: +avgLevel.toFixed(1), avgGear: Math.round(avgGear),
      factor: +(base * tiers[tier].multiplier).toFixed(2) };
  }
  const rules = { tiers, stages: objectives.length, objectiveFor, difficulty };
  if (typeof module !== 'undefined') module.exports = rules;
  else root.RunRules = rules;
})(globalThis);
