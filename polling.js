require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { Bot } = require('grammy');
const groups = require('./group'); // Предполагается, что файл group.js экспортирует массив групп

const idInstance = process.env.INSTANCE_ID;
const apiTokenInstance = process.env.API_TOKEN_INSTANCE;
const receiveUrl = `https://api.green-api.com/waInstance${idInstance}/ReceiveNotification/${apiTokenInstance}`;
const deleteUrlBase = `https://api.green-api.com/waInstance${idInstance}/DeleteNotification/${apiTokenInstance}`;
const getGroupUrl = `https://api.green-api.com/waInstance${idInstance}/getChats/${apiTokenInstance}`;

// Файл для логов
const LOG_FILE_PATH = path.join(__dirname, 'group_messages.log');
const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN);

// Получить список групп
async function getGroups() {
	console.log(groups);
  try {
    const response = await axios.get(getGroupUrl);
    console.log('Список групп:');
    response.data.forEach(group => {
			if(group.id.endsWith('@g.us')) {
				console.log(`- ${group.name} (ID: ${group.id})`);
			}
		});
  } catch (error) {
    console.error('Ошибка при получении групп:', error.response?.data || error.message);
  }
}

// Получить уведомление
async function receiveNotification() {
  try {
    const response = await axios.get(receiveUrl);
    return response.data;
  } catch (error) {
    console.error('❌ Ошибка при получении уведомления:', error.response?.data || error.message);
    return null;
  }
}

// Удалить уведомление
async function deleteNotification(receiptId) {
  try {
    await axios.delete(`${deleteUrlBase}/${receiptId}`);
    console.log(`🗑️ Уведомление ${receiptId} удалено`);
  } catch (error) {
    console.error(`❌ Ошибка при удалении уведомления ${receiptId}:`, error.response?.data || error.message);
  }
}

function extractTextFromMessage(body) {
  if (body.typeWebhook !== 'incomingMessageReceived') return null;

  const data = body.messageData;
  const type = data?.typeMessage;

  switch (type) {
    case 'textMessage':
      return data.textMessageData?.textMessage;

    case 'extendedTextMessage':
      return data.extendedTextMessageData?.text;

    case 'editedMessage':
      return data.editedMessageData?.text;

    case 'imageMessage':
      return data.imageMessageData?.caption || '[изображение без подписи]';

    case 'videoMessage':
      return data.videoMessageData?.caption || '[видео без подписи]';

    case 'documentMessage':
      return '[документ] ' + (data.documentMessageData?.caption || '');

    case 'quotedMessage': {
      const replyText = data.extendedTextMessageData?.text || '[ответ без текста]';
      const original = data.quotedMessage?.textMessage?.text ||
                       data.quotedMessage?.extendedTextMessage?.text ||
                       '[цитата без текста]';
      return `${replyText} (ответ на: "${original}")`;
    }

    default:
      return null;
  }
}

// Основной цикл
async function pollNotifications() {
  console.log('📡 Ожидание входящих сообщений...\n');
  while (true) {
    const notification = await receiveNotification();

    if (notification) {

			console.log('📥 Новое уведомление:', notification);
      const { receiptId, body } = notification;

      // Проверяем тип и источник (только группы)
      if (
        body.typeWebhook === 'incomingMessageReceived' &&
        body.senderData?.chatId?.endsWith('@g.us')
      ) {
        const chatId = body.senderData.chatId;
				const chatName = body.senderData.chatName;
        const senderName = body.senderData.senderName || '[без имени]';
				const phone =  body.senderData.sender ? body.senderData.sender.split('@')[0] : '[нет номера]';
        const whatsappLink = phone ? `https://wa.me/${phone}` : '[нет номера]';
        const timestamp = new Date().toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'});
				const text = extractTextFromMessage(body);
				//console.log(`📬 Новое сообщение от ${senderName}(${phone}) в группе ${chatName}(${chatId}):\n${text || '[нет текста]'}`);
				
				if (text){
					const msg = `${text}\n\n${whatsappLink}`;
					const substr = text.length > 20 ? text.substring(0, 20) + '...' : text;
					const logEntry = `[${timestamp}] ${chatName}(${chatId}) | ${senderName} - ${phone}: ${substr.split('\n')[0]}`;
					console.log(logEntry);
					const tgGroupId = groups.find(group => group.wa === chatId)?.tg;

					if (tgGroupId) {
						try {
							await bot.api.sendMessage(tgGroupId, msg, {
								parse_mode: "Markdown",
								disable_web_page_preview: true 
							});
							fs.appendFileSync(LOG_FILE_PATH, logEntry + '\n');
						} catch (error) {
							console.error(`❌ Ошибка при отправке сообщения в Telegram: ${error.message}`);
						}
					} else {
						console.warn('❗ Telegram group ID не задан');
					}
				}else{
					const logEntry = `[${timestamp}] ${chatName}(${chatId}) | ${senderName} - ${phone}: [нет текста]`;
					fs.appendFileSync(LOG_FILE_PATH, logEntry + '\n');
				}
      }

      await deleteNotification(receiptId);
    } else {
      await new Promise(resolve => setTimeout(resolve, 3000)); // Подождать 3 секунды
    }
  }
}

pollNotifications();
//getGroups();
