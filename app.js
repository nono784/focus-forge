/* Focus Forge — Pomodoro timer logic */
(() => {
  'use strict';

  const MIN = 60_000;
  const STORE_KEY = 'focusforge.v1';
  const RING_C = 2 * Math.PI * 146;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  const DEFAULTS = {
    work: 25,
    short: 5,
    long: 15,
    every: 4,
    autoBreak: true,
    autoWork: false,
    sound: true,
    notify: false,
    theme: 'ember',
    music: 'alpha-flow',
    musicVol: 0.6,
    musicOn: false,
  };

  const PHASES = {
    work: { label: 'Focus' },
    short: { label: 'Short break' },
    long: { label: 'Long break' },
  };

  const THEMES = [
    { id: 'ember', name: 'Ember', bg: '#0b0708', sw: ['#ff5f52', '#2fe3ae', '#9a8bff'] },
    { id: 'aurora', name: 'Aurora', bg: '#050a12', sw: ['#7ef0c8', '#ffb3d9', '#ffe08a'] },
    { id: 'neon', name: 'Neon Grid', bg: '#05030a', sw: ['#ff2bd6', '#00ffa3', '#b967ff'] },
    { id: 'terminal', name: 'Terminal', bg: '#010603', sw: ['#7dff9b', '#ffd166', '#6fd7ff'] },
    { id: 'paper', name: 'Paper', bg: '#f4efe5', sw: ['#b23a2f', '#3f7d5c', '#3d5a80'] },
    { id: 'sakura', name: 'Sakura', bg: '#fdf3f4', sw: ['#c94f6d', '#5f9e8f', '#7b6bb5'] },
    { id: 'sunset', name: 'Sunset', bg: '#170a18', sw: ['#ff6a3d', '#2ec4b6', '#8f6bff'] },
    { id: 'space', name: 'Deep Space', bg: '#030416', sw: ['#6c8cff', '#35e0d0', '#ff8ad4'] },
    { id: 'mono', name: 'Monochrome', bg: '#050505', sw: ['#ffffff', '#b9b9b9', '#7f7f7f'] },
    { id: 'citrus', name: 'Citrus', bg: '#0a0d03', sw: ['#d4ff3f', '#7ff2c8', '#ffb03a'] },
  ];

  const DUST_FX = {
    ember: { mode: 'dust', rgb: '255,255,255', alpha: 1 },
    aurora: { mode: 'orb', rgb: '180,230,255', alpha: 0.85 },
    neon: { mode: 'dash', rgb: '255,60,220', alpha: 1 },
    terminal: { mode: 'dot', rgb: '125,255,155', alpha: 0.85 },
    paper: { mode: 'none' },
    sakura: { mode: 'petal', rgb: '225,130,160', alpha: 1, fall: true },
    sunset: { mode: 'ember', rgb: '255,186,120', alpha: 1 },
    space: { mode: 'star', rgb: '225,235,255', alpha: 1 },
    mono: { mode: 'dust', rgb: '255,255,255', alpha: 0.45 },
    citrus: { mode: 'dot', rgb: '205,255,80', alpha: 1 },
  };

  const $ = (id) => document.getElementById(id);
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  const el = {
    body: document.body,
    time: $('time'),
    phaseLabel: $('phaseLabel'),
    dots: $('dots'),
    progress: $('progress'),
    head: $('head'),
    ringWrap: document.querySelector('.ring-wrap'),
    primary: $('btnStart'),
    reset: $('btnReset'),
    skip: $('btnSkip'),
    today: $('today'),
    live: $('live'),
    toast: $('toast'),
    wipe: $('wipe'),
    theme: document.querySelector('meta[name="theme-color"]'),
    dust: $('dust'),
    confetti: $('confetti'),
    drawer: $('drawer'),
    scrim: $('scrim'),
    btnFocus: $('btnFocus'),
    btnExitFocus: $('btnExitFocus'),
    btnMini: $('btnMini'),
    btnSound: $('btnSound'),
    soundSheet: $('soundSheet'),
    btnCloseSounds: $('btnCloseSounds'),
    soundTabs: $('soundTabs'),
    soundList: $('soundList'),
    soundVol: $('soundVol'),
    soundVolLabel: $('soundVolLabel'),
    btnSettings: $('btnSettings'),
    btnCloseSettings: $('btnCloseSettings'),
    btnApply: $('btnApply'),
    btnResetStats: $('btnResetStats'),
    btnInstall: $('btnInstall'),
    setWork: $('setWork'),
    setShort: $('setShort'),
    setLong: $('setLong'),
    setEvery: $('setEvery'),
    setAutoBreak: $('setAutoBreak'),
    setAutoWork: $('setAutoWork'),
    setSound: $('setSound'),
    setNotify: $('setNotify'),
    themeGrid: $('themeGrid'),
  };

  /* ---------- persisted state ---------- */

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function readStore() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    } catch {
      return {};
    }
  }

  const saved = readStore();
  const settings = { ...DEFAULTS, ...(saved.settings || {}) };

  for (const key of ['work', 'short', 'long']) {
    settings[key] = clamp(Math.round(Number(settings[key]) || DEFAULTS[key]), 1, 90);
  }
  settings.every = clamp(Math.round(Number(settings.every) || DEFAULTS.every), 2, 8);
  for (const key of ['autoBreak', 'autoWork', 'sound', 'notify', 'musicOn']) {
    settings[key] = Boolean(settings[key]);
  }

  if (!THEMES.some((theme) => theme.id === settings.theme)) settings.theme = DEFAULTS.theme;

  const state = {
    phase: PHASES[saved.phase] ? saved.phase : 'work',
    cycle: clamp(Math.round(Number(saved.cycle) || 0), 0, settings.every),
    total: 0,
    remaining: 0,
    endAt: Number(saved.endAt) || null,
    today: { date: todayKey(), count: 0, ms: 0 },
    completing: false,
  };

  if (saved.today && saved.today.date === todayKey()) {
    state.today.count = Math.max(0, Math.round(Number(saved.today.count) || 0));
    state.today.ms = Math.max(0, Number(saved.today.ms) || 0);
  }

  const totalFor = (phase) => settings[phase] * MIN;
  const remainingNow = () => (state.endAt ? Math.max(0, state.endAt - Date.now()) : state.remaining);

  let expiredOnLoad = false;

  if (state.endAt) {
    if (state.endAt <= Date.now()) {
      expiredOnLoad = true;
      state.endAt = null;
      state.remaining = 0;
    } else {
      state.remaining = state.endAt - Date.now();
    }
  } else {
    const fallback = totalFor(state.phase);
    const value = Number(saved.remaining);
    state.remaining = Number.isFinite(value) && value > 0 && value <= fallback ? value : fallback;
  }

  state.total = Number(saved.total) > 0
    ? clamp(Number(saved.total), MIN, 90 * MIN)
    : totalFor(state.phase);

  if (state.remaining > state.total && !state.endAt) state.remaining = state.total;

  function save() {
    const payload = {
      settings,
      phase: state.phase,
      cycle: state.cycle,
      total: state.total,
      remaining: state.endAt ? Math.max(0, state.endAt - Date.now()) : state.remaining,
      endAt: state.endAt,
      today: state.today,
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
    } catch {
      /* private mode / quota — the timer still works for this session */
    }
  }

  /* ---------- formatting ---------- */

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatSpan(ms) {
    const mins = Math.round(ms / MIN);
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }

  /* ---------- rendering ---------- */

  function renderPhase() {
    el.body.dataset.phase = state.phase;
    el.phaseLabel.textContent = PHASES[state.phase].label;

    const theme = THEMES.find((item) => item.id === settings.theme) || THEMES[0];
    el.theme.setAttribute('content', theme.bg);

    renderDots();
    syncMiniTheme();
  }

  function renderDots() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < settings.every; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      if (i < state.cycle) dot.classList.add('on');
      if (i === state.cycle && state.phase === 'work') dot.classList.add('now');
      frag.appendChild(dot);
    }
    el.dots.replaceChildren(frag);
  }

  function renderThemeGrid() {
    if (!el.themeGrid) return;
    const frag = document.createDocumentFragment();

    for (const theme of THEMES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'theme-card';
      card.dataset.theme = theme.id;
      card.tabIndex = theme.id === settings.theme ? 0 : -1;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(theme.id === settings.theme));
      card.setAttribute('aria-label', theme.name);

      const preview = document.createElement('span');
      preview.className = 'theme-preview';
      preview.style.setProperty('--p1', theme.sw[0]);
      preview.style.setProperty('--p2', theme.sw[1]);
      preview.style.setProperty('--p3', theme.sw[2]);

      const name = document.createElement('span');
      name.className = 'theme-name';
      name.textContent = theme.name;

      const dot = document.createElement('span');
      dot.className = 'theme-dot';
      name.appendChild(dot);

      card.append(preview, name);
      frag.appendChild(card);
    }

    el.themeGrid.replaceChildren(frag);
  }

  let themeFx = DUST_FX.ember;

  function updateThemeSelection() {
    if (!el.themeGrid) return;
    for (const card of el.themeGrid.children) {
      const on = card.dataset.theme === settings.theme;
      card.setAttribute('aria-checked', String(on));
      card.tabIndex = on ? 0 : -1;
    }
  }

  function applyTheme(persist) {
    el.body.dataset.theme = settings.theme;
    themeFx = DUST_FX[settings.theme] || DUST_FX.ember;
    updateThemeSelection();
    renderPhase();
    seedDust();
    if (persist) save();
  }

  function renderToday() {
    const count = state.today.count;
    el.today.textContent = count
      ? `${count} session${count === 1 ? '' : 's'} today · ${formatSpan(state.today.ms)} focused`
      : 'No sessions yet today';
  }

  function updateTitle(rem) {
    document.title = state.endAt
      ? `${formatClock(rem)} · ${PHASES[state.phase].label} — Focus Forge`
      : 'Focus Forge — Pomodoro Timer';
  }

  let lastShown = -1;

  function refreshTime() {
    const rem = remainingNow();
    el.time.textContent = formatClock(rem);
    lastShown = Math.ceil(rem / 1000);
    updateTitle(rem);
  }

  function sync() {
    const running = Boolean(state.endAt);
    const total = state.total;
    const rem = remainingNow();

    el.body.classList.toggle('running', running);
    el.body.classList.toggle('paused', !running && rem > 0 && rem < total - 400);
    el.primary.classList.toggle('running', running);
    el.primary.textContent = running ? 'Pause' : rem > 0 && rem < total - 400 ? 'Resume' : 'Start';
    el.primary.setAttribute('aria-label', running ? 'Pause timer' : 'Start timer');

    renderToday();
    refreshTime();
  }

  /* ---------- audio ---------- */

  let audioCtx = null;

  function ensureAudio() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    } catch {
      audioCtx = null;
    }
    return audioCtx;
  }

  function tone(freq, at, dur, gain, type) {
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.06);
  }

  function chime(kind) {
    if (!settings.sound) return;
    ensureAudio();
    if (!audioCtx) return;

    duckMusic();

    const t = audioCtx.currentTime + 0.03;
    const seq = kind === 'work'
      ? [[523.25, 0], [659.25, 0.13], [783.99, 0.26], [1046.5, 0.42]]
      : [[783.99, 0], [587.33, 0.16], [493.88, 0.34]];

    seq.forEach(([freq, delay], i) => {
      const last = i === seq.length - 1;
      tone(freq, t + delay, last ? 1.5 : 0.9, last ? 0.16 : 0.1, 'sine');
      tone(freq * 2, t + delay, 0.5, 0.028, 'triangle');
    });
  }

  /* ---------- soundscapes ---------- */

  const MUSIC_CATS = [
    { id: 'focus', name: 'Focus' },
    { id: 'relax', name: 'Relax' },
    { id: 'motivate', name: 'Motivation' },
    { id: 'night', name: 'Night' },
  ];

  const CHORDS = {
    am9: [57, 60, 64, 67, 71],
    fmaj7: [53, 57, 60, 64],
    cmaj7: [48, 52, 55, 59],
    cmaj9: [48, 52, 55, 59, 62],
    g6: [55, 59, 62, 64],
    dm9: [50, 53, 57, 60, 64],
    bbmaj7: [46, 50, 53, 57],
    gm7: [43, 46, 50, 53],
    a7sus: [45, 50, 52, 55],
    am7: [45, 48, 52, 55],
    em7: [52, 55, 59, 62],
    d6: [50, 54, 57, 59],
    fmaj9: [53, 57, 60, 64, 67],
    am: [57, 60, 64],
    f: [53, 57, 60],
    c: [48, 52, 55],
    g: [55, 59, 62],
    dm: [50, 53, 57],
    bb: [46, 50, 53],
    a: [45, 49, 52],
  };

  const noteFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  const TRACKS = [
    {
      id: 'alpha-flow', cat: 'focus', name: 'Alpha Flow',
      note: '10 Hz alpha · warm pads · soft pulse', binaural: true,
      spec: {
        binaural: { carrier: 201, beat: 10, gain: 0.011 },
        bpm: 64, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.am9, CHORDS.fmaj7, CHORDS.cmaj7, CHORDS.g6],
        arp: [0, 2, 4, 3], arpOctave: 12, pluckGain: 0.026, pluckDur: 1.7,
        padGain: 0.025, padCutoff: 1500, bass: true, bassGain: 0.028,
        noise: { type: 'pink', gain: 0.012, freq: 800 },
      },
    },
    {
      id: 'deep-work', cat: 'focus', name: 'Deep Work',
      note: '40 Hz gamma · low drone · brown noise', binaural: true,
      spec: {
        binaural: { carrier: 150, beat: 40, gain: 0.008 },
        bpm: 48, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.dm9, CHORDS.bbmaj7, CHORDS.gm7, CHORDS.a7sus],
        padGain: 0.03, padCutoff: 850, bass: true, bassGain: 0.035,
        bell: true, bellEvery: 8,
        noise: { type: 'brown', gain: 0.03, freq: 600 },
      },
    },
    {
      id: 'brown-study', cat: 'focus', name: 'Brown Noise',
      note: 'Warm broadband · no rhythm · no beat',
      spec: {
        noise: { type: 'brown', gain: 0.11, freq: 1200, lfo: 0.05 },
      },
    },
    {
      id: 'library-rain', cat: 'focus', name: 'Library Rain',
      note: 'Rain on glass · distant piano · soft thunder',
      spec: {
        bpm: 56, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.am7, CHORDS.fmaj7, CHORDS.cmaj7, CHORDS.g6],
        arp: [0, 2, 1, 3], arpOctave: 12, pluckGain: 0.018, pluckDur: 2.4,
        padGain: 0.016, padCutoff: 1100,
        rain: { gain: 0.035 }, thunder: { gain: 0.03 },
      },
    },
    {
      id: 'theta-drift', cat: 'relax', name: 'Theta Drift',
      note: '6 Hz theta · slow pads · deep calm', binaural: true,
      spec: {
        binaural: { carrier: 210, beat: 6, gain: 0.01 },
        bpm: 40, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.am9, CHORDS.em7, CHORDS.fmaj9, CHORDS.cmaj9],
        padGain: 0.036, padCutoff: 800, bass: true, bassGain: 0.025,
        noise: { type: 'pink', gain: 0.01, freq: 700 },
      },
    },
    {
      id: 'ocean-breath', cat: 'relax', name: 'Ocean Breath',
      note: 'Slow waves · airy chords · gentle bells',
      spec: {
        bpm: 44, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.cmaj7, CHORDS.am7, CHORDS.fmaj7, CHORDS.g6],
        padGain: 0.028, padCutoff: 1000, bass: true, bassGain: 0.022,
        bell: true, bellEvery: 4,
        waves: { gain: 0.055 },
      },
    },
    {
      id: 'forest-air', cat: 'relax', name: 'Forest Air',
      note: 'Leaves · distant birds · soft pad',
      spec: {
        bpm: 48, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.g6, CHORDS.em7, CHORDS.cmaj7, CHORDS.d6],
        arp: [0, 2, 4], arpOctave: 12, pluckGain: 0.012, pluckDur: 1.4,
        padGain: 0.018, padCutoff: 1300,
        leaves: { gain: 0.026 }, birds: { gain: 0.007 },
      },
    },
    {
      id: 'momentum', cat: 'motivate', name: 'Momentum',
      note: '100 BPM · bright arpeggio · steady pulse',
      spec: {
        bpm: 100, steps: 2, stepsPerChord: 8,
        chords: [CHORDS.am, CHORDS.f, CHORDS.c, CHORDS.g],
        arp: [0, 1, 2, 1, 3, 2, 1, 2], arpOctave: 12, pluckGain: 0.024, pluckDur: 0.55,
        padGain: 0.018, padCutoff: 1900, bass: true, bassGain: 0.04,
        bassEvery: 2, bassSteps: 2, echo: true,
      },
    },
    {
      id: 'sunrise', cat: 'motivate', name: 'Sunrise',
      note: '92 BPM · major lift · warm arpeggio',
      spec: {
        bpm: 92, steps: 2, stepsPerChord: 8,
        chords: [CHORDS.cmaj7, CHORDS.g6, CHORDS.am7, CHORDS.fmaj7],
        arp: [0, 2, 1, 3, 2, 0, 3, 1], arpOctave: 12, pluckGain: 0.022, pluckDur: 0.7,
        padGain: 0.02, padCutoff: 2200, bass: true, bassGain: 0.035,
        bassEvery: 4, bassSteps: 4, echo: true,
      },
    },
    {
      id: 'delta-sleep', cat: 'night', name: 'Delta Sleep',
      note: '3 Hz delta · deep drone · night air', binaural: true,
      spec: {
        binaural: { carrier: 120, beat: 3, gain: 0.01 },
        bpm: 36, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.dm, CHORDS.bb, CHORDS.gm7, CHORDS.a],
        padGain: 0.04, padCutoff: 620, bass: true, bassGain: 0.03,
        noise: { type: 'brown', gain: 0.024, freq: 480 },
      },
    },
    {
      id: 'candlelight', cat: 'night', name: 'Candlelight',
      note: 'Very slow pads · soft bells · room tone',
      spec: {
        bpm: 38, steps: 1, stepsPerChord: 4,
        chords: [CHORDS.am9, CHORDS.fmaj7],
        padGain: 0.034, padCutoff: 900,
        bell: true, bellEvery: 8,
        noise: { type: 'pink', gain: 0.011, freq: 760 },
      },
    },
  ];

  const noiseCache = Object.create(null);
  const music = { comp: null, duck: null, track: null, playing: false };
  let soundCat = 'focus';

  function ensureMusicChain() {
    if (!ensureAudio()) return null;
    if (!music.duck) {
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.knee.value = 24;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.006;
      comp.release.value = 0.3;
      comp.connect(audioCtx.destination);

      const duck = audioCtx.createGain();
      duck.gain.value = 1;
      duck.connect(comp);

      music.comp = comp;
      music.duck = duck;
    }
    return music.duck;
  }

  function duckMusic() {
    if (!music.playing || !music.duck || !audioCtx) return;
    const t = audioCtx.currentTime;
    const g = music.duck.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
    else {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
    }
    g.linearRampToValueAtTime(0.35, t + 0.12);
    g.setValueAtTime(0.35, t + 0.5);
    g.linearRampToValueAtTime(1, t + 2.6);
  }

  function noiseBuffer(type) {
    if (noiseCache[type]) return noiseCache[type];

    const seconds = 6;
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(2, len, audioCtx.sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);

      if (type === 'white') {
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      } else if (type === 'pink') {
        let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
        for (let i = 0; i < len; i += 1) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < len; i += 1) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          data[i] = last * 3.5;
        }
      }

      const fade = Math.min(256, Math.floor(len / 8));
      for (let i = 0; i < fade; i += 1) {
        const k = i / fade;
        data[i] *= k;
        data[len - 1 - i] *= k;
      }
    }

    noiseCache[type] = buffer;
    return buffer;
  }

  function startBinaural(dest, carrier, beat, gain) {
    const ctx = audioCtx;
    const left = ctx.createOscillator();
    const right = ctx.createOscillator();
    const gl = ctx.createGain();
    const gr = ctx.createGain();
    const pl = ctx.createStereoPanner();
    const pr = ctx.createStereoPanner();

    left.type = 'sine';
    right.type = 'sine';
    left.frequency.value = carrier - beat / 2;
    right.frequency.value = carrier + beat / 2;
    gl.gain.value = gain;
    gr.gain.value = gain;
    pl.pan.value = -1;
    pr.pan.value = 1;

    left.connect(gl).connect(pl).connect(dest);
    right.connect(gr).connect(pr).connect(dest);
    left.start();
    right.start();

    return () => {
      left.stop();
      right.stop();
    };
  }

  function startNoise(dest, opts) {
    const ctx = audioCtx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(opts.type || 'brown');
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = opts.freq || 1200;
    filter.Q.value = opts.q || 0.6;

    const gain = ctx.createGain();
    gain.gain.value = opts.gain || 0.05;

    let lfo = null;
    if (opts.lfo) {
      lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = opts.lfo;
      depth.gain.value = (opts.gain || 0.05) * 0.45;
      lfo.connect(depth).connect(gain.gain);
      lfo.start();
    }

    src.connect(filter).connect(gain).connect(dest);
    src.start();

    return () => {
      try { src.stop(); } catch { /* already stopped */ }
      if (lfo) try { lfo.stop(); } catch { /* already stopped */ }
    };
  }

  function startRain(dest, opts) {
    const ctx = audioCtx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer('white');
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 420;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7200;

    const gain = ctx.createGain();
    gain.gain.value = opts.gain || 0.04;

    src.connect(hp).connect(lp).connect(gain).connect(dest);
    src.start();

    let timer = 0;
    let next = ctx.currentTime + 0.25;

    const drop = () => {
      while (next < ctx.currentTime + 1.2) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const band = ctx.createBiquadFilter();
        const base = 900 + Math.random() * 2400;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, next);
        osc.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.6), next + 0.08);

        band.type = 'bandpass';
        band.frequency.value = base;
        band.Q.value = 8;

        env.gain.setValueAtTime(0.0001, next);
        env.gain.linearRampToValueAtTime(0.005 + Math.random() * 0.008, next + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, next + 0.08 + Math.random() * 0.12);

        osc.connect(band).connect(env).connect(dest);
        osc.start(next);
        osc.stop(next + 0.3);

        next += 0.08 + Math.random() * 0.5;
      }
    };

    drop();
    timer = setInterval(drop, 450);

    return () => {
      clearInterval(timer);
      try { src.stop(); } catch { /* already stopped */ }
    };
  }

  function startThunder(dest, opts) {
    const ctx = audioCtx;
    let timer = 0;
    let next = ctx.currentTime + 10 + Math.random() * 12;

    const rumble = () => {
      if (next > ctx.currentTime + 2) return;

      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer('brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 180;
      const env = ctx.createGain();

      env.gain.setValueAtTime(0.0001, next);
      env.gain.linearRampToValueAtTime(opts.gain || 0.04, next + 0.4);
      env.gain.exponentialRampToValueAtTime(0.0001, next + 4.5);

      src.connect(lp).connect(env).connect(dest);
      src.start(next);
      src.stop(next + 4.7);

      next += 18 + Math.random() * 30;
    };

    rumble();
    timer = setInterval(rumble, 1500);

    return () => clearInterval(timer);
  }

  function startWaves(dest, opts) {
    const ctx = audioCtx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer('brown');
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.Q.value = 0.4;

    const gain = ctx.createGain();
    gain.gain.value = opts.gain || 0.055;

    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.09;
    depth.gain.value = (opts.gain || 0.055) * 0.58;
    lfo.connect(depth).connect(gain.gain);
    lfo.start();

    src.connect(lp).connect(gain).connect(dest);
    src.start();

    return () => {
      try { src.stop(); } catch { /* already stopped */ }
      try { lfo.stop(); } catch { /* already stopped */ }
    };
  }

  function startLeaves(dest, opts) {
    const ctx = audioCtx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer('pink');
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = opts.gain || 0.025;

    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.13;
    depth.gain.value = (opts.gain || 0.025) * 0.45;
    lfo.connect(depth).connect(gain.gain);
    lfo.start();

    src.connect(bp).connect(gain).connect(dest);
    src.start();

    return () => {
      try { src.stop(); } catch { /* already stopped */ }
      try { lfo.stop(); } catch { /* already stopped */ }
    };
  }

  function startBirds(dest, opts) {
    const ctx = audioCtx;
    let timer = 0;
    let next = ctx.currentTime + 2;

    const chirp = () => {
      while (next < ctx.currentTime + 2) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const base = 1800 + Math.random() * 1600;
        const up = Math.random() > 0.4;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, next);
        osc.frequency.exponentialRampToValueAtTime(base * (up ? 1.35 : 0.72), next + 0.09);

        env.gain.setValueAtTime(0.0001, next);
        env.gain.linearRampToValueAtTime(opts.gain || 0.007, next + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, next + 0.16);

        osc.connect(env).connect(dest);
        osc.start(next);
        osc.stop(next + 0.25);

        next += 1.5 + Math.random() * 4;
      }
    };

    chirp();
    timer = setInterval(chirp, 900);

    return () => clearInterval(timer);
  }

  function startArrangement(dest, spec) {
    const ctx = audioCtx;
    const perChord = spec.stepsPerChord || 4;
    const stepDur = 60 / spec.bpm / (spec.steps || 1);
    let step = 0;
    let next = ctx.currentTime + 0.15;
    let timer = 0;

    let delay = null;
    let feedback = null;
    let wet = null;
    if (spec.echo) {
      delay = ctx.createDelay(1);
      delay.delayTime.value = Math.min(0.6, stepDur * 0.75);
      feedback = ctx.createGain();
      feedback.gain.value = 0.2;
      wet = ctx.createGain();
      wet.gain.value = 0.16;
      delay.connect(feedback).connect(delay);
      delay.connect(wet).connect(dest);
    }

    const pluck = (midi, at, dur, gain) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = spec.pluckType || 'triangle';
      osc.frequency.setValueAtTime(noteFreq(midi), at);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.pluckCutoff || 2600, at);
      filter.Q.value = 0.7;

      env.gain.setValueAtTime(0.0001, at);
      env.gain.linearRampToValueAtTime(gain, at + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);

      osc.connect(filter).connect(env).connect(dest);
      if (delay) env.connect(delay);
      osc.start(at);
      osc.stop(at + dur + 0.08);
    };

    const pad = (notes, at, dur) => {
      for (const midi of notes) {
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const env = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        oscA.type = spec.padType || 'sine';
        oscB.type = spec.padType || 'sine';
        oscA.frequency.setValueAtTime(noteFreq(midi), at);
        oscB.frequency.setValueAtTime(noteFreq(midi) * 1.004, at);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(spec.padCutoff || 1200, at);
        filter.Q.value = 0.3;

        const level = spec.padGain || 0.03;
        env.gain.setValueAtTime(0.0001, at);
        env.gain.linearRampToValueAtTime(level, at + Math.min(2.2, dur * 0.4));
        env.gain.setValueAtTime(level, at + dur * 0.7);
        env.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.8);

        oscA.connect(filter);
        oscB.connect(filter);
        filter.connect(env).connect(dest);

        oscA.start(at);
        oscB.start(at);
        oscA.stop(at + dur + 0.9);
        oscB.stop(at + dur + 0.9);
      }
    };

    const bass = (midi, at, dur) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(noteFreq(midi), at);
      env.gain.setValueAtTime(0.0001, at);
      env.gain.linearRampToValueAtTime(spec.bassGain || 0.03, at + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(env).connect(dest);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    };

    const schedule = () => {
      const horizon = ctx.currentTime + 2.5;

      while (next < horizon) {
        const chord = spec.chords[Math.floor(step / perChord) % spec.chords.length];
        const local = step % perChord;

        if (local === 0) {
          pad(chord, next, stepDur * perChord * 0.98);
        }

        if (spec.bass && local % (spec.bassEvery || perChord) === 0) {
          bass(chord[0] - 12, next, stepDur * (spec.bassSteps || Math.max(1, perChord - 1)));
        }

        if (spec.arp) {
          const degree = spec.arp[step % spec.arp.length];
          pluck(
            chord[degree % chord.length] + (spec.arpOctave || 0),
            next,
            spec.pluckDur || 1.2,
            spec.pluckGain || 0.03,
          );
        }

        if (spec.bell && step % spec.bellEvery === 0) {
          pluck(chord[(step / spec.bellEvery) % chord.length] + 24, next, 3.2, 0.016);
        }

        step += 1;
        next += stepDur;
      }
    };

    schedule();
    timer = setInterval(schedule, 500);

    return () => {
      clearInterval(timer);
      if (delay) {
        try { delay.disconnect(); } catch { /* noop */ }
        try { feedback.disconnect(); } catch { /* noop */ }
        try { wet.disconnect(); } catch { /* noop */ }
      }
    };
  }

  function buildSoundscape(track) {
    const spec = track.spec;

    return (ctx, dest) => {
      const stops = [];
      const add = (fn) => { if (fn) stops.push(fn); };

      if (spec.binaural) add(startBinaural(dest, spec.binaural.carrier, spec.binaural.beat, spec.binaural.gain));
      if (spec.noise) add(startNoise(dest, spec.noise));
      if (spec.rain) add(startRain(dest, spec.rain));
      if (spec.thunder) add(startThunder(dest, spec.thunder));
      if (spec.waves) add(startWaves(dest, spec.waves));
      if (spec.leaves) add(startLeaves(dest, spec.leaves));
      if (spec.birds) add(startBirds(dest, spec.birds));
      if (spec.chords) add(startArrangement(dest, spec));

      return () => {
        for (const stop of stops) {
          try { stop(); } catch { /* already gone */ }
        }
      };
    };
  }

  function trackById(id) {
    return TRACKS.find((track) => track.id === id) || null;
  }

  function currentTrack() {
    return music.track ? trackById(music.track.id) : null;
  }

  function startMusic(id, opts = {}) {
    const track = trackById(id);
    if (!track) return;

    const bus = ensureMusicChain();
    if (!bus) {
      toast('Audio is unavailable in this browser');
      return;
    }

    stopMusic({ keepState: true });

    const gain = audioCtx.createGain();
    const target = Math.max(0.0001, settings.musicVol * 0.9);
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(target, now + 1.1);
    gain.connect(bus);

    let cleanup = () => {};
    try {
      cleanup = buildSoundscape(track)(audioCtx, gain) || (() => {});
    } catch (err) {
      console.warn('Focus Forge: soundscape failed', err);
      toast('That soundscape could not start');
      try { gain.disconnect(); } catch { /* noop */ }
      return;
    }

    music.track = { id: track.id, gain, cleanup };
    music.playing = true;
    settings.music = track.id;
    settings.musicOn = true;
    save();
    renderSoundState();

    if (!opts.silent && !el.soundSheet.classList.contains('open')) toast(`${track.name} — ${track.note}`);
  }

  function stopMusic(opts = {}) {
    const current = music.track;
    music.track = null;
    music.playing = false;

    if (current && audioCtx) {
      const t = audioCtx.currentTime;
      const g = current.gain.gain;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
      else {
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(0.0001, g.value), t);
      }
      g.linearRampToValueAtTime(0.0001, t + 0.45);

      setTimeout(() => {
        try { current.cleanup(); } catch { /* already gone */ }
        try { current.gain.disconnect(); } catch { /* noop */ }
      }, 600);
    }

    if (!opts.keepState) {
      settings.musicOn = false;
      save();
      renderSoundState();
    }
  }

  function toggleMusic(id) {
    if (music.playing && music.track && music.track.id === id) {
      stopMusic();
      return;
    }
    startMusic(id);
  }

  function applyMusicVolume() {
    if (!music.track || !audioCtx) return;
    const t = audioCtx.currentTime;
    const g = music.track.gain.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
    else {
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
    }
    g.linearRampToValueAtTime(Math.max(0.0001, settings.musicVol * 0.9), t + 0.12);
  }

  function playGlyph(playing) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (playing) {
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.9');
      svg.setAttribute('stroke-linecap', 'round');
      svg.innerHTML = '<path d="M9 5v14" /><path d="M15 5v14" />';
    } else {
      svg.setAttribute('fill', 'currentColor');
      svg.innerHTML = '<path d="M8 5v14l11-7z" />';
    }
    return svg;
  }

  function eqGlyph() {
    const span = document.createElement('span');
    span.className = 'sound-eq';
    span.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 4; i += 1) span.appendChild(document.createElement('i'));
    return span;
  }

  function headphoneGlyph() {
    const span = document.createElement('span');
    span.className = 'sound-tag';
    span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="13" width="4" height="7" rx="2" /><rect x="17" y="13" width="4" height="7" rx="2" /></svg><span class="sound-tag-text">headphones</span>';
    return span;
  }

  function renderSoundTabs() {
    const frag = document.createDocumentFragment();

    for (const cat of MUSIC_CATS) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'sound-tab' + (cat.id === soundCat ? ' on' : '');
      tab.dataset.cat = cat.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(cat.id === soundCat));
      tab.textContent = cat.name;
      frag.appendChild(tab);
    }

    el.soundTabs.replaceChildren(frag);
  }

  function renderSoundList() {
    const playing = currentTrack();
    const frag = document.createDocumentFragment();

    for (const track of TRACKS.filter((item) => item.cat === soundCat)) {
      const on = Boolean(playing && playing.id === track.id);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'sound-row' + (on ? ' playing' : '');
      row.dataset.track = track.id;
      row.setAttribute('aria-pressed', String(on));

      const play = document.createElement('span');
      play.className = 'sound-play';
      play.appendChild(playGlyph(on));
      row.appendChild(play);

      const meta = document.createElement('span');
      meta.className = 'sound-meta';
      const name = document.createElement('span');
      name.className = 'sound-name';
      name.textContent = track.name;
      const note = document.createElement('span');
      note.className = 'sound-note';
      note.textContent = track.note;
      meta.append(name, note);
      row.appendChild(meta);

      const side = document.createElement('span');
      side.className = 'sound-side';
      if (on) side.appendChild(eqGlyph());
      if (track.binaural) side.appendChild(headphoneGlyph());
      row.appendChild(side);

      frag.appendChild(row);
    }

    el.soundList.replaceChildren(frag);
  }

  function renderSoundVolume() {
    const pct = Math.round(clamp(settings.musicVol, 0, 1) * 100);
    el.soundVol.value = String(pct);
    el.soundVolLabel.textContent = `${pct}%`;
  }

  function renderSoundState() {
    const track = currentTrack();
    const playing = Boolean(track);

    el.btnSound.classList.toggle('playing', playing);
    el.btnSound.setAttribute('aria-pressed', String(playing));
    el.btnSound.title = playing ? `Soundscapes — ${track.name} (M)` : 'Soundscapes (M)';
    el.btnSound.setAttribute('aria-label', playing ? `Soundscapes playing: ${track.name}` : 'Open soundscapes');

    if (el.soundSheet.classList.contains('open')) {
      renderSoundTabs();
      renderSoundList();
    }

    renderSoundVolume();
  }

  function openSounds() {
    closeDrawer(false);
    const track = currentTrack() || trackById(settings.music);
    if (track) soundCat = track.cat;

    renderSoundTabs();
    renderSoundList();
    renderSoundVolume();

    el.soundSheet.classList.add('open');
    el.soundSheet.setAttribute('aria-hidden', 'false');
    el.soundSheet.inert = false;
    el.scrim.classList.add('open');
    document.body.style.overflow = 'hidden';
    setFocus(false);
    el.btnCloseSounds.focus({ preventScroll: true });
  }

  function closeSounds(restore) {
    el.soundSheet.classList.remove('open');
    el.soundSheet.setAttribute('aria-hidden', 'true');
    el.soundSheet.inert = true;

    if (!el.drawer.classList.contains('open')) {
      el.scrim.classList.remove('open');
      document.body.style.overflow = '';
    }

    save();

    if (restore) el.btnSound.focus({ preventScroll: true });
  }

  /* ---------- wake lock ---------- */

  let wakeLock = null;

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => {
          wakeLock = null;
        });
      }
    } catch {
      wakeLock = null;
    }
  }

  function releaseWakeLock() {
    try {
      if (wakeLock) wakeLock.release();
    } catch {
      /* ignore */
    }
    wakeLock = null;
  }

  /* ---------- notifications ---------- */

  async function askNotify() {
    if (!('Notification' in window)) {
      toast('Notifications are not supported here');
      return false;
    }
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') {
      toast('Notifications are blocked in browser settings');
      return false;
    }
    try {
      return (await Notification.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }

  function notifyFor(phase) {
    if (!settings.notify || document.hidden === false) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const isFocus = phase === 'work';
    const title = isFocus ? 'Back to focus' : 'Time to rest';
    const body = isFocus
      ? `Break's over. ${settings.work} minutes of focus starts now.`
      : `${settings[phase]} minute ${phase === 'long' ? 'long ' : ''}break. Step away from the screen.`;
    const options = {
      body,
      icon: 'icons/icon-192.png',
      badge: 'icons/favicon.png',
      tag: 'focusforge',
    };

    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, options))
          .catch(() => {});
      } else {
        new Notification(title, options);
      }
    } catch {
      /* notifications are a bonus, never a blocker */
    }
  }

  /* ---------- timer ---------- */

  function enterPhase(phase, opts = {}) {
    state.phase = phase;
    state.endAt = null;
    state.total = totalFor(phase);
    state.remaining = state.total;

    if (opts.resetCycle) state.cycle = 0;
    if (opts.autoStart) state.endAt = Date.now() + state.remaining;

    renderPhase();
    sync();
    save();

    el.live.textContent = `${PHASES[phase].label} — ${opts.autoStart ? 'starting now' : 'ready'}`;

    if (opts.wipe !== false) flash();
    if (opts.sound === 'work') chime('work');
    else if (opts.sound === 'break') chime('break');
    if (opts.toast) toast(opts.toast);
    if (opts.notify) notifyFor(phase);
  }

  function complete(opts = {}) {
    if (state.completing) return;
    state.completing = true;

    const finished = state.phase;
    const wasWork = finished === 'work';

    state.endAt = null;
    releaseWakeLock();

    if (state.today.date !== todayKey()) {
      state.today = { date: todayKey(), count: 0, ms: 0 };
    }

    if (wasWork) {
      state.today.count += 1;
      state.today.ms += settings.work * MIN;
      state.cycle = Math.min(settings.every, state.cycle + 1);
    }

    let next;
    let resetCycle = false;

    if (wasWork) {
      next = state.cycle >= settings.every ? 'long' : 'short';
    } else {
      next = 'work';
      if (finished === 'long') resetCycle = true;
    }

    const autoStart = opts.autoStart ?? (wasWork ? settings.autoBreak : settings.autoWork);

    enterPhase(next, {
      autoStart: Boolean(autoStart),
      resetCycle,
      sound: opts.silent ? null : wasWork ? 'work' : 'break',
      toast: opts.silent
        ? null
        : wasWork
          ? next === 'long'
            ? 'Four in a row. Take a long break.'
            : 'Focus complete — take a short break.'
          : 'Break over — back to focus.',
      notify: !opts.silent,
    });

    if (wasWork && !opts.silent && !document.hidden) burst();

    state.completing = false;
  }

  function start() {
    if (state.endAt) return;
    ensureAudio();
    if (state.remaining <= 0) state.remaining = totalFor(state.phase);
    state.endAt = Date.now() + state.remaining;
    requestWakeLock();
    sync();
    save();
  }

  function pause() {
    if (!state.endAt) return;
    state.remaining = Math.max(0, state.endAt - Date.now());
    state.endAt = null;
    releaseWakeLock();
    sync();
    save();
  }

  function toggle() {
    if (state.endAt) pause();
    else start();
  }

  function resetTimer() {
    state.endAt = null;
    state.total = totalFor(state.phase);
    state.remaining = state.total;
    releaseWakeLock();
    sync();
    save();
    pulse();
    toast('Timer reset');
  }

  function skip() {
    const finished = state.phase;
    const next = finished === 'work'
      ? (state.cycle >= settings.every ? 'long' : 'short')
      : 'work';

    enterPhase(next, {
      resetCycle: finished === 'long',
      sound: null,
      toast: 'Skipped ahead',
    });
    releaseWakeLock();
  }

  /* ---------- settings ---------- */

  function fillForm() {
    el.setWork.value = settings.work;
    el.setShort.value = settings.short;
    el.setLong.value = settings.long;
    el.setEvery.value = settings.every;
    el.setAutoBreak.checked = settings.autoBreak;
    el.setAutoWork.checked = settings.autoWork;
    el.setSound.checked = settings.sound;
    el.setNotify.checked = settings.notify;
  }

  function readForm() {
    const num = (input, fallback, lo, hi) => clamp(Math.round(Number(input.value) || fallback), lo, hi);

    settings.work = num(el.setWork, DEFAULTS.work, 1, 90);
    settings.short = num(el.setShort, DEFAULTS.short, 1, 60);
    settings.long = num(el.setLong, DEFAULTS.long, 1, 90);
    settings.every = num(el.setEvery, DEFAULTS.every, 2, 8);
    settings.autoBreak = el.setAutoBreak.checked;
    settings.autoWork = el.setAutoWork.checked;
    settings.sound = el.setSound.checked;
    settings.notify = el.setNotify.checked;
  }

  function applySettings() {
    const wasFull = !state.endAt && state.remaining >= state.total - 500;

    readForm();

    if (state.cycle > settings.every) state.cycle = settings.every;

    if (!state.endAt) {
      if (wasFull) {
        state.total = totalFor(state.phase);
        state.remaining = state.total;
      } else {
        state.remaining = Math.min(state.remaining, state.total);
      }
    }

    if (settings.sound) ensureAudio();

    renderPhase();
    sync();
    save();
  }

  function openDrawer() {
    if (el.soundSheet.classList.contains('open')) closeSounds(false);
    fillForm();
    el.drawer.classList.add('open');
    el.scrim.classList.add('open');
    el.drawer.setAttribute('aria-hidden', 'false');
    setFocus(false);
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer(apply) {
    if (apply) applySettings();
    el.drawer.classList.remove('open');
    el.scrim.classList.remove('open');
    el.drawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  /* ---------- focus mode ---------- */

  function setFocus(on) {
    document.body.classList.toggle('focus', on);
    el.btnFocus.setAttribute('aria-label', on ? 'Exit focus mode' : 'Enter focus mode');
  }

  /* ---------- effects ---------- */

  function flash() {
    if (reduce.matches) return;
    el.wipe.classList.remove('go');
    void el.wipe.offsetWidth;
    el.wipe.classList.add('go');
  }

  function pulse() {
    if (reduce.matches || !el.ringWrap.animate) return;
    el.ringWrap.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(0.982)' }, { transform: 'scale(1)' }],
      { duration: 380, easing: 'ease-out' },
    );
  }

  /* ---------- mini timer (document picture-in-picture) ---------- */

  const MINI_CSS = `
    :root { color-scheme: dark; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { height: 100%; overflow: hidden; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-body);
      -webkit-font-smoothing: antialiased;
      user-select: none;
    }
    body::before {
      content: ""; position: fixed; inset: 0; pointer-events: none;
      background:
        radial-gradient(120% 105% at 8% 0%, var(--accent-soft), transparent 68%),
        radial-gradient(100% 95% at 100% 115%, var(--accent-2-soft), transparent 62%);
    }
    .mini { position: relative; display: flex; flex-direction: column; height: 100%; padding: 11px 14px 0; }
    .mini-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex: none; }
    .mini-phase {
      font-size: 9px; font-weight: 700; letter-spacing: 0.26em; text-transform: uppercase;
      color: var(--accent); white-space: nowrap; padding-left: 0.26em; transition: color 0.4s;
    }
    .mini-dots { display: flex; gap: 4px; flex: none; }
    .mini-dots i { width: 4px; height: 4px; border-radius: 50%; background: var(--dot-off); transition: background 0.3s, box-shadow 0.3s; }
    .mini-dots i.on { background: var(--accent); box-shadow: 0 0 7px var(--accent); }
    .mini-dots i.now { background: transparent; box-shadow: inset 0 0 0 1px var(--accent); }
    .mini-main { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 9px; }
    .mini-time {
      font-size: 42px; font-weight: 300; line-height: 0.9; letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      text-shadow: 0 0 30px var(--accent-soft);
      transition: opacity 0.3s;
    }
    body.paused .mini-time { opacity: 0.7; }
    .mini-actions { display: flex; gap: 6px; flex: none; }
    .mini-actions button {
      width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%;
      border: 1px solid var(--line); background: var(--surface); color: var(--muted);
      cursor: pointer; transition: color 0.2s, border-color 0.2s, background 0.2s, transform 0.2s;
    }
    .mini-actions button:hover { color: var(--text); border-color: var(--line-strong); background: var(--surface-2); }
    .mini-actions button:active { transform: scale(0.94); }
    .mini-actions svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .mini-actions .i-pause { display: none; }
    .mini-actions [data-running="1"] .i-pause { display: block; }
    .mini-actions [data-running="1"] .i-play { display: none; }
    .mini-track { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--track); overflow: hidden; }
    .mini-bar {
      position: absolute; inset: 0;
      background: linear-gradient(90deg, var(--accent), var(--accent-2));
      transform-origin: left center;
      box-shadow: 0 0 14px var(--accent);
      transition: transform 0.25s linear;
    }
  `;

  const MINI_HTML = `
    <div class="mini">
      <div class="mini-top">
        <span class="mini-phase" id="miniPhase">Focus</span>
        <span class="mini-dots" id="miniDots"></span>
      </div>
      <div class="mini-main">
        <span class="mini-time" id="miniTime" role="timer" aria-live="off">25:00</span>
        <div class="mini-actions">
          <button type="button" id="miniToggle" aria-label="Start timer" data-running="0">
            <svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none" /></svg>
            <svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14" /><path d="M15 5v14" /></svg>
          </button>
          <button type="button" id="miniSkip" aria-label="Skip to next phase">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4l10 8-10 8V4z" fill="currentColor" stroke="none" /><path d="M18 5v14" /></svg>
          </button>
        </div>
      </div>
      <div class="mini-track"><span class="mini-bar" id="miniBar"></span></div>
    </div>
  `;

  const MINI_VARS = [
    '--accent', '--accent-2', '--accent-soft', '--accent-2-soft',
    '--bg', '--text', '--muted', '--line', '--line-strong',
    '--surface', '--surface-2', '--track', '--dot-off',
  ];

  let mini = null;

  function syncMiniTheme() {
    if (!mini) return;

    const cs = getComputedStyle(el.body);
    const root = mini.win.document.documentElement;

    for (const name of MINI_VARS) {
      root.style.setProperty(name, cs.getPropertyValue(name).trim());
    }
    root.style.setProperty('--font-body', cs.fontFamily);
    root.style.colorScheme = settings.theme === 'paper' || settings.theme === 'sakura' ? 'light' : 'dark';
  }

  function updateMini() {
    if (!mini) return;

    const rem = remainingNow();
    const total = state.total || 1;
    const running = Boolean(state.endAt);
    const refs = mini.refs;

    refs.time.textContent = formatClock(rem);
    refs.bar.style.transform = `scaleX(${clamp(rem / total, 0, 1).toFixed(4)})`;
    refs.phase.textContent = PHASES[state.phase].label;
    mini.win.document.body.classList.toggle('paused', !running);

    if (refs.running !== running) {
      refs.running = running;
      refs.toggle.dataset.running = running ? '1' : '0';
      refs.toggle.setAttribute('aria-label', running ? 'Pause timer' : 'Start timer');
    }

    const dotKey = `${state.phase}:${state.cycle}:${settings.every}`;
    if (refs.dotKey !== dotKey) {
      refs.dotKey = dotKey;
      refs.dots.replaceChildren(...Array.from({ length: settings.every }, (_, i) => {
        const dot = mini.win.document.createElement('i');
        if (i < state.cycle) dot.className = 'on';
        else if (i === state.cycle && state.phase === 'work') dot.className = 'now';
        return dot;
      }));
    }

    if (state.endAt && Date.now() >= state.endAt) complete();
  }

  function closeMini() {
    const current = mini;
    if (!current) return;

    mini = null;
    try { current.win.clearInterval(current.timer); } catch { /* window already gone */ }
    try { current.win.close(); } catch { /* already closed */ }

    el.btnMini.classList.remove('on');
    el.btnMini.setAttribute('aria-pressed', 'false');
    el.btnMini.title = 'Mini timer (P)';
    el.btnMini.setAttribute('aria-label', 'Open mini timer');
  }

  async function openMini() {
    if (mini) {
      try { mini.win.focus(); } catch { /* noop */ }
      return;
    }

    if (!('documentPictureInPicture' in window)) {
      toast('Mini timer needs Chrome or Edge');
      return;
    }

    let win;
    try {
      win = await window.documentPictureInPicture.requestWindow({ width: 300, height: 140 });
    } catch {
      toast('Mini timer was blocked');
      return;
    }

    win.document.head.innerHTML = `<meta charset="utf-8" /><meta name="color-scheme" content="dark" /><style>${MINI_CSS}</style>`;
    win.document.body.innerHTML = MINI_HTML;
    win.document.title = 'Focus Forge';

    const refs = {
      phase: win.document.getElementById('miniPhase'),
      time: win.document.getElementById('miniTime'),
      bar: win.document.getElementById('miniBar'),
      dots: win.document.getElementById('miniDots'),
      toggle: win.document.getElementById('miniToggle'),
      running: null,
      dotKey: '',
    };

    mini = { win, refs, timer: 0 };

    refs.toggle.addEventListener('click', () => {
      toggle();
      updateMini();
    });
    win.document.getElementById('miniSkip').addEventListener('click', () => {
      skip();
      updateMini();
    });
    win.addEventListener('pagehide', closeMini);

    syncMiniTheme();
    updateMini();
    mini.timer = win.setInterval(updateMini, 250);

    el.btnMini.classList.add('on');
    el.btnMini.setAttribute('aria-pressed', 'true');
    el.btnMini.title = 'Close mini timer (P)';
    el.btnMini.setAttribute('aria-label', 'Close mini timer');
    toast('Mini timer on — it stays above other tabs');
  }

  function toggleMini() {
    if (mini) closeMini();
    else openMini();
  }

  let toastTimer = 0;

  function toast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2800);
  }

  /* ---------- canvases ---------- */

  let dustCtx = null;
  let confettiCtx = null;
  const dust = [];
  const pieces = [];
  let confettiActive = false;

  function fitCanvas(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function seedDust() {
    dust.length = 0;
    const count = Math.round(clamp(window.innerWidth / 18, 28, 90));
    for (let i = 0; i < count; i += 1) {
      dust.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 0.6 + Math.random() * 1.9,
        vy: -(0.08 + Math.random() * 0.28),
        vx: (Math.random() - 0.5) * 0.12,
        a: 0.12 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function drawDust(t) {
    if (!dustCtx) return;
    dustCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (reduce.matches) return;

    const fx = themeFx || DUST_FX.ember;
    if (fx.mode === 'none') return;

    const w = window.innerWidth;
    const h = window.innerHeight;

    for (const p of dust) {
      p.x += p.vx * (fx.mode === 'petal' ? 1.7 : 1);
      p.y += p.vy * (fx.fall ? -1 : 1);

      if (fx.fall ? p.y > h + 14 : p.y < -14) {
        p.y = fx.fall ? -14 : h + 14;
        p.x = Math.random() * w;
      }
      if (p.x < -14) p.x = w + 14;
      if (p.x > w + 14) p.x = -14;

      const twinkle = 0.55 + 0.45 * Math.sin(t * 0.0012 + p.phase);
      const alpha = Math.max(0, p.a * fx.alpha * twinkle);
      const color = `rgba(${fx.rgb},${alpha.toFixed(3)})`;

      if (fx.mode === 'dash') {
        dustCtx.fillStyle = color;
        dustCtx.fillRect(p.x, p.y, 1.4, 6 + p.r * 2);
      } else if (fx.mode === 'petal') {
        dustCtx.save();
        dustCtx.translate(p.x, p.y);
        dustCtx.rotate(t * 0.0006 + p.phase);
        dustCtx.beginPath();
        dustCtx.ellipse(0, 0, p.r * 1.7, p.r * 0.8, 0, 0, Math.PI * 2);
        dustCtx.fillStyle = color;
        dustCtx.fill();
        dustCtx.restore();
      } else if (fx.mode === 'star') {
        const glow = 0.6 + 0.4 * Math.sin(t * 0.002 + p.phase);
        dustCtx.beginPath();
        dustCtx.arc(p.x, p.y, p.r * 0.85, 0, Math.PI * 2);
        dustCtx.fillStyle = `rgba(${fx.rgb},${(alpha * glow).toFixed(3)})`;
        dustCtx.fill();
      } else {
        const radius = fx.mode === 'orb' ? p.r * 1.9 : fx.mode === 'ember' ? p.r * 1.25 : p.r;
        dustCtx.beginPath();
        dustCtx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        dustCtx.fillStyle = color;
        dustCtx.fill();
      }
    }
  }

  function confettiPalette() {
    const styles = getComputedStyle(el.body);
    const accent = styles.getPropertyValue('--accent').trim() || '#ff5f52';
    const accent2 = styles.getPropertyValue('--accent-2').trim() || '#ffb45c';

    if (settings.theme === 'paper' || settings.theme === 'sakura') {
      return [accent, accent2, '#1d1a16', '#3f7d5c', '#c94f6d', '#3d5a80'];
    }
    if (settings.theme === 'mono') {
      return ['#ffffff', '#cfcfcf', '#8b8b8b', '#f4f4f4'];
    }
    return [accent, accent2, '#ffffff', '#ffd166', '#63d6ff', '#ff8ad4'];
  }

  function burst() {
    if (reduce.matches) return;
    const rect = el.ringWrap.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const colors = confettiPalette();

    for (let i = 0; i < 150; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 10;
      pieces.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.5,
        w: 4 + Math.random() * 7,
        h: 3 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.35,
        color: colors[(Math.random() * colors.length) | 0],
        life: 1,
        decay: 0.007 + Math.random() * 0.009,
        round: Math.random() < 0.28,
      });
    }

    if (!confettiActive) {
      confettiActive = true;
      requestAnimationFrame(drawConfetti);
    }
  }

  function drawConfetti() {
    if (!confettiCtx) {
      confettiActive = false;
      return;
    }

    confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (let i = pieces.length - 1; i >= 0; i -= 1) {
      const p = pieces[i];
      p.vy += 0.22;
      p.vx *= 0.992;
      p.vy *= 0.992;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= p.decay;

      if (p.life <= 0 || p.y > window.innerHeight + 40) {
        pieces.splice(i, 1);
        continue;
      }

      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.globalAlpha = clamp(p.life, 0, 1);
      confettiCtx.fillStyle = p.color;

      if (p.round) {
        confettiCtx.beginPath();
        confettiCtx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        confettiCtx.fill();
      } else {
        confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }

      confettiCtx.restore();
    }

    if (pieces.length) {
      requestAnimationFrame(drawConfetti);
    } else {
      confettiActive = false;
      confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function onResize() {
    dustCtx = fitCanvas(el.dust);
    confettiCtx = fitCanvas(el.confetti);
    seedDust();
  }

  /* ---------- main loop ---------- */

  function frame(t) {
    const rem = remainingNow();
    const total = state.total;
    const frac = total > 0 ? clamp(rem / total, 0, 1) : 0;

    el.progress.style.strokeDashoffset = String(RING_C * (1 - frac));
    el.head.setAttribute('transform', `rotate(${(frac * 360).toFixed(3)} 160 160)`);

    const secs = Math.ceil(rem / 1000);
    if (secs !== lastShown) {
      lastShown = secs;
      el.time.textContent = formatClock(rem);
      updateTitle(rem);
    }

    if (state.endAt && Date.now() >= state.endAt) complete();

    drawDust(t);
    requestAnimationFrame(frame);
  }

  /* Safety net: rAF pauses in background tabs, this still fires completion. */
  setInterval(() => {
    if (state.endAt && Date.now() >= state.endAt) complete();
    updateMini();
  }, 500);

  /* ---------- wiring ---------- */

  el.primary.addEventListener('click', toggle);
  el.reset.addEventListener('click', resetTimer);
  el.skip.addEventListener('click', skip);

  el.btnFocus.addEventListener('click', () => setFocus(true));
  el.btnExitFocus.addEventListener('click', () => setFocus(false));

  el.btnMini.addEventListener('click', toggleMini);

  el.btnSound.addEventListener('click', () => {
    if (el.soundSheet.classList.contains('open')) closeSounds(true);
    else openSounds();
  });
  el.btnCloseSounds.addEventListener('click', () => closeSounds(true));

  el.soundTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('.sound-tab');
    if (!tab || tab.dataset.cat === soundCat) return;
    soundCat = tab.dataset.cat;
    renderSoundTabs();
    renderSoundList();
    const next = el.soundTabs.querySelector(`.sound-tab[data-cat="${soundCat}"]`);
    if (next) next.focus({ preventScroll: true });
  });

  el.soundList.addEventListener('click', (event) => {
    const row = event.target.closest('.sound-row');
    if (!row) return;
    const id = row.dataset.track;
    toggleMusic(id);
    const next = el.soundList.querySelector(`.sound-row[data-track="${id}"]`);
    if (next) next.focus({ preventScroll: true });
  });

  el.soundVol.addEventListener('input', () => {
    const pct = clamp(Number(el.soundVol.value) || 0, 0, 100);
    settings.musicVol = pct / 100;
    el.soundVolLabel.textContent = `${Math.round(pct)}%`;
    applyMusicVolume();
  });
  el.soundVol.addEventListener('change', save);

  el.btnSettings.addEventListener('click', openDrawer);
  el.btnCloseSettings.addEventListener('click', () => closeDrawer(true));
  el.btnApply.addEventListener('click', () => closeDrawer(true));
  el.scrim.addEventListener('click', () => {
    if (el.soundSheet.classList.contains('open')) closeSounds(true);
    else closeDrawer(true);
  });

  el.drawer.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step]');
    if (!button) return;
    const input = button.parentElement.querySelector('input');
    if (!input) return;
    const step = Number(button.dataset.step);
    const lo = Number(input.min);
    const hi = Number(input.max);
    input.value = clamp((Number(input.value) || lo) + step, lo, hi);
  });

  el.themeGrid.addEventListener('click', (event) => {
    const card = event.target.closest('.theme-card');
    if (!card) return;
    const next = card.dataset.theme;
    if (!next || next === settings.theme) return;
    settings.theme = next;
    applyTheme(true);
  });

  el.themeGrid.addEventListener('keydown', (event) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(event.key)) return;

    const cards = [...el.themeGrid.querySelectorAll('.theme-card')];
    const index = cards.indexOf(document.activeElement);
    if (index < 0) return;

    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % cards.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + cards.length) % cards.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = cards.length - 1;

    cards[next].focus();
    cards[next].click();
  });

  for (const input of [el.setWork, el.setShort, el.setLong, el.setEvery]) {
    input.addEventListener('change', () => {
      const lo = Number(input.min);
      const hi = Number(input.max);
      input.value = clamp(Math.round(Number(input.value) || lo), lo, hi);
    });
  }

  el.setNotify.addEventListener('change', async () => {
    if (!el.setNotify.checked) return;
    const granted = await askNotify();
    if (!granted) el.setNotify.checked = false;
  });

  el.btnResetStats.addEventListener('click', () => {
    if (!window.confirm("Reset today's session count and focus time?")) return;
    state.today = { date: todayKey(), count: 0, ms: 0 };
    renderToday();
    save();
    toast("Today's stats cleared");
  });

  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === 'Escape') {
      if (el.soundSheet.classList.contains('open')) closeSounds(true);
      else if (el.drawer.classList.contains('open')) closeDrawer(true);
      else if (el.body.classList.contains('focus')) setFocus(false);
      return;
    }

    if (el.soundSheet.classList.contains('open')) {
      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        closeSounds(true);
      }
      return;
    }

    if (el.drawer.classList.contains('open')) return;

    const tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    switch (event.key) {
      case ' ':
      case 'Spacebar':
        event.preventDefault();
        toggle();
        break;
      case 'r':
      case 'R':
        resetTimer();
        break;
      case 's':
      case 'S':
        skip();
        break;
      case 'f':
      case 'F':
        setFocus(!el.body.classList.contains('focus'));
        break;
      case 'p':
      case 'P':
        toggleMini();
        break;
      case 'm':
      case 'M':
        openSounds();
        break;
      default:
        break;
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (state.endAt) requestWakeLock();
      lastShown = -1;
    } else if (state.endAt) {
      save();
    }
  });

  window.addEventListener('pagehide', save);
  window.addEventListener('pagehide', closeMini);

  /* ---------- install / service worker ---------- */

  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    el.btnInstall.hidden = false;
  });

  el.btnInstall.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } catch {
      /* user dismissed */
    }
    deferredPrompt = null;
    el.btnInstall.hidden = true;
  });

  window.addEventListener('appinstalled', () => {
    el.btnInstall.hidden = true;
    toast('Installed — open Focus Forge from your desktop');
  });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  /* ---------- boot ---------- */

  onResize();
  window.addEventListener('resize', onResize);

  el.body.dataset.theme = settings.theme;
  themeFx = DUST_FX[settings.theme] || DUST_FX.ember;
  el.progress.style.strokeDasharray = String(RING_C);

  const storedVol = Number(settings.musicVol);
  settings.musicVol = Number.isFinite(storedVol) ? clamp(storedVol, 0, 1) : DEFAULTS.musicVol;
  if (!TRACKS.some((track) => track.id === settings.music)) settings.music = DEFAULTS.music;
  settings.musicOn = false;

  renderThemeGrid();
  renderPhase();
  sync();
  renderSoundState();
  save();

  if (expiredOnLoad) {
    complete({ silent: true, autoStart: false });
    toast('A session finished while you were away');
  }

  requestAnimationFrame(frame);
})();
