/**
 * Global motion engine.
 *
 * One document-level controller (mounted once by <MotionRoot/>) that gives
 * every page — public portal, auth, and all six role dashboards — the same
 * scroll-reveal hierarchy, statistic count-ups, sliding sub-tab ink,
 * cursor spotlight, magnetic CTAs, press ripples and backdrop parallax.
 *
 * Design constraints:
 *  - Only compositor-friendly properties are animated (opacity, translate,
 *    scale, filter, clip-path). Individual transform properties are used so
 *    existing `transform` hover rules keep working.
 *  - Reveals fire once per element; they never replay on scroll-back.
 *  - Everything is a no-op under `prefers-reduced-motion: reduce`.
 *  - A single IntersectionObserver + MutationObserver pair; rAF-throttled
 *    pointer/scroll handlers; full teardown on unmount.
 */

type RevealKind =
  | 'mask'
  | 'blur'
  | 'up'
  | 'heading'
  | 'depth'
  | 'split'
  | 'zoom'
  | 'tilt'
  | 'left'
  | 'row'
  | 'fade';

interface RevealRule {
  selector: string;
  kind: RevealKind;
  /** Seconds between siblings revealed in the same batch. */
  step?: number;
  /** Containers do not nest inside other containers that are mid-reveal. */
  container?: boolean;
}

/**
 * The animation hierarchy. First match wins, so order = priority.
 * Headings mask-rise, eyebrows resolve from blur, statistics rise with depth,
 * split workspaces converge from left/right, explainer grids cascade upward,
 * hero surfaces zoom from depth, tables and timelines stream in sequentially.
 */
const RULES: RevealRule[] = [
  { selector: '.vp-hero-title, .pt-serif-title, .vpp-title, .sp-welcome-title', kind: 'mask', step: 0.08 },
  {
    selector: '.pt-eyebrow, .vpp-portal-pill, .vp-badge-pill, .vrv-pill-valid, .vrv-pill-invalid',
    kind: 'blur',
  },
  {
    selector:
      '.vp-hero-subtitle, .vp-hero-desc, .vp-hero-actions, .pt-hero-desc, .vpp-subtitle, .sp-welcome-sub, .sp-request-cta',
    kind: 'up',
    step: 0.08,
  },
  {
    selector:
      '.pt-section-label, .sp-section-heading, .vrv-section-heading, .vpp-how-title, .sp-protect-title, .vp-trust-header',
    kind: 'heading',
  },
  { selector: '.pt-kpi-card, .sp-stat-card', kind: 'depth', step: 0.08, container: true },
  {
    selector: '.pt-split-main > *, .pt-split-even > *, .sp-workspace-grid > *, .vrv-split > *',
    kind: 'split',
    step: 0.1,
    container: true,
  },
  {
    selector: '.vp-feature-item, .vp-trust-card, .vpp-how-card, .sp-protect-item',
    kind: 'up',
    step: 0.09,
    container: true,
  },
  {
    selector: '.vpp-card, .vrv-main-card, .pt-cert-outer, .vp-verify-card, .sp-protect-card',
    kind: 'zoom',
    container: true,
  },
  {
    selector:
      '.pt-panel, .sp-panel, .vt-card, .pt-notice-bar, .vrv-guarantee-bar, .vrv-banner-valid, .vrv-banner-invalid, .sp-transcript-box',
    kind: 'up',
    step: 0.08,
    container: true,
  },
  { selector: '.vrv-mini-doc, .vrv-doc-illustration-wrap', kind: 'tilt' },
  { selector: '.sp-step, .vrv-check-item', kind: 'left', step: 0.08 },
  { selector: '.pt-table tbody tr, .vt-table tbody tr', kind: 'row', step: 0.035 },
  { selector: '.pt-kv-item, .vrv-field-row', kind: 'fade', step: 0.03 },
];

const ALL_SELECTOR = RULES.map((r) => r.selector).join(', ');
const COUNTER_SELECTOR = '.pt-kpi-value, .sp-stat-num, .vt-stat-value';
const SKIP_SCOPE = '[data-rv-skip]';
const DURATION_MS = 900;
const MAX_STAGGER_INDEX = 10;

const SPOTLIGHT_SELECTOR =
  '.pt-kpi-card, .sp-stat-card, .vp-trust-card, .vpp-how-card, .vt-card-interactive, .vp-feature-item, .pt-panel, .sp-panel';
const MAGNETIC_SELECTOR =
  '.vp-cta-primary, .sp-request-cta, .vt-landing-login-btn, .vp-bronze-btn, .pt-btn-bronze, .vrv-btn-primary';
