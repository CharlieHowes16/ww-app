# Wearwhile

A private web app for the Wearwhile books. It reads WW Bookkeeping, shows the Monday–Sunday stock budget, and sends listing photos to the same Drive folders the bots already use.

It is a normal website, so there is no Google Apps Script bar and no Apps Script sandbox. Install it on a Windows taskbar or a phone home screen and it opens like an app.

The GitHub repo is public. Spreadsheet IDs, folder IDs, the password, and the service-account key stay in environment variables. They are not in the code. If those variables are empty, the app runs on made-up pairs so you can look at it before Google is connected.

![Home](docs/screenshots/desktop-home.png)

![Stock](docs/screenshots/desktop-stock.png)

![Notes](docs/screenshots/desktop-notes.png)

![Upload](docs/screenshots/desktop-upload.png)

![Home in dark mode](docs/screenshots/mobile-home-dark.png)

![Home on a phone](docs/screenshots/mobile-home.png)

![Stock on a phone](docs/screenshots/mobile-stock.png)

![Notes on a phone](docs/screenshots/mobile-notes.png)

![Upload on a phone](docs/screenshots/mobile-upload.png)

## Look at it before you connect Google

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose **Preview with sample pairs**. Nothing is read from your sheet, and photo upload does not touch Drive.

```bash
npm test
npm run build
```

## What you get

- **Home.** Revenue and profit sit at the top, with a Week / Month / All time switch, margin, ROI, sales count, and a trend chart. Profit there is revenue minus the cost of the pairs that sold, before expenses. Under it, estimated profit takes off every non-stock expense and leaves unsold shoes out. The to-do list is on Home. Stock and needs-attention follow, including price-drop and 30-day dead-stock flags. The Monday–Sunday stock budget (£250, plus £50 for every 5 all-time sales) sits further down. A buy calculator: type a cost and see the sale price for 80% and 100% ROI.
- **Stock.** Filter, search, and sort, including highest estimated ROI, highest estimated profit, and longest listed. Click a pair for the full detail drawer.
- **At home.** Pairs physically in the house: not listed, live, and sold but not yet dispatched. Pending buys and completed sales stay out. Time in hand starts at delivery or collection. A not-listed pair that has been home for more than 2 days is marked “Over 2 days — needs photos”. A sold pair still here after the sale date is marked “Sold > 24h — ship now”.
- **To-do.** On Home, open items can be added, ticked off, edited, and deleted. Done items sit underneath. The same notes are on the Notes page, with categories and pins. Live mode stores them on a `Notes` tab in WW Bookkeeping. Demo mode keeps them in the browser.
- **Upload.** Pick an on-hand pair, type the Vinted price, and the Depop price appears at 10% below, rounded to the nearest pound. Vinted and Depop start on. eBay starts off. The shot guide (outsole, insole, size label) is optional. A send goes through with whatever photos are ready, as long as there is at least one. Authenticity shots can be dragged or stepped to the end of the set.
- **Sales, Purchases, Budget, Expenses, Books.** The rest of the sheet, searchable, with the same drawer on sales and purchases.

Budget weeks run Monday 00:00 to Sunday 23:59, UK time, and start fresh every Monday. A purchase on Sunday counts in the week that ends that night. Months in the books run from the 12th to the 11th, same as Cashflow.

A Not Listed pair is “unlisted for X days” only from its received date (delivery / in hand). If that date is missing, the pair says “Ready to shoot” instead of counting from the purchase date. Pending pairs stay out of Needs attention.

Estimated sale, profit, and ROI on a pair come from the Purchases tab (`REVENUE EST`, `PROFIT EST`, `ROI EST`), joined on SKU. If a listed pair has no estimate, the listed price is used as the estimated sale.

## Connect your Google account

You need a Google Cloud service account. The app signs in as that account on the server. You do not paste the key into the page.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, or use one you already have.
2. Turn on **Google Sheets API** and **Google Drive API**.
3. Go to **IAM & Admin → Service accounts → Create service account**. Name it `wearwhile`.
4. Open that account, then **Keys → Add key → JSON**. A file downloads. Keep it private. You will copy two fields out of it and you will not commit the file.
5. Share **WW Bookkeeping** with the service account email (it looks like `wearwhile@your-project.iam.gserviceaccount.com`) as **Editor**. Editor is required because Notes creates a tab and writes rows. The rest of the books are only read.
6. Share the Vinted to-post folder and the eBay & Depop to-post folder with the same email as **Editor**. Share the folders you upload into, not a folder named `Posted`. The app refuses to write into anything named Posted.

