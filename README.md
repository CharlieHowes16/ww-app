# Wearwhile

Wearwhile is a private web app for the books, the weekly stock budget, and the photo upload that feeds the listing bots. It installs as its own app on a Windows taskbar and on an iPhone or Android home screen. It does not run inside Google Apps Script, so there is no Google banner and no Apps Script sandbox.

The live spreadsheet and the Drive folders stay in Google. This repository is public, so spreadsheet IDs, folder IDs, passwords, and real figures are never stored in the code. Until those are set, the app runs on made-up pairs so you can click through it safely.

## What you can do

- See this week’s stock budget. The week runs Thursday to Wednesday. The budget is £250, plus £50 for every 5 sales in that same week.
- See estimated profit and estimated ROI sitting in unsold stock, including a separate figure that leaves out anything marked not to relist.
- Use the buy calculator: type a buy price and see the sale price for 80% ROI and for 100% ROI. ROI means profit divided by what you paid, the same as the sheet.
- Filter and sort stock. Every pair shows estimated sale, estimated profit, estimated ROI, and days listed.
- Keep notes. On the live app they are saved to a Notes tab in WW Bookkeeping. The tab is created the first time you save a note.
- Upload listing photos. Pick a pair that is still on hand, type the Vinted price, and the Depop price appears as you type (10% below, rounded to the nearest pound). Vinted and Depop start on. eBay starts off because eBay is paused. Outsole, insole, and size-label shots are called out so they stay at the end of the set.
- Read Sales, Purchases, Budget, Expenses, and every tab in Books.

The app does not post listings to Vinted, Depop, or eBay. It files the same Drive folders the bots already watch: `01.jpg`, `02.jpg`, `details.json`, and `details.txt`. It will not write into a folder named Posted.

## Try it on your computer before connecting Google

You need Node.js 20 or newer.

```bash
npm install
npm test
npm run dev
```

Open http://localhost:3000. The demo password is `wearwhile`. The pairs on screen are fictional.

`npm test` checks the budget rule, estimated profit and ROI, the Depop price, days listed, and Drive folder names. `npm run build` checks that the app compiles.

## 1. Create a Google service account

The app reads the sheet and writes photos with a service account. That is a robot Google account, not your personal login.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, for example `wearwhile`.
2. Turn on **Google Sheets API** and **Google Drive API**. Use APIs & Services → Library, search for each name, and click Enable.
3. Go to APIs & Services → Credentials → Create credentials → Service account. Name it `wearwhile-app`.
4. Open the service account → Keys → Add key → JSON. A key file downloads. Keep that file private. Do not commit it and do not paste it into the repository.
5. From the JSON file, copy `client_email` and `private_key`. You will paste them into Vercel in step 3.

## 2. Share the sheet and the two folders

The service account can only see files you share with it.

1. Open WW Bookkeeping. Click Share and add the service account email (`client_email`) as **Editor**.
2. Open the Vinted upload folder in Drive. Share it with the same email as **Editor**.
3. Open the eBay & Depop upload folder. Share it the same way.
4. Copy the IDs:
   - Spreadsheet ID: the long string in the sheet URL between `/d/` and `/edit`.
   - Folder ID: the last part of each folder URL, after `/folders/`.

Do not put those IDs in a file in this repository.

## 3. Deploy on Vercel

