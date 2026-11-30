const OG_I18N = {
  uk: {
    title: "Графік відключень",
    on: "Світло є (за графіком)", off: "Світла немає (за графіком)",
    today: "Сьогодні", tomorrow: "Завтра",
    planned: "Заплановано без світла", h: "год", m: "хв",
    nextOutage: "Наступне відключення", lightBack: "Світло з'явиться",
    none: "Відключень не заплановано",
    updated: "Оновлено", refresh: "Оновити", error: "Помилка",
    eCal: "Календар відключень (Svitlo Yeah)", eSelect: "— оберіть календар —",
    eHint: "Зазвичай потрібен календар Planned Outages вашої черги.",
    eNone: "Календарі Svitlo Yeah не знайдено. Перевірте, що інтеграція встановлена.",
    eTitle: "Заголовок", eSum: "Показувати підсумок «Заплановано без світла»", eNext: "Показувати «Наступне відключення»",
    eBlue: "Відключення — синім кольором (за замовчуванням жовтим)",
  },
  ru: {
    title: "График отключений",
    on: "Свет есть (по графику)", off: "Света нет (по графику)",
    today: "Сегодня", tomorrow: "Завтра",
    planned: "Запланировано без света", h: "ч", m: "мин",
    nextOutage: "Следующее отключение", lightBack: "Свет появится",
    none: "Отключений не запланировано",
    updated: "Обновлено", refresh: "Обновить", error: "Ошибка",
    eCal: "Календарь отключений (Svitlo Yeah)", eSelect: "— выберите календарь —",
    eHint: "Обычно нужен календарь Planned Outages вашей очереди.",
    eNone: "Календари Svitlo Yeah не найдены. Проверьте, что интеграция установлена.",
    eTitle: "Заголовок", eSum: "Показывать итог «Запланировано без света»", eNext: "Показывать «Следующее отключение»",
    eBlue: "Отключение — синим цветом (по умолчанию жёлтым)",
  },
  en: {
    title: "Outage schedule",
    on: "Power on (scheduled)", off: "Power off (scheduled)",
    today: "Today", tomorrow: "Tomorrow",
    planned: "Scheduled without power", h: "h", m: "min",
    nextOutage: "Next outage", lightBack: "Power returns",
    none: "No outages scheduled",
    updated: "Updated", refresh: "Refresh", error: "Error",
    eCal: "Outage calendar (Svitlo Yeah)", eSelect: "— select a calendar —",
    eHint: "Usually you need the Planned Outages calendar of your queue.",
    eNone: "No Svitlo Yeah calendars found. Check that the integration is installed.",
    eTitle: "Title", eSum: "Show the “Scheduled without power” total", eNext: "Show “Next outage”",
    eBlue: "Show outages in blue (default: yellow)",
  },
};

const OG_BLUE = "#2f4a7d";
const OG_YEL = "#f6d365";
const OG_YEL_DARK = "hsl(40 65% 63%)";

function ogLang(hass) {
  const l = (hass && ((hass.locale && hass.locale.language) || hass.language)) || "en";
  return OG_I18N[l.slice(0, 2)] || OG_I18N.en;
}

class OutageGridCard extends HTMLElement {
  setConfig(c) {
    if (!c.entity) throw new Error("entity (calendar.*) is required");
    this._c = c;
    this._day = 0;
    this._events = [];
    this._last = 0;
    this._loading = false;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
  }

  set hass(h) {
    this._hass = h;
    if (Date.now() - this._last > 300000) {
      this._last = Date.now();
      this._load();
    }
  }

  async _load() {
    this._loading = true;
    this._render();
    const s = new Date(); s.setHours(0, 0, 0, 0);
    const e = new Date(s); e.setDate(e.getDate() + 2);
    try {
      const url = `calendars/${this._c.entity}?start=${encodeURIComponent(s.toISOString())}&end=${encodeURIComponent(e.toISOString())}`;
      const r = await this._hass.callApi("GET", url);
      this._events = r.map(ev => ({
        s: new Date(ev.start.dateTime || ev.start.date || ev.start),
        e: new Date(ev.end.dateTime || ev.end.date || ev.end),
      })).sort((a, b) => a.s - b.s);
      this._err = null;
    } catch (err) {
      this._err = String(err.message || err);
    }
    this._loading = false;
    this._updated = new Date();
    this._render();
  }

