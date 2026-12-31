const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../public/js/run-rules');
global.window = { RunRules: rules };
require('../public/js/data');
require('../public/js/items');
require('../public/js/dungeon');
const { Items, GameData, DungeonGen } = window;

test('each run uses all four objectives in shuffled order', () => {
  const orders = new Set();
  for (let seed = 0; seed < 24; seed++) {
    const tasks = GameData.BIOMES.map((_, i) => rules.objectiveFor(seed, i + 1));
    assert.equal(new Set(tasks).size, rules.stages);
    orders.add(tasks.join());
  }
  assert.equal(orders.size, 24);
});

test('each tier matches its displayed drop rates, including zero weights', () => {
  let lastFactor = 0;
  for (const [tier, config] of Object.entries(rules.tiers)) {
    const counts = GameData.RARITY_ORDER.map(() => 0);
    for (let i = 0; i < 10000; i++) {
      const rarity = Items.rollRarity(tier, i / 10000);
      counts[GameData.RARITIES[rarity].order]++;
    }
    assert.deepEqual(counts, config.rates.map(rate => rate * 100));
    const { factor } = rules.difficulty(tier, 1, [{ level: 1, gearScore: 24 }], 0);
    assert.ok(factor > lastFactor);
    lastFactor = factor;
    const item = Items.generateItem({ tier, rng: () => 0 });
    assert.ok(!('requiredLevel' in item));
    if (tier === 'hard' || tier === 'hell') assert.equal(item.rarity, 'rare');
  }
});

test('generated maps provide chests and seals for objectives', () => {
  for (let seed = 0; seed < 200; seed++) {
    const map = DungeonGen.generateDungeon(1 + seed % rules.stages, seed);
    assert.ok(map.chestSpawns.length && map.seals.length);
  }
});
