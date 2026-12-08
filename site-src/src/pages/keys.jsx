// Keys (KEY_ADMIN only, linked nowhere else): make keys for friends, pick
// what each can do (a preset, then any change per section), how far back
// they can edit and remove, and when the key runs out. Anyone else is sent
// home.
import '../styles/base.css';
import '../styles/shell.css';
import '../styles/common.css';
import '../styles/keys.css';
import { useState, useEffect } from 'preact/hooks';
import { mount } from '../lib/mount.js';
import { Shell } from '../ui/Shell.jsx';
import { Icon } from '../ui/icons.jsx';
import { ItemIcon } from '../ui/items.jsx';
import { ErrorBox, HeadEmblem, Tabs, copyText } from '../ui/common.jsx';
import { Switch, NumberField, DateTimeField } from '../ui/controls.jsx';
import { checkKey } from '../ui/KeyDialog.jsx';
import { siteKey } from '../lib/key.js';
import { get, post, patch, del, enc } from '../lib/api.js';
import { ago } from '../lib/format.js';
import { toast } from '../lib/toast.js';

const NAME = /^[A-Za-z0-9_]{2,16}$/;
const DAY = 86400000;
const home = () => location.replace('index.html');
const GROUP_ICON = { pages: 'ui:eye', actions: 'ui:book', apis: 'block:enchanting' };
const EXPIRY = [['never', 'Never'], ['1', '1 day'], ['7', '1 week'], ['30', '1 month'], ['date', 'Date']];
const label = p => p.label.replace(/\s*\(.*\)$/, ''); // the days are their own fields here

// Settings <-> the form: { perms, editDays, deleteDays, expiresAt (ms|null) }
const fromKey = k => ({ perms: k.perms, editDays: String(k.editDays), deleteDays: String(k.deleteDays), expiresAt: k.expiresAt ? Date.parse(k.expiresAt) : null, expiry: k.expiresAt ? 'date' : 'never' });
const fromPreset = p => ({ perms: p.perms, editDays: String(p.editDays), deleteDays: String(p.deleteDays), expiresAt: null, expiry: 'never' });
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
function presetOf(meta, st) {
  const p = meta.presets.find(x => sameSet(x.perms, st.perms) && String(x.editDays) === String(st.editDays) && String(x.deleteDays) === String(st.deleteDays));
  return p ? p.id : 'custom';
}
function body(st) {
  const expiresAt = st.expiry === 'never' ? null : st.expiry === 'date' ? st.expiresAt : Date.now() + Number(st.expiry) * DAY;
  return { perms: st.perms, editDays: Number(st.editDays || 0), deleteDays: Number(st.deleteDays || 0), expiresAt };
}
function expiryText(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (t <= Date.now()) return { text: 'Expired', cls: 'bad' };
  const d = Math.ceil((t - Date.now()) / DAY);
  return { text: d <= 1 ? 'Expires today' : `Expires in ${d} days`, cls: d <= 3 ? 'warn' : '' };
}

