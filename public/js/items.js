(function (global) {
  'use strict';

  const { RARITIES, RARITY_ORDER, ELEMENTS, ELEMENT_KEYS, SETS, ELEMENT_TO_SET, SLOT_KEYS, CLASSES, LOADOUT_PRESETS } = global.GameData;

  const STORAGE_KEY = 'crestfall_dungeon_save_v1';

  let itemCounter = Date.now() % 1000000;

  const NAME_PARTS = {
    weapon: {
      sword: ['Kiếm Sắt', 'Trường Kiếm', 'Kiếm Hoàng Gia', 'Thanh Kiếm Cổ'],
      axe: ['Rìu Chiến', 'Chiến Phủ', 'Đại Phủ', 'Rìu Cuồng Nộ'],
      bow: ['Cung Dài', 'Cung Thợ Săn', 'Cung Bạc', 'Thần Cung'],
      staff: ['Trượng Cổ', 'Quyền Trượng', 'Trượng Sao', 'Pháp Trượng'],
    },
    armor: {
      knight: ['Giáp Xích', 'Giáp Tấm Kỵ Sĩ', 'Thánh Giáp'],
      warrior: ['Giáp Da Dày', 'Giáp Chiến Binh', 'Giáp Cuồng Chiến'],
      ranger: ['Áo Choàng Xanh', 'Giáp Da Nhẹ', 'Áo Thợ Săn'],
      mage: ['Áo Pháp Sư', 'Áo Choàng Huyền Bí', 'Lễ Phục Ma Pháp'],
    },
    helmet: {
      knight: ['Mũ Sắt Đóng', 'Mũ Hoàng Gia', 'Mũ Kỵ Sĩ'],
      warrior: ['Mũ Sừng Sắt', 'Mũ Chiến Thần', 'Mũ Đầu Lâu'],
      ranger: ['Mũ Trùm Lông', 'Mũ Gió Nhẹ', 'Mũ Xạ Thủ'],
      mage: ['Mũ Chóp Phép', 'Mũ Tinh Tú', 'Mũ Cổ Ngữ'],
    },
    boots: {
      knight: ['Giày Sắt Kỵ Sĩ', 'Ủng Thép', 'Giày Bảo Hộ'],
      warrior: ['Giày Đinh Thép', 'Ủng Chiến Trận', 'Giày Sấm Sét'],
      ranger: ['Giày Gió Nhẹ', 'Ủng Thợ Săn', 'Giày Tia Chớp'],
      mage: ['Giày Vải Phép', 'Giày Tinh Linh', 'Ủng Ánh Sao'],
    },
  };

  const ELEMENT_SUFFIX = {
    none: '',
    fire: 'Lửa',
    water: 'Nước',
    earth: 'Đất',
    nature: 'Cây',
  };

  function rollRarity(tier, value = Math.random()) {
    const rates = global.RunRules.tiers[tier].rates;
    let cumulative = 0;
    for (let i = 0; i < rates.length; i++) {
      cumulative += rates[i];
      if (value < cumulative / 100) return RARITY_ORDER[i];
    }
    throw new RangeError('Invalid loot roll');
  }

  function generateItem({ rarity, slot, classTag, element, stage = 1, tier = 'easy', rng = Math.random }) {
    const chosenRarity = rarity && RARITIES[rarity] ? rarity : rollRarity(tier, rng());
    const rar = RARITIES[chosenRarity];
    const chosenSlot = slot || SLOT_KEYS[Math.floor(rng() * SLOT_KEYS.length)];
    const classKeys = Object.keys(CLASSES);
    const chosenClass = classTag || classKeys[Math.floor(rng() * classKeys.length)];

    // Element appears starting at Uncommon (or occasionally on Common from deeper stages)
    let chosenElement = element;
    if (!chosenElement) {
      if (chosenRarity !== 'common' || (stage >= 2 && rng() < 0.25)) {
        chosenElement = ELEMENT_KEYS[Math.floor(rng() * ELEMENT_KEYS.length)];
      } else {
        chosenElement = 'none';
      }
    }

    const weaponType = chosenSlot === 'weapon' ? CLASSES[chosenClass].weaponType : null;
    const baseNames = chosenSlot === 'weapon' ? NAME_PARTS.weapon[weaponType] : NAME_PARTS[chosenSlot][chosenClass];
    const baseName = baseNames[Math.min(baseNames.length - 1, Math.floor(rng() * (rar.order >= 2 ? baseNames.length : Math.min(2, baseNames.length))))];
    const elemSuffix = chosenElement !== 'none' ? ` hệ ${ELEMENT_SUFFIX[chosenElement]}` : '';
    const rarityPrefix = chosenRarity === 'legendary' ? '★ ' : chosenRarity === 'epic' ? '✦ ' : '';
    const name = `${rarityPrefix}${baseName}${elemSuffix}`;

    return balanceItem({
      uid: `it_${++itemCounter}_${Math.floor(rng() * 999)}`,
      name, slot: chosenSlot, weaponType, rarity: chosenRarity, classTag: chosenClass,
      element: chosenElement, setId: ELEMENT_TO_SET[chosenElement] || 'royal',
    });
  }

  // Every slot contributes HP and attack. Utility stats grow more slowly.
  const slotBase = {
    weapon: { hp: 8, atk: 8 },
    armor:  { hp: 24, atk: 2 },
    helmet: { hp: 12, atk: 2 },
    boots:  { hp: 8, atk: 2 },
  };

  // The same rules apply to drops, starting gear and items from older saves.
  function balanceItem(item, defaultPreset = 'standard') {
    const rarity = RARITIES[item.rarity];
    const scale = rarity.score / RARITIES.common.score;
    const rank = rarity.order;
    const base = slotBase[item.slot];
    const stats = {
      hp: Math.round(base.hp * scale), atk: Math.round(base.atk * scale),
      def: 0, mp: 0, speed: 0, crit: 0,
    };
    if (item.slot === 'armor') stats.def = 2 + rank * 2;
    if (item.slot === 'helmet') {
      stats.mp = 8 + rank * 6;
      stats.crit = 2 + rank;
    }
    if (item.slot === 'boots') stats.speed = 4 + rank * 3;
    if (item.slot === 'weapon') {
      if (item.classTag === 'knight') stats.def = 1 + rank;
      if (item.classTag === 'warrior') stats.crit = 2 + rank;
      if (item.classTag === 'ranger') stats.speed = 2 + rank;
      if (item.classTag === 'mage') stats.mp = 6 + rank * 4;
    }

    const starter = item.uid?.startsWith?.('start_');
    if (starter) {
      const preset = LOADOUT_PRESETS.find(p => p.id === (item.presetId || defaultPreset)) || LOADOUT_PRESETS[0];
      item.presetId = preset.id;
      const keys = { weapon: ['atk', 'crit'], armor: ['hp', 'mp', 'def'], boots: ['speed'], helmet: [] };
      for (const key of keys[item.slot]) stats[key] += preset.bonuses[key] || 0;
    }

    const bonuses = {
      knight: { hp: 4 + rank * 3, def: 1 + Math.floor(rank / 2) },
      warrior: { atk: 1 + rank, hp: 2 + rank * 2 },
      ranger: { crit: 2 + rank, speed: 1 + rank },
      mage: { mp: 5 + rank * 4, atk: 1 + Math.floor(rank / 2) },
    };
    const classBonus = bonuses[item.classTag];
    const names = { hp: ' HP', mp: ' Mana', atk: ' Công', def: ' Thủ', crit: '% Chí mạng', speed: ' Tốc' };
    const classBonusLabel = Object.entries(classBonus).map(([k, n]) => '+' + n + names[k]).join(', ');
    delete item.requiredLevel;
    return Object.assign(item, {
      stats, classBonus, classBonusLabel, powerScore: rarity.score,
      sellValue: starter ? (['weapon', 'armor'].includes(item.slot) ? 5 : 4) : rarity.score * 2,
    });
  }

  function makeStarterGear(classId, presetId = 'standard') {
    const cls = CLASSES[classId] || CLASSES.knight;
    const equipped = {};
    for (const slot of SLOT_KEYS) {
      const title = slot[0].toUpperCase() + slot.slice(1);
      equipped[slot] = balanceItem({
        uid: 'start_' + slot[0] + '_' + cls.id + '_' + (++itemCounter),
        name: cls['starter' + title + 'Name'], slot, presetId,
        weaponType: slot === 'weapon' ? cls.weaponType : null,
        rarity: 'common', classTag: cls.id, element: 'none', setId: 'royal',
      });
    }
    return equipped;
  }

  function makeBotStats(classId, partyScore) {
    const score = partyScore / SLOT_KEYS.length;
    const rarity = RARITY_ORDER.reduce((best, id) =>
      Math.abs(RARITIES[id].score - score) < Math.abs(RARITIES[best].score - score) ? id : best);
    const equipped = {};
    for (const slot of SLOT_KEYS) {
      equipped[slot] = balanceItem({ uid: 'bot_' + slot, slot, rarity, classTag: classId, element: 'none' });
    }
    const stats = computePlayerStats(classId, equipped);
    stats.atk = Math.round(stats.atk * 0.85);
    return stats;
  }

  function computePlayerStats(classId, equipped) {
    const cls = CLASSES[classId] || CLASSES.knight;
    let maxHp = cls.baseHp;
    let maxMp = cls.baseMp;
    let atk = cls.baseAtk;
    let def = cls.baseDef;
    let speed = cls.baseSpeed;
    let crit = cls.baseCrit;
    let gearScore = 0;

    const elementCounts = { fire: 0, water: 0, earth: 0, nature: 0 };
    const setCounts = {};
    let weaponElement = 'none';

    for (const slot of SLOT_KEYS) {
      const item = equipped?.[slot];
      if (!item) continue;
      const st = item.stats || {};
      maxHp += st.hp || 0;
      maxMp += st.mp || 0;
      atk += st.atk || 0;
      def += st.def || 0;
      speed += st.speed || 0;
      crit += st.crit || 0;
      gearScore += item.powerScore || 0;

      // Apply class special stat if matching class
      if (item.classTag === classId && item.classBonus) {
        maxHp += item.classBonus.hp || 0;
        maxMp += item.classBonus.mp || 0;
        atk += item.classBonus.atk || 0;
        def += item.classBonus.def || 0;
        speed += item.classBonus.speed || 0;
        crit += item.classBonus.crit || 0;
      }

      const sid = item.setId || ELEMENT_TO_SET[item.element || 'none'] || 'royal';
      setCounts[sid] = (setCounts[sid] || 0) + 1;

      if (item.element && item.element !== 'none') {
        const w = item.slot === 'weapon' ? 2 : 1;
        elementCounts[item.element] = (elementCounts[item.element] || 0) + w;
        if (item.slot === 'weapon') weaponElement = item.element;
      }
    }

    // Apply 2-piece & 4-piece Set Bonuses!
    let activeSet = null;
    let awakenedSet = null;
    let skillDmgMult = 1.0;
    for (const sid of Object.keys(setCounts)) {
      const cnt = setCounts[sid];
      const setDef = SETS[sid];
      if (!setDef) continue;
      if (cnt >= 2) {
        activeSet = { id: sid, count: cnt, def: setDef };
        const b2 = setDef.bonus2 || {};
        maxHp += b2.hp || 0;
        maxMp += b2.mp || 0;
        atk += b2.atk || 0;
        def += b2.def || 0;
        speed += b2.speed || 0;
        crit += b2.crit || 0;
      }
      if (cnt >= 4) {
        awakenedSet = { id: sid, count: cnt, def: setDef };
        const b4 = setDef.bonus4 || {};
        maxHp += b4.hp || 0;
        maxMp += b4.mp || 0;
        atk += b4.atk || 0;
        def += b4.def || 0;
        speed += b4.speed || 0;
        crit += b4.crit || 0;
        skillDmgMult = b4.skillDmgMult || 1.2;
      }
    }

    // Active element: Awakened 4-piece Set overrides -> else weapon element -> else dominant equipped element
    let activeElement = 'none';
    if (awakenedSet && awakenedSet.def.element && awakenedSet.def.element !== 'none') {
      activeElement = awakenedSet.def.element;
    } else if (weaponElement !== 'none') {
      activeElement = weaponElement;
    } else {
      let bestCount = 0;
      for (const el of ELEMENT_KEYS) {
        if (elementCounts[el] > bestCount) {
          bestCount = elementCounts[el];
          activeElement = el;
        }
      }
    }

    return {
      maxHp: Math.round(maxHp),
      maxMp: Math.round(maxMp),
      baseHp: cls.baseHp,
      baseMp: cls.baseMp,
      atk: Math.round(atk),
      def: Math.round(def),
      speed: Math.max(55, Math.min(165, Math.round(speed))),
      crit: Math.min(80, Math.round(crit)),
      gearScore: Math.round(gearScore),
      activeElement,
      setCounts,
      activeSet,
      awakenedSet,
      skillDmgMult,
    };
  }

  function defaultProfile() {
    const startClass = 'knight';
    const equipped = makeStarterGear(startClass, 'standard');
    const fireSword = generateItem({ rarity: 'uncommon', slot: 'weapon', classTag: startClass, element: 'fire' });
    fireSword.name = 'Kiếm Hỏa Long (Set)';
    const fireHelm = generateItem({ rarity: 'uncommon', slot: 'helmet', classTag: startClass, element: 'fire' });
    fireHelm.name = 'Mũ Hỏa Long (Set)';
    const frostArmor = generateItem({ rarity: 'rare', slot: 'armor', classTag: 'mage', element: 'water' });
    frostArmor.name = 'Áo Băng Hải (Set)';
    const frostBoots = generateItem({ rarity: 'uncommon', slot: 'boots', classTag: 'ranger', element: 'water' });
    frostBoots.name = 'Giày Băng Hải (Set)';
    return {
      name: 'Hiệp Sĩ',
      classId: startClass,
      presetId: 'standard',
      gold: 30,
      highestStage: 1,
      equipped,
      inventory: [fireSword, fireHelm, frostArmor, frostBoots],
    };
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultProfile();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.equipped) return defaultProfile();
      if (!CLASSES[parsed.classId]) parsed.classId = 'knight';
      delete parsed.level;
      delete parsed.xp;
      parsed.gold = Math.max(0, Number(parsed.gold) || 0);
      parsed.inventory = Array.isArray(parsed.inventory) ? parsed.inventory : [];
      for (const item of [...Object.values(parsed.equipped), ...parsed.inventory]) {
        if (item && RARITIES[item.rarity] && slotBase[item.slot] && CLASSES[item.classTag]) {
          balanceItem(item, parsed.presetId);
        }
      }
      if (JSON.stringify(parsed) !== raw) saveProfile(parsed);
      return parsed;
    } catch (_) {
      return defaultProfile();
    }
  }

  function saveProfile(profile) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (_) {}
  }

  global.Items = {
    rollRarity,
    generateItem,
    makeStarterGear,
    makeBotStats,
    computePlayerStats,
    defaultProfile,
    loadProfile,
    saveProfile,
  };
})(window);
