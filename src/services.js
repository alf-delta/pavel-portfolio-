import { syncLanguageLink } from './site.js';

const picker = document.getElementById('services');
const list = picker.querySelector('[role="tablist"]');
const tabs = [...list.querySelectorAll('[role="tab"]')];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
const count = picker.querySelector('.service-pager span');
const contour = picker.querySelector('.service-contour path');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const number = index => String(index).padStart(2, '0');
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
let current = -1;

// Coordinates in tab widths allow a transition to survive a resize or a new click.
const restingShape = index => ({
  top: index + 0.5, foot: index + 0.5, topWidth: 1, footWidth: 1, swell: 0
});
let shape, geometry, frame;

function measure() {
  const bounds = picker.getBoundingClientRect();
  const tab = tabs[0].getBoundingClientRect();
  geometry = {
    width: bounds.width,
    height: bounds.height,
    tabWidth: tab.width,
    joint: list.getBoundingClientRect().bottom - bounds.top,
    radius: parseFloat(getComputedStyle(tabs[0]).borderTopLeftRadius)
  };
}

// Trace the entire surface in one path so the tab and panel never have a seam.
// Both curves at each shoulder shrink as the tab approaches the outside edge.
function draw() {
  const { width, height, tabWidth, joint, radius } = geometry;
  const scroll = list.scrollLeft;
  const { top, foot, topWidth, footWidth, swell } = shape;
  const y = swell * Math.min(12, joint * 0.08);
  const left = (top - topWidth / 2) * tabWidth - scroll;
  const right = (top + topWidth / 2) * tabWidth - scroll;
  const footL = (foot - footWidth / 2) * tabWidth - scroll;
  const footR = (foot + footWidth / 2) * tabWidth - scroll;
  const cap = clamp(radius + swell * 13, 12, Math.min(joint * 0.4, tabWidth * 0.36));
  const bend = clamp(radius * 0.98, 15, 35) + swell * 12;
  const outer = clamp(width * 0.036, 23, 52);
  const x0 = Math.min(0, footL);
  const x1 = Math.max(width, footR);
  const scaleL = clamp(footL / (outer + bend), 0, 1);
  const scaleR = clamp((width - footR) / (outer + bend), 0, 1);
  const radiusL = outer * scaleL, radiusR = outer * scaleR;
  const curveL = bend * scaleL, curveR = bend * scaleR;
  const start = y + cap, endL = joint - curveL, endR = joint - curveR;
  const edge = 0.5 + swell * 0.14;
  const pinch = swell * 8 * Math.min(1, Math.abs(foot - top) * 4);
  // Cubic control distance for a quarter-circle, measured from its corner.
  const k = 1 - 0.552285;
  const path = [
    'M', 0, height - outer,
    'L', x0, joint + radiusL,
    'C', x0, joint + radiusL*k, x0 + radiusL*k, joint, x0 + radiusL, joint,
    'H', footL - curveL,
    'C', footL - curveL*k, joint, footL, joint - curveL*k, footL, endL,
    'C', footL, endL - (endL-start)*edge, left + pinch, start + (endL-start)*0.45, left, start,
    'C', left, y + cap*k, left + cap*k, y, left + cap, y,
    'H', right - cap,
    'C', right - cap*k, y, right, y + cap*k, right, start,
    'C', right - pinch, start + (endR-start)*0.45, footR, endR - (endR-start)*edge, footR, endR,
    'C', footR, joint - curveR*k, footR + curveR*k, joint, footR + curveR, joint,
    'H', x1 - radiusR,
    'C', x1 - radiusR*k, joint, x1, joint + radiusR*k, x1, joint + radiusR,
    'L', width, height - outer,
    'C', width, height - outer*k, width - outer*k, height, width - outer, height,
    'H', outer,
    'C', outer*k, height, 0, height - outer*k, 0, height - outer, 'Z'
  ];
  contour.setAttribute('d', path.join(' '));
}

function moveTo(index, instant) {
  cancelAnimationFrame(frame);
  const from = shape;
  const target = restingShape(index);
  const distance = from ? target.top - from.top : 0;
  const duration = 280 + clamp((Math.abs(distance) - 1) * 21, 0, 62.5);
  const start = performance.now();

  function animate(now) {
    const t = clamp((now - start) / duration, 0, 1);
    if (t === 1 || reducedMotion.matches) {
      shape = target;
    } else {
      // The foot leads the cap. Both return to the measured width at rest.
      const progress = t * t * (3 - 2 * t);
      const wave = Math.sin(Math.PI * t) ** 2 * Math.min(1, Math.abs(distance));
      const direction = Math.sign(distance);
      const mix = (a, b) => a + (b - a) * progress;
      shape = {
        top: mix(from.top, target.top) - direction * wave * 0.108,
        foot: mix(from.foot, target.foot) + direction * wave * 0.118,
        topWidth: mix(from.topWidth, 1) + wave * 0.19,
        footWidth: mix(from.footWidth, 1) + wave * 0.39,
        swell: mix(from.swell, 0) + wave
      };
      frame = requestAnimationFrame(animate);
    }
    draw();
  }

  if (instant || reducedMotion.matches || !distance) {
    shape = target;
    draw();
  } else {
    frame = requestAnimationFrame(animate);
  }
}

function reveal(instant) {
  const { tabWidth } = geometry;
  const x = current * tabWidth;
  const offset = x - list.scrollLeft;
  if (offset >= -1 && offset + tabWidth <= list.clientWidth + 1) return;
  list.scrollTo({
    left: offset < 0 ? x : x + tabWidth - list.clientWidth,
    behavior: instant || reducedMotion.matches ? 'instant' : 'smooth'
  });
}

function select(index, { instant = false, focus = false, updateURL = true } = {}) {
  current = (index + tabs.length) % tabs.length;
  tabs.forEach((tab, i) => {
    const active = i === current;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panels[i].inert = !active;
  });
  count.textContent = number(current + 1) + ' / ' + number(tabs.length);
  if (focus) tabs[current].focus({ preventScroll: true });
  measure();
  reveal(instant);
  moveTo(current, instant);
  if (updateURL) {
    history.replaceState(history.state, '', '#' + tabs[current].id);
    syncLanguageLink();
  }
}

function restore() {
  const target = tabs.findIndex(tab => tab.id === location.hash.slice(1));
  if (target >= 0 || current < 0) {
    const initial = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
    select(target >= 0 ? target : initial, { instant: true, updateURL: false });
  }
}

tabs.forEach((tab, index) => tab.addEventListener('click', () => select(index)));
list.addEventListener('keydown', event => {
  const keys = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: tabs.length - 1 };
  if (event.altKey || event.metaKey || event.ctrlKey || !Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  select(keys[event.key], { focus: true });
});
picker.querySelectorAll('[data-step]').forEach(button => {
  button.addEventListener('click', () => select(current + Number(button.dataset.step)));
});

picker.classList.add('ready');
restore();
list.addEventListener('scroll', draw, { passive: true });
window.addEventListener('hashchange', restore);
window.addEventListener('pageshow', restore);
const resize = new ResizeObserver(entries => {
  measure();
  if (entries.some(entry => entry.target === list)) reveal(true);
  draw();
});
resize.observe(picker);
resize.observe(list);
