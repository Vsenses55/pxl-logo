{
const $ = id => document.getElementById(id);
const root = document.documentElement, deck = $('deck'), bar = $('bar'), intro = $('intro'), contents = $('contents');
const pages = [...document.querySelectorAll('.page')];
const isDeck = matchMedia('(min-width: 1000px) and (min-height: 540px) and (min-aspect-ratio: 5/4)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
root.classList.add('js');

// The contents panel lists the same pages as the Contents page
$('toc').append(...$('book-toc').cloneNode(true).children);

// ---------- Moving between pages ----------
let current = -1;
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
  try { history.replaceState(null, '', '#' + p.id); } catch {}
}
function go(i, jump) {
  i = Math.max(0, Math.min(pages.length - 1, i));
  const behavior = jump || still.matches ? 'instant' : 'smooth';
  if (isDeck.matches) deck.scrollTo({ left: pages[i].offsetLeft, behavior });
  else scrollTo({ top: pages[i].offsetTop, behavior });
}
const find = hash => pages.findIndex(p => '#' + p.id === hash);

// The page under the middle of the screen is the current one
const middle = new IntersectionObserver(list => list.forEach(e => e.isIntersecting && show(pages.indexOf(e.target))), { rootMargin: '-50% -49.9% -49.9% -50%' });
// Shapes move in when a page is first shown
const arrive = new IntersectionObserver(list => list.forEach(e => {
  if (e.isIntersecting) { e.target.classList.remove('wait'); arrive.unobserve(e.target); }
}), { threshold: .2 });
for (const p of pages) { p.classList.add('wait'); middle.observe(p); arrive.observe(p); }

// Going back from the cover plays the animation again
const back = () => current ? go(current - 1) : playIntro();
$('prev').onclick = back;
$('next').onclick = () => go(current + 1);
$('home').onclick = () => current ? go(0) : playIntro();
addEventListener('hashchange', () => { const i = find(location.hash); if (i >= 0 && i !== current) go(i); });

// Keep the same page in view when the window changes size or turns
let settle;
addEventListener('resize', () => {
  const keep = current;
  if (!isDeck.matches && !settle && deck.dataset.mode === 'scroll') return;
  clearTimeout(settle);
  settle = setTimeout(() => { settle = 0; go(keep, true); deck.dataset.mode = isDeck.matches ? 'deck' : 'scroll'; }, 80);
});
deck.dataset.mode = isDeck.matches ? 'deck' : 'scroll';

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || contents.open || root.classList.contains('intro')) return;
  const onControl = e.target.closest?.('button, a');
  const step = { ArrowRight: 1, ArrowLeft: -1, ...(isDeck.matches && { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, Home: -99, End: 99 }) }[e.key]
    ?? (isDeck.matches && e.key === ' ' && !onControl ? (e.shiftKey ? -1 : 1) : 0);
  if (step) { e.preventDefault(); step === -1 ? back() : go(current + step); }
});

// One wheel turn or trackpad swipe moves one page; the swipe's fading tail is ignored
let lastWheel = 0, lastSize = 0, locked = 0;
function newSwipe(e) {
  const now = e.timeStamp, size = Math.abs(e.deltaY) * (e.deltaMode ? 40 : 1);
  const fresh = now - lastWheel > 160 || size > lastSize * 1.5 + 8 || (size >= 80 && size >= lastSize);
  lastWheel = now; lastSize = size;
  if (!fresh || now < locked || size < 4) return false;
  locked = now + 800;
  return true;
}
deck.addEventListener('wheel', e => {
  if (!isDeck.matches || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  if (newSwipe(e)) e.deltaY < 0 ? back() : go(current + 1);
}, { passive: false });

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

// ---------- Intro: the logo animation plays, holds, and makes way for the cover ----------
const coverLogo = PXL($('cover-logo'), { guides: false });
coverLogo.seek(coverLogo.duration());

const stage = $('pxl'), HOLD = 700, FADE = 350;          // milliseconds
let logo, timer;
// Same framing as the approved animation on wide windows; closer in on upright screens so the logo isn't tiny
function frame() {
  const upright = innerWidth < innerHeight, size = innerWidth < 600 ? 620 : 900;
  stage.classList.toggle('close', upright);
  stage.setAttribute('viewBox', upright ? `${963.3 - size / 2} ${540 - size / 2} ${size} ${size}` : '0 0 1920 1080');
}
addEventListener('resize', frame);

function playIntro() {
  clearTimeout(timer);
  go(0, true);
  frame();
  root.classList.remove('leaving');
  root.classList.add('intro');
  logo ??= PXL(stage, { hover: false });
  logo.play(() => timer = setTimeout(leaveIntro, HOLD));
}
function leaveIntro() {
  if (root.classList.contains('leaving')) return;
  clearTimeout(timer);
  root.classList.add('leaving');
  timer = setTimeout(() => {
    root.classList.remove('intro', 'leaving');
    logo.stop(logo.duration());
  }, still.matches ? 0 : FADE);
}
// A click, key, scroll or swipe moves on to the cover
intro.addEventListener('click', leaveIntro);
addEventListener('keydown', e => {
  if (!root.classList.contains('intro') || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || e.key === 'Shift') return;
  e.preventDefault();
  leaveIntro();
});
intro.addEventListener('wheel', e => { e.preventDefault(); if (newSwipe(e)) leaveIntro(); }, { passive: false });
intro.addEventListener('touchmove', e => { e.preventDefault(); leaveIntro(); }, { passive: false });
$('replay').onclick = () => { contents.close(); playIntro(); };

// A link to a page opens that page. The cover, or no page at all, starts with the animation.
const first = find(location.hash);
if (first > 0) { go(first, true); show(first); }
else { show(0); if (!still.matches) playIntro(); }
}
