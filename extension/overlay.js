/*
 * FINE nudge overlay, the content script for Myntra and Amazon checkout pages.
 *
 * From 22:00 to 05:00 local time it shows the tired Moon and asks "It's late.
 * Still want this?". At other times it shows the plain daytime card, with no
 * character.
 *
 * Everything lives in a shadow root on a host element with `all: initial`, so
 * the shop's CSS can't reach in and ours can't leak out. No web fonts are
 * loaded on the shop's page: Manrope is used only if it is already installed,
 * otherwise system-ui.
 *
 * Test flags (add to the page URL):
 *   ?fine_night=1   show now, night version
 *   ?fine_night=0   show now, daytime version
 *   ?fine_nudge=1   show now on any page this script runs on, real clock
 *   ?fine_regret=3/4  pretend the API said "3 of your last 4" (night line)
 */
(function () {
  'use strict'

  if (window.__fineNudgeLoaded) return
  window.__fineNudgeLoaded = true

  var MOON = globalThis.FINE_MOON
  var HOST_TAG = 'fine-nudge-root'
  var STATS_TIMEOUT_MS = 1200
  var BUY_ANYWAY_MS = 2000

  var params = new URLSearchParams(location.search)
  var nightFlag = params.get('fine_night') // '1' | '0' | null
  var forced = nightFlag === '1' || nightFlag === '0' || params.get('fine_nudge') === '1'

  var shown = false // once per page load, even across in-page navigation

  // ─── When to show ──────────────────────────────────────────────────────────

  function isNight(date) {
    var h = date.getHours()
    return h >= 22 || h < 5
  }

  function isCheckoutPage(loc) {
    var host = loc.hostname
    var path = loc.pathname
    if (/(^|\.)myntra\.com$/.test(host)) {
      return /^\/checkout\//.test(path) // /checkout/cart, /checkout/address, /checkout/payment
    }
    if (/(^|\.)amazon\.(in|com)$/.test(host)) {
      return (
        /^\/gp\/buy\//.test(path) ||
        /^\/checkout\//.test(path) ||
        /^\/gp\/cart\/view\.html/.test(path) ||
        /^\/cart\/?$/.test(path)
      )
    }
    return false
  }

  // ─── Reading the cart total (best effort) ──────────────────────────────────

  var AMOUNT_SELECTORS = [
    // Amazon checkout and cart
    '#subtotals-marketplace-table .grand-total-price',
    '.grand-total-price',
    '#sc-subtotal-amount-buybox',
    '#sc-subtotal-amount-activecart',
    // Myntra price summary
    '.priceDetail-base-total',
    '[class*="priceDetail-base-total"]',
  ]

  var RUPEES = /(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i
  var TOTAL_LABEL = /\b(order total|total amount|grand total|amount payable|subtotal|total)\b/i

  function parseRupees(text) {
    var m = RUPEES.exec(text || '')
    if (!m) return null
    var n = Number(m[1].replace(/,/g, ''))
    return isFinite(n) && n > 0 ? n : null
  }

  function findAmount() {
    for (var i = 0; i < AMOUNT_SELECTORS.length; i++) {
      var el = document.querySelector(AMOUNT_SELECTORS[i])
      var n = el && parseRupees(el.textContent)
      if (n) return n
    }
    // Fall back to a short element labelled "Total" with a rupee amount near it.
    var candidates = document.querySelectorAll('span, div, td, th, dt, dd, p, b, strong, li')
    for (var j = 0; j < candidates.length && j < 4000; j++) {
      var c = candidates[j]
      var text = c.textContent
      if (!text || text.length > 80 || !TOTAL_LABEL.test(text)) continue
      var found = parseRupees(text) || (c.parentElement && c.parentElement.textContent.length < 160 && parseRupees(c.parentElement.textContent))
      if (found) return found
    }
    return null
  }

  function formatRupees(n) {
    var whole = Math.round(n) === n
    return '₹' + n.toLocaleString('en-IN', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    })
  }

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }

  // ─── Talking to the background worker ──────────────────────────────────────

  function send(message) {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
          resolve(null)
          return
        }
        chrome.runtime.sendMessage(message, function (response) {
          // Reading lastError marks it handled, so Chrome doesn't log it.
          if (chrome.runtime.lastError) resolve(null)
          else resolve(response === undefined ? null : response)
        })
      } catch {
        resolve(null) // extension reloaded or context gone
      }
    })
  }

  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise(function (r) { setTimeout(function () { r(null) }, ms) })])
  }

  function validStats(s) {
    if (!s || typeof s !== 'object') return null
    var r = Number(s.regretted)
    var t = Number(s.total)
    if (!Number.isInteger(r) || !Number.isInteger(t) || t <= 0 || r < 0 || r > t) return null
    return { regretted: r, total: t }
  }

  function getLateNightStats() {
    var fake = params.get('fine_regret')
    if (fake && /^\d+\/\d+$/.test(fake)) {
      var parts = fake.split('/')
      return Promise.resolve(validStats({ regretted: Number(parts[0]), total: Number(parts[1]) }))
    }
    return withTimeout(send({ type: 'fine:late-night-stats' }), STATS_TIMEOUT_MS).then(validStats)
  }

  function regretLine(stats) {
    if (!stats) return ''
    if (stats.total === 1) {
      return stats.regretted ? 'You regretted your last late-night buy.' : ''
    }
    return 'You regretted ' + stats.regretted + ' of your last ' + stats.total + ' late-night buys.'
  }

  // ─── Styles (only inside the shadow root) ──────────────────────────────────

  var CSS = [
    // Inherited properties (font, colour, letter-spacing, …) still flow from
    // the page into a shadow tree. Reset them at the host.
    ':host { all: initial; }',
    '*, *::before, *::after { box-sizing: border-box; }',
    '.card {',
    '  width: 340px; max-width: calc(100vw - 48px);',
    '  max-height: calc(100vh - 48px); overflow: auto;',
    '  background: #FFFFFF; color: #16131C;',
    '  border: 1px solid #EFEAF6; border-radius: 28px;',
    '  box-shadow: 0 12px 32px rgba(59, 37, 89, 0.08);',
    '  padding: 24px;',
    '  font-family: Manrope, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;',
    '  font-size: 14px; font-weight: 400; line-height: 1.45; letter-spacing: normal;',
    '  text-align: left; -webkit-font-smoothing: antialiased;',
    '  animation: fine-card-in 200ms ease-out both;',
    '}',
    '.card:focus { outline: none; }',
    '.card.is-leaving { animation: fine-card-out 160ms ease-in both; }',
    '@keyframes fine-card-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }',
    '@keyframes fine-card-out { from { opacity: 1; } to { opacity: 0; transform: translateY(8px); } }',
    '.moon { display: flex; justify-content: center; margin: 0 0 16px; }',
    '.moon > .fine-char { animation: fine-fade 250ms ease both; }',
    '@keyframes fine-fade { from { opacity: 0; } to { opacity: 1; } }',
    '.title { margin: 0; font-size: 18px; font-weight: 700; line-height: 1.3; color: #16131C; }',
    '.night .title { text-align: center; }',
    '.line { margin: 8px 0 0; font-size: 14px; color: #6B6478; }',
    '.night .line { text-align: center; }',
    '.line strong { color: #16131C; font-weight: 600; }',
    '.actions { display: flex; flex-direction: column; gap: 8px; margin-top: 20px; }',
    'button {',
    '  appearance: none; margin: 0; cursor: pointer;',
    '  font: inherit; font-size: 14px; font-weight: 600; line-height: 1;',
    '  width: 100%; border-radius: 9999px;',
    '  transition: filter 120ms ease, background-color 120ms ease;',
    '}',
    '.primary { height: 48px; border: 0; border-radius: 16px; background: #3B2559; color: #FFFFFF; }',
    '.outline { height: 44px; border: 1px solid #E2DCEC; background: transparent; color: #16131C; }',
    '@media (hover: hover) {',
    '  .primary:hover { filter: brightness(0.94); }',
    '  .outline:hover { background: #F7F5FB; }',
    '}',
    'button:focus-visible { outline: 2px solid #3B2559; outline-offset: 2px; }',
    '.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;',
    '  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .card, .card.is-leaving, .moon > .fine-char { animation: none !important; }',
    '  button { transition: none; }',
    '}',
  ].join('\n')

  // ─── The overlay ───────────────────────────────────────────────────────────

  var host = null
  var card = null
  var restoreFocusTo = null
  var hideTimer = null

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function makeHost() {
    var el = document.createElement(HOST_TAG)
    // Inline !important beats anything the shop's stylesheets can say about us.
    var s = el.style
    s.setProperty('all', 'initial', 'important')
    s.setProperty('position', 'fixed', 'important')
    s.setProperty('right', '24px', 'important')
    s.setProperty('bottom', '24px', 'important')
    s.setProperty('z-index', '2147483647', 'important')
    s.setProperty('display', 'block', 'important')
    return el
  }

  function onKeydown(e) {
    if (e.key === 'Escape' && card) {
      hide()
    }
  }

  function show(opts) {
    if (host) return
    host = makeHost()
    var root = host.attachShadow({ mode: 'open' })
    var night = opts.night
    var amountText = opts.amount ? formatRupees(opts.amount) : ''
    var titleId = 'fine-title'

    var html = '<style>' + CSS + '\n' + (MOON ? MOON.MOON_CSS : '') + '</style>'
    html += '<div class="card ' + (night ? 'night' : 'day') + '" role="dialog" aria-label="FINE nudge" tabindex="-1">'

    if (night) {
      var time = formatTime(new Date())
      var first = amountText
        ? 'That’s <strong>' + escapeHtml(amountText) + '</strong> at ' + escapeHtml(time) + '.'
        : 'It’s ' + escapeHtml(time) + '.'
      var regret = regretLine(opts.stats)
      html +=
        '<div class="moon">' + (MOON ? MOON.moonFigure('Tired', 72) : '') + '</div>' +
        '<p class="title" id="' + titleId + '" aria-live="polite">It’s late. Still want this?</p>' +
        '<div class="details">' +
          '<p class="line">' + first + (regret ? ' ' + escapeHtml(regret) : '') + '</p>' +
          '<div class="actions">' +
            '<button type="button" class="primary" data-action="close-tab">Close tab</button>' +
            '<button type="button" class="outline" data-action="buy-anyway">Buy anyway</button>' +
          '</div>' +
        '</div>'
    } else {
      var dayLine = amountText
        ? 'This cart comes to <strong>' + escapeHtml(amountText) + '</strong>. Is it a want or a need?'
        : 'Is this a want or a need?'
      html +=
        '<p class="title" id="' + titleId + '">Before you pay</p>' +
        '<p class="line">' + dayLine + '</p>' +
        '<div class="actions">' +
          '<button type="button" class="primary" data-action="close-tab">Close tab</button>' +
          '<button type="button" class="outline" data-action="continue">Continue to checkout</button>' +
        '</div>'
    }
    html += '</div>'
    root.innerHTML = html

    card = root.querySelector('.card')
    card.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('button[data-action]')
      if (!btn) return
      var action = btn.getAttribute('data-action')
      if (action === 'close-tab') closeTab()
      else if (action === 'buy-anyway') buyAnyway(root, opts)
      else hide()
    })

    // Appended to <html>, not <body>, so a transformed body can't trap
    // position: fixed.
    document.documentElement.appendChild(host)
    document.addEventListener('keydown', onKeydown, true)

    restoreFocusTo = document.activeElement
    var primary = root.querySelector('.primary')
    if (primary) primary.focus({ preventScroll: true })
  }

  function closeTab() {
    send({ type: 'fine:close-tab' }).then(function () {
      // If the tab is still here (no extension context, e.g. the preview
      // page), just get out of the way.
      hide()
    })
  }

  function buyAnyway(root, opts) {
    send({
      type: 'fine:remember-buy',
      amount: opts.amount || null,
      night: true,
    })

    var moon = root.querySelector('.moon')
    if (moon && MOON) moon.innerHTML = MOON.moonFigure('Calm', 72)

    var title = root.querySelector('.title')
    title.textContent = 'Okay. I’ll ask tomorrow if it was worth it.'

    var details = root.querySelector('.details')
    if (details) details.remove()
    card.focus({ preventScroll: true }) // focus was on a button that's now gone

    hideTimer = setTimeout(hide, BUY_ANYWAY_MS)
  }

  function hide() {
    if (!host) return
    clearTimeout(hideTimer)
    document.removeEventListener('keydown', onKeydown, true)

    var leavingHost = host
    var leavingCard = card
    host = null
    card = null

    // Give focus back only if it's still inside our overlay.
    if (document.activeElement === leavingHost && restoreFocusTo && restoreFocusTo.focus && document.contains(restoreFocusTo)) {
      try { restoreFocusTo.focus({ preventScroll: true }) } catch { /* element gone */ }
    }
    restoreFocusTo = null

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      leavingHost.remove()
      return
    }
    leavingCard.classList.add('is-leaving')
    setTimeout(function () { leavingHost.remove() }, 170)
  }

  // ─── Start ─────────────────────────────────────────────────────────────────

  function maybeShow() {
    if (shown) return
    if (!forced && !isCheckoutPage(location)) return
    shown = true

    var night = nightFlag === '1' || (nightFlag !== '0' && isNight(new Date()))
    var amount = findAmount()

    if (!night) {
      show({ night: false, amount: amount })
      return
    }
    getLateNightStats().then(function (stats) {
      show({ night: true, amount: amount, stats: stats })
    })
  }

  maybeShow()

  // Myntra and Amazon move between cart and checkout steps without a full page
  // load, and a content script can't see the page's own history calls. Poll
  // the URL until we've shown once.
  var lastHref = location.href
  var watcher = setInterval(function () {
    if (shown) {
      clearInterval(watcher)
      return
    }
    if (location.href !== lastHref) {
      lastHref = location.href
      maybeShow()
    }
  }, 1000)

  // Exposed for the preview page only.
  window.__fineNudge = { show: show, hide: hide, findAmount: findAmount, isNight: isNight, isCheckoutPage: isCheckoutPage }
})()
