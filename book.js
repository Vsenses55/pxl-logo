{
const $ = id => document.getElementById(id);
const root = document.documentElement, deck = $('deck'), bar = $('bar'), intro = $('intro'), contents = $('contents');
const pages = [...document.querySelectorAll('.page')];
const isDeck = matchMedia('(min-width: 1000px) and (min-height: 540px) and (min-aspect-ratio: 5/4)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
root.classList.add('js');

// The contents panel lists the same pages as the Contents page
$('toc').append(...$('book-toc').cloneNode(true).children);

// Headers marked data-letters are split into letters, each with its own turn. Screen readers still get the whole words
for (const h of document.querySelectorAll('[data-letters]')) {
  h.setAttribute('aria-label', h.innerHTML.replace(/<br>/g, ' '));
  const letters = [];
  for (const n of [...h.childNodes]) if (n.nodeType === 3) n.replaceWith(...[...n.data].map(a => {
    const i = document.createElement('i');
    i.textContent = a; i.ariaHidden = 'true';
    letters.push(i);
    return i;
  }));
  const turns = letters.map((_, i) => i);
  for (let i = turns.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [turns[i], turns[k]] = [turns[k], turns[i]]; }
  letters.forEach((l, i) => l.style.setProperty('--d', turns[i] / (letters.length - 1)));
}

// ---------- Moving between pages ----------
let current = -1;
const indexLinks = $('book-toc'), indexPage = pages.indexOf(indexLinks.closest('.page'));
function show(i) {
  if (i === current) return;
  current = i;
  const p = pages[i];
  bar.classList.toggle('light', 'light' in p.dataset);
  bar.style.setProperty('--at', getComputedStyle(p).backgroundColor);
  $('label').textContent = p.dataset.label;
  $('num').textContent = p.dataset.n;
  $('progress').style.transform = `scaleX(${(i + 1) / pages.length})`;
  $('prev').setAttribute('aria-label', i ? 'Previous page' : 'Back to the animation');
  $('next').disabled = i === pages.length - 1;
  indexLinks.inert = isDeck.matches && i !== indexPage;   // Tab skips its links while the page is off screen
  try { history.replaceState(null, '', '#' + p.id); } catch {}
}
// On desktop the deck holds its place by page number, not by a scroll position, so resizing can't move it
function go(i, jump) {
  i = Math.max(0, Math.min(pages.length - 1, i));
  if (isDeck.matches) {
    deck.classList.toggle('jump', !!jump);
    deck.style.setProperty('--page', i);
    scrollTo({ left: 0, top: 0, behavior: 'instant' });
    show(i);
  } else scrollTo({ top: pages[i].offsetTop, behavior: jump || still.matches ? 'instant' : 'smooth' });
}
const find = hash => pages.findIndex(p => '#' + p.id === hash);

// While scrolling down on phones and tablets, the page under the middle of the screen is the current one
const middle = new IntersectionObserver(list => isDeck.matches || list.forEach(e => e.isIntersecting && show(pages.indexOf(e.target))), { rootMargin: '-50% -49.9% -49.9% -50%' });
// Shapes move in when a page is first shown
const arrive = new IntersectionObserver(list => list.forEach(e => {
  if (e.isIntersecting) { e.target.classList.remove('wait'); e.target.dispatchEvent(new Event('arrive')); arrive.unobserve(e.target); }
}), { threshold: .2 });
for (const p of pages) { p.classList.add('wait'); middle.observe(p); arrive.observe(p); }

// Going back from the cover plays the animation again
const back = () => current ? go(current - 1) : playIntro();
$('prev').onclick = back;
$('next').onclick = () => go(current + 1);
$('home').onclick = () => current ? go(0) : playIntro();
addEventListener('hashchange', () => { const i = find(location.hash); if (i >= 0 && i !== current) go(i); });

// Keep the same spot in view when the window changes width or turns, or switches between the two layouts
let width = innerWidth, wasDeck = isDeck.matches, spot = 0;   // spot: how far down the current page the screen's middle is
const note = () => { const p = pages[current]; if (p) spot = (scrollY + innerHeight / 2 - p.offsetTop) / p.offsetHeight; };
addEventListener('scroll', () => {
  if (!isDeck.matches) { if (innerWidth === width) note(); return; }
  if (!scrollX && !scrollY) return;
  // The browser scrolled the deck itself, as "find in page" does: turn that into a page
  const i = pages.findIndex(p => { const r = p.getBoundingClientRect(); return r.left <= innerWidth / 2 && r.right > innerWidth / 2; });
  go(i < 0 ? current : i, true);
});
addEventListener('resize', () => {
  if (isDeck.matches) { if (!wasDeck) go(current, true); }
  else if (wasDeck) { deck.style.removeProperty('--page'); indexLinks.inert = false; go(current, true); }
  else if (innerWidth !== width) {
    const p = pages[current];
    scrollTo({ top: p.offsetTop + spot * p.offsetHeight - innerHeight / 2, behavior: 'instant' });
  }
  width = innerWidth; wasDeck = isDeck.matches;
});

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || contents.open || root.classList.contains('intro')) return;
  const onControl = e.target.closest?.('button, a');
  const step = { ArrowRight: 1, ArrowLeft: -1, ...(isDeck.matches && { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, Home: -99, End: 99 }) }[e.key]
    ?? (isDeck.matches && e.key === ' ' && !onControl ? (e.shiftKey ? -1 : 1) : 0);
  if (step) { e.preventDefault(); step === -1 ? back() : go(current + step); }
});

