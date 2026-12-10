(() => {
  const w = window as any;
  const d = document;
  const n = navigator;
  const loc = location;
  const sc = (d.currentScript as HTMLScriptElement | null) || null;
  const pre: Record<string, string> = w.__prismSite && typeof w.__prismSite === 'object' ? w.__prismSite : {};

  let qp: URLSearchParams | null = null;
  let scriptOrigin = '';
  let scriptPath = '';
  try {
    if (sc && sc.src) {
      const u = new URL(sc.src, loc.href);
      qp = u.searchParams;
      scriptOrigin = u.origin;
      scriptPath = u.pathname;
    }
  } catch {}

  const site = sc?.getAttribute('data-site') || qp?.get('site') || pre.s || '';
  if (!site) return;

  const defaultApi = scriptOrigin
    ? scriptPath.includes('/_t/')
      ? `${scriptOrigin}/_t`
      : `${scriptOrigin}/t`
    : pre.api || '/_t';

  const api = (sc?.getAttribute('data-api') || qp?.get('api') || pre.api || defaultApi).replace(/\/+$/, '');
  const release = sc?.getAttribute('data-release') || qp?.get('release') || pre.rel || 'untagged';
  const adguard = sc?.getAttribute('data-adguard') || qp?.get('adguard') || pre.ag || 'off';
  const adclient = sc?.getAttribute('data-adclient') || qp?.get('adclient') || pre.ac || '';
  const spa = sc?.getAttribute('data-spa') !== 'false';
  const cookieless = sc?.getAttribute('data-cookieless') || 'auto';
  const excludes = (sc?.getAttribute('data-exclude') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((p) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));

  const isExcluded = (path: string) => excludes.some((re) => re.test(path));

  const uid = () => {
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID().slice(0, 16);
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  };

  let consentGranted = cookieless !== 'always';
  const ls = (k: string, v?: string | null) => {
    try {
      const s = localStorage;
      if (v === null) s.removeItem(k);
      else if (v !== undefined) s.setItem(k, v);
      else return s.getItem(k);
    } catch {}
    return null;
  };

  let vid = '';
  let sid = '';
  let userId = '';

  const initIds = () => {
    if (!consentGranted || cookieless === 'always') {
      vid = vid || 'cl-' + uid();
      sid = sid || 's-' + uid();
      return;
    }
    vid = ls('_pr_vid') || uid();
    ls('_pr_vid', vid);
    const now = Date.now();
    const rawS = ls('_pr_sid') || '';
    const [oldSid, oldTs] = rawS.split('.');
    if (oldSid && oldTs && now - Number(oldTs) < 1800000) {
      sid = oldSid;
    } else {
      sid = uid();
    }
    ls('_pr_sid', `${sid}.${now}`);
  };
  initIds();

  // Client IVT signals
  const probeCanvasFont = () => {
    let flags = 0;
    try {
      const c = d.createElement('canvas');
      c.width = 20;
      c.height = 20;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.font = '14px sans-serif';
        ctx.fillText('\u{1F600}', 0, 14);
        const px = ctx.getImageData(0, 0, 20, 20).data;
        const colors: Record<string, number> = {};
        let painted = false;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] > 16) {
            painted = true;
            colors[`${px[i] >> 5}|${px[i + 1] >> 5}|${px[i + 2] >> 5}`] = 1;
          }
        }
        if (painted && Object.keys(colors).length <= 2) flags |= 1;
        const mw = (f: string) => {
          ctx.font = '15px ' + f;
          return ctx.measureText('mmWW00ii').width;
        };
        const base = mw('monospace');
        const hasFont = ['Arial', 'Georgia', 'Verdana'].some((f) => Math.abs(mw(`"${f}",monospace`) - base) > 0.5);
        if (!hasFont) flags |= 2;
      }
    } catch {}
    return flags;
  };

  const hasAutoGlobal = () => {
    if (w.__playwright || w.__pw_manual || w._phantom || w.__nightmare || w.callPhantom || w.domAutomation) return 1;
    try {
      for (const k of Object.keys(w)) {
        if (/^cdc_/.test(k)) return 1;
      }
    } catch {}
    return 0;
  };

  const canvasFontFlag = probeCanvasFont();
  let hadInteraction = false;
  let honeypotHit = false;
  const markInteraction = () => {
    hadInteraction = true;
  };
  ['pointerdown', 'mousemove', 'touchstart', 'keydown', 'scroll'].forEach((ev) =>
    addEventListener(ev, markInteraction, { passive: true, once: false })
  );

  d.addEventListener(
    'click',
    (e) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('[data-prism-hp]')) honeypotHit = true;
    },
    true
  );

  const collectSignals = () => ({
    wd: n.webdriver ? 1 : 0,
    au: hasAutoGlobal(),
    cv: canvasFontFlag ? 1 : 0,
    sm: screen.width < 1 || screen.width < w.innerWidth * 0.5 ? 1 : 0,
    hi: hadInteraction ? 1 : 0,
    hp: honeypotHit ? 1 : 0,
  });

  // Web Vitals
  let lcpMs: number | undefined;
  let clsScore = 0;
  let clsSupported = false;
  let clsWinVal = 0;
  let clsWinStart = 0;
  let clsWinLast = 0;
  let inpMs: number | undefined;
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) lcpMs = Math.round(last.startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) {
          if (!e.hadRecentInput) {
            const st = e.startTime || 0;
            if (clsWinVal > 0 && st - clsWinLast <= 1000 && st - clsWinStart <= 5000) {
              clsWinVal += e.value || 0;
            } else {
              clsWinStart = st;
              clsWinVal = e.value || 0;
            }
            clsWinLast = st;
            if (clsWinVal > clsScore) clsScore = clsWinVal;
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
      clsSupported = true;
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as any[]) {
          if (e.duration && (inpMs === undefined || e.duration > inpMs)) inpMs = Math.round(e.duration);
        }
      }).observe({ type: 'event', durationThreshold: 40, buffered: true } as any);
    } catch {}
  }

  const send = (pathSuffix: string, payload: Record<string, any>) => {
    const body = JSON.stringify(payload);
    const url = api + pathSuffix;
    try {
      if (n.sendBeacon && n.sendBeacon(url, new Blob([body], { type: 'text/plain' }))) return;
    } catch {}
    try {
      fetch(url, { method: 'POST', keepalive: true, headers: { 'content-type': 'text/plain' }, body }).catch(() => {});
    } catch {}
  };

  let curHref = loc.href;
  let curPath = loc.pathname;
  let curRef = d.referrer || '';
  let visStart = d.visibilityState === 'visible' ? Date.now() : 0;
  let dwellMs = 0;
  let maxScroll = 0;
  let leaveSent = false;

  const updateScroll = () => {
    const docEl = d.documentElement;
    const h = Math.max(docEl.scrollHeight - w.innerHeight, 1);
    const pct = Math.min(100, Math.max(0, Math.round((w.scrollY / h) * 100)));
    if (pct > maxScroll) maxScroll = pct;
  };
  addEventListener('scroll', updateScroll, { passive: true });

  const parseAttribution = () => {
    const q = new URLSearchParams(loc.search);
    const clickKeys = ['gclid', 'fbclid', 'ttclid', 'msclkid'];
    let click_id: string | undefined;
    let click_id_type: string | undefined;
    for (const k of clickKeys) {
      const val = q.get(k);
      if (val) {
        click_id = val.slice(0, 128);
        click_id_type = k;
        break;
      }
    }
    return {
      utm_source: q.get('utm_source') || undefined,
      utm_medium: q.get('utm_medium') || undefined,
      utm_campaign: q.get('utm_campaign') || undefined,
      utm_term: q.get('utm_term') || undefined,
      utm_content: q.get('utm_content') || undefined,
      click_id,
      click_id_type,
    };
  };
  let curAttr = parseAttribution();

  const buildPayload = (event: string, extra?: Record<string, any>) => ({
    s: site,
    e: event,
    vid,
    sid,
    uid: userId || undefined,
    url: curHref,
    path: curPath,
    r: curRef || undefined,
    rel: release,
    sw: screen.width,
    sh: screen.height,
    lang: n.language,
    hi: hadInteraction ? 1 : 0,
    x: collectSignals(),
    ts: Date.now(),
    ...curAttr,
    ...extra,
  });

  const emitLeave = () => {
    if (leaveSent || isExcluded(curPath)) return;
    leaveSent = true;
    if (visStart) {
      dwellMs += Date.now() - visStart;
      visStart = 0;
    }
    updateScroll();
    send('/in', buildPayload('page_leave', {
      dur: Math.max(0, dwellMs),
      sc: maxScroll,
      lcp: lcpMs,
      inp: inpMs,
      cls: clsSupported ? Math.round(clsScore * 1e4) / 1e4 : undefined,
    }));
  };

  const trackPageview = () => {
    curHref = loc.href;
    curPath = loc.pathname;
    curAttr = parseAttribution();
    if (isExcluded(curPath)) return;
    leaveSent = false;
    dwellMs = 0;
    maxScroll = 0;
    visStart = d.visibilityState === 'visible' ? Date.now() : 0;
    initIds();
    send('/in', buildPayload('pageview'));
  };

  d.addEventListener('visibilitychange', () => {
    if (d.visibilityState === 'hidden') {
      emitLeave();
    } else if (!visStart) {
      visStart = Date.now();
    }
  });
  addEventListener('pagehide', emitLeave);

  // Download & Outbound clicks
  const dlRe = /\.(pdf|zip|rar|7z|gz|tar|dmg|pkg|exe|msi|csv|xlsx?|docx?|pptx?|mp[34]|mov|webp|png|jpe?g)$/i;
  d.addEventListener(
    'click',
    (e) => {
      if (isExcluded(loc.pathname)) return;
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      try {
        const u = new URL(a.href, loc.href);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        if (dlRe.test(u.pathname) || a.hasAttribute('download')) {
          send('/in', buildPayload('file_download', { p: { url: u.origin + u.pathname } }));
        } else if (u.hostname !== loc.hostname) {
          send('/in', buildPayload('outbound_click', { p: { href: u.href } }));
        }
      } catch {}
    },
    { capture: true, passive: true }
  );

  // SPA routing
  if (spa) {
    const onNav = () => {
      if (loc.href === curHref) return;
      emitLeave();
      curRef = curHref;
      trackPageview();
    };
    const wrap = (fn: any) =>
      function (this: any, ...args: any[]) {
        const out = fn.apply(this, args);
        onNav();
        return out;
      };
    history.pushState = wrap(history.pushState);
    history.replaceState = wrap(history.replaceState);
    addEventListener('popstate', onNav);
  }

  // Early JS Error drainer
  const ERR_KEY = '_pr_err';
  const dayStr = new Date().toISOString().slice(0, 10);
  let errSent = 0;
  let errSeen: Record<string, number> = {};
  try {
    const saved = JSON.parse(ls(ERR_KEY) || '{}');
    if (saved.d === dayStr && saved.s) errSeen = saved.s;
  } catch {}

  const reportErr = (msg: string, file?: string, line?: number, col?: number, stack?: string) => {
    if (n.webdriver || !msg || isExcluded(loc.pathname)) return;
    const m = String(msg).slice(0, 280);
    const f = String(file || '');
    const st = String(stack || '');
    if (/^(Uncaught )?Script error\.?$|ResizeObserver loop/i.test(m)) return;
    if (/^(chrome|moz|safari|safari-web)-extension:/i.test(f)) return;
    if (f) {
      try {
        if (new URL(f, loc.href).host !== loc.host) return;
      } catch {}
    }
    const key = m.replace(/\d+/g, 'N').slice(0, 100) + '|' + f.slice(0, 80);
    if (errSeen[key] || errSent >= 3) return;
    errSeen[key] = 1;
    errSent++;
    ls(ERR_KEY, JSON.stringify({ d: dayStr, s: errSeen }));
    send('/err', {
      s: site,
      rel: release,
      p: loc.pathname.slice(0, 200),
      m,
      f: f.replace(/^https?:\/\/[^/]+/, '').slice(0, 200),
      l: line || 0,
      c: col || 0,
      st: st.slice(0, 1500),
      ts: Date.now(),
    });
  };

  const drainItem = (it: any[]) => {
    if (it[0] === 'e') {
      reportErr(it[1] || (it[5] && String(it[5]).split('\n')[0]), it[2], it[3], it[4], it[5]);
    } else if (it[0] === 'r') {
      const r = it[1];
      const st = r && r.stack ? String(r.stack) : '';
      const hit = /(https?:\/\/[^\s)]+?):(\d+):(\d+)/.exec(st);
      if (hit) reportErr('UnhandledRejection: ' + (r?.message || r), hit[1], Number(hit[2]), Number(hit[3]), st);
    }
  };

  const eq = w.__eq;
  if (Array.isArray(eq)) {
    eq.forEach(drainItem);
    eq.length = 0;
    eq.push = (it: any) => {
      drainItem(it);
      return 0;
    };
  } else {
    addEventListener('error', (e) => {
      if (!e.target || e.target === w) reportErr(e.message, e.filename, e.lineno, e.colno, e.error?.stack);
    });
    addEventListener('unhandledrejection', (e) => drainItem(['r', e.reason]));
  }
  addEventListener('error', (e) => {
    const t = e.target as (HTMLElement & { src?: string; href?: string; tagName?: string }) | null;
    if (t && t !== (w as any) && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) {
      const resUrl = t.src || t.href || '';
      if (resUrl) reportErr(`ResourceLoadError: ${t.tagName} failed to load`, resUrl, 0, 0, '');
    }
  }, true);

  // Fail-open AdGuard & Ad-Pixel Guard
  let verdictReady = adguard === 'off';
  const pixelQ: Array<(v: any) => void> = [];

  const runAdGuard = () => {
    let done = false;
    const loadAds = (allow: boolean, verdictPayload?: any) => {
      if (done) return;
      done = true;
      verdictReady = true;
      w.__prismVerdict = verdictPayload || { verdict: 'clean', allow_ads: allow, mode: adguard, shadow: adguard === 'shadow' };
      try {
        w.dispatchEvent(new CustomEvent('prism:verdict', { detail: w.__prismVerdict }));
      } catch {}
      while (pixelQ.length) {
        const cb = pixelQ.shift();
        if (cb) {
          try {
            cb(w.__prismVerdict);
          } catch {}
        }
      }
      if (!allow || !adclient) return;
      const ad = d.createElement('script');
      ad.async = true;
      ad.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adclient)}`;
      ad.crossOrigin = 'anonymous';
      d.head.appendChild(ad);
    };

    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => {
      try {
        ac?.abort();
      } catch {}
      loadAds(true, { verdict: 'timeout', allow_ads: true, mode: adguard, shadow: true });
    }, 300);

    fetch(api + '/v', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      signal: ac?.signal,
      body: JSON.stringify({ s: site, vid, sid, x: collectSignals(), sw: screen.width, sh: screen.height, lang: n.language }),
    })
      .then((r) => r.json())
      .then((res) => {
        clearTimeout(timer);
        const allow = res.shadow === true || res.mode === 'off' || res.allow_ads !== false;
        loadAds(allow, res);
      })
      .catch(() => {
        clearTimeout(timer);
        loadAds(true, { verdict: 'fail_open', allow_ads: true, mode: adguard, shadow: true });
      });
  };

  const guardPixel = (fn: (verdict?: any) => void, opts?: { failOpenMs?: number }) => {
    if (typeof fn !== 'function') return;
    if (adguard === 'off' || adguard === 'shadow') {
      try {
        fn(w.__prismVerdict || { verdict: 'clean', allow_ads: true, mode: adguard, shadow: adguard === 'shadow' });
      } catch {}
      return;
    }
    if (verdictReady) {
      const v = w.__prismVerdict;
      if (!v || v.allow_ads !== false) {
        try {
          fn(v);
        } catch {}
      }
      return;
    }
    let settled = false;
    const finish = (v: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(fbTimer);
      if (!v || v.allow_ads !== false) {
        try {
          fn(v);
        } catch {}
      }
    };
    const waitMs = Math.min(350, Math.max(50, Number(opts?.failOpenMs) || 300));
    const fbTimer = setTimeout(
      () => finish({ verdict: 'timeout', allow_ads: true, mode: adguard, shadow: true }),
      waitMs
    );
    pixelQ.push(finish);
  };

  // Public command handler: window.prismuv(...) and window.prism(...) (collision-safe window.pvuv alias)
  const cmd = (action: string, arg1?: any, arg2?: any) => {
    if (action === 'event' && typeof arg1 === 'string' && arg1 && arg1 !== 'pageview' && arg1 !== 'page_leave') {
      if (isExcluded(loc.pathname)) return;
      const p = arg2 && typeof arg2 === 'object' ? { ...arg2 } : undefined;
      const rev = p && typeof p.revenue === 'number' ? p.revenue : undefined;
      send('/in', buildPayload(arg1.slice(0, 64), { p, rev }));
    } else if (action === 'identify' && arg1) {
      userId = String(arg1).slice(0, 128);
      send('/in', buildPayload('identify', { p: arg2 && typeof arg2 === 'object' ? arg2 : undefined }));
    } else if (action === 'consent') {
      consentGranted = arg1 === true || arg1 === 'granted';
      if (!consentGranted) {
        ls('_pr_vid', null);
        ls('_pr_sid', null);
        vid = '';
        sid = '';
      }
      initIds();
    } else if (action === '404') {
      send('/in', buildPayload('not_found'));
    } else if (action === 'guardPixel') {
      guardPixel(arg1, arg2);
    }
  };
  (cmd as any).guardPixel = guardPixel;
  (cmd as any).isValidTraffic = () => (w.__prismVerdict ? w.__prismVerdict.allow_ads !== false : true);
  (cmd as any).track = (name: string, props?: Record<string, any>) => cmd('event', name, props);
  (cmd as any).vid = () => vid;
  (cmd as any).sid = () => sid;

  const flushQ = (obj: any) => {
    if (obj && Array.isArray(obj.q)) {
      obj.q.forEach((args: any[]) => cmd.apply(null, args as any));
    }
  };
  const oldPrismuv = w.prismuv;
  const oldPrism = w.prism;
  const oldPvuv = w.pvuv;
  w.prismuv = cmd;
  w.prism = cmd;
  // Bind legacy window.pvuv alias only when unset or a pre-init queue stub (safe alongside third-party window.pvuv)
  if (typeof oldPvuv === 'undefined' || Array.isArray(oldPvuv?.q)) {
    w.pvuv = cmd;
  }
  flushQ(oldPrismuv);
  flushQ(oldPrism);
  if (Array.isArray(oldPvuv?.q)) {
    flushQ(oldPvuv);
  }

  const boot = () => {
    trackPageview();
    if (adguard !== 'off') runAdGuard();
  };
  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
