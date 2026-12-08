// Keys (full-access keys only): view-only keys for friends. Make one, copy
// it (shown once), delete it to cut access.
import { useState, useEffect } from 'preact/hooks';
import { Icon } from '../ui/icons.jsx';
import { ErrorBox, copyText } from '../ui/common.jsx';
import { get, post, del, enc } from '../lib/api.js';
import { ago } from '../lib/format.js';
import { toast } from '../lib/toast.js';

const NAME = /^[A-Za-z0-9_]{2,16}$/;

function KeyRow({ k, onDeleted }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function remove() {
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 3000); return; }
    setBusy(true);
    try { await del(`/viewer-keys/${enc(k.id)}`); toast(`Deleted ${k.name}'s key`); onDeleted(k.id); } catch (err) { toast(err.message || 'Couldn\'t delete it'); setBusy(false); }
  }
  return (
    <li class="act">
      <div class="grow">
        <div class="act-line"><b>{k.name}</b> <span class="faint mono small">…{k.hint}</span></div>
        <span class="faint small">Made {ago(Date.parse(k.createdAt))} · {k.lastUsedAt ? `used ${ago(Date.parse(k.lastUsedAt))}` : 'never used'}</span>
      </div>
      <button type="button" class={`btn small ${sure ? 'danger' : 'ghost'}`} disabled={busy} onClick={remove}><Icon name="trash" />{sure ? 'Sure?' : 'Delete'}</button>
    </li>
  );
}

export function Keys() {
  const [keys, setKeys] = useState([]);
  const [state, setState] = useState({ loading: true });
  const [name, setName] = useState('');
  const [made, setMade] = useState(null); // { name, key } right after making one
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setState({ loading: true });
    try { setKeys((await get('/viewer-keys', { maxAge: 0 })).keys); setState({}); } catch (err) { setState({ error: err }); }
  }
  useEffect(() => { load(); }, []);

  async function make(e) {
    e.preventDefault();
    const n = name.trim();
    if (!NAME.test(n)) { setError('Name: 2-16 letters, numbers or _'); return; }
    setBusy(true); setError('');
    try {
      const r = await post('/viewer-keys', { name: n });
      setMade({ name: r.name, key: r.key });
      setKeys([{ id: r.id, name: r.name, hint: r.hint, createdAt: r.createdAt, lastUsedAt: null }, ...keys]);
      setName('');
    } catch (err) { setError(err.message || 'Couldn\'t make the key'); } finally { setBusy(false); }
  }

  return (
    <div class="panel pad activity keys">
      <form class="denick-head" onSubmit={make}>
        <label class="sr-only" for="vk-name">Name</label>
        <input id="vk-name" class="input grow" maxLength={16} placeholder="Name" value={name} onInput={e => setName(e.currentTarget.value)} />
        <button type="submit" class="btn small primary" disabled={busy}><Icon name="plus" />{busy ? 'Making…' : 'Make key'}</button>
      </form>
      {error && <p class="notice bad" role="alert"><Icon name="alert" />{error}</p>}
      {made && (
        <div class="notice" role="status">
          <Icon name="unlock" />
          <span class="grow">{made.name}'s key (shown once): <code class="mono">{made.key}</code></span>
          <button type="button" class="btn small" onClick={() => copyText(made.key, toast)}><Icon name="copy" />Copy</button>
          <button type="button" class="btn small ghost" aria-label="Hide" onClick={() => setMade(null)}><Icon name="close" /></button>
        </div>
      )}
      <ErrorBox error={state.error} onRetry={load} what="the keys" />
      {!state.loading && !state.error && !keys.length && <p class="faint small">No view-only keys yet.</p>}
      <ul class="act-list">{keys.map(k => <KeyRow key={k.id} k={k} onDeleted={id => setKeys(keys.filter(x => x.id !== id))} />)}</ul>
      {state.loading && <div class="denick-skel">{[1, 2].map(i => <div key={i} class="skel" style={{ height: '44px' }} />)}</div>}
    </div>
  );
}
