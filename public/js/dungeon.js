(function (global) {
  'use strict';

  const { BIOMES, TILE_SIZE } = global.GameData;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateDungeon(stage, seed) {
    const rng = mulberry32(seed + stage * 9973);
    const biome = BIOMES[(stage - 1) % BIOMES.length];

    const GRID_SIZE = 5;
    const CELL_TILES = 20;
    const mapW = GRID_SIZE * CELL_TILES + 8;
    const mapH = GRID_SIZE * CELL_TILES + 8;

    // 0 = void, 1 = floor, 2 = wall
    const grid = new Uint8Array(mapW * mapH);
    const variants = new Uint8Array(mapW * mapH);
    for (let i = 0; i < variants.length; i++) variants[i] = Math.floor(rng() * 8);

    const setTile = (tx, ty, val) => {
      if (tx >= 0 && ty >= 0 && tx < mapW && ty < mapH) grid[ty * mapW + tx] = val;
    };
    const getTile = (tx, ty) => {
      if (tx < 0 || ty < 0 || tx >= mapW || ty >= mapH) return 0;
      return grid[ty * mapW + tx];
    };

    // Build an open interconnected medieval citadel with at least 6 rooms (hub + 3 seals + 1 treasure + 1 boss)
    const targetRooms = Math.min(8, 6 + Math.floor((stage - 1) / 2));
    const roomMap = new Map();
    const rooms = [];
    const key = (gx, gy) => `${gx},${gy}`;

    const dirs = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];

    const addCell = (gx, gy) => {
      const k = key(gx, gy);
      if (roomMap.has(k)) return roomMap.get(k);
      const room = {
        id: rooms.length,
        gx,
        gy,
        type: 'hall',
        cleared: false,
        visited: false,
        edges: [],
        torches: [],
        banners: [],
        props: [],
        patrolSpawned: false,
      };
      roomMap.set(k, room);
      rooms.push(room);
      return room;
    };

    addCell(2, 2);
    let safety = 0;
    while (rooms.length < targetRooms && safety < 240) {
      safety++;
      const base = rooms[Math.floor(rng() * rooms.length)];
      const d = dirs[Math.floor(rng() * dirs.length)];
      const nx = base.gx + d.dx;
      const ny = base.gy + d.dy;
      if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) continue;
      const next = addCell(nx, ny);
      if (!base.edges.includes(next.id)) base.edges.push(next.id);
      if (!next.edges.includes(base.id)) next.edges.push(base.id);
    }

    // Add extra loops between adjacent rooms so the citadel feels open & tactical (not linear Soul Knight!)
    for (const r of rooms) {
      for (const d of dirs) {
        const nb = roomMap.get(key(r.gx + d.dx, r.gy + d.dy));
        if (nb && !r.edges.includes(nb.id) && rng() < 0.45) {
          r.edges.push(nb.id);
          nb.edges.push(r.id);
        }
      }
    }

    const spawnRoom = rooms[0];
    spawnRoom.type = 'spawn';
    spawnRoom.visited = true;
    spawnRoom.cleared = true;

    // BFS distances from spawn
    const dist = new Map([[spawnRoom.id, 0]]);
    const queue = [spawnRoom];
    while (queue.length) {
      const cur = queue.shift();
      for (const nid of cur.edges) {
        if (!dist.has(nid)) {
          dist.set(nid, dist.get(cur.id) + 1);
          queue.push(rooms[nid]);
        }
      }
    }

    // Boss sanctum = furthest room
    let bossRoom = rooms[rooms.length - 1];
    let maxDist = -1;
    for (const r of rooms) {
      if (r.id === spawnRoom.id) continue;
      const d = dist.get(r.id) || 0;
      if (d > maxDist) {
        maxDist = d;
        bossRoom = r;
      }
    }
    bossRoom.type = 'boss';

    // Pick 3 Seal rooms & 1-2 Treasure rooms
    const rest = rooms.filter((r) => r.id !== spawnRoom.id && r.id !== bossRoom.id);
    rest.sort(() => rng() - 0.5);
    const sealsNeeded = Math.min(3, Math.max(1, rest.length - 1));
    const sealRooms = [];
    for (let i = 0; i < sealsNeeded; i++) {
      rest[i].type = 'seal';
      sealRooms.push(rest[i]);
    }
    const treasureCount = rest.length - sealsNeeded >= 2 ? 2 : 1;
    for (let i = sealsNeeded; i < Math.min(rest.length, sealsNeeded + treasureCount); i++) {
      rest[i].type = 'treasure';
      rest[i].cleared = true;
    }

    // Carve spacious open rooms
    const breakables = [];
    for (const r of rooms) {
      const rw = r.type === 'boss' ? 16 : r.type === 'spawn' ? 14 : r.type === 'treasure' ? 12 : 14;
      const rh = r.type === 'boss' ? 14 : r.type === 'spawn' ? 12 : r.type === 'treasure' ? 10 : 12;
      const cx = 4 + r.gx * CELL_TILES + Math.floor(CELL_TILES / 2);
      const cy = 4 + r.gy * CELL_TILES + Math.floor(CELL_TILES / 2);
      const x0 = cx - Math.floor(rw / 2);
      const y0 = cy - Math.floor(rh / 2);
      r.x0 = x0;
      r.y0 = y0;
      r.w = rw;
      r.h = rh;
      r.cx = cx * TILE_SIZE + TILE_SIZE / 2;
      r.cy = cy * TILE_SIZE + TILE_SIZE / 2;
      r.px = x0 * TILE_SIZE;
      r.py = y0 * TILE_SIZE;
      r.pw = rw * TILE_SIZE;
      r.ph = rh * TILE_SIZE;

      for (let ty = y0; ty < y0 + rh; ty++) {
        for (let tx = x0; tx < x0 + rw; tx++) {
          setTile(tx, ty, 1);
        }
      }

      // Corner wall torches
      r.torches.push(
        { x: (x0 + 1) * TILE_SIZE + 8, y: y0 * TILE_SIZE - 5 },
        { x: (x0 + rw - 2) * TILE_SIZE + 8, y: y0 * TILE_SIZE - 5 },
        { x: (x0 + 1) * TILE_SIZE + 8, y: (y0 + rh - 1) * TILE_SIZE + 5 },
        { x: (x0 + rw - 2) * TILE_SIZE + 8, y: (y0 + rh - 1) * TILE_SIZE + 5 }
      );

      // Decorative medieval banners on north wall
      r.banners.push(
        { x: (x0 + 3) * TILE_SIZE + 8, y: y0 * TILE_SIZE - 14 },
        { x: (x0 + rw - 4) * TILE_SIZE + 8, y: y0 * TILE_SIZE - 14 }
      );

      // Tactical pillars in Boss & Seal rooms (plenty of clearance around center!)
      if (r.type === 'boss' || r.type === 'seal') {
        const pillars = [
          [x0 + 2, y0 + 2],
          [x0 + rw - 3, y0 + 2],
          [x0 + 2, y0 + rh - 3],
          [x0 + rw - 3, y0 + rh - 3],
        ];
        for (const [px, py] of pillars) {
          r.props.push({ tx: px, ty: py, x: px * TILE_SIZE + 8, y: py * TILE_SIZE + 8, kind: 'pillar' });
          setTile(px, py, 2);
        }
      }

      // Smashable barrels & crates along walls
      const bCount = r.type === 'treasure' ? 4 : r.type === 'spawn' ? 2 : 3;
      for (let i = 0; i < bCount; i++) {
        const corner = i % 4;
        const bx = corner % 2 === 0 ? r.px + 20 + Math.floor(rng() * 14) : r.px + r.pw - 20 - Math.floor(rng() * 14);
        const by = corner < 2 ? r.py + 22 : r.py + r.ph - 20;
        breakables.push({
          id: `br_${r.id}_${i}`,
          x: bx,
          y: by,
          kind: rng() < 0.55 ? 'barrel' : 'crate',
          hp: 1,
          broken: false,
        });
      }
    }

    // Carve WIDE open corridors (4 tiles wide — zero doorway snagging!)
    const carved = new Set();
    for (const r of rooms) {
      for (const nid of r.edges) {
        const pair = r.id < nid ? `${r.id}-${nid}` : `${nid}-${r.id}`;
        if (carved.has(pair)) continue;
        carved.add(pair);
        const o = rooms[nid];

        const ax = Math.floor(r.cx / TILE_SIZE);
        const ay = Math.floor(r.cy / TILE_SIZE);
        const bx = Math.floor(o.cx / TILE_SIZE);
        const by = Math.floor(o.cy / TILE_SIZE);

        if (r.gy === o.gy) {
          const minX = Math.min(ax, bx);
          const maxX = Math.max(ax, bx);
          for (let tx = minX; tx <= maxX; tx++) {
            for (let dy = -2; dy <= 1; dy++) {
              setTile(tx, ay + dy, 1);
            }
          }
        } else {
          const minY = Math.min(ay, by);
          const maxY = Math.max(ay, by);
          for (let ty = minY; ty <= maxY; ty++) {
            for (let dx = -2; dx <= 1; dx++) {
              setTile(ax + dx, ty, 1);
            }
          }
        }
      }
    }

    // Surround floors with wall tiles
    for (let ty = 1; ty < mapH - 1; ty++) {
      for (let tx = 1; tx < mapW - 1; tx++) {
        if (getTile(tx, ty) !== 0) continue;
        let adjFloor = false;
        for (let dy = -1; dy <= 1 && !adjFloor; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (getTile(tx + dx, ty + dy) === 1) {
              adjFloor = true;
              break;
            }
          }
        }
        if (adjFloor) setTile(tx, ty, 2);
      }
    }

    const isTileBlocked = (tx, ty) => getTile(tx, ty) !== 1;

    const isCircleBlocked = (x, y, radius) => {
      const left = Math.floor((x - radius) / TILE_SIZE);
      const right = Math.floor((x + radius) / TILE_SIZE);
      const top = Math.floor((y - radius) / TILE_SIZE);
      const bottom = Math.floor((y + radius) / TILE_SIZE);
      for (let ty = top; ty <= bottom; ty++) {
        for (let tx = left; tx <= right; tx++) {
          if (isTileBlocked(tx, ty)) return true;
        }
      }
      return false;
    };

    // Always safe nudge if entity ever touches a wall
    const pushOutOfWall = (ent) => {
      if (!isCircleBlocked(ent.x, ent.y, ent.radius)) return;
      for (let dist = 2; dist <= 28; dist += 2) {
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8;
          const tx = ent.x + Math.cos(a) * dist;
          const ty = ent.y + Math.sin(a) * dist;
          if (!isCircleBlocked(tx, ty, ent.radius)) {
            ent.x = tx;
            ent.y = ty;
            return;
          }
        }
      }
    };

    const getRoomAt = (x, y) => {
      const tx = Math.floor(x / TILE_SIZE);
      const ty = Math.floor(y / TILE_SIZE);
      for (const r of rooms) {
        if (tx >= r.x0 && tx < r.x0 + r.w && ty >= r.y0 && ty < r.y0 + r.h) return r;
      }
      return null;
    };

    // Seals (3 Ancient Shrines to awaken before the Boss Sanctum unlocks!)
    const sealElements = ['fire', 'water', 'earth', 'nature'];
    const seals = sealRooms.map((r, i) => ({
      id: `seal_${r.id}`,
      roomId: r.id,
      x: r.cx,
      y: r.cy,
      radius: 42,
      element: sealElements[(i + stage - 1) % 4],
      progress: 0, // 0..100
      activated: false,
      ambushWave: 0,
      buffName: i === 0 ? '+15% Sát thương' : i === 1 ? '+20% Tốc hồi Mana' : '+12 Tốc chạy & +10% CM',
    }));

    // Healing Campfire in hub
    const campfire = {
      x: spawnRoom.cx,
      y: spawnRoom.cy - 6,
      radius: 46,
    };

    // Colored chest spawns
    const chestSpawns = [];
    for (const r of rooms) {
      if (r.type === 'treasure') {
        const count = rng() < 0.5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const offsetX = count === 1 ? 0 : i === 0 ? -28 : 28;
          chestSpawns.push({
            id: `chest_${r.id}_${i}`,
            roomId: r.id,
            x: r.cx + offsetX,
            y: r.cy,
            opened: false,
            rarity: null,
            rngVal: rng(),
          });
        }
      }
    }

    return {
      stage,
      seed,
      biome,
      mapW,
      mapH,
      grid,
      variants,
      rooms,
      spawnRoom,
      bossRoom,
      seals,
      campfire,
      breakables,
      chestSpawns,
      getTile,
      isTileBlocked,
      isCircleBlocked,
      pushOutOfWall,
      getRoomAt,
      rebuildLockedDoors: () => {}, // open citadel — no locked door traps!
      rng,
    };
  }

  global.DungeonGen = { generateDungeon };
})(window);
