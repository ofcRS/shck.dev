/* A clickable preview of Kleoth: <kleoth-preview>. Everything lives in a shadow root, so neither
   its style nor its keys reach the page around it. Nothing is requested, recorded or stored. */

import css from './preview.css?inline';
import { icon, lyre, recordingSign } from './icons';
import { CALL, DICTATIONS, MEETINGS, RECORDINGS, REPEATING, TODAY, type Dictation, type Meeting, type Recording, type Written } from './data';
import cafe from './covers/cafe.webp?url';
import cafeSmall from './covers/cafe-thumb.webp?url';
import checkin from './covers/checkin.webp?url';
import checkinSmall from './covers/checkin-thumb.webp?url';
import checkout from './covers/checkout.webp?url';
import checkoutSmall from './covers/checkout-thumb.webp?url';
import launch from './covers/launch.webp?url';
import launchSmall from './covers/launch-thumb.webp?url';

export type Scene = 'meeting' | 'search' | 'call' | 'dictations' | 'menu';

const COVERS: Record<string, [large: string, small: string]> = {
  launch: [launch, launchSmall], checkin: [checkin, checkinSmall], cafe: [cafe, cafeSmall], checkout: [checkout, checkoutSmall],
};
/** Of the cover, when a meeting opens. */
const BAND = 190;
const BAR = 52;
const STILL = matchMedia('(prefers-reduced-motion: reduce)');
const PHONE = matchMedia('(max-width: 719px)');

