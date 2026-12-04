// "Try the menu": Prism's in-game menu, rebuilt for the web from Prism's own settings and themes
// (src/data/prism-demo.json, made by tools/prism-demo.mjs). Everything can be looked through; only
// Theme changes anything. Sizes are in the game's GUI units (--u), so it matches the real menu.
import { useState, useEffect, useRef, useMemo } from 'preact/hooks';
import BUNDLED from '../data/prism-demo.json';
import { parseCodes } from '../lib/mc.js';
import { read, write } from '../lib/storage.js';
import { get } from '../lib/api.js';

// The bundled copy shows at once; the newest release's (made by its release job) replaces it once
// the backend answers.
let DATA = BUNDLED, THEMES = DATA.themes, PAGES = DATA.pages, SOURCES = DATA.sources;
const usable = d => d && typeof d.version === 'string' && Array.isArray(d.themes) && d.themes.length > 0
  && Array.isArray(d.pages) && d.pages.length > 0 && Array.isArray(d.sources);
function useNewest() {
  const [, setVersion] = useState(DATA.version);
  useEffect(() => {
    let live = true;
    get('/site/prism/demo', { maxAge: 5 * 60_000 }).then(r => {
      if (!live || !usable(r && r.demo) || r.demo.version === DATA.version) return;
      DATA = r.demo; THEMES = DATA.themes; PAGES = DATA.pages; SOURCES = DATA.sources;
      setVersion(DATA.version);
    }).catch(() => {});   // the bundled copy stays
    return () => { live = false; };
  }, []);
}

// Off while a toggle or source it needs is off (greyed out, like in the game). Values are the defaults.
function active(s, page) {
  let cur = s;
  for (let i = 0; i < 8 && cur; i++) {
    if (cur.needsSource && SOURCES.some(r => r.id === cur.needsSource && !r.enabled)) return false;
    if (!cur.needs) return true;
    const parent = (page.sections || []).flatMap(sec => sec.settings).find(x => x.key === cur.needs);
    if (!parent) return true;
    if (!parent.default) return false;
    cur = parent;
  }
  return true;
}
const BODY = 7.5, SMALL = 6.2;
const KEYS = { 0: 'None', 157: 'Right Ctrl', 184: 'Right Alt', 54: 'Right Shift', 42: 'Left Shift', 29: 'Left Ctrl', 15: 'Tab' };
const HINT = 'Demo: only Theme changes here';

// About how wide text is, in GUI units (Inter Medium averages a bit over half its size per letter).
const textW = (s, size = BODY) => String(s).replace(/§./g, '').length * size * 0.56;

// ------------------------------------------------------------------ icons (the same shapes as the menu's)
const gear = (() => {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * 2 * i / 8, w = Math.PI / 8;
    for (const [r, k] of [[3.3, -0.62], [4.6, -0.34], [4.6, 0.34], [3.3, 0.62]]) pts.push([Math.cos(a + w * k) * r, Math.sin(a + w * k) * r]);
  }
  return 'M' + pts.map(p => p.map(n => n.toFixed(2)).join(' ')).join('L') + 'Z';
})();
const ICON = {
  gear: <><path d={gear} /><circle r="1.4" /></>,
  key: <><circle cx="-2.5" r="2.1" /><path d="M-.4 0h5M3.5 0v2.1M1.9 0v1.5" /></>,
  plus: <><rect x="-4.5" y="-4.5" width="9" height="9" rx="2.3" /><path d="M-2.1 0h4.2M0-2.1v4.2" /></>,
  bars: <g class="pd-fill"><rect x="-4.4" y=".4" width="2.3" height="4.2" rx=".6" /><rect x="-1.15" y="-2.1" width="2.3" height="6.7" rx=".6" /><rect x="2.1" y="-4.6" width="2.3" height="9.2" rx=".6" /></g>,
  person: <><circle cy="-2.5" r="2" /><path d="M-3.9 4.6C-3.9 1.8-2.2.9 0 .9S3.9 1.8 3.9 4.6" /></>,
  tag: <><path d="M-4.3-4.3H.5l4 4L-.3 4.5l-4-4Z" /><circle class="pd-fill" cx="-2" cy="-2" r=".9" /></>,
  hourglass: <><path d="M-3.4-4.5h6.8M-3.4 4.5h6.8" /><path d="M-2.6-4.5h5.2L.5 0l2.1 4.5h-5.2L-.5 0Z" /></>,
  shield: <path d="M0-4.8 3.8-3.4v3Q3.5 3.2 0 4.8-3.5 3.2-3.8-.4v-3Z" />,
  clock: <><circle r="4.3" /><path d="M0-2.5V0l1.9 1.2" /></>,
  eye: <><path d="M-4.8 0Q0-5.4 4.8 0 0 5.4-4.8 0Z" /><circle class="pd-fill" r="1.5" /></>
};
function PageIcon({ kind }) {
  return (
    <svg class="pd-ico" viewBox="-5.6 -5.6 11.2 11.2" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true" focusable="false">{ICON[kind]}</svg>
  );
}

