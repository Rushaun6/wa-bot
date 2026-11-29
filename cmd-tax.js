// 🧾 TAX: every day at 12:00 AM Jamaica time the city taxes the rich (only players active in the last 7 days).
// Progressive: nothing below $10M, then 0.4% / 0.8% / 1.2% / 1.8% / 2.5% on each slice (per day). Reduced by the Tax Ledger (-15%),
// Offshore Account (-30%), pets with taxcut, and 2% per rebirth (max -80% total). The money goes to the city treasury. Every day half of the
// treasury is handed out as RELIEF to active players under $100k (max $20,000 each).  .tax shows your bill.
const JT = require('./jtime');
const BR = [[1e7, 1e8, 0.004], [1e8, 1e9, 0.008], [1e9, 1e10, 0.012], [1e10, 1e11, 0.018], [1e11, Infinity, 0.025]];
module.exports = {
  category: '🧾 TAX',
  _br: BR,
  register(def, L) {
    const { P, db, m, left } = L, PT = L.pets, IT = L.items;
    L.ECON?.add('🧾 TAX');
    const reduction = u => Math.min(0.8, IT.taxCut(u) / 100 + PT.ab(u, 'taxcut') / 100 + Math.min(12, u.rebirths || 0) * 0.02);
    const gross = net => BR.reduce((s, [lo, hi, r]) => net > lo ? s + (Math.min(net, hi) - lo) * r : s, 0);
    const billFor = u => Math.floor(gross((u.wallet || 0) + (u.bank || 0)) * (1 - reduction(u)));
    const S = () => (db.data.events.tax ||= { day: '', pool: 0, last: {}, total: 0, relief: null });

    function run(force) {
      const s = S(), today = JT.dayKey(Date.now()), now = Date.now();
      if (!force) { if (!s.day) { s.day = today; db.save(); return null; } if (s.day === today) return null; }
      s.day = today; s.last = {}; let n = 0, sum = 0;
      for (const [id, u] of Object.entries(db.data.users)) {
        if (!u || !u.played || now - (u.seen || 0) > 7 * 86400000) continue;
        const bill = billFor(u); if (bill < 1) continue;
        const w = Math.min(Math.max(u.wallet, 0), bill), b = Math.min(Math.max(u.bank, 0), bill - w);
        u.wallet -= w; u.bank -= b; const paid = w + b; if (!paid) continue;
        s.last[id] = paid; sum += paid; n++; u.taxPaid = (u.taxPaid || 0) + paid;
      }
      s.pool += sum; s.total += sum;
      const poor = Object.values(db.data.users).filter(u => u && u.played && now - (u.seen || 0) < 3 * 86400000 && (u.wallet || 0) + (u.bank || 0) < 100000);
      s.relief = null;
      if (poor.length && s.pool > 0) {
        const each = Math.min(20000, Math.floor(s.pool * 0.5 / poor.length));
        if (each >= 100) { for (const u of poor) u.wallet += each; s.pool -= each * poor.length; s.relief = { n: poor.length, each }; }
      }
      db.save(); return { n, sum, relief: s.relief };
    }
    setInterval(() => { try { run(false); } catch (e) { console.error('tax failed:', e?.message || e); } }, 60000).unref();
    L.petTicks = Object.assign(L.petTicks || {}, { taxTick: () => run(false) });
    module.exports._run = run; module.exports._bill = billFor;

    def('tax', { usage: ['tax'] }, c => {
      const u = db.user(c.sender), s = S(), now = Date.now(), net = u.wallet + u.bank;
      if (c.isOwner && (c.args[0] || '').toLowerCase() === 'run') { const r = run(true); return c.reply(`🧾 forced a tax day: ${r.n} paid ${m(r.sum)}${r.relief ? `, relief ${m(r.relief.each)} to ${r.relief.n}` : ''}`); }
      const red = Math.round(reduction(u) * 100), bill = billFor(u), mine = s.last[c.sender];
      c.reply(`🧾 *tax*  _daily at 12 AM Jamaica time_\n\n${BR.map(([lo, , r]) => `over ${m(lo)} · ${r * 100}%`).join('\n')}\n\nyour net worth: ${m(net)}\ntomorrow's bill: *${bill ? m(bill) : 'nothing'}*${red ? ` _(−${red}% from perks)_` : ''}${mine ? `\nlast bill: ${m(mine)}` : ''}\n\n🏛️ treasury ${m(s.pool)}${s.relief ? ` · last relief ${m(s.relief.each)} each` : ''}\nnext collection in ${left(JT.nextMidnight(now) - now)}\n_cut it with a 📒 Tax Ledger, 🗄️ Offshore Account, taxcut pets, rebirths_`);
    });
  },
};