// One wheel turn or trackpad swipe moves one page. A swipe keeps sending events for a second or two after the fingers
// lift, so it only counts as a new one after a pause, a change of direction, or a clear pickup in speed.
let wheelAt = 0, movedAt = 0, way = 0, speed = 0, peak = 0, low = 0;
function swipe(e) {                          // 1: next, -1: back, 0: same swipe
  const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 40 : 1);
  if (!delta) return 0;
  const now = e.timeStamp, gap = now - wheelAt, dir = Math.sign(delta);
  const v = Math.abs(delta) / Math.min(100, Math.max(8, gap));
  wheelAt = now;
  let fresh = gap > 200;
  if (fresh) speed = v;
  else if (dir !== way) { if (Math.abs(delta) < 4) return 0; fresh = true; speed = v; }
  else {
    speed += (v - speed) * .35;
    if (speed > peak) peak = low = speed; else low = Math.min(low, speed);   // low: the slowest since the peak
    fresh = now - movedAt > 600 && low < peak * .35 && speed > low * 3 + .4;
  }
  if (!fresh || (dir === way && now - movedAt < 350)) return 0;
  way = dir; movedAt = now; peak = low = speed;
  return dir;
}
deck.addEventListener('wheel', e => {
  if (!isDeck.matches || e.ctrlKey) return;
  e.preventDefault();
  const dir = swipe(e);
  if (dir) dir < 0 ? back() : go(current + 1);
}, { passive: false });

// The same on large touch screens, one page per swipe
let touch;
deck.addEventListener('touchstart', e => touch = e.touches.length === 1 ? e.touches[0] : null, { passive: true });
deck.addEventListener('touchend', e => {
  if (!isDeck.matches || !touch) return;
  const end = e.changedTouches[0], x = touch.clientX - end.clientX, y = touch.clientY - end.clientY;
  const far = Math.abs(x) > Math.abs(y) ? x : y;
  touch = null;
  if (Math.abs(far) > 40) far < 0 ? back() : go(current + 1);
});

// ---------- Contents panel ----------
$('menu').onclick = () => contents.showModal();
$('close').onclick = () => contents.close();
for (const toc of [$('toc'), $('book-toc')]) toc.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a) return;
  e.preventDefault();
  contents.close();
  go(find(a.getAttribute('href')), true);
});

