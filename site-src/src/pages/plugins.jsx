// Plugins: community plugins for Prism. Anyone can submit a public GitHub
// release; Milo reviews that exact release before it's listed. We never
// host the files, the cards link to the release on GitHub. The Prism app
// installs listed plugins (Plugins → Browse) from the jar the backend pinned
// when the release was approved.
import '../styles/base.css';
import '../styles/shell.css';
import '../styles/common.css';
import '../styles/plugins.css';
import { useState, useMemo } from 'preact/hooks';
import { mount } from '../lib/mount.js';
import { Shell } from '../ui/Shell.jsx';
import { Icon } from '../ui/icons.jsx';
import { Tabs, Loading, ErrorBox, Empty, HeadEmblem } from '../ui/common.jsx';
import { ItemIcon } from '../ui/items.jsx';
import { Select } from '../ui/controls.jsx';
import { Dialog } from '../ui/Dialog.jsx';
import { get, post, patch, del, enc } from '../lib/api.js';
import { useAsync, useParam } from '../lib/useAsync.js';
import { date, ago } from '../lib/format.js';
import { useSignal } from '../lib/signal.js';
import { keyOwner, siteKey } from '../lib/key.js';
import { toast } from '../lib/toast.js';

const CATEGORIES = ['Overlay', 'Chat', 'Stats', 'Utility', 'Cosmetic', 'Other'];
const CAT_ICON = { Overlay: 'eye', Chat: 'list', Stats: 'trophy', Utility: 'settings', Cosmetic: 'sparkle', Other: 'code' };

function PluginCard({ p, children }) {
  return (
    <article class="plug">
      <div class="plug-top">
        <span class="plug-ico"><Icon name={CAT_ICON[p.category] || 'code'} /></span>
        <div class="plug-title">
          <h3>{p.name}</h3>
          <p class="faint small">by {p.author} · <span class="mono">{p.version || p.tag}</span></p>
        </div>
        <span class="chip">{p.category}</span>
      </div>
      <p class="plug-desc">{p.description}</p>
      {p.changes && (
        <div class="plug-new">
          <p class="plug-new-head">What's new in {p.version || p.tag}</p>
          <p class="plug-new-text">{p.changes}</p>
        </div>
      )}
      {p.prism && <p class="faint small">Needs Prism {p.prism} or newer</p>}
      {children}
      <a class="btn small plug-link" href={p.url} target="_blank" rel="noopener noreferrer"><Icon name="external" />Release on GitHub</a>
    </article>
  );
}

function Browse({ onSubmit }) {
  const { data, error, loading, reload } = useAsync(signal => get('/site/plugins', { signal, maxAge: 60_000 }), []);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const list = (data && data.plugins) || [];
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter(p => (cat === 'all' || p.category === cat) && (!s || `${p.name} ${p.author} ${p.description}`.toLowerCase().includes(s)));
  }, [data, q, cat]);
  if (loading && !data) return <div class="panel pad"><Loading lines={4} label="Loading plugins" /></div>;
  if (error) return <ErrorBox error={error} onRetry={reload} what="plugins" />;
  if (!list.length) {
    return (
      <div class="panel pad plug-empty">
        <Empty icon="code">No plugins yet.</Empty>
        <button type="button" class="btn primary" onClick={onSubmit}><Icon name="plus" />Submit one</button>
      </div>
    );
  }
  const cats = CATEGORIES.filter(c => list.some(p => p.category === c));
  return (
    <>
      <div class="plug-tools">
        <Tabs label="Category" value={cat} onChange={setCat} options={[['all', 'All'], ...cats.map(c => [c, c])]} />
        <input class="input plug-search" type="search" placeholder="Find a plugin" value={q} onInput={e => setQ(e.currentTarget.value)} aria-label="Find a plugin" />
      </div>
      <div class="plug-grid">{shown.map(p => <PluginCard key={p.id} p={p} />)}</div>
      {!shown.length && <div class="panel pad"><Empty>No plugin matches.</Empty></div>}
    </>
  );
}

