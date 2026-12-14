/*
 * Open Litter-Robot Card: a compact Lovelace card for Whisker Litter-Robot
 * boxes on Home Assistant's core `litterrobot` integration.
 *
 * Single ES module, no build step, no external imports.
 * Element: <open-litter-robot-card>   Lovelace type: custom:open-litter-robot-card
 * (A different tag from Nova UI's `ha-litter-robot-card`, so both can load.)
 *
 * MIT licensed. An independent rewrite inspired by smokedropp23/ha-litter-robot-card
 * ("Nova UI"); see README for credits.
 */

const VERSION = '1.0.3';
const TAG = 'open-litter-robot-card';
const DOMAIN = 'litterrobot';

/* ---------------------------------------------------------------- helpers */

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const pretty = (s) => {
  s = String(s ?? '').replace(/_/g, ' ');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
};

const BAD = new Set(['unavailable', 'unknown', '', undefined, null]);
const isOk = (so) => !!so && !BAD.has(so.state);

const fmtNum = (v, digits = 1) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '');
  return n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
};

const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

const ago = (t) => {
  const s = (Date.now() - t) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : `${d} d ago`;
};

const tsOf = (so) => {
  const t = Date.parse(so?.state);
  return Number.isFinite(t) ? t : null;
};

/*
 * Status codes of the core integration's `status_code` sensor (lower-case),
 * with the English text from its strings.json, a short chip label and a tone:
 * ready (blue), busy (yellow), warn (orange), bad (red), off (grey).
 */
const STATUS = {
  rdy: ['Ready', 'ready', 'Ready'],
  ccc: ['Ready', 'ready', 'Clean cycle complete'],
  ccp: ['Cycling', 'busy', 'Clean cycle in progress'],
  ec: ['Emptying', 'busy', 'Empty cycle'],
  cd: ['Cat detected', 'busy', 'Cat detected'],
  cst: ['Cat detected', 'busy', 'Cat sensor timing'],
  csi: ['Cat interrupted', 'busy', 'Cat sensor interrupted'],
  p: ['Paused', 'busy', 'Paused'],
  pwru: ['Powering up', 'busy', 'Powering up'],
  pwrd: ['Powering down', 'off', 'Powering down'],
  df1: ['Drawer almost full', 'warn', 'Drawer almost full - 2 cycles left'],
  df2: ['Drawer almost full', 'warn', 'Drawer almost full - 1 cycle left'],
  dfs: ['Drawer full', 'bad', 'Drawer full'],
  sdf: ['Drawer full', 'bad', 'Drawer full at startup'],
  br: ['Bonnet removed', 'bad', 'Bonnet removed'],
  csf: ['Cat sensor fault', 'bad', 'Cat sensor fault'],
  scf: ['Cat sensor fault', 'bad', 'Cat sensor fault at startup'],
  dhf: ['Position fault', 'bad', 'Dump + home position fault'],
  dpf: ['Position fault', 'bad', 'Dump position fault'],
  hpf: ['Position fault', 'bad', 'Home position fault'],
  otf: ['Overtorque fault', 'bad', 'Overtorque fault'],
  pd: ['Pinch detected', 'bad', 'Pinch detect'],
  spf: ['Pinch detected', 'bad', 'Pinch detect at startup'],
  off: ['Off', 'off', 'Off'],
  offline: ['Offline', 'off', 'Offline'],
};
const CYCLING = new Set(['ccp', 'ec', 'p', 'csi']);

const HOPPER = {
  enabled: ['Enabled', 'ready'],
  ready: ['Ready', 'ready'],
  disabled: ['Disabled', 'off'],
  empty: ['Empty', 'bad'],
  litter_low: ['Litter low', 'warn'],
  jammed: ['Jammed', 'bad'],
  motor_fault_short: ['Motor shorted', 'bad'],
  motor_ot_amps: ['Motor overtorqued', 'bad'],
  motor_disconnected: ['Motor disconnected', 'bad'],
  offline: ['Offline', 'off'],
};

