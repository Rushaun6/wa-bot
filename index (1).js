const fs = require('fs'), path = require('path'), http = require('http');
const baileys = require('@whiskeysockets/baileys');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers, fetchLatestBaileysVersion, makeCacheableSignalKeyStore } = baileys;
const pino = require('pino');
const db = require('./db');
const { P, BOT, OWNERS, num, nj, aliases, esc, getMeta, resolveNum, registry, loadCommands, metaCache, state: botState, ECON, pets: PT, abOf } = require('./lib');

const logger = pino({ level: process.env.LOG_LEVEL || 'warn' });
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const AUTH = path.join(DATA, 'auth');
const PORT = process.env.PORT || 3000;
const ecoNotice = new Map(); // so the "economy is off" notice isn't spammed
const ALERT = (process.env.ALERT_NUMBER || OWNERS[0] || '').replace(/\D/g, ''); // who receives caught links
const LINK_RE = /(https?:\/\/|chat\.whatsapp\.com\/|www\.)\S+/gi;

// WhatsApp group status posts have no text, so they get their own check. These field names are a best guess:
// start the bot with STATUS_DEBUG=1, post a group status, and the log shows the real key if this needs changing.
// Baileys 6.7.18 doesn't know the group status type: it arrives as an empty message holding only messageContextInfo, so that counts as a status too.
const isStatusMsg = m => !!(m.groupStatusMessage || m.groupStatusMessageV2 || m.groupStatusMentionMessage || m.statusMentionMessage || m.statusAddYours) || (Object.keys(m).length === 1 && !!m.messageContextInfo);

// ---------- audit: records every balance change a command causes ----------
const AUDIT_MIN = Number(process.env.AUDIT_MIN || 100000); // changes this big (up or down) go in the audit log
const LOSS_CATS = new Set(['🎲 GAMBLING', '🎮 MINIGAMES']); // losses here (and from .rob) count toward .anilb
const snapBal = () => { const s = {}; for (const n in db.data.users) { const u = db.data.users[n]; s[n] = (u.wallet || 0) + (u.bank || 0); } return s; };
function trackChanges(before, cat, cmd) {
  let any = false; const refunds = [];
  for (const n in before) {
    const u = db.data.users[n]; if (!u) continue;
    const tot = (u.wallet || 0) + (u.bank || 0), d = tot - before[n];
    if (!d) continue;
    any = true;
    if (d < 0 && (LOSS_CATS.has(cat) || cmd === 'rob')) u.lost = (u.lost || 0) - d;
    const lk = d < 0 && LOSS_CATS.has(cat) && cmd !== 'accept' ? Math.min(20, PT.luck(u) + Math.round((abOf(u, 'luck') - 1) * 10)) : 0; // LUCK: a chance to get the whole loss back (not for duels: that money came from another player)
    const saved = lk > 0 && Math.random() * 100 < lk;
    if (saved) { const back = -d; u.wallet += back; u.lost = Math.max(0, (u.lost || 0) - back); refunds.push({ n, text: `🍀 *LUCKY SAVE!*\n\n@${n} got the whole *$${back.toLocaleString('en-US')}* back (${lk} luck)` }); }
    const cb = d < 0 && !saved && LOSS_CATS.has(cat) ? PT.ab(u, 'cashback') : 0; // lucky pets refund part of a gambling loss
    if (cb > 0) { const back = Math.floor(-d * cb / 100); if (back > 0) { u.wallet += back; u.lost = Math.max(0, (u.lost || 0) - back); refunds.push({ n, text: `🍀 *LUCKY PET CASHBACK*\n\n@${n} got *+$${back.toLocaleString('en-US')}* back (${cb}% of the loss)` }); } }
    const jx = d > 0 && LOSS_CATS.has(cat) ? abOf(u, 'jackpot', 1) : 1; // JACKPOT HOUR admin abuse: wins pay extra
    if (jx > 1) { const extra = Math.floor(d * (jx - 1)); if (extra > 0) { u.wallet += extra; refunds.push({ n, text: `🎰 *JACKPOT HOUR* (${jx}x)\n\n@${n} won an extra *+$${extra.toLocaleString('en-US')}*!` }); } }
    if (Math.abs(d) >= AUDIT_MIN) { (u.audit ||= []).push({ t: Date.now(), cmd, d, bal: tot }); if (u.audit.length > 25) u.audit.shift(); }
  }
  if (any) db.save();
  return refunds;
}