1. Push this repository to GitHub if it is not there already.
2. In [Vercel](https://vercel.com), choose Add New → Project and import the repository. Framework preset is Next.js. Leave the build command as `npm run build`.
3. Before the first deploy, open Environment Variables and add:

| Name | Value |
| --- | --- |
| `WW_APP_PASSWORD` | A password or PIN only you know |
| `WW_SESSION_SECRET` | A long random string, at least 16 characters |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` from the JSON key |
| `GOOGLE_PRIVATE_KEY` | `private_key` from the JSON key |
| `WW_SPREADSHEET_ID` | Spreadsheet ID |
| `WW_VINTED_FOLDER_ID` | Vinted folder ID |
| `WW_EBAY_DEPOP_FOLDER_ID` | eBay & Depop folder ID |

Generate a session secret on your computer:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

For the private key, paste the whole key including `BEGIN PRIVATE KEY` and `END PRIVATE KEY`. If Vercel gives you a single line, keep the `\n` sequences in the key. Quotes around the key are fine. A copy of the names is in `.env.example`.

Optional overrides, only if the budget rule changes:

| Name | Default |
| --- | --- |
| `WW_WEEKLY_BASE_GBP` | 250 |
| `WW_BUDGET_BONUS_GBP` | 50 |
| `WW_BUDGET_EVERY` | 5 |

4. Deploy. Open the Vercel URL and sign in with `WW_APP_PASSWORD`. Home should show the live books. Refresh pulls a new copy. Switching tabs uses the copy already on the phone, so it stays quick.

If Google is only half filled in, the app refuses to open rather than silently showing sample pairs. Clear every Google variable to go back to demo mode.

## 4. Install it as an app

The installed icon is the Wearwhile mark: a split WW, with WEARWHILE underneath, on the dark background.

**Windows (Chrome or Edge)**

1. Open the Vercel URL.
2. In the address bar, choose **Install app** (Chrome) or **App available** (Edge). You can also use the Install app button inside Wearwhile.
3. Pin the Wearwhile window to the taskbar. It opens without the browser toolbar.

**iPhone**

1. Open the site in Safari.
2. Tap Share → **Add to Home Screen**.
3. The name is Wearwhile. iOS sometimes keeps an old icon. If you change the icon later, delete the home screen shortcut and add it again.

**Android**

1. Open the site in Chrome.
2. Tap the menu → **Install app** or **Add to Home screen**.

## 5. Swap the icon later

The installed icon and the mark in the header are files, so a new picture does not need a code change.

Replace these and keep the same filenames:

- `public/icons/icon-192.png`
- `public/icons/icon-512.png`
- `public/icons/icon-maskable-512.png` (same artwork with extra padding, for Android’s round mask)
- `public/icons/apple-touch-icon.png` (180×180)
- `public/icons/icon-mark.png` (the header mark, square, no wordmark needed)
- `public/favicon.ico`

Use a square PNG. The dark background `#1c2430` matches the app. Redeploy after replacing them.

The source drawing is `scripts/build-icons.py`, and the SVG copies live in `public/brand/`. You do not need to run that script unless you want to redraw the current mark.

## How the numbers are worked out

- **Week:** Thursday through Wednesday, matching the Spending and KPI tabs.
- **Month:** the 12th through the 11th, matching Cashflow.
- **Budget:** £250, plus £50 for every 5 sales whose sale date falls in that week. Four sales is still £250. Five sales is £300.
- **Estimated sale:** the Purchases column `REVENUE EST (TOTAL)` for that SKU. If that cell is empty, the listed price on Inventory Tracker is used and the stock card says so.
- **Estimated profit:** estimated sale minus cost. **Estimated ROI:** that profit divided by cost. 100% ROI means the sale price is double the buy.
- **Not to relist:** a column named `NOT TO RELIST`, `DO NOT RELIST`, or `NO RELIST`, or a status that says not to relist. Home shows profit with those pairs included, and again with them left out.
- **Days listed:** listing date through today for a live pair, or through the sale date once it has sold. The same rule as the Days Listed formula on Inventory Tracker.
- **Depop price:** Vinted price × 0.9, rounded to the nearest pound. £50 becomes £45. £55 becomes £50. The Vinted folder is named with the Vinted price. The shared eBay & Depop folder is named with the Depop price. `details.json` includes both prices, and `Gender` stays on the last line.

Sales on the Sales screen are the Item Profits tab. There is no separate Sales tab in the sheet.

## Photo folders

A finished folder looks like `1001-Northline Court White-45-Good` and contains:

- `01.jpg`, `02.jpg`, … in the order you arranged
- `details.json`
- `details.txt`

Vinted and Depop each get their own copy, because the prices differ. eBay, when it is turned on, shares the Depop folder. If a name is already used, the next one is `… (2)`. A folder named Posted is never created or written to.

## Notes tab

The first saved note creates a tab called `Notes` with this header row:

`ID | CREATED | UPDATED | CATEGORY | TEXT | DONE`

Categories start as General, Sourcing, and App improvements. If a Notes tab already exists with different headers, the app stops and tells you, rather than overwriting it.

## Project layout

- `src/app` — screens and API routes
- `src/lib/books.ts` — reads the sheet shape and works out the figures
- `src/lib/upload-plan.ts` — folder names, photo names, and upload checks
- `src/lib/demo.ts` — fictional pairs used when Google is not configured
- `public/icons` — the installable icon
- `tests/calculations.test.ts` — the number checks

## If something fails

- **Wrong password.** Use `WW_APP_PASSWORD`. The demo password only works when Google is not configured and you have not set your own password.
- **Could not open WW Bookkeeping.** The sheet is not shared with the service account email, or the spreadsheet ID is wrong.
- **Could not open a destination folder.** Share both Drive folders with that same email as Editor. Check the folder IDs.
- **Private key error on Vercel.** Paste the key again and keep the line breaks as `\n`.
- **The old Apps Script banner is still there.** You are on the old Apps Script web app URL. Use the Vercel URL, then install from that.
- **Live mode will not open.** Both `WW_APP_PASSWORD` and `WW_SESSION_SECRET` have to be set before real books are shown.
