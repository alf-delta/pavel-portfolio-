import { syncLanguageLink } from './site.js';
import { projectArch } from './project-arch.js';

const picker = document.getElementById('services');
const tabs = [...picker.querySelectorAll('.service-tab')];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
const contour = picker.querySelector('.service-contour path');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const setService = projectArch(document.getElementById('projects'), reducedMotion);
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
    joint: tab.bottom - bounds.top,
    radius: parseFloat(getComputedStyle(tabs[0]).borderTopLeftRadius)
  };
}

// Trace the entire surface in one path so the tab and panel never have a seam.
// Both curves at each shoulder shrink as the tab approaches the outside edge.
function draw() {
  if (!geometry.width || !geometry.height) return;
  const { width, height, tabWidth, joint, radius } = geometry;
  const { top, foot, topWidth, footWidth, swell } = shape;
  const y = swell * Math.min(12, joint * 0.08);
  const left = (top - topWidth / 2) * tabWidth;
  const right = (top + topWidth / 2) * tabWidth;
  const footL = (foot - footWidth / 2) * tabWidth;
  const footR = (foot + footWidth / 2) * tabWidth;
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

function select(index, restore = false) {
  const changed = current !== index;
  const opening = current < 0;
  current = index;
  picker.classList.toggle('open', current >= 0);
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-expanded', String(i === current));
    panels[i].inert = i !== current;
  });
  if (current < 0) {
    cancelAnimationFrame(frame);
    shape = null;
  } else if (changed) {
    measure();
    moveTo(current, restore || opening);
  }
  if (!restore) {
    const url = new URL(location.href);
    url.hash = tabs[current]?.id || '';
    history.replaceState(null, '', url);
    syncLanguageLink();
    if (current >= 0 && changed) {
      // Leave the arch in view when possible. If the panel is tall, align its control.
      const top = tabs[current].getBoundingClientRect().top;
      const bottom = panels[current].getBoundingClientRect().bottom;
      const offset = Math.min(top - 12, Math.max(0, bottom - innerHeight + 12));
      if (offset) window.scrollBy({top: offset, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
    }
  }
  if (restore || changed) setService(panels[current], restore);
}

function restore() {
  const key = location.hash.slice(1);
  const index = tabs.findIndex((tab, i) => key === tab.id || key === panels[i].id);
  select(index, true);
  if (index >= 0 && key === panels[index].id) tabs[index].scrollIntoView({ block: 'nearest' });
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => {
    select(current === index ? -1 : index);
  });
  tab.addEventListener('keydown', event => {
    const keys = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (event.altKey || event.metaKey || event.ctrlKey || !Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = (keys[event.key] + tabs.length) % tabs.length;
    if (current >= 0) select(next);
    tabs[next].focus();
  });
});

restore();
window.addEventListener('hashchange', restore);
window.addEventListener('pageshow', event => {
  if (event.persisted) restore();
});
const resize = new ResizeObserver(() => {
  if (current < 0) return;
  measure();
  draw();
});
resize.observe(picker);
resize.observe(tabs[0]);