loadCommands(__dirname);

// ---------- message handling ----------
const seen = new Set();
// The bot works in a group only after a group admin sends ".bot on" (default OFF). Private chats always work.
const botOn = chat => db.data.groups[chat]?.bot === true;
const BOT_SWITCH = { test: t => { t = String(t || '').trim().toLowerCase(); const w = P.toLowerCase() + 'bot'; return t === w || t.startsWith(w + ' ') || t.startsWith(w + '\n'); } }; // ".bot", ".bot on" ...
async function onMessage(sock, upsert) {
  if (upsert.type !== 'notify') return;
  for (const msg of upsert.messages) {
    try { await handle(sock, msg); } catch (e) { console.error('handler error:', e?.message || e); }
  }
}
async function handle(sock, msg) {
  if (!msg.message || msg.key.remoteJid === 'status@broadcast') return;
  const ts = Number(msg.messageTimestamp?.low ?? msg.messageTimestamp) || 0;
  if (ts && Date.now() / 1000 - ts > 45) return;
  if (seen.has(msg.key.id)) return; seen.add(msg.key.id); if (seen.size > 2000) seen.delete(seen.values().next().value);

  let m = msg.message; m = m.ephemeralMessage?.message || m; m = m.viewOnceMessage?.message || m;
  const text = (m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '').trim();
  if (process.env.STATUS_DEBUG && msg.key.remoteJid.endsWith('@g.us') && !text) console.log('STATUS_DEBUG message keys:', Object.keys(m));
  { // .inactive: remember when each member last sent ANYTHING (text, photo, voice note, sticker...) in groups that have it on (cmd-inactive.js)
    const rj = msg.key.remoteJid, gi = rj.endsWith('@g.us') && !msg.key.fromMe ? db.data.groups[rj]?.inact : null;
    if (gi?.on && botOn(rj) && !(m.protocolMessage || m.reactionMessage || m.senderKeyDistributionMessage)) {
      const sj = nj(msg.key.participant || msg.participant || '');
      if (sj) getMeta(sock, rj).then(meta => { (db.group(rj).act ||= {})[resolveNum(meta, sj)] = Date.now(); db.save(); }).catch(() => {});
    }
  }
  if (!text && !isStatusMsg(m)) return;
  const chat = msg.key.remoteJid, isGroup = chat.endsWith('@g.us'), fromMe = !!msg.key.fromMe;
  if (isGroup && !botOn(chat) && !BOT_SWITCH.test(text)) return; // the bot is OFF in this group (".bot on" by a group admin turns it on): it only hears ".bot ..."
  if (isGroup && isStatusMsg(m)) { const g = db.group(chat); (g.statusKeys ||= []).push({ id: msg.key.id, p: msg.key.participant || msg.participant, me: fromMe }); if (g.statusKeys.length > 300) g.statusKeys.shift(); db.save(); } // remember group statuses so .ds (cmd-ds.js) can delete them
  const ownNum = num(sock.user?.id), ownLid = num(sock.user?.lid);
  const senderJid = fromMe ? nj(sock.user.id) : nj(isGroup ? (msg.key.participant || msg.participant) : chat);
  const isCmd = text.startsWith(P);
  const needMeta = isGroup && (isCmd || db.group(chat).antilink || db.group(chat).autodelStatus || db.group(chat).kickStatus || db.group(chat).kickLink || db.group(chat).textlb || (/^\d{1,2}$/.test(text) && botState.hasPick?.(chat)));
  const meta = needMeta ? await getMeta(sock, chat) : null;
  const sender = fromMe ? ownNum : resolveNum(meta, senderJid);
  if (!sender) return;
  const isOwner = fromMe || sender === ownNum || (ownLid && sender === ownLid) || OWNERS.includes(sender) || db.data.owners.includes(sender);
  const isBotAdmin = isOwner || db.data.admins.includes(sender);
  const reply = (t, mentions = []) => sock.sendMessage(chat, { text: t, mentions }, { quoted: msg });
  if (!fromMe && msg.pushName) db.user(sender, msg.pushName);

  const me = meta?.participants?.find(p => aliases(p).some(a => [nj(sock.user.id), nj(sock.user.lid || '')].includes(a)));
  const botIsAdmin = !!me?.admin;
  const isGroupAdmin = isOwner || !!meta?.participants?.find(p => aliases(p).includes(senderJid))?.admin;

  if (isGroup && !isCmd && !fromMe && text && !isStatusMsg(m) && !db.data.banned.includes(sender)) // per-message hooks (.textlb counts texts in cmd-textlb.js)
    for (const h of botState.msgHooks || []) Promise.resolve().then(() => h({ sock, chat, meta, sender, senderJid, text, botIsAdmin })).catch(e => console.error('msg hook failed:', e?.message || e));
  // antilink: send the link to the owner, then delete the message
  if (!isCmd) {
    // a plain number ("2") answers a menu such as the .song results; cmd-song.js sets botState.onNumberReply
    if (/^\d{1,2}$/.test(text) && botState.onNumberReply && (isOwner || !db.data.banned.includes(sender)) &&
        await botState.onNumberReply({ sock, msg, chat, sender, senderJid, isGroup, text, reply }).catch(() => false)) return;
    // .statuskick on: anyone (except group admins and bot admins) who posts a group status is deleted, kicked and blacklisted
    if (isGroup && !fromMe && db.group(chat).kickStatus && botIsAdmin && !isGroupAdmin && !isBotAdmin && isStatusMsg(m)) {
      await sock.sendMessage(chat, { delete: msg.key }).catch(() => {});
      await sock.groupParticipantsUpdate(chat, [senderJid], 'remove').catch(e => console.error('status kick failed:', e?.message || e));
      const bl = (db.data.events.blacklist ||= []); if (!bl.includes(sender)) { bl.push(sender); db.save(); }
      if (ALERT) sock.sendMessage(ALERT + '@s.whatsapp.net', { text: `🚫 Kicked and blacklisted +${sender} from ${meta?.subject || 'a group'} for posting a group status.\nWrong person? Send ${P}unbl ${sender}` }).catch(() => {});
      return;
    }
    // .groupstatus on: delete group status posts from members (group admins exempt)
    if (isGroup && !fromMe && db.group(chat).autodelStatus && botIsAdmin && !isGroupAdmin && isStatusMsg(m)) {
      await sock.sendMessage(chat, { delete: msg.key }).catch(() => {});
      return;
    }
    const found = isGroup && (db.group(chat).antilink || db.group(chat).kickLink) && !isGroupAdmin && botIsAdmin ? text.match(LINK_RE) : null;
    if (found) {
      if (ALERT) { // DM the owner just the deleted link(s), nothing else
        await sock.sendMessage(ALERT + '@s.whatsapp.net', { text: [...new Set(found)].join('\n') }).catch(e => console.error('link forward failed:', e?.message || e));
      }
      await sock.sendMessage(chat, { delete: msg.key }).catch(() => {});
      if (db.group(chat).kickLink && !isBotAdmin) { // .linkkick on: whoever posts a link is also kicked
        await sock.groupParticipantsUpdate(chat, [senderJid], 'remove').catch(e => console.error('link kick failed:', e?.message || e));
        if (ALERT) sock.sendMessage(ALERT + '@s.whatsapp.net', { text: `🚫 Kicked +${sender} from ${meta?.subject || 'a group'} for posting a link.\nBlacklist them: ${P}bl ${sender}` }).catch(() => {});
        return;
      }
      await reply(`🚫 *ANTILINK*\n\n@${sender} links are not allowed here.`, [senderJid]);
    }
    if (!found && !db.data.banned.includes(sender)) // link hooks (cmd-autodl.js): TikTok / Instagram / Pinterest links, in groups AND private chats
      for (const h of botState.linkHooks || []) Promise.resolve().then(() => h({ sock, msg, chat, isGroup, sender, fromMe, text })).catch(e => console.error('link hook failed:', e?.message || e));
    return;
  }
  if (!isOwner && db.data.banned.includes(sender)) return;

  const parts = text.slice(P.length).trim().split(/\s+/);
  const cmd = parts.shift().toLowerCase(), args = parts;
  // ".promote <group-link>" runs the group-promo command; ".promote @user" stays the normal admin promote
  const isLink = cmd === 'promote' && /chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(args.join(' '));
  const c0 = (isLink && registry.cmds.promolink) || registry.cmds[cmd]; if (!c0) return;
  { // .disable: switched off everywhere (db.group('__bot')) or in this group. Owners can still use it.
    const off = (db.data.groups.__bot?.disabled || []).includes(cmd) || (isGroup && (db.data.groups[chat]?.disabled || []).includes(cmd));
    if (off && !isOwner) {
      const key = chat + ':' + cmd;
      if (Date.now() > (ecoNotice.get(key) || 0)) { ecoNotice.set(key, Date.now() + 20000); await reply(`🚫 *${P}${cmd}* is disabled right now.`); }
      return;
    }
  }
  if (isGroup && ECON.has(c0.cat) && db.data.groups[chat]?.economy !== true) { // economy switched off here (.economy off)
    if (Date.now() > (ecoNotice.get(chat) || 0)) { ecoNotice.set(chat, Date.now() + 30000); await reply('💤 *ECONOMY OFF*\n\nThe economy is turned off in this group.\nGroup admins can turn it on with *' + P + 'economy on*'); }
    return;
  }
  { const pu = db.user(sender); pu.played = true; pu.seen = Date.now(); if (isGroup) pu.lastGroup = chat; } // real players + where pigeons should hunt

  const ci = m.extendedTextMessage?.contextInfo;
  const target = () => {
    const jid = ci?.mentionedJid?.[0] || ci?.participant; if (!jid) return null;
    return { jid, n: resolveNum(meta, jid) };
  };
  if (c0.g && !isGroup) return reply('⚠️ This command only works in groups.');
  if (c0.o && !isOwner) return reply('👑 Owner only.');
  if (c0.ba && !isBotAdmin) return reply('🚫 Only the owner or bot admins can use this.');
  if (c0.a && !isGroupAdmin) return reply('🛡️ Group admins only.');
  if (c0.b && !botIsAdmin) return reply('⚠️ Make me a group admin first.');

  const ctx = { sock, msg, chat, isGroup, meta, sender, senderJid, isOwner, isBotAdmin, cmd, args, target, reply };
  const before = snapBal();
  try { await c0.fn(ctx); } catch (e) { console.error(`cmd ${cmd} failed:`, e?.message || e); reply('⚠️ Something went wrong, try again.').catch(() => {}); }
  try {
    for (const r of trackChanges(before, c0.cat, cmd)) await reply(r.text, [r.n + '@s.whatsapp.net']).catch(() => {});
  } catch (e) { console.error('audit failed:', e?.message || e); }
  for (const h of botState.cmdHooks || []) Promise.resolve().then(() => h({ sock, chat, sender, cmd, cat: c0.cat, before, reply })).catch(e => console.error('cmd hook failed:', e?.message || e)); // XP / story (cmd-journey.js)
}

