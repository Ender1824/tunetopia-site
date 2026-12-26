// Lets visitors tune the dial on the home page. Without this file the needle just sweeps.
(() => {
  const dial = document.querySelector('.dial');
  const glass = dial?.querySelector('.glass');
  const needle = dial?.querySelector('.needle');
  const readout = dial?.querySelector('.readout span');
  const marks = [...(dial?.querySelectorAll('.scale span') ?? [])];
  // The "On the dial" list further down the page is the only list of stations.
  const stations = [...document.querySelectorAll('.stations .st')].map(el => {
    const [name, genre] = el.querySelector('span').textContent.split(' · ');
    return { mhz: parseFloat(el.querySelector('b').textContent), name, genre };
  });
  if (!glass || !needle || !readout || marks.length < 2 || !stations.length) return;

  const REACH = 0.5; // MHz either side of a station where it comes in
  const LOW = parseFloat(marks[0].textContent);
  const HIGH = parseFloat(marks.at(-1).textContent);
  let mhz = null; // null until someone tunes
  let points;

  // Read positions from the printed numbers, so the needle always agrees with them.
  const measure = () => {
    points = marks.map(m => ({ mhz: parseFloat(m.textContent), x: m.offsetLeft + m.offsetWidth / 2 }));
  };
  const convert = (value, from, to) => {
    let i = 1;
    while (i < points.length - 1 && value > points[i][from]) i++;
    const a = points[i - 1], b = points[i];
    return a[to] + (value - a[from]) / (b[from] - a[from]) * (b[to] - a[to]);
  };
  const clamp = v => Math.min(HIGH, Math.max(LOW, Math.round(v * 10) / 10));
  const toX = f => convert(f, 'mhz', 'x');
  const toMhz = x => clamp(convert(x, 'x', 'mhz'));
  const inGlass = clientX => clientX - glass.getBoundingClientRect().left - glass.clientLeft;
  const needleX = () => { const r = needle.getBoundingClientRect(); return inGlass(r.left + r.width / 2); };
  const nearest = f => stations.reduce((a, b) => Math.abs(b.mhz - f) < Math.abs(a.mhz - f) ? b : a);
  const stationAt = f => { const s = nearest(f); return Math.abs(s.mhz - f) <= REACH + 0.001 ? s : null; };

  // A real range input gives keyboards and screen readers a slider they already know.
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: LOW, max: HIGH, step: 0.1 });
  slider.value = (LOW + HIGH) / 2;
  slider.setAttribute('aria-label', 'Radio dial');
  slider.setAttribute('aria-valuetext', 'Not tuned to a station');

  const place = () => { needle.style.transform = `translateX(${toX(mhz)}px)`; };

  const tune = (f, glide = false) => {
    if (mhz === null) {
      const x = needleX();
      dial.classList.add('tuned'); // stops the sweep
      needle.style.transform = `translateX(${x}px)`;
      needle.getBoundingClientRect(); // so a glide starts from where the sweep was
    }
    mhz = clamp(f);
    dial.classList.toggle('glide', glide);
    place();
    dial.style.setProperty('--turn', `${Math.round((mhz - LOW) * 13.5 - 135)}deg`);

    const s = stationAt(mhz);
    dial.classList.toggle('on-air', !!s);
    const top = document.createElement('b');
    top.textContent = s ? `${s.mhz} ${s.name}` : mhz.toFixed(1);
    readout.replaceChildren(top, s ? s.genre : 'between stations');
    slider.value = mhz;
    slider.setAttribute('aria-valuetext', s ? `${s.mhz} FM, ${s.name}, ${s.genre}` : `${mhz.toFixed(1)} FM, between stations`);
  };
  const settle = () => tune(stationAt(mhz)?.mhz ?? mhz, true);

  // Arrow keys and screen reader swipes go to the next station in that direction.
  slider.addEventListener('input', () => {
    const v = parseFloat(slider.value);
    const from = mhz ?? toMhz(needleX());
    const before = mhz ?? (LOW + HIGH) / 2;
    const next = v <= LOW ? stations[0]
      : v >= HIGH ? stations.at(-1)
      : v > before ? stations.find(s => s.mhz > from) ?? stations.at(-1)
      : stations.findLast(s => s.mhz < from) ?? stations[0];
    tune(next.mhz);
  });

  // The focus ring is for keyboard use; a mouse drag doesn't need it.
  slider.addEventListener('keydown', () => dial.classList.remove('by-pointer'));
  slider.addEventListener('blur', () => dial.classList.remove('by-pointer'));

  let drag = null;
  glass.addEventListener('pointerdown', e => {
    if (drag || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
    if (e.pointerType === 'mouse') {
      e.preventDefault();
      glass.setPointerCapture(e.pointerId);
      slider.focus({ preventScroll: true }); // so the arrow keys carry on from here
      dial.classList.add('by-pointer');
      tune(toMhz(inGlass(e.clientX)), true);
    }
  });
  glass.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    if (!drag.moving) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      // A finger may be scrolling the page, so wait until it clearly moves sideways.
      if (e.pointerType === 'mouse' ? !dx : dx < 6 || dx <= dy) return;
      drag.moving = true;
      glass.setPointerCapture(e.pointerId);
    }
    tune(toMhz(inGlass(e.clientX)));
  });
  glass.addEventListener('pointerup', e => {
    if (e.pointerId !== drag?.id) return;
    const tapped = !drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10;
    if (tapped) tune(toMhz(inGlass(e.clientX)), true);
    if (tapped || drag.moving) settle();
    drag = null;
  });
  glass.addEventListener('pointercancel', e => {
    if (e.pointerId !== drag?.id) return;
    if (drag.moving) settle();
    drag = null;
  });

  measure();
  dial.removeAttribute('role');
  dial.removeAttribute('aria-label');
  dial.querySelector('.scale').setAttribute('aria-hidden', 'true');
  readout.setAttribute('aria-hidden', 'true'); // the slider says the same thing
  readout.textContent = 'FM · drag to tune';
  glass.append(slider);
  dial.classList.add('live');
  new ResizeObserver(() => {
    measure();
    dial.classList.remove('glide');
    if (mhz !== null) place();
  }).observe(glass);
})();
