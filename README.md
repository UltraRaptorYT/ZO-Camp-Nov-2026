# Camp Handbook Telegram Bot

A private-chat Telegram bot that answers questions from the camp handbook with Gemini File Search citations and full-page PDF previews. The webhook runs as a Next.js route on Vercel in Singapore (`sin1`).

The homepage provides a direct download of the original public PDF. The bot caches grounded answers for 24 hours and no-evidence answers for one hour. On Vercel it uses Runtime Cache; local development uses an in-memory cache. Repeated phrasings about students feeling down map to the handbook's wellbeing guidance, and questions about "Huss Huss Huss" map to the handbook's TikTok listing. The handbook does not define the phrase, so the bot must say that rather than guess. The welcome menu can look up the four group rosters or ask for a user's handbook name to find their group.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`. Keep the existing `GEMINI_API_KEY`, `GEMINI_MODEL`, and `TELEGRAM_TOKEN` values in `.env.local`; never commit that file.
3. Put any additional PDF, TXT, or Markdown handbook files in `handbook/`, then run `npm run index:handbook`. This renders PDF page previews, creates or reuses a Gemini File Search store, indexes all supported handbook files from `handbook/` and `public/`, and writes `GEMINI_FILE_SEARCH_STORE` to `.env.local`.
4. Run `npm run dev` to start the local app. The `predev` script refreshes the page previews.

The indexing command uses `gemini-embedding-2`. Re-running it with unchanged files skips re-uploading; changed or removed handbook documents are replaced in the configured store. Give each file a unique filename. PDF screenshots are full page images generated under `public/handbook-pages/`.

The renderer also builds a local search index with one chunk per PDF page and heading/section chunks for TXT/Markdown. At question time, BM25 keyword retrieval and heading matches are fused with Reciprocal Rank Fusion, then relevant page excerpts are supplied alongside Gemini File Search. Query complexity adjusts local context and File Search depth. Explicitly marked answer-key and instructor-manual pages are excluded from the local index. Station and group lookups use page-verified handbook data directly so they do not depend on semantic retrieval quality.

## Vercel deployment

Set these project environment variables in Vercel for the Production environment:

- `GEMINI_API_KEY`
- `GEMINI_MODEL` (defaults to `gemini-3.8-flash`)
- `GEMINI_FILE_SEARCH_STORE` (printed by `npm run index:handbook`)
- `TELEGRAM_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `TELEGRAM_ADMIN_CHAT_ID` (optional; receives private message and button press logs)
- `APP_URL` (the deployed origin, such as `https://your-project.vercel.app`)

Deploy the project, then run `npm run bot:configure` with the same values in `.env.local` and `APP_URL` set to the production origin. This registers `/api/telegram/webhook` with Telegram and configures the secret header.

Generate a webhook secret with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The original handbook PDF remains publicly downloadable from `public/`. Page JPEGs are generated into the ignored `public/handbook-pages/` directory before local development and each Vercel build. The bot processes private chats only. `/start`, `/help`, and a plain greeting show inline buttons for Stations 1-4, group lookup, a full or per-day camp schedule breakdown, asking a free-form question, or downloading the handbook PDF; answers also include buttons for the next action. A reply to a bot answer supplies one turn of follow-up context without storing chat history. Register the webhook with `npm run bot:configure` after deploying (or starting a public local tunnel) so Telegram delivers both messages and button callbacks.

## Operations

- Add or update handbook files in `handbook/` or `public/`, then run `npm run index:handbook` and deploy. The command updates the configured Gemini store and refreshes the local index manifest.
- Preview images are full PDF pages named by one-based PDF page number. The visible printed page number may differ.
- `/start` and `/help` show the inline station menu. Questions with no cited page receive a no-evidence answer and no screenshot.
- To receive private-chat activity logs, start the bot as the admin, send `/id`, then set the returned ID as `TELEGRAM_ADMIN_CHAT_ID` in `.env.local` and Vercel. Redeploy after setting the Vercel variable. Logs include each text message and inline button press, with the sender's display name, username (if available), Telegram user ID, Singapore time, and the message text or button label.
- Check Vercel function logs and compare Telegram round-trip times after deployment. Gemini free-tier quotas and model availability are subject to change.
- Run `npm test` to check station citations, local retrieval page recall on representative questions, irrelevant-query filtering, restricted answer-key exclusion, and Telegram update deduplication.