/* ---------- texts ---------- */

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekday = (day: number) => WEEKDAYS[new Date(2026, 11, day).getDay()];
const dayTitle = (day: number) => (day === TODAY ? 'Today' : day === TODAY - 1 ? 'Yesterday' : `${weekday(day)}, December ${day}`);
const dayShort = (day: number) => (day >= TODAY - 1 ? dayTitle(day) : `December ${day}`);
const inSentence = (day: number) => (day >= TODAY - 1 ? dayTitle(day).toLowerCase() : `December ${day}`);
const clock = (at: string, add = 0) => {
  const [h, m] = at.split(':').map(Number);
  const all = h * 60 + m + add, hour = Math.floor(all / 60) % 24;
  return `${hour % 12 || 12}:${String(all % 60).padStart(2, '0')}\u202f${hour < 12 ? 'AM' : 'PM'}`;
};
const time = (seconds: number) => {
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), rest = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;
};
const length = (seconds: number) => {
  const m = Math.max(1, Math.floor(seconds / 60)), h = Math.floor(m / 60);
  return seconds < 60 ? `${seconds} s` : h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
};
const esc = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const joined = (parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ');
const few = (people: string[]) => (people.length > 2 ? `${people.slice(0, 2).join(', ')} +${people.length - 2}` : people.join(', '));
const withYou = (people: string[]) => (people.length ? `${people.join(', ')} and you` : '');
const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
const lang = (item: { russian?: boolean }) => (item.russian ? ' lang="ru"' : '');

/* ---------- finding ---------- */

/** A word that begins with what was typed, without the ending of a plural or a case. */
function pattern(words: string): RegExp | null {
  const word = words.trim().toLowerCase();
  if (word.length < 2) return null;
  const stem = /[а-яё]/.test(word) ? word.replace(/(ами|ями|ов|ев|ах|ях|ам|ям|ом|ем|ой|ей|[аеиоуыэюяьй])$/, '') : word.replace(/(ing|s)$/, '');
  const root = word.length > 4 && stem.length > 2 ? stem : word;
  return new RegExp(`(?<![\\p{L}\\p{N}])${root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\p{L}\\p{N}]*`, 'giu');
}
const has = (text: string, find: RegExp) => text.search(find) >= 0;
const marked = (text: string, find: RegExp | null) => {
  if (!find) return esc(text);
  let html = '', end = 0;
  for (const m of text.matchAll(find)) {
    html += `${esc(text.slice(end, m.index))}<mark>${esc(m[0])}</mark>`;
    end = m.index + m[0].length;
  }
  return html + esc(text.slice(end));
};
/** The text from shortly before the first found word. */
const snippet = (text: string, find: RegExp, before = 38) => {
  const first = text.search(find);
  const start = first > before ? text.indexOf(' ', first - before) + 1 : 0;
  return (start ? '…' : '') + marked(text.slice(start), find);
};

type Hit = { id: string; time?: string; icon?: string; text: string; line?: string; day?: string; does: string; russian?: boolean; open: () => void };
type Group = { title: string; hits: Hit[]; all?: string };

/* ---------- pictures of the two screen recordings ---------- */

const box = (x: number, y: number, w: number, h: number, fill: string, r = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const word = (x: number, y: number, text: string, size = 3, weight = 400) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="#1d1d1f">${text}</text>`;
const PICTURES: Record<Recording['picture'], string> = {
  notebooks: `${box(0, 0, 160, 90, '#c9d3c1', 0)}${box(12, 8, 136, 76, '#fff', 3)}<path d="M15 8h27v76H15a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z" fill="#eef0ec"/>${['Notebooks', 'Shared', 'Recipes', 'Trip north', 'Archive'].map((t, i) => word(16, 20 + i * 8, t, 3, i === 1 ? 700 : 400)).join('')}${word(50, 21, 'Trip north', 5, 700)}<circle cx="128" cy="19" r="3.500" fill="#b0603a"/><circle cx="135" cy="19" r="3.500" fill="#3f8f6b"/><circle cx="142" cy="19" r="3.500" fill="#2a78d6"/>${[82, 74, 86, 60, 40].map((w, i) => box(50, 30 + i * 7, w, 2.2, '#c9cdd2')).join('')}`,
  phone: `${box(0, 0, 160, 90, '#cfc8dc', 0)}${box(57, 5, 46, 90, '#20281f', 5)}${box(58, 6, 44, 90, '#fff', 4)}${word(61, 14, 'New note', 4, 700)}${box(61, 18, 38, 0.4, '#ccc', 0)}${word(61, 82, 'Dec 18, 3:20 PM', 2.4)}`,
};
const picture = (name: Recording['picture'], label: string) =>
  `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}">${PICTURES[name]}</svg>`;

/* ---------- the element ---------- */

const chevron = icon('down', 11, 2.4);
/** Dimmed or not: what the app does here can't be done in a preview, and a click says so. */
const absent = 'data-do="absent" aria-disabled="true"';

class KleothPreview extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private meetings: Meeting[] = MEETINGS.map((m) => ({ ...m, tasks: m.tasks?.map((t) => ({ ...t })) }));
  private dictations: Dictation[] = DICTATIONS.map((d) => ({ ...d }));

  private view: 'meetings' | 'dictations' | 'recordings' = 'meetings';
  private section = 'all';
  private selected = 'launch';
  private page: 'meeting' | 'call' | 'saving' = 'meeting';
  /** On a phone: the list in place of the page. */
  private listOnPhone = false;
  private wholePage = false;
  private sidebar: boolean | null = null;
  private onlyMine = false;
  private found = '';
  private find: { words: string; at: number } | null = null;
  private wholeOverview = false;
  private dictation = 'd1';
  private dictationFilter = '';
  private recording = 'r1';

  private callSeconds = 0;
  private isCalling = false;
  private openSections = { checked: false, last: false };
  private levels: [number[], number[]] = [[], []];
  private speaker = 1;
  private speakerFor = 0;

  private position = 0;
  private isPlaying = false;
  private isFollowing = false;

  private panel: { words: string; chosen: number } | null = null;
  private hits: Hit[] = [];
  private isMenuOpen = false;

  private isSeen = false;
  private resting = true;
  private watch = new AbortController();
  private timers: number[] = [];
  private resized?: ResizeObserver;
  private seen?: IntersectionObserver;
  private toast?: number;
  private barTimer?: number;

  connectedCallback() {
    this.watch = new AbortController();
    const signal = this.watch.signal;
    this.root.innerHTML = `<style>${css}</style><div class="k"><div class="menubar"></div><div class="desk"><div class="win" tabindex="-1" role="group" aria-label="Kleoth, a preview"></div><div class="pop-place"></div></div><div class="toast" role="status"></div></div>`;
    const on = (type: string, action: (event: any) => void) => this.root.addEventListener(type, action, { signal });
    on('click', (e: MouseEvent) => this.clicked(e));
    on('keydown', (e: KeyboardEvent) => this.key(e));
    on('input', (e: InputEvent) => this.input(e));
    on('focusin', () => this.activate(true));
    on('focusout', () => setTimeout(() => { if (!this.root.activeElement) this.activate(false); }));
    // A scroll of the reader's own ends the following of the player.
    for (const type of ['wheel', 'touchmove']) this.root.addEventListener(type, () => { this.isFollowing = false; }, { signal, passive: true });
    document.addEventListener('pointerdown', (e) => {
      if (!e.composedPath().includes(this)) { this.activate(false); this.closeMenu(); }
    }, { signal });
    PHONE.addEventListener('change', () => { this.sidebar = null; this.renderAll(); }, { signal });
    STILL.addEventListener('change', () => this.scrolled(), { signal });

    this.seen = new IntersectionObserver(([entry]) => {
      this.isSeen = entry.isIntersecting;
      if (!entry.isIntersecting) this.activate(false);
    });
    this.seen.observe(this);
    this.resized = new ResizeObserver(() => this.place());
    this.resized.observe(this.$('.win'));
    this.timers = [window.setInterval(() => this.second(), 1000), window.setInterval(() => this.meter(), 100)];
    this.renderAll();
  }

  disconnectedCallback() {
    this.watch.abort();
    this.seen?.disconnect();
    this.resized?.disconnect();
    this.timers.forEach(clearInterval);
  }

  /** One of the moments the page has buttons for. */
  show(scene: Scene) {
    this.panel = null;
    this.isMenuOpen = false;
    this.find = null;
    this.listOnPhone = false;
    if (scene !== 'call' && scene !== 'menu') this.endCall();
    if (scene === 'meeting') { this.goTo('all'); this.open('launch'); }
    if (scene === 'dictations') this.goTo('dictations');
    if (scene === 'call') { this.startCall(1119); this.openSections = { checked: true, last: true }; this.renderAll(); }
    if (scene === 'menu') { if (this.view !== 'meetings') this.goTo('all'); this.isMenuOpen = true; this.renderAll(); }
    if (scene === 'search') {
      if (this.view !== 'meetings' || this.page !== 'meeting') { this.goTo('all'); this.open('launch'); }
      this.openPanel('notebook');
    }
    this.tell();
  }

  private get scene(): Scene {
    if (this.panel) return 'search';
    if (this.isMenuOpen) return 'menu';
    if (this.page !== 'meeting' && this.view === 'meetings') return 'call';
    return this.view === 'dictations' ? 'dictations' : 'meeting';
  }
  private tell() { this.dispatchEvent(new CustomEvent('scene', { detail: this.scene })); }

  private $<T extends Element = HTMLElement>(query: string) { return this.root.querySelector<T>(query)!; }
  private all<T extends Element = HTMLElement>(query: string) { return [...this.root.querySelectorAll<T>(query)]; }

  /** The inside scrolls only after a click or the keyboard has gone in; until then the wheel is the page's. */
  private activate(isActive: boolean) { this.$('.k').classList.toggle('active', isActive); }

  private meeting(id = this.selected) { return this.meetings.find((m) => m.id === id); }
  private get mine() { return (m: Meeting) => !!m.tasks?.some((t) => t.owner === 'You' && !t.done); }

  private get listed(): Meeting[] {
    const find = this.found ? pattern(this.found) : null;
    return this.meetings.filter((m) =>
      (this.section === 'all' || (this.section === 'none' ? m.state === 'none' : m.repeats === this.section)) &&
      (!this.onlyMine || this.mine(m)) && (!find || this.places(m).some(([, text]) => has(text, find))));
  }

  /** Where a meeting's words stand, in the order of its page. */
  private places(m: Meeting): [name: string, text: string, key: string][] {
    if (m.state) return [['Title', m.title, 'title']];
    return [['Title', m.title, 'title'], ['Summary', m.tldr ?? '', 'tldr'],
      ...(m.tasks ?? []).map((t, i): [string, string, string] => ['Task', t.text, `task-${i}`]),
      ...(m.overview ?? []).map((t, i): [string, string, string] => ['Overview', t, `overview-${i}`]),
      ...(m.transcript ?? []).map(([s, who, t]): [string, string, string] => [`${time(s)} · ${who}`, t, `turn-${s}`])];
  }

  /* ---------- what is where ---------- */

  private goTo(section: string) {
    this.view = section === 'dictations' || section === 'recordings' ? section : 'meetings';
    this.stop();
    this.find = null;
    this.found = '';
    this.onlyMine = false;
    this.listOnPhone = this.view === 'meetings';
    if (this.view === 'meetings') {
      this.section = section;
      if (!this.listed.some((m) => m.id === this.selected)) this.selected = this.listed[0]?.id ?? '';
      if (section !== 'all') this.page = 'meeting';
    }
    if (this.isNarrow) this.sidebar = null;
    this.renderAll();
  }

  private open(id: string, words = '', key = '') {
    this.stop();
    this.panel = null;
    this.isMenuOpen = false;
    this.view = 'meetings';
    this.page = 'meeting';
    this.selected = id;
    this.listOnPhone = false;
    this.wholePage = !!words;
    this.wholeOverview = key.startsWith('overview');
    this.find = words ? { words, at: 0 } : null;
    this.resting = true;
    if (!this.listed.some((m) => m.id === id)) { this.section = 'all'; this.found = ''; this.onlyMine = false; }
    this.renderAll();
    if (words) {
      const marks = this.all('.sc mark');
      this.goToMark(Math.max(0, marks.findIndex((m) => m.closest(`[data-k="${key}"]`))));
      if (key.startsWith('turn-')) { this.position = Number(key.slice(5)); this.paintPlayer(); }
    }
    const row = this.$('.row.on'), rows = this.$('.rows');
    if (row && rows && !PHONE.matches && (row.offsetTop < rows.scrollTop || row.offsetTop + row.offsetHeight > rows.scrollTop + rows.clientHeight)) rows.scrollTop = row.offsetTop - 60;
  }

  private stop() { this.isPlaying = false; this.position = 0; this.isFollowing = false; }

  /* ---------- the call ---------- */

  private startCall(seconds: number) {
    this.meetings = this.meetings.filter((m) => m.id !== 'call');
    this.goTo('all');
    Object.assign(this, { isCalling: true, callSeconds: seconds, page: 'call', isMenuOpen: false, listOnPhone: false, openSections: { checked: false, last: false } });
    this.levels = [Array(90).fill(0), Array(90).fill(0)];
    if (seconds) for (let i = 0; i < 90; i++) this.level();
    this.renderAll();
  }
  private endCall() { this.isCalling = false; this.callSeconds = this.meeting('call')?.seconds ?? 0; if (this.page !== 'meeting') this.page = 'meeting'; }

  private stopCall() {
    // As long as what will be in its transcript, also when Stop came after a second.
    this.callSeconds = Math.max(this.callSeconds, 1119);
    this.isCalling = false;
    this.isMenuOpen = false;
    this.view = 'meetings';
    this.page = 'saving';
    this.renderAll();
    this.focusWindow();
    setTimeout(() => {
      if (this.page !== 'saving') return;
      this.meetings.unshift({ id: 'call', day: TODAY, at: CALL.since, seconds: this.callSeconds, title: CALL.title, people: CALL.people, state: 'none', later: structuredClone(CALL.later) as Written });
      this.section = 'all';
      this.open('call');
    }, 1100);
  }

  private transcribe(id: string) {
    const m = this.meeting(id);
    if (!m) return;
    m.state = 'working';
    this.renderAll();
    this.focusWindow();
    setTimeout(() => {
      if (m.later) Object.assign(m, structuredClone(m.later), { later: undefined });
      m.state = undefined;
      this.renderAll();
    }, 2200);
  }

  /** The next reading of both sides: somebody speaks, then somebody else. */
  private level() {
    if (this.speakerFor-- <= 0) { this.speaker = 1 - this.speaker; this.speakerFor = 14 + Math.floor(Math.random() * 26); }
    this.levels.forEach((side, i) => {
      side.push(i === this.speaker && this.speakerFor > 2 ? 0.35 + Math.random() * 0.65 : 0);
      if (side.length > 90) side.shift();
    });
  }
  private meter() {
    if (!this.isCalling || !this.isSeen || STILL.matches || document.hidden) return;
    this.level();
    this.paintLevels();
  }
  private paintLevels() {
    this.all<HTMLCanvasElement>('canvas').forEach((canvas, i) => {
      const { width, height } = canvas.getBoundingClientRect(), scale = devicePixelRatio || 1, pen = canvas.getContext('2d');
      if (!pen || !width) return;
      canvas.width = width * scale;
      canvas.height = height * scale;
      pen.scale(scale, scale);
      pen.fillStyle = getComputedStyle(canvas).color;
      const step = width / 90, bar = Math.min(3, Math.max(1.5, step * 0.5));
      this.levels[i].forEach((level, n) => {
        const h = Math.max(2, level * height);
        pen.globalAlpha = n < 80 ? 0.26 : 1;
        pen.beginPath();
        pen.roundRect(n * step + (step - bar) / 2, (height - h) / 2, bar, h, bar / 2);
        pen.fill();
      });
    });
  }

  private second() {
    if (document.hidden) return;
    if (this.isCalling) {
      this.callSeconds++;
      this.all('[data-clock]').forEach((e) => { e.textContent = time(this.callSeconds); });
      const now = this.$('[data-now]');
      if (now) now.textContent = this.now;
    }
    if (this.isPlaying) {
      this.position++;
      if (this.position >= this.playable) { this.position = this.playable; this.isPlaying = false; }
      this.paintPlayer();
    }
  }
  private get now() { return clock(CALL.since, Math.floor(this.callSeconds / 60)); }
  private get playable() {
    return this.view === 'recordings' ? RECORDINGS.find((r) => r.id === this.recording)!.seconds : this.meeting()?.seconds ?? 0;
  }

  /* ---------- drawing ---------- */

  private get isNarrow() { return !PHONE.matches && this.$('.win').clientWidth < 1000; }
  private get showsSidebar() { return this.sidebar ?? !this.isNarrow; }

  /** The attribute that names a control, to give the focus back after a drawing. */
  private name(element: Element | null) {
    if (!element || element.classList.contains('win')) return null;
    const names = [...element.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-opened').map((a) => `[${a.name}="${CSS.escape(a.value)}"]`);
    return names.length ? names.join('') : null;
  }
  private focusWindow() { if (this.root.activeElement || this.$('.k').classList.contains('active')) this.$('.win').focus({ preventScroll: true }); }

  private renderAll() {
    const focused = this.root.activeElement, name = this.name(focused);
    const rows = this.$('.rows')?.scrollTop ?? 0, offset = this.$('.sc')?.scrollTop;
    const key = `${this.view}/${this.page}/${this.selected}/${this.recording}/${this.listOnPhone}`, same = this.drawn === key;
    this.drawn = key;
    const win = this.$('.win');
    win.className = `win ${this.showsSidebar ? 'with-side' : ''}`;
    win.innerHTML = PHONE.matches
      ? `<div class="body">${this.view === 'dictations' ? this.dictationsPage() : this.view === 'recordings' ? this.recordingPage() : this.listOnPhone ? this.list() : (this.page === 'call' ? '' : this.strip()) + this.meetingPage()}</div>`
      : `<div class="body"><div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>${this.side()}${this.view === 'dictations' ? this.dictationsPage() : this.view === 'recordings' ? this.recordingsList() + this.recordingPage() : this.list() + this.meetingPage()}</div>`;
    this.$('.menubar').innerHTML = `<button class="lyre ${this.isMenuOpen ? 'on' : ''}" data-do="popover" aria-label="Kleoth in the menu bar" aria-expanded="${this.isMenuOpen}">${this.isCalling ? recordingSign : lyre}</button><span>Tue Dec 22</span><span data-now>${this.now}</span>`;
    this.$('.pop-place').innerHTML = this.isMenuOpen ? this.menuWindow() : '';
    if (this.panel) this.renderPanel();

    const list = this.$('.rows');
    if (list) list.scrollTop = rows;
    this.$('.sc')?.addEventListener('scroll', () => this.scrolled(), { passive: true });
    this.place();
    if (same && offset != null && !this.resting) this.$('.sc').scrollTop = offset;
    this.scrolled();
    this.paintPlayer();
    this.paintLevels();
    if (focused && !this.root.activeElement) {
      const again = name ? this.$<HTMLElement>(name) : null;
      (again ?? win).focus({ preventScroll: true });
    }
    // A phone's page can be shorter than the one that was left: start at its top.
    if (PHONE.matches && !same && !this.find && this.getBoundingClientRect().top < 0) this.scrollIntoView({ block: 'start' });
    this.tell();
  }
  private drawn = '';

  private side() {
    const waiting = this.meetings.filter((m) => m.state === 'none').length;
    const item = (section: string, symbol: string, title: string, count: number) => {
      const isOn = this.view === 'meetings' ? this.section === section : this.view === section;
      return `<button class="nav" data-nav="${section}" ${isOn ? 'aria-current="true"' : ''}>${icon(symbol, 16)}<span class="l"${/[а-я]/i.test(title) ? ' lang="ru"' : ''}>${title}</span> <b>${count}</b></button>`;
    };
    return `<nav class="side" aria-label="Kleoth" ${this.showsSidebar ? '' : 'hidden'}><div>${this.toggle()}
      <h4>Library</h4>${item('all', 'people', 'Meetings', this.meetings.length)}${item('dictations', 'mic', 'Dictations', this.dictations.length)}${item('recordings', 'screen', 'Screen recordings', RECORDINGS.length)}
      ${waiting ? `<h4>Unfinished</h4>${item('none', 'sound', 'Not transcribed', waiting)}` : ''}
      <h4>Repeating</h4>${Object.entries(REPEATING).map(([id, title]) => [id, title, this.meetings.filter((m) => m.repeats === id).length] as const).filter(([, , count]) => count).map(([id, title, count]) => item(id, 'repeat', title, count)).join('')}</div></nav>`;
  }
  private toggle() {
    return `<button class="tool plain" data-do="sidebar" aria-label="${this.showsSidebar ? 'Hide' : 'Show'} the sidebar">${icon('sidebar', 17)}</button>`;
  }
  private head(title: string, count: number, more = '') {
    return `<div class="head">${this.showsSidebar || PHONE.matches ? '' : this.toggle()}<h3>${title} <small>${count}</small></h3>${more}</div>`;
  }
  private searchField() {
    return `<button class="search" data-do="panel">${icon('search', 14)}<span>Search everything</span> <kbd>⌘K</kbd></button>`;
  }
  private strip() {
    if (!this.isCalling) return '';
    return `<div class="strip"><button data-do="to-call" aria-label="Open the call"><b>${CALL.title}</b><span>${icon('record', 13, 2)} Recording · <span data-clock>${time(this.callSeconds)}</span></span></button><button class="stop" data-do="stop-call">${icon('stop', 10)}Stop</button></div>`;
  }

  private list() {
    const items = this.listed, find = this.found ? pattern(this.found) : null;
    const title = this.section === 'all' ? 'Meetings' : this.section === 'none' ? 'Not transcribed' : REPEATING[this.section];
    const filter = this.section === 'all' ? `<button class="tool plain ${this.onlyMine ? 'on' : ''}" data-do="filter" data-menu aria-haspopup="menu" aria-label="Filter">${icon('filter', 17)}</button>` : '';
    return `<div class="list">${this.head(title, items.length, filter)}${this.searchField()}${this.strip()}
      ${this.found ? `<div class="found"><span>Found: ${esc(this.found)}</span><button data-do="unfind" aria-label="Show all meetings again">${icon('clear', 15)}</button></div>` : ''}
      ${this.section === 'none' && items.length ? `<div class="wide-button"><button class="btn" data-do="ask-all">${items.length === 1 ? 'Transcribe On-device' : `Transcribe All ${items.length} On-device`}</button></div>` : ''}
      <div class="rows" role="listbox" aria-label="${title}">${this.byDay(items, (m) => this.row(m, find)) || `<p class="none">${this.onlyMine ? 'No meetings with tasks for you.' : 'No meetings.'}</p>`}</div></div>`;
  }
  private byDay<T extends { day: number }>(items: T[], row: (item: T) => string) {
    let day = 0;
    return items.map((item) => {
      const title = item.day === day ? '' : `<div class="day" role="presentation">${dayTitle(item.day)}</div>`;
      day = item.day;
      return title + row(item);
    }).join('');
  }
  private row(m: Meeting, find: RegExp | null) {
    const isOn = this.page === 'meeting' && m.id === this.selected;
    const place = find && this.places(m).find(([, text]) => has(text, find));
    const long = m.title.length > (m.cover ? 24 : 40);
    return `<button class="row ${isOn ? 'on' : ''}" role="option" aria-selected="${isOn}" tabindex="${isOn ? 0 : -1}" data-m="${m.id}"${lang(m)}><span class="b"><span class="t">${esc(m.title)}</span>
      ${m.state || long ? '' : `<span class="s">${esc(firstSentence(m.tldr!))}</span>`}<span class="s">${joined([clock(m.at), length(m.seconds), few(m.people)])}</span>
      ${m.state ? `<span class="s">${m.state === 'none' ? `${icon('sound', 12)}Not transcribed` : '<i class="spin"></i>Transcribing…'}</span>` : ''}
      ${place && place[2] !== 'title' ? `<span class="f"><b>${place[0]}</b> ${snippet(place[1], find!, 30)}</span>` : ''}</span>${m.cover ? `<img src="${COVERS[m.cover][1]}" width="56" height="56" alt="">` : ''}</button>`;
  }

  /* ---------- a meeting ---------- */

  private meetingPage() {
    if (this.page !== 'meeting') return this.callPage();
    const m = this.meeting();
    if (!m) return '<article class="pane empty"><p>Select a meeting.</p></article>';
    const find = this.find && pattern(this.find.words);
    const cover = m.cover && !m.state ? COVERS[m.cover][0] : '';
    const isCut = PHONE.matches && !this.wholePage && !m.state && !!(m.tasks || m.overview);
    const head = `<h1 data-k="title">${marked(m.title, find)}</h1><div class="facts"><span>${joined([`${dayTitle(m.day)}, ${clock(m.at)}`, length(m.seconds), withYou(m.people)])}</span><button data-do="info" data-menu aria-label="About this meeting">${icon('info', 15)}</button></div>`;
    return `<article class="pane ${cover ? 'has-cover' : ''} ${isCut ? 'cut' : ''}" aria-label="${esc(m.title)}"${lang(m)}>${this.bar(m, cover)}
      <div class="sc" tabindex="${PHONE.matches ? -1 : 0}" role="region" aria-label="The meeting's page">
      ${cover ? `<button class="cover" data-do="picture" aria-label="Open the cover"><img src="${cover}" width="1280" height="720" alt="${m.look} cover"><img class="still" src="${cover}" alt=""></button>` : ''}
      <div class="sheet"><div class="pad">${head}${m.state ? this.notTranscribed(m) : this.written(m, find)}</div></div></div>
      ${cover ? '<div class="thumb" aria-hidden="true"></div>' : ''}${this.player(m.seconds)}
      ${isCut ? '<div class="whole"><button class="btn" data-do="whole">Show the whole page</button></div>' : ''}</article>`;
  }

  private bar(m: Meeting, cover: string) {
    const found = this.find
      ? `<div class="finder">${icon('search', 14)}<span>${esc(this.find.words)}</span><small data-count></small><button data-do="previous" aria-label="Previous">${icon('up', 14, 2)}</button><button data-do="next" aria-label="Next">${icon('down', 14, 2)}</button><button data-do="end-find" aria-label="Close">${icon('close', 14, 2)}</button></div>`
      : `<button class="back" data-do="to-title" aria-label="Back to the title">${cover ? `<img src="${COVERS[m.cover!][1]}" alt="">` : ''}<span>${esc(m.title)}</span></button>`;
    return `<div class="bar">${PHONE.matches ? `<button class="tool" data-do="phone-list">${icon('left', 14, 2.2)}Meetings</button>` : ''}${found}<span class="gap"></span>
      <button class="tool" data-do="copy" data-menu aria-haspopup="menu" ${m.state ? 'disabled' : ''}>${icon('copy', 16)}<span>Copy</span>${chevron}</button><button class="tool" data-do="more" data-menu aria-haspopup="menu" aria-label="More">${icon('more', 17)}${chevron}</button></div>`;
  }

  private notTranscribed(m: Meeting) {
    if (m.state === 'working') return '<p class="working"><i class="spin"></i>Transcribing…</p>';
    return `<div class="card"><b>Not transcribed.</b><div class="buttons"><button class="btn" data-do="transcribe">Transcribe On-device</button><button class="btn" data-do="transcribe-cloud">Fully Transcribe in the Cloud</button></div>
      <p>Fully Transcribe in the Cloud also sends the sound to ElevenLabs.<br>The transcript, title and people's names go to Claude Code.</p></div>`;
  }

  private written(m: Meeting, find: RegExp | null) {
    const open = m.tasks?.filter((t) => !t.done).length ?? 0;
    const dot = (name: string) => `<i class="dot c${name === 'You' ? 0 : (m.people.indexOf(name) < 0 ? 0 : m.people.indexOf(name)) + 1}"></i>`;
    const section = (title: string, body: string, small = '', right = '') => `<section><h2>${title}${small ? ` <small>${small}</small>` : ''}${right ? `<span class="right">${right}</span>` : ''}</h2>${body}</section>`;
    return `<p class="tldr" data-k="tldr">${marked(m.tldr!, find)}</p>
      ${m.tasks ? section('Tasks', `<ul class="tasks">${m.tasks.map((t, i) => `<li data-k="task-${i}"><button role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.text)}" data-task="${i}">${icon('check', 13, 3)}</button><span>${marked(t.text, find)}</span><span class="who">${t.owner === 'You' ? '<b>You</b>' : t.owner}${t.due ? ` · ${t.due}` : ''}</span></li>`).join('')}</ul>`, open ? `${open} open` : 'All done', `<button data-copy="tasks">Copy Tasks</button><button ${absent}>Add to Reminders</button>`) : ''}
      ${m.checked ? section('Checked during the call', `<p class="checked"><button data-at="${m.checked.at}">${time(m.checked.at)}</button><b>${m.checked.question}</b><span>${m.checked.answer}</span></p>`) : ''}
      ${m.overview ? section('Overview', m.overview.map((p, i) => `<p data-k="overview-${i}" ${i && !this.wholeOverview ? 'hidden' : ''}>${marked(p, find)}</p>`).join(''), '', m.overview.length > 1 ? `<button data-do="overview">${this.wholeOverview ? 'Show Less' : 'Show All'}</button>` : '') : ''}
      ${m.said ? section('What each person said', `<dl>${m.said.map(([who, points]) => `<dt>${dot(who)}${who}</dt><dd>${points.map((p) => `<span>${marked(p, find)}</span>`).join('')}</dd>`).join('')}</dl>`) : ''}
      ${section('Transcript', m.transcript!.map(([s, who, text]) => `<div class="turn" data-k="turn-${s}" data-start="${s}"><button data-at="${s}" aria-label="Play from ${time(s)}">${time(s)}</button><b>${dot(who)}${who}</b><p>${marked(text, find)}</p></div>`).join(''), 'On-device', '<button data-copy="transcript">Copy Transcript</button>')}`;
  }

  private player(seconds: number) {
    return `<div class="player"><button data-do="play">${icon('play', 18)}</button><button data-do="back" aria-label="Back 15 seconds">${icon('back15', 21, 1.6)}</button><span data-position></span><input type="range" min="0" max="${seconds}" step="1" aria-label="Position" data-do="seek"><span>${time(seconds)}</span></div>`;
  }

  /* ---------- the call's page ---------- */

  private callPage() {
    const last = this.meeting(CALL.last), saving = this.page === 'saving';
    const part = (id: 'checked' | 'last', title: string, small: string, body: string) => `<section><h2 class="fold"><button data-do="fold" data-part="${id}" aria-expanded="${this.openSections[id]}">${icon('right', 13, 2.4)}<span>${title}</span>${small ? ` <small>${small}</small>` : ''}</button></h2>${this.openSections[id] ? body : ''}</section>`;
    const side = (name: string, from: string) => `<div class="lane"><span><b>${name}</b>${from}</span><canvas aria-hidden="true"></canvas></div>`;
    return `<article class="pane call" aria-label="${CALL.title}"><div class="sc" tabindex="${PHONE.matches ? -1 : 0}" role="region" aria-label="The call"><div class="pad"><h1>${CALL.title}</h1><div class="facts">${joined([`Since ${clock(CALL.since)}`, CALL.app, CALL.people.join(', ')])}</div>
      ${saving ? '<p class="saving">Saving…</p>' : `<div class="time"><span data-clock>${time(this.callSeconds)}</span><button class="stop" data-do="stop-call">${icon('stop', 12)}Stop</button></div>${side('You', CALL.microphone)}${side('Them', CALL.app)}`}
      ${this.callSeconds < CALL.checked.at ? '<section><p class="ask">Press ⌥⌘A to check something</p></section>' : part('checked', 'Checked during this call', '1 answer', `<p class="checked"><span class="at">${time(CALL.checked.at)}</span><b>${CALL.checked.answer}</b><span>${CALL.checked.more}</span></p>`)}
      ${last ? part('last', 'Last time: yesterday', '', `<p>${esc(last.tldr!)}</p><h3>Open tasks</h3><ul class="plain-list">${last.tasks!.filter((t) => !t.done).map((t) => `<li>${t.owner === 'You' ? '' : `${t.owner}: `}${esc(t.text)}</li>`).join('') || '<li>No open tasks.</li>'}</ul>`) : ''}</div></div></article>`;
  }

  /* ---------- dictations ---------- */

  private dictationRows() {
    const words = this.dictationFilter.trim().toLowerCase();
    const items = this.dictations.filter((d) => !words || d.text.toLowerCase().includes(words));
    const days = [...new Set(items.map((d) => d.day))];
    return days.map((day) => `<section class="dday"><h3>${dayTitle(day).split(',')[0]}<small>${day >= TODAY - 1 ? `${weekday(day).slice(0, 3)}, ` : ''}December ${day}</small></h3><div>${items.filter((d) => d.day === day).map((d) => this.dictationRow(d)).join('')}</div></section>`).join('')
      || `<p class="none">No dictation has “${esc(this.dictationFilter)}” in it.</p>`;
  }
  private dictationRow(d: Dictation) {
    const line = (body: string, more = '', open = false) => `<div class="dict ${open ? 'open' : ''}"${lang(d)}><span class="tm">${clock(d.at)}</span><div>${body}${more}</div><span class="app">${open ? `<button data-dict="${d.id}" aria-label="Close" aria-expanded="true">${icon('up', 15, 2)}</button>` : d.app}</span></div>`;
    if (d.working) return line('<p class="sec"><i class="spin"></i>Transcribing…</p>');
    if (d.failed) return line(`<p class="warn">${icon('warning', 14, 2)}<span>Not transcribed. ElevenLabs did not answer within 31 s. Tried twice.</span></p>`, `<div class="buttons"><button class="btn" data-do="retry" data-id="${d.id}">Try Again in the Cloud</button><button class="btn" data-do="retry" data-id="${d.id}" data-where="mac">Try Again On-device</button></div><p class="small">The cloud gets the sound (ElevenLabs). The text is copied to the clipboard when it's ready.</p>`);
    if (this.dictation !== d.id) return line(`<button class="open-it" data-dict="${d.id}" aria-expanded="false">${esc(d.text)}</button>`);
    const same = d.heard === d.text;
    return line(`<p>${esc(d.text)}</p>`, `${same ? '' : `<p class="heard">Heard: ${esc(d.heard)}</p>`}<div class="buttons"><button class="btn" data-copy="dictation">Copy</button>${same ? '' : '<button class="btn" data-copy="heard">Copy What Was Heard</button>'}</div><p class="small">${joined([`${d.seconds} seconds`, d.note, d.russian ? 'Russian' : 'English', d.app])}</p>`, true);
  }
  private dictationsPage() {
    return `<article class="whole-width" aria-label="Dictations">${this.head('Dictations', this.dictations.length, `<label class="filter">${icon('search', 15)}<input type="search" placeholder="Filter" aria-label="Filter the dictations" value="${esc(this.dictationFilter)}" data-do="filter-dictations"></label>`)}${this.strip()}<div class="log">${this.dictationRows()}</div></article>`;
  }

  /* ---------- screen recordings ---------- */

  private recordingsList() {
    return `<div class="list">${this.head('Screen recordings', RECORDINGS.length)}${this.searchField()}${this.strip()}<div class="rows" role="listbox" aria-label="Screen recordings">${this.byDay(RECORDINGS, (r) => {
      const isOn = r.id === this.recording;
      return `<button class="row ${isOn ? 'on' : ''}" role="option" aria-selected="${isOn}" tabindex="${isOn ? 0 : -1}" data-r="${r.id}"><span class="b"><span class="t">${r.title}</span><span class="s">${joined([clock(r.at), time(r.seconds).padStart(5, '0'), r.size])}</span></span></button>`;
    })}</div></div>`;
  }
  private recordingPage() {
    const r = RECORDINGS.find((x) => x.id === this.recording)!;
    const timed = r.words.flatMap(([start, text], i) => {
      const words = text.split(' '), end = r.words[i + 1]?.[0] ?? r.seconds, step = Math.min(0.42, (end - start) / words.length);
      return words.map((w, n): [number, string] => [start + n * step, w]);
    });
    const chip = (symbol: string, text: string) => `<span>${icon(symbol, 12)}${text}</span>`;
    return `<article class="pane rec" aria-label="${r.title}"><div class="bar">${PHONE.matches ? '' : '<span class="gap"></span>'}<span class="tool two"><button ${absent} aria-label="Copy the transcript">${icon('copy', 16)}</button><button ${absent} aria-label="Show in Finder">${icon('folder', 17)}</button></span><button class="tool" ${absent} aria-label="Move to Trash">${icon('trash', 16)}</button></div>
      <div class="sc" tabindex="${PHONE.matches ? -1 : 0}" role="region" aria-label="The recording"><div class="card"><h1>${r.title}</h1><div class="chips">${chip('calendar', `Dec ${r.day}, 2026 at ${clock(r.at)}`)}${chip('clock', `${r.seconds}s`)}<span>${r.size}</span><span class="green">On-device</span></div></div>
      <div class="video">${picture(r.picture, r.picture === 'phone' ? 'A phone with an empty note' : 'A window with notebooks')}${this.player(r.seconds)}</div>
      <div class="words">${timed.map(([at, w]) => `<button data-at="${at.toFixed(2)}" data-word tabindex="-1">${w}</button>`).join(' ')}</div></div></article>`;
  }

  /* ---------- the window of the menu bar ---------- */

  private menuWindow() {
    const latest = this.meetings.slice(0, 3), dictated = this.dictations[0], recording = RECORDINGS[0];
    const mine = (m: Meeting) => { const n = m.tasks?.filter((t) => t.owner === 'You' && !t.done).length ?? 0; return n ? `${n} task${n > 1 ? 's' : ''} for you` : m.state === 'none' ? 'Not transcribed' : ''; };
    return `<div class="pop" role="dialog" aria-label="Kleoth in the menu bar">${this.isCalling
      ? `<div class="live"><i></i><b data-clock>${time(this.callSeconds)}</b><button class="stop" data-do="stop-call">${icon('stop', 11)}Stop</button></div><button class="item" data-do="to-call"><b>${CALL.title}</b><span>Since ${clock(CALL.since)} · ${CALL.app}</span></button>`
      : `<button class="btn big blue" data-do="record">${icon('people', 17)}Record Meeting</button><div class="pair"><button class="btn" ${absent}>${icon('mic', 15)}Dictate</button><button class="btn" ${absent}>${icon('screen', 16)}Record Screen</button></div>
        ${this.meeting('call') ? '' : `<hr><h4>Next</h4><div class="line"><div class="item"><b>${CALL.title}</b><span>${clock('15:10')}, in 4 minutes · ${few(CALL.people)}</span></div><button class="btn small-button" data-do="record" aria-label="Record ${CALL.title}">Record</button></div>`}`}
      <hr><h4>Latest</h4>${latest.map((m) => `<button class="item" data-m="${m.id}" data-from="menu"${lang(m)}><b>${esc(m.title)}</b><span>${joined([`${dayTitle(m.day)}, ${clock(m.at)}`, mine(m)])}</span></button>`).join('')}
      <div class="line"><button class="item" data-nav="dictations" data-from="menu"><b>${this.isCalling ? `Dictated today, ${clock(dictated.at)}` : esc(dictated.text)}</b>${this.isCalling ? '' : `<span>Dictated today, ${clock(dictated.at)}</span>`}</button><button class="btn small-button" data-copy="latest">Copy</button></div>
      <button class="item" data-nav="recordings" data-from="menu"><b>Screen recording, ${time(recording.seconds)}</b><span>${dayTitle(recording.day)}, ${clock(recording.at)}</span></button>
      <hr><div class="foot"><button data-do="open-window">Open Kleoth</button><button ${absent}>Settings…</button><button ${absent}>Quit</button></div></div>`;
  }

  /* ---------- the search panel ---------- */

  private results(words: string): Group[] {
    const find = pattern(words), groups: Group[] = [];
    const asRow = (m: Meeting): Hit => ({ id: m.id, text: `<b>${marked(m.title, find)}</b>`, line: joined([clock(m.at), few(m.people)]), day: dayShort(m.day), does: 'Return opens the meeting', russian: m.russian, open: () => this.open(m.id) });
    const action: Hit = this.isCalling
      ? { id: 'stop', icon: 'stop', text: 'Stop Recording', does: 'Return stops the recording', open: () => { this.panel = null; this.stopCall(); } }
      : { id: 'record', icon: 'record', text: 'Record a Meeting', does: 'Return starts the recording', open: () => { this.panel = null; this.startCall(0); } };
    if (!find) return [{ title: 'Latest', hits: this.meetings.slice(0, 5).map(asRow) }, { title: 'Do', hits: [action] }];

    const said: Hit[] = [], written: Hit[] = [], titled = this.meetings.filter((m) => has(m.title, find));
    for (const m of this.meetings) {
      if (m.state) continue;
      m.transcript!.filter(([, , text]) => has(text, find)).slice(0, 2).forEach(([s, who, text]) => said.push({
        id: `${m.id}-${s}`, time: time(s), text: `${who}: ${snippet(text, find)}`, line: `${esc(m.title)}, ${inSentence(m.day)}`, does: 'Return opens it at these words', russian: m.russian,
        open: () => this.open(m.id, words, `turn-${s}`),
      }));
      const place = this.places(m).find(([name, text, key]) => key !== 'title' && !key.startsWith('turn') && has(text, find) && name);
      if (place) written.push({ id: `${m.id}-w`, text: `<b>${esc(m.title)}</b>`, line: `${place[0]}: ${snippet(place[1], find, 60)}`, day: dayShort(m.day), does: 'Return opens it at these words', russian: m.russian, open: () => this.open(m.id, words, place[2]) });
    }
    const anywhere = this.meetings.filter((m) => this.places(m).some(([, text]) => has(text, find))).length;
    const more = anywhere > 1 ? `Show All ${anywhere} Meetings` : undefined;
    if (titled.length) groups.push({ title: 'Meetings', hits: titled.slice(0, 4).map(asRow) });
    if (said.length) groups.push({ title: 'Said in meetings', hits: said.slice(0, 4) });
    if (written.length) groups.push({ title: 'Written in meetings', hits: written.slice(0, 3) });
    if (groups[0]) groups[0].all = more;
    const dictated = this.dictations.filter((d) => !d.failed && has(d.text, find)).map((d): Hit => ({ id: d.id, time: clock(d.at), text: snippet(d.text, find), line: `${d.app}, ${inSentence(d.day)}`, does: 'Return opens the dictation', russian: d.russian, open: () => { this.panel = null; this.dictation = d.id; this.goTo('dictations'); } }));
    if (dictated.length) groups.push({ title: 'Dictations', hits: dictated.slice(0, 3) });
    const recorded = RECORDINGS.filter((r) => has(`${r.title} ${r.words.map((w) => w[1]).join(' ')}`, find)).map((r): Hit => ({ id: r.id, time: clock(r.at), text: `<b>${marked(r.title, find)}</b>`, line: snippet(r.words.map((w) => w[1]).join(' '), find), day: dayShort(r.day), does: 'Return opens the recording', open: () => { this.panel = null; this.recording = r.id; this.goTo('recordings'); } }));
    if (recorded.length) groups.push({ title: 'Screen recordings', hits: recorded.slice(0, 2) });
    return groups;
  }

  private openPanel(words = '') {
    this.isMenuOpen = false;
    this.panel = { words, chosen: 0 };
    this.renderAll();
    if (!PHONE.matches) { const field = this.$<HTMLInputElement>('.panel input'); field.focus({ preventScroll: true }); field.select(); }
    this.tell();
  }
  private closePanel() {
    this.panel = null;
    this.renderAll();
    (this.$('[data-do="panel"]') ?? this.$('.win')).focus({ preventScroll: true });
  }
  private renderPanel() {
    const body = this.$('.body');
    if (!PHONE.matches) body.inert = true;
    else body.hidden = true;
    this.$('.win').insertAdjacentHTML('beforeend', `<div class="dim" data-do="close-panel"></div><div class="panel" role="dialog" aria-label="Search"><div class="field">${icon('search', 18, 2)}<input type="text" role="combobox" aria-expanded="true" aria-controls="hits" aria-autocomplete="list" aria-label="Search everything" placeholder="Search everything" spellcheck="false" autocomplete="off" data-do="search" value="${esc(this.panel!.words)}"></div><div class="hits" id="hits" role="listbox" aria-label="Results"></div><div class="keys"><span></span><span>↑ ↓ to move, Esc to close</span></div></div>`);
    this.renderHits();
  }
  private renderHits() {
    const { words, chosen } = this.panel!, groups = this.results(words);
    this.hits = groups.flatMap((g) => g.hits);
    let n = 0;
    this.$('.hits').innerHTML = groups.map((g) => `<div class="group" role="group" aria-label="${g.title}"><h4>${g.title}${g.all ? `<button data-do="show-all">${g.all}</button>` : ''}</h4>${g.hits.map((h) => {
      const i = n++;
      return `<div class="hit" role="option" id="hit-${i}" data-hit="${i}" aria-selected="${i === chosen}"${lang(h)}><span class="tm">${h.icon ? icon(h.icon, 15) : h.time ?? ''}</span><span class="x"><span>${h.text}</span>${h.line ? `<small>${h.line}</small>` : ''}</span>${h.day ? `<span class="d">${h.day}</span>` : ''}</div>`;
    }).join('')}</div>`).join('') || `<p class="none">Nothing found for “${esc(words)}”.</p>`;
    this.choose(chosen);
  }
  private choose(index: number) {
    this.panel!.chosen = index;
    this.all('.hit').forEach((e, i) => e.setAttribute('aria-selected', String(i === index)));
    this.$('.keys span').textContent = this.hits[index]?.does ?? '';
    const field = this.$('.panel input'), row = this.$(`#hit-${index}`), place = this.$('.hits');
    if (!row) return field.removeAttribute('aria-activedescendant');
    field.setAttribute('aria-activedescendant', `hit-${index}`);
    // Not scrollIntoView: that would move the page around the preview too.
    const top = index ? row.offsetTop : 0, end = row.offsetTop + row.offsetHeight;
    if (top < place.scrollTop) place.scrollTop = top;
    else if (end > place.scrollTop + place.clientHeight) place.scrollTop = end - place.clientHeight + 6;
  }

  private goToMark(index: number, isTitle = false) {
    const marks = this.all('.sc mark'), count = this.$('[data-count]');
    if (count) count.textContent = marks.length ? `${((index + marks.length) % marks.length) + 1} of ${marks.length}` : 'Not found';
    if (!marks.length || !this.find) return;
    this.find.at = (index + marks.length) % marks.length;
    marks.forEach((m, i) => m.classList.toggle('current', i === this.find!.at));
    if (!isTitle) this.bringIn(marks[this.find.at]);
  }
  /** Scrolls the meeting's page only, on a phone the site's: there nothing scrolls by itself. */
  private bringIn(element: Element) {
    const page = this.$('.sc');
    if (PHONE.matches) return element.scrollIntoView({ block: 'center', behavior: STILL.matches ? 'auto' : 'smooth' });
    this.resting = false;
    page.scrollTop += element.getBoundingClientRect().top - page.getBoundingClientRect().top - page.clientHeight * 0.36;
    this.scrolled();
  }

  /* ---------- the cover and the bar over the page ---------- */

  private get rest() { return Math.max(0, (this.$('.cover')?.offsetHeight ?? BAND) - BAND); }

  /** The page opens on a band of its cover, and stays there when the window gets another size. */
  private place() {
    const page = this.$('.sc');
    if (!page || PHONE.matches) return;
    if (this.resting && this.$('.cover')) page.scrollTop = this.rest;
    this.scrolled();
  }
  private scrolled() {
    const page = this.$('.sc'), bar = this.$('.bar'), cover = this.$('.cover');
    if (!page || !bar) return;
    if (PHONE.matches) return bar.classList.toggle('solid', !cover);
    const at = page.scrollTop, rest = this.rest;
    this.resting = Math.abs(at - (cover ? rest : 0)) < 1;
    if (cover) {
      // The picture goes half as fast as the page, so the middle of it is what stays in sight.
      const [picture, still] = cover.children as unknown as HTMLElement[];
      picture.style.transform = STILL.matches ? '' : `translateY(${Math.min(at, cover.offsetHeight) / 2}px)`;
      still.style.opacity = STILL.matches ? String(Math.min(1, Math.max(0, 1 - (rest - at) / 40))) : '0';
      this.paintThumb(page);
    }
    const isUnder = cover ? cover.offsetHeight - at < BAR : at > 4;
    bar.classList.toggle('solid', isUnder || (!cover && !!this.find));
    const title = this.$('h1');
    bar.classList.toggle('titled', isUnder && title.getBoundingClientRect().bottom - page.getBoundingClientRect().top < BAR);
    const back = this.$<HTMLButtonElement>('.back');
    if (back) back.tabIndex = isUnder ? 0 : -1;
  }
  private paintThumb(page: HTMLElement) {
    const thumb = this.$('.thumb'), track = page.clientHeight - 12, h = Math.max(36, (track * page.clientHeight) / page.scrollHeight);
    if (!thumb) return;
    thumb.style.height = `${h}px`;
    thumb.style.transform = `translateY(${6 + ((track - h) * page.scrollTop) / Math.max(1, page.scrollHeight - page.clientHeight)}px)`;
    if (!this.$('.k').classList.contains('active')) return;
    thumb.classList.add('on');
    clearTimeout(this.barTimer);
    this.barTimer = window.setTimeout(() => thumb.classList.remove('on'), 900);
  }

  private paintPlayer() {
    const player = this.$('.player');
    if (!player) return;
    const field = player.querySelector('input')!, play = player.querySelector('button')!;
    this.position = Math.max(0, Math.min(this.playable, this.position));
    field.value = String(this.position);
    field.style.setProperty('--at', `${(this.position / this.playable) * 100}%`);
    field.setAttribute('aria-valuetext', time(this.position));
    player.querySelector('[data-position]')!.textContent = time(this.position);
    play.innerHTML = icon(this.isPlaying ? 'pause' : 'play', 18);
    play.setAttribute('aria-label', this.isPlaying ? 'Pause' : 'Play');
    const turns = this.all('.turn, [data-word]'), started = this.isPlaying || this.position > 0;
    const heard = started ? turns.filter((t) => Number(t.dataset.start ?? t.dataset.at) <= this.position).at(-1) : undefined;
    turns.forEach((t) => t.classList.toggle('heard', t === heard));
    if (heard && this.isFollowing && !PHONE.matches && heard !== this.lastHeard) this.bringIn(heard);
    this.lastHeard = heard;
  }
  private lastHeard?: HTMLElement;

  /* ---------- menus ---------- */

  private closeMenu() {
    this.$('.menu')?.remove();
    this.all('[data-opened]').forEach((e) => e.removeAttribute('data-opened'));
  }
  private menu(button: HTMLElement, html: string, kind = 'menu') {
    const wasOpen = button.hasAttribute('data-opened');
    this.closeMenu();
    if (wasOpen) return;
    button.setAttribute('data-opened', '');
    const place = this.$('.win'), menu = document.createElement('div');
    menu.className = `menu ${kind === 'menu' ? '' : 'about'}`;
    menu.setAttribute('role', kind);
    menu.innerHTML = html;
    place.append(menu);
    const a = button.getBoundingClientRect(), b = place.getBoundingClientRect();
    let x = a.left - b.left;
    if (x + menu.offsetWidth > b.width - 10) x = a.right - b.left - menu.offsetWidth;
    menu.style.left = `${Math.max(10, x)}px`;
    menu.style.top = `${a.bottom - b.top + 6}px`;
    menu.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  private async copy(text: string, button?: HTMLElement) {
    try { await navigator.clipboard.writeText(text); } catch { return this.say('The browser did not allow copying.'); }
    if (!button?.isConnected) return this.say('Copied');
    const before = button.innerHTML;
    button.style.minWidth = `${button.offsetWidth}px`;
    button.textContent = 'Copied';
    setTimeout(() => { button.innerHTML = before; button.style.minWidth = ''; }, 1200);
  }
  private text(what: string) {
    const m = this.meeting(), d = this.dictations.find((x) => x.id === this.dictation);
    if (what === 'dictation') return d?.text ?? '';
    if (what === 'heard') return d?.heard ?? '';
    if (what === 'latest') return this.dictations[0].text;
    if (what === 'summary') return `# ${m?.title}\n\n${m?.tldr}\n\n${m?.overview?.join('\n\n') ?? ''}`.trim();
    if (what === 'tasks') return (m?.tasks ?? []).map((t) => `- [${t.done ? 'x' : ' '}] ${t.text} (${[t.owner, t.due].filter(Boolean).join(', ')})`).join('\n');
    return (m?.transcript ?? []).map(([s, who, words]) => `[${time(s)}] ${who}: ${words}`).join('\n');
  }
  private say(text: string) {
    const toast = this.$('.toast');
    toast.textContent = text;
    toast.classList.add('on');
    clearTimeout(this.toast);
    this.toast = window.setTimeout(() => toast.classList.remove('on'), 2200);
  }

  /* ---------- clicks and keys ---------- */

  private clicked(event: MouseEvent) {
    const target = event.target as Element, at = (query: string) => target.closest<HTMLElement>(query);
    if (!at('.menu') && !at('[data-menu]')) this.closeMenu();
    if (this.isMenuOpen && at('.win')) { this.isMenuOpen = false; this.renderAll(); if (!at('[data-m],[data-nav],[data-do]')) return; }
    let hit = at('[data-copy]');
    if (hit) { const inMenu = !!at('.menu'); this.copy(this.text(hit.dataset.copy!), inMenu ? undefined : hit); if (inMenu) this.closeMenu(); return; }
    if ((hit = at('[data-do]'))) return this.act(hit.dataset.do!, hit);
    if ((hit = at('[data-hit]'))) return this.hits[Number(hit.dataset.hit)]?.open();
    if ((hit = at('[data-nav]'))) { this.isMenuOpen = false; return this.goTo(hit.dataset.nav!); }
    if ((hit = at('[data-m]'))) return this.open(hit.dataset.m!);
    if ((hit = at('[data-r]'))) { this.recording = hit.dataset.r!; this.stop(); return this.renderAll(); }
    if ((hit = at('[data-dict]'))) { this.dictation = this.dictation === hit.dataset.dict ? '' : hit.dataset.dict!; return this.drawDictations(hit.dataset.dict!); }
    if ((hit = at('[data-at]'))) { this.position = Number(hit.dataset.at); this.isPlaying = this.isFollowing = true; this.lastHeard = undefined; return this.paintPlayer(); }
    if ((hit = at('[data-task]'))) {
      const m = this.meeting()!, item = m.tasks![Number(hit.dataset.task)];
      item.done = !item.done;
      hit.setAttribute('aria-checked', String(item.done));
      const open = m.tasks!.filter((t) => !t.done).length;
      hit.closest('section')!.querySelector('small')!.textContent = open ? `${open} open` : 'All done';
      return;
    }
    // A click on no control still goes into the window: from now on it scrolls and hears ⌘K.
    if (!this.root.activeElement && at('.win')) this.$('.win').focus({ preventScroll: true });
  }
  private drawDictations(id: string) {
    const log = this.$('.log'), at = log.scrollTop;
    log.innerHTML = this.dictationRows();
    log.scrollTop = at;
    this.$(`[data-dict="${id}"]`)?.focus({ preventScroll: true });
  }

  private act(name: string, on: HTMLElement) {
    const item = (label: string, attributes: string, check?: boolean) => `<button role="${check == null ? 'menuitem' : 'menuitemcheckbox'}" ${check == null ? '' : `aria-checked="${check}"`} ${attributes}>${check == null ? '' : `<span class="tick">${check ? icon('check', 12, 3) : ''}</span>`}${label}</button>`;
    const m = this.meeting();
    switch (name) {
      case 'absent': return this.say('Not part of this preview');
      case 'panel': return this.openPanel();
      case 'close-panel': return this.closePanel();
      case 'show-all': this.found = this.panel!.words.trim(); this.panel = null; this.section = 'all'; this.view = 'meetings'; this.onlyMine = false; this.listOnPhone = true; return this.renderAll();
      case 'unfind': this.found = ''; return this.renderAll();
      case 'sidebar': this.sidebar = !this.showsSidebar; return this.renderAll();
      case 'popover': this.isMenuOpen = !this.isMenuOpen; return this.renderAll();
      case 'open-window': this.isMenuOpen = false; this.renderAll(); return this.$('.win').focus({ preventScroll: true });
      case 'record': return this.startCall(0);
      case 'stop-call': return this.stopCall();
      case 'to-call': this.isMenuOpen = false; this.view = 'meetings'; this.page = 'call'; this.listOnPhone = false; return this.renderAll();
      case 'fold': { const part = on.dataset.part as 'checked' | 'last'; this.openSections[part] = !this.openSections[part]; return this.renderAll(); }
      case 'phone-list': this.goTo('all'); return;
      case 'whole': this.wholePage = true; return this.renderAll();
      case 'to-title': this.resting = true; this.place(); this.$('.sc').scrollTop = this.$('.cover') ? this.rest : 0; return this.scrolled();
      case 'overview': this.wholeOverview = !this.wholeOverview; return this.renderAll();
      case 'transcribe': case 'transcribe-cloud': return this.transcribe(this.selected);
      case 'retry': {
        const d = this.dictations.find((x) => x.id === on.dataset.id)!;
        d.working = true;
        this.drawDictations(d.id);
        this.focusWindow();
        setTimeout(() => { d.working = d.failed = false; this.dictation = d.id; if (this.view === 'dictations') this.drawDictations(d.id); }, 1600);
        return;
      }
      case 'previous': return this.goToMark(this.find!.at - 1);
      case 'next': return this.goToMark(this.find!.at + 1);
      case 'end-find': this.find = null; return this.renderAll();
      case 'play': this.isPlaying = !this.isPlaying; if (this.position >= this.playable) this.position = 0; return this.paintPlayer();
      case 'back': this.position -= 15; return this.paintPlayer();
      case 'picture': {
        this.$('.win').insertAdjacentHTML('beforeend', `<div class="large" role="dialog" aria-label="The cover" data-do="close-picture"><img src="${COVERS[m!.cover!][0]}" alt="${m!.look} cover"><button class="tool" data-do="close-picture" aria-label="Close">${icon('close', 16, 2)}</button></div>`);
        this.$('.body').inert = true;
        return this.$('.large button').focus({ preventScroll: true });
      }
      case 'close-picture': this.$('.large').remove(); this.$('.body').inert = false; return this.$('.cover')?.focus({ preventScroll: true });
      case 'filter': return this.menu(on, item('Only with Tasks for You', 'data-do="only-mine"', this.onlyMine));
      case 'only-mine': this.onlyMine = !this.onlyMine; this.closeMenu(); return this.renderAll();
      case 'copy': return this.menu(on, item('Summary', 'data-copy="summary"') + item('Tasks', m?.tasks ? 'data-copy="tasks"' : 'disabled') + item('Transcript', 'data-copy="transcript"'));
      case 'more': return this.menu(on, `${m?.state ? '' : item('Rename Speakers…', absent) + item('Write the Summary Again', absent)}${m?.state ? item('Transcribe On-device', 'data-do="transcribe"') : ''}${item('Fully Transcribe in the Cloud', absent)}<hr>${m?.cover ? item('New Cover', absent) + item('Remove Cover', 'data-do="remove-cover"') : ''}${item('Show in Finder', absent)}<hr>${item('Move to Trash', 'data-do="trash"')}`);
      case 'remove-cover': this.closeMenu(); m!.cover = undefined; this.resting = true; return this.renderAll();
      case 'trash': {
        this.closeMenu();
        const list = this.listed, at = list.findIndex((x) => x.id === this.selected), next = list[at + 1] ?? list[at - 1];
        this.meetings = this.meetings.filter((x) => x.id !== this.selected);
        return next ? this.open(next.id) : this.goTo('all');
      }
      case 'info': return this.menu(on, `<dl>${m?.state ? '' : '<dt>Transcript</dt><dd>On-device</dd><dt>Summary</dt><dd>Written by Claude Code</dd>'}<dt>Language</dt><dd>${m?.russian ? 'Russian' : 'English'}</dd><dt>Size</dt><dd>${(m!.seconds / 62).toFixed(1)} MB</dd>${m?.cover ? `<dt>Cover</dt><dd>${m.look}, drawn by Codex</dd>` : ''}</dl>`, 'note');
      case 'ask-all': {
        const count = this.listed.length;
        this.$('.body').inert = true;
        this.$('.win').insertAdjacentHTML('beforeend', `<div class="dim"></div><div class="question" role="alertdialog" aria-label="Transcribe"><b>${count === 1 ? 'Transcribe this meeting on this Mac?' : `Transcribe ${count} meetings on this Mac?`}</b><p>${count > 1 ? 'One after another. For each:<br>' : ''}The transcript, title and people's names go to Claude Code.</p><div class="buttons"><button class="btn" data-do="answer">Cancel</button><button class="btn blue" data-do="answer" data-yes>Transcribe</button></div></div>`);
        return this.$('.question .blue').focus({ preventScroll: true });
      }
      case 'answer': {
        const waiting = this.listed.map((x) => x.id);
        this.renderAll();
        if (on.hasAttribute('data-yes')) { this.goTo('all'); waiting.forEach((id) => this.transcribe(id)); }
      }
    }
  }

  private input(event: InputEvent) {
    const field = event.target as HTMLInputElement;
    if (field.dataset.do === 'search') { this.panel = { words: field.value, chosen: 0 }; this.renderHits(); this.$('.hits').scrollTop = 0; }
    if (field.dataset.do === 'filter-dictations') { this.dictationFilter = field.value; this.$('.log').innerHTML = this.dictationRows(); }
    if (field.dataset.do === 'seek') { this.position = Number(field.value); this.isFollowing = false; this.paintPlayer(); }
  }

  /** Heard only while the focus is in the preview: the listener is on the shadow root. */
  private key(event: KeyboardEvent) {
    const done = (action: () => void) => { event.preventDefault(); action(); };
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') return done(() => (this.panel ? this.closePanel() : this.openPanel()));
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const move = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0, target = event.target as HTMLElement;
    if (event.key === 'Escape') {
      const menu = this.$('.menu'), opener = this.$('[data-opened]');
      if (menu) return done(() => { this.closeMenu(); opener?.focus({ preventScroll: true }); });
      if (this.$('.large')) return done(() => this.act('close-picture', target));
      if (this.$('.question')) return done(() => this.renderAll());
      if (this.panel) return done(() => this.closePanel());
      if (this.isMenuOpen) return done(() => { this.isMenuOpen = false; this.renderAll(); this.$('.lyre').focus({ preventScroll: true }); });
      if (this.find) return done(() => this.act('end-find', target));
      return;
    }
    if (this.panel && target.dataset.do === 'search') {
      if (move && this.hits.length) return done(() => this.choose((this.panel!.chosen + move + this.hits.length) % this.hits.length));
      if (event.key === 'Enter') return done(() => this.hits[this.panel!.chosen]?.open());
      return;
    }
    if (move && target.closest('.menu')) return done(() => {
      const items = this.all('.menu button:not([disabled])');
      items[(items.indexOf(target) + move + items.length) % items.length]?.focus();
    });
    if (move && target.closest('.rows')) return done(() => {
      const rows = this.all('.row'), next = rows[rows.indexOf(target) + move];
      if (!next) return;
      const list = this.$('.rows'), id = next.dataset.m ?? next.dataset.r!;
      next.click();
      const row = this.$(`.row[data-${next.dataset.m ? 'm' : 'r'}="${id}"]`), place = this.$('.rows');
      row.focus({ preventScroll: true });
      place.scrollTop = list.scrollTop || place.scrollTop;
      if (row.offsetTop < place.scrollTop) place.scrollTop = row.offsetTop - 34;
      if (row.offsetTop + row.offsetHeight > place.scrollTop + place.clientHeight) place.scrollTop = row.offsetTop + row.offsetHeight - place.clientHeight + 8;
    });
    // The first press stops at the title, as in the app, the next goes to the whole cover.
    if (event.key === 'Home' && target.classList.contains('sc') && this.$('.cover') && target.scrollTop > this.rest + 1) return done(() => { target.scrollTop = this.rest; });
  }
}

if (!customElements.get('kleoth-preview')) customElements.define('kleoth-preview', KleothPreview);
export type { KleothPreview };
