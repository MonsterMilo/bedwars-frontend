// Prism: the public injectable, its download and its plugins. The newest build comes from GitHub
// releases (through the backend), so publishing a release there is all it takes to go live.
import '../styles/base.css';
import '../styles/shell.css';
import '../styles/common.css';
import '../styles/download.css';
import '../styles/prism-demo.css';
import { useState, useEffect, useMemo, useRef } from 'preact/hooks';
import { mount } from '../lib/mount.js';
import { Shell, Logo } from '../ui/Shell.jsx';
import { Icon } from '../ui/icons.jsx';
import { Loading, ErrorBox, HeadEmblem } from '../ui/common.jsx';
import { ItemIcon } from '../ui/items.jsx';
import { useAsync } from '../lib/useAsync.js';
import { PrismDemo } from '../ui/PrismDemo.jsx';
import { get } from '../lib/api.js';

const REPO = 'MonsterMilo/prism';
const REPO_URL = `https://github.com/${REPO}`;
const ASSET_PREFIX = `${REPO_URL}/releases/download/`;

// Only ever link files that live in this repo's releases.
function clean(rel) {
  if (!rel) return null;
  const assets = (rel.assets || []).filter(a => typeof a.browser_download_url === 'string' && a.browser_download_url.startsWith(ASSET_PREFIX));
  return { ...rel, assets };
}