const BLANK = { name: '', description: '', author: '', category: '', repo: '', tag: '', contact: '', website: '' };
const REPO_OK = /^(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/?$|^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;

function Submit() {
  const [f, setF] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const set = k => e => setF(x => ({ ...x, [k]: e && e.currentTarget ? e.currentTarget.value : e }));
  function problem() {
    if (f.name.trim().length < 2) return 'Give it a name.';
    if (f.description.trim().length < 10) return 'Say what it does (at least 10 characters).';
    if (!f.author.trim()) return 'Who made it?';
    if (!f.category) return 'Pick a category.';
    if (!REPO_OK.test(f.repo.trim())) return 'The repo is a GitHub link, like github.com/you/plugin.';
    if (!/^[A-Za-z0-9._\-/+]{1,60}$/.test(f.tag.trim())) return 'The release tag is like v1.0.0.';
    return '';
  }
  async function send(e) {
    e.preventDefault();
    const p = problem();
    if (p) { setErr(p); return; }
    setBusy(true); setErr('');
    try { await post('/site/plugins', f); setDone(true); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  if (done) {
    return (
      <div class="panel pad plug-done">
        <Icon name="check" />
        <h2>Submitted</h2>
        <p class="faint">It shows here once it's approved.</p>
        <button type="button" class="btn" onClick={() => { setF(BLANK); setDone(false); }}>Submit another</button>
      </div>
    );
  }
  return (
    <form class="panel pad plug-form" onSubmit={send} noValidate>
      <p class="faint small plug-rules">Link a public GitHub repo and one release that has your plugin's .jar (with its plugin.properties). We review that exact release, so a new version needs a new submission.</p>
      <div class="plug-fields">
        <label class="field"><span>Name</span><input class="input" value={f.name} onInput={set('name')} maxLength={40} required /></label>
        <label class="field"><span>Author</span><input class="input" value={f.author} onInput={set('author')} maxLength={32} required /></label>
        <div class="field"><span id="pl-cat">Category</span><Select label="Category" value={f.category} onChange={set('category')} options={CATEGORIES.map(c => [c, c])} placeholder="Pick one" /></div>
        <label class="field wide"><span>What it does</span><textarea class="input" rows={3} value={f.description} onInput={set('description')} maxLength={300} required /><small class="faint">{f.description.length}/300</small></label>
        <label class="field"><span>GitHub repo</span><input class="input" value={f.repo} onInput={set('repo')} placeholder="github.com/you/plugin" maxLength={140} spellcheck={false} required /></label>
        <label class="field"><span>Release tag</span><input class="input mono" value={f.tag} onInput={set('tag')} placeholder="v1.0.0" maxLength={60} spellcheck={false} required /></label>
        <label class="field wide"><span>Contact <em class="faint">(optional, only we see it)</em></span><input class="input" value={f.contact} onInput={set('contact')} placeholder="Discord name" maxLength={60} /></label>
        {/* People never see this; bots fill it in. */}
        <label class="plug-trap" aria-hidden="true">Website<input tabIndex={-1} autocomplete="off" value={f.website} onInput={set('website')} /></label>
      </div>
      {err && <p class="bad-text small" role="alert">{err}</p>}
      <button type="submit" class="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Submit for review'}</button>
    </form>
  );
}

// Review: every submission by status. Listed ones can be hidden (off the site and the app, back on
// with one click), anything can be edited or deleted for good.
const STATUS = {
  pending: { label: 'Pending', chip: 'warn' },
  approved: { label: 'Listed', chip: 'good' },
  hidden: { label: 'Hidden', chip: '' },
  rejected: { label: 'Rejected', chip: 'bad' }
};
const VIEWS = [['pending', 'Pending'], ['approved', 'Listed'], ['hidden', 'Hidden'], ['rejected', 'Rejected'], ['all', 'All']];

// "1.10.0" > "1.9.2"
function compareVersions(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

// plugin id -> the listed submission the site and app serve (the newest version), like the backend picks it
function liveVersions(all) {
  const best = new Map();
  for (const s of all) {
    if (s.status !== 'approved' || !s.pluginId) continue;
    const cur = best.get(s.pluginId);
    const c = cur ? compareVersions(s.version, cur.version) : 1;
    if (c > 0 || (c === 0 && Date.parse(s.approvedAt) > Date.parse(cur.approvedAt))) best.set(s.pluginId, s);
  }
  return best;
}

function EditDialog({ s, onClose, onSaved }) {
  const [f, setF] = useState(() => ({ name: s.name, author: s.author, category: s.category, description: s.description, changes: s.changes || '' }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = k => e => setF(x => ({ ...x, [k]: e && e.currentTarget ? e.currentTarget.value : e }));
  async function save(e) {
    e.preventDefault();
    const changed = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== s[k]));
    if (!Object.keys(changed).length) { onClose(); return; }
    setBusy(true); setErr('');
    try { await patch(`/site/plugins/${enc(s.id)}`, changed); onSaved('Saved'); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <Dialog open onClose={onClose} title={`Edit ${s.name}`} class="plug-dialog">
      <form class="plug-fields" onSubmit={save} noValidate>
        <label class="field"><span>Name</span><input class="input" value={f.name} onInput={set('name')} maxLength={40} /></label>
        <label class="field"><span>Author</span><input class="input" value={f.author} onInput={set('author')} maxLength={32} /></label>
        <div class="field wide"><span>Category</span><Select label="Category" value={f.category} onChange={set('category')} options={CATEGORIES.map(c => [c, c])} /></div>
        <label class="field wide"><span>What it does</span><textarea class="input" rows={4} value={f.description} onInput={set('description')} maxLength={300} /><small class="faint">{f.description.length}/300</small></label>
        <label class="field wide"><span>What's new <em class="faint">(optional)</em></span><textarea class="input" rows={4} value={f.changes} onInput={set('changes')} maxLength={500} placeholder="- Fixed …" /><small class="faint">{f.changes.length}/500</small></label>
        {err && <p class="bad-text small wide" role="alert">{err}</p>}
        <div class="dialog-actions wide">
          <button type="button" class="btn" onClick={onClose}>Cancel</button>
          <button type="submit" class="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Dialog>
  );
}

// Update: shows the repo's newest release, with the description and "What's new" to edit before it's listed.
function UpdateDialog({ s, onClose, onDone }) {
  const { data, error, loading, reload } = useAsync(signal => get(`/site/plugins/${enc(s.id)}/update`, { signal, maxAge: 0 }), [s.id]);
  const [desc, setDesc] = useState(s.description);
  const [changes, setChanges] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const notes = changes != null ? changes : (data && data.notes) || '';
  async function go(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await post(`/site/plugins/${enc(s.id)}/update`, { tag: data.tag, description: desc, changes: notes });
      onDone(`Updated to ${r.tag}`);
    } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <Dialog open onClose={onClose} title={`Update ${s.name}`} class="plug-dialog">
      {loading && !data && <Loading lines={2} label="Checking GitHub" />}
      {error && (
        <>
          <p class="faint">{error.message}</p>
          <div class="dialog-actions"><button type="button" class="btn" onClick={reload}><Icon name="refresh" />Check again</button><button type="button" class="btn" onClick={onClose}>Close</button></div>
        </>
      )}
      {data && (
        <form class="plug-fields" onSubmit={go} noValidate>
          <p class="small wide plug-upd-from"><span class="mono">{s.tag}</span><Icon name="chevron" /><a class="mono" href={data.url} target="_blank" rel="noopener noreferrer">{data.tag}</a><span class="faint">newest on GitHub</span></p>
          <label class="field wide"><span>What it does</span><textarea class="input" rows={3} value={desc} onInput={e => setDesc(e.currentTarget.value)} maxLength={300} /><small class="faint">{desc.length}/300</small></label>
          <label class="field wide"><span>What's new <em class="faint">(optional{data.notes ? ', filled from the release notes' : ''})</em></span><textarea class="input" rows={5} value={notes} onInput={e => setChanges(e.currentTarget.value)} maxLength={500} placeholder="- Fixed …" /><small class="faint">{notes.length}/500</small></label>
          {err && <p class="bad-text small wide" role="alert">{err}</p>}
          <div class="dialog-actions wide">
            <button type="button" class="btn" onClick={onClose}>Cancel</button>
            <button type="submit" class="btn primary" disabled={busy}><Icon name="refresh" />{busy ? 'Checking the jar…' : `Update to ${data.tag}`}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function DeleteDialog({ s, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { await del(`/site/plugins/${enc(s.id)}`); onDone('Deleted'); } catch (x) { toast(x.message); setBusy(false); }
  }
  return (
    <Dialog open onClose={onClose} title={`Delete ${s.name} ${s.version || s.tag}?`} class="plug-dialog small">
      <p class="faint">It's removed for good{s.status === 'approved' ? ', from the site and the Prism app too' : ''}. Listing it again needs a new submission.{s.status === 'approved' ? ' To take it down for now, hide it instead.' : ''}</p>
      <div class="dialog-actions">
        <button type="button" class="btn" onClick={onClose}>Cancel</button>
        <button type="button" class="btn danger" disabled={busy} onClick={go}><Icon name="trash" />{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
    </Dialog>
  );
}

function Review() {
  const key = useSignal(siteKey);
  const { data, error, loading, reload } = useAsync(signal => get('/site/plugins/review', { signal, maxAge: 0 }), [key]);
  const [show, setShow] = useParam('show', 'pending');
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [updating, setUpdating] = useState(null);
  const all = (data && data.submissions) || [];
  const live = useMemo(() => liveVersions(all), [data]);
  const view = VIEWS.some(v => v[0] === show) ? show : 'pending';
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all.filter(x => (view === 'all' || x.status === view) && (cat === 'all' || x.category === cat)
      && (!s || `${x.name} ${x.author} ${x.repo} ${x.pluginId || ''}`.toLowerCase().includes(s)));
  }, [data, view, cat, q]);
  // Listed and All show one card per plugin, so they count plugins, not versions
  const pluginKey = s => s.pluginId || s.repo.toLowerCase();
  const count = v => {
    const of = v === 'all' ? all : all.filter(x => x.status === v);
    return v === 'approved' || v === 'all' ? new Set(of.map(pluginKey)).size : of.length;
  };
  // Listed and All: one card per plugin (its live version, else its newest), older versions folded inside it
  const groups = useMemo(() => {
    if (view !== 'approved' && view !== 'all') return list.map(s => ({ main: s, older: [] }));
    const by = new Map();
    for (const s of list) {
      const k = pluginKey(s);
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(s);
    }
    return [...by.values()].map(arr => {
      const top = arr[0].pluginId && live.get(arr[0].pluginId);
      const main = (top && arr.find(x => x.id === top.id)) || arr.slice().sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))[0];
      const older = arr.filter(x => x !== main).sort((a, b) => compareVersions(b.version || 0, a.version || 0) || Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
      return { main, older };
    });
  }, [list, live, view]);

  function done(msg) { setEditing(null); setDeleting(null); setUpdating(null); toast(msg); reload(); }
  async function act(s, action) {
    setBusy(s.id + action);
    try {
      await post(`/site/plugins/${enc(s.id)}/review`, { action, note: notes[s.id] || '' });
      done({ approve: 'Approved, now listed', reject: 'Rejected', hide: 'Hidden', show: 'Listed again' }[action]);
    } catch (x) { toast(x.message); } finally { setBusy(''); }
  }
  const btn = (s, action, icon, text, cls = '') => (
    <button type="button" class={`btn small ${cls}`} disabled={!!busy} onClick={() => act(s, action)}><Icon name={icon} />{busy === s.id + action ? '…' : text}</button>
  );

  if (loading && !data) return <div class="panel pad"><Loading lines={4} label="Loading submissions" /></div>;
  if (error) return <ErrorBox error={error} onRetry={reload} what="submissions" />;
  return (
    <>
      <div class="plug-tools">
        <Tabs label="Show" value={view} onChange={setShow} options={VIEWS.map(([v, l]) => [v, `${l} (${count(v)})`])} />
        <Select label="Category" class="plug-cat" small value={cat} onChange={setCat} options={[['all', 'All categories'], ...CATEGORIES.map(c => [c, c])]} />
        <input class="input plug-search" type="search" placeholder="Find" value={q} onInput={e => setQ(e.currentTarget.value)} aria-label="Find a submission" />
      </div>
      {!list.length && (
        <div class="panel pad"><Empty icon="check">{q || cat !== 'all' ? 'Nothing matches.' : { pending: 'Nothing to review.', approved: 'Nothing listed.', hidden: 'Nothing hidden.', rejected: 'Nothing rejected.', all: 'No submissions yet.' }[view]}</Empty></div>
      )}
      <div class="plug-grid">
        {groups.map(({ main: s, older }) => {
          const st = STATUS[s.status] || { label: s.status, chip: '' };
          const top = s.pluginId && live.get(s.pluginId);
          const replaced = s.status === 'approved' && top && top.id !== s.id;
          return (
            <PluginCard key={s.id} p={s}>
              <p class="faint small">Sent {ago(Date.parse(s.submittedAt))}{s.contact ? ` · ${s.contact}` : ''}</p>
              {s.jar && <p class="faint small mono" title={s.jar.sha256}>{s.pluginId} {s.version} · {s.jar.name} · {Math.max(1, Math.round(s.jar.size / 1024))} KB</p>}
              {s.jarError && <p class="bad-text small">{s.jarError}</p>}
              <p class="small plug-status">
                {s.status === 'approved' && !replaced ? <span class="chip good">Live</span> : <span class={`chip ${st.chip}`}>{st.label}</span>}
                <span class="faint">
                  {replaced ? `Replaced by ${top.version}` : s.status === 'hidden' && s.hiddenAt ? `Hidden ${ago(Date.parse(s.hiddenAt))}` : s.reviewedAt && s.status !== 'pending' ? date(s.reviewedAt) : ''}
                  {s.note ? ` · ${s.note}` : ''}
                </span>
              </p>
              {s.status === 'pending' && (
                <input class="input" placeholder="Note (optional)" value={notes[s.id] || ''} onInput={e => { const v = e.currentTarget.value; setNotes(n => ({ ...n, [s.id]: v })); }} maxLength={300} aria-label={`Note for ${s.name}`} />
              )}
              <div class="row plug-actions">
                {s.status === 'pending' && <>{btn(s, 'approve', 'check', 'Approve', 'primary')}{btn(s, 'reject', 'close', 'Reject')}</>}
                {s.status === 'approved' && !replaced && (
                  <button type="button" class="btn small primary" disabled={!!busy} onClick={() => setUpdating(s)} title="List the repo's newest GitHub release">
                    <Icon name="refresh" />Update
                  </button>
                )}
                {s.status === 'approved' && btn(s, 'hide', 'eye-off', 'Hide')}
                {s.status === 'hidden' && btn(s, 'show', 'eye', 'List again', 'primary')}
                {s.status === 'rejected' && btn(s, 'approve', 'check', 'Approve')}
                <button type="button" class="btn small ghost" disabled={!!busy} onClick={() => setEditing(s)}><Icon name="edit" />Edit</button>
                {s.status !== 'pending' && <button type="button" class="btn small ghost icon plug-del" disabled={!!busy} onClick={() => setDeleting(s)} aria-label={`Delete ${s.name} ${s.version || s.tag}`} title="Delete"><Icon name="trash" /></button>}
              </div>
              {older.length > 0 && (
                <details class="plug-older">
                  <summary class="small">Older versions ({older.length})</summary>
                  <ul>
                    {older.map(o => {
                      const ost = STATUS[o.status] || { label: o.status, chip: '' };
                      return (
                        <li key={o.id} class="small">
                          <span class="mono">{o.version || o.tag}</span>
                          <span class={`chip ${ost.chip}`}>{o.status === 'approved' ? 'Replaced' : ost.label}</span>
                          <span class="faint grow">{ago(Date.parse(o.submittedAt))}</span>
                          {o.status === 'pending' && btn(o, 'approve', 'check', 'Approve')}
                          {o.status === 'hidden' && btn(o, 'show', 'eye', 'List again')}
                          <a class="btn small ghost icon" href={o.url} target="_blank" rel="noopener noreferrer" title="Release on GitHub" aria-label={`${o.version || o.tag} on GitHub`}><Icon name="external" /></a>
                          <button type="button" class="btn small ghost icon plug-del" disabled={!!busy} onClick={() => setDeleting(o)} title="Delete" aria-label={`Delete ${o.name} ${o.version || o.tag}`}><Icon name="trash" /></button>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </PluginCard>
          );
        })}
      </div>
      {editing && <EditDialog s={editing} onClose={() => setEditing(null)} onSaved={done} />}
      {updating && <UpdateDialog s={updating} onClose={() => setUpdating(null)} onDone={done} />}
      {deleting && <DeleteDialog s={deleting} onClose={() => setDeleting(null)} onDone={done} />}
    </>
  );
}

function Plugins() {
  const owner = useSignal(keyOwner);
  const reviewer = owner === 'milo' || owner === 'admin';
  const [tab, setTab] = useParam('tab', 'browse');
  const tabs = [['browse', 'Browse'], ['submit', 'Submit'], ...(reviewer ? [['review', 'Review']] : [])];
  const cur = tabs.some(t => t[0] === tab) ? tab : 'browse';
  return (
    <Shell>
      <div class="page wrap">
        <header class="page-head">
          <div class="grow">
            <p class="eyebrow"><ItemIcon id="block:crafting" />Plugins</p>
            <h1>Plugins</h1>
            <p>Plugins for Prism, each release reviewed before it's listed. Install them in the Prism app under Plugins → Browse.</p>
          </div>
          <HeadEmblem id="block:crafting" />
        </header>
        <Tabs label="Plugins" value={cur} onChange={setTab} options={tabs} class="plug-tabs" />
        {cur === 'browse' && <Browse onSubmit={() => setTab('submit')} />}
        {cur === 'submit' && <Submit />}
        {cur === 'review' && <Review />}
      </div>
    </Shell>
  );
}

mount(<Plugins />);
