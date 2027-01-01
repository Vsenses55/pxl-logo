// The PXL logo animation. The letters' timing, easing and shapes are the approved ones; it can draw into any SVG
// that has .guides and .ink groups, and takes its colors from colors.css.
const PXL = (() => {
  const FPS = 30000 / 1001;                 // the reference video's frame rate
  const K = 'var(--black)', R = 'var(--red)', G = 'var(--green)', B = 'var(--blue)';

  // ---------- Timing, in frames of the reference video ----------
  const TRAVEL = 11.8, TAIL = 5.1;             // a stroke's travel time; how far its tail trails its head
  const LETTERS = 43.3, DRAW = 20.9;        // when P, X and L start drawing, and for how long
  const SETTLE = 60, END = 69;              // the last few pixels ease the round tips into square ends

  const PULL = 11;                          // on hover: how long the letters take to clear before they replay

  // Every stroke follows a centerline and is clipped to its Illustrator shape.
  // from/to: distance along the centerline at the start and end of the move.
  const travel = (id, color, at, d) => ({ id, color, at, d, dur: TRAVEL, tail: TAIL, from: 3.2, to: 192, ease: [.33, 0, .67, 1] });
  const draw = (id, color, d, from, to, fill, ease) => ({ id, color, at: LETTERS, d, dur: DRAW, from, to, fill, ease });
  const SOFT = [.35, 0, .07, 1];
  const STROKES = [
    travel('ring-r', R, .2,  'M953.4 533.4L922.16 502.16L884.32 540L922.16 577.84L953.4 546.6'),
    travel('ring-g', G, 5.1, 'M966.6 533.4L997.84 502.16L960 464.32L922.16 502.16L953.4 533.4'),
    travel('ring-b', B, 10.25, 'M966.6 533.4L997.84 502.16L1035.68 540L997.84 577.84L966.6 546.6'),
    travel('ring-k', K, 26.1, 'M953.4 546.6L922.16 577.84L960 615.68L997.84 577.84L966.6 546.6'),
    draw('x-r', R, 'M959.1 539.1L912 492', 9.5, 50.9, 8.5, SOFT),
    draw('x-g', G, 'M960.9 539.1L1008 492', 8.6, 52, 7.5, SOFT),
    draw('x-b', B, 'M960.9 540.9L1008 588', 9.2, 51.4, 8, SOFT),
    draw('x-k', K, 'M959.1 540.9L912 588', 10.6, 50.5, 9, SOFT),
    draw('p', K, 'M776.3 500.2H832.2A23 23.1 0 0 1 832.2 546.4H787.7V594', 9.6, 194.6, 18, SOFT),
    draw('l', K, 'M1072.33 488.8V580.1H1153', 11.3, 150.5, 14, SOFT),
  ];

  // Guide lines [x1, y1, x2, y2]. Lengths vary on purpose, so they read as loose construction lines.
  // A fifth value makes a line dashed: 0 starts on a full dash, 3 starts on a half dash.
  const SHRINK = 1.1;                       // seconds the lines take to scale down to size
  const DASH = 6;                           // length of each dash and each gap
  const lines = [
    // horizontal
    [730.9, 495.2, 1201.8, 495.2],
    [690.5, 527.6, 1217, 527.6],
    [749.9, 540, 1181.9, 540, 3],
    [714.6, 552.4, 864.6, 552.4, 0],
    [730.9, 584.8, 1217, 584.8],
    // vertical
    [781.3, 466.5, 781.3, 613.5, 0],
    [794.1, 426.3, 794.1, 633.5, 0],
    [960, 466.5, 960, 613.5],
    [1066, 466.5, 1066, 628.5, 0],
    [1078.7, 446.5, 1078.7, 608.5, 0],
    [1145.4, 466.5, 1145.4, 613.5],
    // diagonal
    [856, 444.9, 1024.6, 613.5],
    [895.3, 466.5, 1053, 624.2],
    [1052, 439.3, 877.7, 613.6],
    [1042.3, 466.5, 879, 629.8],
  ];

  // ---------- Easing ----------
  const bezier = ([a, b, c, d], x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = .5;
    for (let i = 0; i < 24; i++) {
      t = (lo + hi) / 2;
      if (3 * a * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + t ** 3 < x) lo = t; else hi = t;
    }
    return 3 * b * t * (1 - t) ** 2 + 3 * d * t * t * (1 - t) + t ** 3;
  };


  const create = (svg, settings) => {
  const opts = { guides: true, guideScale: 3, leadIn: 3.2, hover: true, speed: 1, ...settings };

  // ---------- Build the SVG ----------
  const add = (parent, attrs) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const k in attrs) p.setAttribute(k, attrs[k]);
    parent.append(p);
    return p;
  };
  const ink = svg.querySelector('.ink'), guideLayer = svg.querySelector('.guides');
  const strokes = STROKES.map(s => ({ ...s }));
  for (const s of strokes) {
    s.el = add(ink, { d: s.d, style: `stroke:${s.color}`, 'clip-path': `url(#c-${s.id})` });
    s.len = s.el.getTotalLength();
  }
  const guides = lines.map(([x1, y1, x2, y2, phase], i) => {
    const dashed = phase !== undefined;
    const el = add(guideLayer, dashed ? { 'stroke-dasharray': DASH } : {});
    const reach = Math.hypot((x1 + x2) / 2 - 960, (y1 + y2) / 2 - 540) / 235;   // 0 at the center, 1 at the edge
    // The lines draw one after another in three groups: across, down, then diagonal
    const group = y1 === y2 ? 0 : x1 === x2 ? 1 : 2, nth = lines.slice(0, i).filter(o => (o[1] === o[3] ? 0 : o[0] === o[2] ? 1 : 2) === group).length;
    const from = [0, .6, 1.3][group] + nth * .1;
    return { el, x1, y1, x2, y2, phase, dashed, flip: i % 2, len: Math.hypot(x2 - x1, y2 - y1), reach, from };
  });
  // Show a guide between two fractions of its length. The dashes stay in place while the line grows.
  const showGuide = (g, tail, head) => {
    const on = head > tail;
    g.el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    const [a, b] = g.flip ? [1 - head, 1 - tail] : [tail, head];
    const at = k => `${(g.x1 + (g.x2 - g.x1) * k).toFixed(2)} ${(g.y1 + (g.y2 - g.y1) * k).toFixed(2)}`;
    g.el.setAttribute('d', `M${at(a)}L${at(b)}`);
    if (g.dashed) g.el.setAttribute('stroke-dashoffset', (g.phase + a * g.len).toFixed(2));
  };
  // Keep the guides one screen pixel thick, and finer on small screens
  let zoom = 1;
  const thin = () => guideLayer.setAttribute('stroke-width', Math.min(2.5, svg.viewBox.baseVal.width / (svg.clientWidth || 1920)) / zoom);
  new ResizeObserver(thin).observe(svg);
  thin();

  // Show the part of a path between two distances
  const trim = (el, a, b, gap) => {
    const on = b > a;
    el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    el.setAttribute('stroke-dasharray', `${(b - a).toFixed(4)} ${gap}`);
    el.setAttribute('stroke-dashoffset', (-a).toFixed(4));
  };

  // ---------- Draw one moment (t in seconds) ----------
  const lead = () => opts.guides ? opts.leadIn : 0;
  const duration = () => lead() + (END + (opts.guides ? 10 : 0)) / FPS;
  let shown = 0, pulling = false;           // the moment on screen, in frames; pulling: the first part of a hover replay
  function drawStroke(s, f) {               // f: frames since the first color appears
    const settle = bezier([.4, 0, .4, 1], (f - SETTLE) / (END - SETTLE));
    const at = start => {
      const e = bezier(s.ease, (f - start) / s.dur);
      return s.from + (s.to - s.from) * e + (s.fill || 0) * settle;
    };
    if (f <= s.at) return trim(s.el, 0, 0, 999);
    const gone = s.tail && f >= s.at + s.tail + s.dur - .5;
    const tail = s.tail && f > s.at + s.tail ? at(s.at + s.tail) + 1.6 : 0;
    trim(s.el, tail, gone ? 0 : Math.min(at(s.at), s.len), 999);
  }
  function seek(t) {
    const f = shown = (t - lead()) * FPS;
    pulling = false;
    for (const s of strokes) drawStroke(s, f);
    if (opts.guides) {                      // the lines are drawn larger, then ease to size just before the first color
      const big = svg.viewBox.baseVal.width < 1000 ? Math.min(opts.guideScale, 2.4) : opts.guideScale;   // upright screens are framed closer already
      zoom = big + (1 - big) * bezier([.6, 0, .15, 1], (t - (lead() - SHRINK)) / SHRINK);
      guideLayer.setAttribute('transform', `translate(960 540) scale(${zoom}) translate(-960 -540)`);
      thin();
    }
    for (const g of guides) {
      if (!opts.guides) { showGuide(g, 0, 0); continue; }
      const head = bezier([.5, 0, .1, 1], (t - g.from) / .8);
      const tail = bezier([.6, 0, .2, 1], (f - LETTERS - 4 - (1 - g.reach) * 8) / 22);
      showGuide(g, tail, head);
    }
  }

  // ---------- Hover: replays the whole logo without the guide lines, which only appear in the intro ----------
  const hoverLength = () => (PULL + END) / FPS;
  function seekHover(t) {
    const f = t * FPS;
    pulling = f < PULL;
    shown = pulling ? f : f - PULL;
    for (const s of strokes) {
      if (f >= PULL) drawStroke(s, f - PULL);
      else if (!s.tail) trim(s.el, 0, s.len * (1 - bezier([.5, 0, .5, 1], f / PULL)), 999);   // letters draw back in
    }
  }

  // ---------- Playback: runs once, then holds on the logo ----------
  let raf = 0, busy = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function run(draw, length, done) {
    cancelAnimationFrame(raf);
    busy = true;
    let time = 0, last = performance.now();
    const tick = now => {
      time += Math.max(0, now - last) / 1000 * opts.speed; last = now;
      draw(Math.min(time, length));
      if (time < length) raf = requestAnimationFrame(tick); else { busy = false; done?.(); }
    };
    draw(0);
    raf = requestAnimationFrame(tick);
  }
  // Runs the letters backwards until the four lines of the X meet in the center, from whatever is on screen
  function close(done) {
    const from = Math.min(shown, END), finish = () => { busy = true; done(); };   // stays busy, so hovering can't restart it
    if (pulling) run(t => seekHover(from / FPS + t), (PULL - from) / FPS, finish);
    else if (from <= 0) run(() => {}, .3, finish);        // only the guide lines so far: they fade out
    else if (from < LETTERS) run(t => { for (const s of strokes) drawStroke(s, from + t * FPS * 2); }, (LETTERS - from) / FPS / 2, finish);   // the colored lines are already on their way to the center
    else run(t => { for (const s of strokes) drawStroke(s.id === 'p' || s.id === 'l' ? { ...s, from: 0 } : s, from - t * FPS); }, (from - LETTERS) / FPS, finish);
  }
  const play = done => run(seek, duration(), done);
  function stop(t) { cancelAnimationFrame(raf); busy = false; seek(t); }

  // Never restarts halfway through a replay
  svg.querySelector('.hit')?.addEventListener('pointerenter', () => {
    if (opts.hover && !busy && !still.matches) run(seekHover, hoverLength());
  });
  return { play, stop, close, seek, duration, lead };
  };
  return Object.assign(create, { bezier });
})();