// ---------- Pages 5, 6, 10 and 11: every few seconds one shape glides to another cell of the grid ----------
const REST = 1500, GLIDE = 1100;    // milliseconds
for (const svg of document.querySelectorAll('[data-cell]')) {
  const CELL = +svg.dataset.cell;
  // On pages 5 and 6 the white lines show through a copy of the shapes, so each shape and its copy move together
  const shapes = [...svg.querySelectorAll('.shapes > *')], copies = shapes.map(s => s.cloneNode());
  svg.querySelector('clipPath')?.append(...copies);
  const movers = shapes.flatMap((s, i) => {
    if (!s.dataset.path) return [];
    const [x, y] = s.tagName === 'rect' ? ['x', 'y'] : ['cx', 'cy'];
    const path = s.dataset.path.split(' ').map(p => p.split(',').map(Number)), from = [+s.getAttribute(x), +s.getAttribute(y)];
    const put = (a, b) => { for (const el of [s, copies[i]]) { el.setAttribute(x, from[0] + a * CELL); el.setAttribute(y, from[1] + b * CELL); } };
    return [{ path, put, at: 0 }];
  });
  let turn = 0, raf = 0, wake = 0, run = 0;
  // Page 5: the squares rise one after another, up the steps and then the colored ones
  const build = 'build' in svg.dataset && !still.matches, FIRST = 450, EACH = 130, RISE = 450;   // milliseconds
  if (build) {
    const rise = (i, k) => { for (const el of [shapes[i], copies[i]]) { el.setAttribute('height', CELL * k); el.setAttribute('y', bottoms[i] - CELL * k); } };
    const bottoms = shapes.map(s => +s.getAttribute('y') + CELL);
    shapes.forEach((_, i) => rise(i, 0));
    svg.closest('.page').addEventListener('arrive', () => {
      const start = performance.now();
      const frame = now => {
        const t = now - start - FIRST;
        shapes.forEach((_, i) => rise(i, 1 - (1 - Math.min(1, Math.max(0, (t - i * EACH) / RISE))) ** 3));
        if (t < shapes.length * EACH + RISE) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }, { once: true });
  }
  const ease = t => t < .5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4;
  const move = () => {
    const m = movers[turn++ % movers.length], a = m.path[m.at], b = m.path[m.at = (m.at + 1) % m.path.length], start = performance.now(), id = run;
    const frame = now => {
      const t = Math.min(1, Math.max(0, (now - start) / GLIDE)), e = ease(t);
      m.put(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e);
      if (t < 1) raf = requestAnimationFrame(frame); else if (id === run) wake = setTimeout(move, REST);
    };
    raf = requestAnimationFrame(frame);
  };
  // Runs only while the page is on screen; a glide under way finishes first
  new IntersectionObserver(([e]) => {
    run++; clearTimeout(wake);
    if (e.isIntersecting && !still.matches) wake = setTimeout(move, build ? FIRST + shapes.length * EACH + RISE + 900 : 1800);
  }, { threshold: .3 }).observe(svg.closest('.page'));
}

// ---------- Color numbers follow colors.css ----------
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const read = color => {
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
};
for (const dl of document.querySelectorAll('.swatches dl')) {
  const rgb = read(getComputedStyle(dl).backgroundColor);
  const hex = rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  if (hex === dl.dataset.hex) continue;                 // unchanged: keep the numbers printed in the deck
  const [r, g, b] = rgb, max = Math.max(...rgb), d = max - Math.min(...rgb);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const hsb = [Math.round(h * 60) % 360, max ? Math.round(d / max * 100) : 0, Math.round(max / 2.55)];
  dl.querySelectorAll('dd').forEach((dd, i) => dd.textContent = [hex, hsb.join(', '), rgb.join(', ')][i]);
}

// Contrast ratios (WCAG 2) are worked out from the colors shown
const light = rgb => rgb.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0) + .05;
for (const group of document.querySelectorAll('.contrast')) for (const box of group.querySelectorAll('.samples')) {
  const back = light(read(getComputedStyle(box).backgroundColor));
  for (const sample of box.children) {
    const text = light(read(getComputedStyle(sample.firstChild).color));
    const ratio = Math.max(text, back) / Math.min(text, back);
    const pass = ratio >= +group.dataset.need;
    sample.classList.add(pass ? 'pass' : 'fail');
    sample.lastChild.textContent = `${Math.floor(ratio * 100) / 100} : 1`;
    sample.setAttribute('role', 'img');
    sample.setAttribute('aria-label', `${Math.floor(ratio * 100) / 100} to 1, ${pass ? 'use' : 'avoid'}`);
  }
}