// The logo: a diamond whose corners take the theme's colours (top, left, bottom, right).
function Gem({ theme }) {
  const c = theme.gem || [theme.accent, theme.accent, theme.accent, theme.accent];
  const id = `pdg-${theme.name}`;
  return (
    <svg class="pd-gem" viewBox="-5.5 -5.5 11 11" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}v`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={c[0]} /><stop offset="1" stop-color={c[2]} /></linearGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color={c[1]} /><stop offset="1" stop-color={c[3]} /></linearGradient>
      </defs>
      <path d="M0-5.5 5.5 0 0 5.5-5.5 0Z" fill={`url(#${id}v)`} />
      <path d="M0-5.5 5.5 0 0 5.5-5.5 0Z" fill={`url(#${id}h)`} opacity="0.55" />
    </svg>
  );
}

function Mc({ text }) {
  return <>{parseCodes(text).map((s, i) => <span key={i} class={`pd-mc c${s.c}`}>{s.text}</span>)}</>;
}

// ------------------------------------------------------------------ theme -> CSS variables
function scaleAlpha(color, k) {
  const m = /^rgba?\((\d+),(\d+),(\d+)(?:,([\d.]+))?\)$/.exec(color || '');
  if (!m) return color;
  return `rgba(${m[1]},${m[2]},${m[3]},${+((m[4] === undefined ? 1 : +m[4]) * k).toFixed(3)})`;
}
function themeVars(t, opacity) {
  const v = {};
  for (const [k, val] of Object.entries(t)) if (typeof val === 'string' && k !== 'name') v[`--pd-${k}`] = val;
  for (const k of ['border', 'cardBorder', 'ctrlBorder', 'navActiveBorder', 'shadow', 'glow']) v[`--pd-${k}`] = t[k] || 'transparent';
  v['--pd-window'] = scaleAlpha(t.window, opacity);
  v['--pd-sidebar'] = scaleAlpha(t.sidebar, opacity);
  v['--pd-edge'] = t.ctrlBorder || t.track;
  v['--pd-line'] = t.light ? 'rgba(15,26,42,0.08)' : 'rgba(255,255,255,0.08)';
  v['--pd-group-line'] = t.light ? 'rgba(15,26,42,0.1)' : 'rgba(255,255,255,0.08)';
  v['--pd-tip'] = t.light ? 'rgba(255,255,255,0.95)' : 'rgba(26,26,34,0.95)';
  v['--pd-top'] = t.topLine ? `linear-gradient(90deg, ${t.topLine.join(', ')})` : 'none';
  v['--pd-fill'] = t.topLine ? `linear-gradient(90deg, ${t.topLine[1]}, ${t.topLine[2]})` : t.accent;
  return v;
}

// ------------------------------------------------------------------ controls
function Switch({ on }) {
  return <span class={`pd-sw${on ? ' on' : ''}`} aria-hidden="true"><i /></span>;
}

