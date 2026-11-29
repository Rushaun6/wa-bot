// 🎱 THE ORACLE: .8ball understands roulette questions ("will .gamble red hit?"). It rolls the next wheel spin, tells you what it saw
// (right 70% of the time) and that spin is locked in for your next roulette bet of $25,000 or less. Once per day per player, so it
// can't be farmed. Everything else is a normal 8ball.
module.exports = {
  category: '🎉 FUN',
  register(def, L) {
    const { db, rnd } = L, JT = require('./jtime');
    const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]), CAP = 25000, TTL = 10 * 60000;
    const YES = ['✅ the wheel likes it.', '✅ all signs point there.', '✅ yes. i can see it landing.', '✅ it is written.'];
    const NO = ['❌ the wheel hates it.', '❌ i see a different colour.', '❌ not this one.', '❌ the ball says no.'];
    const wins = (pick, n) => pick === 'green' ? n === 0 : pick === 'even' ? n !== 0 && n % 2 === 0 : pick === 'odd' ? n % 2 === 1 : (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black') === pick;
    L.oracle = (c, q) => {
      q = String(q).toLowerCase();
      const words = q.match(/\b(red|black|green|even|odd)\b/g);
      if (!words || !/(gamble|roulette|spin|wheel|bet)/.test(q)) return null;
      const u = db.user(c.sender), today = JT.dayKey(Date.now());
      if (u.prophDay === today) return null; // already used today: plain 8ball
      const pick = words[words.length - 1], n = rnd(0, 36), truth = rnd(1, 100) <= 70, yes = wins(pick, n) === truth;
      u.prophecy = { n, until: Date.now() + TTL }; u.prophDay = today; db.save();
      const line = (yes ? YES : NO)[rnd(0, 3)];
      return `${line}\n🔮 _it is ${truth ? 'sure' : 'foggy'}. valid for your next roulette bet up to $25,000 (10 min). once a day._`;
    };
    // used by roulette in cmd-gambling.js: returns the locked-in number or undefined
    L.prophecyTake = (u, amt) => {
      const p = u.prophecy; if (!p) return undefined;
      if (Date.now() > p.until) { u.prophecy = null; return undefined; }
      if (amt > CAP) return undefined;
      u.prophecy = null; return p.n;
    };
  },
};
