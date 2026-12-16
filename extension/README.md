# FINE nudge (Chrome extension)

A small card that appears on Myntra and Amazon cart and checkout pages and asks you to pause before you pay.

- **10 pm to 5 am (local time):** the tired Moon asks "It's late. Still want this?" It shows the cart total if one can be read from the page, and your late-night regret rate if the FINE API returns it. **Close tab** closes the tab. **Buy anyway** turns the Moon calm, says "Okay. I'll ask tomorrow if it was worth it." for 2 seconds, then the card goes away.
- **Any other time:** the same card with no character. It shows "Before you pay", the total, and the buttons **Close tab** and **Continue to checkout**.

Esc closes the card. It respects reduced motion. It lives in a shadow root, so the shop's CSS can't change it and it can't change the shop. It loads no web fonts: it uses Manrope if it's installed and falls back to the system font otherwise.

## Install (unpacked)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this `extension/` folder.

## Try it without waiting for 10 pm

Add a flag to a Myntra or Amazon page URL:

| Flag | What it does |
| --- | --- |
| `?fine_night=1` | Show the night (Moon) card now |
| `?fine_night=0` | Show the daytime card now |
| `?fine_nudge=1` | Show now, using the real clock |
| `&fine_regret=3/4` | Pretend the API said "3 of your last 4" |

Flags also work on any page the content script runs on, not only checkout pages.

**Without installing:** serve this folder and open the preview page. It is a fake checkout page with deliberately hostile CSS.

```
cd extension
python -m http.server 5180
# http://localhost:5180/dev/preview.html?fine_night=1&fine_regret=3/4
```

## Files

- `manifest.json`: Manifest V3. Content script on myntra.com, amazon.in and amazon.com.
- `moonSvg.js`: `FINE_MOON.moonSvg(mood, size)` returns the Moon as an SVG string. It is a copy of the Moon in `client/src/components/Character.jsx` and the colours in `client/src/theme/moods.js`. **Update it if those change.** Content scripts can't use `export`, so the API is attached to `globalThis.FINE_MOON`.
- `overlay.js`: checkout detection, the card, buttons and keyboard handling.
- `background.js`: closes the tab, calls the API, and remembers "Buy anyway" purchases.
- `dev/preview.html`: dev-only test page.

## Not built yet (server side)

**Regret stats.** The background worker calls

```
GET {apiBase}/insights/late-night
Authorization: Bearer <token>
→ 200 { "regretted": 3, "total": 4 }
```

where `total` is the number of recent late-night (22:00–05:00) transactions that have a worth/regret answer, and `regretted` is how many of them were marked regret. The endpoint doesn't exist on the server yet. Until it does, or when the user has no token, the regret line is simply left out.

**Token.** The extension reads `token` (and optionally `apiBase`, default `http://127.0.0.1:8000`) from `chrome.storage.local`. There's no sign-in UI yet. For local testing, open the service worker console from `chrome://extensions` and run:

```js
chrome.storage.local.set({ token: '<your FINE access token>' })
```

**"I'll ask tomorrow".** Buy anyway saves `{ site, amount, night, at }` to `chrome.storage.local.pendingCheckins` (the last 20). It stores only the shop's hostname, never the checkout URL. Nothing reads this list yet. The app's check-in card is where it should end up.

**CORS.** The API only allows `http://localhost:5173`, so all API calls go through the background worker. Its `host_permissions` let it call `127.0.0.1:8000` and `localhost:8000`. Add the production API host there when one exists.

## Limits

- The cart total is read on a best-effort basis: known Amazon and Myntra selectors first, then any short "Total" label with a ₹ amount. If the shops change their markup, the amount line falls back to just the time.
- The card shows once per page load. Moving between cart and checkout steps in the same tab doesn't show it again.