// ---------- connection ----------
function restoreSession() {
  const f = path.join(AUTH, 'creds.json');
  const sid = (process.env.SESSION_ID || '').trim();
  if (fs.existsSync(f) || !sid) return;
  try {
    fs.mkdirSync(AUTH, { recursive: true });
    fs.writeFileSync(f, Buffer.from(sid.replace(/^WABOT~/, ''), 'base64').toString('utf8'));
    console.log('Session restored from SESSION_ID');
  } catch (e) { console.error('Bad SESSION_ID:', e.message); }
}
let sock = null, retry = 0, status = 'starting';
const sentStore = new Map(); // the bot's own sent messages, so WhatsApp can ask for a resend
let replaced = 0;
async function start() {
  try { sock?.ev.removeAllListeners(); sock?.end(undefined); } catch {}
  const { state, saveCreds } = await useMultiFileAuthState(AUTH);
  if (!state.creds.registered) { status = 'no-session'; console.error('❌ No session. Pair first and set SESSION_ID. Retrying in 60s…'); return setTimeout(() => start().catch(console.error), 60000); }
  const { version } = await fetchLatestBaileysVersion().catch(() => ({}));
  sock = makeWASocket({
    version, logger, printQRInTerminal: false, browser: Browsers.macOS('Safari'),
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) },
    markOnlineOnConnect: false, syncFullHistory: false,
    cachedGroupMetadata: async j => metaCache.get(j)?.d,
    
    getMessage: async key => sentStore.get(key?.id),
  });
  { // outbound guard; sock.sendRaw is the unguarded original (only the ".bot" command and the group-promo status use it)
    const rawSend = sock.sendMessage.bind(sock); sock.sendRaw = rawSend;
    sock.sendMessage = (jid, content, opts) => (typeof jid === 'string' && jid.endsWith('@g.us') && !botOn(jid)) ? Promise.resolve(undefined) : rawSend(jid, content, opts);
  }
  botState.sock = sock;
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('messages.upsert', ({ messages }) => { for (const mm of messages || []) if (mm.key?.fromMe && mm.key.id && mm.message) { sentStore.set(mm.key.id, mm.message); if (sentStore.size > 4000) sentStore.delete(sentStore.keys().next().value); } });
  sock.ev.on('messages.upsert', u => onMessage(sock, u));
  sock.ev.on('groups.update', u => u.forEach(g => metaCache.delete(g.id)));
  sock.ev.on('group-participants.update', u => {
    metaCache.delete(u.id);
    if (!botOn(u.id)) return; // bot is OFF in that group
    for (const h of botState.joinHooks || []) { try { h(sock, u); } catch (e) { console.error('join hook failed:', e?.message || e); } } // .intro (cmd-intro.js)
  });
  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') { status = 'online'; retry = 0; console.log('✅ Connected as', num(sock.user.id)); }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        status = 'logged-out';
        console.error('❌ Logged out by WhatsApp. Re-pair, update SESSION_ID, delete DATA_DIR/auth, redeploy.');
        return;
      }
      if (code === DisconnectReason.connectionReplaced) { // 440: the same WhatsApp login was opened somewhere else
        status = 'replaced';
        console.error('🚨 Connection REPLACED: another copy of this bot is using the same WhatsApp login. Two copies break message delivery for some people. Stop the other copy (old host / PC / old deployment).');
        if (++replaced >= 3) { console.error('🚨 Replaced 3 times, staying down so the two copies stop fighting.'); return; }
        return setTimeout(() => start().catch(() => {}), 5 * 60000);
      }
      if (code === 403) { // WhatsApp restricted/banned this number: stop hammering it, retry only every 30 min
        status = 'blocked';
        console.error('⚠️ WhatsApp returned 403 (account restricted/banned). Check the phone for a ban notice. Retrying in 30 min.');
        return setTimeout(() => start().catch(() => {}), 30 * 60000);
      }
      status = 'reconnecting';
      const wait = code === DisconnectReason.restartRequired ? 500 : Math.min(60000, 2000 * 2 ** retry++);
      console.log(`Connection closed (${code}). Reconnecting in ${wait}ms`);
      setTimeout(() => start().catch(e => { console.error('start failed', e.message); setTimeout(() => start().catch(() => {}), 15000); }), wait);
    }
  });
}

