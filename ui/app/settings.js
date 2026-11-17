// Settings tab: .env, flowrida.json, and the sot_pages clone.
import { esc, icon } from './util.js';

export function shell(state) {
  const settings = state.settings;
  if (!settings) return `<div class="card"><div class="empty">Loading the settings…</div></div>`;

  return `
    <div class="settings-grid">
      <div class="card">
        <div class="card__head"><span class="card__title">.env</span><span class="muted" style="font-size:12.5px">Paths and URLs of the sandbox</span></div>
        <div class="card__body">
          <textarea class="code" id="env-text" data-editor rows="18" spellcheck="false">${esc(settings.envText || settings.envExample)}</textarea>
          <div class="checks" id="env-checks"></div>
          <div class="actions"><button class="btn btn--primary" data-action="save-env">Save .env</button>
            <span class="muted" style="font-size:12.5px;align-self:center">The save checks that SOT_PAGES_PATH is a sot_pages clone.</span></div>
        </div>
      </div>
      <div class="card">
        <div class="card__head"><span class="card__title">flowrida.json</span><span class="muted" style="font-size:12.5px">ERB values and Flowrida globals for every page</span></div>
        <div class="card__body">
          <textarea class="code" id="flowrida-text" data-editor rows="18" spellcheck="false">${esc(settings.flowridaText)}</textarea>
          <div class="actions"><button class="btn btn--primary" data-action="save-flowrida">Save flowrida.json</button>
            <span class="muted" style="font-size:12.5px;align-self:center">A page's own values (detail panel) come first.</span></div>
        </div>
      </div>
      <div class="card" id="clone-card"></div>
      <div class="card">
        <div class="card__head"><span class="card__title">Terminal commands</span><span class="muted" style="font-size:12.5px">The UI runs the same scripts</span></div>
        <div class="card__body">
          <pre class="log" style="max-height:none;margin:0">pnpm copy-page &lt;Brand/PageType/Ticket&gt; [--force]
pnpm fork-page &lt;page&gt; &lt;name&gt;
pnpm start &lt;page&gt;
pnpm build &lt;page&gt;
pnpm link-sot
pnpm ui</pre>
        </div>
      </div>
    </div>`;
}

export function body(state) {
  const settings = state.settings;
  const clone = state.clone;

  const checks = document.querySelector('#env-checks');
  if (checks && settings) {
    const check = (ok, text) => `<div class="check"><span class="dot ${ok ? 'dot--run' : 'dot--fail'}"></span>${text}</div>`;
    checks.innerHTML = [
      check(settings.resolved.sotValid, `SOT_PAGES_PATH <code>${esc(settings.resolved.sot || '(empty)')}</code>`),
      check(settings.resolved.coreTempPathExists, `CORE_TEMP_PATH <code>${esc(settings.resolved.coreTempPath || '(empty: no Core copy)')}</code>`),
    ].join('');
  }

  const card = document.querySelector('#clone-card');
  if (card) {
    card.innerHTML = `
      <div class="card__head"><span class="card__title">sot_pages clone</span>
        <button class="btn btn--small" style="margin-left:auto" data-action="fetch-clone" title="git fetch in the clone. It does not change your files.">${icon('refresh')}Fetch</button></div>
      <div class="card__body">${
        clone?.ok
          ? `<dl class="facts">
              <dt>Path</dt><dd class="mono">${esc(clone.path)}</dd>
              <dt>Branch</dt><dd class="mono">${esc(clone.branch)}${clone.upstream ? ` → ${esc(clone.upstream)}` : ''}</dd>
              <dt>Commit</dt><dd><span class="mono">${esc(clone.commit)}</span> <span class="muted">${esc(clone.date)} · ${esc(clone.subject)}</span></dd>
              <dt>Remote</dt><dd>${clone.behind ? `<span class="chip chip--warn chip--small">${clone.behind} behind</span>` : '<span class="chip chip--run chip--small">up to date</span>'}${clone.ahead ? ` <span class="chip chip--small">${clone.ahead} ahead</span>` : ''}</dd>
              <dt>Changed files</dt><dd>${clone.dirty}</dd>
              <dt>Node</dt><dd>${clone.node.wanted === clone.node.running ? `<span class="mono">${esc(clone.node.running)}</span>` : `<span class="chip chip--warn chip--small">UI runs ${esc(clone.node.running)}, clone wants ${esc(clone.node.wanted)}</span>`}</dd>
              <dt>node_modules</dt><dd>${clone.installed ? 'installed' : '<span class="chip chip--fail chip--small">missing: run pnpm install</span>'}</dd>
            </dl>
            ${clone.behind ? `<div class="callout" style="margin-top:12px">To update, run in the clone: <code>git pull &amp;&amp; pnpm install</code>. The UI does not change the clone.</div>` : ''}`
          : `<div class="callout callout--fail">${esc(clone?.error || 'Loading…')} <code>${esc(clone?.path || '')}</code></div>`
      }</div>`;
  }
  return null;
}