function Choice({ s, value, w, onPick, demo }) {
  const opts = s.options, labels = s.labels || s.options;
  const sel = Math.max(0, opts.indexOf(value));
  const total = labels.reduce((n, l) => n + textW(l) + 10, 4);
  const [open, setOpen] = useState(false);
  const pick = o => { setOpen(false); if (onPick) onPick(o); else demo(); };
  if (opts.length <= 4 && total <= w * 0.62) {
    return (
      <span class="pd-seg">
        {labels.map((l, i) => (
          <button type="button" key={l} class={i === sel ? 'on' : ''} onClick={() => pick(opts[i])} aria-pressed={i === sel}>{l}</button>
        ))}
      </span>
    );
  }
  const step = d => pick(opts[(sel + d + opts.length) % opts.length]);
  return (
    <span class="pd-step">
      <button type="button" class="pd-ctrl pd-arrow" onClick={() => step(-1)} aria-label={`Previous ${s.label.toLowerCase()}`}>&lt;</button>
      <button type="button" class="pd-ctrl pd-name" onClick={() => setOpen(o => !o)} aria-expanded={open}
        style={{ minWidth: `calc(${Math.max(textW(labels[sel]) + 14, 44)} * var(--u))` }}>{labels[sel]}</button>
      <button type="button" class="pd-ctrl pd-arrow" onClick={() => step(1)} aria-label={`Next ${s.label.toLowerCase()}`}>&gt;</button>
      {open && (
        <span class="pd-list" role="listbox" aria-label={s.label}>
          {labels.map((l, i) => (
            <button type="button" role="option" key={l} aria-selected={i === sel} class={i === sel ? 'on' : ''} onClick={() => pick(opts[i])}>{l}</button>
          ))}
        </span>
      )}
    </span>
  );
}

function Slider({ s }) {
  const t = s.max > s.min ? (s.default - s.min) / (s.max - s.min) : 0;
  return (
    <span class="pd-slider">
      <span class="pd-track"><span style={{ width: `${t * 100}%` }} /><i style={{ left: `${t * 100}%` }} /></span>
      <span class="pd-val">{s.decimal ? s.default.toFixed(1) : s.default}</span>
    </span>
  );
}

function Picks({ s }) {
  const picked = s.default || [];
  const full = picked.length >= s.max;
  return (
    <div class="pd-picks">
      {s.options.map((o, i) => {
        const at = picked.indexOf(o);
        return (
          <button type="button" key={o} class={`pd-chip${at >= 0 ? ' on' : full ? ' dim' : ''}`}>
            <i>{at >= 0 ? at + 1 : '+'}</i>{(s.labels || s.options)[i]}
          </button>
        );
      })}
    </div>
  );
}

const SAMPLE_NAMES = ['§b[MVP§c+§b] Steve', '§a[VIP] Alex', '§7Sam'];
function Columns({ s }) {
  const picked = s.default || [];
  // columns line up with options
  const byOpt = picked.map(p => (s.columns || [])[s.options.indexOf(p)] || { heading: p, samples: [] });
  return (
    <div class="pd-tab" role="img" aria-label={`Tab list example: ${picked.join(', ')}`}>
      <div class="pd-tab-names">
        <span />
        {SAMPLE_NAMES.map(n => <span key={n}><Mc text={n} /></span>)}
      </div>
      {byOpt.map(c => (
        <div class="pd-tab-col" key={c.heading}>
          <span class="pd-tab-head">{c.heading}</span>
          {[0, 1, 2].map(r => <span key={r}><Mc text={(c.samples || [])[r] || ''} /></span>)}
        </div>
      ))}
    </div>
  );
}

function SourceRow({ r, page, card, demo }) {
  const what = (r.whats && r.whats[page]) || r.what;
  return (
    <div class={`pd-src${card ? ' card' : ''}`}>
      <div class="pd-src-top">
        <b>{r.label}</b>
        {r.needsKey && <span class="pd-src-status"><i />No key</span>}
        {/* on a plugin's page the source has no switch of its own (it's on Sources and keys) */}
        {card ? <button type="button" class="pd-hit" onClick={demo} aria-label={`${r.label} on`}><Switch on={r.enabled} /></button>
          : !r.enabled && <button type="button" class="pd-ctrl pd-btn" onClick={demo}>Turn on</button>}
      </div>
      <div class="pd-src-what"><span>{what}</span>{r.users && <span class="pd-faint">Used by {r.users}</span>}</div>
      {r.needsKey && <button type="button" class="pd-key" onClick={demo}>Click and paste your key</button>}
    </div>
  );
}

