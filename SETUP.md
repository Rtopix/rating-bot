# Деплой бота на Supabase (бесплатно)

## Шаг 1: Регистрация в Supabase

1. Зайди на https://supabase.com
2. Нажми "Start your project"
3. Зарегистрируйся через GitHub
4. Создай новый проект:
   - Name: `rating-bot`
   - Database Password: придумай пароль
   - Region: выбери ближайший (Frankfurt или London)

## Шаг 2: Создай таблицу

1. В dashboard Supabase зайди в SQL Editor
2. Вставь содержимое `supabase/setup.sql`
3. Нажми "Run"

## Шаг 3: Установи Supabase CLI

```bash
npm install -g supabase
```

## Шаг 4: Авторизация

```bash
supabase login
```

## Шаг 5: Линковка проекта

В папке проекта выполни:
```bash
supabase link --project-ref <твой-project-ref>
```

Project ref найдёшь в URL dashboard: `https://supabase.com/dashboard/project/<ВОТ_ЭТО>`

## Шаг 6: Настрой secrets

Замени значения на свои:

```bash
supabase secrets set BOT_TOKEN=твой_токен
supabase secrets set ALLOWED_CHAT_ID=твой_chat_id
supabase secrets set ADMIN_IDS=id1,id2
```

## Шаг 7: Деплой Edge Function

```bash
supabase functions deploy telegram-bot --no-verify-jwt
```

## Шаг 8: Настрой webhook в Telegram

Отправь запрос в браузере или через curl:

```
https://api.telegram.org/bot<TВОЙ_ТОКЕН>/setWebhook?url=https://<project-ref>.supabase.co/functions/v1/telegram-bot
```

Замени `<TВОЙ_ТОКЕН>` и `<project-ref>` на реальные значения.

## Шаг 9: Настрой keep-alive (UpTimeRobot)

1. Зайди на https://uptimerobot.com
2. Зарегистрируйся
3. Нажми "Add New Monitor"
4. Type: HTTP(s)
5. URL: `https://<project-ref>.supabase.co/functions/v1/telegram-bot`
6. Monitoring Interval: 5 минут
7. Сохрани

Это будет пинговать бота каждые 5 минут, не давая проекту заснуть.

## Проверка

Отправь в чат `$рейтинг` — бот должен ответить.