The spreadsheet ID is the long code between `/d/` and `/edit` in the sheet URL. A folder ID is the code after `/folders/` in the Drive URL.

## Put it on Vercel

1. Push this repo to GitHub if it is not there already.
2. In [Vercel](https://vercel.com/), **Add New → Project**, import the repo, and leave the framework as Next.js.
3. Before the first deploy, open **Environment Variables** and add:

| Name | Value |
| --- | --- |
| `WW_APP_PASSWORD` | A password or PIN only you know |
| `WW_SESSION_SECRET` | A long random string. Generate one with the command below |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` from the JSON key |
| `GOOGLE_PRIVATE_KEY` | `private_key` from the JSON key, including the BEGIN and END lines |
| `WW_SPREADSHEET_ID` | WW Bookkeeping ID |
| `WW_VINTED_FOLDER_ID` | Vinted to-post folder ID |
| `WW_EBAY_DEPOP_FOLDER_ID` | eBay & Depop to-post folder ID |

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

On Vercel, paste the private key as one line with `\n` where the line breaks were, or paste the multi-line key inside quotes. The app turns `\n` into real line breaks.

Optional, if you ever change the budget rule: `WW_WEEKLY_BASE_GBP` (250), `WW_BONUS_PER_FIVE_GBP` (50), `WW_BONUS_EVERY_N` (5). The weekly budget is `base + bonus × floor(all-time sales / every)`, so the defaults are £300 from 5 sales and £350 from 10. It does not use only the sales inside the current week.

4. Deploy. Open the Vercel URL, sign in with the password, and press **Refresh** in the top bar. Home should show your figures, and the badge should say **Live**.

`.env.example` lists the same variables for a laptop. Copy it to `.env.local`. Do not commit `.env.local`.

If Google refuses access, the message on Home says so without printing the spreadsheet ID. The usual fix is sharing the sheet and both folders with the service account email as Editor.

## Install it

### Windows taskbar (Chrome or Edge)

1. Open the Vercel URL in Chrome or Edge and sign in.
2. Click the install icon in the address bar (a monitor with a down arrow), or open the browser menu and choose **Install Wearwhile** / **Apps → Install this site as an app**.
3. Pin the window to the taskbar.

It opens in its own window, with the WW icon and no browser bar.

### iPhone

1. Open the URL in **Safari**.
2. Tap Share, then **Add to Home Screen**.
3. Name it Wearwhile and tap Add.

### Android

1. Open the URL in Chrome.
2. Tap the menu, then **Install app** or **Add to Home screen**.

The icon files are generated from `public/brand/mark.svg`. To use your own artwork, drop a square PNG at `public/brand/custom-mark.png` and run:

```bash
npm run icons
```

That rewrites the favicon, the 192 and 512 icons, the maskable icon, and the Apple touch icon. Commit the new PNGs and redeploy.

## What the listing bots still receive

Each photo is resized in the browser to a JPEG about 2000px on the long edge and under 1 MB, including HEIC from an iPhone. The bytes go straight to Drive on a resumable session when the browser can reach Google, and otherwise one compressed photo is posted at a time. Send still creates one folder per destination. eBay and Depop share a folder. Vinted has its own. The folder name is still `SKU-title-price-condition`. Photos are still `01.jpg`, `02.jpg`, and so on. Each folder gets `details.json` and `details.txt`, then `_uploading.txt` is removed. A failed send leaves the selected photos in place and shows the error it actually got.

`details.json` keeps the original fields. `gender` is still last. `depopPriceGbp` is the Depop price (10% under the typed Vinted price, nearest pound). A repeat folder name still becomes ` (2)`. The Posted folder is never written to.

## Notes tab

Headers, created if the tab is missing:

`ID`, `CREATED AT`, `UPDATED AT`, `CATEGORY`, `PINNED`, `DONE`, `BODY`

Categories are App improvements, Sourcing, Operations, and General.

## Project map

- `src/lib/books.ts` — sheet parsing, budget, estimates, days listed, unlisted age from the received date
- `src/lib/upload.ts` — folder names, photo order, details files
- `src/lib/pricing.ts` — ROI targets and the Depop price
- `src/lib/google.ts` — Sheets and Drive, server only
- `src/app` — pages and API routes
- `tests/core.test.ts` — budget, ROI, days listed, Depop rounding, folder names

The password is checked on the server. A signed HTTP-only cookie is the session. The page never holds the Google key.