const OPTION_TEXT = { on: 'On', off: 'Off', auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' };

/*
 * Entity discovery: [key, domain, translation keys, entity-id suffixes].
 * Matched among the robot device's registry entries, by translation_key first,
 * then by the entity id ending in `_<suffix>`.
 */
const SPEC = [
  ['vacuum', 'vacuum', ['litter_box'], ['litter_box']],
  ['status', 'sensor', ['status_code'], ['status_code']],
  ['litter', 'sensor', ['litter_level'], ['litter_level']],
  ['waste', 'sensor', ['waste_drawer'], ['waste_drawer', 'waste_drawer_level']],
  ['hopper_status', 'sensor', ['hopper_status'], ['hopper_status']],
  ['hopper_connected', 'binary_sensor', ['hopper_connected'], ['hopper_connected']],
  ['pet_weight', 'sensor', ['pet_weight'], ['pet_weight']],
  ['last_seen', 'sensor', ['last_seen'], ['last_seen']],
  ['total_cycles', 'sensor', ['total_cycles'], ['total_cycles']],
  ['sleep_start', 'sensor', ['sleep_mode_start_time'], ['sleep_mode_start_time']],
  ['sleep_end', 'sensor', ['sleep_mode_end_time'], ['sleep_mode_end_time']],
  ['sleeping', 'binary_sensor', ['sleeping'], ['sleeping']],
  ['sleep_mode', 'binary_sensor', ['sleep_mode'], ['sleep_mode']],
  ['power', 'binary_sensor', ['power_status'], ['power_status']],
  ['online', 'binary_sensor', ['online'], ['online']],
  ['laser_dirty', 'binary_sensor', ['laser_dirty'], ['laser_dirty']],
  ['drawer_removed', 'binary_sensor', ['drawer_removed'], ['drawer_removed']],
  ['bonnet_removed', 'binary_sensor', ['bonnet_removed'], ['bonnet_removed']],
  ['reset', 'button', ['reset'], ['reset']],
  ['cycle_delay', 'select', ['cycle_delay'], ['clean_cycle_wait_time_minutes', 'cycle_delay']],
  ['globe_light', 'select', ['globe_light'], ['globe_light']],
  ['globe_brightness', 'select', ['globe_brightness'], ['globe_brightness']],
  ['panel_brightness', 'select', ['brightness_level'], ['panel_brightness']],
  ['night_light', 'light', ['night_light'], ['night_light']],
  ['night_light_mode', 'switch', ['night_light_mode'], ['night_light_mode_enabled', 'night_light_mode']],
  ['panel_lockout', 'switch', ['panel_lockout'], ['panel_lockout', 'panel_lock_enabled']],
  ['firmware', 'update', [], ['firmware']],
];
const ROBOT_TKS = new Set(['status_code', 'litter_box', 'pet_weight', 'litter_level']);

const TABS = [
  ['main', 'Main', 'mdi:view-dashboard-outline'],
  ['cats', 'Cats', 'mdi:cat'],
  ['history', 'History', 'mdi:history'],
  ['settings', 'Settings', 'mdi:cog-outline'],
];

const HIST_DAYS = 30;
const HIST_PAGE = 15;

/** An original line drawing of a Litter-Robot 4: tower, globe opening, LED ring. */
const robotSvg = (tone, label) => `
  <svg class="lr ${tone}" viewBox="0 0 64 80" role="img" aria-label="${esc(label)}">
    <rect class="body" x="7" y="3" width="50" height="74" rx="16"/>
    <rect class="panel" x="22" y="7" width="20" height="5" rx="2.5"/>
    <circle class="dot" cx="32" cy="9.5" r="1.6"/>
    <circle class="globe" cx="32" cy="36" r="17"/>
    <path class="door" d="M19.5 45 A13 13 0 0 1 44.5 45 L44.5 47 L19.5 47 Z"/>
    <circle class="ring" cx="32" cy="36" r="20.5"/>
    <rect class="drawer" x="13" y="62" width="38" height="9" rx="3"/>
    <rect class="handle" x="27" y="65.5" width="10" height="2" rx="1"/>
  </svg>`;

/* ------------------------------------------------------------------ card */

class OpenLitterRobotCard extends HTMLElement {
  static getStubConfig(hass) {
    const ents = hass?.entities || {};
    const hit = Object.entries(ents).find(([eid, e]) => e.platform === DOMAIN && eid.startsWith('vacuum.') && e.device_id);
    return { device_id: hit ? hit[1].device_id : '' };
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._tab = 'main';
    this._snap = {};
    this._pending = new Set();
    this._hist = null; // { at, series: {eid: [[t, s]]}, events: [...] }
    this._histFilter = 'all';
    this._histAll = false;
  }

  setConfig(config) {
    if (!config || typeof config.device_id !== 'string' || !config.device_id.trim()) {
      throw new Error('open-litter-robot-card: `device_id` (the Litter-Robot device) is required');
    }
    this._config = { ...config, device_id: config.device_id.trim() };
    this._disc = null;
    this._hist = null;
    this._histKey = null;
    this._built = false;
    this._snap = {};
    if (this._hass) this._update(true);
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    this._update(false);
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: 'auto' };
  }

  /* ------------------------------------------------------------ discovery */

  _discover() {
    const h = this._hass;
    const ents = h.entities || {};
    const devs = h.devices || {};
    const d = this._disc;
    if (d && d.ents === ents && d.devs === devs) return d;
    const dev = this._config.device_id;
    const map = {};
    const own = Object.entries(ents)
      .filter(([, e]) => e.device_id === dev)
      .sort(([a], [b]) => a.localeCompare(b));
    for (const [key, domain, tks] of SPEC) {
      const hit = own.find(([eid, e]) => eid.startsWith(`${domain}.`) && e.translation_key && tks.includes(e.translation_key));
      if (hit) map[key] = hit[0];
    }
    for (const [key, domain, , sfx] of SPEC) {
      if (map[key]) continue;
      const hit = own.find(([eid]) => eid.startsWith(`${domain}.`) && sfx.some((s) => eid.endsWith(`_${s}`) || eid === `${domain}.${s}`));
      if (hit) map[key] = hit[0];
    }
    if (!map.firmware) {
      const upd = own.find(([eid]) => eid.startsWith('update.'));
      if (upd) map.firmware = upd[0];
    }
    for (const [k, v] of Object.entries(this._config.entities || {})) if (typeof v === 'string' && v) map[k] = v;
    const robot = devs[dev];
    this._disc = {
      ents,
      devs,
      map,
      found: own.length > 0 || Object.keys(this._config.entities || {}).length > 0,
      name: robot?.name_by_user || robot?.name || '',
      cats: this._findCats(ents, devs, robot),
    };
    return this._disc;
  }

  _findCats(ents, devs, robot) {
    if (Array.isArray(this._config.cats)) {
      return this._config.cats
        .filter((c) => c && typeof c === 'object')
        .map((c, i) => ({ id: `cfg${i}`, name: String(c.name || `Cat ${i + 1}`), weight: c.weight, visits: c.visits, image: c.image }));
    }
    const entries = robot?.config_entries || [];
    const byDev = new Map();
    for (const [eid, e] of Object.entries(ents)) {
      if (e.platform !== DOMAIN || !e.device_id || e.device_id === this._config.device_id) continue;
      const pd = devs[e.device_id];
      if (entries.length && pd?.config_entries && !pd.config_entries.some((x) => entries.includes(x))) continue;
      if (!byDev.has(e.device_id)) byDev.set(e.device_id, []);
      byDev.get(e.device_id).push([eid, e]);
    }
    const cats = [];
    for (const [id, list] of byDev) {
      if (list.some(([, e]) => ROBOT_TKS.has(e.translation_key))) continue; // another robot
      const find = (fn) => list.find(([eid, e]) => fn(eid, e))?.[0];
      const visits = find((eid, e) => eid.startsWith('sensor.') && (e.translation_key === 'visits_today' || eid.endsWith('_visits_today')));
      const weight = find(
        (eid, e) => eid.startsWith('sensor.') && (e.translation_key === 'weight' || (eid.endsWith('_weight') && !eid.endsWith('_pet_weight'))),
      );
      if (!weight && !visits) continue;
      const image = find((eid) => eid.startsWith('image.'));
      const pd = devs[id];
      let name = (pd?.name_by_user || pd?.name || '').trim();
      if (!name) {
        const fn = this._hass.states[weight || visits]?.attributes?.friendly_name || '';
        name = fn.replace(/\s*(weight|visits today)\s*$/i, '').trim() || 'Cat';
      }
      cats.push({ id, name, weight, visits, image });
    }
    return cats.sort((a, b) => a.name.localeCompare(b.name));
  }

  _eid(key) {
    return this._discover().map[key];
  }

  /** Tracked state getter: records the dependency for the section being rendered. */
  _s(eid) {
    if (!eid) return undefined;
    if (this._deps) this._deps.add(eid);
    return this._hass.states[eid];
  }

  _k(key) {
    return this._s(this._eid(key));
  }

  _fmt(so, state) {
    if (!so) return '';
    const st = state ?? so.state;
    try {
      if (this._hass.formatEntityState) {
        const out = this._hass.formatEntityState(so, st);
        if (out && out !== st) return out;
      }
    } catch (e) {
      /* fall through to the English maps */
    }
    const dom = so.entity_id?.split('.')[0];
    if (dom === 'sensor' && STATUS[st] && so.entity_id === this._eid('status')) return STATUS[st][2];
    if (dom === 'sensor' && HOPPER[st] && so.entity_id === this._eid('hopper_status')) return HOPPER[st][0];
    return OPTION_TEXT[st] || pretty(st);
  }

  _optText(so, opt) {
    const u = so.attributes?.unit_of_measurement;
    if (u && Number.isFinite(Number(opt))) return `${opt} ${u}`;
    return this._fmt(so, opt);
  }

  _name() {
    if (this._config.title) return this._config.title;
    const d = this._discover();
    if (d.name) return d.name;
    const fn = this._hass.states[d.map.vacuum]?.attributes?.friendly_name || '';
    return fn.replace(/\s*litter box\s*$/i, '').trim() || 'Litter-Robot';
  }

  /* --------------------------------------------------------------- status */

  _statusInfo() {
    const st = this._k('status');
    const vac = this._k('vacuum');
    const sleeping = this._k('sleeping');
    const online = this._k('online');
    let code = isOk(st) ? st.state : null;
    if (!code && vac) code = vac.state === 'unavailable' ? 'offline' : vac.state === 'cleaning' ? 'ccp' : vac.state === 'error' ? 'otf' : 'rdy';
    if (vac?.state === 'unavailable' || online?.state === 'off') code = 'offline';
    let [label, tone, long] = STATUS[code] || [st ? this._fmt(st) : 'Unknown', 'off', st ? this._fmt(st) : 'Unknown'];
    if (STATUS[code] && st?.state === code) long = this._fmt(st);
    if (sleeping?.state === 'on' && tone === 'ready') [label, tone] = ['Sleeping', 'off'];
    return { code, label, tone, long, cycling: CYCLING.has(code) || vac?.state === 'cleaning' || vac?.state === 'paused' };
  }

  _hopperShown() {
    const conn = this._k('hopper_connected');
    const hs = this._k('hopper_status');
    if (conn && isOk(conn)) return conn.state === 'on';
    return isOk(hs) && hs.state !== 'disabled';
  }

  _sleepWindow() {
    const s = tsOf(this._k('sleep_start'));
    const e = tsOf(this._k('sleep_end'));
    return { start: s, end: e };
  }

  /* --------------------------------------------------------------- render */

  _update(force) {
    if (!this._hass) return;
    if (!this._built) {
      this._build();
      force = true;
    }
    for (const s of ['header', 'tab']) if (force || this._changed(s)) this._render(s);
    this._maybeLoadHistory();
  }

  _changed(section) {
    const snap = this._snap[section];
    if (!snap) return true;
    if (snap.disc !== this._discover()) return true;
    for (const [eid, so] of snap.states) if (this._hass.states[eid] !== so) return true;
    return false;
  }

  _render(section) {
    const el = this._el?.[section];
    if (!el) return;
    const active = this.shadowRoot.activeElement;
    if (active && el.contains(active) && active.matches('select, input')) {
      this._pending.add(section);
      return;
    }
    this._deps = new Set();
    try {
      el.innerHTML = section === 'header' ? this._header() : this._tabContent();
    } catch (e) {
      console.error(`${TAG}: render ${section} failed`, e);
      el.innerHTML = `<div class="err">Render error: ${esc(e.message)}</div>`;
    }
    const states = new Map();
    for (const eid of this._deps) states.set(eid, this._hass.states[eid]);
    this._snap[section] = { disc: this._discover(), states };
    this._deps = null;
  }

  _build() {
    const root = this.shadowRoot;
    root.innerHTML = `
      <style>${STYLE}</style>
      <ha-card>
        <div class="hdr" id="header"></div>
        <nav class="tabs" role="tablist" id="tabs"></nav>
        <section id="tab"></section>
        <div class="toast" id="toast" role="status" aria-live="polite"></div>
        <div class="dlg-bg" id="dlg" hidden>
          <div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-text">
            <div id="dlg-body"></div>
            <div class="dlg-btns" id="dlg-btns"></div>
          </div>
        </div>
      </ha-card>`;
    this._el = { header: root.getElementById('header'), tab: root.getElementById('tab') };
    this._renderTabs();
    if (!this._listening) {
      root.addEventListener('click', (e) => this._onClick(e));
      root.addEventListener('change', (e) => this._onChange(e));
      root.addEventListener('focusout', () => {
        if (!this._pending.size) return;
        setTimeout(() => {
          const p = [...this._pending];
          this._pending.clear();
          p.forEach((s) => this._render(s));
        }, 0);
      });
      this._listening = true;
    }
    this._built = true;
  }

  _renderTabs() {
    const nav = this.shadowRoot.getElementById('tabs');
    nav.innerHTML = TABS.map(
      ([id, label, icon]) => `
        <button class="tab ${this._tab === id ? 'on' : ''}" role="tab" aria-selected="${this._tab === id}"
          data-act="tab" data-tab="${id}" aria-label="${label}">
          <ha-icon icon="${icon}"></ha-icon><span>${label}</span>
        </button>`,
    ).join('');
  }

  /* ---------------------------------------------------------------- header */

  _header() {
    const d = this._discover();
    if (!d.found) {
      return `<div class="hdr-row"><div class="robot">${robotSvg('off', 'Litter-Robot')}</div>
        <div class="hdr-text"><div class="name">${esc(this._config.title || 'Litter-Robot')}</div>
        <div class="meta">No Litter-Robot entities found for device <code>${esc(this._config.device_id)}</code>.</div></div></div>`;
    }
    const si = this._statusInfo();
    const meta = [];
    if (si.code === 'offline') {
      const seen = tsOf(this._k('last_seen'));
      if (seen) meta.push(`Last seen ${ago(seen)}`);
    } else if (si.cycling) {
      meta.push('Cycle running');
    } else {
      const last = this._lastCycle();
      if (last) meta.push(`Last cycle ${ago(last)}`);
    }
    const { start, end } = this._sleepWindow();
    if (this._k('sleeping')?.state === 'on' && end) meta.push(`Sleeping until ${clock(end)}`);
    else if (start && end) meta.push(`Sleep ${clock(start)}–${clock(end)}`);
    const st = this._eid('status');
    return `
      <div class="hdr-row">
        <div class="robot">${robotSvg(si.tone + (si.cycling ? ' pulse' : ''), `${this._name()}: ${si.long}`)}</div>
        <div class="hdr-text">
          <div class="name">${esc(this._name())}</div>
          <button class="chip ${si.tone}" ${st ? `data-act="more" data-entity="${esc(st)}"` : 'disabled'} title="${esc(si.long)}">
            <i class="led"></i>${esc(si.label)}</button>
          ${meta.length ? `<div class="meta">${meta.map(esc).join(' · ')}</div>` : ''}
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------ tabs */

  _tabContent() {
    if (!this._discover().found) return '<div class="muted center">Check the card\'s <code>device_id</code>.</div>';
    if (this._tab === 'cats') return this._catsTab();
    if (this._tab === 'history') return this._historyTab();
    if (this._tab === 'settings') return this._settingsTab();
    return this._mainTab();
  }

  _bar(key, label, icon, kind) {
    const so = this._k(key);
    if (!so) return '';
    const ok = isOk(so);
    const v = ok ? Math.max(0, Math.min(100, Number(so.state))) : NaN;
    let tone = '';
    if (Number.isFinite(v)) {
      if (kind === 'waste') tone = v >= 100 ? 'bad' : v >= 80 ? 'warn' : '';
      else tone = v <= 15 ? 'bad' : v <= 35 ? 'warn' : '';
    }
    return `<button class="lvl ${tone}" data-act="more" data-entity="${esc(so.entity_id)}" aria-label="${label} ${Number.isFinite(v) ? Math.round(v) + '%' : 'unknown'}">
      <ha-icon icon="${icon}"></ha-icon><span class="ll">${label}</span>
      <span class="bar"><i style="width:${Number.isFinite(v) ? v : 0}%"></i></span>
      <b>${Number.isFinite(v) ? Math.round(v) + '%' : '–'}</b></button>`;
  }

  _mainTab() {
    const si = this._statusInfo();
    const vac = this._k('vacuum');
    const reset = this._k('reset');
    const offline = si.code === 'offline';
    const bars = [this._bar('litter', 'Litter', 'mdi:texture-box', 'litter'), this._bar('waste', 'Drawer', 'mdi:delete-variant', 'waste')].join('');
    const btns = [];
    if (vac) {
      // One button: Clean while idle, Cancel (stop) while a cycle runs.
      const dis = offline || vac.state === 'unavailable' ? 'disabled' : '';
      btns.push(
        si.cycling && !offline
          ? `<button class="btn stop" data-act="stop" ${dis} title="Stop the running cycle"><ha-icon icon="mdi:stop"></ha-icon>Cancel</button>`
          : `<button class="btn primary" data-act="clean" ${dis}><ha-icon icon="mdi:refresh"></ha-icon>Clean</button>`,
      );
    }
    if (reset) {
      btns.push(`<button class="btn" data-act="reset" ${reset.state === 'unavailable' ? 'disabled' : ''}><ha-icon icon="mdi:restart"></ha-icon>Reset</button>`);
    }
    const lines = [];
    for (const [key, text] of [
      ['laser_dirty', 'Laser sensors dirty: clean them'],
      ['drawer_removed', 'Waste drawer removed'],
      ['bonnet_removed', 'Bonnet removed'],
    ]) {
      const so = this._k(key);
      if (so?.state === 'on') lines.push(`<div class="line warn"><ha-icon icon="mdi:alert-outline"></ha-icon><span>${text}</span></div>`);
    }
    return `
      ${bars ? `<div class="bars">${bars}</div>` : ''}
      ${btns.length ? `<div class="btns n${btns.length}">${btns.join('')}</div>` : ''}
      ${lines.length ? `<div class="lines">${lines.join('')}</div>` : ''}`;
  }

  _catsTab() {
    const cats = this._discover().cats;
    if (!cats.length) return '<div class="muted center">No cats found. Add them with the <code>cats:</code> option.</div>';
    return `<div class="cats">${cats.map((c) => this._catTile(c)).join('')}</div>`;
  }

  _catTile(c) {
    const w = this._s(c.weight);
    const v = this._s(c.visits);
    const img = this._s(c.image);
    const pic = img?.attributes?.entity_picture;
    const unit = w?.attributes?.unit_of_measurement || '';
    const series = (this._hist?.series[c.weight] || []).map(([t, s]) => [t, Number(s)]).filter(([, n]) => Number.isFinite(n));
    const last = this._lastVisit(c);
    const sub = [];
    if (v) sub.push(isOk(v) ? `${fmtNum(v.state, 0)} today` : 'visits unknown');
    if (last) sub.push(ago(last));
    else if (this._hist) sub.push('no recent visit');
    return `<button class="cat" data-act="more" data-entity="${esc(c.weight || c.visits || '')}">
      ${pic ? `<img class="av" src="${esc(this._hass.hassUrl ? this._hass.hassUrl(pic) : pic)}" alt="">` : `<span class="av">${esc(c.name.charAt(0).toUpperCase())}</span>`}
      <span class="cat-main"><span class="cn">${esc(c.name)}</span><span class="muted small">${sub.map(esc).join(' · ')}</span></span>
      <span class="cw"><span>${isOk(w) ? `${esc(fmtNum(w.state))}<small> ${esc(unit)}</small>` : '–'}</span>${series.length >= 2 ? this._spark(series) : ''}</span>
    </button>`;
  }

  _spark(series) {
    const W = 56;
    const H = 14;
    const t0 = series[0][0];
    const t1 = series[series.length - 1][0];
    const vs = series.map(([, n]) => n);
    let lo = Math.min(...vs);
    let hi = Math.max(...vs);
    if (hi - lo < 0.2) {
      lo -= 0.1;
      hi += 0.1;
    }
    const pts = series
      .map(([t, n]) => `${(((t - t0) / Math.max(1, t1 - t0)) * (W - 2) + 1).toFixed(1)},${(H - 2 - ((n - lo) / (hi - lo)) * (H - 4)).toFixed(1)}`)
      .join(' ');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-label="Weight, last ${HIST_DAYS} days"><polyline points="${pts}"/></svg>`;
  }

  _historyTab() {
    if (!this._hass.callWS) return '<div class="muted center">History needs a newer Home Assistant.</div>';
    if (!this._hist) return `<div class="muted center">${this._histErr ? `History unavailable: ${esc(this._histErr)}` : 'Loading history…'}</div>`;
    const all = this._hist.events;
    const hopper = this._hopperShown() || all.some((e) => e.cat === 'hopper');
    const filters = [
      ['all', 'All'],
      ['cycle', 'Cycles'],
      ['cat', 'Cats'],
      ...(hopper ? [['hopper', 'Hopper']] : []),
    ];
    if (!filters.some(([f]) => f === this._histFilter)) this._histFilter = 'all';
    const list = all.filter((e) => this._histFilter === 'all' || e.cat === this._histFilter);
    const shown = this._histAll ? list : list.slice(0, HIST_PAGE);
    const rows = shown
      .map(
        (e) => `<div class="ev ${e.tone || ''}"><ha-icon icon="${e.icon}"></ha-icon>
          <span class="ev-main">${esc(e.label)}${e.sub ? `<span class="muted"> · ${esc(e.sub)}</span>` : ''}</span>
          <time title="${esc(new Date(e.t).toLocaleString())}">${esc(ago(e.t))}</time></div>`,
      )
      .join('');
    return `
      <div class="pills" role="group" aria-label="Filter">${filters
        .map(([f, l]) => `<button class="mbtn ${this._histFilter === f ? 'on' : ''}" data-act="hfilter" data-f="${f}">${l}</button>`)
        .join('')}</div>
      ${rows || `<div class="muted center">No events in the last ${HIST_DAYS} days.</div>`}
      ${list.length > HIST_PAGE ? `<div class="row-end"><button class="link" data-act="hist-all">${this._histAll ? 'Show fewer' : `Show all ${list.length}`}</button></div>` : ''}`;
  }

  _settingsTab() {
    const rows = [];
    const sel = (key, label) => {
      const so = this._k(key);
      if (!so) return;
      const opts = so.attributes?.options || [];
      rows.push(`<div class="ctl"><span class="cl">${label}</span>
        <select data-entity="${esc(so.entity_id)}" aria-label="${label}" ${so.state === 'unavailable' || !opts.length ? 'disabled' : ''}>
          ${isOk(so) && !opts.includes(so.state) ? `<option selected>${esc(this._optText(so, so.state))}</option>` : ''}
          ${!isOk(so) ? '<option selected>–</option>' : ''}
          ${opts.map((o) => `<option value="${esc(o)}" ${o === so.state ? 'selected' : ''}>${esc(this._optText(so, o))}</option>`).join('')}
        </select></div>`);
    };
    const tog = (key, label) => {
      const so = this._k(key);
      if (!so) return;
      rows.push(this._toggleRow(label, so.state === 'on', `data-act="toggle" data-entity="${esc(so.entity_id)}"`, so.state === 'unavailable'));
    };
    const info = (label, value) => value && rows.push(`<div class="ctl info"><span class="cl">${label}</span><span class="val">${esc(value)}</span></div>`);
    const head = (t) => rows.push(`<div class="gh">${t}</div>`);

    head('Cycle');
    sel('cycle_delay', 'Cycle delay');
    head('Lights');
    sel('globe_light', 'Globe light');
    sel('globe_brightness', 'Globe brightness');
    tog('night_light', 'Night light');
    tog('night_light_mode', 'Night light');
    sel('panel_brightness', 'Panel brightness');
    head('Sleep & panel');
    this._sleepRows(rows);
    tog('panel_lockout', 'Panel lockout');
    head('Device');
    const power = this._k('power');
    if (isOk(power)) info('Power', power.state === 'on' ? 'Plugged in (AC)' : 'On battery');
    if (this._hopperShown()) {
      const hs = this._k('hopper_status');
      const [, tone] = HOPPER[hs?.state] || ['', ''];
      rows.push(`<button class="ctl info more ${tone}" data-act="more" data-entity="${esc(hs?.entity_id || this._eid('hopper_connected'))}">
        <span class="cl">LitterHopper</span><span class="val">${esc(isOk(hs) ? this._fmt(hs) : 'Connected')}</span></button>`);
    }
    const si = this._statusInfo();
    const seen = tsOf(this._k('last_seen'));
    info('Connection', `${si.code === 'offline' ? 'Offline' : 'Online'}${seen ? ` · seen ${ago(seen)}` : ''}`);
    const fw = this._k('firmware');
    if (fw) {
      const iv = fw.attributes?.installed_version;
      info('Firmware', `${iv || this._fmt(fw)}${fw.state === 'on' ? ` · update ${fw.attributes?.latest_version || 'available'}` : ''}`);
    }
    const cyc = this._k('total_cycles');
    if (isOk(cyc)) info('Total cycles', fmtNum(cyc.state, 0));
    // drop group headings that ended up without rows
    const out = rows.filter((r, i) => !(r.startsWith('<div class="gh">') && (i === rows.length - 1 || rows[i + 1].startsWith('<div class="gh">'))));
    return `<div class="settings">${out.join('')}</div><div class="muted small center">Open Litter-Robot Card v${VERSION}</div>`;
  }

  _toggleRow(label, on, attrs, disabled, extra = '') {
    return `<div class="ctl"><span class="cl">${label}${extra}</span>
      <button class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${label}" ${attrs} ${disabled ? 'disabled' : ''}><span></span></button></div>`;
  }

  _sleepRows(rows) {
    const vac = this._eid('vacuum');
    const mode = this._k('sleep_mode');
    const { start, end } = this._sleepWindow();
    const svc = this._hass.services ? !!this._hass.services[DOMAIN]?.set_sleep_mode : true;
    if (!vac || !svc) {
      if (isOk(mode)) rows.push(`<div class="ctl info"><span class="cl">Sleep mode</span><span class="val">${mode.state === 'on' ? 'On' : 'Off'}</span></div>`);
      return;
    }
    const on = isOk(mode) ? mode.state === 'on' : !!start;
    const win = start && end ? `<span class="muted small"> · ${esc(clock(start))}–${esc(clock(end))}</span>` : '';
    rows.push(this._toggleRow('Sleep mode', on, 'data-act="sleep"', this._hass.states[vac]?.state === 'unavailable', win));
    if (on) {
      const v = start ? new Date(start) : null;
      const hhmm = v ? `${String(v.getHours()).padStart(2, '0')}:${String(v.getMinutes()).padStart(2, '0')}` : '';
      rows.push(`<div class="ctl"><span class="cl">Sleep starts</span><input type="time" data-act="sleep-time" value="${hhmm}" aria-label="Sleep start time"></div>`);
    }
  }

  /* --------------------------------------------------------------- history */

  _histIds() {
    const m = this._discover().map;
    const ids = [m.status, m.pet_weight, m.hopper_status];
    for (const c of this._discover().cats) ids.push(c.weight, c.visits);
    return [...new Set(ids.filter((e) => e && this._hass.states[e]))];
  }

  /** Reload when a watched entity changes (debounced), or every 10 minutes. */
  _maybeLoadHistory() {
    if (!this._hass.callWS) return;
    const ids = this._histIds();
    if (!ids.length) return;
    const key = ids.map((e) => `${e}=${this._hass.states[e]?.last_changed || ''}`).join('|');
    const stale = !this._hist || Date.now() - this._hist.at > 10 * 60e3;
    if (key === this._histKey && !stale) return;
    if (this._histBusy) return;
    const first = !this._histKey;
    this._histKey = key;
    clearTimeout(this._histT);
    this._histT = setTimeout(() => this._loadHistory(ids), first ? 0 : 1500);
  }

  async _loadHistory(ids) {
    this._histBusy = true;
    const end = new Date();
    const start = new Date(end.getTime() - HIST_DAYS * 86400e3);
    try {
      const res = await this._hass.callWS({
        type: 'history/history_during_period',
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      const series = {};
      for (const eid of ids) {
        const out = [];
        for (const it of res?.[eid] || []) {
          const t = (it.lc ?? it.lu ?? 0) * 1000 || Date.parse(it.last_changed || it.last_updated);
          const s = it.s ?? it.state;
          if (!Number.isFinite(t) || BAD.has(s)) continue;
          if (out.length && out[out.length - 1][1] === s) continue;
          out.push([t, s]);
        }
        series[eid] = out;
      }
      this._hist = { at: Date.now(), start: start.getTime(), series, events: this._events(series, start.getTime()) };
      this._histErr = null;
    } catch (e) {
      this._histErr = e?.message || String(e);
    } finally {
      this._histBusy = false;
    }
    this._render('header');
    if (this._tab !== 'main' && this._tab !== 'settings') this._render('tab');
  }

  _events(series, start) {
    const m = this._discover().map;
    const ev = [];
    const fresh = (t) => t > start + 60e3; // the first point is the state at the window start
    const st = series[m.status] || [];
    for (let i = 0; i < st.length; i++) {
      const [t, code] = st[i];
      const prev = i ? st[i - 1][1] : null;
      if (!fresh(t) || code === prev) continue;
      const so = this._hass.states[m.status];
      const text = so ? this._fmt(so, code) : STATUS[code]?.[2] || pretty(code);
      const tone = STATUS[code]?.[1];
      if (code === 'ccc' || (code === 'rdy' && (prev === 'ccp' || prev === 'ec'))) {
        ev.push({ t, cat: 'cycle', icon: 'mdi:check-circle-outline', tone: 'ok', label: 'Clean cycle complete' });
      } else if (code === 'rdy') {
        if (prev && STATUS[prev] && STATUS[prev][1] !== 'busy' && STATUS[prev][1] !== 'ready') {
          ev.push({ t, cat: 'cycle', icon: 'mdi:check', label: text });
        }
      } else if (code === 'ccp' || code === 'cst') {
        /* "started" and "timing" rows only repeat the visit / completion rows */
      } else if (code === 'cd') {
        ev.push({ t, code, cat: 'cat', icon: 'mdi:cat', label: text });
      } else {
        ev.push({ t, cat: 'cycle', icon: tone === 'bad' || tone === 'warn' ? 'mdi:alert-outline' : 'mdi:information-outline', tone, label: text });
      }
    }
    const pw = series[m.pet_weight] || [];
    const unit = this._hass.states[m.pet_weight]?.attributes?.unit_of_measurement || '';
    for (let i = 1; i < pw.length; i++) {
      const [t, s] = pw[i];
      if (!fresh(t)) continue;
      const cat = this._matchCat(Number(s));
      const label = cat ? `${cat.name} visited` : 'Cat visit';
      const sub = `${fmtNum(s)} ${unit}`.trim();
      // a weight arrives a few minutes after "cat detected": fold it into that row
      const cd = ev.find((e) => e.code === 'cd' && !e.sub && t - e.t >= -2 * 60e3 && t - e.t <= 15 * 60e3);
      if (cd) Object.assign(cd, { label, sub, who: cat?.name });
      else ev.push({ t, cat: 'cat', icon: 'mdi:cat', label, sub, who: cat?.name });
    }
    // a cat's visits-today counter going up names the cat of the nearest "cat detected" row
    for (const c of this._discover().cats) {
      const vs = series[c.visits] || [];
      for (let i = 1; i < vs.length; i++) {
        const [t, n] = vs[i];
        if (!fresh(t) || !(Number(n) > Number(vs[i - 1][1]))) continue;
        const near = (e) => t - e.t >= -2 * 60e3 && t - e.t <= 15 * 60e3;
        if (ev.some((e) => e.who === c.name && near(e))) continue; // already named by its weight
        const cd = ev.find((e) => e.code === 'cd' && !e.who && near(e));
        if (cd) Object.assign(cd, { label: `${c.name} visited`, who: c.name });
        else ev.push({ t, cat: 'cat', icon: 'mdi:cat', label: `${c.name} visited`, who: c.name });
      }
    }
    const hs = series[m.hopper_status] || [];
    for (let i = 1; i < hs.length; i++) {
      const [t, s] = hs[i];
      if (!fresh(t)) continue;
      const so = this._hass.states[m.hopper_status];
      ev.push({ t, cat: 'hopper', icon: 'mdi:tray-arrow-down', tone: HOPPER[s]?.[1], label: `Hopper: ${so ? this._fmt(so, s) : HOPPER[s]?.[0] || pretty(s)}` });
    }
    return ev.sort((a, b) => b.t - a.t);
  }

  _lastCycle() {
    return this._hist?.events.find((e) => e.label === 'Clean cycle complete')?.t || null;
  }

  /** Last time a cat's visits-today counter went up (falls back to a weight match). */
  _lastVisit(c) {
    const h = this._hist;
    if (!h) return null;
    const v = h.series[c.visits] || [];
    for (let i = v.length - 1; i > 0; i--) if (Number(v[i][1]) > Number(v[i - 1][1])) return v[i][0];
    const w = h.events.find((e) => e.who === c.name);
    return w ? w.t : null;
  }

  /** The cat whose current weight is closest to `w`, within max(1, 10 %). */
  _matchCat(w) {
    if (!Number.isFinite(w)) return null;
    let best = null;
    for (const c of this._discover().cats) {
      const cw = Number(this._hass.states[c.weight]?.state);
      if (!Number.isFinite(cw)) continue;
      const d = Math.abs(cw - w);
      if (d <= Math.max(1, cw * 0.1) && (!best || d < best.d)) best = { c, d };
    }
    return best?.c || null;
  }

  /* --------------------------------------------------------------- actions */

  _call(domain, service, data, okMsg) {
    this._haptic('light');
    return Promise.resolve()
      .then(() => this._hass.callService(domain, service, data))
      .then(() => {
        this._haptic('success');
        if (okMsg) this._toast(okMsg);
        return true;
      })
      .catch((err) => {
        this._haptic('failure');
        this._toast(`Failed: ${err?.message || err}`, true);
        return false;
      });
  }

  async _onClick(e) {
    const btn = e.target.closest?.('[data-act]');
    if (!btn || btn.disabled) return;
    const eid = btn.dataset.entity;
    switch (btn.dataset.act) {
      case 'tab':
        this._tab = btn.dataset.tab;
        this._histAll = false;
        this._renderTabs();
        this._render('tab');
        break;
      case 'more':
        if (eid) this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: eid }, bubbles: true, composed: true }));
        break;
      case 'clean':
        this._call('vacuum', 'start', { entity_id: this._eid('vacuum') }, 'Clean cycle requested');
        break;
      case 'stop':
        if (
          await this._confirm(
            'Stop the running cycle? Home Assistant\'s Litter-Robot integration does this by switching the robot off. Press Clean to switch it on and cycle again.',
            'Stop',
          )
        )
          this._call('vacuum', 'stop', { entity_id: this._eid('vacuum') }, 'Stop requested');
        break;
      case 'reset':
        if (await this._confirm('Press Reset on the Litter-Robot? It clears errors and may start a cycle, so make sure no cat is inside.', 'Reset'))
          this._call('button', 'press', { entity_id: this._eid('reset') }, 'Reset sent');
        break;
      case 'toggle': {
        const on = this._hass.states[eid]?.state === 'on';
        this._call(eid.split('.')[0], on ? 'turn_off' : 'turn_on', { entity_id: eid });
        break;
      }
      case 'sleep':
        this._call(DOMAIN, 'set_sleep_mode', { entity_id: this._eid('vacuum'), enabled: btn.getAttribute('aria-checked') !== 'true' });
        break;
      case 'hfilter':
        this._histFilter = btn.dataset.f;
        this._histAll = false;
        this._render('tab');
        break;
      case 'hist-all':
        this._histAll = !this._histAll;
        this._render('tab');
        break;
      default:
        break;
    }
  }

  _onChange(e) {
    const t = e.target;
    if (t.tagName === 'SELECT' && t.dataset.entity) {
      this._call('select', 'select_option', { entity_id: t.dataset.entity, option: t.value });
    } else if (t.dataset.act === 'sleep-time' && t.value) {
      this._call(DOMAIN, 'set_sleep_mode', { entity_id: this._eid('vacuum'), enabled: true, start_time: `${t.value}:00` });
    }
  }

  _haptic(kind) {
    this.dispatchEvent(new CustomEvent('haptic', { detail: kind, bubbles: true, composed: true }));
  }

  _toast(msg, bad) {
    const t = this.shadowRoot.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = `toast show ${bad ? 'bad' : ''}`;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (t.className = 'toast'), bad ? 4000 : 2200);
  }

  _dialog(bodyHtml, buttons) {
    const bg = this.shadowRoot.getElementById('dlg');
    this.shadowRoot.getElementById('dlg-body').innerHTML = bodyHtml;
    const box = this.shadowRoot.getElementById('dlg-btns');
    box.innerHTML = buttons.map(([v, l, cls]) => `<button class="${cls || ''}" data-v="${v}">${esc(l)}</button>`).join('');
    bg.hidden = false;
    return new Promise((resolve) => {
      const done = (v) => {
        bg.hidden = true;
        bg.onclick = null;
        resolve(v);
      };
      bg.onclick = (ev) => {
        ev.stopPropagation();
        if (ev.target === bg) return done(false);
        const b = ev.target.closest?.('[data-v]');
        if (b) done(b.dataset.v === '1');
      };
      box.querySelector('[data-v="0"]')?.focus();
    });
  }

  _confirm(text, ok = 'Confirm') {
    return this._dialog(`<div id="dlg-text">${esc(text)}</div>`, [
      ['0', 'Cancel', 'flat'],
      ['1', ok, 'primary'],
    ]);
  }
}