// ------------------------------------------------------------------ rows and sections
function Row({ s, page, compact, w, theme, setTheme, demo, tip }) {
  if (s.type === 'source') {
    const r = SOURCES.find(x => x.id === s.source);
    return r ? <SourceRow r={r} page={page.title} demo={demo} /> : null;
  }
  const below = s.type === 'picks' || s.type === 'columns';
  const showDesc = !compact && s.description;
  let control = null;
  switch (s.type) {
    case 'toggle': control = <button type="button" class="pd-hit" onClick={demo} aria-label={s.label} aria-pressed={!!s.default}><Switch on={!!s.default} /></button>; break;
    case 'choice': {
      const isTheme = s.key === 'menu.theme';
      control = <Choice s={s} value={isTheme ? theme : s.default} w={w} demo={demo} onPick={isTheme ? setTheme : null} />;
      break;
    }
    case 'slider': control = <Slider s={s} />; break;
    case 'key': control = <button type="button" class="pd-ctrl pd-keybtn" onClick={demo}>{KEYS[s.default] || `Key ${s.default}`}</button>; break;
    case 'button': control = <button type="button" class="pd-ctrl pd-btn" onClick={demo}>{s.label}</button>; break;
    case 'text': control = <span class="pd-field">{String(s.default ?? '')}</span>; break;
    case 'color': {
      const hex = '#' + ((Number(s.default) >>> 0) & 0xffffff).toString(16).padStart(6, '0');
      control = <button type="button" class="pd-swatch" onClick={demo} style={{ background: hex }} aria-label={`${s.label} colour`} />;
      break;
    }
    case 'columns': {
      const n = (s.default || []).length;
      control = n >= s.max ? <span class="pd-small pd-muted">{n} of {s.max}</span> : <button type="button" class="pd-ctrl pd-btn" onClick={demo}>+ Add</button>;
      break;
    }
    default: break;
  }
  const tipProps = compact && s.description ? tip(s.description) : {};
  const off = !active(s, page);
  return (
    <div class={`pd-row${compact ? ' compact' : ''}${below ? ' below' : ''}${off ? ' off' : ''}`} {...tipProps}
      onClick={below ? demo : undefined}>
      <div class="pd-head">
        <div class="pd-lab">
          <span class="pd-l">{s.label}</span>
          {showDesc && <span class="pd-d">{s.description}</span>}
        </div>
        {control && <div class="pd-ctl">{control}</div>}
      </div>
      {s.type === 'picks' && <Picks s={s} />}
      {s.type === 'columns' && <Columns s={s} />}
    </div>
  );
}

function Grid({ sec, demo }) {
  const n = sec.columns.length;
  const rows = [];
  for (let i = 0; i < sec.settings.length; i += n) rows.push(sec.settings.slice(i, i + n));
  return (
    <div class="pd-grid" style={{ '--cols': n }}>
      <div class="pd-grid-row pd-grid-head"><span />{sec.columns.map(c => <span key={c}>{c}</span>)}</div>
      {rows.map(r => {
        const label = r[0].label.includes(': ') ? r[0].label.slice(0, r[0].label.lastIndexOf(': ')) : r[0].label;
        return (
          <div class="pd-grid-row" key={r[0].key}>
            <span class="pd-l">{label}</span>
            {r.map(s => <button type="button" class="pd-hit" key={s.key} onClick={demo} aria-label={s.label}><Switch on={!!s.default} /></button>)}
          </div>
        );
      })}
    </div>
  );
}

