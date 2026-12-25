// Demo backend, used when the interface is opened in a plain browser instead of the
// desktop app. Nothing here talks to Claude or to any platform: generation plays back a
// sample, exports count frames without writing a file, and connections stay disconnected.
// Data lives in memory and is gone on reload.

import { XV } from '../samples/xv/data.js';
import { SAMPLES } from '../samples/index.js';

const here = (p) => new URL(p, import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const listeners = {};
const emit = (event, payload) => (listeners[event] || []).forEach((fn) => fn(payload));

const BUILTIN = [
  ['studio-runtime', 'core', 'Studio runtime'], ['style-kinetic-type', 'style', 'Kinetic type'], ['style-explainer', 'style', 'Explainer'],
  ['style-story-captions', 'style', 'Story captions'], ['style-countdown-list', 'style', 'Countdown list'], ['style-stat-reveal', 'style', 'Stat reveal'],
  ['style-quote-minimal', 'style', 'Quote minimal'], ['style-news-flash', 'style', 'News flash'], ['style-paper-cutout', 'style', 'Paper cutout'],
  ['style-photo-story', 'style', 'Photo story'], ['style-chat-story', 'style', 'Chat story'], ['style-quiz-challenge', 'style', 'Quiz challenge'],
  ['style-versus', 'style', 'Versus'], ['style-timeline', 'style', 'Timeline'], ['style-how-to-steps', 'style', 'Step by step'],
  ['style-whiteboard', 'style', 'Whiteboard'], ['style-code-terminal', 'style', 'Code terminal'], ['style-product-promo', 'style', 'Product promo'],
  ['style-ranking-bars', 'style', 'Ranking bars'], ['style-myth-or-fact', 'style', 'Myth or fact'], ['style-podcast-clip', 'style', 'Podcast clip'],
  ['style-map-journey', 'style', 'Map journey'], ['style-before-after', 'style', 'Before and after'], ['style-flashcards', 'style', 'Flashcards'], ['style-comic-panels', 'style', 'Comic panels'],
  ['style-cartoon-story', 'style', 'Cartoon story'], ['style-stick-figure', 'style', 'Stick figure'], ['style-clay-story', 'style', 'Clay story'],
  ['style-blocky-world', 'style', 'Blocky world'], ['style-pixel-arcade', 'style', 'Pixel arcade'], ['style-satisfying-loop', 'style', 'Satisfying loop'], ['style-avatar-story', 'style', 'Blocky avatar story'],
  ['craft-short-script', 'script', 'Short script craft'], ['craft-post-details', 'social', 'Post details craft'],
];

const scriptFor = (style) => structuredClone((SAMPLES[style] || SAMPLES['style-explainer']).script);

const DETAILS = {
  youtube: {
    title: 'Why does a minute have 60 seconds?',
    description: 'Our clocks still run on base 60, a counting system from ancient Babylon.\nSixty divides evenly twelve ways, which made it perfect for splitting time.\n\n#Shorts #history #math #time',
    tags: ['why 60 seconds in a minute', 'base 60', 'babylonian numbers', 'history of time', 'sexagesimal', 'history of clocks', 'math history', 'explainer'],
  },
  tiktok: { caption: 'Your clock is still doing Babylonian maths. Which other everyday thing is older than it looks?\n#history #math #learnontiktok #time' },
  instagram: { caption: 'Every minute you live is counted in base 60, a system from ancient Babylon.\n\nSixty splits evenly twelve ways. Ten only manages four.\n\n#history #mathfacts #time #babylon #explainer #didyouknow' },
};

const state = {
  settings: { keys: [], active_key: null, default_model: null, ffmpeg_path: null, output_dir: null, fallback_model: 'claude-sonnet-5-6', azure_region: '' },
  disabled: new Set(),
  removed: new Set(),
  voiceKeys: new Set(),
  userSkills: [],
  projects: new Map(),
  scenes: new Map(),
  renders: new Map(),
  assets: new Map(), // project id -> Map(name -> Uint8Array)
  connections: {
    youtube: { client_id: '', has_secret: false, redirect_port: 53682, account: null },
    tiktok: { client_id: '', has_secret: false, redirect_port: 53683, account: null },
    instagram: { client_id: '', has_secret: false, redirect_port: 53684, account: null },
  },
};

let catalog = null;
let sample = '';
const now = () => Math.floor(Date.now() / 1000);

/** Stand-in for a voice in the demo: one soft tone per word, as 16 kHz WAV. */
function demoSpeech(text, voiceId = '', pace = 1) {
  const rate = 16000;
  const words = String(text).split(/\s+/).filter(Boolean);
  const per = 0.3 / (pace || 1);
  const n = Math.round(Math.max(1, words.length) * per * rate);
  const out = new Uint8Array(44 + n * 2);
  const view = new DataView(out.buffer);
  const tag = (at, str) => [...str].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); tag(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, 'data'); view.setUint32(40, n * 2, true);
  const low = /a$|zira|heera|kalpana|rachel|swara|neerja|ava|elvira|helena|hortense/i.test(voiceId) ? 230 : 140;
  for (let i = 0; i < n; i++) {
    const word = Math.floor(i / (per * rate));
    const k = (i % (per * rate)) / (per * rate);
    const pitch = low + ((words[word] || 'a').length % 5) * 14;
    const shape = Math.sin(Math.PI * Math.min(1, k / 0.8)) * (k < 0.8 ? 1 : 0);
    view.setInt16(44 + i * 2, Math.sin((i / rate) * pitch * 2 * Math.PI) * shape * 7000, true);
  }
  return out;
}
const id = (p) => `${p}_${Math.random().toString(16).slice(2, 12).padEnd(10, '0')}`;