export const PRESSABLE_SELECTOR =
  '.vt-btn, .pt-btn-bronze, .pt-btn-cream, .pt-btn-red-outline, .vp-cta-primary, .vp-cta-outline, .vp-bronze-btn, .vp-scan-qr-outline-btn, .sp-request-cta, .vrv-btn-primary, .vrv-btn-outline, .vrv-btn-danger-outline, .vt-landing-login-btn';
const PARALLAX_SELECTOR = '.pt-backdrop, .vpp-backdrop, .sp-backdrop';
const HERO_DRIFT_SELECTOR = '.vp-hero-inner';
const SUBTAB_SELECTOR = '.pt-subtabs';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ------------------------------------------------------------------ */
/* Scroll reveal                                                        */
/* ------------------------------------------------------------------ */

function ruleFor(el: Element): RevealRule | null {
  for (const rule of RULES) {
    if (el.matches(rule.selector)) return rule;
  }
  return null;
}

function isMultiColumn(el: Element | null): boolean {
  if (!el) return false;
  const cols = getComputedStyle(el).gridTemplateColumns;
  return !!cols && cols !== 'none' && cols.trim().split(/\s+/).length > 1;
}

function containerAncestorBusy(el: Element): boolean {
  let node = el.parentElement;
  while (node && node !== document.body) {
    const state = (node as HTMLElement).dataset?.rvState;
    if (state && (node as HTMLElement).dataset.rvC === '1') {
      if (state === 'pending' || state === 'in') return true;
      return false;
    }
    node = node.parentElement;
  }
  return false;
}