  _esc(s) {
    return String(s).replace(/[&<>"']/g, ch => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  _pad(n) { return String(n).padStart(2, "0"); }
  _hm(d) { return `${this._pad(d.getHours())}:${this._pad(d.getMinutes())}`; }

  _dur(L, min) {
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return `${h} ${L.h}${m ? " " + m + " " + L.m : ""}`;
  }

  _render() {
    if (!this.shadowRoot || !this._c) return;
    const L = ogLang(this._hass);
    const dark = !!(this._hass && this._hass.themes && this._hass.themes.darkMode);
    const YEL = dark ? OG_YEL_DARK : OG_YEL;
    const outBlue = !!this._c.outage_blue;
    const OUTC = outBlue ? OG_BLUE : YEL;
    const ONC = outBlue ? YEL : OG_BLUE;
    const txt = (c) => (c === OG_BLUE ? "#fff" : "#1f1f1f");
    const now = new Date();
    const base = new Date(); base.setHours(0, 0, 0, 0);
    const dayStart = new Date(base); dayStart.setDate(base.getDate() + this._day);
    let totalMin = 0;

    let cells = "";
    for (let h = 0; h < 24; h++) {
      const hs = new Date(dayStart); hs.setHours(h, 0, 0, 0);
      const he = new Date(hs.getTime() + 3600000);
      const segs = [];
      for (const ev of this._events) {
        const a = Math.max(ev.s, hs), b = Math.min(ev.e, he);
        if (b > a) segs.push([(a - hs) / 36000, (b - hs) / 36000]);
      }
      const offPct = segs.reduce((t, x) => t + (x[1] - x[0]), 0);
      totalMin += offPct * 0.6;
      let bg = ONC, color = txt(ONC), shadow = "";
      if (offPct >= 99.9) {
        bg = OUTC; color = txt(OUTC);
      } else if (segs.length) {
        const st = []; let pos = 0;
        for (const [a, b] of segs) {
          st.push(`${ONC} ${pos}% ${a}%`, `${OUTC} ${a}% ${b}%`);
          pos = b;
        }
        st.push(`${ONC} ${pos}% 100%`);
        bg = `linear-gradient(90deg, ${st.join(",")})`;
        color = "#fff"; shadow = "text-shadow:0 0 3px rgba(0,0,0,.9);";
      }
      const cur = this._day === 0 && now >= hs && now < he ? "cur" : "";
      cells += `<div class="cell ${cur}" style="background:${bg};color:${color};${shadow}">${this._pad(h)}</div>`;
    }

    const offNow = this._events.find(ev => now >= ev.s && now < ev.e);
    const next = this._events.find(ev => ev.s > now);
    const dayName = d => (d < base.getTime() + 86400000 ? L.today : L.tomorrow);
    let nextTxt = L.none;
    if (offNow) nextTxt = `${L.lightBack}: ${dayName(offNow.e)} ${this._hm(offNow.e)}`;
    else if (next) nextTxt = `${L.nextOutage}: ${dayName(next.s)} ${this._hm(next.s)}–${this._hm(next.e)}`;

    const fmtDay = d => `${this._pad(d.getDate())}.${this._pad(d.getMonth() + 1)}`;
    const tomorrow = new Date(base); tomorrow.setDate(base.getDate() + 1);
    const title = this._c.title !== undefined ? this._c.title : L.title;
    const statusColor = offNow ? "#e53935" : "#4caf50";

    const info = [];
    if (this._c.show_summary) info.push(`<div class="sum">${this._esc(L.planned)}: ${this._dur(L, totalMin)}</div>`);
    if (this._c.show_next) info.push(`<div class="next">${this._esc(nextTxt)}</div>`);

    this.shadowRoot.innerHTML = `
      <style>
        ha-card { padding: 16px; border-left: 4px solid ${statusColor}; }
        .title { font-size: 18px; font-weight: 600; margin-bottom: 12px; }
        .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
        .status { display: flex; align-items: center; gap: 8px; font-size: 13px; }
        .dot { width: 9px; height: 9px; border-radius: 50%; background: ${statusColor}; flex: none; }
        .upd { display: flex; align-items: center; gap: 2px; margin-left: auto; font-size: 11px; color: var(--secondary-text-color); }
        .rf { all: unset; cursor: pointer; display: flex; align-items: center; padding: 2px; border-radius: 50%; color: #0288d1; }
        .rf:hover { background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
        .rf ha-icon { --mdc-icon-size: 18px; }
        .rf.spin ha-icon { animation: og-spin 0.8s linear infinite; }
        @keyframes og-spin { to { transform: rotate(360deg); } }
        .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
        .tab { text-align: center; padding: 6px; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 600;
               background: var(--secondary-background-color); color: var(--primary-text-color); }
        .tab.on { background: #0288d1; color: #fff; }
        .grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
        .cell { text-align: center; padding: 5px 0; border-radius: 6px; font-weight: 600; font-size: 13px; box-sizing: border-box; }
        .cell.cur { outline: 2px solid #26c6da; }
        .info { margin-top: 14px; }
        .info > * + * { margin-top: 6px; }
        .sum { font-weight: 600; font-size: 13px; }
        .next { font-size: 13px; color: var(--secondary-text-color); }
        .err { color: #e53935; font-size: 12px; margin-bottom: 8px; }
      </style>
      <ha-card>
        ${title ? `<div class="title">${this._esc(title)}</div>` : ""}
        ${this._err ? `<div class="err">${this._esc(L.error)}: ${this._esc(this._err)}</div>` : ""}
        <div class="head">
          <div class="status"><span class="dot"></span><span>${this._esc(offNow ? L.off : L.on)}</span></div>
          <div class="upd"><span>${this._esc(L.updated)} ${this._updated ? this._hm(this._updated) : "—"}</span>
            <button class="rf${this._loading ? " spin" : ""}" data-r="1" aria-label="${this._esc(L.refresh)}" title="${this._esc(L.refresh)}"><ha-icon icon="mdi:refresh"></ha-icon></button></div>
        </div>
        <div class="tabs">
          <div class="tab ${this._day === 0 ? "on" : ""}" data-d="0">${this._esc(L.today)} · ${fmtDay(base)}</div>
          <div class="tab ${this._day === 1 ? "on" : ""}" data-d="1">${this._esc(L.tomorrow)} · ${fmtDay(tomorrow)}</div>
        </div>
        <div class="grid">${cells}</div>
        ${info.length ? `<div class="info">${info.join("")}</div>` : ""}
      </ha-card>`;

    this.shadowRoot.querySelectorAll(".tab").forEach(t =>
      t.addEventListener("click", () => { this._day = Number(t.dataset.d); this._render(); }));
    this.shadowRoot.querySelector("[data-r]").addEventListener("click", () => this._load());
  }

  static getConfigElement() {
    return document.createElement("outage-grid-card-editor");
  }

  static getStubConfig(hass) {
    const id = Object.keys(hass.states).find(
      i => i.startsWith("calendar.") && /_planned_outages$/.test(i)
    );
    return { entity: id || "calendar.your_queue_planned_outages" };
  }

  getCardSize() { return 6; }
}

customElements.define("outage-grid-card", OutageGridCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "outage-grid-card",
  name: "Графік відключень (Outage Grid Card)",
  description: "Сітка відключень світла по годинах за календарем Svitlo Yeah",
  preview: true,
});

class OutageGridCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._update();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._update();
  }

