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

  function rollRarity(stage = 1, isBoss = false, rng = Math.random) {
    // Base drop rates: Common 48%, Uncommon 28%, Rare 15%, Epic 7%, Legendary 2%
    // Deeper stages and boss drops gently boost higher rarities
    const boost = (stage - 1) * 0.8 + (isBoss ? 1 : 0);
    const weights = {
      common: Math.max(12, 48 - boost * 10),
      uncommon: Math.max(18, 28 - boost * 1.5),
      rare: 15 + boost * 5,
      epic: 7 + boost * 4.2,
      legendary: 2 + boost * 2.4,
    };
    if (isBoss) weights.common = Math.max(8, weights.common * 0.4);
    const total = RARITY_ORDER.reduce((sum, r) => sum + weights[r], 0);
    let roll = rng() * total;
    for (const r of RARITY_ORDER) {
      roll -= weights[r];
      if (roll <= 0) return r;
    }
    return 'common';
  }

  function rollChestRarity(stage = 1, rngVal = Math.random()) {
    const boost = (stage - 1) * 0.7;
    const weights = {
      common: Math.max(10, 42 - boost * 9),
      uncommon: 28,
      rare: 18 + boost * 3.5,
      epic: 9 + boost * 3.5,
      legendary: 3 + boost * 2.2,
    };
    const total = RARITY_ORDER.reduce((s, r) => s + weights[r], 0);
    let roll = rngVal * total;
    for (const r of RARITY_ORDER) {
      roll -= weights[r];
      if (roll <= 0) return r;
    }
    return 'common';
  }

  function generateItem({ rarity, slot, classTag, element, stage = 1, playerLevel = 1, forcedLevel = null, rng = Math.random }) {
    const chosenRarity = rarity && RARITIES[rarity] ? rarity : rollRarity(stage, false, rng);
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

    // Level requirement scales with rarity & stage so lobby level gate feels rewarding & clear
    const baseReq = forcedLevel !== null
      ? forcedLevel
      : Math.max(1, Math.min(20, Math.round(playerLevel + (stage - 1) * 0.7 + rar.levelBias - 1 + (rng() < 0.35 ? 1 : 0))));
    const requiredLevel = Math.max(1, baseReq);

    const scale = (1 + (requiredLevel - 1) * 0.26) * rar.powerMult;
    const stats = { hp: 0, mp: 0, atk: 0, def: 0, speed: 0, crit: 0 };
    let weaponType = null;

    if (chosenSlot === 'weapon') {
      weaponType = CLASSES[chosenClass].weaponType;
      stats.atk = Math.max(3, Math.round((5.5 + rng() * 2.5) * scale));
      if (chosenClass === 'mage') stats.mp = Math.round((8 + rng() * 6) * scale);
      if (chosenClass === 'warrior') stats.hp = Math.round((6 + rng() * 6) * scale);
      if (chosenClass === 'ranger') stats.crit = Math.min(25, Math.round((3 + rng() * 3) * rar.powerMult));
      if (chosenClass === 'knight') stats.def = Math.round((1 + rng() * 1.5) * rar.powerMult);
    } else if (chosenSlot === 'armor') {
      if (chosenClass === 'knight') {
        stats.hp = Math.round((24 + rng() * 10) * scale);
        stats.def = Math.round((3.2 + rng() * 1.5) * scale);
      } else if (chosenClass === 'mage') {
        stats.mp = Math.round((26 + rng() * 12) * scale);
        stats.hp = Math.round((10 + rng() * 6) * scale);
        stats.atk = Math.round((2.2 + rng() * 1.8) * scale);
      } else if (chosenClass === 'warrior') {
        stats.hp = Math.round((18 + rng() * 9) * scale);
        stats.atk = Math.round((2.6 + rng() * 1.8) * scale);
      } else {
        stats.hp = Math.round((12 + rng() * 8) * scale);
        stats.speed = Math.round((4 + rng() * 3) * rar.powerMult);
        stats.crit = Math.round((3 + rng() * 2) * rar.powerMult);
      }
    } else if (chosenSlot === 'helmet') {
      if (chosenClass === 'mage') {
        stats.mp = Math.round((16 + rng() * 8) * scale);
        stats.crit = Math.round((2 + rng() * 2) * rar.powerMult);
      } else if (chosenClass === 'knight') {
        stats.hp = Math.round((14 + rng() * 8) * scale);
        stats.def = Math.round((2 + rng() * 1.2) * scale);
      } else if (chosenClass === 'warrior') {
        stats.hp = Math.round((10 + rng() * 7) * scale);
        stats.atk = Math.round((2.5 + rng() * 1.5) * scale);
      } else {
        stats.crit = Math.round((4 + rng() * 3) * rar.powerMult);
        stats.atk = Math.round((2 + rng() * 1.2) * scale);
      }
    } else if (chosenSlot === 'boots') {
      stats.speed = Math.min(28, Math.round((4.5 + rng() * 3.5) * rar.powerMult));
      if (chosenClass === 'ranger') {
        stats.speed = Math.min(34, Math.round(stats.speed * 1.35));
        stats.crit = Math.round((2 + rng() * 2) * rar.powerMult);
      } else if (chosenClass === 'mage') {
        stats.mp = Math.round((10 + rng() * 6) * scale);
      } else if (chosenClass === 'knight') {
        stats.def = Math.round((1.5 + rng() * 1) * rar.powerMult);
        stats.hp = Math.round((8 + rng() * 5) * scale);
      } else {
        stats.atk = Math.round((1.5 + rng() * 1.5) * scale);
      }
    }

    // Class-matching special bonus description
    const classBonus = {};
    let classBonusLabel = '';
    if (chosenClass === 'knight') {
      classBonus.hp = Math.max(8, Math.round(10 * rar.powerMult));
      classBonus.def = Math.max(1, Math.round(1.5 * rar.powerMult));
      classBonusLabel = `+${classBonus.hp} HP, +${classBonus.def} Thủ`;
    } else if (chosenClass === 'warrior') {
      classBonus.atk = Math.max(2, Math.round(3 * rar.powerMult));
      classBonus.hp = Math.max(6, Math.round(7 * rar.powerMult));
      classBonusLabel = `+${classBonus.atk} Công, +${classBonus.hp} HP`;
    } else if (chosenClass === 'ranger') {
      classBonus.crit = Math.max(3, Math.round(4 * rar.powerMult));
      classBonus.speed = Math.max(3, Math.round(4 * rar.powerMult));
      classBonusLabel = `+${classBonus.crit}% Chí mạng, +${classBonus.speed} Tốc`;
    } else {
      classBonus.mp = Math.max(10, Math.round(14 * rar.powerMult));
      classBonus.atk = Math.max(2, Math.round(2.5 * rar.powerMult));
      classBonusLabel = `+${classBonus.mp} Mana, +${classBonus.atk} Phép`;
    }

    const baseNames = chosenSlot === 'weapon' ? NAME_PARTS.weapon[weaponType] : NAME_PARTS[chosenSlot][chosenClass];
    const baseName = baseNames[Math.min(baseNames.length - 1, Math.floor(rng() * (rar.order >= 2 ? baseNames.length : Math.min(2, baseNames.length))))];
    const elemSuffix = chosenElement !== 'none' ? ` hệ ${ELEMENT_SUFFIX[chosenElement]}` : '';
    const rarityPrefix = chosenRarity === 'legendary' ? '★ ' : chosenRarity === 'epic' ? '✦ ' : '';
    const name = `${rarityPrefix}${baseName}${elemSuffix}`;

    const powerScore = Math.round(
      stats.atk * 2.2 + stats.def * 2.5 + stats.hp * 0.35 + stats.mp * 0.3 + stats.speed * 0.7 + stats.crit * 1.1 + rar.order * 6
    );

    const sellValue = Math.max(5, Math.round(powerScore * 1.4));

    const setId = ELEMENT_TO_SET[chosenElement] || 'royal';
    return {
      uid: `it_${++itemCounter}_${Math.floor(rng() * 999)}`,
      name,
      slot: chosenSlot,
      weaponType,
      rarity: chosenRarity,
      classTag: chosenClass,
      element: chosenElement,
      setId,
      requiredLevel,
      powerScore,
      sellValue,
      stats,
      classBonus,
      classBonusLabel,
    };
  }

  function makeStarterGear(classId, presetId = 'standard') {
    const cls = CLASSES[classId] || CLASSES.knight;
    const preset = LOADOUT_PRESETS.find((p) => p.id === presetId) || LOADOUT_PRESETS[0];
    const equipped = {
      weapon: {
        uid: `start_w_${classId}`,
        name: cls.starterWeaponName,
        slot: 'weapon',
        weaponType: cls.weaponType,
        rarity: 'common',
        classTag: classId,
        element: 'none',
        setId: 'royal',
        requiredLevel: 1,
        powerScore: 10,
        sellValue: 5,
        stats: { hp: 0, mp: 0, atk: 4 + (preset.bonuses.atk || 0), def: 0, speed: 0, crit: preset.bonuses.crit || 0 },
        classBonus: classId === 'mage' ? { mp: 8 } : classId === 'warrior' ? { atk: 2 } : classId === 'ranger' ? { crit: 3 } : { def: 1 },
        classBonusLabel: classId === 'mage' ? '+8 Mana' : classId === 'warrior' ? '+2 Công' : classId === 'ranger' ? '+3% Chí mạng' : '+1 Thủ',
      },
      armor: {
        uid: `start_a_${classId}`,
        name: cls.starterArmorName,
        slot: 'armor',
        weaponType: null,
        rarity: 'common',
        classTag: classId,
        element: 'none',
        setId: 'royal',
        requiredLevel: 1,
        powerScore: 10,
        sellValue: 5,
        stats: {
          hp: (classId === 'knight' ? 12 : 4) + (preset.bonuses.hp || 0),
          mp: (classId === 'mage' ? 12 : 0) + (preset.bonuses.mp || 0),
          atk: 0,
          def: 1 + (preset.bonuses.def || 0),
          speed: 0,
          crit: 0,
        },
        classBonus: classId === 'knight' ? { hp: 8 } : classId === 'mage' ? { mp: 10 } : classId === 'warrior' ? { hp: 5 } : { speed: 3 },
        classBonusLabel: classId === 'knight' ? '+8 HP' : classId === 'mage' ? '+10 Mana' : classId === 'warrior' ? '+5 HP' : '+3 Tốc',
      },
      helmet: {
        uid: `start_h_${classId}`,
        name: cls.starterHelmetName,
        slot: 'helmet',
        weaponType: null,
        rarity: 'common',
        classTag: classId,
        element: 'none',
        setId: 'royal',
        requiredLevel: 1,
        powerScore: 8,
        sellValue: 4,
        stats: { hp: classId === 'knight' || classId === 'warrior' ? 6 : 0, mp: classId === 'mage' ? 8 : 0, atk: 1, def: 1, speed: 0, crit: classId === 'ranger' ? 3 : 0 },
        classBonus: { atk: 1 },
        classBonusLabel: '+1 Công',
      },
      boots: {
        uid: `start_b_${classId}`,
        name: cls.starterBootsName,
        slot: 'boots',
        weaponType: null,
        rarity: 'common',
        classTag: classId,
        element: 'none',
        setId: 'royal',
        requiredLevel: 1,
        powerScore: 8,
        sellValue: 4,
        stats: { hp: 0, mp: 0, atk: 0, def: 0, speed: Math.max(0, 4 + (preset.bonuses.speed || 0)), crit: 0 },
        classBonus: { speed: 2 },
        classBonusLabel: '+2 Tốc',
      },
    };
    return equipped;
  }

  function computePlayerStats(classId, level, equipped) {
    const cls = CLASSES[classId] || CLASSES.knight;
    // Start base 100 HP & 100 Mana at level 1 (small growth per level)
    let maxHp = cls.baseHp + (level - 1) * 10;
    let maxMp = cls.baseMp + (level - 1) * 8;
    let atk = cls.baseAtk + (level - 1) * 2;
    let def = cls.baseDef + Math.floor((level - 1) * 0.6);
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
    // Give player 1 extra Lv.1 Uncommon elemental weapon in inventory so they can try elemental skill evolution right away in Lobby!
    const fireSword = generateItem({ rarity: 'uncommon', slot: 'weapon', classTag: startClass, element: 'fire', forcedLevel: 1 });
    fireSword.name = 'Kiếm Hỏa Long (Set)';
    const fireHelm = generateItem({ rarity: 'uncommon', slot: 'helmet', classTag: startClass, element: 'fire', forcedLevel: 1 });
    fireHelm.name = 'Mũ Hỏa Long (Set)';
    const frostArmor = generateItem({ rarity: 'rare', slot: 'armor', classTag: 'mage', element: 'water', forcedLevel: 1 });
    frostArmor.name = 'Áo Băng Hải (Set)';
    const frostBoots = generateItem({ rarity: 'uncommon', slot: 'boots', classTag: 'ranger', element: 'water', forcedLevel: 1 });
    frostBoots.name = 'Giày Băng Hải (Set)';
    const lockedEpic = generateItem({ rarity: 'epic', slot: 'armor', classTag: 'knight', element: 'earth', forcedLevel: 3 });
    return {
      name: 'Hiệp Sĩ',
      classId: startClass,
      presetId: 'standard',
      level: 1,
      xp: 0,
      gold: 30,
      highestStage: 1,
      equipped,
      inventory: [fireSword, fireHelm, frostArmor, frostBoots, lockedEpic],
    };
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultProfile();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.equipped) return defaultProfile();
      if (!CLASSES[parsed.classId]) parsed.classId = 'knight';
      parsed.level = Math.max(1, Number(parsed.level) || 1);
      parsed.xp = Math.max(0, Number(parsed.xp) || 0);
      parsed.gold = Math.max(0, Number(parsed.gold) || 0);
      parsed.inventory = Array.isArray(parsed.inventory) ? parsed.inventory : [];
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
    rollChestRarity,
    generateItem,
    makeStarterGear,
    computePlayerStats,
    defaultProfile,
    loadProfile,
    saveProfile,
  };
})(window);
