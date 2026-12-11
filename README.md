# IPL 2027 Auction Lab

A multi-page web app for following the IPL 2027 auction: live team ratings, an auction room to record sales, a detailed analysis page for each team, and a player comparison tool. It runs entirely in the browser with no server or database, so it can be hosted free on GitHub Pages.

## Pages

| Page | What it does |
|---|---|
| `index.html` (Home) | Team ratings (chart and table) and a summary card for every team. Click a team to open its analysis. |
| `auction.html` (Auction room) | Record each sale (player, team, price). Includes the auction board set by set, live ratings, latest sales with undo, and CSV export/import. |
| `team.html?team=CSK` (Team analysis) | Editable playing XII (drag and drop or tap two players to swap; the rating and rank update as you go; Save applies it on every page, for everyone when sharing is on; Reset to automatic goes back to the most-used 12), combination check, each rating component against the league median, IPL performance, best buys still available, and the full squad. |
| `compare.html` (Compare players) | Pick up to four players and set a price for each. Shows the value to every team: rating gain, whether it can afford him, and rating points per crore. |
| `weights.html` (Weights) | Sliders for the 18 rating components with a live preview of every team's rating and rank. Save applies the new weights on every page (for everyone, with Firebase). Admins only when shared. |
| `about.html` (How it works) | The rating method and how far to trust it. |

Sales are saved in the browser by default, and every open tab updates as soon as you save one. Connect Firebase (below) and they update live on **everyone's** screen instead.

## Run it on your computer

Either:

- **Double-click `index.html`.** It opens in your browser and works offline.
- **Or serve it on localhost:** open a terminal in this folder and run `python -m http.server 8000` (`python3` on a Mac), then go to http://localhost:8000.

## Publish it free on GitHub Pages

1. Create a free account at https://github.com if you don't have one.
2. Click **New repository**. Name it, for example `ipl-auction-lab`, make it **Public**, and click **Create repository**.
3. On the new repository page, click **uploading an existing file**. Drag in everything from this folder (the `.html` files, the `assets` folder, `README.md` and `.nojekyll`), then click **Commit changes**.
4. Go to **Settings → Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, choose the **main** branch and the **/ (root)** folder, and click **Save**.
5. After a minute or two the site is live at `https://<your-username>.github.io/ipl-auction-lab/`.

To update the site later, upload the changed files to the repository again. Pages republishes automatically.

If you use git instead:

```bash
git init && git add . && git commit -m "IPL 2027 Auction Lab"
git branch -M main
git remote add origin https://github.com/<your-username>/ipl-auction-lab.git
git push -u origin main
```

Then turn on Pages as in step 4.

## Live updates (Firebase, free)

Out of the box, sales are saved in each visitor's browser. To have **one live auction shared with the people you choose**, connect a free Firebase database. It takes about 15 minutes, once.

Who sees what:
- **Anyone with the link** sees the ratings, team analysis and player comparisons (the pre-auction picture).
- **Approved accounts** (sign in with Google) also see the live auction: sales, saved XIIs and weights. Approved as **viewer** they can only watch; as **admin** they can record sales and save changes.
- **No email address is stored anywhere**: not in the website's files, not in the database records. Approvals are kept in the database, by account code.

1. **Create the project.** Go to https://console.firebase.google.com, click **Create a project**, give it a name, and finish (Google Analytics is not needed). The free Spark plan is enough.
2. **Add a web app.** On the project's home page click the **</>** (Web) icon, give it a nickname, and click **Register app** (no hosting needed). Firebase shows a `firebaseConfig = { ... }` object: copy it.
3. **Paste the config.** Open `assets/js/config.js` and replace `firebase: null` with the object you copied. These values are not passwords and are fine in a public repository; never put an email address or password in this file.
4. **Create the database.** **Build → Firestore Database → Create database**, pick a location near you (e.g. `asia-south1` Mumbai), and start in **production mode**.
5. **Publish the rules.** In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules` from this folder (no changes needed), and click **Publish**.
6. **Turn on Google sign-in.** **Build → Authentication → Get started → Sign-in method → Google → Enable**, choose a support email, and save. Under **Authentication → Settings → Authorized domains**, make sure `<your-username>.github.io` is listed and remove any domain you don't use.
7. **Upload** the files to your GitHub repository (see "Publish it free on GitHub Pages").
8. **Approve yourself** (see below).

### Approving accounts

1. The person opens the site, goes to **Auction room** and clicks **Sign in with Google**. An unapproved account sees "This account is not approved yet" and an **account code** (a string like `x7Hq2...`). They send you that code. (For yourself: it is also under **Authentication → Users → User UID** in the Firebase console.)
2. In the Firebase console: **Firestore Database → Data → Start collection** (the first time) named `roles`. Add a document whose **Document ID** is the account code, with one field: `role` (string) = `admin` or `viewer`.
3. They reload the page. To remove someone, delete their document in `roles`.

Nobody can create or change `roles` from the website; only you, in the console.

### Lock down the key (5 minutes, recommended)

The web key in `config.js` is public by design, but you can make it work only on your site:
1. Open https://console.cloud.google.com, pick the same project, go to **APIs & Services → Credentials**, and open the **Browser key** (auto created by Firebase).
2. Under **Application restrictions** choose **Websites** and add `https://<your-username>.github.io/*` (and `http://localhost:8765/*` if you test on your computer). Save.

To run a mock auction first, change `room` in `config.js` (e.g. `'mock1'`) for a separate, empty list, then change it back.

## Good to know

- **Without Firebase, sales stay in each visitor's browser.** Use **Export CSV** / **Import CSV** in the auction room to move them.
- **Back up during the auction.** Export a CSV now and then, whichever mode you use.
- **If the connection drops,** the menu shows **Offline**; the pages catch up automatically when it returns.
- **Signing out wipes this browser's copy** of the live auction, so a shared computer doesn't keep it.
- **The data is fixed at build time.** Players, squads and ratings live in `assets/data.js`, built from Cricsheet ball-by-ball data (men's T20s to 4 Dec 2026). Rating weights can be changed on the Weights page.

## Files

```
index.html, auction.html, team.html, compare.html, about.html
assets/style.css        look and layout (light and dark mode)
assets/d3.min.js        chart library (bundled, so no internet is needed)
assets/data.js          players, squads, purses, IPL records
assets/js/engine.js     rating engine (Team ratings Sheet method)
assets/js/config.js     your Firebase web settings (public; no emails or passwords)
assets/js/store.js      sales storage: this browser, or live via Firebase; CSV
firestore.rules         database rules to paste into Firebase (approved viewers read, admins write, records checked)
assets/js/ui.js         shared navigation, formatting and charts
assets/js/home.js, auction.js, team.js, compare.js, weights.js, about.js   one script per page
```
