// index.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const Gamedig = require('gamedig');

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID; // اي دي القناة اللي عايز البوت يكتب فيها
const SERVER_IP = process.env.SERVER_IP || '217.182.175.212';
const SERVER_PORT = parseInt(process.env.SERVER_PORT || '15608', 10);
const INTERVAL_MS = parseInt(process.env.QUERY_INTERVAL_MS || (60 * 1000), 10);

if (!DISCORD_TOKEN || !CHANNEL_ID) {
  console.error('Set DISCORD_TOKEN and CHANNEL_ID in .env file');
  process.exit(1);
}

const MESSAGE_STORE = path.join(__dirname, 'message.json');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

function saveMessageId(id) {
  fs.writeFileSync(MESSAGE_STORE, JSON.stringify({ messageId: id }, null, 2));
}

function loadMessageId() {
  try {
    const raw = fs.readFileSync(MESSAGE_STORE, 'utf8');
    const j = JSON.parse(raw);
    return j.messageId;
  } catch (e) {
    return null;
  }
}

async function queryMTA(ip, port) {
  try {
    const res = await Gamedig.query({
      type: 'mtasa',
      host: ip,
      port: port
    });
    return {
      online: true,
      name: res.name || null,
      map: res.map || null,
      players: Array.isArray(res.players) ? res.players : [],
      raw: res
    };
  } catch (err) {
    return { online: false, error: err.message || String(err) };
  }
}

function buildEmbed(status) {
  const emb = new EmbedBuilder()
    .setTitle('📡 حالة سيرفر MTA — Life City Rp')
    .setTimestamp(new Date())
    .setFooter({ text: 'حالة السيرفر' });

  emb.addFields(
    { name: '🔹 IP:PORT', value: `${SERVER_IP}:${SERVER_PORT}`, inline: true },
    { name: '🔹 الحالة', value: status.online ? '🟢 **متصل**' : '🔴 **متوقف**', inline: true }
  );

  if (status.online) {
    const playerCount = status.players.length;
    const playersList = playerCount > 0 ? status.players.map(p => `${p.name || 'غير معروف'}${p.score ? ` (score: ${p.score})` : ''}`).slice(0,10).join('\n') : 'لا يوجد لاعبين الآن';
    emb.addFields(
      { name: '👥 الاعبين الحاليين', value: `${playerCount} / ${status.raw.maxplayers || 'غير معروف'}`, inline: true },
      { name: '📝 اسم السيرفر', value: status.name || 'غير معروف', inline: true },
      { name: '🗺️ الخريطة', value: status.map || 'غير معروف', inline: true },
      { name: 'قائمة اللاعبين (أول 10)', value: playersList }
    );
  } else {
    emb.setDescription(`خطأ/لا استجابة: ${status.error || 'لم يتم الحصول على استجابة'}`);
  }

  return emb;
}

async function ensureMessage(channel) {
  const existingId = loadMessageId();
  if (existingId) {
    try {
      const msg = await channel.messages.fetch(existingId);
      return msg;
    } catch (err) {
      console.log('لم يتم العثور على الرسالة المحفوظة، سيتم إنشاء رسالة جديدة.');
    }
  }
  const sent = await channel.send({ content: 'جارٍ جلب حالة السيرفر...' });
  saveMessageId(sent.id);
  return sent;
}

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const channel = await client.channels.fetch(CHANNEL_ID).catch(err => {
    console.error('خطأ في جلب القناة:', err);
    process.exit(1);
  });

  const msg = await ensureMessage(channel);

  async function doUpdate() {
    const status = await queryMTA(SERVER_IP, SERVER_PORT);
    const emb = buildEmbed(status);
    try {
      await msg.edit({ content: null, embeds: [emb] });
      console.log(new Date().toLocaleString(), '— رسالة الحالة تم تحديثها');
    } catch (err) {
      console.error('فشل في تعديل الرسالة:', err);
    }
  }

  await doUpdate();
  setInterval(doUpdate, INTERVAL_MS);
});

client.login(DISCORD_TOKEN);
