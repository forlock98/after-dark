# After Dark

A private game for two, made to run on one iPhone. It has two modes:

- **Card Game:** 4 levels (Simple, Mid, Hard, Taboo). Before a game starts you enter both names; a coin flip decides who draws first, then you take turns. Each draw is a random card from the chosen level: Answer 45%, Action 45%, Special 10%. A card never repeats until you tap **New game**. When a level runs out of cards, its button is disabled. Your progress is saved, so closing the app is fine.
- **Inventory:** coupons (Redeem later, Keep this), Finales and photo/video/voice requests are saved to the right player's inventory automatically. Tap **Mark redeemed** when one is used. **New game** clears the names, both inventories and the deck.
- **Position Decider:** Pick a position type, location, intimacy, intensity and who leads (or leave any of them on *Any*), then tap **Generate**.
- **How it works** (the *i* button on the home screen): rules for the tally and coupons, plus guides.

## Files

| File | What it is |
|---|---|
| `cards.js` | All default cards. Edit this file to change the deck permanently. |
| `positions.js` | All positions and their filter tags. |
| `index.html`, `style.css`, `app.js` | The app itself. |
| `sw.js`, `manifest.json`, `icon-*.png` | Make it installable on the home screen and work offline. |

## Put it on GitHub Pages

1. Create a new repo on GitHub and upload everything in this folder (the files go at the top level of the repo).
2. In the repo, go to **Settings → Pages**. Under *Source*, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
3. After about a minute, the site is live at `https://<your-username>.github.io/<repo-name>/`.

> On a free GitHub account, Pages needs a **public** repo. Anyone with the link could see the site, though nobody will find it unless they know the link.

## Install on iPhone

1. Open the link in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it from the home screen. It runs full-screen and also works offline.

## Changing cards

**Option A: in the app.** Go to Home → **Manage cards**. There you can add, edit and delete cards. These changes are saved on that phone only. **Restore default cards** undoes all of them.

**Option B: in `cards.js`.** Each card is one line of text in quotes, followed by a comma:

```js
action: [
  "Kiss your partner's neck slowly for 15 seconds.",
  "Your new card goes here.",
],
```

Special cards start with a label: `Redeem later:`, `Keep this:`, `Finale:`, `Picture request:`, `Video request:`, `Voice note:` or `Punishment:`. A card for one person starts with `For her:` or `For him:` (after the label, if there is one). For step-by-step cards, put a label in square brackets before each step: `[Do] ... [Say] ...`.

Upload the changed file to GitHub, then reopen the app. It loads the newest version whenever you're online.

## Run it on your computer

```powershell
python -m http.server 3460 -d couple_game
```

Then open http://localhost:3460.
