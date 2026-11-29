// 🌆 CITY EVENTS: while you play the economy, things just happen to you. About 1 in 14 economy commands can trigger one
// (max one per 2.5 min, 30 a day). Events are built from templates with slots (who / place / thing / vehicle / animal / snack / weather),
// so there are thousands of different ones (.citylog shows how many). Amounts scale with your level and are always small enough to never ruin you.
// Easy Mode (world event) turns the bad ones off. Padlocks and guard pets stop the theft ones.
const JT = require('./jtime');
const WHO = ['a street musician', 'a tourist in a bucket hat', 'your neighbor', 'a food truck owner', 'a courier on a scooter', 'a retired boxer', 'a nervous accountant', 'a kid with a lemonade stand', 'a pigeon whisperer', 'a night-shift nurse', 'a tattooed barista', 'a drone operator', 'a stranger in a trench coat', 'an old fisherman', 'a karaoke star', 'a street chess hustler', 'a mime who will not stop', 'a taxi driver named Delroy', 'a mechanic covered in grease', 'a bus conductor', 'a bored security guard', 'a sneaker reseller', 'a preacher with a megaphone', 'a graffiti artist', 'a rooftop gardener', 'a mango vendor', 'a retired spy', 'an off-duty clown', 'a cheerful gravedigger', 'a tour guide with a flag', 'a skateboarding grandma', 'a jerk chicken griller', 'a runaway wedding band', 'a lost influencer', 'a local news reporter'];
const PLACE = ['the night market', 'Neon District 9', 'the old docks', 'the rooftop bar', 'the bus terminal', 'Spanish Plaza', 'the laundromat', 'a flooded underpass', 'the stadium parking lot', 'the pawn shop', 'the arcade on 5th', 'the ferry pier', 'a rainy bus stop', 'the car wash', 'the hotel lobby', 'the botanical garden', 'the abandoned mall', 'a late-night diner', 'the harbor crane', 'the boardwalk', 'the train depot', 'the junkyard', 'the flea market', 'a quiet alley', 'the casino carpark', 'the radio tower', 'the cemetery gate', 'the fish market', 'the university steps', 'a gas station at 3am', 'the rum bar', 'the highway overpass', 'the clock tower square', 'a tiny cinema', 'the tram line', 'the old bridge', 'the roller rink', 'a back-street barbershop', 'the airport shuttle lane', 'the lighthouse'];
const THING = ['a gold-plated spoon', 'a mystery envelope', 'a suspicious briefcase', 'a vintage watch', 'a box of unmarked cassettes', 'a lottery ticket', 'a bag of old coins', 'a cracked phone full of photos', 'a signed concert poster', 'a leather jacket', 'a jar of cash tips', 'a rare vinyl record', 'a velvet pouch', 'a jade bracelet', 'a toolbox of strange tools', 'a coupon book', 'a trophy with no name', 'an engraved lighter', 'a sealed crate', 'a pair of limited sneakers', 'a map with a red X', 'a saxophone case', 'a pocket telescope', 'a battered guitar', 'a pile of casino chips', 'a stack of parking tickets', 'a gift basket', 'a silver ring', 'a camera with film', 'a radio that only plays jazz', 'a lucky horseshoe', 'a suitcase of fake mustaches', 'a drone with a dead battery', 'a tiny cactus in a gold pot', 'a crown made of bottle caps'];
const VEH = ['taxi', 'scooter', 'food truck', 'ice-cream van', 'tuk-tuk', 'bicycle', 'delivery van', 'tram', 'pickup truck', 'limo', 'moped', 'forklift', 'tour bus', 'golf cart', 'jet ski', 'tractor', 'street sweeper', 'ferry', 'monster truck', 'rickshaw', 'vintage convertible', 'garbage truck', 'helicopter', 'hearse', 'ambulance'];
const ANIMAL = ['goat', 'stray dog', 'pelican', 'crab', 'pigeon', 'mongoose', 'raccoon', 'parrot', 'iguana', 'seagull', 'cat', 'donkey', 'peacock', 'rooster', 'monkey', 'pig', 'rat', 'owl', 'duck', 'turtle', 'bat', 'goose', 'stingray', 'horse', 'ferret'];
const SNACK = ['patty', 'bulla', 'jerk chicken', 'festival', 'mango', 'coconut water', 'bammy', 'plantain chips', 'ackee and saltfish', 'sugar cane', 'grater cake', 'jelly coconut', 'soursop juice', 'roast corn', 'pepper shrimp', 'fried dumpling', 'gizzada', 'banana bread', 'sno-cone', 'cold ginger beer'];
const WX = ['heavy rain', 'a heatwave', 'a blackout', 'thick fog', 'a hurricane warning', 'a power cut', 'a sudden storm', 'thick smog', 'a double rainbow', 'a dust cloud'];
const POOL = { who: WHO, place: PLACE, thing: THING, veh: VEH, animal: ANIMAL, snack: SNACK, wx: WX };