async function text(url) {
  try {
    const r = await fetch(here(url));
    return r.ok ? await r.text() : '';
  } catch (_) {
    return '';
  }
}

function frontmatter(md, key) {
  const m = md.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
  return m ? m[1].trim() : '';
}

async function builtinSkills() {
  if (builtinSkills.cache) return builtinSkills.cache;
  const out = [];
  for (const [sid, kind, title] of BUILTIN) {
    const md = await text(`../../skills/${sid}/SKILL.md`);
    out.push({
      id: sid, name: sid, title, kind, source: { type: 'builtin' }, license: 'MIT', enabled: true, files: ['SKILL.md'], chars: md.length || 4000, needs: [], native: true,
      description: frontmatter(md, 'description') || 'Built-in skill (open the desktop app or serve the repository root to read it here).',
      _md: md,
    });
  }
  builtinSkills.cache = out;
  return out;
}

async function allSkills(withRemoved = false) {
  // In the demo the collection is a dozen of its styles, enough to show how they are listed.
  const pack = state.pack ? XV.filter((d, i, all) => all.findIndex((x) => x.station === d.station) === i || i % 17 === 0).map((d) => ({
    id: `xv-${d.id}`, name: `xv-${d.id}`, title: d.title, description: `${d.group} - ${d.tagline}`,
    kind: 'style', source: 'local', native: false, needs: [], files: 1, engine: null,
  })) : [];
  const list = [...(await builtinSkills()), ...state.userSkills, ...pack].filter((s) => withRemoved || !state.removed.has(s.id));
  return list.map((s) => ({ ...s, _md: undefined, enabled: s.kind === 'core' || !state.disabled.has(s.id) }));
}

async function loadCatalog() {
  if (!catalog) {
    try {
      catalog = JSON.parse(await text('../../catalog/skills-catalog.json'));
    } catch (_) {
      catalog = { generated: '', sources: [], skills: [] };
    }
  }
  return catalog;
}

function summary(p) {
  return { id: p.id, name: p.name, updated_at: p.updated_at, style: p.style, topic: p.brief.topic, has_script: !!(p.script && p.script.beats.length), has_scene: state.scenes.has(p.id), renders: p.renders.length, posts: p.posts.length };
}

