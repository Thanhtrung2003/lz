const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../public/js/run-rules');
global.window = { RunRules: rules };
require('../public/js/data');
require('../public/js/items');
const { Items, GameData } = window;
const { RARITY_ORDER, SLOT_KEYS, CLASS_KEYS, LOADOUT_PRESETS } = GameData;

test('all four slots gain health and attack with rarity for every class', () => {
  for (const classTag of CLASS_KEYS) {
    for (const slot of SLOT_KEYS) {
      let prev = { maxHp: 100, atk: 0, gearScore: 0 };
      for (const rarity of RARITY_ORDER) {
        const options = { classTag, slot, rarity, element: 'fire' };
        const item = Items.generateItem(options);
        const other = Items.generateItem({ ...options, stage: 4, tier: 'hell' });
        assert.deepEqual(item.stats, other.stats);
        const stats = Items.computePlayerStats(classTag, { [slot]: item });
        assert.ok(stats.maxHp > prev.maxHp && stats.atk > prev.atk);
        assert.ok(stats.gearScore > prev.gearScore);
        assert.equal(stats.activeElement, 'fire');
        prev = stats;
      }
    }
  }
});

test('starting presets and bots use the same gear rules', () => {
  for (const cls of CLASS_KEYS) {
    for (const preset of LOADOUT_PRESETS) {
      const gear = Items.makeStarterGear(cls, preset.id);
      const stats = Items.computePlayerStats(cls, gear);
      assert.equal(stats.gearScore, 40);
      assert.ok(Object.values(gear).every(i => i.stats.hp && i.stats.atk && i.name));
    }
    const weak = Items.makeBotStats(cls, 40);
    const strong = Items.makeBotStats(cls, 220);
    assert.ok(strong.atk > weak.atk && strong.maxHp > weak.maxHp);
  }
  const factor = gearScore => rules.difficulty('hard', 3, [{ gearScore }], 1).factor;
  assert.equal(factor(40), factor(220));
});

test('old saves retain possessions, recalculate once without random rolls and remove XP', t => {
  const profile = Items.defaultProfile();
  const expected = structuredClone(profile);
  profile.level = 99;
  profile.xp = 123;
  profile.gold = expected.gold = 6385;
  for (const i of [...Object.values(profile.equipped), ...profile.inventory]) {
    i.stats.hp = 9999;
    i.requiredLevel = 88;
    i.powerScore = 765;
    delete i.presetId;
  }
  let save = JSON.stringify(profile);
  global.localStorage = { getItem: () => save, setItem: (_, value) => { save = value; } };
  t.after(() => { delete global.localStorage; });
  assert.deepEqual(Items.loadProfile(), expected);
  assert.deepEqual(JSON.parse(save), expected);
  assert.deepEqual(Items.loadProfile(), expected);
});
