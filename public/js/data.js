(function (global) {
  'use strict';

  const RARITIES = {
    common: {
      id: 'common', name: 'Thường', en: 'Common',
      bg: '#f1f5f9', bgDark: '#cbd5e1', border: '#94a3b8', text: '#1e293b',
      glow: 'rgba(241,245,249,0.55)', dropRate: 48, powerMult: 1.0, statCount: 1, levelBias: 0, order: 0,
    },
    uncommon: {
      id: 'uncommon', name: 'Khá', en: 'Uncommon',
      bg: '#22c55e', bgDark: '#16a34a', border: '#14532d', text: '#ffffff',
      glow: 'rgba(34,197,94,0.65)', dropRate: 28, powerMult: 1.28, statCount: 2, levelBias: 1, order: 1,
    },
    rare: {
      id: 'rare', name: 'Hiếm', en: 'Rare',
      bg: '#3b82f6', bgDark: '#2563eb', border: '#1e3a8a', text: '#ffffff',
      glow: 'rgba(59,130,246,0.7)', dropRate: 15, powerMult: 1.62, statCount: 3, levelBias: 2, order: 2,
    },
    epic: {
      id: 'epic', name: 'Sử Thi', en: 'Epic',
      bg: '#a855f7', bgDark: '#9333ea', border: '#581c87', text: '#ffffff',
      glow: 'rgba(168,85,247,0.78)', dropRate: 7, powerMult: 2.05, statCount: 4, levelBias: 3, order: 3,
    },
    legendary: {
      id: 'legendary', name: 'Huyền Thoại', en: 'Legendary',
      bg: '#ef4444', bgDark: '#dc2626', border: '#fef08a', text: '#fef08a',
      glow: 'rgba(239,68,68,0.88)', dropRate: 2, powerMult: 2.65, statCount: 5, levelBias: 4, order: 4,
    },
  };

  const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

  const ELEMENTS = {
    none: { id: 'none', name: 'Vật lý', icon: '✦', color: '#e2e8f0', dark: '#64748b', desc: 'Đòn đánh cơ bản' },
    fire: { id: 'fire', name: 'Lửa', icon: '🔥', color: '#ff6b35', dark: '#b91c1c', desc: 'Đốt cháy theo thời gian & nổ diện rộng' },
    water: { id: 'water', name: 'Nước', icon: '💧', color: '#38bdf8', dark: '#0369a1', desc: 'Làm chậm / đóng băng & hồi phục nhẹ' },
    earth: { id: 'earth', name: 'Đất', icon: '🪨', color: '#eab308', dark: '#854d0e', desc: 'Gây choáng & tạo khiên đá giảm sát thương' },
    nature: { id: 'nature', name: 'Cây', icon: '🌿', color: '#4ade80', dark: '#15803d', desc: 'Nhiễm độc, trói chân & hút sinh lực' },
  };

  const ELEMENT_KEYS = ['fire', 'water', 'earth', 'nature'];

  // Equipment Sets — Wearing 2 pieces activates Set Bonus, 4 pieces unlocks Awakened Set Skill Evolution!
  const SETS = {
    royal: {
      id: 'royal',
      name: 'Bộ Hoàng Gia',
      element: 'none',
      color: '#fde047',
      dark: '#a16207',
      icon: '👑',
      bonus2Label: '+18 HP, +12 Mana, +2 Công',
      bonus2: { hp: 18, mp: 12, atk: 2 },
      bonus4Label: 'Thức Tỉnh: Chiêu cường hóa +20% sát thương & hào quang vàng',
      bonus4: { atk: 4, def: 2, skillDmgMult: 1.2 },
    },
    pyro: {
      id: 'pyro',
      name: 'Bộ Hỏa Long',
      element: 'fire',
      color: '#ff6b35',
      dark: '#b91c1c',
      icon: '🔥',
      bonus2Label: '+5 Công, đánh thường gây Bỏng',
      bonus2: { atk: 5, crit: 4 },
      bonus4Label: 'Thức Tỉnh Hỏa Long: Chiêu nổ cầu lửa & đốt lan!',
      bonus4: { atk: 8, hp: 16, skillDmgMult: 1.25 },
    },
    frost: {
      id: 'frost',
      name: 'Bộ Băng Hải',
      element: 'water',
      color: '#38bdf8',
      dark: '#0369a1',
      icon: '💧',
      bonus2Label: '+24 Mana, +15% hồi Mana',
      bonus2: { mp: 24, def: 1 },
      bonus4Label: 'Thức Tỉnh Băng Hải: Chiêu đóng băng sâu & hồi HP!',
      bonus4: { mp: 28, hp: 18, skillDmgMult: 1.2 },
    },
    stone: {
      id: 'stone',
      name: 'Bộ Nham Thạch',
      element: 'earth',
      color: '#eab308',
      dark: '#854d0e',
      icon: '🪨',
      bonus2Label: '+34 HP, +4 Thủ',
      bonus2: { hp: 34, def: 4 },
      bonus4Label: 'Thức Tỉnh Nham Thạch: Chiêu tạo khiên đá & chấn động!',
      bonus4: { hp: 42, def: 6, skillDmgMult: 1.2 },
    },
    sylvan: {
      id: 'sylvan',
      name: 'Bộ Cổ Mộc',
      element: 'nature',
      color: '#4ade80',
      dark: '#15803d',
      icon: '🌿',
      bonus2Label: '+10 Tốc chạy, +8% Chí mạng',
      bonus2: { speed: 10, crit: 8 },
      bonus4Label: 'Thức Tỉnh Cổ Mộc: Chiêu bắn thêm gai độc & hút máu!',
      bonus4: { speed: 10, crit: 10, skillDmgMult: 1.22 },
    },
  };

  const ELEMENT_TO_SET = {
    none: 'royal',
    fire: 'pyro',
    water: 'frost',
    earth: 'stone',
    nature: 'sylvan',
  };

  const SLOTS = {
    weapon: { id: 'weapon', name: 'Vũ khí', icon: '⚔' },
    armor: { id: 'armor', name: 'Giáp', icon: '🛡' },
    helmet: { id: 'helmet', name: 'Mũ', icon: '🪖' },
    boots: { id: 'boots', name: 'Giày', icon: '🥾' },
  };
  const SLOT_KEYS = ['weapon', 'armor', 'helmet', 'boots'];

  const CLASSES = {
    knight: {
      id: 'knight', name: 'Kỵ Sĩ', weaponType: 'sword', weaponLabel: 'Kiếm & Khiên',
      color: '#60a5fa', accent: '#e2e8f0',
      desc: 'Cân bằng, phòng thủ tốt. Giáp Kỵ Sĩ cộng mạnh Máu & Giáp.',
      specialty: 'hp', specialtyLabel: '+Máu & +Giáp',
      baseHp: 100, baseMp: 100, baseAtk: 14, baseDef: 5, baseSpeed: 84, baseCrit: 10,
      attackRange: 30, attackArc: 1.75, attackCooldown: 0.34, attackKind: 'melee_slash',
      starterWeaponName: 'Kiếm Sắt Cũ', starterArmorName: 'Giáp Xích Kỵ Sĩ',
      starterHelmetName: 'Mũ Sắt Đóng', starterBootsName: 'Giày Da Kỵ Sĩ',
    },
    warrior: {
      id: 'warrior', name: 'Chiến Binh', weaponType: 'axe', weaponLabel: 'Rìu Chiến',
      color: '#f97316', accent: '#fde047',
      desc: 'Sát thương cận chiến lớn, quét rộng. Hợp rìu & giáp tăng Công/Máu.',
      specialty: 'atk', specialtyLabel: '+Công & +Máu',
      baseHp: 100, baseMp: 100, baseAtk: 19, baseDef: 3, baseSpeed: 80, baseCrit: 14,
      attackRange: 33, attackArc: 2.35, attackCooldown: 0.46, attackKind: 'melee_cleave',
      starterWeaponName: 'Rìu Đốn Củi', starterArmorName: 'Giáp Da Chiến Binh',
      starterHelmetName: 'Mũ Sừng Sắt', starterBootsName: 'Giày Đinh Thép',
    },
    ranger: {
      id: 'ranger', name: 'Cung Thủ', weaponType: 'bow', weaponLabel: 'Cung Gỗ',
      color: '#4ade80', accent: '#fef08a',
      desc: 'Tấn công tầm xa nhanh, chí mạng cao. Giày/Mũ tăng Tốc & Chí mạng.',
      specialty: 'crit', specialtyLabel: '+Tốc & +Chí mạng',
      baseHp: 100, baseMp: 100, baseAtk: 13, baseDef: 2, baseSpeed: 96, baseCrit: 20,
      attackRange: 210, attackArc: 0, attackCooldown: 0.28, attackKind: 'ranged_arrow',
      starterWeaponName: 'Cung Gỗ Sồi', starterArmorName: 'Áo Choàng Xạ Thủ',
      starterHelmetName: 'Mũ Trùm Lông', starterBootsName: 'Giày Gió Nhẹ',
    },
    mage: {
      id: 'mage', name: 'Pháp Sư', weaponType: 'staff', weaponLabel: 'Trượng Phép',
      color: '#c084fc', accent: '#38bdf8',
      desc: 'Phép thuật diện rộng, Mana dồi dào. Áo Pháp Sư tăng mạnh Mana.',
      specialty: 'mp', specialtyLabel: '+Mana & +Phép',
      baseHp: 100, baseMp: 100, baseAtk: 15, baseDef: 1, baseSpeed: 85, baseCrit: 12,
      attackRange: 205, attackArc: 0, attackCooldown: 0.38, attackKind: 'ranged_orb',
      starterWeaponName: 'Trượng Gỗ Phép', starterArmorName: 'Áo Choàng Học Giả',
      starterHelmetName: 'Mũ Chóp Pháp Sư', starterBootsName: 'Giày Vải Tinh Linh',
    },
  };
  const CLASS_KEYS = ['knight', 'warrior', 'ranger', 'mage'];

  const LOADOUT_PRESETS = [
    { id: 'standard', name: 'Tân Binh', desc: 'Cân bằng HP, Mana và Công theo Class.', bonuses: { hp: 10, mp: 10, atk: 2, def: 1, speed: 0, crit: 0 } },
    { id: 'vanguard', name: 'Hộ Vệ', desc: 'Ưu tiên Máu (+30) & Giáp (+3) chống chịu.', bonuses: { hp: 30, mp: 0, atk: 0, def: 3, speed: -2, crit: 0 } },
    { id: 'arcane', name: 'Bí Pháp', desc: 'Ưu tiên Mana (+35) & hồi Mana để spam chiêu.', bonuses: { hp: 0, mp: 35, atk: 2, def: 0, speed: 0, crit: 2 } },
    { id: 'swift', name: 'Thần Tốc', desc: 'Ưu tiên Tốc chạy (+12) & Chí mạng (+8%).', bonuses: { hp: 0, mp: 5, atk: 2, def: 0, speed: 12, crit: 8 } },
  ];

  // 4 classes × 2 skills × 5 elements
  const SKILLS = {
    knight: {
      1: {
        none: { name: 'Kiếm Khí Xung Kích', mp: 18, cd: 3.4, desc: 'Chém ra làn sóng kiếm khí xuyên qua kẻ địch.' },
        fire: { name: 'Hỏa Trảm Long', mp: 22, cd: 3.4, desc: 'Chém kiếm lửa phát nổ và đốt cháy kẻ địch.' },
        water: { name: 'Thủy Triều Kiếm', mp: 22, cd: 3.5, desc: 'Sóng kiếm băng làm chậm sâu và hồi HP khi trúng.' },
        earth: { name: 'Địa Chấn Kiếm', mp: 24, cd: 3.8, desc: 'Phóng lưỡi chấn động nứt đất, gây choáng kẻ địch.' },
        nature: { name: 'Gai Kiếm Độc', mp: 20, cd: 3.3, desc: 'Phóng 3 tia gai độc xuyên giáp, rút máu mục tiêu.' },
      },
      2: {
        none: { name: 'Khiên Hoàng Gia', mp: 24, cd: 6.5, desc: 'Tạo khiên 3.5s và đẩy lùi quái xung quanh.' },
        fire: { name: 'Khiên Hỏa Diệm', mp: 26, cd: 6.5, desc: 'Bùng vòng lửa quanh người + khiên đốt cháy kẻ đến gần.' },
        water: { name: 'Khiên Hàn Băng', mp: 26, cd: 6.5, desc: 'Đóng băng xung quanh, tạo khiên & hồi 14 HP.' },
        earth: { name: 'Thành Lũy Đá Cổ', mp: 28, cd: 7.0, desc: 'Khiên đá dày gấp đôi + làm choáng xung quanh.' },
        nature: { name: 'Giáp Dây Leo', mp: 25, cd: 6.5, desc: 'Trói chân kẻ địch gần bạn và hồi dần sinh lực.' },
      },
    },
    warrior: {
      1: {
        none: { name: 'Bổ Rìu Chấn Động', mp: 18, cd: 3.6, desc: 'Nhảy bổ rìu mạnh diện rộng gây choáng nhẹ.' },
        fire: { name: 'Dung Nham Phá', mp: 24, cd: 3.7, desc: 'Nện rìu bùng vòng lửa thiêu đốt xung quanh.' },
        water: { name: 'Băng Liệt Phủ', mp: 22, cd: 3.6, desc: 'Bổ rìu tạo mảnh băng tỏa rộng và làm chậm.' },
        earth: { name: 'Sơn Băng Kích', mp: 24, cd: 4.0, desc: 'Nứt đất 3 hướng gây choáng nặng & sát thương cao.' },
        nature: { name: 'Nộ Độc Rừng Sâu', mp: 22, cd: 3.5, desc: 'Bổ rìu phóng gai độc & hồi máu theo số quái trúng.' },
      },
      2: {
        none: { name: 'Cuồng Phong Rìu', mp: 24, cd: 6.0, desc: 'Xoay rìu 360° liên tục trong 1.8s.' },
        fire: { name: 'Hỏa Xoáy Hủy Diệt', mp: 28, cd: 6.2, desc: 'Xoay rìu phun cầu lửa theo vòng tròn!' },
        water: { name: 'Thủy Xoáy Hàn Phong', mp: 26, cd: 6.2, desc: 'Xoay rìu tạo lốc băng hút và làm chậm quái.' },
        earth: { name: 'Cơn Lốc Đá Tảng', mp: 28, cd: 6.6, desc: 'Xoay rìu kèm khiên đá và hất văng quái.' },
        nature: { name: 'Vũ Điệu Gai Độc', mp: 26, cd: 6.0, desc: 'Xoay rìu rải bào tử độc & hồi 12% máu đã mất.' },
      },
    },
    ranger: {
      1: {
        none: { name: 'Mưa Tên Liên Hoàn', mp: 18, cd: 2.8, desc: 'Bắn 5 mũi tên hình quạt sát thương cao.' },
        fire: { name: 'Loạt Tên Lửa Nổ', mp: 22, cd: 3.0, desc: 'Bắn 5 mũi tên lửa phát nổ khi chạm mục tiêu.' },
        water: { name: 'Tên Băng Giá', mp: 20, cd: 2.9, desc: 'Bắn 5 mũi tên băng xuyên và làm chậm mạnh.' },
        earth: { name: 'Tên Thạch Phá', mp: 22, cd: 3.2, desc: 'Bắn 3 mũi tên đá nặng xuyên nhiều quái & choáng.' },
        nature: { name: 'Mưa Tên Gai Độc', mp: 20, cd: 2.8, desc: 'Bắn 6 mũi tên độc trói chân & rút máu.' },
      },
      2: {
        none: { name: 'Lộn Nhào Thiện Xạ', mp: 16, cd: 4.0, desc: 'Lướt nhanh né đòn và bắn trả 3 mũi tên.' },
        fire: { name: 'Ảnh Bước Hỏa Ảnh', mp: 20, cd: 4.2, desc: 'Lướt để lại bom lửa nổ sau lưng & bắn tên lửa.' },
        water: { name: 'Lưu Thủy Bộ', mp: 20, cd: 4.2, desc: 'Lướt đóng băng kẻ đuổi theo & hồi 10 HP.' },
        earth: { name: 'Bộ Pháp Địa Tinh', mp: 22, cd: 4.5, desc: 'Lướt nhận khiên đá tạm thời & bắn tên choáng.' },
        nature: { name: 'Lá Bay Ẩn Thân', mp: 18, cd: 4.0, desc: 'Lướt nhanh thả gai độc & tăng tốc chạy ngắn.' },
      },
    },
    mage: {
      1: {
        none: { name: 'Cầu Năng Lượng', mp: 20, cd: 2.8, desc: 'Bắn cầu phép lớn phát nổ diện rộng.' },
        fire: { name: 'Thiên Thạch Lửa', mp: 26, cd: 3.2, desc: 'Cầu lửa khổng lồ nổ lan 6 hướng & đốt cháy.' },
        water: { name: 'Cầu Thủy Tinh Băng', mp: 24, cd: 3.0, desc: 'Nổ vòng băng đóng băng quái trong vùng.' },
        earth: { name: 'Búa Đá Cổ Ngữ', mp: 26, cd: 3.3, desc: 'Gây chấn động mạnh làm choáng cả bầy quái.' },
        nature: { name: 'Bào Tử Sinh Mệnh', mp: 22, cd: 2.9, desc: 'Cầu độc lan tỏa, rút máu quái hồi cho bạn.' },
      },
      2: {
        none: { name: 'Vòng Tròn Ma Pháp', mp: 24, cd: 5.8, desc: 'Nổ vòng năng lượng đẩy lùi quanh bản thân.' },
        fire: { name: 'Vòng Lửa Phượng Hoàng', mp: 30, cd: 6.2, desc: 'Vòng lửa tỏa 8 tia hỏa cầu thiêu rụi xung quanh.' },
        water: { name: 'Thủy Ngục Hồi Sinh', mp: 28, cd: 6.0, desc: 'Đóng băng kẻ địch xung quanh & hồi 18 HP.' },
        earth: { name: 'Trận Pháp Đá Ngầm', mp: 30, cd: 6.4, desc: 'Tạo khiên đá dày & gọi gai đá choáng diện rộng.' },
        nature: { name: 'Bão Lá Rừng Thiêng', mp: 26, cd: 5.8, desc: 'Gọi 10 phiến lá độc xoay vòng & hồi 12 HP.' },
      },
    },
  };

  // Biomes with richer distinct monster lineups!
  const BIOMES = [
    {
      id: 'crypt', name: 'Hầm Mộ Đá Cổ',
      floorA: '#3b3c4d', floorB: '#343546', floorCrack: '#262736',
      wallTop: '#202130', wallFront: '#4b4e64', wallTrim: '#6c708e',
      rugMain: '#7f1d1d', rugTrim: '#eab308', torch: '#ff9f1c', ambient: 'rgba(10,12,24,0.18)',
      enemies: ['slime', 'goblin', 'skeleton_archer', 'skeleton_knight'],
      boss: 'skeleton_king',
    },
    {
      id: 'forest', name: 'Rừng Độc Cổ Đại',
      floorA: '#2d4637', floorB: '#263c2f', floorCrack: '#1b2b21',
      wallTop: '#1a241d', wallFront: '#3f5a46', wallTrim: '#648a6b',
      rugMain: '#166534', rugTrim: '#86efac', torch: '#4ade80', ambient: 'rgba(8,22,14,0.20)',
      enemies: ['acid_slime', 'mushroom', 'thorn_vine', 'goblin_scout', 'orc_shaman'],
      boss: 'elder_treant',
    },
    {
      id: 'lava', name: 'Lò Rèn Dung Nham',
      floorA: '#44302f', floorB: '#382625', floorCrack: '#291918',
      wallTop: '#1f1312', wallFront: '#5d3b35', wallTrim: '#855244',
      rugMain: '#9a3412', rugTrim: '#fbbf24', torch: '#ff5722', ambient: 'rgba(28,10,6,0.18)',
      enemies: ['fire_imp', 'orc_axe', 'stone_golem', 'goblin'],
      boss: 'magma_warden',
    },
    {
      id: 'abyss', name: 'Tháp Hắc Ám',
      floorA: '#312b4a', floorB: '#28233f', floorCrack: '#1c1830',
      wallTop: '#151226', wallFront: '#463f68', wallTrim: '#7264ad',
      rugMain: '#581c87', rugTrim: '#e879f9', torch: '#c084fc', ambient: 'rgba(18,10,32,0.22)',
      enemies: ['dark_mage', 'ice_wisp', 'skeleton_knight', 'orc_shaman', 'stone_golem'],
      boss: 'dark_overlord',
    },
  ];

  // 14 Distinct Monsters — each species has unique silhouette, movement AI & signature attack!
  const ENEMIES = {
    slime: { name: 'Slime Bùn Xanh', hp: 38, dmg: 9, speed: 34, radius: 7, xp: 14, gold: 5, ai: 'hop', color: '#4ade80' },
    acid_slime: { name: 'Slime Axit Tím', hp: 46, dmg: 11, speed: 36, radius: 7, xp: 18, gold: 7, ai: 'hop_spore', range: 90, cd: 2.8, projColor: '#a855f7', color: '#a855f7' },
    goblin: { name: 'Goblin Đạo Tặc', hp: 42, dmg: 11, speed: 56, radius: 7, xp: 18, gold: 8, ai: 'zigzag', color: '#84cc16' },
    goblin_scout: { name: 'Goblin Ném Lao', hp: 38, dmg: 10, speed: 50, radius: 7, xp: 20, gold: 8, ai: 'skirmish', range: 130, cd: 2.0, projColor: '#a3e635', color: '#65a30d' },
    skeleton_archer: { name: 'Cung Thủ Xương', hp: 42, dmg: 12, speed: 40, radius: 7, xp: 22, gold: 9, ai: 'skirmish', range: 155, cd: 2.1, projColor: '#f8fafc', color: '#e2e8f0' },
    skeleton_knight: { name: 'Kỵ Sĩ Xương Khiên', hp: 74, dmg: 14, speed: 38, radius: 8, xp: 28, gold: 12, ai: 'shield_dash', range: 95, cd: 2.9, color: '#cbd5e1', armored: true },
    mushroom: { name: 'Nấm Độc Cổ Thụ', hp: 56, dmg: 11, speed: 24, radius: 8, xp: 22, gold: 9, ai: 'spore', range: 105, cd: 2.7, projColor: '#c084fc', color: '#a855f7' },
    thorn_vine: { name: 'Cây Gai Săn Mồi', hp: 60, dmg: 12, speed: 18, radius: 8, xp: 24, gold: 10, ai: 'vine_whip', range: 120, cd: 2.3, projColor: '#4ade80', color: '#22c55e' },
    orc_axe: { name: 'Orc Rìu Cuồng', hp: 86, dmg: 17, speed: 42, radius: 9, xp: 32, gold: 13, ai: 'charger', range: 125, cd: 3.1, color: '#f97316' },
    orc_shaman: { name: 'Pháp Sư Orc', hp: 58, dmg: 12, speed: 36, radius: 8, xp: 30, gold: 13, ai: 'healer', range: 135, cd: 3.2, projColor: '#86efac', color: '#4d7c0f' },
    fire_imp: { name: 'Tiểu Quỷ Lửa', hp: 50, dmg: 14, speed: 54, radius: 7, xp: 26, gold: 11, ai: 'blink_ranged', range: 145, cd: 2.1, projColor: '#fb923c', color: '#ef4444' },
    ice_wisp: { name: 'Tinh Linh Băng', hp: 48, dmg: 13, speed: 52, radius: 7, xp: 28, gold: 12, ai: 'orbiter', range: 120, cd: 2.2, projColor: '#38bdf8', color: '#38bdf8' },
    stone_golem: { name: 'Người Đá Cổ', hp: 120, dmg: 19, speed: 24, radius: 10, xp: 38, gold: 16, ai: 'slam', range: 58, cd: 2.9, color: '#94a3b8' },
    dark_mage: { name: 'Thuật Sĩ Hắc Ám', hp: 64, dmg: 15, speed: 38, radius: 8, xp: 34, gold: 15, ai: 'blink_burst', range: 160, cd: 2.5, projColor: '#e879f9', color: '#a855f7' },
  };

  // 4 Unique Bosses — distinct art, mobility & signature move sets!
  const BOSSES = {
    skeleton_king: {
      name: 'Vua Bộ Xương', title: 'Chúa Tể Hầm Mộ',
      hp: 430, dmg: 18, speed: 40, radius: 16, xp: 130, gold: 60,
      color: '#f8fafc', accent: '#eab308', element: 'earth',
      minions: ['skeleton_knight', 'skeleton_archer'],
    },
    elder_treant: {
      name: 'Cổ Thụ Bạo Chúa', title: 'Hộ Vệ Rừng Độc',
      hp: 540, dmg: 20, speed: 28, radius: 17, xp: 160, gold: 75,
      color: '#4ade80', accent: '#854d0e', element: 'nature',
      minions: ['mushroom', 'thorn_vine'],
    },
    magma_warden: {
      name: 'Ác Ma Dung Nham', title: 'Vua Lò Rèn Đen',
      hp: 650, dmg: 23, speed: 42, radius: 17, xp: 190, gold: 90,
      color: '#ff6b35', accent: '#fde047', element: 'fire',
      minions: ['fire_imp', 'orc_axe'],
    },
    dark_overlord: {
      name: 'Chúa Tể Hắc Ám', title: 'Bá Vương Ngục Tối',
      hp: 780, dmg: 25, speed: 46, radius: 17, xp: 230, gold: 120,
      color: '#c084fc', accent: '#ef4444', element: 'water',
      minions: ['dark_mage', 'ice_wisp'],
    },
  };

  global.GameData = {
    RARITIES, RARITY_ORDER, ELEMENTS, ELEMENT_KEYS, SETS, ELEMENT_TO_SET,
    SLOTS, SLOT_KEYS, CLASSES, CLASS_KEYS, LOADOUT_PRESETS, SKILLS, BIOMES, ENEMIES, BOSSES,
    MAX_PLAYERS: 4, TILE_SIZE: 16, VIEW_W: 480, VIEW_H: 270,
    xpForLevel(level) {
      return Math.round(70 + (level - 1) * 55 + Math.pow(level - 1, 1.45) * 18);
    },
  };
})(window);
