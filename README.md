# Wearwhile

One app for Charlie Howes’ trainer reselling business. It shows the books, the stock, the weekly buying budget, and the photo upload that feeds the listing bots.

The live numbers stay in Charlie’s Google account. This GitHub repo is public, so it does not contain the spreadsheet, real figures, folder IDs, or passwords. The screenshots below use made-up pairs.

## What it looks like

Desktop has a sidebar. A phone has a bar along the bottom, and it can sit on the iPhone home screen.

![Overview on a desktop, using sample figures](docs/screenshots/desktop-overview.png)

![Stock on a desktop](docs/screenshots/desktop-stock.png)

![The spreadsheet view on a desktop](docs/screenshots/desktop-books.png)

![Overview on a phone](docs/screenshots/mobile-overview.png)

![Photo upload on a phone](docs/screenshots/mobile-upload.png)

![Weekly budget on a phone](docs/screenshots/mobile-budget.png)

## Every screen

- **Home.** Revenue, gross profit, net profit, sales, average buy and sell, margin and ROI, stock on hand split into listed and not listed, stock cost, spend, and expenses. Charts show revenue, profit, spend, and budget by week. The week is Thursday to Wednesday. The month is the 12th to the 11th, same as the Cashflow tab.
- **Stock.** Every SKU, with status, cost, listed price, platform, and dates. Search, and filter to on hand, listed, not listed, or sold.
- **Upload.** The photo form: title, price, UK size, Men’s or Women’s, the matching unsold stock row, condition, optional condition note, category, eBay / Depop / Vinted, optional note for the bot, photos, send and clear, and the last 20 sends. Sold rows stay off the match list. The SKU comes from the sheet. Sending does not change the sheet.
- **Sales.** Item Profits: date, SKU, platform, revenue, cost, profit, ROI.
- **Purchases.** What was bought, the size, Men’s or Women’s, cost, seller, and where it was bought.
- **Budget.** £250 for the Thursday-to-Wednesday week, plus £50 for every 5 sales in that same week. It shows what is spent, what is left, and the goal written on the Spending tab when that cell is filled in.
- **Expenses.** Costs that are not stock, with a total for each category.
- **Books.** Each tab of WW Bookkeeping, searchable and read-only: Cashflow, KPI Dash, Item Profits, Inventory Tracker, Spending, Product Performance, Purchases, and Expenses.
- **More.** On a phone, this opens Purchases, Budget, Expenses, and Books. On a desktop those are in the sidebar.

## Why it is built this way

The app is a Google Apps Script web app, the same kind of project as the old photo upload. It runs as Charlie, so Drive and Sheets are opened with his own login. Deploy it as **only myself**. Someone who is not that Google account does not get the books.

A separate website, for example GitHub Pages, would need a public address to ask for the spreadsheet. This repo is public, so a password in the page would be visible, and an open web address would hand the books to anyone who opened it. Keeping the page and the data inside Apps Script avoids that.

Google’s `SpreadsheetApp` will not open a file with the read-only spreadsheets scope, so the manifest asks for the full spreadsheets permission. The consent screen describes that as seeing, editing, creating, and deleting spreadsheets. The code only reads WW Bookkeeping: it loads cell values and the text you see in the cells. It does not write, edit, delete, or format any cell. Another bot owns the books.

Drive access is the full Drive permission because the photo folders already exist, and the app has to create a new folder inside them. The recent-send list and the folder IDs are stored in the script, not in the sheet.

Folder IDs and the spreadsheet ID are Script properties. They are typed in once in the Apps Script settings and are not written into the code.

## Set it up

You can replace the old WW Photo Upload project so you keep one app. Before you delete anything, copy the three IDs out of the old `Code.gs` (the long codes near the top). You can also copy them from the web address of the sheet and of each to-post folder. The ID is the long code between `/d/` and `/edit` for the sheet, and after `/folders/` for a Drive folder.

