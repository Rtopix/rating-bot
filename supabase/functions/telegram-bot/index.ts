import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("BOT_TOKEN")!;
const ALLOWED_CHAT_ID = parseInt(Deno.env.get("ALLOWED_CHAT_ID")!);
const ADMIN_IDS = JSON.parse(Deno.env.get("ADMIN_IDS") || "[]");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function sendTelegramMessage(chatId: number, text: string, replyTo?: number, replyMarkup?: object) {
  const body: any = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
  };
  if (replyTo) body.reply_to_message_id = replyTo;
  if (replyMarkup) body.reply_markup = replyMarkup;

  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function deleteTelegramMessage(chatId: number, messageId: number) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
  });
}

async function answerCallbackQuery(callbackQueryId: string, text?: string, showAlert = false) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text, show_alert: showAlert }),
  });
}

async function getRating(userId: number): Promise<number> {
  const { data } = await supabase
    .from("ratings")
    .select("rating")
    .eq("user_id", userId)
    .single();

  return data?.rating ?? 100;
}

async function setRating(userId: number, value: number) {
  const { error } = await supabase
    .from("ratings")
    .upsert({ user_id: userId, rating: value }, { onConflict: "user_id" });

  if (error) console.error("setRating error:", error);
}

async function getAllRatings(): Promise<{ user_id: number; rating: number }[]> {
  const { data } = await supabase
    .from("ratings")
    .select("user_id, rating")
    .order("rating", { ascending: false });

  return data ?? [];
}

async function getUserName(userId: number): Promise<string> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChat?chat_id=${userId}`);
    const json = await res.json();
    return json.result?.full_name ?? `ID ${userId}`;
  } catch {
    return `ID ${userId}`;
  }
}

function resolveTargetUser(message: any, arg: string): number | null {
  if (message.reply_to_message) {
    return message.reply_to_message.from_user.id;
  }
  if (arg) {
    const clean = arg.trim().replace(/^@/, "");
    if (/^\d+$/.test(clean)) return parseInt(clean);
    if (message.entities) {
      for (const entity of message.entities) {
        if (entity.type === "mention" && entity.user) return entity.user.id;
      }
    }
    if (message.caption_entities) {
      for (const entity of message.caption_entities) {
        if (entity.type === "mention" && entity.user) return entity.user.id;
      }
    }
  }
  return null;
}

serve(async (req) => {
  if (req.method === "GET") {
    return new Response("Bot is running", { status: 200 });
  }

  try {
    const update = await req.json();

    if (update.callback_query) {
      const cb = update.callback_query;
      const [action, msgIdStr, userIdStr] = cb.data.split(":");

      if (action === "hide") {
        if (cb.from.id !== parseInt(userIdStr)) {
          await answerCallbackQuery(cb.id, "Эта кнопка не для вас.", true);
          return new Response("ok");
        }
        await deleteTelegramMessage(cb.message.chat.id, cb.message.message_id);
        await deleteTelegramMessage(cb.message.chat.id, parseInt(msgIdStr));
        await answerCallbackQuery(cb.id);
      }
      return new Response("ok");
    }

    if (!update.message) return new Response("ok");

    const msg = update.message;
    const chatId = msg.chat.id;

    if (chatId !== ALLOWED_CHAT_ID) return new Response("ok");

    const text = msg.text || "";
    const userId = msg.from.id;

    if (text === "/start" && msg.chat.type === "private") {
      const meRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`);
      const meJson = await meRes.json();
      const botUsername = meJson.result?.username;
      const addUrl = `https://t.me/${botUsername}?startgroup=true`;

      const kb = JSON.stringify({
        inline_keyboard: [[{ text: "➕ Добавить в чат", url: addUrl }]],
      });

      await sendTelegramMessage(
        chatId,
        `Привет, <b>${msg.from.first_name}</b>!\n\n` +
          `Я — бот системы рейтинга доверия для чата <b>«Мен»</b>.\n\n` +
          `📋 <b>Как это работает:</b>\n` +
          `• Каждый участник чата имеет рейтинг доверия\n` +
          `• Узнать свой рейтинг можно командой <b>$рейтинг</b>\n` +
          `• Рейтинг начисляется и списывается администраторами\n\n` +
          `⬇️ Нажми кнопку ниже, чтобы добавить меня в чат:`,
        msg.message_id,
        kb
      );
      return new Response("ok");
    }

    if (text.startsWith("$рейтинг")) {
      const args = text.slice("$рейтинг".length).trim();

      if (!args) {
        const rating = await getRating(userId);
        const kb = JSON.stringify({
          inline_keyboard: [
            [{ text: "Скрыть", callback_data: `hide:${msg.message_id}:${userId}` }],
          ],
        });
        await sendTelegramMessage(
          chatId,
          `<b>${msg.from.full_name}</b>\nРейтинг доверия: <b>${rating}</b>`,
          undefined,
          kb
        );
        return new Response("ok");
      }

      if (!ADMIN_IDS.includes(userId)) {
        await sendTelegramMessage(chatId, "У вас нет прав для выполнения этой команды.");
        return new Response("ok");
      }

      if (args.toLowerCase() === "всех") {
        const allRatings = await getAllRatings();
        if (!allRatings.length) {
          await sendTelegramMessage(chatId, "Пока нет данных о рейтингах.");
          return new Response("ok");
        }
        const lines: string[] = [];
        for (const r of allRatings) {
          const name = await getUserName(r.user_id);
          lines.push(`${name}: ${r.rating}`);
        }
        await sendTelegramMessage(chatId, "<b>Все рейтинги:</b>\n\n" + lines.join("\n"));
        return new Response("ok");
      }

      const parts = args.split(/\s+/);
      const targetId = resolveTargetUser(msg, parts[0]);

      if (!targetId) {
        await sendTelegramMessage(
          chatId,
          "Не удалось определить пользователя. Ответьте на сообщение или укажите @тег."
        );
        return new Response("ok");
      }

      if (parts.length === 1) {
        const rating = await getRating(targetId);
        const name = await getUserName(targetId);
        await sendTelegramMessage(
          chatId,
          `<b>${name}</b>\nРейтинг доверия: <b>${rating}</b>`
        );
        return new Response("ok");
      }

      const changeStr = parts.slice(1).join("").trim();
      if (changeStr.startsWith("+") || changeStr.startsWith("-")) {
        const change = parseInt(changeStr);
        if (isNaN(change)) {
          await sendTelegramMessage(
            chatId,
            "Неверный формат. Пример: $рейтинг @user +10"
          );
          return new Response("ok");
        }

        const current = await getRating(targetId);
        const newVal = current + change;
        await setRating(targetId, newVal);

        const name = await getUserName(targetId);
        const action = change > 0 ? "повышен" : "понижен";
        await sendTelegramMessage(
          chatId,
          `Рейтинг пользователя <b>${name}</b> ${action} на ${Math.abs(change)}.\nНовый рейтинг: <b>${newVal}</b>`
        );
      } else {
        await sendTelegramMessage(
          chatId,
          "Формат: $рейтинг @тег +число или $рейтинг @тег -число"
        );
      }
    }

    return new Response("ok");
  } catch (err) {
    console.error(err);
    return new Response("error", { status: 500 });
  }
});
