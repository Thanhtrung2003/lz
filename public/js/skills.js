(function (global) {
  'use strict';

  const { SKILLS, ELEMENTS } = global.GameData;

  function getSkillMeta(classId, slotNum, element) {
    const classSkills = SKILLS[classId] || SKILLS.knight;
    const slotSkills = classSkills[slotNum] || classSkills[1];
    return slotSkills[element] || slotSkills.none;
  }

  function applyElementalStatus(enemy, element, dmgBase, game, ownerId = null) {
    if (!enemy || enemy.hp <= 0 || !element || element === 'none') return;

    // Check Elemental Reactions when combining 2 different elements!
    const prevEl = enemy.primeElement;
    const owner = ownerId ? game.players.find((p) => p.id === ownerId) : game.localPlayer;
    if (prevEl && prevEl !== element && (enemy.primeTimer || 0) > 0) {
      const pair = [prevEl, element].sort().join('+');
      if (pair === 'fire+water') {
        const bonus = Math.max(10, Math.round(dmgBase * 0.85));
        enemy.hp -= bonus;
        enemy.primeTimer = 0;
        enemy.primeElement = null;
        game.addText(enemy.x, enemy.y - enemy.radius - 10, `BỐC HƠI +${bonus}!`, '#bae6fd', true);
        game.addRingEffect(enemy.x, enemy.y, 34, '#e0f2fe', 0.3);
        game.spawnBurst(enemy.x, enemy.y, '#e0f2fe', 10);
        if (enemy.hp <= 0) game.handleEnemyDeath(enemy);
        return;
      }
      if (pair === 'fire+nature') {
        const bonus = Math.max(8, Math.round(dmgBase * 0.65));
        enemy.primeTimer = 0;
        enemy.primeElement = null;
        enemy.burnTimer = 4.0;
        enemy.burnDmg = Math.max(5, Math.round(dmgBase * 0.32));
        game.addText(enemy.x, enemy.y - enemy.radius - 10, `BÙNG CHÁY!`, '#fb923c', true);
        game.addRingEffect(enemy.x, enemy.y, 44, '#ff6b35', 0.34);
        game.aoeDamageEnemies(enemy.x, enemy.y, 44, bonus, 'none', ownerId);
        return;
      }
      if (pair === 'nature+water') {
        enemy.primeTimer = 0;
        enemy.primeElement = null;
        if (enemy.isBoss) {
          enemy.slowTimer = Math.max(enemy.slowTimer || 0, 2.5);
          enemy.stagger = (enemy.stagger || 0) + (enemy.ccImmuneTimer > 0 ? 0 : 28);
        } else {
          enemy.rootTimer = Math.max(enemy.rootTimer || 0, 1.6);
        }
        game.addText(enemy.x, enemy.y - enemy.radius - 10, `ĐÂM CHỒI!`, '#86efac', true);
        game.addRingEffect(enemy.x, enemy.y, 38, '#4ade80', 0.34);
        if (owner) game.healPlayer(owner, 12);
        return;
      }
      if (prevEl === 'earth' || element === 'earth') {
        enemy.primeTimer = 0;
        enemy.primeElement = null;
        game.addText(enemy.x, enemy.y - enemy.radius - 10, `KẾT TINH!`, '#fde047', true);
        game.spawnBurst(enemy.x, enemy.y, '#fde047', 10);
        if (owner) {
          owner.shieldTimer = Math.max(owner.shieldTimer || 0, 3.0);
          owner.shieldPower = Math.max(owner.shieldPower || 0, 0.4);
        }
        return;
      }
    }

    // Prime enemy with current element for combos
    enemy.primeElement = element;
    enemy.primeTimer = 4.2;

    // Bosses CANNOT be permastunned/frozen/rooted! They use a Stagger gauge + CC immunity window.
    if (enemy.isBoss) {
      if (element === 'fire') {
        enemy.burnTimer = 3.2;
        enemy.burnDmg = Math.max(4, Math.round(dmgBase * 0.2));
        game.spawnBurst(enemy.x, enemy.y, '#ff6b35', 5);
      } else if (element === 'water') {
        enemy.slowTimer = Math.max(enemy.slowTimer || 0, 2.2);
        if ((enemy.ccImmuneTimer || 0) <= 0) enemy.stagger = (enemy.stagger || 0) + 12;
        game.spawnBurst(enemy.x, enemy.y, '#38bdf8', 5);
      } else if (element === 'earth') {
        if ((enemy.ccImmuneTimer || 0) <= 0) enemy.stagger = (enemy.stagger || 0) + 22;
        game.spawnBurst(enemy.x, enemy.y, '#eab308', 6);
      } else if (element === 'nature') {
        enemy.poisonTimer = 4.0;
        enemy.poisonDmg = Math.max(3, Math.round(dmgBase * 0.17));
        if ((enemy.ccImmuneTimer || 0) <= 0) enemy.stagger = (enemy.stagger || 0) + 10;
        game.spawnBurst(enemy.x, enemy.y, '#4ade80', 5);
      }
      if ((enemy.ccImmuneTimer || 0) <= 0 && (enemy.stagger || 0) >= 100) {
        enemy.stagger = 0;
        enemy.stunTimer = 1.25;
        enemy.ccImmuneTimer = 8.5;
        game.addText(enemy.x, enemy.y - enemy.radius - 14, 'PHÁ GIÁP — CHOÁNG!', '#fde047', true);
        game.addRingEffect(enemy.x, enemy.y, 44, '#fde047', 0.4);
      }
      return;
    }

    if (element === 'fire') {
      enemy.burnTimer = 3.0;
      enemy.burnDmg = Math.max(3, Math.round(dmgBase * 0.22));
      game.spawnBurst(enemy.x, enemy.y, '#ff6b35', 5);
    } else if (element === 'water') {
      enemy.slowTimer = 2.8;
      if ((enemy.ccImmuneTimer || 0) <= 0) {
        enemy.freezeTimer = Math.max(enemy.freezeTimer || 0, 0.45);
        enemy.ccImmuneTimer = 2.2;
      }
      game.spawnBurst(enemy.x, enemy.y, '#38bdf8', 5);
    } else if (element === 'earth') {
      if ((enemy.ccImmuneTimer || 0) <= 0) {
        enemy.stunTimer = Math.max(enemy.stunTimer || 0, 0.9);
        enemy.ccImmuneTimer = 2.6;
      }
      game.spawnBurst(enemy.x, enemy.y, '#eab308', 6);
    } else if (element === 'nature') {
      enemy.poisonTimer = 4.0;
      enemy.poisonDmg = Math.max(3, Math.round(dmgBase * 0.18));
      if ((enemy.ccImmuneTimer || 0) <= 0) {
        enemy.rootTimer = Math.max(enemy.rootTimer || 0, 1.1);
        enemy.ccImmuneTimer = 2.4;
      }
      game.spawnBurst(enemy.x, enemy.y, '#4ade80', 5);
    }
  }

  function castSkill(game, player, slotNum, angle) {
    const el = player.activeElement || 'none';
    const meta = getSkillMeta(player.classId, slotNum, el);
    const elInfo = ELEMENTS[el] || ELEMENTS.none;
    const col = el === 'none' ? (global.GameData.CLASSES[player.classId].color) : elInfo.color;

    if (player.isLocal) {
      if (player.cd[slotNum] > 0) return false;
      if (player.mp < meta.mp) {
        game.toast('Không đủ Mana!', 'warn');
        global.Sound.play('error');
        return false;
      }
      player.mp -= meta.mp;
      player.cd[slotNum] = meta.cd;
      global.Sound.play('skill', el);
    }

    player.castFx = { slot: slotNum, angle, color: col, age: 0, x: player.x, y: player.y };
    const setDmgMult = player.stats?.skillDmgMult || 1;
    const isAwakenedSet = Boolean(player.stats?.awakenedSet);
    const atk = Math.round(player.stats.atk * setDmgMult);
    if (isAwakenedSet && player.isLocal) {
      game.addRingEffect(player.x, player.y, 28, col, 0.25);
    }

    if (slotNum === 1) {
      // Offensive signature skill per class
      if (player.classId === 'knight') {
        const count = el === 'nature' ? 3 : 1;
        const spread = el === 'nature' ? 0.24 : 0;
        for (let i = 0; i < count; i++) {
          const a = angle + (i - (count - 1) / 2) * spread;
          game.spawnProjectile({
            ownerId: player.id,
            friendly: true,
            x: player.x + Math.cos(a) * 10,
            y: player.y + Math.sin(a) * 10,
            vx: Math.cos(a) * 195,
            vy: Math.sin(a) * 195,
            dmg: Math.round(atk * (el === 'earth' ? 1.8 : 1.55)),
            radius: el === 'earth' ? 9 : 7,
            life: 0.9,
            pierce: 3,
            color: col,
            element: el,
            shape: 'wave',
            explodeRadius: el === 'fire' ? 30 : 0,
            lifesteal: el === 'nature' ? 0.22 : 0,
            healOnHit: el === 'water' ? 4 : 0,
          });
        }
        // Short heroic lunge
        game.nudgePlayer(player, Math.cos(angle) * 18, Math.sin(angle) * 18);
      } else if (player.classId === 'warrior') {
        // Jump slam + elemental ring
        game.nudgePlayer(player, Math.cos(angle) * 20, Math.sin(angle) * 20);
        player.castFx.x = player.x;
        player.castFx.y = player.y;
        const radius = el === 'fire' ? 56 : 48;
        game.addRingEffect(player.x, player.y, radius, col, 0.35);
        game.screenShake(3.2);
        game.aoeDamageEnemies(player.x, player.y, radius, Math.round(atk * 1.9), el, player.id, el === 'nature' ? 5 : 0);
        if (el === 'earth') {
          for (let i = -1; i <= 1; i++) {
            const a = angle + i * 0.38;
            game.spawnProjectile({
              ownerId: player.id, friendly: true, x: player.x, y: player.y,
              vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
              dmg: Math.round(atk * 1.15), radius: 7, life: 0.65, pierce: 2,
              color: col, element: el, shape: 'orb',
            });
          }
        } else if (el === 'water') {
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6;
            game.spawnProjectile({
              ownerId: player.id, friendly: true, x: player.x, y: player.y,
              vx: Math.cos(a) * 145, vy: Math.sin(a) * 145,
              dmg: Math.round(atk * 0.9), radius: 5, life: 0.55, pierce: 1,
              color: col, element: el, shape: 'arrow',
            });
          }
        } else if (el === 'fire') {
          for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8;
            game.spawnProjectile({
              ownerId: player.id, friendly: true, x: player.x, y: player.y,
              vx: Math.cos(a) * 125, vy: Math.sin(a) * 125,
              dmg: Math.round(atk * 0.85), radius: 5, life: 0.45, pierce: 1,
              color: col, element: el, shape: 'orb',
            });
          }
        }
      } else if (player.classId === 'ranger') {
        const count = el === 'earth' ? 3 : el === 'nature' ? 6 : 5;
        const spread = el === 'earth' ? 0.2 : 0.14;
        for (let i = 0; i < count; i++) {
          const a = angle + (i - (count - 1) / 2) * spread;
          game.spawnProjectile({
            ownerId: player.id,
            friendly: true,
            x: player.x + Math.cos(a) * 9,
            y: player.y + Math.sin(a) * 9,
            vx: Math.cos(a) * 235,
            vy: Math.sin(a) * 235,
            dmg: Math.round(atk * (el === 'earth' ? 1.5 : 1.05)),
            radius: el === 'earth' ? 6 : 4,
            life: 0.95,
            pierce: el === 'earth' || el === 'water' ? 2 : 1,
            color: col,
            element: el,
            shape: 'arrow',
            explodeRadius: el === 'fire' ? 26 : 0,
            lifesteal: el === 'nature' ? 0.15 : 0,
          });
        }
      } else if (player.classId === 'mage') {
        game.spawnProjectile({
          ownerId: player.id,
          friendly: true,
          x: player.x + Math.cos(angle) * 10,
          y: player.y + Math.sin(angle) * 10,
          vx: Math.cos(angle) * 165,
          vy: Math.sin(angle) * 165,
          dmg: Math.round(atk * 1.85),
          radius: 8,
          life: 1.25,
          pierce: 1,
          color: col,
          element: el,
          shape: 'orb',
          explodeRadius: el === 'fire' ? 48 : el === 'water' ? 44 : 38,
          shatterCount: el === 'fire' ? 6 : 0,
          lifesteal: el === 'nature' ? 0.25 : 0,
        });
      }
    } else {
      // Slot 2: Tactical / Utility / Defensive signature skill
      if (player.classId === 'knight') {
        player.shieldTimer = el === 'earth' ? 5.0 : 3.5;
        player.shieldPower = el === 'earth' ? 0.65 : 0.45;
        game.addRingEffect(player.x, player.y, 46, col, 0.4);
        game.aoeDamageEnemies(player.x, player.y, 46, Math.round(atk * 0.95), el, player.id, 0, true);
        if (el === 'water') game.healPlayer(player, 14);
        if (el === 'nature') game.healPlayer(player, 10);
      } else if (player.classId === 'warrior') {
        player.spinTimer = 1.8;
        player.spinTick = 0;
        player.spinElement = el;
        if (el === 'earth') {
          player.shieldTimer = 2.4;
          player.shieldPower = 0.5;
        }
        if (el === 'nature') {
          const heal = Math.round((player.stats.maxHp - player.hp) * 0.12) + 6;
          game.healPlayer(player, heal);
        }
      } else if (player.classId === 'ranger') {
        // Dash back/sideways + return fire
        const dashA = angle;
        player.dashTimer = 0.18;
        player.dashVx = Math.cos(dashA) * 260;
        player.dashVy = Math.sin(dashA) * 260;
        player.invuln = Math.max(player.invuln, 0.32);
        if (el === 'earth') {
          player.shieldTimer = 2.5;
          player.shieldPower = 0.45;
        }
        if (el === 'water') game.healPlayer(player, 10);
        if (el === 'nature') player.speedBoostTimer = 2.6;
        if (el === 'fire') {
          game.spawnBurst(player.x, player.y, '#ff6b35', 10);
          game.aoeDamageEnemies(player.x, player.y, 38, Math.round(atk * 1.35), 'fire', player.id);
        }
        for (let i = -1; i <= 1; i++) {
          const a = angle + i * 0.18;
          game.spawnProjectile({
            ownerId: player.id, friendly: true, x: player.x, y: player.y,
            vx: Math.cos(a) * 225, vy: Math.sin(a) * 225,
            dmg: Math.round(atk * 1.1), radius: 4, life: 0.75, pierce: 2,
            color: col, element: el, shape: 'arrow',
          });
        }
      } else if (player.classId === 'mage') {
        const radius = 64;
        game.addRingEffect(player.x, player.y, radius, col, 0.42);
        game.screenShake(2.8);
        game.aoeDamageEnemies(player.x, player.y, radius, Math.round(atk * 1.5), el, player.id, 0, true);
        if (el === 'water') game.healPlayer(player, 18);
        if (el === 'nature') game.healPlayer(player, 12);
        if (el === 'earth') {
          player.shieldTimer = 3.6;
          player.shieldPower = 0.55;
        }
        if (el === 'fire' || el === 'nature') {
          const count = el === 'fire' ? 8 : 10;
          for (let i = 0; i < count; i++) {
            const a = (Math.PI * 2 * i) / count;
            game.spawnProjectile({
              ownerId: player.id, friendly: true, x: player.x, y: player.y,
              vx: Math.cos(a) * 155, vy: Math.sin(a) * 155,
              dmg: Math.round(atk * 0.95), radius: 5, life: 0.65, pierce: 1,
              color: col, element: el, shape: 'orb',
              lifesteal: el === 'nature' ? 0.2 : 0,
            });
          }
        }
      }
    }

    game.spawnBurst(player.x, player.y, col, 9);
    if (player.isLocal && game.net.inRoom()) {
      game.net.relay('player_skill', { slotNum, angle, element: el, x: player.x, y: player.y });
    }
    return true;
  }

  global.SkillSystem = { getSkillMeta, applyElementalStatus, castSkill };
})(window);
