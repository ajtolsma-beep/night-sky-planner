// ---------------------------------------------------------------- phones and tablets
// Pinch to zoom in every view: two fingers become the same zoom-about-a-point the mouse wheel does, centred
// between the fingers. One finger still drags; a tap still goes to what's under it; a long press says what it is.
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
// Phones have 3x screens and small GPUs: draw at no more than 2x there.
const DPR = () => Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 2 : 4);

// el: the element whose wheel handler zooms. rate: that handler's zoom per wheel unit (exp(-dy * rate)).
// onStart: cancel the one-finger drag the first finger began. onEnd: the fingers lifted.
// onTwist(deg): the two fingers turned by deg (clockwise on screen) since the last move.
const PINCH_ELS = [];
function addPinch(el, rate, onStart, onEnd, onTwist) {
  const pts = new Map();
  PINCH_ELS.push(el);
  // A touch inside a nested view (the space or moons view over the sky) belongs to that view's own handler.
  const mine = e => e.pointerType === 'touch' && !PINCH_ELS.some(o => o !== el && el.contains(o) && o.contains(e.target));
  let pinch = false, dPrev = 0, aPrev = 0;
  const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const ang = () => { const [a, b] = [...pts.values()]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const mid = () => { const [a, b] = [...pts.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  el.addEventListener('pointerdown', e => {
    if (!mine(e)) return;
    // The first finger of a new gesture: forget any finger whose lift was missed, or every drag would look like a pinch.
    if (e.isPrimary) { pts.clear(); pinch = false; }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size >= 2) {
      if (!pinch) { pinch = true; dPrev = gap(); aPrev = ang(); onStart && onStart(); }
      e.stopImmediatePropagation();
    }
  }, true);
  el.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (!pinch) return;
    e.stopImmediatePropagation();
    if (pts.size < 2) return;
    const d = gap(); if (!(d > 0 && dPrev > 0)) { dPrev = d; return; }
    const [x, y] = mid(), dy = -Math.log(d / dPrev) / rate;
    dPrev = d;
    if (onTwist) { const a = ang(); let da = (a - aPrev) * 180 / Math.PI; aPrev = a; da = ((da + 540) % 360) - 180; if (da) onTwist(da); }
    if (Math.abs(dy) < 0.01) return;
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, deltaMode: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }, true);
  const end = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pinch) { e.stopImmediatePropagation(); if (pts.size === 0) { pinch = false; onEnd && onEnd(); } else if (pts.size >= 2) { dPrev = gap(); aPrev = ang(); } }
  };
  el.addEventListener('pointerup', end, true);
  el.addEventListener('pointercancel', end, true);
}

// The phone layout: the settings panel becomes a drawer over the sky, opened from a button.
const PHONE = matchMedia('(max-width: 820px)');
function phoneLayout() {
  const on = PHONE.matches, side = document.getElementById('side'), info = document.getElementById('info');
  document.body.classList.toggle('phone', on);
  // The readouts under the sky move into the drawer, where they don't eat the view.
  const home = document.querySelector('main');
  if (on && info.parentNode !== side) side.insertBefore(info, side.children[1]);
  if (!on && info.parentNode !== home) home.appendChild(info);
  if (!on) document.body.classList.remove('drawer');
  window.dispatchEvent(new Event('resize'));
}
function toggleDrawer(open) {
  const on = open ?? !document.body.classList.contains('drawer');
  document.body.classList.toggle('drawer', on);
  document.getElementById('menuBtn').textContent = on ? '✕ Close' : '☰ Settings';
  if (on && typeof map !== 'undefined' && map.invalidateSize) setTimeout(() => map.invalidateSize(), 250);
}