/* ----------------------------------------------------------------- styles */

const STYLE = `
:host { display:block; container-type:inline-size; --olr-r: var(--ha-card-border-radius, 12px);
  --olr-accent: var(--primary-color, #03a9f4); --olr-fg: var(--primary-text-color, #212121);
  --olr-muted: var(--secondary-text-color, #727272); --olr-div: var(--divider-color, rgba(0,0,0,.12));
  --olr-bg: var(--card-background-color, var(--ha-card-background, #fff));
  --olr-soft: color-mix(in srgb, var(--olr-fg) 6%, transparent);
  --olr-ok: var(--success-color, #43a047); --olr-warn: var(--warning-color, #ffa600); --olr-bad: var(--error-color, #db4437);
  --olr-ready: #2196f3; --olr-busy: #f4b400; --olr-orange: #fb8c00; --olr-off: #9e9e9e; }
ha-card { overflow:hidden; position:relative; padding-bottom:4px; color:var(--olr-fg); }
* { box-sizing:border-box; }
button { font:inherit; color:inherit; cursor:pointer; -webkit-tap-highlight-color:transparent; }
button:disabled { opacity:.4; cursor:default; }
button:focus-visible, select:focus-visible, input:focus-visible { outline:2px solid var(--olr-accent); outline-offset:2px; }
ha-icon { --mdc-icon-size:18px; display:inline-flex; flex:none; width:var(--mdc-icon-size); height:var(--mdc-icon-size); }
code { font-size:12px; }
.muted { color:var(--olr-muted); } .small { font-size:12px; } .center { text-align:center; padding:10px 8px; }
.err { color:var(--olr-bad); padding:12px; }

.hdr { padding:12px 16px 6px; }
.hdr-row { display:flex; align-items:center; gap:12px; }
.robot { flex:none; width:58px; height:72px; }
.hdr-text { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; gap:4px; }
.name { font-size:16px; font-weight:500; line-height:1.2; max-width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.meta { font-size:12px; color:var(--olr-muted); line-height:1.35; }
.chip { display:inline-flex; align-items:center; gap:6px; min-height:24px; padding:0 10px 0 8px; border-radius:999px; border:none; font-size:12px; font-weight:500;
  background:color-mix(in srgb, var(--tone) 16%, transparent); color:color-mix(in srgb, var(--tone) 75%, var(--olr-fg)); --tone:var(--olr-off); }
.chip:disabled { opacity:1; }
.chip .led { width:8px; height:8px; border-radius:50%; background:var(--tone); }
.ready { --tone:var(--olr-ready); } .busy { --tone:var(--olr-busy); } .warn { --tone:var(--olr-orange); } .bad { --tone:var(--olr-bad); } .off { --tone:var(--olr-off); }

svg.lr { width:100%; height:100%; display:block; --tone:var(--olr-off); }
svg.lr.ready { --tone:var(--olr-ready); } svg.lr.busy { --tone:var(--olr-busy); } svg.lr.warn { --tone:var(--olr-orange); } svg.lr.bad { --tone:var(--olr-bad); }
svg.lr .body { fill:color-mix(in srgb, var(--olr-fg) 9%, var(--olr-bg)); stroke:color-mix(in srgb, var(--olr-fg) 30%, transparent); stroke-width:1.2; }
svg.lr .panel { fill:color-mix(in srgb, var(--olr-fg) 16%, var(--olr-bg)); }
svg.lr .dot { fill:var(--tone); }
svg.lr .globe { fill:color-mix(in srgb, var(--olr-fg) 22%, var(--olr-bg)); }
svg.lr .door { fill:color-mix(in srgb, var(--olr-fg) 55%, var(--olr-bg)); }
svg.lr .ring { fill:none; stroke:var(--tone); stroke-width:2.6; }
svg.lr .drawer { fill:color-mix(in srgb, var(--olr-fg) 14%, var(--olr-bg)); }
svg.lr .handle { fill:color-mix(in srgb, var(--olr-fg) 35%, var(--olr-bg)); }
svg.lr.pulse .ring, svg.lr.pulse .dot { animation:olr-pulse 1.6s ease-in-out infinite; }
@keyframes olr-pulse { 50% { opacity:.35; } }
@media (prefers-reduced-motion: reduce) { svg.lr.pulse .ring, svg.lr.pulse .dot { animation:none; } }

.tabs { display:flex; gap:4px; overflow-x:auto; padding:4px 12px 8px; scrollbar-width:none; border-bottom:1px solid var(--olr-div); }
.tabs::-webkit-scrollbar { display:none; }
.tab { flex:1 0 auto; min-width:56px; display:flex; flex-direction:column; align-items:center; gap:2px; background:none; border:none; border-radius:10px; padding:6px 8px; font-size:12px; color:var(--olr-muted); }
.tab ha-icon { --mdc-icon-size:20px; }
.tab.on { color:var(--olr-accent); background:color-mix(in srgb, var(--olr-accent) 12%, transparent); font-weight:500; }

section { padding:10px 16px 6px; }

.bars { display:flex; flex-direction:column; gap:6px; }
.lvl { display:flex; align-items:center; gap:8px; width:100%; border:none; background:none; padding:2px 0; min-height:28px; font-size:13px; text-align:left; }
.lvl ha-icon { color:var(--olr-muted); }
.ll { width:52px; flex:none; }
.bar { flex:1; height:8px; border-radius:999px; background:var(--olr-soft); overflow:hidden; }
.bar i { display:block; height:100%; border-radius:inherit; background:var(--olr-accent); }
.lvl.warn .bar i { background:var(--olr-orange); } .lvl.bad .bar i { background:var(--olr-bad); }
.lvl b { width:40px; text-align:right; font-weight:500; font-variant-numeric:tabular-nums; }

.btns { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin:12px 0 8px; }
.btns.n2 { grid-template-columns:minmax(0, 3fr) minmax(0, 2fr); } .btns.n1 { grid-template-columns:1fr; }
.btn { display:flex; align-items:center; justify-content:center; gap:6px; min-height:36px; border-radius:999px; border:1px solid var(--olr-div); background:none; font-size:13px; font-weight:500; padding:0 8px; white-space:nowrap; }
.btn.primary { background:var(--olr-accent); border-color:var(--olr-accent); color:var(--text-primary-color, #fff); }
.btn.stop { background:color-mix(in srgb, var(--olr-bad) 14%, transparent); border-color:color-mix(in srgb, var(--olr-bad) 55%, transparent);
  color:color-mix(in srgb, var(--olr-bad) 70%, var(--olr-fg)); }

.lines { display:flex; flex-direction:column; }
.line { display:flex; align-items:center; gap:8px; width:100%; min-height:32px; border:none; border-top:1px solid color-mix(in srgb, var(--olr-div) 60%, transparent); background:none; padding:4px 0; font-size:13px; text-align:left; }
.line span { flex:1; min-width:0; }
.line ha-icon { color:var(--olr-muted); }
.line b { font-weight:500; }
.line.warn b, .line.bad b, .line.warn ha-icon, .line.bad ha-icon { color:var(--tone); }
.line.warn b, .line.bad b { color:color-mix(in srgb, var(--tone) 80%, var(--olr-fg)); }
.line.warn span { color:color-mix(in srgb, var(--tone) 70%, var(--olr-fg)); }

.cats { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:6px; }
.cat { display:flex; align-items:center; gap:10px; width:100%; border:none; background:var(--olr-soft); border-radius:12px; padding:8px 10px; text-align:left; min-height:52px; }
.av { width:34px; height:34px; border-radius:50%; flex:none; object-fit:cover; display:grid; place-items:center; font-weight:600; font-size:15px;
  background:color-mix(in srgb, var(--olr-accent) 18%, transparent); color:var(--olr-accent); }
.cat-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:1px; }
.cat-main .muted { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.cn { font-size:14px; font-weight:500; }
.cw { display:flex; flex-direction:column; align-items:flex-end; gap:2px; font-size:15px; font-weight:500; white-space:nowrap; font-variant-numeric:tabular-nums; }
.cw small { font-size:11px; color:var(--olr-muted); font-weight:400; }
.spark { width:56px; height:14px; flex:none; display:block; }
.spark polyline { fill:none; stroke:var(--olr-accent); stroke-width:1.5; stroke-linejoin:round; stroke-linecap:round; vector-effect:non-scaling-stroke; }

.pills { display:flex; background:var(--olr-soft); border-radius:999px; padding:2px; gap:2px; margin-bottom:6px; }
.mbtn { flex:1 1 auto; min-width:0; min-height:32px; padding:0 8px; border:none; border-radius:999px; background:none; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.mbtn.on { background:var(--olr-bg); color:var(--olr-accent); font-weight:500; box-shadow:0 1px 3px rgba(0,0,0,.18); }
.ev { display:flex; align-items:center; gap:10px; min-height:34px; padding:4px 0; border-bottom:1px solid color-mix(in srgb, var(--olr-div) 60%, transparent); font-size:13px; }
.ev ha-icon { color:var(--olr-muted); }
.ev.ok ha-icon { color:var(--olr-ok); } .ev.warn ha-icon, .ev.bad ha-icon { color:var(--tone); }
.ev-main { flex:1; min-width:0; }
.ev time { color:var(--olr-muted); font-size:12px; white-space:nowrap; }
.row-end { display:flex; justify-content:flex-end; }
.link { background:none; border:none; color:var(--olr-accent); font-weight:500; padding:6px; font-size:13px; }

.gh { font-size:12px; font-weight:500; color:var(--olr-muted); text-transform:uppercase; letter-spacing:.04em; margin:10px 0 2px; }
.gh:first-child { margin-top:0; }
.ctl { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:40px; padding:4px 0; border-bottom:1px solid color-mix(in srgb, var(--olr-div) 60%, transparent); }
.cl { font-size:14px; flex:1 1 auto; min-width:0; }
.val { color:var(--olr-muted); font-size:13px; text-align:right; overflow-wrap:anywhere; max-width:65%; }
button.ctl { width:100%; background:none; border-left:none; border-right:none; border-top:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.ctl.warn .val, .ctl.bad .val { color:color-mix(in srgb, var(--tone) 80%, var(--olr-fg)); font-weight:500; }
select, input[type=time] { font:inherit; font-size:13px; color:var(--olr-fg); background:var(--olr-soft); border:1px solid var(--olr-div); border-radius:8px; padding:4px 8px; min-height:32px; max-width:55%; }
select option { background:var(--olr-bg); color:var(--olr-fg); }
.toggle { width:40px; height:24px; border-radius:999px; border:none; background:color-mix(in srgb, var(--olr-fg) 25%, transparent); position:relative; flex:none; padding:0; transition:background .15s; }
.toggle span { position:absolute; top:3px; left:3px; width:18px; height:18px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.3); transition:left .15s; }
.toggle.on { background:var(--olr-accent); } .toggle.on span { left:19px; }
@container (min-width: 640px) { .settings { columns:2 280px; column-gap:24px; } .settings .ctl, .settings .gh { break-inside:avoid; } }

.toast { position:fixed; left:50%; bottom:24px; transform:translate(-50%, 20px); opacity:0; pointer-events:none; background:var(--olr-fg); color:var(--olr-bg); padding:8px 14px; border-radius:999px; font-size:13px; transition:opacity .2s, transform .2s; max-width:90%; z-index:5; text-align:center; }
.toast.show { opacity:.94; transform:translate(-50%, 0); }
.toast.bad { background:var(--olr-bad); color:#fff; }
.dlg-bg { position:fixed; inset:0; background:rgba(0,0,0,.45); display:flex; align-items:center; justify-content:center; z-index:6; padding:16px; }
.dlg-bg[hidden] { display:none; }
.dlg { background:var(--olr-bg); color:var(--olr-fg); border-radius:16px; padding:18px; max-width:380px; width:100%; box-shadow:0 8px 24px rgba(0,0,0,.3); font-size:14px; line-height:1.45; }
.dlg-btns { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
.dlg-btns button { border-radius:999px; padding:0 16px; min-height:36px; border:none; font-weight:500; }
.dlg-btns .flat { background:none; color:var(--olr-accent); }
.dlg-btns .primary { background:var(--olr-accent); color:var(--text-primary-color, #fff); }
`;

if (!customElements.get(TAG)) {
  customElements.define(TAG, OpenLitterRobotCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === TAG)) {
  window.customCards.push({
    type: TAG,
    name: 'Open Litter-Robot Card',
    description: 'Compact card for Litter-Robot boxes on the core litterrobot integration: status, levels, clean (or cancel while cycling) and reset, cats, history, settings.',
    preview: false,
    documentationURL: 'https://github.com/kanstantsin-chernik/litter-robot-card',
  });
}

console.info(`%c OPEN-LITTER-ROBOT-CARD %c v${VERSION} `, 'background:#2196f3;color:#fff;border-radius:3px 0 0 3px', 'background:#444;color:#fff;border-radius:0 3px 3px 0');

export { VERSION };