1. Open [script.google.com](https://script.google.com) and open the WW Photo Upload project, or create a new project and name it Wearwhile.
2. You need five files. In the Apps Script editor, use the **+** button. Choose **Script** for `.gs` files and **HTML** for `Index.html`.
   - `Code.gs`
   - `Logic.gs`
   - `Books.gs`
   - `Index.html` (this one is long; paste all of it)
   - `appsscript.json`
3. For the manifest: click the gear, **Project settings**, tick **Show "appsscript.json" manifest file in editor**. Open that file and replace it with the `appsscript.json` from this repo.
4. On the same Project settings page, under **Script properties**, add:

   | Property | What to put |
   | --- | --- |
   | `SPREADSHEET_ID` | The ID of WW Bookkeeping |
   | `EBAY_DEPOP_FOLDER_ID` | The ID of the eBay & Depop to-post folder |
   | `VINTED_FOLDER_ID` | The ID of the Vinted to-post folder |
   | `OWNER_EMAIL` | The Gmail address you use for Wearwhile. Recommended. |
   | `WEEKLY_BASE_GBP` | Optional. Leave this out to use 250. |
   | `BONUS_PER_FIVE_GBP` | Optional. Leave this out to use 50. |
   | `BONUS_EVERY_N` | Optional. Leave this out to use 5. |

5. At the top of the editor, choose the function **authorise** and press **Run**. Google will ask for permission. Allow it. The prompts use Google’s own wording:
   - See, edit, create, and delete all your Google Sheets spreadsheets. `SpreadsheetApp` needs this even to open the file. Wearwhile only reads WW Bookkeeping.
   - See, edit, create, and delete all of your Google Drive files. This creates the photo folder inside the to-post folders you already have.
   - See your primary Google Account email address. Used when `OWNER_EMAIL` is set, so the books are not shown to a different signed-in account.
   - View and manage data associated with the application. This is the recent-send list and the script properties, stored in the script rather than in the sheet.
If **authorise** already failed saying the read-only spreadsheets permission is not sufficient, the manifest in the editor is the old one. Replace `appsscript.json` with the file from this repo, save, and run **authorise** again.

6. Open **Executions** or the execution log. You want the line **Authorisation looks good.** It also names the sheet and the two folders, so you can check they are the right ones. It lists any bookkeeping tab it cannot see.
7. Click **Deploy**, then **New deployment**. Click the gear and choose **Web app**.
   - Description: Wearwhile
   - Execute as: **Me**
   - Who has access: **Only myself**
8. Press **Deploy**, allow access if asked, and copy the web app URL. Open that URL while you are signed in to the same Google account. Home should show your real figures.

If you are updating an app that is already deployed, use **Deploy**, then **Manage deployments**, the pencil, **New version**, and **Deploy**. The web address stays the same.

If Home says a script property is missing, add that property and run **authorise** again. If it says Wearwhile is private, you are signed in to a different Google account than `OWNER_EMAIL`, or the email permission was not granted. Run **authorise** again. If it still refuses while you are on the right account, delete the `OWNER_EMAIL` property, deploy a new version, and confirm the app works. You can add `OWNER_EMAIL` again after that.

## Put it on your iPhone

1. Open the web app URL in **Safari**. Chrome on iPhone cannot add the same kind of home-screen app.
2. Tap the share button, then **Add to Home Screen**.
3. Name it Wearwhile and tap **Add**.

The icon is WW. It opens full screen, like an app. It still needs a connection, because the books and the photos are in Google.

## What the listing bots still receive

Send and clear still creates one folder per destination. eBay and Depop share a folder. Vinted has its own. The folder name is still `SKU-title-price-condition`. Photos are still `01.jpg`, `02.jpg`, and so on. Each folder still gets `details.json` and `details.txt`, then the app removes `_uploading.txt`.

`details.json` has the same fields as before. Men’s / Women’s is added as `gender` at the end. In `details.txt`, the original lines stay in the same order, and a `Gender:` line is added at the bottom. The Posted folder is still left alone. A repeat title still becomes ` (2)`.

The last-sent list is the last 20 uploads, stored in the script, not in the sheet.

## Updating later with clasp

Pasting still works. Clasp is the optional way to push an update from a computer.

1. Install Node.js, then run `npm install -g @google/clasp`.
2. Run `clasp login` and sign in as the Wearwhile Google account.
3. Copy `.clasp.json.example` to `.clasp.json`.
4. In Apps Script, open **Project settings** and copy the **Script ID** into `.clasp.json`. Do not commit that file. It is listed in `.gitignore`.
5. From this folder, run `clasp push`, then `clasp deploy`.

`clasp push` sends `Code.gs`, `Logic.gs`, `Books.gs`, `Index.html`, and `appsscript.json`. It does not send the tests, the sample data, or the screenshots.

## If you change the page

The page you deploy is `Index.html`. The editable pieces are `ui/styles.css`, `ui/body.html`, `ui/client.js`, and `ui/sample.js`, plus `Logic.gs` and `Books.gs`. After a change, run:

```bash
npm run build
npm test
```

`npm test` checks the upload rules, the budget maths, and that `Index.html` matches those files.

To look at the layout with the made-up figures:

```bash
npm run demo
```

Open `http://127.0.0.1:4173/?demo=1`. That preview does not read the spreadsheet and does not send photos.