function Section({ sec, page, w, open, onFold, ...rest }) {
  const shut = sec.folded && !open;
  const tiles = sec.layout === 'tiles' ? sec.settings.filter(s => s.type === 'toggle') : [];
  const others = sec.layout === 'tiles' ? sec.settings.filter(s => s.type !== 'toggle') : sec.settings;
  const compact = sec.layout !== 'list';
  const cols = Math.max(2, Math.floor((w - 16 + 3) / (104 + 3)));
  return (
    <section class="pd-card">
      <header class="pd-card-head">
        <div>
          <h4 class="pd-sec">{sec.label}</h4>
          {sec.description && <p class="pd-sdesc">{sec.description}</p>}
        </div>
        {sec.folded && <button type="button" class="pd-ctrl pd-fold" onClick={onFold} aria-expanded={!shut}>{shut ? 'Show' : 'Hide'}</button>}
      </header>
      {!shut && (sec.columns.length ? <Grid sec={sec} demo={rest.demo} /> : (
        <div class="pd-card-body">
          {tiles.length > 0 && (
            <div class="pd-tiles" style={{ '--cols': cols }}>
              {tiles.map(s => (
                <button type="button" key={s.key} class={`pd-ctrl pd-tile${s.default ? ' on' : ''}${active(s, page) ? '' : ' off'}`} onClick={rest.demo} aria-pressed={!!s.default}
                  {...rest.tip(s.description)}>
                  <span>{s.label}</span><Switch on={!!s.default} />
                </button>
              ))}
            </div>
          )}
          {others.map(s => <Row key={s.key} s={s} page={page} compact={compact} w={w} {...rest} />)}
        </div>
      ))}
    </section>
  );
}

// ------------------------------------------------------------------ search
function matches(q, ...texts) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = texts.join(' ').toLowerCase();
  return words.every(wd => hay.includes(wd));
}
function results(q) {
  const out = [];
  for (const p of PAGES) {
    if (!p.sections) continue;
    const hits = [];
    for (const sec of p.sections) for (const s of sec.settings) {
      if (s.type === 'source') continue;
      if (matches(q, s.label, s.description, sec.label, p.title)) hits.push(s);
    }
    if (hits.length) out.push({ page: p, settings: hits });
  }
  return out;
}

const count = n => `${n} ${n === 1 ? 'setting' : 'settings'}`;

