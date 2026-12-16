/*
 * FINE Moon, as a plain SVG string for the extension overlay.
 *
 * A line-for-line copy of the Moon in client/src/components/Character.jsx
 * (kind "moon"): same 0 0 100 100 viewBox, gradient, blur, body, crescent,
 * craters and faces, with the face offset (4, 0). The mood colours are copied
 * from client/src/theme/moods.js. Keep the three in step if the app changes.
 *
 * Content scripts are classic scripts, so this file can't use `export`. It
 * puts its API on globalThis.FINE_MOON instead, and overlay.js reads it there.
 * (A content script's globals live in the extension's isolated world, so the
 * shop's own scripts never see them.)
 */
(function (root) {
  'use strict'

  // Copied from client/src/theme/moods.js
  var MOODS = {
    Happy:       { c1: '#FFC4CF', c2: '#FFE0C7', motion: 'bob' },
    Stressed:    { c1: '#F09AA8', c2: '#D9A0C8', motion: 'shake' },
    Anxious:     { c1: '#C9B6EE', c2: '#B8C6F2', motion: 'jitter' },
    Bored:       { c1: '#D9C6EA', c2: '#C9C4E0', motion: 'slow' },
    Sad:         { c1: '#A9C2F0', c2: '#C9D6F5', motion: 'sink' },
    Excited:     { c1: '#FFE58A', c2: '#FFC2D6', motion: 'bounce' },
    Angry:       { c1: '#F09AA8', c2: '#D9A0C8', motion: 'shake' },
    Calm:        { c1: '#F4C6D9', c2: '#C8C8F0', motion: 'slow' },
    Tired:       { c1: '#DCCFE0', c2: '#C3CCE2', motion: 'sink' },
    Celebratory: { c1: '#FFB0DA', c2: '#FFE6A3', motion: 'bounce' },
  }

  var INK = '#2a1830'
  var PINK_MOUTH = '#e2708f'
  var FACE_OFFSET = [4, 0] // the Moon's face sits a little right of centre

  function swirl(cx, cy) {
    return 'M' + cx + ' ' + cy + ' a.5 .5 0 0 1 1 0 a1 1 0 0 1 -2 0 a1.5 1.5 0 0 1 3 0 a2 2 0 0 1 -4 0'
  }

  var happyEyes = '<path d="M39 48.5 l5 3 l-5 3 M61 48.5 l-5 3 l5 3"/>'

  // Copied from FACES in Character.jsx
  var FACES = {
    Calm: {
      eyes: '<path d="M38.5 51.5 q3 3 6 0 M55.5 51.5 q3 3 6 0"/>',
      mouth: '<path d="M48.5 57.5 q1.5 1.6 3 0"/>',
    },
    Happy: {
      eyes: happyEyes,
      mouth: '<path d="M47.5 56.5 q2.5 3 5 0"/>',
    },
    Celebratory: {
      eyes: happyEyes,
      mouth: '<path d="M46.5 56 h7 q-3.5 6 -7 0z" fill="' + PINK_MOUTH + '"/>',
      extra:
        '<g fill="#fff" stroke="none">' +
        '<circle cx="67" cy="40" r="1.5"/>' +
        '<circle cx="71.5" cy="45" r="1"/>' +
        '</g>',
    },
    Excited: {
      blink: true,
      eyes:
        '<g fill="' + INK + '" stroke="none">' +
        '<circle cx="42" cy="51" r="2.2"/>' +
        '<circle cx="58" cy="51" r="2.2"/>' +
        '</g>',
      mouth: '<ellipse cx="50" cy="58.5" rx="1.9" ry="2.5" fill="' + PINK_MOUTH + '"/>',
    },
    Stressed: {
      eyes: '<path d="' + swirl(41.5, 51) + ' ' + swirl(57.5, 51) + '" stroke-width="1.2"/>',
      mouth: '<path d="M44 59 l2 -1.4 l2 1.4 l2 -1.4 l2 1.4 l2 -1.4 l2 1.4"/>',
    },
    Anxious: {
      blink: true,
      eyes:
        '<g>' +
        '<circle cx="42" cy="51" r="2.6" fill="#fff"/>' +
        '<circle cx="58" cy="51" r="2.6" fill="#fff"/>' +
        '<circle cx="42" cy="51.4" r="1.2" fill="' + INK + '" stroke="none"/>' +
        '<circle cx="58" cy="51.4" r="1.2" fill="' + INK + '" stroke="none"/>' +
        '</g>',
      mouth: '<path d="M48 58.5 h4"/>',
    },
    Tired: {
      eyes: '<path d="M39 50.5 l6 1.6 M61 50.5 l-6 1.6"/>',
      mouth: '<path d="M48 58.5 h4"/>',
    },
    Bored: {
      blink: true,
      eyes: '<g><circle cx="42" cy="51" r="1.9"/><circle cx="58" cy="51" r="1.9"/></g>',
      mouth: '<path d="M47 58.5 h6"/>',
    },
    Sad: {
      blink: true,
      eyes:
        '<g fill="' + INK + '" stroke="none">' +
        '<circle cx="42" cy="51" r="1.5"/>' +
        '<circle cx="58" cy="51" r="1.5"/>' +
        '</g>',
      mouth: '<path d="M47.5 59 q2.5 -2 5 0"/>',
      extra: '<path d="M58.5 54 v4.5" stroke="#8fb3ff"/>',
    },
  }
  FACES.Angry = FACES.Stressed

  function pickMood(mood) {
    return Object.prototype.hasOwnProperty.call(MOODS, mood) ? mood : 'Calm'
  }

  // Random suffix so our ids can't clash with ids on the shop's page.
  function randomSuffix() {
    var bytes = new Uint8Array(6)
    crypto.getRandomValues(bytes)
    return Array.prototype.map.call(bytes, function (b) { return b.toString(16).padStart(2, '0') }).join('')
  }

  /** The Moon as an SVG string, drawn exactly like <Character kind="moon">. */
  function moonSvg(mood, size) {
    var name = pickMood(mood)
    var palette = MOODS[name]
    var face = FACES[name]
    var px = Number(size) > 0 ? Number(size) : 96
    var suffix = randomSuffix()
    var gradId = 'fine-moon-grad-' + suffix
    var blurId = 'fine-moon-blur-' + suffix

    return (
      '<svg viewBox="0 0 100 100" width="' + px + '" height="' + px + '"' +
      ' style="overflow:visible;display:block" aria-hidden="true" focusable="false">' +
        '<defs>' +
          '<linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0.15" stop-color="' + palette.c1 + '"/>' +
            '<stop offset="0.9" stop-color="' + palette.c2 + '"/>' +
          '</linearGradient>' +
          '<filter id="' + blurId + '" x="-20%" y="-20%" width="140%" height="140%">' +
            '<feGaussianBlur stdDeviation="1.4"/>' +
          '</filter>' +
        '</defs>' +
        '<g filter="url(#' + blurId + ')">' +
          '<circle cx="50" cy="55" r="35" fill="url(#' + gradId + ')"/>' +
          '<path d="M50 20 A35 35 0 0 0 50 90 A26 35 0 0 1 50 20 Z" fill="#3b2559" opacity=".12"/>' +
          '<circle cx="62" cy="38" r="3.2" fill="#fff" opacity=".3"/>' +
          '<circle cx="70" cy="70" r="2.3" fill="#fff" opacity=".3"/>' +
        '</g>' +
        '<g transform="translate(' + FACE_OFFSET[0] + ' ' + FACE_OFFSET[1] + ')"' +
        ' stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
          '<g class="' + (face.blink ? 'fine-eyes fine-eyes--blink' : 'fine-eyes') + '">' + face.eyes + '</g>' +
          face.mouth +
          (face.extra || '') +
        '</g>' +
      '</svg>'
    )
  }

  /** The motion name for a mood (bob, slow, bounce, shake, jitter, sink). */
  function motionFor(mood) {
    return MOODS[pickMood(mood)].motion
  }

  /**
   * The Moon with its ground shadow and motion classes, the same layering as
   * Character.jsx. Needs MOON_CSS in the same shadow root.
   */
  function moonFigure(mood, size) {
    var px = Number(size) > 0 ? Number(size) : 96
    var motion = motionFor(mood)
    return (
      '<div class="fine-char" style="width:' + px + 'px;height:' + px + 'px">' +
        '<div class="fine-char-shadow fine-char-shadow--' + motion + '"></div>' +
        '<div class="fine-char-body fine-motion--' + motion + '">' + moonSvg(mood, px) + '</div>' +
      '</div>'
    )
  }

  // Copied from Character.css, with class names prefixed. It goes inside the
  // overlay's shadow root, so neither side's styles can reach the other.
  var MOON_CSS = [
    '.fine-char { position: relative; display: inline-block; flex-shrink: 0; }',
    '.fine-char-shadow { position: absolute; left: 20%; right: 20%; bottom: -4%; height: 10%;',
    '  border-radius: 50%; background: rgba(80, 64, 90, 0.16); filter: blur(5px); }',
    '.fine-char-shadow--bob  { animation: fine-char-shadow 3.2s ease-in-out infinite; }',
    '.fine-char-shadow--slow { animation: fine-char-shadow 5.5s ease-in-out infinite; }',
    '@keyframes fine-char-shadow { 0%, 100% { transform: scale(1); } 50% { transform: scale(0.9); } }',
    '.fine-char-body { position: relative; transform-origin: 50% 90%; }',
    '.fine-motion--bob    { animation: fine-bob 3.2s ease-in-out infinite; }',
    '.fine-motion--slow   { animation: fine-bob 5.5s ease-in-out infinite; }',
    '.fine-motion--bounce { animation: fine-bounce 1s ease-in-out infinite; }',
    '.fine-motion--shake  { animation: fine-shake 0.35s ease-in-out infinite alternate; }',
    '.fine-motion--jitter { animation: fine-jitter 0.12s linear infinite alternate; }',
    '.fine-motion--sink   { animation: fine-sink 4s ease-in-out infinite; }',
    '@keyframes fine-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }',
    '@keyframes fine-bounce {',
    '  0%, 100% { transform: translateY(0) scale(1, 1); }',
    '  15% { transform: translateY(0) scale(1.08, 0.92); }',
    '  45% { transform: translateY(-8px) scale(0.94, 1.07); }',
    '  75% { transform: translateY(0) scale(1.06, 0.94); }',
    '  90% { transform: translateY(0) scale(0.99, 1.01); }',
    '}',
    '@keyframes fine-shake { from { transform: rotate(-4deg); } to { transform: rotate(4deg); } }',
    '@keyframes fine-jitter { from { transform: translate(-1px, 0.5px); } to { transform: translate(1px, -0.5px); } }',
    '@keyframes fine-sink {',
    '  0%, 100% { transform: translateY(2px) rotate(-3deg); }',
    '  50% { transform: translateY(6px) rotate(-5deg); }',
    '}',
    '.fine-eyes { transform-box: fill-box; transform-origin: center; }',
    '.fine-eyes--blink { animation: fine-blink 4.6s ease-in-out infinite; }',
    '@keyframes fine-blink { 0%, 95%, 100% { transform: scaleY(1); } 96.5% { transform: scaleY(0.1); } }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .fine-char, .fine-char * { animation: none !important; transition: none !important; }',
    '}',
  ].join('\n')

  root.FINE_MOON = {
    moonSvg: moonSvg,
    moonFigure: moonFigure,
    motionFor: motionFor,
    MOODS: MOODS,
    MOON_CSS: MOON_CSS,
  }
})(globalThis)
