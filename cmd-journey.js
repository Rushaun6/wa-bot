// JOURNEY: levels + XP for everyone, and a chapter story you can opt into. Pick a path with .start (switch any time, nothing is lost).
//  story = chapters (goals -> big rewards).   free = no chapters, +25% XP and +25% level cash.
// XP comes from using commands (hooked in index.js after every command, max one XP grant per 15s so spamming doesn't farm it).
const CH = require('./story-chapters');
module.exports = {
  category: '🧭 JOURNEY',
  register(def, L) {
    const { P, db, m } = L, PT = L.pets, IT = L.items;
    const need = l => Math.round(100 * Math.pow(l - 1, 1.7)), MAXL = 100;
    const lvlOf = xp => { let l = 1; while (l < MAXL && xp >= need(l + 1)) l++; return l; };
    const J = u => (u.jr ||= { xp: 0, path: null, ch: 0, prog: {}, lv: 1, last: 0 });
    const bar = (a, b, n = 10) => { const k = Math.max(0, Math.min(n, Math.round(a / b * n))); return '█'.repeat(k) + '░'.repeat(n - k); };
    const SLOT_LEVELS = [10, 25, 40, 60];

    function grant(u, r, lines) {
      if (r.cash) { u.wallet += r.cash; lines.push(`💵 +${m(r.cash)}`); }
      if (r.crate && L.crates) { L.crates.add(u, r.crate, 1); lines.push('📦 +1 crate'); }
      if (r.pet) { const p = PT.BY_ID[r.pet]; if (p && !PT.owned(u, p.id)) { u.pets.push({ id: p.id, lvl: 0 }); if (u.equipped.length < PT.slots(u)) u.equipped.push(p.id); lines.push(`${p.emoji} ${p.name}`); } }
      if (r.slot) { u.bonusSlots = (u.bonusSlots || 0) + r.slot; lines.push(`🎒 +${r.slot} pet slot`); }
      if (r.xp) J(u).xp += r.xp;
    }
    function levelUp(u, lines) {
      const j = J(u), free = j.path === 'free';
      while (j.lv < lvlOf(j.xp)) {
        j.lv++; const l = j.lv, cash = Math.round(400 * Math.pow(l, 1.5) * (free ? 1.25 : 1)), r = { cash };
        if (l % 5 === 0) r.crate = 20000 * l;
        if (SLOT_LEVELS.includes(l)) r.slot = 1;
        const got = []; grant(u, r, got); lines.push(`⬆️ *level ${l}*  ${got.join(' · ')}`);
      }
    }
    const done = (u, j, g, i) => g.k === 'cmd' ? (j.prog[i] || 0) >= g.n : g.k === 'level' ? j.lv >= g.n : g.k === 'net' ? u.wallet + u.bank >= g.n
      : g.k === 'pets' ? u.pets.length >= g.n : g.k === 'rebirth' ? (u.rebirths || 0) >= g.n : g.k === 'items' ? IT.owned(u).length >= g.n : false;
    const label = (u, j, g, i) => {
      const t = g.k === 'cmd' ? `use ${g.v.slice(0, 3).map(x => P + x).join(' / ')}  ${Math.min(j.prog[i] || 0, g.n)}/${g.n}` : g.k === 'level' ? `reach level ${g.n}` : g.k === 'net' ? `net worth ${m(g.n)}`
        : g.k === 'pets' ? `own ${g.n} pet${g.n > 1 ? 's' : ''}` : g.k === 'rebirth' ? `rebirth ${g.n}x` : `own ${g.n} shop items`;
      return `${done(u, j, g, i) ? '✅' : '▫️'} ${t}`;
    };

    (L.state.cmdHooks ||= []).push(({ cmd, cat, before, sender, reply }) => {
      const u = db.data.users[sender]; if (!u) return;
      const j = J(u), lines = [], now = Date.now();
      if (!j.path) { if (!j.hint) { j.hint = true; db.save(); reply(`☁️ new here? pick how you want to play: *${P}start*`).catch(() => {}); } return; }
      if (now - j.last > 15000) {
        j.last = now; const win = (u.wallet + u.bank) > (before?.[sender] ?? Infinity);
        j.xp += Math.round((5 + (win ? 5 : 0) + (['🎲 GAMBLING', '🎮 MINIGAMES'].includes(cat) ? 3 : 0)) * (j.path === 'free' ? 1.25 : 1));
      }
      if (j.path === 'story' && CH[j.ch]) {
        const ch = CH[j.ch]; ch.goals.forEach((g, i) => { if (g.k === 'cmd' && g.v.includes(cmd)) j.prog[i] = (j.prog[i] || 0) + 1; });
        levelUp(u, lines);
        if (ch.goals.every((g, i) => done(u, j, g, i))) {
          const got = []; grant(u, ch.reward, got); j.ch++; j.prog = {}; levelUp(u, lines);
          lines.unshift(`📖 *chapter done: ${ch.title}*  ${got.join(' · ')}`);
          lines.push(CH[j.ch] ? `📜 next: *${CH[j.ch].title}*  (${P}journey)` : '🏁 you finished every chapter so far. more are coming.');
        }
      } else levelUp(u, lines);
      db.save();
      if (lines.length) reply(lines.join('\n')).catch(() => {});
    });

    def('start', { usage: ['start', 'start story', 'start free'] }, c => {
      const u = db.user(c.sender), j = J(u), a = (c.args[0] || '').toLowerCase();
      if (a === 'story' || a === 'free') {
        j.path = a; db.save();
        return c.reply(a === 'story' ? `📖 *story path*\nchapters, goals and big rewards. see it: ${P}journey` : `🌴 *free path*\nno chapters, +25% xp and +25% level cash. switch anytime with ${P}start story`);
      }
      c.reply(`☁️ *pick your path*${j.path ? `  _(now: ${j.path})_` : ''}\n\n📖 ${P}start story\nchapters with goals and big rewards\n\n🌴 ${P}start free\nplay your way, +25% xp & level cash\n\n_switch anytime, nothing is lost_`);
    });

    def(['journey', 'story', 'quest', 'level', 'lvl'], { usage: ['journey'] }, c => {
      const u = db.user(c.sender), j = J(u), l = j.lv = lvlOf(j.xp), lo = need(l), hi = need(l + 1);
      if (!j.path) return c.reply(`pick a path first: *${P}start*`);
      const head = `☁️ *level ${l}*  ${l >= MAXL ? 'max' : `${bar(j.xp - lo, hi - lo)} ${j.xp - lo}/${hi - lo}`}`;
      if (j.path === 'free') return c.reply(`${head}\n🌴 free path\n\n_next perk: ${SLOT_LEVELS.find(x => x > l) ? `pet slot at level ${SLOT_LEVELS.find(x => x > l)}` : 'crate every 5 levels'}_`);
      const ch = CH[j.ch];
      if (!ch) return c.reply(`${head}\n🏁 every chapter done. more coming.`);
      c.reply(`${head}\n\n📖 *${j.ch + 1}/${CH.length} · ${ch.title}*\n_${ch.text}_\n\n${ch.goals.map((g, i) => label(u, j, g, i)).join('\n')}`);
    });
  },
};