// The editor: preset row, a card per section, then expiry.
function Editor({ meta, st, set, disabled }) {
  const preset = presetOf(meta, st);
  const byId = Object.fromEntries(meta.perms.map(p => [p.id, p]));
  const toggle = (id, on) => set({ ...st, perms: on ? [...st.perms, id] : st.perms.filter(x => x !== id) });
  const dayField = (id, key) => st.perms.includes(id) && (
    <span class="kp-days">
      <NumberField label={`${label(byId[id])} days`} value={st[key]} min={0} max={meta.maxDays} onChange={v => set({ ...st, [key]: v })} />
      <span class="faint small">days</span>
    </span>
  );
  return (
    <div class="kp-editor">
      <Tabs label="Preset" class="small kp-presets" value={preset}
        options={[...meta.presets.map(p => [p.id, p.label]), ['custom', 'Custom', true]]}
        onChange={id => { const p = meta.presets.find(x => x.id === id); if (p) set({ ...fromPreset(p), expiry: st.expiry, expiresAt: st.expiresAt }); }} />
      <div class="kp-groups">
        {meta.groups.map(g => (
          <section key={g.id} class="kp-group">
            <h3><ItemIcon id={GROUP_ICON[g.id] || 'ui:key'} />{g.label}{g.hint && <span class="kp-hint">{g.hint}</span>}<span class="faint small kp-count">{g.perms.filter(p => st.perms.includes(p)).length}/{g.perms.length}</span></h3>
            {g.perms.map(id => (
              <div key={id} class="kp-perm">
                <Switch checked={st.perms.includes(id)} disabled={disabled} onChange={on => toggle(id, on)}>{label(byId[id])}</Switch>
                {id === 'edit' && dayField('edit', 'editDays')}
                {id === 'remove' && dayField('remove', 'deleteDays')}
              </div>
            ))}
          </section>
        ))}
      </div>
      <div class="kp-expiry">
        <span class="kp-lbl">Expires</span>
        <Tabs label="Expires" class="small" value={st.expiry} options={EXPIRY} onChange={v => set({ ...st, expiry: v, expiresAt: v === 'date' ? (st.expiresAt || Date.now() + 7 * DAY) : st.expiresAt })} />
        {st.expiry === 'date' && <DateTimeField label="Expiry date" value={st.expiresAt} min={Date.now()} onChange={v => set({ ...st, expiresAt: v })} />}
      </div>
    </div>
  );
}

