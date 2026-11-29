// 🎰 VIP: gamble a lot, get rewarded. Every gambling win or loss adds to your turnover. Ranks pay a one-time bonus and give back
// a % of every gambling loss. (Duels don't count: that money comes from another player.)
const RANKS = [['🥉', 'Rookie', 0, 0], ['🎟️', 'Regular', 1e5, 0.5], ['🃏', 'Sharp', 2e6, 1], ['💎', 'High Roller', 5e7, 2], ['🐋', 'Whale', 1e9, 3], ['👑', 'Legend', 2.5e10, 4]];
const REW = [null, { cash: 20000 }, { cash: 150000, crate: 100000 }, { cash: 2e6, crate: 1e6 }, { cash: 2.5e7, crate: 1e7 }, { cash: 2.5e8, crate: 1e8 }];
const rankOf = t => { let r = 0; for (let i = 1; i < RANKS.length; i++) if (t >= RANKS[i][2]) r = i; return r; };
module.exports = {
  category: '🎰 VIP',
  _t: { RANKS, rankOf },
  register(def, L) {
    const { P, db, m } = L;
    L.ECON?.add('🎰 VIP');
    (L.state.cmdHooks ||= []).push(({ cmd, cat, before, sender, reply }) => {
      if (cat !== '🎲 GAMBLING' || ['accept', 'decline', 'duel', 'anilb'].includes(cmd)) return;
      const u = db.data.users[sender]; if (!u || before?.[sender] === undefined) return;
      const d = u.wallet + u.bank - before[sender]; if (!d || !Number.isFinite(d)) return;
      const old = rankOf(u.turn || 0); u.turn = (u.turn || 0) + Math.abs(d); const now = rankOf(u.turn);
      if (d < 0) { const back = Math.floor(-d * RANKS[now][3] / 100); if (back > 0) { u.wallet += back; u.lost = Math.max(0, (u.lost || 0) - back); } }
      if (now > old) {
        const lines = [];
        for (let r = old + 1; r <= now; r++) { const w = REW[r]; u.wallet += w.cash; const got = [`💵 +${m(w.cash)}`]; if (w.crate && L.crates) { L.crates.add(u, w.crate, 1); got.push('📦 crate'); } lines.push(`${RANKS[r][0]} *${RANKS[r][1]}*  ${got.join(' · ')}`); }
        reply(`🎰 *vip rank up!*\n${lines.join('\n')}\n_${RANKS[now][3]}% of gambling losses now come back_`).catch(() => {});
      }
      db.save();
    });
    def('vip', { usage: ['vip'] }, c => {
      const u = db.user(c.sender), t = u.turn || 0, r = rankOf(t), nx = RANKS[r + 1];
      const bar = nx ? (() => { const k = Math.max(0, Math.min(10, Math.round((t - RANKS[r][2]) / (nx[2] - RANKS[r][2]) * 10))); return '█'.repeat(k) + '░'.repeat(10 - k); })() : '██████████';
      c.reply(`🎰 *vip*  ${RANKS[r][0]} ${RANKS[r][1]}\n\nturnover ${m(t)}\n${nx ? `${bar} next: ${nx[0]} ${nx[1]} at ${m(nx[2])}` : 'top rank'}\n\nperk: *${RANKS[r][3]}%* of gambling losses back\n_every bet counts, wins and losses_`);
    });
  },
};