// Straight from GitHub, which allows each connection 60 of these an hour.
async function fromGithub(signal) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=10`, {
    signal, headers: { Accept: 'application/vnd.github+json' }, referrerPolicy: 'no-referrer'
  });
  if (res.status === 403 || res.status === 429) throw new Error('GitHub is busy. Try again later.');
  if (!res.ok) throw new Error("Couldn't reach GitHub.");
  const list = await res.json();
  return clean(Array.isArray(list) ? list.find(r => r && !r.draft) : null);
}

// Newest published build, pre-releases included (Prism is early). null = none yet. The backend
// keeps GitHub's answer for everyone; GitHub itself only when the backend doesn't answer in time.
async function latestRelease(signal) {
  let timer;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('slow')), 12_000); });
    const { release } = await Promise.race([get('/site/prism/release', { signal, maxAge: 0 }), late]);
    return clean(release);
  } catch (err) {
    if (signal && signal.aborted) throw err;
  } finally {
    clearTimeout(timer);
  }
  return fromGithub(signal);
}

function size(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1048576) return `${(b / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(b / 1024))} KB`;
}
function Release({ rel }) {
  const main = rel.assets.find(a => /\.exe$/i.test(a.name));
  return (
    <section class="panel pad lit dl-card" aria-labelledby="dl-version">
      <div class="dl-top">
        <div class="dl-logo" aria-hidden="true"><Logo size={34} /></div>
        <div class="grow">
          <h2 id="dl-version">Prism {rel.tag_name || rel.name}</h2>
          <p class="faint small">Windows 10 or 11 · Minecraft 1.8.9</p>
        </div>
      </div>
      {main ? (
        <div class="dl-actions">
          <a class="btn primary dl-btn" href={main.browser_download_url} rel="noopener noreferrer">
            <Icon name="download" />Download<span class="dl-size">{size(main.size)}</span>
          </a>
          <a class="btn" href={REPO_URL} target="_blank" rel="noopener noreferrer"><Icon name="code" />Source</a>
        </div>
      ) : <p class="faint">This build has no files yet.</p>}
      <p class="faint small">New versions update in one click from the app.</p>
    </section>
  );
}

function ComingSoon() {
  return (
    <section class="panel pad lit dl-card dl-soon" aria-labelledby="dl-soon">
      <div class="dl-top">
        <div class="dl-logo" aria-hidden="true"><Logo size={34} /></div>
        <div class="grow">
          <h2 id="dl-soon">Coming soon</h2>
          <p class="faint">The first public build isn't out yet. It will show up here when it is.</p>
        </div>
      </div>
      <div class="dl-actions">
        <button type="button" class="btn primary dl-btn" disabled><Icon name="download" />Download</button>
        <a class="btn" href={REPO_URL} target="_blank" rel="noopener noreferrer"><Icon name="code" />Source on GitHub</a>
      </div>
    </section>
  );
}

// Plugins: what's listed so far and the way to the plugins page.
function PluginsBlock() {
  const { data } = useAsync(signal => get('/site/plugins', { signal, maxAge: 60_000 }).catch(() => null), []);
  const list = (data && data.plugins) || [];
  return (
    <section class="panel pad dl-plug" aria-labelledby="dl-plug">
      <div class="dl-plug-head">
        <span class="dl-plug-ico" aria-hidden="true"><Icon name="code" /></span>
        <div class="grow">
          <h2 id="dl-plug">Plugins</h2>
          <p class="faint">Add features to Prism.</p>
        </div>
        {list.length > 0 && <span class="chip">{list.length} listed</span>}
      </div>
      {list.length > 0 ? (
        <ul class="dl-plug-list">
          {list.slice(0, 3).map(p => (
            <li key={p.id}><a href="plugins.html"><b>{p.name}</b><span class="faint small">by {p.author} · {p.category}</span></a></li>
          ))}
        </ul>
      ) : <p class="dl-plug-empty faint small">None listed yet. Made one? Send it in.</p>}
      <div class="dl-actions">
        <a class="btn primary" href="plugins.html"><Icon name="code" />Browse plugins</a>
        <a class="btn" href="plugins.html?tab=submit"><Icon name="plus" />Submit a plugin</a>
      </div>
    </section>
  );
}

const STEPS = [
  ['Start Minecraft 1.8.9', 'Lunar Client, Forge or vanilla.'],
  ['Run Prism.exe', 'It loads into the game by itself.'],
  ['Press Right Ctrl', 'Opens the menu. Add your Hypixel key in Sources and keys.']
];

// [file, big width, small width, height at big width, title, line]: real screenshots, menus cut out
// along the window's edge.
const SHOTS = [
  ['menu-stats', 1536, 960, 907, 'The menu', 'Every setting in one place. Press Right Ctrl in game.'],
  ['tab', 930, 640, 520, 'Stats in the tab list', 'Level, FKDR, WLR, finals and wins for everyone in your game.'],
  ['menu-anticheat', 1536, 960, 907, 'Anticheat', 'Pick the checks that run and where each alert shows.'],
  ['chat', 1000, 640, 440, 'Chat tabs', 'All, Party and Guild tabs, plus search, under the chat box.'],
  ['menu-helpers', 1536, 960, 907, 'Helpers, in Midnight', 'Timers and status lines for your game. Six themes to pick from.'],
  ['menu-visuals', 1536, 960, 907, 'Visuals', 'Chat cleanup, faces, hotbar and hitboxes.']
];
const SLIDE_MS = 6500;

const calm = () => document.documentElement.dataset.motion === 'reduce'
  || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// A crossfading slideshow. Pauses on hover, focus, a hidden tab, or reduced motion.
function Shots() {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(() => new Set([0, 1]));
  const still = useMemo(calm, []);
  const swipe = useRef(null);
  const n = SHOTS.length;
  const go = i => {
    const next = (i + n) % n;
    setAt(next);
    setSeen(s => (s.has(next) && s.has((next + 1) % n)) ? s : new Set([...s, next, (next + 1) % n]));
  };
  const playing = !still && !held;

  useEffect(() => {
    if (!playing) return undefined;
    const t = setTimeout(() => { if (!document.hidden) go(at + 1); }, SLIDE_MS);
    return () => clearTimeout(t);
  }, [at, playing]);

  const key = e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
  };
  const down = e => { swipe.current = { x: e.clientX, y: e.clientY }; };
  const up = e => {
    const s = swipe.current; swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(at + (dx < 0 ? 1 : -1));
  };
  const [, , , , title, line] = SHOTS[at];

  return (
    <section class="panel pad dl-reel" aria-roledescription="carousel" aria-label="Screenshots"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocusIn={() => setHeld(true)} onFocusOut={e => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}
      onKeyDown={key}>
      <div class={`dl-stage${still ? ' still' : ''}`} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { swipe.current = null; }}>
        {SHOTS.map(([f, big, small, h, t], i) => (
          <figure key={f} class={`dl-slide${i === at ? ' on' : ''}`} aria-hidden={i === at ? 'false' : 'true'}
            role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}: ${t}`}>
            {seen.has(i) && (
              <img src={`img/prism/${f}-${big}.webp`} srcset={`img/prism/${f}-${small}.webp ${small}w, img/prism/${f}-${big}.webp ${big}w`}
                sizes="(max-width: 940px) 100vw, 860px" alt={t} width={big} height={h} decoding="async" draggable={false} />
            )}
          </figure>
        ))}
        <button type="button" class="dl-nav prev" onClick={() => go(at - 1)} aria-label="Previous shot"><Icon name="chevron" /></button>
        <button type="button" class="dl-nav next" onClick={() => go(at + 1)} aria-label="Next shot"><Icon name="chevron" /></button>
      </div>
      <div class="dl-cap">
        <div class="grow" aria-live={playing ? 'off' : 'polite'}>
          <h2>{title}</h2>
          <p class="faint">{line}</p>
        </div>
        <span class="dl-count faint small" aria-hidden="true">{at + 1} / {n}</span>
      </div>
      <div class="dl-dots" role="tablist" aria-label="Pick a shot">
        {SHOTS.map(([f, , , , t], i) => (
          <button key={f} type="button" role="tab" aria-selected={i === at} aria-label={t}
            class={`dl-dot${i === at ? ' on' : ''}${i === at && playing ? ' run' : ''}`} onClick={() => go(i)}
            style={{ '--slide': `${SLIDE_MS}ms` }}><i /></button>
        ))}
      </div>
    </section>
  );
}