function createRevealController() {
  const timers = new Set<number>();

  const settle = (el: HTMLElement, delayMs: number) => {
    const t = window.setTimeout(() => {
      timers.delete(t);
      if (el.dataset.rvState === 'in') el.dataset.rvState = 'done';
    }, delayMs + DURATION_MS + 80);
    timers.add(t);
  };

  const revealBatch = (batch: HTMLElement[]) => {
    if (!batch.length) return;
    // Stagger siblings that enter together; DOM order defines sequence.
    batch.sort((a, b) =>
      a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    );
    const counters = new Map<string, number>();

    for (const el of batch) {
      io.unobserve(el);
      const rule = ruleFor(el);
      const step = rule?.step ?? 0.07;
      const groupKey = `${rule?.selector ?? ''}::${el.parentElement ? getParentKey(el.parentElement) : ''}`;
      const index = counters.get(groupKey) ?? 0;
      counters.set(groupKey, index + 1);

      const nestedBoost = rule?.container ? 0 : containerAncestorBusy(el) ? 0.12 : 0;
      const delay = Math.min(index, MAX_STAGGER_INDEX) * step + nestedBoost;
      el.style.setProperty('--rv-delay', `${delay.toFixed(3)}s`);
      el.dataset.rvState = 'in';
      settle(el, delay * 1000);
    }
  };

  const io = new IntersectionObserver(
    (entries) => {
      const batch = entries
        .filter((e) => e.isIntersecting)
        .map((e) => e.target as HTMLElement)
        .filter((el) => el.dataset.rvState === 'pending');
      revealBatch(batch);
    },
    { rootMargin: '0px 0px -4% 0px', threshold: 0.01 }
  );

  /** Fallback check so elements already in the viewport never stay stuck at pending. */
  const flushVisible = () => {
    const vh = window.innerHeight || 800;
    const batch: HTMLElement[] = [];
    document.querySelectorAll<HTMLElement>('[data-rv-state="pending"]').forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.top < vh * 0.98 && rect.bottom > 0) {
        batch.push(el);
      }
    });
    revealBatch(batch);
  };

  const parentKeys = new WeakMap<Element, string>();
  let parentSeq = 0;
  function getParentKey(parent: Element) {
    let key = parentKeys.get(parent);
    if (!key) {
      key = `p${++parentSeq}`;
      parentKeys.set(parent, key);
    }
    return key;
  }

  const SPLIT_SELECTOR = '.vp-hero-title, .vpp-title, [data-split]';

  const applyWordSplit = (el: HTMLElement) => {
    if (el.dataset.mxSplit === '1') return;
    el.dataset.mxSplit = '1';
    let idx = 0;
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.nodeValue || '';
        if (!text.trim()) return;
        const frag = document.createDocumentFragment();
        const parts = text.split(/(\s+)/);
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
          } else {
            const outer = document.createElement('span');
            outer.className = 'mx-w';
            const inner = document.createElement('span');
            inner.style.setProperty('--i', String(idx++));
            inner.textContent = part;
            outer.appendChild(inner);
            frag.appendChild(outer);
          }
        }
        node.parentNode?.replaceChild(frag, node);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        Array.from(node.childNodes).forEach(walk);
      }
    };
    walk(el);
    el.classList.add('mx-split');
  };

  const register = (el: HTMLElement) => {
    if (el.dataset.rvState || el.closest(SKIP_SCOPE)) return;
    const rule = ruleFor(el);
    if (!rule) return;
    if (rule.container && containerAncestorBusy(el)) return;

    let kind: string = rule.kind;
    if (kind === 'split') {
      const parent = el.parentElement;
      if (isMultiColumn(parent)) {
        const idx = parent ? Array.prototype.indexOf.call(parent.children, el) : 0;
        kind = idx % 2 === 0 ? 'left' : 'right';
      } else {
        kind = 'up';
      }
    }
    if (el.matches(SPLIT_SELECTOR)) {
      applyWordSplit(el);
    }
    el.dataset.rv = kind;
    if (rule.container) el.dataset.rvC = '1';
    el.dataset.rvState = 'pending';
    io.observe(el);
  };

  const scan = (root: ParentNode) => {
    if (root instanceof HTMLElement && root.matches(ALL_SELECTOR)) register(root);
    root.querySelectorAll<HTMLElement>(ALL_SELECTOR).forEach(register);
    const t = window.setTimeout(flushVisible, 80);
    timers.add(t);
  };

  let scrollRaf = 0;
  const onScrollReveal = () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      flushVisible();
    });
  };
  window.addEventListener('scroll', onScrollReveal, { passive: true });

  return {
    scan,
    destroy() {
      window.removeEventListener('scroll', onScrollReveal);
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      io.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Statistic count-up                                                   */
/* ------------------------------------------------------------------ */

interface CounterState {
  lastWritten: string;
  raf: number;
}

const NUMERIC = /^(\s*)([\d,]*\d(?:\.\d+)?)(\s*)$/;

function parseNumeric(text: string) {
  const m = NUMERIC.exec(text);
  if (!m) return null;
  const raw = m[2];
  const decimals = raw.includes('.') ? raw.split('.')[1].length : 0;
  return {
    lead: m[1],
    trail: m[3],
    value: Number(raw.replace(/,/g, '')),
    decimals,
    grouped: raw.includes(','),
  };
}

function formatNumeric(n: number, decimals: number, grouped: boolean) {
  return grouped
    ? n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : n.toFixed(decimals);
}

function createCounterController() {
  const states = new WeakMap<Text, CounterState>();
  const seen = new WeakSet<Element>();

  const run = (node: Text, from: number, target: string) => {
    const parsed = parseNumeric(target);
    if (!parsed) return;
    const prev = states.get(node);
    if (prev) cancelAnimationFrame(prev.raf);
    const state: CounterState = { lastWritten: node.nodeValue ?? '', raf: 0 };
    states.set(node, state);

    const start = performance.now();
    const total = Math.min(1800, 900 + Math.log10(Math.abs(parsed.value - from) + 1) * 300);
    const tick = (now: number) => {
      // Abort if React replaced the value mid-flight; the mutation observer
      // will start a fresh run from the new value.
      if (!node.isConnected || node.nodeValue !== state.lastWritten) return;
      const t = Math.min(1, (now - start) / total);
      const eased = 1 - Math.pow(1 - t, 4); // quartic ease-out
      const current = from + (parsed.value - from) * (t === 1 ? 1 : eased);
      const text =
        t === 1
          ? target
          : `${parsed.lead}${formatNumeric(current, parsed.decimals, parsed.grouped)}${parsed.trail}`;
      node.nodeValue = text;
      state.lastWritten = text;
      if (t < 1) state.raf = requestAnimationFrame(tick);
    };
    state.raf = requestAnimationFrame(tick);
  };

  const firstNumericText = (el: Element): Text | null => {
    const first = el.firstChild;
    if (!first || first.nodeType !== Node.TEXT_NODE) return null;
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType !== Node.TEXT_NODE) return null;
    }
    return parseNumeric(first.nodeValue ?? '') ? (first as Text) : null;
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        const node = firstNumericText(entry.target);
        if (node) {
          const target = node.nodeValue ?? '';
          node.nodeValue = target.replace(/[\d,.]+/, (s) => (s.includes('.') ? '0.' + '0'.repeat(s.split('.')[1].length) : '0'));
          const state: CounterState = { lastWritten: node.nodeValue, raf: 0 };
          states.set(node, state);
          window.setTimeout(() => run(node, 0, target), 180);
        }
      }
    },
    { threshold: 0.4 }
  );

  return {
    scan(root: ParentNode) {
      const els: Element[] = [];
      if (root instanceof Element && root.matches(COUNTER_SELECTOR)) els.push(root);
      root.querySelectorAll(COUNTER_SELECTOR).forEach((e) => els.push(e));
      for (const el of els) {
        if (seen.has(el) || el.closest(SKIP_SCOPE)) continue;
        seen.add(el);
        io.observe(el);
      }
    },
    onTextMutation(node: Text, oldValue: string | null) {
      const state = states.get(node);
      if (!state || node.nodeValue === state.lastWritten) return;
      const from = parseNumeric(oldValue ?? state.lastWritten);
      const next = node.nodeValue ?? '';
      if (!parseNumeric(next)) {
        state.lastWritten = next;
        return;
      }
      state.lastWritten = next;
      const prevVal = from ? from.value : 0;
      // Restart from the previous displayed value toward the new figure.
      const parsed = parseNumeric(next)!;
      node.nodeValue = `${parsed.lead}${formatNumeric(prevVal, parsed.decimals, parsed.grouped)}${parsed.trail}`;
      state.lastWritten = node.nodeValue;
      run(node, prevVal, next);
    },
    /** React may replace text nodes wholesale (textContent writes). */
    onElementTextReplaced(el: Element) {
      if (!el.matches(COUNTER_SELECTOR)) return;
      const node = firstNumericText(el);
      if (!node || states.has(node)) return;
      const target = node.nodeValue ?? '';
      node.nodeValue = target.replace(/[\d,.]+/, '0');
      states.set(node, { lastWritten: node.nodeValue, raf: 0 });
      run(node, 0, target);
    },
    destroy() {
      io.disconnect();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Sliding ink for folder sub-tabs                                       */
/* ------------------------------------------------------------------ */

function createSubtabInk() {
  const inks = new Map<HTMLElement, HTMLSpanElement>();

  const place = (bar: HTMLElement, instant = false) => {
    let ink = inks.get(bar);
    if (!ink || !ink.isConnected) {
      ink = document.createElement('span');
      ink.className = 'mx-subtab-ink';
      ink.setAttribute('aria-hidden', 'true');
      bar.appendChild(ink);
      inks.set(bar, ink);
      instant = true;
    }
    const active = bar.querySelector<HTMLElement>('.pt-subtab-active');
    if (!active) {
      ink.style.opacity = '0';
      return;
    }
    if (instant) ink.style.transition = 'none';
    ink.style.opacity = '1';
    ink.style.width = '100px';
    ink.style.transform = `translateX(${active.offsetLeft}px) scaleX(${active.offsetWidth / 100})`;
    if (instant) {
      void ink.offsetWidth;
      ink.style.transition = '';
    }
  };

  return {
    scan(root: ParentNode) {
      const bars: HTMLElement[] = [];
      if (root instanceof HTMLElement && root.matches(SUBTAB_SELECTOR)) bars.push(root);
      root.querySelectorAll<HTMLElement>(SUBTAB_SELECTOR).forEach((b) => bars.push(b));
      bars.forEach((b) => place(b, !inks.has(b)));
    },
    refreshFor(el: Element) {
      const bar = el.closest<HTMLElement>(SUBTAB_SELECTOR);
      if (bar) place(bar);
    },
    refreshAll() {
      inks.forEach((_ink, bar) => {
        if (bar.isConnected) place(bar, true);
        else inks.delete(bar);
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* Pointer + scroll micro-interactions                                  */
/* ------------------------------------------------------------------ */

function createPointerFx() {
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let raf = 0;
  let lastEvent: PointerEvent | null = null;
  let magnet: HTMLElement | null = null;

  const releaseMagnet = () => {
    if (magnet) {
      magnet.style.setProperty('--mag-x', '0px');
      magnet.style.setProperty('--mag-y', '0px');
      magnet = null;
    }
  };

  const frame = () => {
    raf = 0;
    const e = lastEvent;
    if (!e) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const spot = target.closest<HTMLElement>(SPOTLIGHT_SELECTOR);
    if (spot) {
      const r = spot.getBoundingClientRect();
      spot.style.setProperty('--spot-x', `${e.clientX - r.left}px`);
      spot.style.setProperty('--spot-y', `${e.clientY - r.top}px`);
    }

    const mag = target.closest<HTMLElement>(MAGNETIC_SELECTOR);
    if (mag !== magnet) releaseMagnet();
    if (mag && !(mag as HTMLButtonElement).disabled) {
      magnet = mag;
      const r = mag.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      mag.style.setProperty('--mag-x', `${(dx * 5).toFixed(2)}px`);
      mag.style.setProperty('--mag-y', `${(dy * 4).toFixed(2)}px`);
    }
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    lastEvent = e;
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const onLeaveDoc = () => releaseMagnet();

  const onDown = (e: PointerEvent) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>(PRESSABLE_SELECTOR) : null;
    if (!target || (target as HTMLButtonElement).disabled) return;
    const r = target.getBoundingClientRect();
    target.style.setProperty('--rip-x', `${e.clientX - r.left}px`);
    target.style.setProperty('--rip-y', `${e.clientY - r.top}px`);
    target.classList.remove('mx-rippling');
    void target.offsetWidth;
    target.classList.add('mx-rippling');
    window.setTimeout(() => target.classList.remove('mx-rippling'), 650);
  };

  if (finePointer) {
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeaveDoc);
  }
  document.addEventListener('pointerdown', onDown, { passive: true });

  return {
    destroy() {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeaveDoc);
      document.removeEventListener('pointerdown', onDown);
      if (raf) cancelAnimationFrame(raf);
    },
  };
}

function createScrollFx() {
  let raf = 0;
  let lastY = window.scrollY;

  const progressBar = document.createElement('div');
  progressBar.className = 'mx-scroll-progress';
  progressBar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progressBar);

  const toTop = document.createElement('button');
  toTop.type = 'button';
  toTop.className = 'mx-totop';
  toTop.setAttribute('aria-label', 'Back to top');
  toTop.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(toTop);

  const frame = () => {
    raf = 0;
    const y = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, y / maxScroll)).toFixed(4)})`;

    toTop.classList.toggle('show', y > 520);

    document.querySelectorAll<HTMLElement>('.vt-floating-header-wrap, .pt-header-wrap').forEach((hdr) => {
      const menuOpen = document.body.style.overflow === 'hidden';
      const hide = !menuOpen && y > lastY && y > 380;
      hdr.classList.toggle('mx-hdr-hide', hide);
      hdr.classList.toggle('mx-hdr-solid', y > 40);
    });
    lastY = y;

    document.querySelectorAll<HTMLElement>(PARALLAX_SELECTOR).forEach((el) => {
      el.style.translate = `0 ${Math.min(y * 0.28, 180).toFixed(1)}px`;
    });
    document.querySelectorAll<HTMLElement>(HERO_DRIFT_SELECTOR).forEach((el) => {
      const p = Math.min(y / 480, 1);
      el.style.translate = `0 ${(p * 60).toFixed(1)}px`;
      el.style.opacity = `${(1 - p * 0.55).toFixed(3)}`;
    });
  };
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  frame();
  return {
    kick: onScroll,
    destroy() {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      progressBar.remove();
      toTop.remove();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Orchestrator                                                          */
/* ------------------------------------------------------------------ */

export function startMotionEngine(): () => void {
  const reduced = prefersReducedMotion();
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';

  const ink = createSubtabInk();
  ink.scan(document.body);
  const onResize = () => ink.refreshAll();
  window.addEventListener('resize', onResize);

  if (reduced) {
    // Still keep the functional tab ink; skip decorative motion entirely.
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes') ink.refreshFor(r.target as Element);
        r.addedNodes.forEach((n) => n instanceof Element && ink.scan(n));
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    return () => {
      mo.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }

  const reveal = createRevealController();
  const counters = createCounterController();
  const pointer = createPointerFx();
  const scroll = createScrollFx();

  reveal.scan(document.body);
  counters.scan(document.body);

  const mo = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') {
        counters.onTextMutation(r.target as Text, r.oldValue);
      } else if (r.type === 'attributes') {
        const el = r.target as Element;
        if (el.classList.contains('pt-subtab')) ink.refreshFor(el);
      } else {
        r.addedNodes.forEach((n) => {
          if (n instanceof Element) {
            reveal.scan(n);
            counters.scan(n);
            ink.scan(n);
            if (n.parentElement) ink.refreshFor(n.parentElement);
          } else if (n.nodeType === Node.TEXT_NODE && n.parentElement) {
            counters.onElementTextReplaced(n.parentElement);
          }
        });
        if (r.addedNodes.length) scroll.kick();
      }
    }
  });
  mo.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    characterDataOldValue: true,
    attributes: true,
    attributeFilter: ['class'],
  });

  return () => {
    mo.disconnect();
    reveal.destroy();
    counters.destroy();
    pointer.destroy();
    scroll.destroy();
    window.removeEventListener('resize', onResize);
  };
}