// ---------- leaderboard site + health ----------
const top = () => Object.entries(db.data.users).sort((a, b) => (b[1].wallet + (b[1].bank || 0)) - (a[1].wallet + (a[1].bank || 0))).slice(0, 50).map(([n, u]) => ({ name: u.name || '…' + n.slice(-4), wallet: u.wallet + (u.bank || 0) }));
http.createServer((req, res) => {
  if (req.url.startsWith('/api/leaderboard')) { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end(JSON.stringify(top())); }
  if (req.url.startsWith('/health')) { res.writeHead(200); return res.end(status); }
  const rows = top().map((u, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(u.name)}</td><td>${u.wallet.toLocaleString('en-US')} 🪙</td></tr>`).join('');
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta http-equiv=refresh content=60><title>${esc(BOT)} Leaderboard</title><style>:root{color-scheme:light dark;--bg:#fff;--fg:#111;--bd:#ddd}@media(prefers-color-scheme:dark){:root{--bg:#111;--fg:#eee;--bd:#333}}body{font-family:system-ui,sans-serif;background:var(--bg);color:var(--fg);max-width:520px;margin:0 auto;padding:20px}table{width:100%;border-collapse:collapse}td,th{padding:10px 6px;border-bottom:1px solid var(--bd);text-align:left}td:last-child{text-align:right}</style><h1>🏆 ${esc(BOT)} Leaderboard</h1><table>${rows || '<tr><td>No players yet</td></tr>'}</table>`);
}).listen(PORT, () => console.log('Web on', PORT));

process.on('unhandledRejection', e => console.error('unhandledRejection:', e?.message || e));
process.on('uncaughtException', e => console.error('uncaughtException:', e?.message || e));
restoreSession();
start().catch(e => { console.error('fatal start error', e); setTimeout(() => start().catch(() => {}), 15000); });
