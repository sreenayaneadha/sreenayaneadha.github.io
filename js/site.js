// Portfolio interactions: the self-revising email on the home page and the FAIR simulation on the projects page.
(() => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Home: original draft vs revision ---------- */
  const revise = document.querySelector('.revise');
  if (revise) {
    const buttons = revise.querySelectorAll('[data-show]');
    const label = revise.querySelector('.revise__label');
    const cuts = revise.querySelectorAll('.cut');
    let timer = 0;

    const setState = (state) => {
      revise.dataset.state = state;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === state)));
      if (label) label.textContent = state === 'original' ? 'The draft I was asked to fix' : 'The version I sent back';
    };

    // Strike each noisy phrase in turn, then fade to the revision.
    const playRevision = () => {
      clearTimeout(timer);
      if (still) { setState('revised'); return; }
      setState('original');
      revise.classList.remove('is-striking');
      void revise.offsetWidth; // restart the strike animation
      cuts.forEach((c, i) => c.style.setProperty('--i', i));
      timer = setTimeout(() => {
        revise.classList.add('is-striking');
        timer = setTimeout(() => setState('revised'), 260 * cuts.length + 700);
      }, 900);
    };

    buttons.forEach((b) => b.addEventListener('click', () => {
      clearTimeout(timer);
      if (b.dataset.show === 'revised' && revise.dataset.state === 'original') { playRevision(); return; }
      revise.classList.remove('is-striking');
      setState(b.dataset.show);
    }));

    // Play once when the hero is first seen.
    revise.classList.add('is-ready');
    playRevision();
  }

  /* ---------- Projects: FAIR Monte Carlo ---------- */
  const sim = document.querySelector('[data-sim]');
  if (sim) {
    const YEARS = 10000, BINS = 32;
    const $ = (s) => sim.querySelector(s);
    const freq = $('#sim-freq'), typ = $('#sim-typ'), max = $('#sim-max');
    const svg = $('[data-hist]');
    const NS = 'http://www.w3.org/2000/svg';

    const money = (k) => {
      if (k >= 1000) return '$' + (k / 1000).toFixed(k >= 10000 ? 0 : 1) + 'M';
      return '$' + Math.round(k) + 'K';
    };

    // Poisson count of attacks in a year (Knuth; lambda stays small here).
    const poisson = (lambda) => {
      const L = Math.exp(-lambda); let k = 0, p = 1;
      do { k++; p *= Math.random(); } while (p > L);
      return k - 1;
    };
    // Triangular loss per attack, from the inverse CDF.
    const triangular = (a, m, b) => {
      const u = Math.random(), f = (m - a) / (b - a);
      return u < f ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
    };

    const run = () => {
      const lambda = +freq.value;
      const mode = +typ.value;
      if (+max.value <= mode) max.value = String(Math.min(+max.max, Math.ceil((mode + 50) / 50) * 50));
      const hi = +max.value, lo = mode * 0.2;
      $('#sim-freq-out').textContent = String(lambda);
      $('#sim-typ-out').textContent = money(mode);
      $('#sim-max-out').textContent = money(hi);

      const years = new Float64Array(YEARS);
      let zero = 0, sum = 0;
      for (let y = 0; y < YEARS; y++) {
        const n = poisson(lambda); let t = 0;
        for (let i = 0; i < n; i++) t += triangular(lo, mode, hi);
        years[y] = t; sum += t; if (n === 0) zero++;
      }
      const sorted = Float64Array.from(years).sort();
      const p90 = sorted[Math.floor(YEARS * 0.9)];
      const top = sorted[Math.floor(YEARS * 0.995)] || 1;

      $('[data-out="mean"]').textContent = money(sum / YEARS);
      $('[data-out="p90"]').textContent = money(p90);
      $('[data-out="zero"]').textContent = (zero / YEARS * 100).toFixed(1) + '%';
      $('[data-out="range"]').textContent = 'Axis runs from $0 to ' + money(top) + '; the rarest 0.5% of years are off the chart.';

      // Histogram
      const counts = new Array(BINS).fill(0);
      for (let y = 0; y < YEARS; y++) { const b = Math.floor(years[y] / top * BINS); if (b < BINS) counts[b]++; }
      const peak = Math.max(...counts) || 1;
      const W = 600, H = 220, bw = W / BINS;
      svg.replaceChildren();
      counts.forEach((c, i) => {
        const h = Math.max(c ? 2 : 0, (c / peak) * (H - 8));
        const r = document.createElementNS(NS, 'rect');
        r.setAttribute('x', (i * bw + 1).toFixed(1));
        r.setAttribute('y', (H - h).toFixed(1));
        r.setAttribute('width', (bw - 2).toFixed(1));
        r.setAttribute('height', h.toFixed(1));
        r.setAttribute('class', 'hist__bar');
        svg.appendChild(r);
      });
      const x = Math.min(W - 1, p90 / top * W);
      const line = document.createElementNS(NS, 'rect');
      line.setAttribute('x', (x - 1).toFixed(1)); line.setAttribute('y', '0');
      line.setAttribute('width', '2'); line.setAttribute('height', String(H));
      line.setAttribute('class', 'hist__mark');
      svg.appendChild(line);
      svg.setAttribute('aria-label', `Chart: simulated annual losses. Average ${money(sum / YEARS)}, 1-in-10-year loss ${money(p90)}.`);
    };

    let queued = 0;
    const schedule = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(run); };
    [freq, typ, max].forEach((el) => el.addEventListener('input', schedule));
    $('[data-sim-run]').addEventListener('click', run);
    run();
  }

  /* ---------- Slides: annotated viewer ---------- */
  const deck = document.querySelector('[data-deck]');
  if (deck) {
    const thumbs = [...deck.querySelectorAll('.deck__thumbs button')];
    const img = deck.querySelector('[data-deck-img]');
    const tag = deck.querySelector('[data-deck-tag]');
    const title = deck.querySelector('[data-deck-title]');
    const text = deck.querySelector('[data-deck-text]');
    const count = deck.querySelector('[data-deck-count]');
    const prev = deck.querySelector('[data-deck-prev]');
    const next = deck.querySelector('[data-deck-next]');
    const rail = deck.querySelector('.deck__thumbs');
    let current = 0;

    const show = (i) => {
      current = Math.max(0, Math.min(thumbs.length - 1, i));
      const t = thumbs[current];
      const src = t.querySelector('img').getAttribute('src');
      if (img.getAttribute('src') !== src) {
        img.classList.add('is-loading');
        img.onload = () => img.classList.remove('is-loading');
        img.src = src;
      }
      img.alt = `Slide ${t.dataset.n}: ${t.dataset.title}`;
      tag.dataset.kind = t.dataset.kind;
      tag.textContent = t.dataset.kind === 'works' ? 'What works' : 'What I would change';
      title.textContent = t.dataset.title;
      text.textContent = t.dataset.note;
      count.textContent = `Slide ${t.dataset.n} of ${thumbs.length}`;
      thumbs.forEach((b, j) => b.setAttribute('aria-current', String(j === current)));
      prev.disabled = current === 0;
      next.disabled = current === thumbs.length - 1;
      // keep the active thumbnail in view without moving the page
      const left = t.parentElement.offsetLeft - rail.offsetLeft;
      if (left < rail.scrollLeft || left + t.offsetWidth > rail.scrollLeft + rail.clientWidth) {
        rail.scrollTo({ left: left - rail.clientWidth / 2 + t.offsetWidth / 2, behavior: still ? 'auto' : 'smooth' });
      }
      // warm the next slide
      const n = thumbs[current + 1];
      if (n) { const pre = new Image(); pre.src = n.querySelector('img').getAttribute('src'); }
    };

    thumbs.forEach((b, i) => b.addEventListener('click', () => show(i)));
    prev.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    deck.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
    });
    show(0);
  }

  /* ---------- Goals: highlight the weakness a goal answers ---------- */
  document.querySelectorAll('[data-for]').forEach((goal) => {
    const target = document.getElementById(goal.dataset.for);
    if (!target) return;
    const on = () => target.classList.add('is-linked');
    const off = () => target.classList.remove('is-linked');
    goal.addEventListener('mouseenter', on); goal.addEventListener('mouseleave', off);
    goal.addEventListener('focusin', on); goal.addEventListener('focusout', off);
  });

  /* ---------- One reveal: bars grow and the timeline settles when scrolled into view ---------- */
  const reveals = document.querySelectorAll('[data-meters], [data-reveal]');
  if (reveals.length && !still && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.3 });
    reveals.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.85) return; // already on screen: leave it as it is
      el.classList.add('is-armed');
      io.observe(el);
    });
  }
})();