function newProject(name, brief, style) {
  const p = {
    id: id('prj'), name: name || 'Untitled short', created_at: now(), updated_at: now(),
    brief: { topic: '', audience: '', tone: '', language: 'English', duration: 30, notes: '', ...(brief || {}) },
    style: style || null, skills: [], model: null, script: null, details: null, audio: [], renders: [], posts: [],
  };
  state.projects.set(p.id, p);
  return p;
}

async function stream(job, textToSend, ms = 900) {
  const step = Math.max(24, Math.ceil(textToSend.length / 40));
  for (let i = 0; i < textToSend.length; i += step) {
    emit('gen:delta', { job, text: textToSend.slice(i, i + step) });
    await sleep(ms / 40);
  }
}

export async function boot() {
  sample = await text('../samples/style-explainer.js');
  const demo = newProject('Why a minute has 60 seconds (sample)', { topic: 'Why a minute has 60 seconds and an hour has 60 minutes', audience: 'Curious people who like quick history', tone: 'Clear, a little playful', duration: 18 }, 'style-explainer');
  demo.script = scriptFor('style-explainer');
  demo.skills = ['craft-short-script'];
  if (sample) state.scenes.set(demo.id, sample);
  const second = newProject('Three kitchen myths', { topic: 'Three kitchen myths that waste your time', tone: 'Punchy', duration: 30 }, 'style-countdown-list');
  second.updated_at = now() - 86400 * 2;
  return { token: 'demo', version: 'demo', data_dir: '(demo, nothing is saved)', platform: 'browser' };
}

export function listen(event, cb) {
  (listeners[event] ||= []).push(cb);
  return () => { listeners[event] = listeners[event].filter((f) => f !== cb); };
}

const kindOf = (name) => (/\.(png|jpe?g|webp|gif)$/i.test(name) ? 'image' : /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(name) ? 'audio' : 'other');
const assetList = (pid) => [...(state.assets.get(pid) || new Map()).entries()].map(([name, bytes]) => ({ name, bytes: bytes.byteLength, kind: kindOf(name) })).sort((a, b) => a.name.localeCompare(b.name));

export async function callRaw(cmd, bytes, headers) {
  if (cmd === 'add_asset') {
    const pid = headers['x-rw-project'], name = headers['x-rw-name'];
    if (!state.assets.has(pid)) state.assets.set(pid, new Map());
    state.assets.get(pid).set(name, bytes);
    return { name, bytes: bytes.byteLength, kind: kindOf(name) };
  }
  if (cmd !== 'render_frame') throw new Error(`demo: unknown command ${cmd}`);
  const r = state.renders.get(headers['x-rw-job']);
  if (!r) throw new Error('not found: export');
  r.frames += 1;
  r.bytes += bytes.byteLength;
  return r.frames;
}

const DEMO = 'This is the browser demo. Open the desktop app to do this for real.';