function KeyCard({ k, meta, onSaved, onDeleted, onNewKey }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(k.name);
  const [st, setSt] = useState(() => fromKey(k));
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const preset = meta.presets.find(p => p.id === presetOf(meta, fromKey(k)));
  const exp = expiryText(k.expiresAt);
  async function save() {
    const n = name.trim();
    if (!NAME.test(n)) { toast('Name: 2-16 letters, numbers or _'); return; }
    setBusy(true);
    try {
      const doc = await patch(`/viewer-keys/${enc(k.id)}`, { name: n, ...body(st) });
      onSaved(doc); setName(doc.name); setSt(fromKey(doc)); setOpen(false); toast('Saved');
    } catch (err) { toast(err.message || 'Couldn\'t save'); } finally { setBusy(false); }
  }
  async function regen() {
    setBusy(true);
    try {
      const r = await post(`/viewer-keys/${enc(k.id)}/regenerate`, {});
      const { key, ...doc } = r;
      onSaved(doc); onNewKey({ name: doc.name, key });
    } catch (err) { toast(err.message || 'Couldn\'t make a new key'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 3000); return; }
    setBusy(true);
    try { await del(`/viewer-keys/${enc(k.id)}`); toast(`Deleted ${k.name}'s key`); onDeleted(k.id); } catch (err) { toast(err.message || 'Couldn\'t delete it'); setBusy(false); }
  }
  return (
    <li class={`panel kp-card ${open ? 'open' : ''}`}>
      <div class="kp-sum">
        <span class="tile"><ItemIcon id="ui:key" /></span>
        <div class="kp-who">
          <strong>{k.name}</strong>
          <span class="faint small"><span class="mono">…{k.hint}</span>{k.discordName && <> · <span class="kp-discord">@{k.discordName}</span></>} · {k.lastUsedAt ? `used ${ago(Date.parse(k.lastUsedAt))}` : 'never used'}</span>
        </div>
        <span class="chip">{preset ? preset.label : 'Custom'}</span>
        {exp && <span class={`chip ${exp.cls}`}>{exp.text}</span>}
        <span class="grow" />
        <button type="button" class="btn small" aria-expanded={open} onClick={() => { setOpen(!open); setName(k.name); setSt(fromKey(k)); }}><Icon name="settings" />{open ? 'Close' : 'Edit'}</button>
        <button type="button" class={`btn small ${sure ? 'danger' : 'ghost'}`} disabled={busy} onClick={remove}><Icon name="trash" />{sure ? 'Sure?' : 'Delete'}</button>
      </div>
      {open && (
        <div class="kp-body">
          <div class="kp-row">
            <span class="kp-lbl">Name</span>
            <input class="input kp-name" aria-label="Name" maxLength={16} value={name} onInput={e => setName(e.currentTarget.value)} />
          </div>
          <Editor meta={meta} st={st} set={setSt} disabled={busy} />
          <div class="kp-row kp-actions">
            <button type="button" class="btn ghost kp-regen" disabled={busy} onClick={regen} title="The old key stops working"><Icon name="refresh" />New key</button>
            <button type="button" class="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" class="btn ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
    </li>
  );
}

function Keys() {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState(null); // { keys, perms, groups, presets, maxDays }
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [st, setSt] = useState(null);
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try { const d = await get('/viewer-keys', { maxAge: 0 }); setData(d); setSt(s => s || fromPreset(d.presets[0])); } catch (err) { setError(err); }
  }
  useEffect(() => {
    if (!siteKey.value) { home(); return; }
    checkKey().then(who => { if (who !== 'admin') home(); else { setReady(true); load(); } });
  }, []);

  async function make(e) {
    e.preventDefault();
    const n = name.trim();
    if (!NAME.test(n)) { toast('Name: 2-16 letters, numbers or _'); return; }
    setBusy(true);
    try {
      const r = await post('/viewer-keys', { name: n, ...body(st) });
      setMade({ name: r.name, key: r.key });
      const { key, ...doc } = r; // the key itself stays only in the box above
      setData({ ...data, keys: [doc, ...data.keys] });
      setName(''); setSt(fromPreset(data.presets[0]));
    } catch (err) { toast(err.message || 'Couldn\'t make the key'); } finally { setBusy(false); }
  }

  if (!ready) return <Shell bg="unlock"><div class="page wrap" /></Shell>;
  return (
    <Shell bg="unlock">
      <div class="page wrap keys-page">
        <header class="page-head">
          <div class="grow">
            <p class="eyebrow"><ItemIcon id="ui:key" />Admin</p>
            <h1>Keys</h1>
            <p>Keys for friends and what each one can do.</p>
          </div>
          <HeadEmblem id="ui:key" />
        </header>

        <form class="panel pad kp-new" onSubmit={make}>
          <h2 class="kp-title">New key</h2>
          <div class="kp-row">
            <input class="input grow" aria-label="Name" maxLength={16} placeholder="Name" value={name} onInput={e => setName(e.currentTarget.value)} />
            <button type="submit" class="btn primary" disabled={busy || !data}><Icon name="plus" />{busy ? 'Making…' : 'Make key'}</button>
          </div>
          {made && (
            <div class="notice" role="status">
              <Icon name="unlock" />
              <span class="grow">{made.name}'s key, shown once: <code class="mono">{made.key}</code></span>
              <button type="button" class="btn small" onClick={() => copyText(made.key, toast)}><Icon name="copy" />Copy</button>
              <button type="button" class="btn small ghost" aria-label="Hide" onClick={() => setMade(null)}><Icon name="close" /></button>
            </div>
          )}
          {data && st && <Editor meta={data} st={st} set={setSt} disabled={busy} />}
        </form>

        <ErrorBox error={error} onRetry={load} what="the keys" />
        {data && (
          <>
            <h2 class="kp-title kp-list-title">Keys <span class="faint">{data.keys.length}</span></h2>
            {!data.keys.length && <p class="faint small">No keys yet.</p>}
            <ul class="kp-list">
              {data.keys.map(k => (
                <KeyCard key={k.id} k={k} meta={data} onNewKey={m => { setMade(m); scrollTo({ top: 0, behavior: 'smooth' }); }}
                  onSaved={doc => setData({ ...data, keys: data.keys.map(x => (x.id === doc.id ? doc : x)) })}
                  onDeleted={id => setData({ ...data, keys: data.keys.filter(x => x.id !== id) })} />
              ))}
            </ul>
          </>
        )}
      </div>
    </Shell>
  );
}

mount(<Keys />);