// ---------- Opening page: the logo animation plays and waits for the BRAND BOOK button ----------
const coverLogo = PXL($('cover-logo'), { guides: false });
coverLogo.seek(coverLogo.duration());

const stage = $('pxl');
let logo, reveal, opening = 0;
// Same framing as the approved animation on wide windows; closer in on upright screens so the logo isn't tiny
function frame() {
  const upright = innerWidth < innerHeight, size = innerWidth < 600 ? 620 : 900;
  stage.classList.toggle('close', upright);
  stage.setAttribute('viewBox', upright ? `${963.3 - size / 2} ${540 - size / 2} ${size} ${size}` : '0 0 1920 1080');
}
addEventListener('resize', frame);

function playIntro() {
  cancelAnimationFrame(opening);
  intro.style.clipPath = '';
  go(0, true);
  frame();
  root.classList.remove('closing', 'leaving');
  root.classList.add('intro');
  deck.inert = bar.inert = true;
  logo ??= PXL(stage);                      // hovering or tapping the logo replays the letters
  if (still.matches) { logo.stop(logo.duration()); return; }
  logo.play();
  // The button waits until the lines have drawn and scaled down
  clearTimeout(reveal);
  root.classList.add('drawing');
  reveal = setTimeout(() => root.classList.remove('drawing'), logo.lead() * 1000);
}
// The button hides, the logo runs backwards into the center of the X, and a small square there grows into the cover.
// The square is a hole in the opening page, so the cover itself shows through it.
const DOT = 8, APPEAR = 160, HOLD = 160, GROW = 1700;   // half the square's width in the logo's units, then milliseconds
function hole(half) {                       // half: from the square's center to its corners, in pixels
  const m = stage.getScreenCTM(), x = m.a * 960 + m.e, y = m.d * 540 + m.f;
  const side = half / .6206, r = side * .209, d = side * Math.SQRT1_2, c = r * Math.SQRT1_2;   // rounded like the end of the logo's strokes
  const p = [[-d, 0], [0, -d], [d, 0], [0, d]].map(([a, b], i) => {
    const [s, t] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i], flat = a !== 0;
    const from = [x + a + s * c, y + b + t * c], to = flat ? [x + a + s * c, y + b - t * c] : [x + a - s * c, y + b + t * c];
    return `${i ? 'L' : 'M'}${from}A${r} ${r} 0 0 1 ${to}`;
  }).join('');
  intro.style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${p}Z")`;
}
function openCover() {
  const begin = performance.now();
  const tick = now => {
    const t = now - begin, dot = DOT * stage.getScreenCTM().a;
    const k = PXL.bezier([.25, .5, .35, 1], (t - APPEAR - HOLD) / GROW), full = (innerWidth + innerHeight) * .515;   // eases out: opens at once, then slows until it clears the corners of the window
    hole(Math.max(.01, k ? dot + (full - dot) * k : dot * PXL.bezier([.2, .6, .3, 1], t / APPEAR)));
    if (k > .88) { root.classList.add('leaving'); deck.inert = bar.inert = false; }   // the headline and the menu come in
    if (k < 1) opening = requestAnimationFrame(tick); else endIntro();
  };
  opening = requestAnimationFrame(tick);
}
function endIntro() {
  deck.inert = bar.inert = false;
  root.classList.remove('intro', 'closing', 'leaving', 'drawing');
  intro.style.clipPath = '';
  logo.stop(logo.duration());
}
function leaveIntro() {
  if (root.classList.contains('closing')) return;
  if (still.matches) { endIntro(); return; }
  clearTimeout(reveal);
  root.classList.add('closing');
  logo.close(openCover);
}
$('enter').onclick = leaveIntro;
addEventListener('keydown', e => {          // the right arrow also opens the book
  if (e.key !== 'ArrowRight' || !root.classList.contains('intro') || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  leaveIntro();
});
for (const type of ['wheel', 'touchmove']) intro.addEventListener(type, e => { if (!e.ctrlKey) e.preventDefault(); }, { passive: false });
$('replay').onclick = () => { contents.close(); playIntro(); };

// A link to a page opens that page. The cover, or no page at all, starts with the animation.
const first = find(location.hash);
if (first > 0) { go(first, true); show(first); }
else { show(0); playIntro(); }
}
