// Keep the three strokes concentric with the top corners of the photograph.
// 150 is a semicircle for a 300-unit window. 120 leaves a 60-unit flat top.
export function projectArch(root, reducedMotion) {
  const slides = [...root.querySelectorAll('.arch-slide')];
  const lines = root.querySelector('.arch-lines path');
  const track = root.querySelector('.arch-slides');
  let options = slides;
  let current = slides[0], loaded = current;
  let generation = 0;
  let radius = 150, target = 150, animation;

  function outline(value) {
    radius = value;
    root.style.setProperty('--rx', radius / 300 * 100 + '%');
    root.style.setProperty('--ry', radius / 314 * 100 + '%');
    const center = 30 + radius;
    lines.setAttribute('d', [3, 12, 21].map(x => {
      const r = center - x;
      const arc = `A${r} ${r} 0 0 1 `;
      return `M${x} 344V${center}${arc}${center} ${x}H${360-center}${arc}${360-x} ${center}V${x === 3 ? 314 : 344}`;
    }).join(' '));
  }

  function show(next, instant = false) {
    if (next === current) return;
    cancelAnimationFrame(animation);
    const request = ++generation;
    const previous = loaded;
    const keepFocus = document.activeElement === current;
    current = next;
    target = target === 150 ? 120 : 150;
    const startRadius = radius;
    const img = next.querySelector('img');
    img.loading = 'eager';
    for (const slide of slides) {
      slide.hidden = slide !== next && slide !== previous;
      slide.inert = slide !== next;
    }
    if (keepFocus) next.focus({preventScroll: true});
    // Keep the outgoing photo underneath until the new file is decoded.
    // The incoming link and caption are usable immediately, even on slow networks.
    const photo = next.querySelector('.arch-photo');
    photo.style.opacity = 0;
    previous.querySelector('.arch-photo').style.opacity = 1;
    const finish = () => {
      outline(target);
      loaded = next;
      previous.hidden = previous !== next;
      photo.style.opacity = 1;
    };
    if (instant || reducedMotion.matches) {
      finish();
      return;
    }
    const caption = next.querySelector('.arch-caption');
    caption.animate([{opacity: .35, transform: 'translateY(3px)'}, {opacity: 1, transform: 'none'}],
      { duration: 240, easing: 'ease-out' });
    img.decode().catch(() => {}).then(() => {
      if (request !== generation) return;
      loaded = next;
      const start = performance.now();
      function animate(now) {
        const t = Math.max(0, (now - start) / 460);
        if (t >= 1 || reducedMotion.matches) return finish();
        const progress = t * t * (3 - 2 * t);
        outline(startRadius + (target - startRadius) * progress);
        if (previous !== next) photo.style.opacity = progress;
        animation = requestAnimationFrame(animate);
      }
      animation = requestAnimationFrame(animate);
    });
  }

  function browse(step) {
    const next = options[(options.indexOf(current) + step + options.length) % options.length];
    show(next);
    history.replaceState({ ...history.state, project: current.pathname }, '');
  }

  const buttons = root.querySelectorAll('[data-step]');
  for (const button of buttons) {
    button.hidden = false;
    button.addEventListener('click', () => browse(Number(button.dataset.step)));
  }
  root.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    browse(event.key === 'ArrowLeft' ? -1 : 1);
  });

  // A horizontal drag must never follow the link. Leave vertical scrolling native.
  let gesture, dragged = false;
  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  track.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    track.setPointerCapture(event.pointerId);
    gesture = null;
    dragged = true;
    browse(dx < 0 ? 1 : -1);
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
    track.addEventListener(event, () => { gesture = null; });
  }
  track.addEventListener('click', event => {
    if (dragged && event.detail) event.preventDefault();
    dragged = false;
  });

  // Use each service's real case links as the single source of membership and order.
  return function setService(panel, restore) {
    options = panel ? [...panel.querySelectorAll('.service-cases a')]
      .map(link => slides.find(slide => slide.href === link.href)).filter(Boolean) : slides;
    if (!options.length) options = slides;
    const saved = restore && options.find(slide => slide.pathname === history.state?.project);
    show(saved || (panel ? options[0] : current), restore);
  };
}