  _options() {
    const h = this._hass;
    const list = Object.keys(h.states)
      .filter(id => {
        if (!id.startsWith("calendar.")) return false;
        const reg = h.entities && h.entities[id];
        return (reg && reg.platform === "svitlo_yeah") || /_(planned|scheduled)_outages$/.test(id);
      })
      .map(id => ({ id, name: h.states[id].attributes.friendly_name || id }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const cur = this._config.entity;
    if (cur && !list.some(o => o.id === cur)) list.unshift({ id: cur, name: cur });
    return list;
  }

  _fire(config) {
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config }, bubbles: true, composed: true,
    }));
  }

  _update() {
    if (!this._hass || !this._config) return;
    const L = ogLang(this._hass);
    if (!this._built) {
      this._built = true;
      this.innerHTML = `
        <style>
          .row { margin-bottom: 16px; }
          label.lb { display: block; font-size: 12px; margin-bottom: 4px; color: var(--secondary-text-color); }
          select, input[type="text"] { width: 100%; box-sizing: border-box; padding: 10px; font-size: 14px; border-radius: 6px;
            border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color); }
          .hint { font-size: 12px; margin-top: 6px; color: var(--secondary-text-color); }
          label.chk { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-size: 14px; cursor: pointer; }
          label.chk input { width: 18px; height: 18px; accent-color: #0288d1; }
        </style>
        <div class="row">
          <label class="lb">${L.eCal}</label>
          <select id="ent"></select>
          <div class="hint" id="hint"></div>
        </div>
        <div class="row">
          <label class="lb">${L.eTitle}</label>
          <input id="ttl" type="text">
        </div>
        <label class="chk"><input type="checkbox" id="sum"><span>${L.eSum}</span></label>
        <label class="chk"><input type="checkbox" id="nxt"><span>${L.eNext}</span></label>
        <label class="chk"><input type="checkbox" id="blu"><span>${L.eBlue}</span></label>`;
      this.querySelector("#ent").addEventListener("change",
        e => this._fire({ ...this._config, entity: e.target.value }));
      this.querySelector("#ttl").addEventListener("change",
        e => this._fire({ ...this._config, title: e.target.value }));
      this.querySelector("#sum").addEventListener("change",
        e => this._fire({ ...this._config, show_summary: e.target.checked }));
      this.querySelector("#nxt").addEventListener("change",
        e => this._fire({ ...this._config, show_next: e.target.checked }));
      this.querySelector("#blu").addEventListener("change",
        e => this._fire({ ...this._config, outage_blue: e.target.checked }));
    }

    const sel = this.querySelector("#ent");
    const opts = this._options();
    sel.textContent = "";
    sel.appendChild(new Option(L.eSelect, ""));
    opts.forEach(o => sel.appendChild(new Option(o.name, o.id)));
    sel.value = this._config.entity || "";
    this.querySelector("#hint").textContent = opts.length ? L.eHint : L.eNone;

    const ttl = this.querySelector("#ttl");
    const val = this._config.title || "";
    if (ttl.value !== val) ttl.value = val;
    this.querySelector("#sum").checked = !!this._config.show_summary;
    this.querySelector("#nxt").checked = !!this._config.show_next;
    this.querySelector("#blu").checked = !!this._config.outage_blue;
  }
}

customElements.define("outage-grid-card-editor", OutageGridCardEditor);
