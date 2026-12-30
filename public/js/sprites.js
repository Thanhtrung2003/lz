(function (global) {
  'use strict';

  const { RARITIES, ELEMENTS, SETS } = global.GameData;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { c, ctx };
  }

  function drawMatrix(ctx, matrix, palette, ox = 0, oy = 0, scale = 1) {
    for (let y = 0; y < matrix.length; y++) {
      const row = matrix[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
      }
    }
  }

  function flipCanvas(src) {
    const { c, ctx } = makeCanvas(src.width, src.height);
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    return c;
  }

  function makeGlowCanvas(size, innerColor, midColor = 'rgba(0,0,0,0)') {
    const { c, ctx } = makeCanvas(size, size);
    const half = size / 2;
    const g = ctx.createRadialGradient(half, half, 1, half, half, half);
    g.addColorStop(0, innerColor);
    g.addColorStop(0.5, midColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  // Pick visible pixel colors for an equipped piece based on its element/set + rarity
  function pieceColors(item, fallbackMain, fallbackDark, fallbackTrim) {
    if (!item) return { main: fallbackMain, dark: fallbackDark, trim: fallbackTrim, glow: '#ffffff' };
    const el = item.element && item.element !== 'none' ? ELEMENTS[item.element] : null;
    const rar = RARITIES[item.rarity] || RARITIES.common;
    const set = item.setId && SETS[item.setId] ? SETS[item.setId] : null;

    let main = el ? el.color : (item.rarity === 'common' ? fallbackMain : rar.bg);
    let dark = el ? el.dark : (item.rarity === 'common' ? fallbackDark : rar.bgDark);
    let trim = (item.rarity === 'legendary' || item.rarity === 'epic') ? '#fde047' : (set ? set.color : fallbackTrim);
    if (item.rarity === 'common' && !el) {
      main = fallbackMain;
      dark = fallbackDark;
    }
    return { main, dark, trim, glow: el ? el.color : rar.bg };
  }

  // ---------------- Layered Hero Paper-Doll Renderer (18x18) ----------------
  function drawHeroLayered(classId, visual, frame) {
    // visual: { armor: {color,dark,trim,style}, helmet: {color,dark,trim,style}, boots: {color,dark}, weapon: {type,element,rarity} }
    const { c, ctx } = makeCanvas(18, 18);
    const step = frame === 1 ? 1 : 0;

    const ac = visual.armor || { main: '#64748b', dark: '#334155', trim: '#cbd5e1', style: classId };
    const hc = visual.helmet || { main: '#94a3b8', dark: '#475569', trim: '#e2e8f0', style: classId };
    const bc = visual.boots || { main: '#57534e', dark: '#292524', trim: '#a8a29e' };

    const ox = 1;
    const oy = 1;

    // 1. Billowing two-tone warrior cape/cloak behind armor
    const sway = frame === 1 ? 1 : 0;
    ctx.fillStyle = '#090b14';
    ctx.fillRect(ox + 1 - sway, oy + 7, 14, 8);
    ctx.fillStyle = ac.dark;
    ctx.fillRect(ox + 2 - sway, oy + 8, 12, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(ox + 2 - sway, oy + 12, 12, 2);

    // Ranger quiver / Mage rune orb behind shoulder
    if (classId === 'ranger') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(ox + 1, oy + 4, 3, 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(ox + 1, oy + 3, 1, 2);
      ctx.fillRect(ox + 3, oy + 3, 1, 2);
    } else if (classId === 'mage') {
      ctx.fillStyle = ac.glow || '#38bdf8';
      ctx.fillRect(ox + 1, oy + 3 - sway, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 2, oy + 4 - sway, 1, 1);
    }

    // 2. Boots (bottom layer — changes color with equipped Boots!)
    ctx.fillStyle = '#090b14';
    ctx.fillRect(ox + 4 - step, oy + 12, 3, 4);
    ctx.fillRect(ox + 9 + step, oy + 12, 3, 4);
    ctx.fillStyle = bc.main;
    ctx.fillRect(ox + 5 - step, oy + 13, 2, 2);
    ctx.fillRect(ox + 9 + step, oy + 13, 2, 2);
    ctx.fillStyle = bc.trim || '#fde047';
    ctx.fillRect(ox + 5 - step, oy + 12, 2, 1);
    ctx.fillRect(ox + 9 + step, oy + 12, 2, 1);

    // 3. Armor torso & heroic pauldrons (changes color + trim + silhouette with equipped Armor!)
    ctx.fillStyle = '#090b14';
    ctx.fillRect(ox + 3, oy + 7, 10, 6);
    if (ac.style === 'knight' || ac.style === 'warrior') {
      ctx.fillRect(ox + 1, oy + 6, 3, 5);
      ctx.fillRect(ox + 12, oy + 6, 3, 5);
    }
    ctx.fillStyle = ac.main;
    ctx.fillRect(ox + 4, oy + 8, 8, 4);
    // Metallic chestplate specular bevel + belt buckle
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(ox + 4, oy + 8, 8, 1);
    ctx.fillStyle = ac.dark;
    ctx.fillRect(ox + 4, oy + 10, 8, 1);
    ctx.fillStyle = ac.trim;
    ctx.fillRect(ox + 4, oy + 11, 8, 1);
    ctx.fillRect(ox + 7, oy + 9, 2, 3);

    // Knight off-hand heraldic kite shield!
    if (classId === 'knight') {
      ctx.fillStyle = '#090b14';
      ctx.fillRect(ox - 1, oy + 8, 5, 6);
      ctx.fillStyle = ac.main;
      ctx.fillRect(ox, oy + 9, 3, 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ox + 1, oy + 9, 1, 4);
      ctx.fillRect(ox, oy + 10, 3, 1);
    }

    // Pauldrons colored by Armor (+ spikes for Warrior!)
    if (ac.style === 'knight' || ac.style === 'warrior') {
      ctx.fillStyle = ac.main;
      ctx.fillRect(ox + 2, oy + 7, 2, 3);
      ctx.fillRect(ox + 12, oy + 7, 2, 3);
      ctx.fillStyle = ac.trim;
      ctx.fillRect(ox + 2, oy + 7, 2, 1);
      ctx.fillRect(ox + 12, oy + 7, 2, 1);
      if (classId === 'warrior') {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(ox + 1, oy + 6, 1, 2);
        ctx.fillRect(ox + 14, oy + 6, 1, 2);
      }
    } else if (ac.style === 'mage') {
      ctx.fillStyle = '#090b14';
      ctx.fillRect(ox + 3, oy + 12, 10, 3);
      ctx.fillStyle = ac.main;
      ctx.fillRect(ox + 4, oy + 12, 8, 2);
      ctx.fillStyle = ac.trim;
      ctx.fillRect(ox + 4, oy + 13, 8, 1);
    }

    // 4. Head & expressive eyes
    ctx.fillStyle = '#090b14';
    ctx.fillRect(ox + 4, oy + 2, 8, 6);
    ctx.fillStyle = classId === 'knight' ? '#1e293b' : '#f1c27d';
    ctx.fillRect(ox + 5, oy + 4, 6, 3);
    // Eyes
    ctx.fillStyle = classId === 'knight' ? '#38bdf8' : classId === 'mage' ? '#c084fc' : '#0f172a';
    ctx.fillRect(ox + 6, oy + 5, 1, 2);
    ctx.fillRect(ox + 9, oy + 5, 1, 2);

    // 5. Helmet (changes silhouette & color with equipped Helmet!)
    const hStyle = hc.style || classId;
    if (hStyle === 'knight') {
      // Greathelm + top plume
      ctx.fillStyle = '#090b14';
      ctx.fillRect(ox + 3, oy + 1, 10, 4);
      ctx.fillStyle = hc.main;
      ctx.fillRect(ox + 4, oy + 2, 8, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.fillRect(ox + 4, oy + 2, 8, 1);
      ctx.fillStyle = hc.trim; // visor ridge + plume
      ctx.fillRect(ox + 7, oy + 0, 3, 2);
      ctx.fillRect(ox + 7, oy + 3, 2, 2);
    } else if (hStyle === 'warrior') {
      // Horned Viking/Berserker helm
      ctx.fillStyle = '#090b14';
      ctx.fillRect(ox + 3, oy + 1, 10, 3);
      ctx.fillStyle = hc.main;
      ctx.fillRect(ox + 4, oy + 2, 8, 2);
      ctx.fillStyle = '#fef08a'; // horns
      ctx.fillRect(ox + 2, oy + 0, 2, 3);
      ctx.fillRect(ox + 12, oy + 0, 2, 3);
      ctx.fillStyle = hc.trim;
      ctx.fillRect(ox + 6, oy + 2, 4, 1);
    } else if (hStyle === 'ranger') {
      // Hood + feather
      ctx.fillStyle = '#090b14';
      ctx.fillRect(ox + 3, oy + 1, 10, 4);
      ctx.fillStyle = hc.main;
      ctx.fillRect(ox + 4, oy + 2, 8, 3);
      ctx.fillStyle = hc.dark;
      ctx.fillRect(ox + 3, oy + 3, 2, 3);
      ctx.fillStyle = hc.trim; // side feather
      ctx.fillRect(ox + 12, oy + 0, 2, 3);
      ctx.fillRect(ox + 13, oy + 1, 1, 2);
    } else {
      // Pointed wizard hat with brim & band
      ctx.fillStyle = '#090b14';
      ctx.fillRect(ox + 2, oy + 3, 12, 2);
      ctx.fillRect(ox + 5, oy + 0, 6, 3);
      ctx.fillStyle = hc.main;
      ctx.fillRect(ox + 3, oy + 3, 10, 1);
      ctx.fillRect(ox + 6, oy + 1, 4, 2);
      ctx.fillRect(ox + 7, oy + 0, 2, 1);
      ctx.fillStyle = hc.trim; // glowing hat band
      ctx.fillRect(ox + 5, oy + 2, 6, 1);
    }

    return c;
  }

  // ---------------- 14 Distinct Monster Matrices ----------------
  const ENEMY_MATRICES = {
    slime: [
      '................', '................', '................', '.....oooooo.....',
      '...ooBBBBBBoo...', '..oBBhBBBBBBBo..', '.oBBhhBBBBBBBBo.', '.oBBhBBBBBBBBBo.',
      '.oBBBEBBBBBEBBBo', '.oBBBEEBBBEEBBBo', '.oBBBBBBBBBBBBBo', 'oDBbbbbbbbbbbbDo',
      'oDDDbbbbbbbbDDDo', '.oooDDDDDDDDooo.', '....oooooooo....', '................',
    ],
    acid_slime: [
      '................', '....o....o......', '...oo.oo.oo.....', '...oBBBBBBoo....',
      '..oBBhBBBhhBo...', '.oBBhBBBBBBhBo..', '.oBBBEBBBBBEBBBo', '.oBBBEBBBBBEBBBo',
      '.oBBBBBBBBBBBBBo', 'oDBbWWbbWWbbbBDo', 'oDDDbbbbbbbbDDDo', 'oD.oDDDDDDDD.oDo',
      '....oooooooo....', '................', '................', '................',
    ],
    goblin: [
      '...o........o...', '..ooo.oooo.ooo..', '.oGGGoGGGGGGGo..', '..oGGGGGGGGGo...',
      '..oGGEKGGKEGo...', '..oGGKKKKKKGo...', '...oGGBBBBGGo...', '..oBBbBBBBbBBo..',
      '.oGGobBBBBboGGo.', '.oGGoBBBBBBOGGo.', '..oo.oPPPPo.oo..', '.....oP..Po.....',
      '....oDD..DDo....', '....ooo..ooo....', '................', '................',
    ],
    goblin_scout: [
      '...o..oooo..o...', '..oo.oRRRRo.oo..', '.oGGGoGGGGGGGo..', '..oGGGGGGGGGo...',
      '..oGGEKGGKEGo...', '..oGGKKKKKKGo...', '...oGGBBBBGGo.o.', '..oBBbBBBBbBooo.',
      '.oGGobBBBBboGGo.', '.oGGoBBBBBBOGGo.', '..oo.oPPPPo.oo..', '.....oP..Po.....',
      '....oDD..DDo....', '....ooo..ooo....', '................', '................',
    ],
    skeleton_archer: [
      '....oooooo......', '...oWWwwwWo.....', '..oWWWWWWWWo....', '..oWWKWWKWWo....',
      '..oWKKWWKKWo....', '...oWKKKKWo.....', '...ooWWWWoo.....', '..oCCoWWoCCo....',
      '..oWoWWWWoWo....', '...o..WW..o.....', '.....oWWo.......', '....oWW.WWo.....',
      '....oDD..DDo....', '....ooo..ooo....', '................', '................',
    ],
    skeleton_knight: [
      '...oooooooo.....', '..oHHHHHHHHoo...', '..oHHhhhhhHHo...', '..oHWKWWKWWHo...',
      '..oHWWWWWWWHo...', '..ooHBBBBBHoo...', 'oSSSoAAAAAooCCo.', 'oSGSoAaAAaAoCCo.',
      'oSGSoAAAAAaoCCo.', 'oSSSoPPPPPPo.oo.', '.oo..oPP.PPo....', '.....oDD.DDo....',
      '.....ooo.ooo....', '................', '................', '................',
    ],
    mushroom: [
      '....ooooooo.....', '..ooRRRRRRRoo...', '.oRRWWRRWRRRRo..', 'oRRRRRRRRRWRRRo.',
      'oRRWRRRWWRRRRRo.', 'oRRRRRRRRRRWRRo.', 'oDDDDDDDDDDDDDo.', '..oooSSSSSSooo..',
      '...oSSKSSKSSo...', '...oSSkSSkSSo...', '...oSSSssSSSo...', '...oSSSSSSSSo...',
      '....oDDooDDo....', '.....oo..oo.....', '................', '................',
    ],
    thorn_vine: [
      '...oo...oo......', '..oFFo.oFFo.....', '.oFGGFoFGGFo....', '.oGEEGGGGEEo....',
      '..oGRRRRRGo.....', '...oGWWGGo......', '..ooGGGGGGoo....', '.oGGooGGooGGo...',
      '.oGo.oGGo.oGo...', '..o..oGGGo..o...', '...ooGGGGGoo....', '..oGGDDDDDGGo...',
      '..oooDDDDDooo...', '.....ooooo......', '................', '................',
    ],
    orc_axe: [
      '...ooooooo......', '..oGGgggGGoo....', '.oGGGGGGGGGGoo..', '.oGGEKGGKEGGGo..',
      '.oGGWWGGWWGGGo..', '.oGGKKKKKKGGGo..', '.ooAAAAAAAAAoo..', 'oGGaAAABAAAaGGo.',
      'oGGaAAAAAAaGGGo.', 'oSSoAAAAAAoSSo..', '.oo.oPPPPPPo.oo.', '....oPP..PPo....',
      '....oDD..DDo....', '....ooo..ooo....', '................', '................',
    ],
    orc_shaman: [
      '.o..oooooo..o...', '.oo.oHHHHo.oo...', '..ooGGGGGGoo.o..', '..oGGEGGEGGo.Eo.',
      '..oGGWWGGWGo.Eo.', '..oCCAAAACCooBo.', '.oCCaABBAaCCoBo.', '.oCCaAAAAaCCoBo.',
      '..oCCAAAACCo.o..', '...oPPPPPPo.....', '...oPP..PPo.....', '...oDD..DDo.....',
      '...ooo..ooo.....', '................', '................', '................',
    ],
    fire_imp: [
      '.oo........oo...', '..oo.oooo.oo....', '..oRRYYYYRRo....', '.oRRYYRRYYRRo...',
      '.oRRYYEEYYRRo...', '.oRRRRRRRRRRo...', '..oOORRRROOo.o..', '.oORRRYYRRROoo..',
      '.oRRooRRooRRoo..', '..oo.oRRo.oo....', '....oRR.RRo.....', '....oDD..DDo....',
      '....ooo..ooo....', '................', '................', '................',
    ],
    ice_wisp: [
      '......oo........', '.....oCCo.......', '....oCWWCo......', '...oCWEEWCo.....',
      '..oCWWWWWWCo....', '..oCCWWWWCCo....', '...oCCCCCCo.....', '..oCCoCCoCCo....',
      '.oCCo.oo.oCCo...', '..oo......oo....', '....o.oo.o......', '.....o..o.......',
      '................', '................', '................', '................',
    ],
    stone_golem: [
      '..oooooooooooo..', '.oHHHHHHHHHHHHo.', 'oHhhhhhRRhhhhhHo', 'oHhhEEhRRhEEhhHo',
      'oHHHHHHHHHHHHHHo', 'ooAAHHHGGHHHAAoo', 'oAAAaHGGGGHaAAAo', 'oAAAaHHHHHHaAAAo',
      'oAAaoDDDDDDoaAAo', '.oo.oHHooHHo.oo.', '....oHH..HHo....', '...oDDD..DDDo...',
      '...oooo..oooo...', '................', '................', '................',
    ],
    dark_mage: [
      '......oo........', '.....oPPo.......', '....oPppPo......', '...oPPPPPPo.....',
      '..oPPPBBBBPo....', '..oPKKEEKPPo....', '..oPPPPPPPPo....', '..oPPAAAAPPo....',
      '.oPPaABBAaPPo...', '.oPPaAAAAaPPo...', '..oPPAAAAPPo....', '..oPPPAAAPPo....',
      '..oDDDDDDDDo....', '...ooo..ooo.....', '................', '................',
    ],
  };

  const ENEMY_PALETTES = {
    slime: { o: '#052e16', B: '#22c55e', h: '#dcfce7', b: '#16a34a', D: '#15803d', E: '#052e16' },
    acid_slime: { o: '#1e1033', B: '#a855f7', h: '#f3e8ff', b: '#7e22ce', D: '#581c87', E: '#fde047', W: '#86efac' },
    goblin: { o: '#1a2e05', G: '#65a30d', E: '#ef4444', K: '#0f172a', B: '#78350f', b: '#a16207', D: '#451a03', O: '#4d7c0f', P: '#3f3f46' },
    goblin_scout: { o: '#1a2e05', G: '#84cc16', E: '#facc15', K: '#0f172a', B: '#166534', b: '#22c55e', D: '#14532d', O: '#4d7c0f', P: '#3f3f46', R: '#ef4444' },
    skeleton_archer: { o: '#0b1120', W: '#f1f5f9', w: '#cbd5e1', K: '#0f172a', D: '#64748b', C: '#7f1d1d' },
    skeleton_knight: { o: '#090d1a', H: '#94a3b8', h: '#e2e8f0', W: '#f8fafc', K: '#0f172a', B: '#eab308', A: '#475569', a: '#cbd5e1', S: '#64748b', G: '#fde047', C: '#991b1b', P: '#334155', D: '#1e293b' },
    mushroom: { o: '#1e1033', R: '#a855f7', W: '#f3e8ff', D: '#581c87', S: '#fde68a', s: '#d97706', K: '#1e1033', k: '#7e22ce' },
    thorn_vine: { o: '#052e16', F: '#ef4444', G: '#16a34a', E: '#fde047', R: '#991b1b', W: '#f8fafc', D: '#14532d' },
    orc_axe: { o: '#142610', G: '#4d7c0f', g: '#65a30d', E: '#ef4444', W: '#f8fafc', K: '#0f172a', A: '#78350f', a: '#92400e', B: '#eab308', P: '#44403c', D: '#1c1917', S: '#3f6212' },
    orc_shaman: { o: '#142610', H: '#fef08a', G: '#4d7c0f', E: '#4ade80', W: '#f8fafc', C: '#581c87', A: '#7e22ce', a: '#a855f7', B: '#facc15', P: '#3b0764', D: '#1e1b4b' },
    fire_imp: { o: '#2b0909', R: '#dc2626', Y: '#fbbf24', E: '#fef08a', D: '#7f1d1d', O: '#991b1b' },
    ice_wisp: { o: '#082f49', C: '#38bdf8', W: '#e0f2fe', E: '#0284c7' },
    stone_golem: { o: '#0f172a', H: '#64748b', h: '#94a3b8', E: '#38bdf8', A: '#475569', a: '#cbd5e1', D: '#334155', R: '#38bdf8', G: '#eab308' },
    dark_mage: { o: '#090514', P: '#581c87', p: '#c084fc', K: '#020617', E: '#f472b6', A: '#3b0764', a: '#7e22ce', B: '#facc15', D: '#1e1b4b' },
  };

  // ---------------- Props & Chests ----------------
  const BARREL_MAT = [
    '..oooooooo..', '.oBBBBBBBBoo', 'oBBwwwwwwBBo', 'oBBBBBBBBBB.',
    'oIIIIIIIIIIo', 'oBBwwwwwBBBo', 'oBBBBBBBBBB.', 'oIIIIIIIIIIo',
    'oBBwwwwwwBBo', '.oDDDDDDDDo.', '..oooooooo..', '............',
  ];
  const CRATE_MAT = [
    'oooooooooooo', 'oBBBBBBBBBB.', 'oBwwwwwwwBBo', 'oBwBwwwwBwBo',
    'oBwwBwwBwwBo', 'oBwwwBBwwwBo', 'oBwwBwwBwwBo', 'oBwBwwwwBwBo',
    'oBDDDDDDDDBo', 'oBDDDDDDDDBo', 'oooooooooooo', '............',
  ];
  const CHEST_CLOSED = [
    '................', '..oooooooooooo..', '.oHHHHHHHHHHHHo.', 'oHHhhhhhhhhhhHHo',
    'oHBBBBBBBBBBBBHo', 'oBBBBGGLLGGBBBBo', 'oDDDDGGLLGGDDDDo', 'oDDDDGGLLGGDDDDo',
    'oDDDDDGGGGDDDDDo', 'oDDDDDDDDDDDDDDo', 'oBBBBBBBBBBBBBBo', '.oDDDDDDDDDDDDo.',
    '..oooooooooooo..', '................', '................', '................',
  ];
  const CHEST_OPEN = [
    '..oooooooooooo..', '.oHHHHHHHHHHHHo.', 'oDDDDDDDDDDDDDDo', 'oDSSSSSSSSSSSSDo',
    'oDSsSSSwwSSSSsDo', 'oBBBBBBBBBBBBBBo', 'oDDDDGGLLGGDDDDo', 'oDDDDDGGGGDDDDDo',
    'oDDDDDDDDDDDDDDo', 'oDDDDDDDDDDDDDDo', 'oBBBBBBBBBBBBBBo', '.oDDDDDDDDDDDDo.',
    '..oooooooooooo..', '................', '................', '................',
  ];

  // ---------------- Item Icons ----------------
  const ITEM_MATRICES = {
    sword: [
      '.........oo.', '........oWWo', '.......oWWAo', '......oWWAo.',
      '.....oWWAo..', '.oo.oWWAo...', '.oGoWWAo....', '..oGGAo.....',
      '..oBGo......', '.oB.oo......', 'oB..........', 'oo..........',
    ],
    axe: [
      '.....oooo...', '....oWWWAo..', '...oWWWWWAo.', '...oWWBBBAo.',
      '....ooBBo...', '.....oBo....', '....oBo.....', '...oBo......',
      '..oBo.......', '.oBo........', '.oo.........', '............',
    ],
    bow: [
      '...ooo......', '..oBBo......', '.oB..oS.....', 'oB...oS.....',
      'oB...oS.....', 'oW...oS.....', 'oB...oS.....', 'oB...oS.....',
      '.oB..oS.....', '..oBBo......', '...ooo......', '............',
    ],
    staff: [
      '.......ooo..', '......oEEGo.', '......oGEGo.', '.......ooo..',
      '......oBo...', '.....oBo....', '....oBo.....', '...oBo......',
      '..oBo.......', '.oBo........', '.oo.........', '............',
    ],
    armor: [
      '.oo..oo..oo.', 'oAAooAAooAAo', 'oAAaAAAAaAAo', '.oAAaAAaAAo.',
      '..oAAAAAAo..', '..oAABAAAo..', '..oAAAAAAo..', '..oAAAAAAo..',
      '..oAAooAAo..', '..oAA..AAo..', '..ooo..ooo..', '............',
    ],
    helmet: [
      '...oooooo...', '..oAAAAAAo..', '.oAAaAAAAAo.', '.oAAAAAAAAo.',
      '.oAEEEEEEAo.', '.oAKEEEKEAo.', '.oA..AA..Ao.', '..o..oo..o..',
      '..oooooooo..', '............', '............', '............',
    ],
    boots: [
      '..oooo..oooo', '..oAAo..oAAo', '..oAAo..oAAo', '..oAao..oAao',
      '.oAAAo.oAAAo', 'oAAAAooAAAAo', 'oBBBBooBBBBo', 'oooooooooooo',
      '............', '............', '............', '............',
    ],
  };

  class SpriteBank {
    constructor() {
      this.heroCache = {};
      this.enemies = {};
      this.bosses = {};
      this.chests = {};
      this.icons = {};
      this.tiles = {};
      this.props = {};
      this.glows = {};
      this.init();
    }

    init() {
      for (const eid of Object.keys(ENEMY_PALETTES)) {
        const mat = ENEMY_MATRICES[eid];
        const { c, ctx } = makeCanvas(16, 16);
        drawMatrix(ctx, mat, ENEMY_PALETTES[eid]);
        this.enemies[eid] = { right: c, left: flipCanvas(c) };
      }

      // 4 completely distinct 40x40 Boss sprites!
      this.bosses.skeleton_king = this.makeSkeletonKing();
      this.bosses.elder_treant = this.makeElderTreant();
      this.bosses.magma_warden = this.makeMagmaWarden();
      this.bosses.dark_overlord = this.makeDarkOverlord();

      for (const rid of Object.keys(RARITIES)) {
        const r = RARITIES[rid];
        const pal = {
          o: '#0b0e18',
          H: rid === 'common' ? '#f1f5f9' : r.bg,
          h: '#ffffff',
          D: rid === 'common' ? '#94a3b8' : r.bgDark,
          B: '#eab308', G: '#fde047', L: '#78350f', S: '#fef08a', s: r.bg, w: '#ffffff',
        };
        const closed = makeCanvas(16, 16);
        drawMatrix(closed.ctx, CHEST_CLOSED, pal);
        const open = makeCanvas(16, 16);
        drawMatrix(open.ctx, CHEST_OPEN, pal);
        this.chests[rid] = { closed: closed.c, open: open.c };
      }

      const bPal = { o: '#140c06', B: '#92400e', w: '#b45309', D: '#57280a', I: '#64748b' };
      const barrel = makeCanvas(12, 12);
      drawMatrix(barrel.ctx, BARREL_MAT, bPal);
      this.props.barrel = barrel.c;

      const cPal = { o: '#140c06', B: '#a16207', w: '#ca8a04', D: '#713f12' };
      const crate = makeCanvas(12, 12);
      drawMatrix(crate.ctx, CRATE_MAT, cPal);
      this.props.crate = crate.c;

      this.glows.warm = makeGlowCanvas(72, 'rgba(255,190,90,0.38)', 'rgba(255,120,30,0.12)');
      this.glows.green = makeGlowCanvas(72, 'rgba(74,222,128,0.35)', 'rgba(22,163,74,0.11)');
      this.glows.blue = makeGlowCanvas(72, 'rgba(56,189,248,0.35)', 'rgba(29,78,216,0.11)');
      this.glows.purple = makeGlowCanvas(72, 'rgba(192,132,252,0.38)', 'rgba(126,34,206,0.12)');
      this.glows.red = makeGlowCanvas(72, 'rgba(248,113,113,0.40)', 'rgba(185,28,28,0.12)');
      this.glows.gold = makeGlowCanvas(84, 'rgba(250,204,21,0.42)', 'rgba(202,138,4,0.12)');
    }

    // Dynamic layered hero sprite matching equipped gear!
    getHeroVisualFromEquipped(classId, equipped) {
      const a = equipped?.armor;
      const h = equipped?.helmet;
      const b = equipped?.boots;
      const defaults = {
        knight: { a: ['#64748b', '#334155', '#e2e8f0'], h: ['#94a3b8', '#475569', '#ef4444'], b: ['#475569', '#1e293b', '#94a3b8'] },
        warrior: { a: ['#c2410c', '#7c2d12', '#fde047'], h: ['#9a3412', '#431407', '#facc15'], b: ['#57534e', '#292524', '#facc15'] },
        ranger: { a: ['#166534', '#052e16', '#eab308'], h: ['#15803d', '#052e16', '#ef4444'], b: ['#78350f', '#451a03', '#eab308'] },
        mage: { a: ['#4c1d95', '#2e1065', '#facc15'], h: ['#6d28d9', '#3b0764', '#38bdf8'], b: ['#312e81', '#1e1b4b', '#facc15'] },
      }[classId] || { a: ['#64748b', '#334155', '#e2e8f0'], h: ['#94a3b8', '#475569', '#ef4444'], b: ['#475569', '#1e293b', '#94a3b8'] };

      return {
        armor: { ...pieceColors(a, defaults.a[0], defaults.a[1], defaults.a[2]), style: a?.classTag || classId },
        helmet: { ...pieceColors(h, defaults.h[0], defaults.h[1], defaults.h[2]), style: h?.classTag || classId },
        boots: pieceColors(b, defaults.b[0], defaults.b[1], defaults.b[2]),
      };
    }

    getHeroSprite(classId, visual, frame = 0, facingLeft = false) {
      const sig = `${classId}|${frame}|${facingLeft ? 'L' : 'R'}|${visual.armor.main}${visual.armor.style}${visual.armor.trim}|${visual.helmet.main}${visual.helmet.style}${visual.helmet.trim}|${visual.boots.main}`;
      if (this.heroCache[sig]) return this.heroCache[sig];
      const right = drawHeroLayered(classId, visual, frame);
      const left = flipCanvas(right);
      const rKey = sig.replace('|L|', '|R|');
      const lKey = sig.replace('|R|', '|L|');
      this.heroCache[rKey] = right;
      this.heroCache[lKey] = left;
      return facingLeft ? left : right;
    }

    makeSkeletonKing() {
      const { c, ctx } = makeCanvas(40, 40);
      // Giant red royal cape
      ctx.fillStyle = '#09090b'; ctx.fillRect(6, 12, 26, 24);
      ctx.fillStyle = '#7f1d1d'; ctx.fillRect(7, 13, 24, 22);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(8, 14, 22, 16);
      // Tall golden crown
      ctx.fillStyle = '#09090b'; ctx.fillRect(10, 2, 18, 9);
      ctx.fillStyle = '#eab308'; ctx.fillRect(11, 5, 16, 5);
      ctx.fillRect(11, 2, 3, 4); ctx.fillRect(17, 1, 4, 5); ctx.fillRect(24, 2, 3, 4);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(18, 5, 2, 2);
      // Skull head
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(12, 10, 14, 9);
      ctx.fillStyle = '#09090b'; ctx.fillRect(14, 12, 4, 4); ctx.fillRect(20, 12, 4, 4);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(15, 13, 2, 2); ctx.fillRect(21, 13, 2, 2);
      // Ribcage & armor
      ctx.fillStyle = '#475569'; ctx.fillRect(11, 20, 16, 10);
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(14, 21, 10, 2); ctx.fillRect(14, 24, 10, 2); ctx.fillRect(14, 27, 10, 2);
      // Skull pauldrons
      ctx.fillStyle = '#eab308'; ctx.fillRect(4, 15, 7, 8); ctx.fillRect(27, 15, 7, 8);
      // Giant greatsword on right side
      ctx.fillStyle = '#09090b'; ctx.fillRect(34, 3, 5, 24);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(35, 4, 3, 20);
      ctx.fillStyle = '#eab308'; ctx.fillRect(32, 23, 8, 3);
      // Boots
      ctx.fillStyle = '#334155'; ctx.fillRect(11, 31, 6, 7); ctx.fillRect(21, 31, 6, 7);
      return c;
    }

    makeElderTreant() {
      const { c, ctx } = makeCanvas(40, 40);
      // Branching antlers
      ctx.fillStyle = '#451a03';
      ctx.fillRect(4, 3, 6, 10); ctx.fillRect(2, 0, 4, 5);
      ctx.fillRect(30, 3, 6, 10); ctx.fillRect(34, 0, 4, 5);
      // Leafy canopy crown
      ctx.fillStyle = '#052e16'; ctx.fillRect(7, 2, 26, 14);
      ctx.fillStyle = '#15803d'; ctx.fillRect(8, 3, 24, 11);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(10, 4, 18, 6);
      // Massive bark torso
      ctx.fillStyle = '#291506'; ctx.fillRect(9, 14, 22, 18);
      ctx.fillStyle = '#78350f'; ctx.fillRect(10, 15, 20, 16);
      ctx.fillStyle = '#92400e'; ctx.fillRect(13, 16, 14, 14);
      // Glowing amber eyes & mouth
      ctx.fillStyle = '#052e16'; ctx.fillRect(12, 18, 5, 4); ctx.fillRect(23, 18, 5, 4);
      ctx.fillStyle = '#fde047'; ctx.fillRect(13, 19, 3, 2); ctx.fillRect(24, 19, 3, 2);
      ctx.fillStyle = '#22c55e'; ctx.fillRect(15, 25, 10, 3);
      // Gnarled root arms & legs
      ctx.fillStyle = '#451a03';
      ctx.fillRect(2, 16, 8, 12); ctx.fillRect(30, 16, 8, 12);
      ctx.fillRect(9, 32, 8, 7); ctx.fillRect(23, 32, 8, 7);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(3, 17, 5, 3); ctx.fillRect(32, 17, 5, 3);
      return c;
    }

    makeMagmaWarden() {
      const { c, ctx } = makeCanvas(40, 40);
      // Molten wings
      ctx.fillStyle = '#7f1d1d'; ctx.fillRect(0, 7, 10, 14); ctx.fillRect(30, 7, 10, 14);
      ctx.fillStyle = '#f97316'; ctx.fillRect(2, 9, 7, 10); ctx.fillRect(31, 9, 7, 10);
      ctx.fillStyle = '#fde047'; ctx.fillRect(4, 11, 4, 5); ctx.fillRect(32, 11, 4, 5);
      // Black obsidian horns
      ctx.fillStyle = '#09090b'; ctx.fillRect(9, 1, 5, 8); ctx.fillRect(26, 1, 5, 8);
      // Obsidian body with glowing lava veins
      ctx.fillStyle = '#1c1917'; ctx.fillRect(10, 8, 20, 22);
      ctx.fillStyle = '#292524'; ctx.fillRect(11, 9, 18, 20);
      ctx.fillStyle = '#ff6b35';
      ctx.fillRect(12, 18, 16, 2); ctx.fillRect(19, 11, 2, 16);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(17, 19, 6, 4);
      // Eyes
      ctx.fillStyle = '#09090b'; ctx.fillRect(13, 12, 4, 4); ctx.fillRect(23, 12, 4, 4);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(14, 13, 2, 2); ctx.fillRect(24, 13, 2, 2);
      // Lava hammer
      ctx.fillStyle = '#57534e'; ctx.fillRect(33, 6, 5, 22);
      ctx.fillStyle = '#ff6b35'; ctx.fillRect(30, 4, 10, 7);
      ctx.fillStyle = '#fde047'; ctx.fillRect(32, 6, 6, 3);
      // Feet
      ctx.fillStyle = '#1c1917'; ctx.fillRect(11, 30, 7, 8); ctx.fillRect(22, 30, 7, 8);
      ctx.fillStyle = '#f97316'; ctx.fillRect(12, 34, 5, 2); ctx.fillRect(23, 34, 5, 2);
      return c;
    }

    makeDarkOverlord() {
      const { c, ctx } = makeCanvas(40, 40);
      // Huge void bat wings
      ctx.fillStyle = '#090514'; ctx.fillRect(0, 5, 11, 18); ctx.fillRect(29, 5, 11, 18);
      ctx.fillStyle = '#3b0764'; ctx.fillRect(1, 7, 9, 14); ctx.fillRect(30, 7, 9, 14);
      ctx.fillStyle = '#c084fc'; ctx.fillRect(2, 8, 6, 3); ctx.fillRect(32, 8, 6, 3);
      // Cosmic halo behind head
      ctx.strokeStyle = '#e879f9'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(20, 12, 10, 0, Math.PI * 2); ctx.stroke();
      // Floating dark robes
      ctx.fillStyle = '#090514'; ctx.fillRect(10, 8, 20, 26);
      ctx.fillStyle = '#4c1d95'; ctx.fillRect(11, 9, 18, 22);
      ctx.fillStyle = '#7e22ce'; ctx.fillRect(13, 18, 14, 12);
      // Crown + red gems
      ctx.fillStyle = '#e879f9'; ctx.fillRect(12, 3, 16, 5);
      ctx.fillRect(12, 0, 3, 4); ctx.fillRect(18, 0, 4, 4); ctx.fillRect(25, 0, 3, 4);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(19, 4, 2, 2);
      // Eyes & rune core
      ctx.fillStyle = '#020617'; ctx.fillRect(13, 11, 14, 6);
      ctx.fillStyle = '#f43f5e'; ctx.fillRect(14, 13, 3, 2); ctx.fillRect(23, 13, 3, 2);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(18, 21, 4, 4);
      return c;
    }

    buildItemCanvas(item) {
      const kind = item.slot === 'weapon' ? (item.weaponType || 'sword') : item.slot;
      const el = ELEMENTS[item.element || 'none'] || ELEMENTS.none;
      const rar = RARITIES[item.rarity] || RARITIES.common;
      const { c, ctx } = makeCanvas(12, 12);
      const pal = {
        o: '#0b1120',
        W: item.element && item.element !== 'none' ? el.color : '#e2e8f0',
        A: item.element && item.element !== 'none' ? el.dark : rar.bgDark,
        a: '#ffffff', B: '#92400e', G: '#facc15', S: '#f1f5f9',
        E: item.element && item.element !== 'none' ? el.color : '#38bdf8',
        K: '#0f172a',
      };
      if (item.rarity === 'common' && (!item.element || item.element === 'none')) {
        pal.A = '#64748b';
        pal.W = '#cbd5e1';
      }
      drawMatrix(ctx, ITEM_MATRICES[kind] || ITEM_MATRICES.sword, pal);
      return c;
    }

    getItemIconDataUrl(item) {
      const kind = item.slot === 'weapon' ? (item.weaponType || 'sword') : item.slot;
      const key = `${kind}_${item.rarity}_${item.element || 'none'}`;
      if (this.icons[key]) return this.icons[key];
      const url = this.buildItemCanvas(item).toDataURL();
      this.icons[key] = url;
      return url;
    }

    getItemCanvas(item) {
      const kind = item.slot === 'weapon' ? (item.weaponType || 'sword') : item.slot;
      const cKey = `${kind}_${item.rarity}_${item.element || 'none'}`;
      if (!this._itemCanvases) this._itemCanvases = {};
      if (this._itemCanvases[cKey]) return this._itemCanvases[cKey];
      const c = this.buildItemCanvas(item);
      this._itemCanvases[cKey] = c;
      return c;
    }

    getWeaponHoldCanvas(weaponType, element, rarity = 'common') {
      const key = `wp_${weaponType}_${element || 'none'}_${rarity}`;
      if (!this._weaponHold) this._weaponHold = {};
      if (this._weaponHold[key]) return this._weaponHold[key];
      const el = ELEMENTS[element || 'none'] || ELEMENTS.none;
      const rar = RARITIES[rarity] || RARITIES.common;
      const { c, ctx } = makeCanvas(12, 12);
      const pal = {
        o: '#0b1120',
        W: element && element !== 'none' ? el.color : (rarity === 'common' ? '#e2e8f0' : rar.bg),
        A: element && element !== 'none' ? el.dark : rar.bgDark,
        B: '#92400e',
        G: rarity === 'legendary' || rarity === 'epic' ? '#fde047' : '#cbd5e1',
        S: '#f8fafc',
        E: element && element !== 'none' ? el.color : '#38bdf8',
      };
      drawMatrix(ctx, ITEM_MATRICES[weaponType] || ITEM_MATRICES.sword, pal);
      this._weaponHold[key] = c;
      return c;
    }

    getBiomeTiles(biome) {
      if (this.tiles[biome.id]) return this.tiles[biome.id];
      const set = { floors: [], wallTop: null, wallFront: null, wallFrontMoss: null };

      for (let v = 0; v < 8; v++) {
        const { c, ctx } = makeCanvas(16, 16);
        ctx.fillStyle = v % 2 === 0 ? biome.floorA : biome.floorB;
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = biome.floorCrack;
        ctx.fillRect(0, 15, 16, 1); ctx.fillRect(15, 0, 1, 16);
        if (v % 3 === 0) {
          ctx.fillRect(0, 7, 16, 1); ctx.fillRect(7, 0, 1, 7); ctx.fillRect(11, 8, 1, 7);
        } else {
          ctx.fillRect(0, 8, 16, 1); ctx.fillRect(4, 0, 1, 8); ctx.fillRect(12, 8, 1, 8);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.065)';
        ctx.fillRect(1, 1, 13, 1); ctx.fillRect(1, 1, 1, 6);
        if (v === 2) {
          ctx.fillStyle = biome.floorCrack;
          ctx.fillRect(3, 5, 4, 1); ctx.fillRect(6, 6, 2, 1); ctx.fillRect(10, 11, 3, 1);
        } else if (v === 4) {
          ctx.fillStyle = biome.id === 'forest' ? '#22c55e88' : biome.id === 'lava' ? '#ff6b3588' : biome.id === 'abyss' ? '#c084fc66' : '#94a3b855';
          ctx.fillRect(3, 11, 2, 2); ctx.fillRect(5, 12, 1, 1); ctx.fillRect(11, 3, 2, 1);
        } else if (v === 6) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(3, 3, 2, 2); ctx.fillRect(9, 10, 3, 1);
        } else if (v === 7) {
          ctx.fillStyle = biome.rugTrim + '30';
          ctx.fillRect(6, 4, 4, 1); ctx.fillRect(6, 11, 4, 1);
        }
        set.floors.push(c);
      }

      const wt = makeCanvas(16, 16);
      wt.ctx.fillStyle = biome.wallTop;
      wt.ctx.fillRect(0, 0, 16, 16);
      wt.ctx.fillStyle = 'rgba(255,255,255,0.04)';
      wt.ctx.fillRect(1, 1, 6, 6); wt.ctx.fillRect(9, 9, 6, 6);
      set.wallTop = wt.c;

      const makeWallFront = (withAccent) => {
        const wf = makeCanvas(16, 16);
        wf.ctx.fillStyle = biome.wallFront; wf.ctx.fillRect(0, 0, 16, 16);
        wf.ctx.fillStyle = biome.wallTrim; wf.ctx.fillRect(0, 0, 16, 3);
        wf.ctx.fillStyle = 'rgba(255,255,255,0.14)'; wf.ctx.fillRect(0, 0, 16, 1);
        wf.ctx.fillStyle = biome.wallTop;
        wf.ctx.fillRect(0, 3, 16, 1); wf.ctx.fillRect(0, 9, 16, 1);
        wf.ctx.fillRect(7, 4, 1, 5); wf.ctx.fillRect(3, 10, 1, 5); wf.ctx.fillRect(11, 10, 1, 5);
        wf.ctx.fillStyle = 'rgba(0,0,0,0.34)'; wf.ctx.fillRect(0, 14, 16, 2);
        if (withAccent) {
          wf.ctx.fillStyle = biome.id === 'forest' ? '#22c55e99' : biome.id === 'lava' ? '#ff6b35aa' : biome.id === 'abyss' ? '#c084fc88' : '#64748b88';
          wf.ctx.fillRect(2, 3, 3, 4); wf.ctx.fillRect(12, 8, 2, 5);
        }
        return wf.c;
      };
      set.wallFront = makeWallFront(false);
      set.wallFrontMoss = makeWallFront(true);
      this.tiles[biome.id] = set;
      return set;
    }
  }

  global.Sprites = new SpriteBank();
})(window);