// [tier c/u/r/l, effects, text]
// effects: ['gain',pct] ['lose',pct,theft] ['xp',n] ['crate',x] ['luck',x,mins] ['cash',x,mins] ['robreset'] ['robcd',mins] ['item',id,n] ['padlock',mins] ['bond',n] ['pet',up]
const T = [
  // ---- common: small wins
  ['c', [['gain', .003]], '{who} dropped a wallet at {place}. you handed it back and got a tip'],
  ['c', [['gain', .003]], 'you found {thing} wedged under a {veh} at {place} and flipped it'],
  ['c', [['gain', .004]], 'you sold {snack} to {who} at {place} for way too much'],
  ['c', [['gain', .002], ['xp', 10]], 'you helped {who} push a stuck {veh}. cash and a story'],
  ['c', [['gain', .003]], 'a {animal} led you to {thing} behind {place}'],
  ['c', [['gain', .004]], '{who} lost a bet to you at {place}'],
  ['c', [['gain', .003]], 'you busked next to {who} during {wx}. the tips rolled in'],
  ['c', [['gain', .0025], ['xp', 8]], 'you babysat a {animal} for {who} at {place}'],
  ['c', [['xp', 25]], 'you got stuck in {wx} at {place} and met {who}. you learned a lot'],
  ['c', [['xp', 20]], '{who} taught you a card trick at {place}'],
  ['c', [['gain', .003]], 'someone paid you to guard their {veh} during {wx}'],
  ['c', [['gain', .0035]], 'you won a {snack} eating contest at {place}'],
  ['c', [['gain', .003]], '{who} tipped you for a perfect {snack} order'],
  ['c', [['gain', .003]], 'you returned {thing} to {who} at {place}'],
  // ---- common: flavor
  ['c', [], 'a {animal} stole a {snack} right out of the hand of {who} at {place}. nothing else happened'],
  ['c', [], '{wx} rolled over {place}. you waited it out with {snack}'],
  ['c', [], '{who} stared at you for a full minute at {place} and walked off'],
  ['c', [], 'a {veh} honked at you for no reason near {place}'],
  ['c', [], 'you saw a {animal} riding a {veh} past {place}. you told nobody'],
  ['c', [], 'someone is selling {thing} at {place}. you did not buy it'],
  // ---- common: small losses
  ['c', [['lose', .002, true]], '{who} bumped into you at {place}. your wallet got lighter'],
  ['c', [['lose', .002, true]], 'a {animal} snatched cash from your pocket at {place}'],
  ['c', [['lose', .0025, false]], 'you got a parking ticket for a {veh} that was not yours'],
  ['c', [['lose', .002, false]], 'you overpaid for {snack} during {wx}'],
  ['c', [['lose', .003, false]], 'you bought {thing} from {who}. it was fake'],
  ['c', [['lose', .002, true]], 'a pickpocket dressed as {who} got you at {place}'],
  ['c', [['lose', .0025, false]], 'you slipped on a {snack} wrapper at {place} and paid for the damage'],
  // ---- uncommon: good
  ['u', [['gain', .008]], '{who} hired you for one night at {place}. big tip'],
  ['u', [['gain', .007], ['xp', 30]], 'you sold {thing} to a collector at {place}'],
  ['u', [['crate', 1]], 'a {veh} dropped a crate near {place}. the label says: to you'],
  ['u', [['luck', 1.3, 15]], 'you caught a {animal} in {wx} at {place}. everyone says it is lucky'],
  ['u', [['cash', 1.3, 15]], '{who} gave you a business tip at {place}. 15 min of better pay'],
  ['u', [['robreset']], '{who} dared you at {place}. adrenaline: rob cooldown cleared'],
  ['u', [['bond', 8]], 'your pets loved {place} today. they got closer'],
  ['u', [['xp', 60]], 'you spent the day at {place} learning from {who}'],
  ['u', [['item', 'picklock', 1]], '{who} slipped you a picklock at {place} and winked'],
  ['u', [['padlock', 30]], '{who} gave you a spare padlock at {place}. 30 min of protection'],
  // ---- uncommon: bad
  ['u', [['lose', .006, true]], 'you got mugged near {place} during {wx}'],
  ['u', [['lose', .005, false]], 'the {veh} you borrowed got totaled at {place}'],
  ['u', [['robcd', 10]], 'the cops spotted you near {place}. lay low for 10 min'],
  ['u', [['lose', .005, false]], 'you lost a bet to {who} at {place}'],
  // ---- rare
  ['r', [['gain', .025], ['xp', 80]], 'you found {thing} at {place}. a collector paid a fortune'],
  ['r', [['crate', 3]], '{who} left you a huge crate at {place}'],
  ['r', [['luck', 1.6, 20]], 'a double rainbow over {place}. luck is on your side'],
  ['r', [['cash', 1.6, 20]], '{who} introduced you to an investor at {place}'],
  ['r', [['pet']], 'a {animal} followed you home from {place}. it stayed'],
  ['r', [['item', 'padlock', 2]], '{who} gave you two padlocks at {place}. no questions'],
  ['r', [['lose', .015, true]], 'a crew jumped you at {place}. they took a lot'],
  ['r', [['lose', .012, false]], 'an inspector found you at {place}. fines, fines, fines'],
  // ---- legendary
  ['l', [['gain', .06], ['crate', 3], ['xp', 200]], 'you won the underground lottery at {place}'],
  ['l', [['luck', 2, 30], ['cash', 1.5, 30]], 'a stranger blessed you at {place}. 30 min of double luck and better pay'],
  ['l', [['pet', true]], '{who} gifted you a special pet at {place}'],
  ['l', [['gain', .05], ['xp', 150]], 'a billionaire mistook you for someone important at {place}'],
];
const comboOf = t => [...new Set(t[2].match(/\{(\w+)\}/g) || [])].reduce((n, s) => n * POOL[s.slice(1, -1)].length, 1);
const TOTAL = T.reduce((n, t) => n + comboOf(t), 0);
const bad = t => t[1].some(f => f[0] === 'lose' || f[0] === 'robcd');
const fill = text => { const pick = {}; return text.replace(/\{(\w+)\}/g, (_, k) => (pick[k] ||= POOL[k][Math.floor(Math.random() * POOL[k].length)])); };

