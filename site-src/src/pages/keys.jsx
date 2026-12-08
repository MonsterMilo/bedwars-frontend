// Keys (KEY_ADMIN only, linked nowhere else): make keys for friends, pick
// what each can do, rename or delete them. Anyone else is sent home.
import '../styles/base.css';
import '../styles/shell.css';
import '../styles/common.css';
import '../styles/keys.css';
import { useState, useEffect } from 'preact/hooks';
import { mount } from '../lib/mount.js';
import { Shell } from '../ui/Shell.jsx';
import { Icon } from '../ui/icons.jsx';
import { ItemIcon } from '../ui/items.jsx';
import { ErrorBox, HeadEmblem, copyText } from '../ui/common.jsx';
import { Check } from '../ui/controls.jsx';
import { checkKey } from '../ui/KeyDialog.jsx';
import { siteKey } from '../lib/key.js';
import { get, post, patch, del, enc } from '../lib/api.js';
import { ago } from '../lib/format.js';
import { toast } from '../lib/toast.js';

const NAME = /^[A-Za-z0-9_]{2,16}$/;
const home = () => location.replace('index.html');

function Perms({ all, value, onChange, disabled }) {
  return (
    <div class="kp-perms">
      {all.map(p => (
        <Check key={p.id} checked={value.includes(p.id)} disabled={disabled}
          onChange={on => onChange(on ? [...value, p.id] : value.filter(x => x !== p.id))}>{p.label}</Check>
      ))}
    </div>
  );
}

function KeyCard({ k, all, onSaved, onDeleted }) {
  const [name, setName] = useState(k.name);
  const [perms, setPerms] = useState(k.perms);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const changed = name.trim().toLowerCase() !== k.name || perms.length !== k.perms.length || perms.some(p => !k.perms.includes(p));
  async function save() {
    const n = name.trim();
    if (!NAME.test(n)) { toast('Name: 2-16 letters, numbers or _'); return; }
    setBusy(true);
    try {
      const doc = await patch(`/viewer-keys/${enc(k.id)}`, { name: n, perms });
      onSaved(doc); setName(doc.name); setPerms(doc.perms); toast('Saved');
    } catch (err) { toast(err.message || 'Couldn\'t save'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 3000); return; }
    setBusy(true);
    try { await del(`/viewer-keys/${enc(k.id)}`); toast(`Deleted ${k.name}'s key`); onDeleted(k.id); } catch (err) { toast(err.message || 'Couldn\'t delete it'); setBusy(false); }
  }
  return (
    <li class="panel pad kp-card">
      <div class="kp-row">
        <label class="sr-only" for={`kn-${k.id}`}>Name</label>
        <input id={`kn-${k.id}`} class="input kp-name" maxLength={16} value={name} onInput={e => setName(e.currentTarget.value)} />
        <span class="faint mono small">…{k.hint}</span>
        <span class="grow faint small">{k.lastUsedAt ? `Used ${ago(Date.parse(k.lastUsedAt))}` : 'Never used'}</span>
        <button type="button" class={`btn small ${sure ? 'danger' : 'ghost'}`} disabled={busy} onClick={remove}><Icon name="trash" />{sure ? 'Sure?' : 'Delete'}</button>
      </div>
      <Perms all={all} value={perms} onChange={setPerms} disabled={busy} />
      {changed && (
        <div class="kp-row">
          <button type="button" class="btn small primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" class="btn small ghost" disabled={busy} onClick={() => { setName(k.name); setPerms(k.perms); }}>Undo</button>
        </div>
      )}
    </li>
  );
}

function Keys() {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState(null); // { keys, perms, defaults }
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [perms, setPerms] = useState([]);
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try { const d = await get('/viewer-keys', { maxAge: 0 }); setData(d); setPerms(p => (p.length ? p : d.defaults)); } catch (err) { setError(err); }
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
      const r = await post('/viewer-keys', { name: n, perms });
      setMade({ name: r.name, key: r.key });
      const { key, ...doc } = r; // the key itself stays only in the box above
      setData({ ...data, keys: [doc, ...data.keys] });
      setName(''); setPerms(data.defaults);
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
          <div class="kp-row">
            <label class="sr-only" for="kp-name">Name</label>
            <input id="kp-name" class="input grow" maxLength={16} placeholder="Name" value={name} onInput={e => setName(e.currentTarget.value)} />
            <button type="submit" class="btn primary" disabled={busy || !data}><Icon name="plus" />{busy ? 'Making…' : 'Make key'}</button>
          </div>
          {data && <Perms all={data.perms} value={perms} onChange={setPerms} disabled={busy} />}
          {made && (
            <div class="notice" role="status">
              <Icon name="unlock" />
              <span class="grow">{made.name}'s key, shown once: <code class="mono">{made.key}</code></span>
              <button type="button" class="btn small" onClick={() => copyText(made.key, toast)}><Icon name="copy" />Copy</button>
              <button type="button" class="btn small ghost" aria-label="Hide" onClick={() => setMade(null)}><Icon name="close" /></button>
            </div>
          )}
        </form>

        <ErrorBox error={error} onRetry={load} what="the keys" />
        {data && !data.keys.length && <p class="faint small">No keys yet.</p>}
        {data && (
          <ul class="kp-list">
            {data.keys.map(k => (
              <KeyCard key={k.id} k={k} all={data.perms}
                onSaved={doc => setData({ ...data, keys: data.keys.map(x => (x.id === doc.id ? doc : x)) })}
                onDeleted={id => setData({ ...data, keys: data.keys.filter(x => x.id !== id) })} />
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

mount(<Keys />);
