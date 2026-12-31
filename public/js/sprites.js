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

  // Integer scanlines keep edges crisp when a sprite is mirrored or enlarged.
  function brush(ctx) {
    function box(color, x, y, w, h) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function poly(color, ...xy) {
      const ys = xy.filter((_, i) => i % 2);
      const bottom = Math.max(...ys);
      for (let y = Math.min(...ys); y < bottom; y++) {
        const cuts = [];
        for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) {
          const a = xy[i + 1], b = xy[j + 1];
          if ((a > y) !== (b > y)) cuts.push(Math.round(xy[i] + (y + 0.5 - a) * (xy[j] - xy[i]) / (b - a)));
        }
        cuts.sort((a, b) => a - b);
        for (let i = 0; i < cuts.length; i += 2) box(color, cuts[i], y, cuts[i + 1] - cuts[i], 1);
      }
    }
    function gem(x, y, r, color) {
      poly('#100d21', x,y-r-2, x+r+2,y, x,y+r+2, x-r-2,y);
      poly(color, x,y-r, x+r,y, x,y+r, x-r,y);
      poly('#ffffff99', x,y-r, x,y, x-r,y);
      poly('#10082a66', x,y+r, x,y, x+r,y);
      box('#fff', x-1,y-2,2,2);
    }
    return { box, poly, gem };
  }

  const ink = '#100f20', ivory = '#fff6ce', gold = '#f4bd53';
  function drawHeroLayered(classId, visual, frame) {
    const { c, ctx } = makeCanvas(64, 64);
    const { box, poly, gem } = brush(ctx);
    const { armor: a, helmet: h, boots: b } = visual;
    const hood = h.style === 'ranger', hat = h.style === 'mage';
    const sway = frame * 4;
    // Split cape, pleats and embroidered hem
    poly(ink, 17,27, 47,30, 54,57, 37,54, 22,56, 1+sway,59, 9,44);
    poly(a.dark, 18,29, 44,32, 50,54, 24,51, 5+sway,56);
    poly(a.main, 18,33, 11+sway,53, 6+sway,54);
    poly(a.trim, 6+sway,53, 27,48, 24,51, 5+sway,55);
    if (classId === 'ranger') {
      for (const x of [4,9,14]) {
        poly('#9c5426', x,14, x+2,14, x+16,38, x+14,38);
        poly(ivory, x,12, x+5,16, x+5,21, x,18);
      }
    }
    for (const side of [-1,1]) {
      const x = 26 + side * 9, y = 49 + side * frame * 2;
      box(ink,x,y,13,12);
      box(ink,x+3,y+6,13,6);
      box(b.dark,x+2,y+1,9,9);
      box(b.main,x+2,y+2,7,5);
      box(b.trim,x+2,y+3,9,2);
      box(b.main,x+5,y+7,9,3);
      box('#ffffff77',x+6,y+7,5,1);
    }
    ctx.translate(0, frame);
    poly(ink, 14,29, 49,29, 47,44, 50,53, 15,53, 18,43);
    poly(a.dark, 17,30, 47,30, 44,44, 47,51, 18,51);
    poly(a.main, 18,31, 45,31, 41,42, 33,45, 21,41);
    for (let y = 35; y < 44; y += 4) {
      poly('#090c243f',20,y, 34,y+4, 44,y, 43,y+3, 34,y+6, 20,y+2);
      box('#ffffff66',23,y,6,1);
    }
    if (a.style === 'ranger' || a.style === 'warrior')
      poly('#713721',16,33, 21,32, 44,46, 40,49);
    box('#391e20',19,45,26,5);
    box(gold,30,45,8,5);
    box('#7a381d',32,46,4,3);
    gem(34,37,4,a.glow || a.trim);
    for (const x of [7,43]) {
      box(ink,x+1,36,13,13);
      box(b.dark,x+3,39,9,8);
      box(b.trim,x+3,42,9,2);
      poly(ink,x,41, x+1,32, x+8,27, x+15,31, x+16,40);
      poly(a.dark,x+2,39, x+3,33, x+9,29, x+13,33, x+14,38);
      poly(a.main,x+2,36, x+4,32, x+9,30, x+13,34);
      box(a.trim,x+2,37,12,2);
      box(ivory,x+5,32,4,1);
      if (a.style === 'warrior') poly(ivory,x,26, x+7,32, x+3,34);
    }
    // Recessed face, side guards and brows
    poly(ink,12,28, 13,15, 21,7, 40,6, 51,15, 52,30, 42,35, 23,34);
    poly(h.dark,14,28, 16,15, 24,9, 40,8, 49,17, 49,29, 41,33, 24,31);
    poly(h.main,15,25, 17,15, 25,9, 39,9, 48,16, 27,18);
    poly('#ffffff55',18,17, 25,10, 33,10, 24,14);
    poly(ink,21,24, 32,16, 47,21, 46,30, 36,33, 24,29);
    if (!hat && h.style !== 'knight') {
      poly('#bb673f',24,22, 45,21, 45,28, 37,32, 26,28);
      box('#f5ac70',28,23,16,5);
      box(ink,29,22,4,5); box(ink,40,22,4,5);
      box(ivory,30,22,2,2); box(ivory,41,22,2,2);
    } else {
      for (const x of [28,40]) {
        box(h.trim,x,23,5,3);
        box('#fff',x+1,23,3,2);
      }
    }
    if (hat) {
      poly(ink,5,22, 19,14, 28,3, 47,0, 40,7, 48,15, 59,21, 43,23, 32,20, 17,24);
      poly(h.main,12,20, 22,14, 29,5, 42,2, 36,7, 47,16, 53,20, 32,17);
      poly(h.dark,26,14, 36,7, 45,15);
      box(h.trim,21,14,24,3);
      gem(35,15,4,h.glow);
    } else if (hood) {
      poly(h.main,14,28, 15,15, 27,5, 40,8, 50,21, 35,17, 20,27);
      poly(h.trim,18,27, 35,14, 49,20, 35,17);
      poly('#ef6547',18,17, 7,10, 5,1, 14,5);
      poly(ivory,18,18, 8,5, 15,11);
      poly(h.dark,22,27, 36,30, 47,27, 43,34, 27,33);
    } else if (h.style === 'warrior') {
      for (const side of [-1,1]) {
        ctx.save();
        ctx.translate(32,0); ctx.scale(side,1);
        poly(ink,12,10, 22,11, 28,1, 29,13, 17,21);
        poly(ivory,15,12, 23,13, 27,6, 26,13, 18,18);
        poly('#cb9146',16,14, 26,13, 18,18);
        ctx.restore();
      }
      box(h.trim,17,17,32,3);
      gem(35,18,3,h.glow);
    } else {
      poly(ink,26,9, 19,6, 10,10, 14,3, 25,0, 36,3, 37,9);
      poly(h.trim,28,8, 20,4, 13,7, 18,3, 26,2, 34,5, 35,9);
      box(h.main,19,18,31,4);
      box(ivory,20,18,25,1);
      box(h.main,35,10,4,19);
      poly(h.main,23,26, 37,29, 48,26, 46,31, 37,34, 25,31);
      for (let x = 28; x < 46; x += 4) box(ink,x,29,2,3);
      gem(37,17,3,h.trim);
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
  function equipment(kind, p, held = false) {
    const { c, ctx } = makeCanvas(64,64);
    const { box, poly, gem } = brush(ctx);
    const steel = p.W, shade = p.A, edge = p.G;
    if (kind === 'armor') {
      poly(ink,3,25, 6,11, 21,5, 27,12, 37,12, 43,5, 58,11, 61,25, 49,29, 47,43, 52,57, 12,57, 17,43, 15,29);
      poly(shade,7,23, 9,13, 20,8, 32,19, 44,8, 55,13, 57,23, 45,26, 44,42, 48,54, 16,54, 20,42, 17,26);
      for (const side of [-1,1]) {
        ctx.save(); ctx.translate(32,0); ctx.scale(side,1);
        poly(steel,11,10, 22,14, 24,20, 14,18, 4,22);
        poly(edge,13,20, 26,22, 25,24, 13,22);
        for (let y=22; y<40; y+=6) {
          poly(steel,0,y+5, 12,y, 11,y+5, 0,y+9);
          box('#ffffff99',8,y+2,3,1);
        }
        ctx.restore();
      }
      box('#482224',18,43,28,6); gem(32,46,5,edge); gem(32,23,6,p.E);
    } else if (kind === 'helmet') {
      poly(ink,6,48, 9,20, 19,9, 36,5, 51,15, 58,32, 53,51, 37,60, 19,53);
      poly(shade,10,46, 12,21, 21,12, 35,8, 49,17, 54,31, 50,49, 37,56);
      poly(steel,12,30, 15,20, 23,13, 35,9, 47,17, 52,26);
      poly(ivory,16,24, 23,14, 32,12, 23,17);
      box(ink,18,30,36,9); box(p.E,25,33,26,3);
      box(edge,15,26,39,4); box(edge,36,11,5,31);
      poly(steel,19,37, 38,42, 53,38, 49,48, 38,55, 22,47);
      for (let x=26;x<49;x+=5) box(ink,x,42,2,6);
      gem(38,26,5,p.E);
    } else if (kind === 'boots') {
      for (const x of [32,6]) {
        ctx.save();ctx.translate(x,x===32?3:11);
        poly(ink,0,48, 1,35, 11,28, 8,3, 30,3, 27,46);
        poly(shade,3,42, 4,36, 14,29, 11,6, 27,6, 24,42);
        box(steel,13,9,9,19);box(edge,10,7,18,4);
        box(p.B,12,20,14,5);gem(18,22,4,edge);
        poly(steel,4,39, 6,35, 15,30, 21,38);
        box(ivory,8,35,7,2);box(p.B,3,42,22,3);
        ctx.restore();
      }
    } else if (kind === 'bow') {
      poly(ink,12,1, 32,7, 48,25, 48,39, 32,57, 12,63, 25,51, 36,32, 25,13);
      poly(p.B,18,4, 31,10, 45,26, 45,38, 31,54, 18,60, 29,51, 39,32, 29,13);
      box(ivory,16,5,1,54);box(edge,39,24,7,16);
      poly(steel,15,3, 32,8, 40,20, 30,13);
      poly(steel,15,61, 32,56, 40,44, 30,51);
      box(ivory,6,31,50,2);poly(steel,63,32, 51,26, 53,32, 51,38);
      gem(42,32,5,p.E);
    } else {
      if (!held) { ctx.translate(32,32);ctx.rotate(-Math.PI/4);ctx.scale(1.16,1.16);ctx.translate(-32,-32); }
      box(ink,1,28,kind==='sword'?20:49,8);
      box(p.B,3,30,45,4);
      for (let x=4;x<17;x+=4) box(edge,x,29,2,6);
      if (kind === 'axe') {
        poly(ink,30,13, 48,8, 62,16, 55,32, 62,48, 48,56, 30,51, 39,36, 39,28);
        poly(steel,34,15, 48,11, 59,17, 52,32, 59,47, 48,53, 34,49, 42,36, 42,28);
        poly(shade,38,17, 54,18, 48,32, 54,46, 38,47, 44,34);
        box(edge,38,28,18,8);gem(47,32,6,p.E);
      } else if (kind === 'staff') {
        poly(edge,30,32, 44,17, 57,16, 42,27, 42,37, 57,48, 44,47);
        gem(50,32,11,p.E);gem(31,32,4,steel);
      } else {
        poly(ink,16,23, 50,23, 64,32, 50,41, 16,41);
        poly(steel,18,25, 49,25, 61,32, 49,39, 18,39);
        poly(shade,18,32, 60,32, 48,39, 18,39);
        box('#fff',20,25,29,2);box(edge,22,31,21,2);
        poly(ink,12,15, 21,20, 23,32, 21,44, 12,49, 16,32);
        poly(edge,15,19, 20,23, 21,40, 15,45, 18,32);
        gem(19,32,5,p.E);
      }
    }
    return c;
  }

  // Bake directional bevels once per sprite, following material boundaries.
  function detailSprite(src, id) {
    const { c, ctx } = makeCanvas(src.width * 4, src.height * 4);
    const { box, poly, gem } = brush(ctx);
    const w = src.width;
    const data = src.getContext('2d').getImageData(0,0,w,src.height).data;
    const pixels = new Uint32Array(data.buffer);
    ctx.drawImage(src,0,0,c.width,c.height);
    for (let i=0; i<pixels.length; i++) {
      if (!data[i*4+3]) continue;
      const x = i % w * 4, y = Math.floor(i/w) * 4;
      if (pixels[i-w] !== pixels[i]) box('#fffadb45',x,y,4,1);
      if (pixels[i-1] !== pixels[i]) box('#ffffff1c',x,y,1,4);
      if (pixels[i+w] !== pixels[i]) box('#06041a69',x,y+3,4,1);
      if (pixels[i+1] !== pixels[i]) box('#09062444',x+3,y,1,4);
      if ((i*53%31)<4) box('#ffffff22',x+1,y+1,2,1);
    }
    const light = ctx.createLinearGradient(0,0,c.width,c.height);
    light.addColorStop(0,'#fff4b820');
    light.addColorStop(0.48,'#ffffff00');
    light.addColorStop(1,'#0a032b70');
    ctx.globalCompositeOperation = 'source-atop';
    box(light,0,0,c.width,c.height);
    ctx.globalCompositeOperation = 'source-over';
    switch (id) {
      case 'slime': case 'acid_slime':
        for (const [x,y] of [[15,26],[29,20],[48,21],[32,40],[10,39]]) {
          box('#ffffff55',x,y,4,4); box('#fff',x,y,2,1);
        }
        if (id === 'acid_slime') gem(32,15,5,'#baff47');
        break;
      case 'goblin': case 'goblin_scout':
        poly('#a3cc43',1,6, 17,12, 14,21);
        poly('#6e4624',6,11, 14,14, 13,18);
        poly(ivory,22,22, 26,23, 24,28);
        poly(ivory,37,23, 41,22, 39,28);
        box('#402122',19,36,25,5);box(gold,28,36,7,5);
        if (id==='goblin_scout') poly('#fa5137',19,7, 1,3, 5,9, 1,13);
        else poly('#deedfa',49,33, 61,16, 54,35);
        break;
      case 'skeleton_archer': case 'skeleton_knight':
        for (const x of [21,33]) box('#ff633e',x,14,3,2);
        for (let x=24;x<34;x+=3) box('#38415a',x,24,1,3);
        if (id==='skeleton_archer') {
          poly('#dc9c52',45,15, 60,30, 58,39, 45,48, 54,34);
          box(ivory,45,16,1,31);
          for (let y=30;y<41;y+=4) box(ivory,20,y,16,2);
        } else gem(9,32,7,gold);
        break;
      case 'mushroom':
        for (let x=7;x<56;x+=5) poly('#ec96ff',x,24,x+3,24,30,32);
        for (const x of [11,22,39,50]) box('#ffe5f9',x,12+x%5,3,3);
        break;
      case 'thorn_vine':
        for (let x=15;x<39;x+=6) poly(ivory,x,16,x+5,16,x+3,23);
        poly('#dd4250',5,31, 0,24, 11,28);poly('#dd4250',42,29, 55,25, 47,34);
        break;
      case 'orc_axe':
        box('#bc7131',54,13,4,34);
        poly('#cfdeed',45,8, 61,11, 63,21, 44,23, 49,16);
        box(gold,53,12,6,7);
        poly(ivory,15,22,13,12,20,21);poly(ivory,37,22,42,12,42,22);
        break;
      case 'orc_shaman':
        gem(54,13,7,'#72ff96');
        for (let x=17;x<40;x+=5) poly(ivory,x,23,x+4,23,x+2,29);
        break;
      case 'fire_imp': case 'ice_wisp':
        for (let x=4;x<=52;x+=12) {
          const y = 8 + x%9;
          poly(id==='fire_imp'?'#ff8326':'#a1f6ff',x,y+5,x+4,y-6,x+7,y+7);
        }
        gem(28,id==='fire_imp'?32:19,6,id==='fire_imp'?gold:'#54cdff');
        break;
      case 'stone_golem':
        gem(32,25,8,'#51e2ff');
        for (const x of [5,43]) poly('#162440',x,19,x+10,24,x+6,27,x+11,34,x+2,27,x+6,24);
        break;
      case 'dark_mage':
        gem(28,14,5,'#ef52dd');
        for (let x=16;x<44;x+=8) gem(x,42,3,gold);
        break;
      case 'skeleton_king':
        poly('#c58a25',39,30, 34,4, 56,17, 76,0, 96,17, 117,4, 112,30);
        poly(gold,42,26, 38,9, 56,21, 76,4, 96,21, 113,9, 109,26);
        poly(ink,70,66,76,57,82,66);
        poly('#8291aa',49,39,73,47,71,52,53,47);
        poly('#8291aa',103,39,79,47,81,52,99,47);
        for (const x of [16,96]) {
          poly('#7f331d',x,90,x+5,65,x+21,59,x+37,71,x+39,90);
          poly(gold,x+2,86,x+8,67,x+20,62,x+35,73,x+37,86);
          poly(ivory,x+7,73,x+19,64,x+30,71,x+18,69);
          gem(x+20,80,6,'#ec3c38');
        }
        poly('#e0f4ff',137,83,137,17,144,2,151,17,151,83);
        poly('#687993',144,9,150,18,150,83,144,83);
        box(gold,129,80,30,5);
        for (const x of [49,76,102]) gem(x,18,7,'#ff3654');
        for (let x=62;x<93;x+=6) box(ink,x,68,2,9);
        gem(76,93,10,'#27cfff');
        break;
      case 'elder_treant':
        for (const x of [22,122]) {
          poly('#6c3516',x,40,x-21,17,x-19,2,x-9,17,x+2,22,x+10,1,x+13,38);
          poly('#b45e20',x,35,x-13,14,x+4,27);
        }
        for (let i=0;i<20;i++) {
          const x=11+i*37%136, y=15+i*13%39;
          poly('#146132',x-10,y,x+4,y-12,x+12,y+3,x,y+12);
        }
        for (let i=0;i<30;i++) {
          const x=26+i*37%103, y=7+i*17%41;
          poly(i%2?'#20883b':'#78d43b',x,y,x+12,y+4,x+6,y+12,x-4,y+9);
          box('#c8fc71',x,y+2,6,2);
        }
        for (const x of [12,23,45,105,131,140]) poly('#bd7438',x,81,x+7,96,x,121,x+2,98);
        poly('#5d301a',44,61,80,74,116,61,105,72,80,84,53,72);
        poly('#162a19',53,94,80,107,107,94,90,118,70,118);
        for (let x=61;x<101;x+=8) poly('#93d34f',x,102,x+7,102,x+4,111);
        for (const x of [40,96]) poly('#713615',x,126,x+19,132,x+34,159,x+16,151,x+7,160,x-13,157);
        break;
      case 'magma_warden':
        for (const side of [-1,1]) {
          ctx.save();ctx.translate(80,0);ctx.scale(side,1);
          poly('#1d1623',14,30,33,10,47,0,42,29,26,43);
          poly('#884038',26,28,43,5,38,25);
          poly('#391a21',30,66,50,28,74,16,72,46,80,69,62,92);
          poly('#b4311d',36,63,53,33,70,24,66,48,75,67,61,85);
          poly('#ff9323',39,64,58,42,52,59,74,68,59,68,61,83);
          poly('#fff496',48,61,55,51,53,61,64,65);
          poly('#f5581e',3,52,28,42,20,53,10,56);
          ctx.restore();
        }
        for (const x of [33,101]) poly('#ff8226',x,66,x+22,84,x+10,88,x+19,115,x+4,85,x+12,82);
        gem(80,83,14,'#ffac19');
        break;
      case 'dark_overlord':
        for (const side of [-1,1]) {
          ctx.save();ctx.translate(80,0);ctx.scale(side,1);
          poly('#26143b',18,81,58,50,74,147,54,138,42,154,26,132);
          poly('#7224a0',28,85,54,69,68,139,48,121,41,143);
          poly('#cb80f7',42,106,54,75,64,130,53,97);
          poly('#140e25',26,51,55,28,78,9,74,65,42,82);
          poly('#8435be',32,52,54,34,75,17,68,62,42,77);
          poly('#edafff',34,54,71,24,60,41);
          gem(55,53,9,'#ef386d');
          poly('#bf71ef',3,58,27,42,24,51,10,58);
          ctx.restore();
        }
        for (const x of [53,80,106]) gem(x,15,7,'#ff2856');
        for (let i=-3;i<=3;i++) gem(80+i*11,100-Math.abs(i)*5,4,gold);
        gem(80,90,12,'#57dfff');
        break;
      case 'barrel': case 'crate':
        for (let x=8;x<41;x+=8) box('#3b140666',x,9,1,30);
        for (const x of [8,37]) for (const y of [11,34]) box('#e2d8bb',x,y,2,2);
        break;
      case 'chest':
        for (const x of [11,48]) for (const y of [30,45]) box(ivory,x,y,3,3);
        gem(31,36,5,gold);
        break;
    }
    return c;
  }

  function masonry(biome, type, variant=0) {
    const { c, ctx } = makeCanvas(64,64);
    const { box, poly, gem } = brush(ctx);
    const floor = type === 'floor', wall = type === 'front';
    const stone = floor ? (variant%2 ? biome.floorB : biome.floorA) : wall ? biome.wallFront : biome.wallTop;
    box(floor ? biome.floorCrack : '#100f1c',0,0,64,64);
    let seed = variant + 29;
    const rand = n => Math.floor(((seed = seed * 16807 % 2147483647) / 2147483647) * n);
    const height = wall ? 18 : 32;
    for (let y=wall?10:0;y<64;y+=height) {
      const shift = (Math.floor(y/height)+variant)%2 ? 16 : 0;
      for (let x=-shift;x<64;x+=32) {
        box(stone,x+1,y+1,30,height-2);
        box(stone,x+2,y,28,height);
        box('#ffffff14',x+3,y+1,26,wall?2:1);
        box('#ffffff0d',x+1,y+3,1,height-6);
        box('#09061c33',x+2,y+height-3,28,3);
        box('#09061c22',x+28,y+2,3,height-4);
        for (let i=0;i<16;i++) box(i%2?'#00001915':'#fffaca0e',x+3+rand(24),y+3+rand(height-6),1+rand(5),1+rand(2));
      }
    }
    if (wall) {
      box(biome.wallTrim,0,0,64,9);box('#ffffff3d',0,0,64,2);
      box('#05051950',0,8,64,6);box('#05051966',0,58,64,6);
      for (const x of [4,56]) box('#0c091f66',x,3,4,4);
    }
    if (floor && variant%3===0) poly(biome.floorCrack,13,0,22,12,18,15,29,29,15,15,19,12,10,0);
    if ((wall && variant) || (floor && variant===4)) {
      const accent = { forest:'#6eb74a', lava:'#ff732b', abyss:'#b78cff' }[biome.id] || '#8299ab';
      ctx.globalAlpha = wall ? 0.85 : 0.45;
      if (biome.id==='forest') {
        for (const x of [8,15,43,49]) {
          box('#284832',x,8,2,32);
          for (let y=10;y<40;y+=7) poly(accent,x,y,x+rand(13)-6,y+4,x+1,y+8);
        }
      } else if (biome.id==='lava') {
        poly(accent,7,10,25,22,16,30,39,55,12,30,20,23);
        box('#ffdb63',18,22,4,2);
      } else if (biome.id==='abyss') {
        gem(32,32,10,accent);gem(18,32,4,accent);gem(46,32,4,accent);
      } else {
        for (let i=0;i<9;i++) {
          const x=rand(49), y=15+rand(41);
          poly(accent,x,y,x+7,y-3,x+9,y+1,x+3,y+2);
        }
      }
    }
    return c;
  }

  function campfire(frame) {
    const { c, ctx } = makeCanvas(80,80);
    const { box, poly } = brush(ctx);
    const phase = frame * Math.PI / 4;
    for (let i=0;i<12;i++) {
      const x=33+Math.round(31*Math.cos(i*Math.PI/6));
      const y=50+Math.round(13*Math.sin(i*Math.PI/6));
      poly(ink,x,y+9,x+2,y,x+13,y-1,x+16,y+7,x+11,y+13,x+3,y+13);
      box('#54546a',x+2,y+3,12,6);
      box('#b49c88',x+3,y+1,9,4);
      box('#ffcb84',x+5,y+1,6,1);
    }
    for (const side of [-1,1]) {
      ctx.save();ctx.translate(40,51);ctx.rotate(side*0.33);
      box('#391624',-27,-6,54,12);box('#9b4020',-25,-4,50,6);
      box('#ff8b3a',-22,-4,40,2);box('#ffc16e',18,-3,6,6);ctx.restore();
    }
    for (let i=-2;i<=2;i++) {
      const x=40+i*9, y=9+Math.abs(i)*10+Math.round(6*Math.sin(phase+i*2));
      const tip=x+Math.round(6*Math.cos(phase+i));
      poly('#ff5b15',x-10,44,tip,y,x+3,y+12,x+11,41,x+5,52,x-5,52);
      poly('#ffce30',x-7,48,x,y+12,x+7,48,x,53);
      poly(ivory,x-4,51,x,38,x+4,51);
      box('#ffdd64',tip+4,y-3,2,2);
    }
    return c;
  }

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
      this.fireFrames = Array.from({ length: 8 }, (_, i) => campfire(i));
      for (const eid of Object.keys(ENEMY_PALETTES)) {
        const mat = ENEMY_MATRICES[eid];
        const { c, ctx } = makeCanvas(16, 16);
        drawMatrix(ctx, mat, ENEMY_PALETTES[eid]);
        const right = detailSprite(c, eid);
        this.enemies[eid] = { right, left: flipCanvas(right) };
      }

      // 4 completely distinct 40x40 Boss sprites!
      this.bosses.skeleton_king = detailSprite(this.makeSkeletonKing(), 'skeleton_king');
      this.bosses.elder_treant = detailSprite(this.makeElderTreant(), 'elder_treant');
      this.bosses.magma_warden = detailSprite(this.makeMagmaWarden(), 'magma_warden');
      this.bosses.dark_overlord = detailSprite(this.makeDarkOverlord(), 'dark_overlord');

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
        this.chests[rid] = { closed: detailSprite(closed.c, 'chest'), open: detailSprite(open.c, 'chest') };
      }

      const bPal = { o: '#140c06', B: '#92400e', w: '#b45309', D: '#57280a', I: '#64748b' };
      const barrel = makeCanvas(12, 12);
      drawMatrix(barrel.ctx, BARREL_MAT, bPal);
      this.props.barrel = detailSprite(barrel.c, 'barrel');

      const cPal = { o: '#140c06', B: '#a16207', w: '#ca8a04', D: '#713f12' };
      const crate = makeCanvas(12, 12);
      drawMatrix(crate.ctx, CRATE_MAT, cPal);
      this.props.crate = detailSprite(crate.c, 'crate');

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
      const sig = [classId, frame, facingLeft ? 'L' : 'R', JSON.stringify(visual)].join('|');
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
      return equipment(kind, pal);
    }

    getItemIconDataUrl(item) {
      const kind = item.slot === 'weapon' ? (item.weaponType || 'sword') : item.slot;
      const key = `${kind}_${item.rarity}_${item.element || 'none'}`;
      if (this.icons[key]) return this.icons[key];
      const url = this.getItemCanvas(item).toDataURL();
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
      const pal = {
        o: '#0b1120',
        W: element && element !== 'none' ? el.color : (rarity === 'common' ? '#e2e8f0' : rar.bg),
        A: element && element !== 'none' ? el.dark : rar.bgDark,
        B: '#92400e',
        G: rarity === 'legendary' || rarity === 'epic' ? '#fde047' : '#cbd5e1',
        S: '#f8fafc',
        E: element && element !== 'none' ? el.color : '#38bdf8',
      };
      const c = equipment(weaponType, pal, true);
      this._weaponHold[key] = c;
      return c;
    }

    getBiomeTiles(biome) {
      if (this.tiles[biome.id]) return this.tiles[biome.id];
      const set = {
        floors: Array.from({ length: 8 }, (_, i) => masonry(biome, 'floor', i)),
        wallTop: masonry(biome, 'top'),
        wallFront: masonry(biome, 'front'),
        wallFrontMoss: masonry(biome, 'front', 1),
      };
      this.tiles[biome.id] = set;
      return set;
    }
  }

  global.Sprites = new SpriteBank();
})(window);
