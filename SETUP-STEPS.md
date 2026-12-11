# Moving to the secure version (about 15 minutes)

This version stores no email address anywhere, shows the live auction only to Google accounts you approve,
and includes the latest player ratings. Do the steps in order.

## 1. Save your Firebase settings
On GitHub, open your current `assets/js/config.js` and copy the whole `firebase: { ... },` line. You need it in step 4.

## 2. Delete the old repository
Your email is in the old repository's history, so a normal update would not remove it.
GitHub → your repository → **Settings → General** → scroll to **Danger Zone** → **Delete this repository** → confirm.

## 3. Create a new repository with the same name
GitHub → **New repository** → name it `iplAuction27` (same name keeps the same web address) → **Public** → **Create repository**.
Click **uploading an existing file**, drag in **everything inside the unzipped folder** (the files and the `assets` folder,
not the folder itself), and click **Commit changes**.

## 4. Put your Firebase settings back
In the new repository open `assets/js/config.js` → pencil icon (Edit) → replace `firebase: null,` with the line you copied
in step 1 → **Commit changes**. Do not add any email address to this file.

## 5. Turn on GitHub Pages
**Settings → Pages** → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → **Save**.
After a minute or two the site is back at https://sk2791.github.io/iplAuction27/

## 6. Publish the new database rules
Firebase console → your project → **Firestore Database → Rules** → delete everything → paste the contents of
`firestore.rules` from this folder (no changes needed) → **Publish**.

## 7. Approve yourself as admin
1. Open the site → **Auction room** → **Sign in with Google**. It will say "This account is not approved yet" and show an
   account code. (The code is also in Firebase console → **Authentication → Users → User UID**.)
2. Firebase console → **Firestore Database → Data** → **Start collection** → Collection ID: `roles` → Next.
3. Document ID: paste your account code. Field: `role`, type string, value `admin` → **Save**.
4. Reload the site. The Auction room shows "● Live · you can record sales".

To let someone watch: they sign in and send you their code; add a document in `roles` with their code and `role` = `viewer`
(or `admin` to let them record sales). To remove access, delete their document.

## 8. Tidy old records
Just signing in as admin (step 7) rewrites old sales, XIIs and weights without the email they used to carry.

## 9. Lock the web key to your site (recommended)
https://console.cloud.google.com → same project → **APIs & Services → Credentials** → open **Browser key** →
Application restrictions: **Websites** → add `https://sk2791.github.io/*` → **Save**.

## 10. Hide the support email on the Google sign-in screen (optional)
Google shows the support email you chose when you turned on Google sign-in. To change it:
https://console.cloud.google.com → **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding**) →
User support email → pick another address you own → **Save**.

## Check it works
- Open the site in a private window without signing in: you see ratings and analysis, the menu says "Pre-auction view",
  and no sales are shown.
- Sign in with your account: the menu says "Live" and the sales appear.
- Press **Ctrl+Shift+R** (Cmd+Shift+R on a Mac) if a page still looks old.