function Download() {
  const { data, error, loading, reload } = useAsync(signal => latestRelease(signal), []);
  return (
    <Shell bg="download">
      <div class="page wrap">
        <header class="page-head">
          <div class="grow">
            <p class="eyebrow"><ItemIcon id="block:enchanting" />Injectable</p>
            <h1>Prism</h1>
            <p>Stats, anticheat and more for Bed Wars, right in Minecraft 1.8.9. Works on Lunar Client, Forge and vanilla.</p>
          </div>
          <HeadEmblem id="block:enchanting" />
        </header>

        <div class="dl-layout dl-single">
          <div class="dl-main">
            {loading && <div class="panel pad"><Loading lines={4} label="Checking for the latest build" /></div>}
            {error && (
              <>
                <ErrorBox error={error} onRetry={reload} what="the latest build" />
                <a class="btn" href={`${REPO_URL}/releases`} target="_blank" rel="noopener noreferrer"><Icon name="external" />Releases on GitHub</a>
              </>
            )}
            {!loading && !error && (data ? <Release rel={data} /> : <ComingSoon />)}

            <section class="panel pad dl-try" aria-labelledby="dl-try">
              <div class="dl-try-head">
                <h2 class="panel-title" id="dl-try"><Icon name="play" />Try the menu</h2>
                <p class="faint small">The real menu and its settings. Look around; only Theme changes anything.</p>
              </div>
              <PrismDemo />
            </section>

            <Shots />

            <PluginsBlock />

            <section class="panel pad" aria-labelledby="dl-how">
              <h2 class="panel-title" id="dl-how"><Icon name="list" />How to use it</h2>
              <ol class="dl-steps">
                {STEPS.map(([t, d], i) => <li key={i}><b>{t}</b><span class="faint">{d}</span></li>)}
              </ol>
            </section>
          </div>

        </div>
      </div>
    </Shell>
  );
}

mount(<Download />);