// ------------------------------------------------------------------ the menu
export function PrismDemo() {
  useNewest();
  const [theme, setThemeState] = useState(() => {
    const t = read('prism-demo-theme');
    return THEMES.some(x => x.name === t) ? t : 'Classic';
  });
  const setTheme = t => { setThemeState(t); write('prism-demo-theme', t); };
  const [pageId, setPageId] = useState('prism');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(() => new Set());
  const [hint, setHint] = useState(false);
  const [tipState, setTip] = useState(null);
  const [size, setSize] = useState({ u: 1.7, narrow: false, w: 900 });
  const root = useRef(null);
  const body = useRef(null);
  const hintTimer = useRef(0);

  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const fit = () => {
      const w = el.clientWidth;
      const narrow = w < 640;
      const u = narrow ? 1.45 : Math.min(2, (w - 32) / 512);
      setSize({ u, narrow, w });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(hintTimer.current); };
  }, []);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [pageId, query]);

  const t = THEMES.find(x => x.name === theme) || THEMES[0];
  const opacity = ((PAGES[0].sections.flatMap(s => s.settings).find(s => s.key === 'menu.opacity') || {}).default || 94) / 100;
  const vars = useMemo(() => themeVars(t, opacity), [t, opacity]);
  const page = PAGES.find(p => p.id === pageId) || PAGES[0];
  const searching = query.trim().length > 0;
  const found = useMemo(() => (searching ? results(query.trim()) : []), [query, searching]);

  // the page's width in GUI units: what fits beside the sidebar
  const winW = size.narrow ? size.w : 512 * size.u;
  const pageW = (winW - (size.narrow ? 0 : 138 * size.u)) / size.u - 24;

  const demo = () => {
    setHint(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), 2200);
  };
  const tip = text => (text ? {
    onMouseEnter: e => place(e, text), onMouseMove: e => place(e, text), onMouseLeave: () => setTip(null)
  } : {});
  function place(e, text) {
    const box = root.current.getBoundingClientRect();
    setTip({ text, x: e.clientX - box.left, y: e.clientY - box.top });
  }
  const fold = id => setOpen(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const go = id => { setQuery(''); setPageId(id); setTip(null); };
  const shared = { theme, setTheme, demo, tip };

  let group = null;
  const nav = PAGES.map(p => {
    const items = [];
    if (p.group && p.group !== group) items.push(<li key={`g-${p.group}`} class="pd-group">{p.group}</li>);
    else if (!p.group && group) items.push(<li key={`gap-${p.id}`} class="pd-gap" aria-hidden="true" />);
    group = p.group || null;
    const sel = p.id === pageId && !searching;
    items.push(
      <li key={p.id}>
        <button type="button" class={`pd-nav${sel ? ' on' : ''}`} onClick={() => go(p.id)} aria-current={sel ? 'page' : undefined}>
          <PageIcon kind={p.icon} /><span>{p.title}</span>{p.toggleable && <i class="pd-dot" />}
        </button>
      </li>
    );
    return items;
  });

  return (
    <div class="pd-wrap">
      <div class="pd-themes" role="radiogroup" aria-label="Menu theme">
        <span class="faint small">Theme</span>
        {THEMES.map(x => (
          <button type="button" key={x.name} role="radio" aria-checked={x.name === theme} class={`pd-theme-chip${x.name === theme ? ' on' : ''}`}
            onClick={() => setTheme(x.name)}>
            <i style={{ background: x.window.replace(/[\d.]+\)$/, '1)'), borderColor: x.accent }}><b style={{ background: x.accent }} /></i>{x.name}
          </button>
        ))}
      </div>
      <div ref={root} class={`pd${size.narrow ? ' narrow' : ''}${t.light ? ' light' : ' dark'}`} style={{ ...vars, '--u': `${size.u}px` }}>
        <div class="pd-stage">
          <div class="pd-win" role="application" aria-roledescription="menu demo" aria-label={`Prism menu demo, ${theme} theme`}>
            <aside class="pd-side">
              <div class="pd-brand"><Gem theme={t} /><b>Prism</b><span>v{DATA.version}</span></div>
              <label class="pd-search">
                <svg viewBox="-6 -6 12 12" aria-hidden="true"><circle cx="-1" cy="-1" r="3" /><path d="M1.3 1.3 3.6 3.6" /></svg>
                <input type="search" value={query} placeholder="Search settings" aria-label="Search settings"
                  onInput={e => setQuery(e.currentTarget.value)} />
              </label>
              <ul class="pd-pages">{nav}</ul>
              <span class="pd-esc">Esc to close</span>
            </aside>
            <main class="pd-page">
              <header class="pd-page-head">
                <div class="grow">
                  <h3>{searching ? 'Search' : page.title}</h3>
                  <p>{searching ? count(found.reduce((n, g) => n + g.settings.length, 0)) : page.subtitle}</p>
                </div>
                {!searching && page.sources && <button type="button" class="pd-ctrl pd-btn" onClick={demo}>Test all</button>}
                {!searching && page.sections && <button type="button" class="pd-ctrl pd-btn" onClick={demo}>Reset</button>}
                {!searching && page.toggleable && <button type="button" class="pd-hit" onClick={demo} aria-label={`${page.title} on`}><Switch on /></button>}
              </header>
              <div class="pd-body" ref={body}>
                {searching ? (
                  found.length ? found.map(g => (
                    <section class="pd-card" key={g.page.id}>
                      <header class="pd-card-head"><button type="button" class="pd-sec pd-link" onClick={() => go(g.page.id)}>{g.page.title}</button></header>
                      <div class="pd-card-body">{g.settings.map(s => <Row key={s.key} s={s} page={g.page} compact={false} w={pageW} {...shared} />)}</div>
                    </section>
                  )) : <p class="pd-msg">Nothing matches “{query.trim()}”.</p>
                ) : page.sources ? (
                  SOURCES.map(r => <SourceRow key={r.id} r={r} page={page.title} card demo={demo} />)
                ) : page.note ? (
                  <p class="pd-msg">{page.note}</p>
                ) : (
                  page.sections.map(sec => {
                    const id = `${page.id}/${sec.key}`;
                    return <Section key={id} sec={sec} page={page} w={pageW} open={open.has(id)} onFold={() => fold(id)} {...shared} />;
                  })
                )}
              </div>
              <footer class="pd-foot">
                <span class={hint ? 'pd-hint' : ''} aria-live="polite">{hint ? HINT : 'Saves instantly'}</span>
                <button type="button" class="pd-done" onClick={demo}>Done</button>
              </footer>
            </main>
          </div>
        </div>
        {tipState && <div class="pd-tip" style={{ left: `${tipState.x + 10}px`, top: `${tipState.y + 14}px` }}>{tipState.text}</div>}
      </div>
    </div>
  );
}
