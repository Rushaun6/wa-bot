// .menu / .help: compact menu built from the command registry, so new commands show up by themselves.
// First registration wins, and this file loads before cmd-general.js, so it replaces the old .menu automatically.
module.exports = {
  category: '🧭 GENERAL',
  register(def, L) {
    const { P, BOT, registry } = L;
    const GROUPS = [
      ['journey', '🧭', ['🧭 JOURNEY']],
      ['money', '💸', ['💰 ECONOMY', '📈 TRADING', '🗣️ RUMORS', '📦 CRATES']],
      ['games', '🎲', ['🎲 GAMBLING', '🎮 MINIGAMES', '🐉 RAIDS']],
      ['pets', '🐾', ['🐾 PETS', '🧭 ADVENTURE']],
      ['fun', '🎉', ['🎉 FUN', '💞 ACTIONS', '🌍 EVENTS']],
      ['media', '🎬', ['🎬 MEDIA', '🛠️ MEDIA TOOLS', '📥 DOWNLOADER', '🎵 MUSIC']],
      ['group', '🛡️', ['🛡️ GROUP ADMIN', '🛡️ GROUP TOOLS', '🛡️ GROUP PROTECTION', '👥 GROUP TOOLS', '💤 INACTIVE', '💬 TEXT LB', '🤖 BOT SWITCH']],
      ['admin', '👑', ['👑 OWNER', '💥 ADMIN ABUSE', '🛟 DATABASE', '📣 PROMO', '👥 MEMBERS']],
    ];
    const known = new Set(GROUPS.flatMap(g => g[2]));
    const DESC = {
      wallet: 'cash, bank, net worth', daily: 'claim your daily (resets midnight Jamaica)', work: 'earn a little every 30 min', beg: 'ask strangers, sometimes works',
      bank: 'see your bank', deposit: 'move cash to the bank (safe from robbers)', withdraw: 'take cash out', rob: 'steal from someone\'s wallet', pay: 'send money (they need $45k+)',
      lb: 'richest players', picklock: 'break someone\'s padlock (50%)', autopadlock: 'auto re-lock for 12h ($50M)', gift: 'send a pet/item/potion (+10% fee)', bankheist: 'rob a BANK, tiny odds, once a day',
      bm: 'borrow money, 6h to repay or the mafia comes', repay: 'pay your loan back', potions: 'potion shop', buypotion: 'buy a potion', drink: 'drink a good potion',
      shop: 'the shop', buy: 'buy an item', inventory: 'your bag', use: 'use an item', sell: 'sell an item (50%)', open: 'open a crate (admins: open the group for a time)', profile: 'your card',
      trade: 'swap items/pets/money, both confirm',
      gamble: 'coin flip or roulette', flip: 'coin flip', dice: 'beat the bot\'s roll', slots: '3 reels', slot2: 'lucky slots, small wins often', slot3: 'high roller, $50k+', slot4: 'hard mode, huge payouts', slot5: '5 reels, wilds & scatters',
      duel: 'bet against a player', accept: 'accept a duel', decline: 'decline a duel', anilb: 'biggest losers',
      pet: 'pet shop, buy, level, info', petshop: 'the pet shop', ownedpet: 'your pets', equip: 'put a pet to work', unequip: 'bench a pet', equipbest: 'auto-pick your best', rebirth: 'reset for more slots', robpet: 'try to steal a pet',
      noti: 'pet shop alerts', battle: 'pet vs pet', wild: 'fight a wild pet', exp: 'send pets on expeditions', fuse: 'merge two pets',
      crates: 'your pet-made crates', opencrate: 'open them', market: 'trading prices', tbuy: 'buy a coin/stock', tsell: 'sell it', pf: 'your portfolio', chart: 'candlestick chart', tnews: 'market news', rumor: 'DM only: nudge a price (risky)',
      raid: 'world boss fight', event: 'what\'s happening in the world', boosts: 'your active boosts',
      menu: 'this', start: 'pick story or free path', journey: 'your level, xp and current chapter', help: 'what a command does: .help <cmd>', ping: 'is it alive', owner: 'who runs this', update: 'what\'s new', vv: 'reopen a view-once',
      sticker: 'image/video to sticker', audio: 'video to mp3', s: 'sound sticker from a video', ms: 'sound sticker from audio + picture', dl: 'download a tiktok/insta/pinterest link', autodl: 'auto-download links in this chat', song: 'search music',
      statuskick: 'on: members who post a group status get kicked + blacklisted (admins exempt)', linkkick: 'on: links get deleted and the poster kicked (admins exempt)', groupstatus: 'on: group status posts get deleted (admins exempt)',
      antilink: 'delete links from non-admins', intro: 'on: greet new members and ask for pic/name/age', inactive: 'kick members silent for a set time (.inactive 7d)', textlb: 'who chats most', close: 'close the group (optional timer)',
      economy: 'turn the economy on/off here', bot: 'turn the bot on/off here', warn: '3 warnings = removed', kick: 'remove someone', promote: 'make admin', demote: 'remove admin', tagall: 'mention everyone', hidetag: 'silent mention',
      ab: 'admin abuse: free stuff / events for the group', ds: 'delete group statuses the bot saw',
    };
    const base = u => String(u).trim().split(/\s+/)[0];
    const groupOf = cat => (GROUPS.find(g => g[2].includes(cat)) || ['more'])[0];
    const namesIn = key => {
      const out = [];
      for (const [cat, list] of Object.entries(registry.menu)) {
        if (groupOf(cat) !== key && !(key === 'more' && !known.has(cat))) continue;
        for (const u of list) { const n = base(u); if (!out.includes(n)) out.push(n); }
      }
      return out;
    };

    def('menu', { usage: 'menu' }, c => {
      const a = (c.args[0] || '').toLowerCase(), admin = c.isBotAdmin;
      if (!a) {
        const rows = GROUPS.filter(g => g[0] !== 'admin' || admin).map(g => `${g[1]} *${g[0]}*  ·  ${namesIn(g[0]).length}`);
        const more = namesIn('more').length ? [`✨ *more*  ·  ${namesIn('more').length}`] : [];
        return c.reply(`☁️ *${BOT.toLowerCase()}*\n\n${[...rows, ...more].join('\n')}\n\n_open one:_ ${P}menu money\n_what does X do:_ ${P}help <command>`);
      }
      const g = GROUPS.find(x => x[0].startsWith(a)) || (a === 'more' ? ['more', '✨'] : null);
      if (!g) return c.reply(`no shelf called "${a}". try ${P}menu`);
      if (g[0] === 'admin' && !admin) return c.reply('🔒 owner & bot admins only');
      const lines = namesIn(g[0]).map(n => `${P}${n}${DESC[n] ? ' · _' + DESC[n] + '_' : ''}`);
      c.reply(`${g[1]} *${g[0]}*\n\n${lines.join('\n')}\n\n_${P}help <command> for usage_`);
    });

    def('help', { usage: 'help <command>' }, c => {
      const q = (c.args[0] || '').toLowerCase().replace(/^[.!#/]/, '');
      if (!q) return c.reply(`☁️ *how this works*\n\n${P}daily and ${P}work get you started\n${P}shop and ${P}pet shop are where it goes\n${P}menu shows every shelf\n${P}help <command> explains one\n\nthe bot only runs in a group after an admin sends ${P}bot on`);
      const cmd = registry.cmds[q];
      if (!cmd) return c.reply(`never heard of ${P}${q}. try ${P}menu`);
      const alias = Object.keys(registry.cmds).filter(k => registry.cmds[k].fn === cmd.fn && k !== q);
      const use = (registry.menu[cmd.cat] || []).filter(u => { const b = base(u); return b === q || alias.includes(b); });
      const main = Object.keys(registry.cmds).find(k => registry.cmds[k].fn === cmd.fn) || q;
      const d = DESC[q] || DESC[main] || DESC[alias.find(x => DESC[x])] || '';
      const tags = [cmd.g && 'group only', cmd.o && 'owner', cmd.ba && 'admins', cmd.a && 'group admins'].filter(Boolean).join(', ');
      c.reply(`*${P}${q}*${d ? '\n' + d : ''}\n\n${use.length ? use.map(u => P + u).join('\n') : P + q}${alias.length ? `\n\n_also:_ ${alias.map(x => P + x).join(' ')}` : ''}${tags ? `\n_${tags}_` : ''}`);
    });
  },
};