module.exports = {
  category: '🌆 CITY',
  _t: { T, TOTAL, POOL, comboOf },
  register(def, L) {
    const { P, db, m, rnd } = L, PT = L.pets, IT = L.items;
    const CATS = new Set(['💰 ECONOMY', '🎲 GAMBLING', '🐾 PETS', '🎮 MINIGAMES', '📦 CRATES', '🧭 ADVENTURE']);
    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

    function apply(u, f, lv, now) {
      const cap = Math.round(2000 * Math.pow(lv, 2.1)), k = f[0];
      if (k === 'gain') { const a = Math.floor(clamp(Math.max(0, u.wallet + u.bank) * f[1], 300 + lv * 60, cap)); u.wallet += a; return `💵 +${m(a)}`; }
      if (k === 'lose') {
        if (f[2]) { if (u.padlock > now) return '🔒 your padlock stopped it'; if (rnd(1, 100) <= PT.guardChance(u)) return '🛡️ your guard pet scared them off'; }
        if (u.wallet < 200) return 'luckily your pockets were empty';
        const a = Math.floor(Math.min(u.wallet * 0.5, clamp(u.wallet * f[1], 50, cap * 0.4))); u.wallet -= a; return `💸 -${m(a)}`;
      }
      if (k === 'xp') { if (!u.jr || !u.jr.path) return ''; const a = Math.round(f[1] * (1 + lv / 10)); u.jr.xp += a; return `📘 +${a} xp`; }
      if (k === 'crate') { if (!L.crates) return ''; L.crates.add(u, Math.round(15000 * Math.pow(lv, 1.8) * f[1]), f[1] > 2 ? 2 : 1); return '📦 a crate'; }
      if (k === 'luck' || k === 'cash') { const cur = u.ab && u.ab[k]; if (cur && cur.until > now && cur.x >= f[1]) return ''; (u.ab ||= {})[k] = { x: f[1], until: now + f[2] * 60000 }; return `${k === 'luck' ? '🍀' : '💰'} ${f[1]}x ${k} for ${f[2]} min`; }
      if (k === 'robreset') { if (!(u.robCd > now)) return ''; u.robCd = 0; return '🥷 rob cooldown cleared'; }
      if (k === 'robcd') { u.robCd = Math.max(u.robCd || 0, now + f[1] * 60000); return `🚔 rob cooldown +${f[1]} min`; }
      if (k === 'item') { IT.add(u, f[1], f[2]); const it = IT.BY_ID[f[1]]; return `${it.emoji} ${f[2]}× ${it.name}`; }
      if (k === 'padlock') { if (u.padlock > now) return ''; u.padlock = now + f[1] * 60000; return `🔒 padlock for ${f[1]} min`; }
      if (k === 'bond') { const e = PT.equipped(u); if (!e.length) return ''; const p = e[rnd(0, e.length - 1)]; PT.addBond(u, p.pet.id, f[1]); return `🐾 ${p.pet.emoji} bond +${f[1]}`; }
      if (k === 'pet') {
        const ti = clamp(Math.floor(lv / 8) + (f[1] ? 1 : 0), 0, 5), pool = PT.PETS.filter(p => !p.earned && p.tier === PT.ORDER[ti] && !PT.owned(u, p.id));
        if (!pool.length) return ''; const p = pool[rnd(0, pool.length - 1)]; u.pets.push({ id: p.id, lvl: 0 }); if (u.equipped.length < PT.slots(u)) u.equipped.push(p.id); return `${p.emoji} a new pet: *${p.name}*`;
      }
      return '';
    }
    function fire(u, easy, forceTier) {
      const now = Date.now(), lv = (u.jr && u.jr.lv) || 1, r = Math.random(), tier = forceTier || (r < 0.6 ? 'c' : r < 0.86 ? 'u' : r < 0.97 ? 'r' : 'l');
      let pool = T.filter(t => t[0] === tier); if (easy) pool = pool.filter(t => !bad(t)); if (!pool.length) pool = T.filter(t => !bad(t));
      let t = pool[rnd(0, pool.length - 1)];
      if (!easy && u.wallet < 200 && bad(t)) t = pool.find(x => !bad(x)) || t; // nobody gets robbed when they have nothing
      const lines = t[1].map(f => apply(u, f, lv, now)).filter(Boolean);
      return `🌆 ${fill(t[2])}${lines.length ? '\n' + lines.join(' · ') : ''}`;
    }

    (L.state.cmdHooks ||= []).push(({ cat, sender, reply }) => {
      if (!CATS.has(cat)) return;
      const u = db.data.users[sender]; if (!u || !u.played) return;
      const now = Date.now(), c = (u.chaos ||= { n: 0, last: [], day: '', today: 0, at: 0 }), day = JT.dayKey(now);
      if (c.day !== day) { c.day = day; c.today = 0; }
      if (now - c.at < 150000 || c.today >= 30) return;
      const easy = L.abOf(null, 'easy', 0) > 0;
      if (Math.random() > (easy ? 0.1 : 0.07)) return;
      c.at = now; c.today++; c.n++;
      const out = fire(u, easy); c.last.push(out.split('\n')[0].slice(2, 160)); if (c.last.length > 5) c.last.shift();
      db.save(); reply(out).catch(() => {});
    });
    module.exports._t.fire = fire;

    def('citylog', { usage: ['citylog'] }, c => {
      const u = db.user(c.sender), ch = u.chaos || { n: 0, last: [] };
      c.reply(`🌆 *city log*\n\nthings that happened to you: *${ch.n}*\n${ch.last.length ? ch.last.map(x => '• ' + x).join('\n') : '_nothing yet. keep playing._'}\n\n_${TOTAL.toLocaleString('en-US')} possible events. padlocks and guard pets stop the theft ones._`);
    });
  },
};