export async function call(cmd, a = {}) {
  await sleep(40);
  switch (cmd) {
    case 'get_settings': return structuredClone(state.settings);
    case 'save_prefs': Object.assign(state.settings, { default_model: a.defaultModel || null, ffmpeg_path: a.ffmpegPath || null, output_dir: a.outputDir || null }); return null;
    case 'add_key': {
      if (!a.key || a.key.trim().length < 20) throw new Error('That does not look like a Claude API key.');
      const hint = a.key.trim().slice(-4);
      const k = { id: id('key'), label: a.label || `Key ending ${hint}`, hint, created_at: now() };
      state.settings.keys.push(k);
      state.settings.active_key ||= k.id;
      return k;
    }
    case 'remove_key': state.settings.keys = state.settings.keys.filter((k) => k.id !== a.id); if (state.settings.active_key === a.id) state.settings.active_key = state.settings.keys[0]?.id || null; return null;
    case 'set_active_key': state.settings.active_key = a.id; return null;
    case 'list_models': return [
      { id: 'claude-fable-5-2', display_name: 'Claude Fable 5.2', created_at: '2026-11-01' }, { id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6', created_at: '2026-10-01' },
      { id: 'claude-sonnet-5-6', display_name: 'Claude Sonnet 5.6', created_at: '2026-10-01' }, { id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5', created_at: '2026-08-01' },
    ];
    case 'pick_folder': throw new Error(DEMO);

    case 'list_skills': return allSkills();
    case 'read_skill': {
      const s = (await builtinSkills()).find((x) => x.id === a.id) || state.userSkills.find((x) => x.id === a.id);
      return (s && s._md) || '(The skill text is available in the desktop app.)';
    }
    case 'set_skill_enabled': a.enabled ? state.disabled.delete(a.id) : state.disabled.add(a.id); return null;
    case 'remove_skill': if (BUILTIN.some((b) => b[0] === a.id)) state.removed.add(a.id); state.userSkills = state.userSkills.filter((s) => s.id !== a.id); return null;
    case 'pick_skills': {
      // The demo has no file picker: it pretends two skills were chosen, one of them with a taken name.
      const from = a.from === 'folder' ? 'my-skills' : 'blocky-3d-story-video.skill';
      const blocky = state.userSkills.find((x) => x.name === 'blocky-3d-story-video');
      state.picked = [
        { key: 0, name: 'blocky-3d-story-video', title: 'Blocky 3d story video', description: 'Narrated, captioned story shorts with blocky toy avatars in a 3D world.', from, existing: blocky ? { id: blocky.id, title: blocky.title, builtin: false } : null, suggestion: 'Blocky 3d story video 2' },
        { key: 1, name: 'style-explainer', title: 'Style explainer', description: 'My own take on the explainer look.', from, existing: { id: 'style-explainer', title: 'Explainer', builtin: true }, suggestion: 'Style explainer 2' },
      ];
      return { token: 'demo', items: structuredClone(state.picked) };
    }
    case 'import_picked_skills': {
      await sleep(300);
      const added = [];
      for (const item of state.picked || []) {
        const choice = a.choices.find((c) => c.key === item.key) || { action: 'add' };
        if (choice.action === 'skip') continue;
        const title = choice.action === 'rename' ? (choice.name || item.suggestion).trim() : item.title;
        const sid = choice.action === 'replace' ? item.existing.id : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const info = { id: sid, name: item.name, title, description: item.description, kind: 'knowledge', source: { type: 'local' }, license: null, enabled: true, files: ['SKILL.md', 'references/script-rules.md'], chars: 14000, needs: item.key === 0 ? ['node', 'python'] : [], native: false, _md: `# ${title}\n\n${item.description}` };
        state.userSkills = state.userSkills.filter((x) => x.id !== sid).concat(info);
        added.push(info);
      }
      state.picked = null;
      return added;
    }
    case 'removed_skills': return (await allSkills(true)).filter((x) => state.removed.has(x.id));
    case 'restore_builtin_skills': { const n = state.removed.size; state.removed.clear(); return n; }
    case 'collection_status': return { total: 133, installed: state.pack ? 133 : 0 };
    case 'collection_add': state.pack = true; return { total: 133, installed: 133 };
    case 'collection_remove': { const n = state.pack ? 133 : 0; state.pack = false; return n; }
    case 'catalog_info': { const c = await loadCatalog(); return { generated: c.generated, total: c.skills.length, sources: c.sources }; }
    case 'catalog_search': {
      const c = await loadCatalog();
      const q = a.query || {};
      const words = (q.text || '').toLowerCase().split(/\s+/).filter(Boolean);
      const kind = (repo) => (c.sources.find((s) => s.repo === repo) || {}).kind || 'creator';
      const hits = c.skills.filter((s) => (!q.featured || s.featured) && (!q.category || s.category === q.category)
        && (!q.kinds || !q.kinds.length || q.kinds.includes(kind(s.repo))) && (!q.repo || q.repo === s.repo)
        && words.every((w) => `${s.name} ${s.description} ${s.repo}`.toLowerCase().includes(w)));
      const score = (s) => words.filter((w) => s.name.toLowerCase().includes(w)).length * 10 + (s.featured ? 5 : 0) + (kind(s.repo) === 'official' ? 2 : kind(s.repo) === 'creator' ? 1 : 0);
      hits.sort((x, y) => score(y) - score(x));
      return { total: hits.length, items: hits.slice(q.offset || 0, (q.offset || 0) + (q.limit || 60)) };
    }
    case 'github_scan': {
      await sleep(600);
      const c = await loadCatalog();
      const repo = String(a.spec).replace(/^https?:\/\/github\.com\//, '').split('/').slice(0, 2).join('/');
      const skills = c.skills.filter((s) => s.repo.toLowerCase() === repo.toLowerCase()).map((s) => ({ path: s.path, name: s.name, description: s.description, license: s.license, files: s.files, bytes: 0 }));
      if (!skills.length) throw new Error(`The browser demo can only list repositories that are in the catalog. ${DEMO}`);
      return { repo, reference: null, path: '', skills };
    }
    case 'github_install': {
      await sleep(500);
      const c = await loadCatalog();
      const added = [];
      for (const path of a.paths) {
        const s = c.skills.find((x) => x.repo === a.repo && x.path === path);
        if (!s) continue;
        const sid = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const kind = { script: 'script', design: 'design', social: 'social' }[s.category] || 'knowledge';
        const info = { id: sid, name: s.name, title: s.name, description: s.description, kind, source: { type: 'github', repo: a.repo, path, ref: 'HEAD' }, license: s.license, enabled: true, files: ['SKILL.md'], chars: 6000, needs: s.needs.filter((n) => n !== 'browser'), native: false };
        state.userSkills = state.userSkills.filter((x) => x.id !== sid).concat(info);
        added.push(info);
      }
      return added;
    }

    case 'list_projects': return [...state.projects.values()].map(summary).sort((x, y) => y.updated_at - x.updated_at);
    case 'create_project': return structuredClone(newProject(a.name, a.brief, a.style));
    case 'get_project': {
      const p = state.projects.get(a.id);
      if (!p) throw new Error('not found: project');
      return { project: structuredClone(p), scene: state.scenes.get(a.id) || null, assets: assetList(a.id) };
    }
    case 'save_project': {
      const p = state.projects.get(a.project.id);
      const voice = p.voice ? { ...p.voice, volume: a.project.voice ? a.project.voice.volume : p.voice.volume } : null;
      Object.assign(p, { ...a.project, voice, renders: p.renders, posts: p.posts, updated_at: now() });
      return structuredClone(p);
    }
    case 'delete_project': state.projects.delete(a.id); state.scenes.delete(a.id); state.assets.delete(a.id); return null;
    case 'save_scene': state.scenes.set(a.id, a.code); return null;
    case 'undo_scene': throw new Error('There is no earlier version of this scene.');
    case 'import_assets': throw new Error(DEMO);
    case 'read_asset': {
      const bytes = (state.assets.get(a.id) || new Map()).get(a.name);
      if (!bytes) throw new Error('not found: asset');
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }
    case 'remove_asset': (state.assets.get(a.id) || new Map()).delete(a.name); return assetList(a.id);

    case 'generate': {
      const p = state.projects.get(a.projectId);
      const usage = { model: p.model || state.settings.default_model || 'claude-sonnet-5-6', input_tokens: 5120, output_tokens: 1480, cache_read_tokens: 0 };
      if (a.stage === 'script') {
        const script = scriptFor(p.style);
        await stream(a.job, JSON.stringify(script, null, 1));
        p.script = script;
        if (p.name === 'Untitled short') p.name = script.title;
        return { script: p.script, usage };
      }
      if (a.stage === 'details') {
        await stream(a.job, JSON.stringify(DETAILS, null, 1), 600);
        p.details = structuredClone(DETAILS);
        return { details: p.details, usage };
      }
      // The demo "builds" a scene by handing back the sample of the chosen style.
      const code = (await text(`../samples/${p.style}.js`)) || sample;
      await stream(a.job, code.slice(0, 2600), 1400);
      state.scenes.set(p.id, code);
      return { scene: code, usage };
    }
    case 'cancel': return null;

    case 'voice_services': return {
      services: [
        { id: 'system', name: 'Voices on this computer', ready: true, needs_key: false, has_key: false, note: '' },
        { id: 'elevenlabs', name: 'ElevenLabs', ready: state.voiceKeys.has('elevenlabs'), needs_key: true, has_key: state.voiceKeys.has('elevenlabs'), note: 'Add your ElevenLabs key under Settings → Voice services.' },
        { id: 'azure', name: 'Azure Speech', ready: state.voiceKeys.has('azure') && !!state.settings.azure_region, needs_key: true, has_key: state.voiceKeys.has('azure'), note: state.voiceKeys.has('azure') ? 'Add the region of your Azure Speech resource under Settings → Voice services.' : 'Add your Azure Speech key under Settings → Voice services.' },
      ],
      azure_region: state.settings.azure_region || '',
      more_voices: 'In the desktop app this lists the voices installed on your computer.',
    };
    case 'save_voice_service':
      if (a.key === '') state.voiceKeys.delete(a.provider); else if (a.key) state.voiceKeys.add(a.provider);
      if (a.provider === 'azure' && a.region !== null && a.region !== undefined) state.settings.azure_region = a.region.trim().toLowerCase();
      return null;
    case 'list_voices': {
      await sleep(250);
      const v = (id, name, languages, gender, note, extra = {}) => ({ id, name, provider: a.provider, languages, gender, note, samples: {}, multilingual: false, ...extra });
      if (a.provider === 'elevenlabs') return [
        v('el-1', 'Rachel', ['en-US', 'hi-IN'], 'female', 'american, narrative story', { multilingual: true }),
        v('el-2', 'George', ['en-GB'], 'male', 'british, warm', { multilingual: true }),
        v('el-3', 'Aarav', ['hi'], 'male', 'standard', { multilingual: true }),
      ];
      if (a.provider === 'azure') return [
        v('hi-IN-SwaraNeural', 'Swara (स्वरा)', ['hi-IN'], 'female', 'Neural, 3 styles'), v('hi-IN-MadhurNeural', 'Madhur (मधुर)', ['hi-IN'], 'male', 'Neural'),
        v('en-IN-NeerjaNeural', 'Neerja', ['en-IN'], 'female', 'Neural'), v('en-US-AvaMultilingualNeural', 'Ava Multilingual', ['en-US', 'hi-IN', 'es-ES', 'fr-FR'], 'female', 'Neural', { multilingual: true }),
        v('es-ES-ElviraNeural', 'Elvira', ['es-ES'], 'female', 'Neural'),
      ];
      return [
        v('demo-david', 'David', ['en-US'], 'male', 'On this computer'), v('demo-zira', 'Zira', ['en-US'], 'female', 'On this computer'),
        v('demo-ravi', 'Ravi', ['en-IN'], 'male', 'On this computer'), v('demo-heera', 'Heera', ['en-IN'], 'female', 'On this computer'),
        v('demo-hemant', 'Hemant', ['hi-IN'], 'male', 'On this computer'), v('demo-kalpana', 'Kalpana', ['hi-IN'], 'female', 'On this computer'),
        v('demo-helena', 'Helena', ['es-ES'], 'female', 'On this computer'), v('demo-hortense', 'Hortense', ['fr-FR'], 'female', 'On this computer'),
      ];
    }
    case 'voice_sample': await sleep(200); return demoSpeech(a.text || 'sample', a.voiceId).buffer;
    case 'voice_generate': {
      const p = state.projects.get(a.projectId);
      if (!p.script) throw new Error('Write the script first. The voice-over speaks its Voice lines.');
      const store = state.assets.get(p.id) || state.assets.set(p.id, new Map()).get(p.id);
      for (const name of [...store.keys()]) if (/^voice-\d+\.wav$/.test(name)) store.delete(name);
      const lines = p.script.beats.map((b, i) => [i, (b.voice || '').trim()]).filter((l) => l[1]);
      const clips = [];
      let changed = false;
      for (const [n, [beat, text]] of lines.entries()) {
        emit('voice:progress', { job: a.job, done: n, total: lines.length });
        await sleep(160);
        const wav = demoSpeech(text, a.request.voice_id, a.request.pace);
        const seconds = (wav.byteLength - 44) / 2 / 16000;
        const file = `voice-${String(beat + 1).padStart(2, '0')}.wav`;
        store.set(file, wav);
        clips.push({ beat, file, start: 0, seconds, text });
        const b = p.script.beats[beat];
        const need = Math.ceil((0.05 + seconds + 0.25) * 10) / 10;
        if (b.end - b.start + 0.005 < need) { b.end = b.start + need; changed = true; }
      }
      let t = 0;
      for (const b of p.script.beats) { const len = b.end - b.start; b.start = Math.round(t * 100) / 100; t += len; b.end = Math.round(t * 100) / 100; }
      for (const c of clips) c.start = p.script.beats[c.beat].start + 0.05;
      emit('voice:progress', { job: a.job, done: lines.length, total: lines.length });
      p.voice = { provider: a.request.provider, voice_id: a.request.voice_id, voice_name: a.request.voice_name, language: a.request.language, pace: a.request.pace, volume: a.request.volume, clips };
      return { project: structuredClone(p), timing_changed: changed, seconds: clips.reduce((sum, c) => sum + c.seconds, 0) };
    }
    case 'voice_clear': {
      const p = state.projects.get(a.projectId);
      p.voice = null;
      const store = state.assets.get(p.id) || new Map();
      for (const name of [...store.keys()]) if (/^voice-\d+\.wav$/.test(name)) store.delete(name);
      return structuredClone(p);
    }

    case 'ffmpeg_status': return { path: '(demo)', version: 'demo' };
    case 'render_start': {
      const job = id('render');
      state.renders.set(job, { frames: 0, bytes: 0, project: a.projectId, ...a });
      return { job, output: '(demo: no file is written)', frames: Math.round(a.duration * a.fps) };
    }
    case 'render_finish': {
      const r = state.renders.get(a.job);
      state.renders.delete(a.job);
      const rec = { file: `(demo) ${r.frames} frames rendered, no file written`, created_at: now(), width: r.width, height: r.height, fps: r.fps, duration: r.duration, bytes: r.bytes };
      state.projects.get(r.project).renders.unshift(rec);
      return rec;
    }
    case 'render_cancel': state.renders.delete(a.job); return null;
    case 'reveal': throw new Error(DEMO);
    case 'open_url': window.open(a.url, '_blank', 'noopener'); return null;

    case 'connections': return ['youtube', 'tiktok', 'instagram'].map((p) => {
      const c = state.connections[p];
      const host = p === 'instagram' ? 'localhost' : '127.0.0.1';
      return { platform: p, label: { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }[p], ...c, redirect_uri: `http://${host}:${c.redirect_port}/callback${p === 'tiktok' ? '/' : ''}`, token_expires_at: null };
    });
    case 'save_connection': {
      const c = state.connections[a.platform];
      c.client_id = a.clientId || '';
      if (a.clientSecret) c.has_secret = true;
      if (a.redirectPort) c.redirect_port = a.redirectPort;
      return null;
    }
    case 'connect': throw new Error(DEMO);
    case 'disconnect': state.connections[a.platform].account = null; return null;
    case 'tiktok_creator': throw new Error(DEMO);
    case 'publish': throw new Error(DEMO);
    default: throw new Error(`demo: unknown command ${cmd}`);
  }
}
