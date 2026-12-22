(() => {
  'use strict';

  let lenis = null;

  /* ---------- Mobile menu ---------- */
  const toggle = document.querySelector('[data-menu-toggle]');
  const nav = document.querySelector('[data-menu]');
  if (toggle && nav) {
    const header = toggle.closest('header');
    const page = document.querySelectorAll('body > main, body > footer');
    const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

    const setOpen = (open, returnFocus) => {
      if (open === isOpen()) return;
      if (open && header) nav.style.setProperty('--nav-top', `${header.getBoundingClientRect().bottom}px`);
      toggle.setAttribute('aria-expanded', String(open));
      nav.toggleAttribute('data-open', open);
      document.documentElement.style.overflow = open ? 'hidden' : '';
      page.forEach((el) => { el.inert = open; });
      if (lenis) open ? lenis.stop() : lenis.start();
      if (!open && returnFocus) toggle.focus();
    };

    toggle.addEventListener('click', () => setOpen(!isOpen()));
    // Links to another page leave the menu open until that page replaces it: a close
    // animation would freeze halfway when navigation starts. Anything that keeps
    // this page on screen (anchors, tel:, new tab) closes the menu.
    nav.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;
      const newTab = link.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey;
      const samePageAnchor = link.hash && link.href.split('#')[0] === location.href.split('#')[0];
      const leavesPage = /^https?:$/.test(link.protocol) && !newTab && !samePageAnchor;
      if (!leavesPage) setOpen(false);
    });
    // Back button can restore this page from memory with the menu still open
    addEventListener('pageshow', (e) => {
      if (!e.persisted || !isOpen()) return;
      nav.style.transition = 'none';
      setOpen(false);
      nav.getBoundingClientRect();
      nav.style.transition = '';
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) setOpen(false, true);
    });
    addEventListener('resize', () => {
      if (isOpen() && header) nav.style.setProperty('--nav-top', `${header.getBoundingClientRect().bottom}px`);
    });
    matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
  }

  /* ---------- Mega menu ---------- */
  const desktopMq = matchMedia('(min-width: 1024px)');
  for (const root of document.querySelectorAll('[data-mega]')) {
    const btn = root.querySelector('[data-mega-toggle]');
    if (!btn) continue;
    let closeTimer = 0;
    let hoverOpenedAt = -Infinity;

    const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
    const panel = root.querySelector('[data-mega-panel]');
    // Desktop: the panel sits at the header's bottom edge, below the trigger.
    // The gap between them is bridged by the trigger (see _mega-menu.scss) so the
    // pointer can travel down to the panel without the menu closing.
    const measureGap = () => {
      if (!panel) return;
      const gap = panel.getBoundingClientRect().top - btn.getBoundingClientRect().bottom;
      root.style.setProperty('--mega-gap', `${Math.max(0, gap)}px`);
    };
    const setOpen = (open) => {
      clearTimeout(closeTimer);
      if (open) measureGap();
      btn.setAttribute('aria-expanded', String(open));
    };
    addEventListener('resize', () => { if (isOpen()) measureGap(); });
    const isMouseDesktop = (e) => e.pointerType === 'mouse' && desktopMq.matches;

    btn.addEventListener('click', () => {
      // A click right after hover-open should not immediately close it
      if (isOpen() && performance.now() - hoverOpenedAt < 500) return;
      setOpen(!isOpen());
    });

    // Desktop hover intent; the delay lets the pointer cross the header gap to the panel
    root.addEventListener('pointerenter', (e) => {
      if (!isMouseDesktop(e)) return;
      clearTimeout(closeTimer);
      if (!isOpen()) { setOpen(true); hoverOpenedAt = performance.now(); }
    });
    root.addEventListener('pointerleave', (e) => {
      if (!isMouseDesktop(e) || !isOpen()) return;
      closeTimer = setTimeout(() => setOpen(false), 250);
    });

    root.addEventListener('keydown', (e) => {
      // Mobile: Escape falls through and closes the whole nav panel
      if (e.key !== 'Escape' || !isOpen() || !desktopMq.matches) return;
      setOpen(false);
      btn.focus();
    });
    root.addEventListener('focusout', (e) => {
      if (desktopMq.matches && isOpen() && !root.contains(e.relatedTarget)) setOpen(false);
    });
    document.addEventListener('click', (e) => {
      if (desktopMq.matches && isOpen() && !root.contains(e.target)) setOpen(false);
    });
    desktopMq.addEventListener('change', () => setOpen(false));
  }

  /* ---------- Smooth scroll ---------- */
  const motionOk = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Touch devices (phones and tablets) keep native scrolling
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  if (hasGsap) gsap.registerPlugin(ScrollTrigger);

  if (window.Lenis && motionOk && !isTouch) {
    lenis = new Lenis({ duration: 1.1, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    if (hasGsap) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  }

  /* ---------- Map embed ----------
     The iframe swallows touch swipes and wheel events (the latter bypass Lenis
     and make scrolling stutter). The map starts non-interactive and is enabled
     by clicking/tapping it; it turns off again when the pointer leaves or the
     user taps elsewhere. */
  document.querySelectorAll('[data-map]').forEach((map) => {
    const hint = map.querySelector('[data-map-activate]');
    if (!hint) return;
    if (!isTouch) hint.textContent = 'Click to use map';
    const deactivate = () => map.removeAttribute('data-active');
    map.addEventListener('click', () => map.setAttribute('data-active', ''));
    map.addEventListener('mouseleave', deactivate);
    document.addEventListener('pointerdown', (e) => {
      if (!map.contains(e.target)) deactivate();
    });
  });

  /* ---------- Weather widget ----------
     Third-party and heavy, so it loads only when the visitor scrolls near it. */
  const weather = document.querySelector('[data-weather]');
  if (weather) {
    const loadWeather = () => {
      const script = document.createElement('script');
      script.id = 'weatherwidget-io-js';
      script.src = 'https://weatherwidget.io/js/widget.min.js';
      document.body.append(script);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        loadWeather();
      }, { rootMargin: '600px 0px' });
      io.observe(weather);
    } else {
      loadWeather();
    }
  }

  /* ---------- Parallax ---------- */
  function parallax() {
    document.querySelectorAll('[data-parallax]').forEach((el) => {
      const speed = parseFloat(el.dataset.parallax) || 0.2;
      const trigger = el.closest('[data-parallax-trigger]') || el.parentElement;

      gsap.fromTo(
        el,
        { y: () => -speed * window.innerHeight * 0.5 },
        {
          y: () => speed * window.innerHeight * 0.5,
          ease: 'none',
          scrollTrigger: {
            trigger,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
            invalidateOnRefresh: true,
          },
        }
      );
    });
  }

  if (hasGsap && motionOk) parallax();

  /* ---------- Hero load entrance ---------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const owned = [];
  const EASE = 'cubic-bezier(0.2, 0.7, 0.1, 1)';

  const finishAll = () => {
    for (const a of owned) { try { a.finish(); } catch (_) { a.cancel(); } }
    owned.length = 0;
  };
  reduced.addEventListener('change', () => { if (reduced.matches) finishAll(); });

  const hero = document.querySelector('[data-hero]');
  const canAnimate =
    hero && !reduced.matches && typeof Element.prototype.animate === 'function' &&
    document.visibilityState !== 'hidden' &&
    hero.getBoundingClientRect().top < innerHeight && hero.getBoundingClientRect().bottom > 0 &&
    scrollY < 40;

  if (canAnimate) {
    const play = (el, keyframes, opts) => {
      if (!el) return;
      const a = el.animate(keyframes, { fill: 'backwards', easing: EASE, ...opts });
      owned.push(a);
      a.onfinish = () => { const i = owned.indexOf(a); if (i > -1) owned.splice(i, 1); };
    };

    // No opacity fade: hiding the hero after first paint delays LCP
    const copy = [...hero.querySelectorAll('[data-hero-copy]')];
    copy.forEach((el, i) => {
      play(el, [{ transform: 'translateY(20px)' }, { transform: 'none' }],
        { duration: 650, delay: Math.min(i * 70, 240) });
    });
    play(hero.querySelector('[data-hero-dash]'),
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 480, delay: 60 });

    const media = hero.querySelector('[data-hero-media]');
    if (media) {
      play(media.querySelector('img'),
        [{ transform: 'scale(1.06) translateY(12px)' }, { transform: 'none' }], { duration: 780, delay: 120 });
    }
  }

  /* ---------- Scroll reveal ----------
     Only blocks below the first screen are ever hidden, so first paint and LCP
     are untouched and everything stays visible without JS. */
  if (motionOk && 'IntersectionObserver' in window && typeof Element.prototype.animate === 'function') {
    const seen = new WeakSet();
    const io = new IntersectionObserver((entries) => {
      let order = 0;
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        const first = !seen.has(target);
        seen.add(target);
        if (!isIntersecting) {
          // First report: hide what is still below the screen, leave the rest alone
          if (first && boundingClientRect.top >= innerHeight) target.dataset.reveal = 'hidden';
          else if (first && boundingClientRect.bottom <= 0) io.unobserve(target);
          continue;
        }
        io.unobserve(target);
        if (target.dataset.reveal !== 'hidden') continue;
        target.dataset.reveal = '';
        if (reduced.matches) continue;
        target.animate(
          [{ opacity: 0, transform: 'translateY(32px)' }, { opacity: 1, transform: 'none' }],
          { duration: 800, delay: Math.min(order++ * 90, 270), easing: EASE, fill: 'backwards' }
        );
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
  }

  /* ---------- Sliders ---------- */
  for (const slider of document.querySelectorAll('[data-slider]')) {
    const track = slider.querySelector('[data-slider-track]');
    const controls = slider.querySelector('[data-slider-controls]');
    const prev = slider.querySelector('[data-slider-prev]');
    const next = slider.querySelector('[data-slider-next]');
    if (!track || !controls || !prev || !next) continue;

    const step = () => {
      const first = track.firstElementChild;
      if (!first) return track.clientWidth;
      return first.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
    };
    const go = (dir) => track.scrollBy({ left: dir * step(), behavior: reduced.matches ? 'auto' : 'smooth' });

    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      controls.hidden = max <= 1;
      prev.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft >= max - 1;
    };

    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);
    update();
  }

  /* ---------- Tabs ---------- */
  for (const root of document.querySelectorAll('[data-tabs]')) {
    const list = root.querySelector('[data-tablist]');
    const tabs = [...root.querySelectorAll('[data-tab]')];
    const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls')));
    if (!list || !tabs.length || panels.some((p) => !p)) continue;

    const select = (index, focus) => {
      tabs.forEach((tab, i) => {
        const on = i === index;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        if (on) panels[i].removeAttribute('hidden');
        else panels[i].setAttribute('hidden', 'until-found');
      });
      const tab = tabs[index];
      if (focus) tab.focus({ preventScroll: true });
      // Keep the active tab visible in the horizontal strip without scrolling the page
      if (list.scrollWidth > list.clientWidth) {
        const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
        list.scrollTo({ left, behavior: reduced.matches ? 'auto' : 'smooth' });
      }
    };

    tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));

    list.addEventListener('keydown', (e) => {
      const current = tabs.indexOf(document.activeElement);
      if (current < 0) return;
      const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      let next;
      if (e.key in keys) next = (current + keys[e.key] + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      else return;
      e.preventDefault();
      select(next, true);
    });

    // Find-in-page match inside a hidden panel switches to its tab
    panels.forEach((panel, i) => panel.addEventListener('beforematch', () => select(i)));
  }

  /* ---------- Process steps: scroll-linked rail + counter ---------- */
  for (const root of document.querySelectorAll('[data-process]')) {
    const list = root.querySelector('[data-process-steps]');
    const steps = list ? [...list.children] : [];
    if (!steps.length) continue;

    let current = -1;
    let ticking = false;

    const update = () => {
      ticking = false;
      const line = innerHeight * 0.55; // reading line, a bit below center
      const box = list.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (line - box.top) / box.height));
      root.style.setProperty('--progress', progress.toFixed(4));

      let idx = 0;
      steps.forEach((li, i) => { if (li.getBoundingClientRect().top < line) idx = i; });
      // Reaching the end of the page always activates the last step
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2 && box.bottom < innerHeight) {
        idx = steps.length - 1;
      }
      if (idx === current) return;
      current = idx;
      root.style.setProperty('--step', idx);
      root.dataset.current = String(idx + 1);
      root.toggleAttribute('data-complete', idx === steps.length - 1);
      steps.forEach((li, i) => { li.dataset.state = i < idx ? 'done' : i === idx ? 'active' : 'next'; });
    };

    const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    update();
    root.dataset.ready = '';
  }

  /* ---------- Quote form ---------- */
  document.querySelectorAll('[data-quote-form]').forEach((form) => {
    const status = form.querySelector('[data-form-status]');
    const submit = form.querySelector('button[type="submit"]');
    const started = form.querySelector('[data-form-started]');
    if (started) started.value = String(Date.now());

    // Self-hosted CAPTCHA: the server keeps the answer in the session; this only shows the question.
    const question = form.querySelector('[data-captcha-question]');
    const answer = form.querySelector('input[name="captcha"]');
    const loadChallenge = async () => {
      if (!question) return;
      try {
        const res = await fetch('/send-quote.php?challenge=1', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        question.textContent = data.question
          ? `Security check: ${data.question}`
          : 'Security check unavailable. Please call us.';
      } catch {
        question.textContent = 'Security check unavailable. Please call us.';
      }
    };
    loadChallenge();

    const setStatus = (message, state) => {
      if (!status) return;
      status.textContent = message;
      status.dataset.state = state;
    };

    const phone = form.querySelector('input[name="phone"]');
    const checkPhone = () => {
      if (!phone) return;
      const digits = phone.value.replace(/\D/g, '');
      const ok = digits.length === 10 || (digits.length === 11 && digits[0] === '1');
      phone.setCustomValidity(phone.value.trim() === '' || ok ? '' : 'Enter a 10-digit US phone number.');
    };
    if (phone) phone.addEventListener('input', checkPhone);

    // Static markup only: no user input goes into this HTML
    const showSuccess = () => {
      if (!status) return;
      status.dataset.state = 'success';
      status.innerHTML = '<span class="form-success">'
        + '<span class="form-success__icon" aria-hidden="true">'
        + '<svg viewBox="0 0 24 24"><path class="form-success__check" pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
        + '</span>'
        + '<span class="form-success__text">Thanks. We received your request and will be in touch shortly.</span>'
        + '</span>';
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      checkPhone();
      if (!form.reportValidity()) return;

      submit.disabled = true;
      setStatus('Sending your request…', 'pending');

      try {
        const res = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' },
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          form.reset();
          if (started) started.value = String(Date.now());
          showSuccess();
        } else {
          setStatus(data.error || 'Something went wrong. Please call us at (714) 515-4284.', 'error');
        }
      } catch {
        setStatus('We could not reach the server. Please call us at (714) 515-4284.', 'error');
      } finally {
        submit.disabled = false;
        // Each answer is single-use, so fetch a new question and clear the old answer
        if (answer) answer.value = '';
        loadChallenge();
      }
    });
  });

  /* ---------- Font verification hook ---------- */
  if (document.fonts) {
    document.fonts.ready.then(() => {
      const weights = [400, 500, 600, 700];
      const ok = weights.every((w) => document.fonts.check(`${w} 16px "Onest"`));
      const loaded = [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Onest' && f.status === 'loaded');
      document.documentElement.dataset.fontsVerified = String(ok && loaded);
    });
  }
})();
