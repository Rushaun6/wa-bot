// 🐾 PET EXTRAS: .team (roles + synergy), .bond (how close you are to each pet), .evolve (turn a maxed, bonded pet into a Prime one).
//  ROLES   every pet has a role (🛡️ guardian 🥷 thief ⚔️ fighter 💼 hustler 🧭 explorer 🍀 mystic). 2 equipped pets of the same role = +10% on that
//          role's perks, 3 = +20%, 4+ = +30%.
//  BOND    pets you keep equipped (and send on trips) grow closer: bond 0-5, each level is +8% to its perks and income.
//  EVOLVE  level 3 + bond 5 (+ 2x its price): becomes a "Prime" pet one tier higher, +30% perks and +50% income. It restarts at level 1 / bond 0.
module.exports = {
  category: '🐾 PETS',
  register(def, L) {
    const { P, db, m } = L, PT = L.pets;
    const roleTag = p => `${PT.ROLES[PT.roleOf(p)]}`;
    const syn = n => n >= 4 ? 30 : n === 3 ? 20 : n === 2 ? 10 : 0;
    const bondLine = o => { const b = PT.bondLvl(o.bxp), nx = PT.BOND_AT[b + 1]; return `bond ${b}/5${nx ? ` (${o.bxp || 0}/${nx})` : ' max'}`; };

    def('team', { usage: ['team'] }, c => {
      const u = db.user(c.sender), eq = PT.equipped(u), cnt = {};
      for (const e of eq) { const r = PT.roleOf(e.pet); cnt[r] = (cnt[r] || 0) + 1; }
      const rows = eq.map(e => `${roleTag(e.pet)} ${e.pet.emoji} *${e.pet.name}* · Lv ${e.lvl} · bond ${e.bond}/5`);
      const sy = Object.entries(cnt).filter(([, n]) => n >= 2).map(([r, n]) => `${PT.ROLES[r]} ×${n} → +${syn(n)}%`);
      const miss = Object.keys(PT.ROLES).filter(r => !cnt[r]).map(r => PT.ROLES[r]).join(' ');
      c.reply(`🐾 *team* ${eq.length}/${PT.slots(u)}\n\n${rows.join('\n') || '_nobody equipped_'}\n\n${sy.length ? 'synergy: ' + sy.join(' · ') : 'no synergy yet: equip 2+ of the same role'}${miss ? `\nmissing: ${miss}` : ''}\n_${P}bond · ${P}evolve <pet>_`);
    });

    def('bond', { usage: ['bond'] }, c => {
      const u = db.user(c.sender), list = [...u.pets].sort((a, b) => (b.bxp || 0) - (a.bxp || 0)).slice(0, 12);
      if (!list.length) return c.reply(`🐾 no pets yet. see ${P}pet shop`);
      c.reply(`🤝 *bond*\n_keep pets equipped or send them out to grow closer_\n\n${list.map(o => { const p = PT.BY_ID[o.id]; return p ? `${p.emoji} *${p.name}* ${u.equipped.includes(o.id) ? '✅' : ''}\n   ${bondLine(o)} · Lv ${o.lvl}/3` : ''; }).filter(Boolean).join('\n')}`);
    });

    def('evolve', { usage: ['evolve <pet>', 'evolve <pet> confirm'] }, c => {
      const u = db.user(c.sender), text = c.args.join(' '), confirm = /\bconfirm\b/i.test(text), q = text.replace(/\bconfirm\b/gi, '').trim();
      if (!q) return c.reply(`✨ *evolve*\n\nlevel 3 + bond 5 pet → a *Prime* pet, one tier up, +30% perks, +50% income.\ncosts 2x its price. it restarts at level 1, bond 0.\n\n${P}evolve <pet>`);
      const pet = PT.findOwned(u, q) || (PT.find(q) && PT.owned(u, PT.find(q).id) ? PT.find(q) : null);
      if (!pet) return c.reply(`🐾 you don't own "${q}". see ${P}bond`);
      const o = PT.owned(u, pet.id), i = PT.tierIdx(pet);
      if (pet.id.startsWith('fx_')) return c.reply(`${pet.emoji} *${pet.name}* is already special. hybrids and Primes can't evolve.`);
      if (pet.noUpgrade || pet.ab.some(a => a.type === 'bankmult') || i >= PT.ORDER.length - 1) return c.reply(`${pet.emoji} *${pet.name}* can't evolve any further.`);
      if (PT.isAway(u, pet.id)) return c.reply(`⏳ ${pet.emoji} *${pet.name}* is away.`);
      if ((o.lvl || 0) < 3) return c.reply(`${pet.emoji} needs *level 3* first (now ${o.lvl || 0}). ${P}pet lvl ${pet.name.toLowerCase()}`);
      if (PT.bondLvl(o.bxp) < 5) return c.reply(`${pet.emoji} needs *bond 5* (${bondLine(o)}). keep it equipped.`);
      const cost = pet.price * 2, def2 = PT.evolveDef(pet);
      if (!confirm) return c.reply(`✨ *evolve preview*\n\n${pet.emoji} *${pet.name}* → ${PT.TIERS[def2.tier].icon} *${def2.name}*\n${PT.describe(def2, 1).replace(/\n\s+/g, ' · ')}\n\n💸 cost *${m(cost)}* · restarts at level 1, bond 0\n_${P}evolve ${q} confirm_`);
      if (u.wallet < cost) return c.reply(`⚠️ you need *${m(cost)}* (you have ${m(u.wallet)}).`);
      u.wallet -= cost; (db.data.events.fusions ||= {})[def2.id] = def2;
      const was = u.equipped.includes(pet.id);
      u.pets = u.pets.filter(x => x.id !== pet.id); u.equipped = u.equipped.filter(x => x !== pet.id);
      if (!PT.owned(u, def2.id)) u.pets.push({ id: def2.id, lvl: 1, bxp: 0 });
      if (was && u.equipped.length < PT.slots(u)) u.equipped.push(def2.id);
      db.save();
      c.reply(`✨ *EVOLVED!*\n\n${pet.emoji} *${pet.name}* became ${PT.TIERS[def2.tier].icon} *${def2.name}*\n${PT.describe(def2, 1).replace(/\n\s+/g, ' · ')}\n${was ? '✅ still on your team' : `➜ ${P}equip ${def2.name}`}\n${L.wal(u)}`);
    });
  },
};
