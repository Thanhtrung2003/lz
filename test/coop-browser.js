'use strict';

const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:3000';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function test() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const pages = await Promise.all([browser.newPage(), browser.newPage()]);
    const [a, b] = pages;
    const errors = [];
    for (const [i, page] of pages.entries()) {
      page.setDefaultTimeout(12000);
      page.on('pageerror', error => errors.push([i, error.message]));
    }
    await a.goto(url);
    await a.click('#btnCreateRoom');
    await a.waitForFunction(() => window.Net?.room);
    await b.goto(await a.evaluate(() => Game.getInviteUrl(Net.room.code)));
    const both = fn => Promise.all(pages.map(fn));
    await both(page => page.waitForFunction(() => window.Net?.room?.players.length === 2));
    await a.click('#btnAddBot');
    await both(page => page.waitForFunction(() => Net.room.bots.length === 1));
    await both(page => page.evaluate(() => {
      window.stats = { sent: 0, received: 0, resumes: 0, skills: 0 };
      const send = Net.send.bind(Net);
      Net.send = msg => {
        if (msg.event === 'player_state') stats.sent++;
        return send(msg);
      };
      Net.on('room_resumed', () => stats.resumes++);
      Net.on('relay', msg => {
        if (msg.event === 'player_state') stats.received++;
        if (msg.event === 'player_skill') stats.skills++;
      });
    }));
    await a.click('#btnStartDungeon');
    await both(page => page.waitForFunction(() => Game.mode === 'playing'));
    // A gear change must update the guest without restarting the stage.
    await a.click('#btnHudInv');
    await a.locator('#modalInventoryGrid .item-tile').first().click();
    await a.click('#modalItemInspector .primary');
    await a.click('#btnCloseInvModal');
    const upgraded = await a.evaluate(() => {
      const p = Game.localPlayer;
      return { id: p.id, hp: p.maxHp, atk: p.stats.atk, score: p.stats.gearScore };
    });
    assert.equal(upgraded.score, 46);
    await b.waitForFunction(({ id, hp, atk, score }) => {
      const peer = Game.players.find(p => p.id === id);
      return peer.maxHp === hp && peer.stats.atk === atk && peer.stats.gearScore === score;
    }, upgraded);
    const snapshot = () => both(page => page.evaluate(() => ({
      self: Net.selfId, host: Net.room.hostId, seed: Game.seed, ...stats,
      players: Game.players.map(p => [p.id, Math.round(p.x), Math.round(p.y)])
    })));
    const start = await snapshot();
    const position = (s, id) => s.players.find(p => p[0] === id);
    const distance = (p, q) => Math.hypot(p[1] - q[1], p[2] - q[2]);
    async function move(keys) {
      const before = await snapshot();
      await both((page, i) => page.keyboard.down(keys[i]));
      await wait(600);
      await both((page, i) => page.keyboard.up(keys[i]));
      await wait(950);
      const states = await snapshot();
      for (const [i, s] of states.entries()) {
        assert.equal(s.self, start[i].self);
        assert.equal(s.host, start[0].self);
        assert.equal(s.seed, start[0].seed);
        assert.ok(s.received > before[i].received + 2, 'no fresh peer updates');
        const local = position(s, s.self);
        const remote = position(states[1-i], s.self);
        assert.ok(distance(local, position(before[i], s.self)) > 5, 'local did not move');
        assert.ok(distance(local, remote) < 2, JSON.stringify(states));
      }
      console.log('Synchronized positions', states[0].players, states[1].players);
    }
    await move(['d', 'w']);
    await both(page => page.keyboard.press('q'));
    await both(page => page.waitForFunction(() => stats.skills > 0));
    for (const [i, lost] of [[0, [a]], [1, [b]], [2, pages]]) {
      const before = await snapshot();
      await Promise.all(lost.map(page => page.evaluate(() => Net.ws.close())));
      await both((page, index) => page.waitForFunction(n =>
        stats.resumes === n && Net.connected && !Net.paused() && Game.mode === 'playing',
      before[index].resumes + Number(lost.includes(page))));
      await move(i % 2 ? ['d', 'w'] : ['a', 's']);
    }
    // Simulate an uplink that silently stops delivering frames, without a close event.
    await b.evaluate(() => { Net.ws.send = () => {}; });
    await b.waitForFunction(() => stats.resumes === 3, null, { timeout: 18000 });
    await move(['d', 'w']);
    await b.click('#btnHudLobby');
    await a.waitForFunction(() => Game.players.every(p => p.isLocal || p.isBot));
    await a.evaluate(() => Net.send({ type: 'leave_room' }));
    assert.deepEqual(errors, []);
    console.log('PASS: movement, skills, host/guest/simultaneous reconnect, silent loss, departure');
  } finally {
    await browser.close();
  }
}
test().catch(err => { console.error(err); process.exitCode = 1; });
