require('dotenv').config();
const { Bot } = require('grammy');

const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN);

bot.command('start', async (ctx) => {
	console.log('🔔 Chat ID:', ctx.chat.id);
	await ctx.reply(`👋 Привет! Чтобы получить chat_id этой группы, просто отправь любое сообщение.`);
});

bot.on('message', async (ctx) => {
  console.log(`🔔 группа: ${ctx.chat.title} id: ${ctx.chat.id}`);
  await ctx.reply(`👋 группа: ${ctx.chat.title} id: ${ctx.chat.id}`);
});

bot.catch((err) => console.error("❗ Бот поймал ошибку:", err));
bot.start();