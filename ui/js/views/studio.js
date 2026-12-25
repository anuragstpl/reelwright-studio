// The Studio: page (brief and script) on the left, stage (preview) in the middle,
// desk (scene, sound, export, publish) on the right.

import { call, callRaw, listen, openUrl } from '../api.js';
import { h, icon, swap, clear, toast, fail, errText, debounce, fmtTime, fmtBytes, fmtAgo, jobId, openMenu, confirmDialog } from '../dom.js';
import { Player, loadBitmaps } from '../player.js';
import { posterUrl } from '../../samples/index.js';
import { baseOf, languageCode, languageName, sampleLine } from '../lang.js';

const ROLES = ['hook', 'setup', 'point', 'turn', 'payoff', 'cta'];
const LENGTHS = [15, 20, 30, 45, 60, 90];
const PLATFORMS = ['youtube', 'tiktok', 'instagram'];
const PRIVACY_WORDS = { PUBLIC_TO_EVERYONE: 'Everyone', MUTUAL_FOLLOW_FRIENDS: 'Friends', FOLLOWER_OF_CREATOR: 'Followers', SELF_ONLY: 'Only me' };

export async function studioView(root, app) {
  const id = app.projectId;
  const [bundle, skills, settings, connections] = await Promise.all([
    call('get_project', { id }), call('list_skills'), call('get_settings'), call('connections'),
  ]);
  let { project, scene, assets } = bundle;
  const skillById = Object.fromEntries(skills.map((s) => [s.id, s]));
  const styles = skills.filter((s) => s.kind === 'style' && s.enabled);
  const extras = skills.filter((s) => s.kind !== 'style' && s.kind !== 'core' && s.enabled);

  const st = {
    tab: 'scene', busy: null, job: null, stream: '', usage: null,
    time: 0, playing: false, loop: true, guides: false,
    meta: null, sceneError: null, checked: null, scriptChanged: false, showCode: false,
    exportProgress: null, exportCancel: false, ffmpeg: undefined,
    pub: { open: 'youtube', video: null, progress: {}, results: {}, tiktok: null, forms: {} },
    models: null, alive: true,
    // Voice-over: the service, language and voice being chosen, and what has been loaded.
    voice: { services: null, more: '', provider: null, language: null, voiceId: null, pace: 1, voices: {}, loading: false, error: null, progress: null, playing: null, rev: 0 },
  };
  let player = null;
  const audio = new Map();
  const offs = [];

  // ------------------------------------------------------------------ saving
  const persist = debounce(async () => {
    try { await call('save_project', { project }); } catch (e) { fail(e); }
  }, 600);
  const touch = () => persist();

  // ------------------------------------------------------------------ skeleton
  const el = {
    bar: h('div', { class: 'sbar' }),
    page: h('section', { class: 'page', 'aria-label': 'Brief and script' }),
    box: h('div', { class: 'framebox' }),
    rail: h('div', { class: 'beatrail', title: 'Beats. Click to jump.' }),
    transport: h('div', { class: 'transport' }),
    msg: h('div', { class: 'stagemsg', hidden: true }),
    tabs: h('div', { class: 'tabs', role: 'tablist' }),
    panel: h('div', { class: 'panel', role: 'tabpanel' }),
  };
  swap(root, h('div', { class: 'studio' },
    el.bar, el.page,
    h('section', { class: 'stagecol', 'aria-label': 'Preview' }, h('div', { class: 'stagearea' }, el.rail, el.box), el.transport, el.msg),
    h('section', { class: 'desk', 'aria-label': 'Production' }, el.tabs, el.panel)));

  // ------------------------------------------------------------------ top bar
  function drawBar() {
    const title = h('input', { class: 'title', value: project.name, 'aria-label': 'Name of this short', spellcheck: 'false', onInput: (e) => { project.name = e.target.value; touch(); } });
    const style = skillById[project.style];
    const stylePick = h('button', { class: 'pick', onClick: (e) => styleMenu(e.currentTarget) }, h('span', null, 'Style'), h('b', null, style ? style.title : 'Choose'), icon('down'));
    const chosen = project.skills.filter((s) => skillById[s] && skillById[s].enabled && skillById[s].kind !== 'style');
    const skillPick = h('button', { class: 'pick', onClick: (e) => skillsMenu(e.currentTarget) }, h('span', null, 'Skills'), h('b', null, chosen.length ? `${chosen.length} added` : 'None added'), icon('down'));
    const modelName = project.model || settings.default_model || settings.fallback_model;
    const modelPick = h('button', { class: 'pick', onClick: (e) => modelMenu(e.currentTarget) }, h('span', null, 'Model'), h('b', null, prettyModel(modelName)), icon('down'));
    swap(el.bar, title, stylePick, skillPick, modelPick,
      h('div', { class: 'right' }, st.usage ? `Last run used ${st.usage.input_tokens.toLocaleString()} tokens in, ${st.usage.output_tokens.toLocaleString()} out` : null));
  }
  const prettyModel = (m) => String(m).replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/-(\d+)$/, ' $1').replace(/^\w/, (c) => c.toUpperCase());

  function styleMenu(anchor) {
    openMenu(anchor, (close) => [
      h('div', { class: 'mh' }, 'The style skill decides how the scene looks and moves.'),
      styles.map((s) => h('button', { class: 'mi pic', onClick: () => { project.style = s.id; touch(); st.scriptChanged = !!scene; close(); drawBar(); drawPanel(); } },
        project.style === s.id ? icon('check', 'tick') : h('span'),
        h('span', { class: 'mini' }, posterUrl(s.id) ? h('img', { src: posterUrl(s.id), alt: '', loading: 'lazy', onError: (e) => e.target.remove() }) : null),
        h('b', null, s.title), h('small', null, s.description))),
      h('div', { class: 'mf' }, 'Changing the style affects the next script and scene you build.'),
    ]);
  }
  function skillsMenu(anchor) {
    openMenu(anchor, (close) => [
      h('div', { class: 'mh' }, 'Extra skills Claude reads for this short.'),
      extras.length ? extras.map((s) => {
        const on = () => project.skills.includes(s.id);
        const tick = h('span');
        const paint = () => swap(tick, on() ? icon('check', 'tick') : null);
        paint();
        return h('button', { class: 'mi', onClick: () => { project.skills = on() ? project.skills.filter((x) => x !== s.id) : [...project.skills, s.id]; touch(); paint(); drawBar(); } },
          tick, h('b', null, s.title), h('small', null, s.needs.length ? `Guidance only here (written for ${s.needs.join(', ')}). ${s.description}` : s.description));
      }) : h('div', { class: 'mf' }, 'No extra skills are installed yet.'),
      h('div', { class: 'mf' }, h('button', { class: 'link', onClick: () => { close(); app.go('skills'); } }, 'Find and install more skills')),
    ]);
  }
  async function modelMenu(anchor) {
    const pick = (m) => { project.model = m; touch(); drawBar(); };
    const build = (close) => [
      h('div', { class: 'mh' }, 'Which Claude model writes this short.'),
      h('button', { class: 'mi', onClick: () => { pick(null); close(); } }, !project.model ? icon('check', 'tick') : h('span'), h('b', null, 'Use the default'), h('small', null, prettyModel(settings.default_model || settings.fallback_model))),
      st.models === null ? h('div', { class: 'mf inline' }, h('span', { class: 'spin' }), 'Loading models…')
        : Array.isArray(st.models) ? st.models.map((m) => h('button', { class: 'mi', onClick: () => { pick(m.id); close(); } }, project.model === m.id ? icon('check', 'tick') : h('span'), h('b', null, m.display_name || m.id), h('small', null, m.id)))
        : h('div', { class: 'mf' }, st.models.error, ' ', h('button', { class: 'link', onClick: () => { close(); app.go('settings'); } }, 'Open Settings')),
    ];
    openMenu(anchor, build);
    if (st.models === null) {
      try { st.models = await call('list_models', { keyId: null }); } catch (e) { st.models = { error: errText(e) }; }
      if (st.alive && document.body.contains(anchor)) openMenu(anchor, build);
    }
  }

  // ------------------------------------------------------------------ page: brief
  const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight + 2}px`; };
  const area = (value, placeholder, onInput, cls) => {
    const ta = h('textarea', { rows: '1', class: cls || null, placeholder, spellcheck: 'true', onInput: (e) => { onInput(e.target.value); grow(e.target); } });
    ta.value = value || '';
    queueMicrotask(() => grow(ta));
    return ta;
  };
  const scriptHost = h('div');
  const scriptActions = h('div', { class: 'actions' });
  const scriptStream = h('div', { class: 'stream', hidden: true });

  function drawPage() {
    const b = project.brief;
    const field = (label, control) => h('div', { class: 'pf' }, h('label', null, label), control);
    const input = (key, placeholder) => h('input', { value: b[key] || '', placeholder, onInput: (e) => { b[key] = e.target.value; touch(); } });
    const lengths = h('div', { class: 'seg' }, LENGTHS.map((n) => h('button', { type: 'button', 'aria-pressed': String(b.duration === n), onClick: () => { b.duration = n; touch(); drawPage(); } }, `${n}s`)));
    swap(el.page,
      h('h2', null, 'Brief'),
      field('Topic', area(b.topic, 'What is this short about? One clear idea.', (v) => { b.topic = v; touch(); drawScriptActions(); })),
      field('Audience', area(b.audience, 'Who is it for?', (v) => { b.audience = v; touch(); })),
      field('Tone', area(b.tone, 'Curious, punchy, calm…', (v) => { b.tone = v; touch(); })),
      field('Language', input('language', 'English')),
      field('Length', lengths),
      field('Notes', area(b.notes, 'Facts to include, things to avoid, how it should end.', (v) => { b.notes = v; touch(); })),
      h('hr', { class: 'rule' }),
      scriptHost, scriptActions, scriptStream);
    drawScript();
  }

  function retime() {
    let t = 0;
    for (const b of project.script.beats) {
      const len = Math.max(0.6, Number((b.end - b.start).toFixed(2)) || 0.6);
      b.start = Number(t.toFixed(2));
      t += len;
      b.end = Number(t.toFixed(2));
    }
  }

  function drawScript() {
    const s = project.script;
    if (!s || !s.beats.length) {
      swap(scriptHost, h('h2', null, 'Script'),
        h('p', { class: 'status' }, 'No script yet. Fill in the brief, then let Claude write it in the chosen style. You can edit every line afterwards.'));
      drawScriptActions();
      drawRail();
      return;
    }
    const total = s.beats[s.beats.length - 1].end;
    const edited = () => {
      const was = st.scriptChanged;
      st.scriptChanged = !!scene;
      touch();
      if (!was && st.scriptChanged && st.tab === 'scene') drawPanel();
    };
    const rows = s.beats.map((b, i) => {
      const tc = h('button', { class: 'tc', title: 'Jump here', onClick: () => seek(b.start + 0.01) }, fmtTime(b.start));
      const len = h('input', { type: 'number', min: '0.6', max: '30', step: '0.1', value: (b.end - b.start).toFixed(1), 'aria-label': 'Seconds',
        onChange: (e) => { const v = Math.max(0.6, Math.min(30, Number(e.target.value) || 0.6)); b.end = b.start + v; retime(); edited(); drawScript(); } });
      const role = h('select', { class: 'role', 'aria-label': 'Role of this beat', onChange: (e) => { b.role = e.target.value; edited(); } },
        [...new Set([b.role || 'point', ...ROLES])].map((r) => h('option', { value: r, selected: r === (b.role || 'point') }, r)));
      return h('div', { class: 'beat', dataset: { i: String(i) } },
        tc,
        h('div', null,
          h('div', { class: 'head' }, role, h('div', { class: 'len' }, len, 's')),
          h('div', { class: 'line' }, h('span', null, 'Screen'), area(b.screen, 'Words shown on screen', (v) => { b.screen = v; edited(); }, 'screen')),
          h('div', { class: 'line' }, h('span', null, 'Voice'), area(b.voice, 'What is said', (v) => { b.voice = v; edited(); })),
          h('div', { class: 'line' }, h('span', null, 'Picture'), area(b.visual, 'What the viewer sees', (v) => { b.visual = v; edited(); }, 'visual'))),
        h('button', { class: 'iconbtn x', title: 'Remove this beat', 'aria-label': 'Remove this beat', onClick: () => { s.beats.splice(i, 1); retime(); edited(); drawScript(); } }, icon('x')));
    });
    swap(scriptHost,
      h('h2', null, 'Script', h('small', null, `${fmtTime(total)} in ${s.beats.length} beats`)),
      s.logline ? h('p', { class: 'status', style: { marginBottom: '8px' } }, s.logline) : null,
      rows);
    drawScriptActions();
    drawRail();
  }

  function drawScriptActions() {
    const has = project.script && project.script.beats.length;
    const writing = st.busy === 'script';
    swap(scriptActions,
      writing
        ? [h('button', { class: 'btn primary', disabled: true }, h('span', { class: 'spin' }), 'Claude is writing…'), h('button', { class: 'btn', onClick: stopJob }, 'Stop')]
        : [h('button', { class: has ? 'btn' : 'btn primary', disabled: !!st.busy || !project.brief.topic.trim(), onClick: () => generate('script') }, icon('pen'), has ? 'Write it again' : 'Write the script'),
           has ? h('button', { class: 'btn quiet', onClick: () => { const last = project.script.beats.at(-1); project.script.beats.push({ start: last.end, end: last.end + 3, role: 'point', voice: '', screen: '', visual: '' }); st.scriptChanged = !!scene; touch(); drawScript(); } }, icon('plus'), 'Add a beat') : null,
           !project.brief.topic.trim() ? h('span', { class: 'status' }, 'Write a topic first.') : null]);
    scriptStream.hidden = !writing;
    if (writing) { scriptStream.textContent = st.stream || 'Waiting for the first words…'; scriptStream.scrollTop = scriptStream.scrollHeight; }
  }

  // ------------------------------------------------------------------ stage
  const duration = () => (st.meta ? st.meta.duration : project.script && project.script.beats.length ? project.script.beats.at(-1).end : 0);

  function drawRail() {
    clear(el.rail);
    const beats = (project.script && project.script.beats) || [];
    const total = duration();
    if (!total) return;
    for (const b of beats) el.rail.append(h('i', { style: { flex: `${Math.max(0.2, b.end - b.start)} 0 0` } }));
    if (!beats.length) el.rail.append(h('i', { style: { flex: '1 0 0' } }));
    el.rail.append(h('div', { class: 'head' }));
    paintTime();
  }
  el.rail.addEventListener('click', (e) => {
    const r = el.rail.getBoundingClientRect();
    seek(((e.clientY - r.top) / r.height) * duration());
  });

  const timeLabel = h('div', { class: 'time num' });
  const scrub = h('input', { class: 'scrub', type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'Position', onInput: (e) => seek((Number(e.target.value) / 1000) * duration()) });
  const playBtn = h('button', { class: 'playbtn', 'aria-label': 'Play', onClick: () => (st.playing ? pause() : play()) }, icon('play'));

  function drawTransport() {
    swap(el.transport, playBtn, timeLabel, scrub,
      h('button', { class: 'iconbtn', title: 'Repeat', 'aria-pressed': String(st.loop), onClick: (e) => { st.loop = !st.loop; e.currentTarget.setAttribute('aria-pressed', String(st.loop)); if (st.playing) player.play(st.loop); } }, icon('loop')),
      h('button', { class: 'iconbtn', title: 'Show the area that platform buttons and captions cover', 'aria-pressed': String(st.guides), onClick: (e) => { st.guides = !st.guides; e.currentTarget.setAttribute('aria-pressed', String(st.guides)); if (player) player.guides(st.guides); } }, icon('guides')));
    paintTime();
  }

  function paintTime() {
    const total = duration();
    swap(timeLabel, fmtTime(st.time), h('small', null, ` / ${fmtTime(total)}`));
    if (document.activeElement !== scrub) scrub.value = total ? String(Math.round((st.time / total) * 1000)) : '0';
    const head = el.rail.querySelector('.head');
    if (head && total) head.style.top = `${Math.min(100, (st.time / total) * 100)}%`;
    const beats = (project.script && project.script.beats) || [];
    const live = beats.findIndex((b) => st.time >= b.start && st.time < b.end);
    el.rail.querySelectorAll('i').forEach((seg, i) => seg.classList.toggle('on', i === live));
    scriptHost.querySelectorAll('.beat').forEach((row, i) => row.classList.toggle('live', i === live && (st.playing || st.time > 0)));
  }

  function play() {
    if (!player || !st.meta || st.sceneError) return;
    player.play(st.loop);
    st.playing = true;
    swap(playBtn, icon('pause'));
    playBtn.setAttribute('aria-label', 'Pause');
  }
  function pause() {
    if (player) player.pause();
    st.playing = false;
    swap(playBtn, icon('play'));
    playBtn.setAttribute('aria-label', 'Play');
    for (const a of audio.values()) a.el.pause();
  }
  function seek(t) {
    if (!player || !st.meta) return;
    st.time = Math.max(0, Math.min(t, st.meta.duration));
    player.seek(st.time);
    syncAudio(true);
    paintTime();
  }

  function drawMsg() {
    el.msg.hidden = !st.sceneError;
    if (!st.sceneError) return;
    swap(el.msg,
      h('div', { class: 'inline' }, h('span', { class: 'tally' }), h('b', null, 'The scene stopped with an error')),
      h('div', { class: 'err selectable' }, st.sceneError),
      h('div', { class: 'inline' },
        h('button', { class: 'btn primary small', disabled: !!st.busy, onClick: () => generate('revise', '', st.sceneError) }, 'Ask Claude to fix it'),
        h('button', { class: 'btn small', onClick: () => { st.tab = 'scene'; st.showCode = true; drawTabs(); drawPanel(); } }, 'Open the code')));
  }

  function mountPlayer() {
    if (player) player.destroy();
    clear(el.box);
    player = new Player(el.box);
    player.on('time', (t) => { st.time = t; syncAudio(false); paintTime(); });
    player.on('ended', () => pause());
    player.on('error', (e) => { st.sceneError = e.message; pause(); drawMsg(); });
  }

  /** Put the current scene on the stage and check it across its timeline. */
  async function loadScene({ autoplay = false, at = 0 } = {}) {
    st.sceneError = null;
    st.checked = null;
    st.meta = null;
    pause();
    if (!scene) {
      if (player) { player.destroy(); player = null; }
      swap(el.box, h('div', { class: 'blank' }, h('b', null, 'Nothing on stage yet'), h('span', null, 'Write the script, then build the scene.')));
      drawMsg(); drawRail(); drawTransport();
      return false;
    }
    mountPlayer();
    try {
      const bitmaps = await loadBitmaps(assets, (name) => call('read_asset', { id, name }));
      st.meta = await player.load(scene, bitmaps, at, project.script ? project.script.beats : []);
      player.guides(st.guides);
      const res = await player.check(16);
      if (!res.ok) throw Object.assign(new Error(res.error.message), { soft: true });
      st.checked = res;
      st.time = at;
    } catch (e) {
      if (!st.alive) return false;
      st.sceneError = errText(e);
    }
    drawMsg(); drawRail(); drawTransport(); drawPanel();
    if (!st.sceneError && autoplay) play();
    return !st.sceneError;
  }

  // ------------------------------------------------------------------ audio preview
  const VOICE_FILE = /^voice-\d+\.wav$/;
  /** Everything that sounds: the tracks that are switched on, and the voice-over's lines. */
  function tracks() {
    const list = project.audio.map((t) => ({ key: t.file, file: t.file, volume: t.volume, start: t.start }));
    const v = project.voice;
    if (v) {
      for (const c of v.clips) {
        const beat = project.script && project.script.beats[c.beat];
        // Each line follows its beat, so it stays in place when beats are retimed by hand.
        list.push({ key: `${c.file}#${st.voice.rev}`, file: c.file, volume: v.volume, start: beat ? beat.start + 0.05 : c.start });
      }
    }
    return list;
  }
  async function prepareAudio() {
    const wanted = tracks();
    for (const [key, a] of audio) if (!wanted.some((t) => t.key === key)) { a.el.pause(); URL.revokeObjectURL(a.url); audio.delete(key); }
    for (const t of wanted) {
      if (audio.has(t.key)) continue;
      try {
        const bytes = await call('read_asset', { id, name: t.file });
        const url = URL.createObjectURL(new Blob([bytes], t.file.endsWith('.wav') ? { type: 'audio/wav' } : {}));
        audio.set(t.key, { el: new Audio(url), url });
      } catch (_) { /* preview without this track */ }
    }
  }
  function syncAudio(force) {
    for (const t of tracks()) {
      const a = audio.get(t.key);
      if (!a) continue;
      a.el.volume = Math.max(0, Math.min(1, t.volume));
      const want = st.time - t.start;
      if (!st.playing || want < 0 || want > (a.el.duration || 1e9)) { if (!a.el.paused) a.el.pause(); continue; }
      if (force || a.el.paused || Math.abs(a.el.currentTime - want) > 0.35) a.el.currentTime = want;
      if (a.el.paused) a.el.play().catch(() => {});
    }
  }

  // ------------------------------------------------------------------ generation
  function stopJob() {
    if (st.job) call('cancel', { job: st.job }).catch(() => {});
  }

  async function generate(stage, instruction = '', error = null) {
    if (st.busy) return;
    await persist.flush();
    st.busy = stage;
    st.job = jobId('gen');
    st.stream = '';
    drawScriptActions(); drawPanel(); drawMsg();
    try {
      const out = await call('generate', { projectId: id, stage, instruction, error, job: st.job });
      st.usage = out.usage || st.usage;
      if (out.script) {
        project.script = out.script;
        const fresh = await call('get_project', { id });
        project.name = fresh.project.name;
        st.scriptChanged = !!scene;
        toast('Script written');
      }
      if (out.details) { project.details = out.details; st.pub.forms = {}; toast('Post details filled in'); }
      if (out.scene) {
        scene = out.scene;
        st.scriptChanged = false;
        st.busy = null;
        const ok = await loadScene({ autoplay: true });
        toast(ok ? (stage === 'scene' ? 'Scene built' : 'Scene updated') : 'The new scene has an error. See below the preview.', !ok);
      }
    } catch (e) {
      fail(e);
    } finally {
      st.busy = null;
      st.job = null;
      if (st.alive) { drawBar(); drawScript(); drawPanel(); drawMsg(); }
    }
  }
  offs.push(listen('gen:delta', (d) => {
    if (d.job !== st.job) return;
    st.stream += d.text;
    if (st.busy === 'script') drawScriptActions();
    else {
      const box = el.panel.querySelector('.stream');
      if (box) { box.textContent = st.stream.slice(-2400); box.scrollTop = box.scrollHeight; }
    }
  }));

  offs.push(listen('voice:progress', (d) => {
    if (d.job !== st.job) return;
    st.voice.progress = d;
    const label = el.panel.querySelector('.voice-progress');
    if (label) label.textContent = d.done < d.total ? `Speaking line ${d.done + 1} of ${d.total}…` : 'Fitting the beats…';
  }));

  // ------------------------------------------------------------------ desk
  const TABS = [['scene', 'Scene'], ['sound', 'Sound'], ['export', 'Export'], ['publish', 'Publish']];
  function drawTabs() {
    swap(el.tabs, TABS.map(([key, label]) => h('button', { role: 'tab', 'aria-selected': String(st.tab === key), onClick: () => { st.tab = key; drawTabs(); drawPanel(); } },
      label,
      key === 'export' && project.renders.length ? h('span', { class: 'dot', title: 'Exported' }) : null,
      key === 'publish' && project.posts.length ? h('span', { class: 'dot', title: 'Posted' }) : null)));
  }
  function drawPanel() {
    ({ scene: panelScene, sound: panelSound, export: panelExport, publish: panelPublish })[st.tab]();
  }

  // ---- Scene
  function panelScene() {
    const hasScript = project.script && project.script.beats.length;
    const working = st.busy === 'scene' || st.busy === 'revise';
    const instruction = h('textarea', { class: 'textarea', placeholder: 'Say what should change: "make the hook bigger", "slower ending", "use warmer colours"…', rows: '3' });
    const images = assets.filter((a) => a.kind === 'image');
    const codeBox = h('textarea', { class: 'code', spellcheck: 'false' });
    codeBox.value = scene || '';

    swap(el.panel,
      h('div', { class: 'blk' },
        h('h3', null, 'Scene'),
        !hasScript ? h('p', { class: 'hint' }, 'The scene is built from the script. Write the script on the left first.') : null,
        hasScript && !scene && !project.voice && !working ? h('p', { class: 'note' }, 'Want a voice? Make it first: the beats are then timed to the voice, and the scene follows the beats. ',
          h('button', { class: 'link', onClick: () => { st.tab = 'sound'; drawTabs(); drawPanel(); } }, 'Open Sound')) : null,
        working
          ? h('div', { class: 'inline' }, h('button', { class: 'btn primary', disabled: true }, h('span', { class: 'spin' }), st.busy === 'scene' ? 'Claude is building the scene…' : 'Claude is changing the scene…'), h('button', { class: 'btn', onClick: stopJob }, 'Stop'))
          : h('button', { class: scene ? 'btn wide' : 'btn primary big wide', disabled: !hasScript || !!st.busy, onClick: () => generate('scene') }, scene ? 'Build again from the script' : 'Build the scene'),
        working ? h('div', { class: 'stream' }, 'Waiting for the first lines…') : null,
        st.scriptChanged && scene && !working ? h('p', { class: 'note warn' }, 'The script or style changed after this scene was built. Build again to bring the scene in line.') : null,
        st.checked && !working ? h('p', { class: 'hint' }, `Checked 16 frames across the timeline without errors, ${st.checked.msPerFrame} ms a frame.`) : null),
      scene ? h('div', { class: 'blk' },
        h('h3', null, 'Change it'),
        instruction,
        h('div', { class: 'inline' },
          h('button', { class: 'btn primary', disabled: !!st.busy, onClick: () => { const v = instruction.value.trim(); if (!v) { instruction.focus(); return; } generate('revise', v); } }, 'Apply the change'),
          h('button', { class: 'btn quiet', disabled: !!st.busy, title: 'Go back to the scene before the last change', onClick: undoScene }, icon('undo'), 'Undo last change'))) : null,
      h('div', { class: 'blk' },
        h('h3', null, 'Pictures'),
        h('p', { class: 'hint' }, 'Images you add can be used in the scene. Build the scene again after adding some, or pick the Photo story style to let them carry the short.'),
        images.length ? h('div', { class: 'assets' }, images.map(assetTile)) : null,
        h('button', { class: 'btn', onClick: addFiles }, icon('plus'), 'Add pictures')),
      scene ? h('div', { class: 'blk' },
        h('div', { class: 'inline' }, h('h3', { class: 'grow' }, 'Code'), h('button', { class: 'btn small quiet', onClick: () => { st.showCode = !st.showCode; drawPanel(); } }, st.showCode ? 'Hide' : 'Show')),
        st.showCode ? [codeBox,
          h('div', { class: 'inline' },
            h('button', { class: 'btn', disabled: !!st.busy, onClick: async () => { try { scene = codeBox.value; await call('save_scene', { id, code: scene }); const ok = await loadScene({ at: st.time }); if (ok) toast('Running your edit'); } catch (e) { fail(e); } } }, 'Run this code'),
            h('span', { class: 'hint' }, 'One JavaScript file for the Studio runtime.'))] : h('p', { class: 'hint' }, 'The scene is one JavaScript file that draws each frame. You can read and edit it by hand.')) : null);
  }

  function assetTile(a) {
    const thumb = h('div', { class: 'thumb' }, a.kind === 'audio' ? icon('note') : icon('image'));
    if (a.kind === 'image') {
      call('read_asset', { id, name: a.name }).then((bytes) => {
        const url = URL.createObjectURL(new Blob([bytes]));
        thumb.style.backgroundImage = `url("${url}")`;
        clear(thumb);
      }).catch(() => {});
    }
    return h('div', { class: 'asset', title: a.name }, thumb, h('div', { class: 'n' }, a.name),
      h('button', { class: 'iconbtn rm', 'aria-label': `Remove ${a.name}`, onClick: async () => {
        if (!(await confirmDialog({ title: `Remove ${a.name}?`, message: 'The copy inside this short is deleted. The original file on your computer is not touched.', action: 'Remove file' }))) return;
        try { assets = await call('remove_asset', { id, name: a.name }); project.audio = project.audio.filter((t) => t.file !== a.name); await prepareAudio(); drawPanel(); } catch (e) { fail(e); }
      } }, icon('x')));
  }
  async function addFiles() {
    try { assets = await call('import_assets', { id }); drawPanel(); } catch (e) { fail(e); }
  }
  async function undoScene() {
    try { scene = await call('undo_scene', { id }); await loadScene({ at: st.time }); toast('Back to the earlier version'); } catch (e) { fail(e); }
  }

  // ---- Sound: the voice-over
  const vo = st.voice;
  const voiceList = () => vo.voices[vo.provider] || [];
  const speaks = (v, lang) => v.languages.some((l) => baseOf(l) === lang);
  const tagFor = (v) => v.languages.find((l) => baseOf(l) === vo.language) || vo.language;
  const spokenBeats = () => (project.script ? project.script.beats.filter((b) => b.voice && b.voice.trim()) : []);
  /** Languages the current service can speak; ElevenLabs voices also speak the brief's language. */
  function voiceLanguages() {
    const list = voiceList();
    const langs = [...new Set(list.flatMap((v) => v.languages.map(baseOf)).filter(Boolean))];
    const wanted = languageCode(project.brief.language);
    if (wanted && !langs.includes(wanted) && vo.provider === 'elevenlabs' && list.some((v) => v.multilingual)) langs.push(wanted);
    return langs.sort((x, y) => languageName(x).localeCompare(languageName(y)));
  }
  function pickVoiceDefaults() {
    const langs = voiceLanguages();
    const saved = project.voice && project.voice.provider === vo.provider ? project.voice : null;
    if (!vo.language || !langs.includes(vo.language)) {
      const wanted = (saved && baseOf(saved.language)) || languageCode(project.brief.language);
      vo.language = langs.includes(wanted) ? wanted : langs.includes('en') ? 'en' : langs[0] || '';
    }
    const list = voiceList();
    const fits = list.filter((v) => speaks(v, vo.language));
    const pool = fits.length ? fits : list.filter((v) => v.multilingual);
    if (!pool.some((v) => v.id === vo.voiceId)) vo.voiceId = ((saved && pool.find((v) => v.id === saved.voice_id)) || pool[0] || { id: null }).id;
    if (saved && vo.pace === 1 && saved.pace) vo.pace = saved.pace;
  }
  async function loadVoiceServices() {
    try {
      const out = await call('voice_services');
      vo.services = out.services;
      vo.more = out.more_voices;
    } catch (e) { vo.services = []; vo.error = errText(e); }
    if (!vo.provider) {
      const saved = project.voice && vo.services.find((x) => x.id === project.voice.provider && x.ready);
      vo.provider = (saved || vo.services.find((x) => x.ready) || vo.services[0] || { id: 'system' }).id;
    }
  }
  async function loadVoices(force) {
    const status = (vo.services || []).find((x) => x.id === vo.provider);
    if (!status || !status.ready || (vo.voices[vo.provider] && !force)) { pickVoiceDefaults(); return; }
    const provider = vo.provider;
    vo.loading = true;
    vo.error = null;
    if (st.alive && st.tab === 'sound') drawPanel();
    try { vo.voices[provider] = await call('list_voices', { provider }); } catch (e) { vo.error = errText(e); }
    vo.loading = false;
    pickVoiceDefaults();
    if (st.alive && st.tab === 'sound') drawPanel();
  }

  let sample = null;
  const samples = new Map();
  function stopSample() {
    if (sample) sample.pause();
    sample = null;
    vo.playing = null;
  }
  /** Play a few seconds of a voice: the service's own sample, or the short's first line. */
  async function listenTo(v) {
    if (vo.playing === v.id) { stopSample(); drawPanel(); return; }
    stopSample();
    pause();
    vo.playing = v.id;
    drawPanel();
    const ready = vo.provider === 'elevenlabs' ? v.samples[vo.language] || v.samples[''] || null : null;
    const first = spokenBeats()[0];
    const text = (first && first.voice.trim().slice(0, 180)) || sampleLine(vo.language) || v.name;
    const key = [vo.provider, v.id, ready || `${tagFor(v)}|${vo.pace}|${text}`].join('|');
    try {
      let url = samples.get(key);
      if (!url) {
        const bytes = await call('voice_sample', { provider: vo.provider, voiceId: v.id, language: tagFor(v), text, pace: vo.pace, url: ready });
        url = URL.createObjectURL(new Blob([bytes], { type: ready ? 'audio/mpeg' : 'audio/wav' }));
        samples.set(key, url);
      }
      if (vo.playing !== v.id || !st.alive) return;
      sample = new Audio(url);
      sample.onended = () => { if (vo.playing === v.id) { stopSample(); if (st.alive && st.tab === 'sound') drawPanel(); } };
      await sample.play();
    } catch (e) {
      if (vo.playing === v.id) stopSample();
      fail(e);
      if (st.alive && st.tab === 'sound') drawPanel();
    }
  }

  async function makeVoice() {
    const v = voiceList().find((x) => x.id === vo.voiceId);
    if (!v || st.busy) return;
    stopSample();
    pause();
    await persist.flush();
    st.busy = 'voice';
    st.job = jobId('voice');
    vo.progress = null;
    drawPanel();
    try {
      const request = { provider: vo.provider, voice_id: v.id, voice_name: v.name, language: tagFor(v), pace: vo.pace, volume: project.voice ? project.voice.volume : 1 };
      const out = await call('voice_generate', { projectId: id, request, job: st.job });
      project = out.project;
      vo.rev += 1;
      assets = (await call('get_project', { id })).assets;
      // A scene that reads api.beats re-times itself; any other scene has to be built again.
      if (scene && /\bapi\.beats\b/.test(scene)) await loadScene({ at: 0 });
      else if (out.timing_changed && scene) st.scriptChanged = true;
      await prepareAudio();
      toast(out.timing_changed ? 'Voice-over made. Some beats were lengthened to fit it.' : 'Voice-over made');
    } catch (e) {
      fail(e);
    } finally {
      st.busy = null;
      st.job = null;
      vo.progress = null;
      if (st.alive) { drawBar(); drawPage(); drawRail(); drawTransport(); drawPanel(); }
    }
  }
  async function removeVoice() {
    if (!(await confirmDialog({ title: 'Remove the voice-over?', message: 'The spoken lines are deleted from this short. The script stays as it is.', action: 'Remove voice-over' }))) return;
    try {
      await persist.flush();
      project = await call('voice_clear', { projectId: id });
      assets = (await call('get_project', { id })).assets;
      await prepareAudio();
      drawPage(); drawPanel();
    } catch (e) { fail(e); }
  }
  function playClip(c) {
    const a = audio.get(`${c.file}#${vo.rev}`);
    if (!a) return;
    stopSample();
    pause();
    a.el.volume = Math.max(0, Math.min(1, project.voice.volume));
    a.el.currentTime = 0;
    a.el.play().catch(() => {});
  }

  function voicePicker() {
    const services = vo.services || [];
    const status = services.find((x) => x.id === vo.provider);
    const list = voiceList();
    const langs = voiceLanguages();
    const wanted = languageCode(project.brief.language);
    const fits = list.filter((v) => speaks(v, vo.language)).sort((x, y) => tagFor(x).localeCompare(tagFor(y)) || x.name.localeCompare(y.name));
    const others = vo.provider === 'elevenlabs' ? list.filter((v) => v.multilingual && !speaks(v, vo.language)) : [];
    const regions = new Set(fits.map((v) => tagFor(v).toLowerCase())).size > 1;
    const lines = spokenBeats().length;
    const speaking = st.busy === 'voice';
    const row = (v) => h('div', { class: `voice${v.id === vo.voiceId ? ' on' : ''}`, role: 'radio', tabindex: '0', 'aria-checked': String(v.id === vo.voiceId),
      onClick: () => { vo.voiceId = v.id; drawPanel(); },
      onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vo.voiceId = v.id; drawPanel(); } } },
      h('button', { class: 'iconbtn', title: `Listen to ${v.name}`, 'aria-label': `Listen to ${v.name}`, onClick: (e) => { e.stopPropagation(); listenTo(v); } }, icon(vo.playing === v.id ? 'stop' : 'play')),
      h('div', { class: 'who' }, h('b', null, v.name),
        h('span', null, [regions && speaks(v, vo.language) ? languageName(tagFor(v)) : '', v.gender, v.note].filter(Boolean).join(', '))),
      v.id === vo.voiceId ? icon('check') : h('span'));

    return h('div', { class: 'blk' },
      h('h3', null, 'Voice-over'),
      h('p', { class: 'hint' }, 'A voice reads the Voice line of each beat. Choose a voice, listen to it, then make the voice-over. It plays with the preview and goes into the export.'),
      vo.services ? [
        h('label', { class: 'field' }, h('span', null, 'Voices from'),
          h('select', { class: 'select', disabled: speaking, onChange: (e) => { vo.provider = e.target.value; vo.language = null; vo.voiceId = null; stopSample(); loadVoices(); drawPanel(); } },
            services.map((x) => h('option', { value: x.id, selected: x.id === vo.provider }, x.ready ? x.name : `${x.name} (not set up)`)))),
        status && !status.ready ? h('p', { class: 'note warn' }, status.note, ' ', status.needs_key ? h('button', { class: 'link', onClick: () => app.go('settings') }, 'Open Settings') : null) : null,
        vo.error ? h('p', { class: 'note bad' }, vo.error, ' ', h('button', { class: 'link', onClick: () => loadVoices(true) }, 'Try again')) : null,
        vo.loading ? h('p', { class: 'hint' }, h('span', { class: 'spin', style: { display: 'inline-block', verticalAlign: '-2px', marginRight: '7px' } }), 'Loading the voices…') : null,
        status && status.ready && !vo.loading && !vo.error ? [
          h('label', { class: 'field' }, h('span', null, 'Language'),
            h('select', { class: 'select', disabled: speaking, onChange: (e) => { vo.language = e.target.value; vo.voiceId = null; stopSample(); pickVoiceDefaults(); drawPanel(); } },
              langs.map((l) => h('option', { value: l, selected: l === vo.language }, languageName(l))))),
          wanted && wanted !== vo.language && !langs.includes(wanted)
            ? h('p', { class: 'note warn' }, `This service has no ${languageName(wanted)} voice. `, vo.provider === 'system' ? vo.more : 'Pick another service above.') : null,
          wanted && vo.language && wanted !== vo.language && langs.includes(wanted)
            ? h('p', { class: 'note' }, `The brief says this short is in ${languageName(wanted)}. A ${languageName(vo.language)} voice will read those words with its own accent.`) : null,
          h('div', { class: 'label' }, fits.length ? `${fits.length} voice${fits.length === 1 ? '' : 's'} for ${languageName(vo.language)}` : `No voice is listed for ${languageName(vo.language)}`),
          fits.length || others.length ? h('div', { class: 'voices', role: 'radiogroup', 'aria-label': 'Voice' },
            fits.map(row),
            others.length ? [h('div', { class: 'voices-h' }, `${others.length} other voice${others.length === 1 ? '' : 's'} that can speak it, with their own accent`), others.map(row)] : null) : null,
          vo.provider === 'system' && list.length ? h('p', { class: 'hint' }, 'These voices come with your computer. ', vo.more) : null,
          h('label', { class: 'field' }, h('span', null, `Pace ${vo.pace.toFixed(2)}×`),
            h('input', { type: 'range', min: '0.8', max: '1.25', step: '0.05', value: String(vo.pace), disabled: speaking,
              onInput: (e) => { vo.pace = Number(e.target.value); e.target.previousSibling.textContent = `Pace ${vo.pace.toFixed(2)}×`; } })),
          speaking
            ? h('div', { class: 'inline' }, h('button', { class: 'btn primary', disabled: true }, h('span', { class: 'spin' }), h('span', { class: 'voice-progress' }, 'Starting…')), h('button', { class: 'btn', onClick: stopJob }, 'Stop'))
            : h('button', { class: project.voice ? 'btn wide' : 'btn primary big wide', disabled: !lines || !vo.voiceId || !!st.busy, onClick: makeVoice }, project.voice ? 'Make the voice-over again' : 'Make the voice-over'),
          !lines ? h('p', { class: 'hint' }, 'Write the script first. The voice speaks the Voice line of each beat.') : null,
        ] : null,
      ] : h('p', { class: 'hint' }, 'Looking for voices…'));
  }

  function voiceResult() {
    const v = project.voice;
    if (!v) return null;
    const beats = project.script ? project.script.beats : [];
    const stale = spokenBeats().length !== v.clips.length || v.clips.some((c) => ((beats[c.beat] && beats[c.beat].voice) || '').trim() !== c.text);
    const total = v.clips.reduce((sum, c) => sum + c.seconds, 0);
    return h('div', { class: 'blk' },
      h('h3', null, 'The voice-over'),
      h('dl', { class: 'kv' },
        h('dt', null, 'Voice'), h('dd', null, `${v.voice_name || v.voice_id}, ${languageName(v.language)}`),
        h('dt', null, 'Speech'), h('dd', { class: 'num' }, `${v.clips.length} line${v.clips.length === 1 ? '' : 's'}, ${fmtTime(total)}`)),
      stale ? h('p', { class: 'note warn' }, 'The Voice lines in the script changed after this was made. Make the voice-over again so it says the new words.') : null,
      st.scriptChanged && scene ? h('p', { class: 'note warn' }, 'The beats changed after the scene was built. Build the scene again so the pictures follow the voice. ',
        h('button', { class: 'link', onClick: () => { st.tab = 'scene'; drawTabs(); drawPanel(); } }, 'Open Scene')) : null,
      h('label', { class: 'field' }, h('span', null, `Volume ${Math.round(v.volume * 100)}%`),
        h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(Math.min(1, v.volume)), onInput: (e) => { v.volume = Number(e.target.value); e.target.previousSibling.textContent = `Volume ${Math.round(v.volume * 100)}%`; touch(); syncAudio(true); } })),
      h('div', { class: 'clips' }, v.clips.map((c) => h('div', { class: 'clip' },
        h('button', { class: 'iconbtn', title: 'Listen to this line', 'aria-label': `Listen to line ${c.beat + 1}`, onClick: () => playClip(c) }, icon('play')),
        h('span', { class: 'num' }, fmtTime(beats[c.beat] ? beats[c.beat].start : c.start)),
        h('span', { class: 'said' }, c.text),
        h('span', { class: 'num muted' }, `${c.seconds.toFixed(1)}s`)))),
      h('button', { class: 'btn quiet danger', disabled: !!st.busy, onClick: removeVoice }, icon('trash'), 'Remove the voice-over'));
  }

  // ---- Sound: music and other files
  function panelSound() {
    if (vo.services === null) {
      vo.services = undefined;
      loadVoiceServices().then(() => loadVoices()).finally(() => { if (st.alive && st.tab === 'sound') drawPanel(); });
    }
    const files = assets.filter((a) => a.kind === 'audio' && !VOICE_FILE.test(a.name));
    const track = (name) => project.audio.find((t) => t.file === name);
    const changed = async () => { touch(); await prepareAudio(); syncAudio(true); };
    const numberField = (label, t, key, max) => h('label', { class: 'field' }, h('span', null, label),
      h('input', { class: 'input', type: 'number', min: '0', max: String(max), step: '0.1', value: String(t[key]), onChange: (e) => { t[key] = Math.max(0, Math.min(max, Number(e.target.value) || 0)); changed(); } }));
    const list = el.panel.querySelector('.voices');
    const keep = list ? list.scrollTop : 0;
    swap(el.panel,
      voicePicker(),
      voiceResult(),
      h('div', { class: 'blk' },
        h('h3', null, 'Music and other sound'),
        h('p', { class: 'hint' }, 'Add a music or sound file and switch it on. Tracks play with the preview and are mixed into the export. Use only music you have the right to use.'),
        h('button', { class: 'btn', onClick: addFiles }, icon('plus'), 'Add an audio file')),
      files.map((a) => {
        const t = track(a.name);
        return h('div', { class: 'blk' },
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', class: 'switch', checked: !!t, onChange: (e) => { if (e.target.checked) project.audio.push({ file: a.name, volume: project.voice ? 0.25 : 0.8, start: 0, fade_in: 0, fade_out: 0.5 }); else project.audio = project.audio.filter((x) => x.file !== a.name); changed().then(drawPanel); } }),
            h('b', { class: 'grow', style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, a.name), h('span', { class: 'muted' }, fmtBytes(a.bytes))),
          t ? [h('label', { class: 'field' }, h('span', null, `Volume ${Math.round(t.volume * 100)}%`),
                h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(t.volume), onInput: (e) => { t.volume = Number(e.target.value); e.target.previousSibling.textContent = `Volume ${Math.round(t.volume * 100)}%`; changed(); } })),
               h('div', { class: 'row3' }, numberField('Starts at (s)', t, 'start', 600), numberField('Fade in (s)', t, 'fade_in', 20), numberField('Fade out (s)', t, 'fade_out', 20))] : null);
      }));
    const again = el.panel.querySelector('.voices');
    if (again) again.scrollTop = keep;
  }

  // ---- Export
  async function panelExport() {
    if (st.ffmpeg === undefined) {
      st.ffmpeg = null;
      call('ffmpeg_status').then((f) => { st.ffmpeg = f; }, (e) => { st.ffmpeg = { error: errText(e) }; }).finally(() => { if (st.alive && st.tab === 'export') panelExport(); });
    }
    const m = st.meta;
    const p = st.exportProgress;
    const ready = m && !st.sceneError && st.ffmpeg && !st.ffmpeg.error;
    swap(el.panel,
      h('div', { class: 'blk' },
        h('h3', null, 'Export'),
        m ? h('dl', { class: 'kv' },
          h('dt', null, 'Picture'), h('dd', { class: 'num' }, `${m.width} × ${m.height}, ${m.fps} frames a second`),
          h('dt', null, 'Length'), h('dd', { class: 'num' }, `${fmtTime(m.duration)} (${m.frames} frames)`),
          h('dt', null, 'Sound'), h('dd', null, [project.voice ? 'Voice-over' : '', project.audio.length ? `${project.audio.length} track${project.audio.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ') || 'Silent track'),
          h('dt', null, 'File'), h('dd', null, 'MP4, H.264 video and AAC audio'))
          : h('p', { class: 'hint' }, 'Build a scene first. The export renders every frame of it and encodes an MP4.'),
        st.ffmpeg === null ? h('p', { class: 'hint inline' }, h('span', { class: 'spin' }), 'Looking for ffmpeg…')
          : st.ffmpeg.error ? h('p', { class: 'note bad' }, st.ffmpeg.error, ' ', h('button', { class: 'link', onClick: () => app.go('settings') }, 'Open Settings'))
          : h('p', { class: 'hint' }, `Encoder: ffmpeg ${st.ffmpeg.version}`),
        p
          ? [h('div', { class: 'inline' }, h('span', { class: 'tally pulse' }), h('b', { class: 'grow num' }, `Exporting frame ${p.done} of ${p.total}`), h('button', { class: 'btn small', onClick: () => { st.exportCancel = true; } }, icon('stop'), 'Stop')),
             h('div', { class: 'bar onair' }, h('i', { style: { width: `${(p.done / p.total) * 100}%` } }))]
          : h('button', { class: 'btn primary big wide', disabled: !ready || !!st.busy, onClick: runExport }, 'Export MP4')),
      project.renders.length ? h('div', { class: 'blk' },
        h('h3', null, 'Exported videos'),
        project.renders.map((r) => h('div', { class: 'result' },
          h('div', { class: 'f selectable', title: r.file }, r.file.split(/[\\/]/).pop()),
          h('div', { class: 'muted num' }, `${fmtBytes(r.bytes)}, ${fmtTime(r.duration)}, ${fmtAgo(r.created_at)}`),
          h('div', { class: 'inline' },
            h('button', { class: 'btn small', onClick: () => call('reveal', { projectId: id, file: r.file }).catch(fail) }, icon('folder'), 'Show in folder'),
            h('button', { class: 'btn small', onClick: () => { st.pub.video = r.file; st.tab = 'publish'; drawTabs(); drawPanel(); } }, 'Publish this'))))) : null);
  }

  async function runExport() {
    if (!player || !st.meta || st.busy) return;
    await persist.flush();
    pause();
    st.busy = 'export';
    st.exportCancel = false;
    let job = null;
    try {
      const m = st.meta;
      const started = await call('render_start', { projectId: id, width: m.width, height: m.height, fps: m.fps, duration: m.duration, format: 'jpeg' });
      job = started.job;
      st.exportProgress = { done: 0, total: started.frames };
      panelExport();
      for (let i = 0; i < started.frames; i++) {
        if (st.exportCancel || !st.alive) throw new Error('cancelled');
        const frame = await player.renderFrame(i, 'image/jpeg', 0.95);
        await callRaw('render_frame', new Uint8Array(frame), { 'x-rw-job': job });
        st.exportProgress.done = i + 1;
        if (i % 6 === 0 && st.tab === 'export') {
          const b = el.panel.querySelector('.bar > i'), label = el.panel.querySelector('.inline b.num');
          if (b) b.style.width = `${((i + 1) / started.frames) * 100}%`;
          if (label) label.textContent = `Exporting frame ${i + 1} of ${started.frames}`;
        }
      }
      const record = await call('render_finish', { job });
      job = null;
      project.renders.unshift(record);
      st.pub.video = record.file;
      toast(`Exported ${record.file.split(/[\\/]/).pop()}`);
    } catch (e) {
      if (job) await call('render_cancel', { job }).catch(() => {});
      if (errText(e) === 'cancelled') toast('Export stopped. Nothing was saved.'); else fail(e);
    } finally {
      st.exportProgress = null;
      st.busy = null;
      if (st.alive) { player.seek(st.time); drawTabs(); drawPanel(); }
    }
  }

  // ---- Publish
  function formFor(platform) {
    if (st.pub.forms[platform]) return st.pub.forms[platform];
    const d = project.details || {};
    const f = platform === 'youtube'
      ? { title: (d.youtube && d.youtube.title) || '', text: (d.youtube && d.youtube.description) || '', tags: ((d.youtube && d.youtube.tags) || []).join(', '), privacy: 'private', made_for_kids: false, ai_generated: false }
      : platform === 'tiktok'
        ? { text: (d.tiktok && d.tiktok.caption) || '', privacy: '', tiktok_draft: false, allow_comments: true, allow_duet: true, allow_stitch: true, ai_generated: false }
        : { text: (d.instagram && d.instagram.caption) || '', share_to_feed: true };
    st.pub.forms[platform] = f;
    return f;
  }
  function keepDetails() {
    const y = formFor('youtube'), t = formFor('tiktok'), i = formFor('instagram');
    project.details = {
      youtube: { title: y.title, description: y.text, tags: y.tags.split(',').map((s) => s.trim()).filter(Boolean) },
      tiktok: { caption: t.text }, instagram: { caption: i.text },
    };
    touch();
  }

  function panelPublish() {
    const renders = project.renders;
    if (!st.pub.video || !renders.some((r) => r.file === st.pub.video)) st.pub.video = renders[0] ? renders[0].file : null;
    const filling = st.busy === 'details';
    const counted = (control, max) => {
      const c = h('div', { class: 'count' });
      const paint = () => { const n = control.value.length; c.textContent = `${n} / ${max}`; c.classList.toggle('over', n > max); };
      control.addEventListener('input', paint);
      paint();
      return [control, c];
    };
    const textField = (f, key, label, max, rows) => {
      const control = rows ? h('textarea', { class: 'textarea', rows: String(rows) }) : h('input', { class: 'input' });
      control.value = f[key] || '';
      control.addEventListener('input', () => { f[key] = control.value; keepDetails(); });
      return h('label', { class: 'field' }, h('span', null, label), counted(control, max));
    };
    const toggle = (f, key, label) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!f[key], onChange: (e) => { f[key] = e.target.checked; } }), label);

    const section = (c) => {
      const p = c.platform, f = formFor(p), open = st.pub.open === p;
      const prog = st.pub.progress[p], res = st.pub.results[p];
      const posting = st.busy === `publish:${p}`;
      let body;
      if (!c.account) {
        body = [h('p', { class: 'hint' }, `No ${c.label} account is connected.`), h('button', { class: 'btn', onClick: () => app.go('connections') }, 'Set it up in Accounts')];
      } else if (p === 'youtube') {
        body = [textField(f, 'title', 'Title', 100), textField(f, 'text', 'Description', 5000, 5),
          h('label', { class: 'field' }, h('span', null, 'Tags, separated by commas'), h('input', { class: 'input', value: f.tags, onInput: (e) => { f.tags = e.target.value; keepDetails(); } })),
          h('label', { class: 'field' }, h('span', null, 'Who can watch'),
            h('select', { class: 'select', onChange: (e) => { f.privacy = e.target.value; } }, [['private', 'Private (only you)'], ['unlisted', 'Unlisted (anyone with the link)'], ['public', 'Public']].map(([v, l]) => h('option', { value: v, selected: f.privacy === v }, l)))),
          toggle(f, 'made_for_kids', 'This video is made for kids'),
          toggle(f, 'ai_generated', 'Label as altered or synthetic content')];
      } else if (p === 'tiktok') {
        const info = st.pub.tiktok;
        if (open && info === null) {
          st.pub.tiktok = undefined;
          call('tiktok_creator').then((v) => { st.pub.tiktok = v; }, (e) => { st.pub.tiktok = { error: errText(e) }; }).finally(() => { if (st.alive && st.tab === 'publish') panelPublish(); });
        }
        const options = (info && info.privacy_options) || [];
        body = [textField(f, 'text', 'Caption', 2200, 4),
          h('div', { class: 'field' }, h('span', null, 'How to send it'),
            h('div', { class: 'seg' }, [[false, 'Post to the profile'], [true, 'Send as a draft']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(f.tiktok_draft === v), onClick: () => { f.tiktok_draft = v; panelPublish(); } }, l)))),
          f.tiktok_draft
            ? h('p', { class: 'hint' }, 'The video goes to your TikTok inbox. You add the caption and post it in the TikTok app.')
            : [info === undefined ? h('p', { class: 'hint inline' }, h('span', { class: 'spin' }), 'Asking TikTok what this account allows…')
                : info && info.error ? h('p', { class: 'note bad' }, info.error)
                : h('label', { class: 'field' }, h('span', null, 'Who can view this post'),
                    h('select', { class: 'select', onChange: (e) => { f.privacy = e.target.value; } }, h('option', { value: '', selected: !f.privacy }, 'Choose…'), options.map((o) => h('option', { value: o, selected: f.privacy === o }, PRIVACY_WORDS[o] || o)))),
               h('div', { class: 'inline' }, toggle(f, 'allow_comments', 'Comments'), toggle(f, 'allow_duet', 'Duet'), toggle(f, 'allow_stitch', 'Stitch')),
               toggle(f, 'ai_generated', 'Label as AI-generated'),
               h('p', { class: 'hint' }, 'Until TikTok has reviewed your developer app, posts made through it are private: the account must be private and "Only me" chosen.')]];
      } else {
        body = [textField(f, 'text', 'Caption', 2200, 5), toggle(f, 'share_to_feed', 'Also show in the main feed')];
      }
      return h('div', { class: open ? 'plat open' : 'plat' },
        h('header', { onClick: () => { st.pub.open = open ? null : p; if (p === 'tiktok' && !open && st.pub.tiktok === undefined) st.pub.tiktok = null; panelPublish(); } },
          icon('chev', 'chev'), h('h3', null, c.label),
          c.account ? h('span', { class: 'tag ok' }, c.account.handle || c.account.name) : h('span', { class: 'tag' }, 'Not connected')),
        h('div', { class: 'body' }, body,
          c.account ? [
            prog ? [h('div', { class: 'inline' }, h('span', { class: 'tally pulse' }), h('b', { class: 'grow num' }, stageWords(prog)), h('button', { class: 'btn small', onClick: stopJob }, 'Stop')),
                    h('div', { class: 'bar onair' }, h('i', { style: { width: `${prog.total ? (prog.sent / prog.total) * 100 : 0}%` } }))]
              : h('button', { class: 'btn primary wide', disabled: !st.pub.video || !!st.busy, onClick: () => post(c) }, posting ? 'Sending…' : p === 'tiktok' && f.tiktok_draft ? 'Send to TikTok as a draft' : `Post to ${c.label}`),
            res ? h('p', { class: 'note' }, res.note || 'Posted.', res.url ? [' ', h('button', { class: 'link', onClick: () => openUrl(res.url).catch(fail) }, 'Open it')] : null) : null] : null));
    };

    swap(el.panel,
      h('div', { class: 'blk' },
        h('h3', null, 'Publish'),
        renders.length
          ? h('label', { class: 'field' }, h('span', null, 'Video to post'),
              h('select', { class: 'select', onChange: (e) => { st.pub.video = e.target.value; } }, renders.map((r) => h('option', { value: r.file, selected: r.file === st.pub.video }, `${r.file.split(/[\\/]/).pop()} (${fmtAgo(r.created_at)})`))))
          : h('p', { class: 'note warn' }, 'Export the video first. Then it can be posted from here.'),
        filling
          ? h('div', { class: 'inline' }, h('button', { class: 'btn', disabled: true }, h('span', { class: 'spin' }), 'Claude is writing the details…'), h('button', { class: 'btn small', onClick: stopJob }, 'Stop'))
          : h('button', { class: 'btn', disabled: !!st.busy || !(project.script && project.script.beats.length), onClick: () => generate('details') }, icon('pen'), project.details ? 'Write the details again with Claude' : 'Fill in the details with Claude'),
        filling ? h('div', { class: 'stream' }, 'Waiting for the first words…') : null,
        h('p', { class: 'hint' }, 'Titles, captions and tags are yours to edit. Nothing is posted until you press a Post button.')),
      connections.map(section),
      project.posts.length ? h('div', { class: 'blk' }, h('h3', null, 'Posted from this short'),
        project.posts.map((po) => h('div', { class: 'result' }, h('div', { class: 'inline' }, h('b', null, { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }[po.platform] || po.platform), h('span', { class: 'muted' }, fmtAgo(po.at)),
          po.url ? h('button', { class: 'link', onClick: () => openUrl(po.url).catch(fail) }, 'Open') : h('span', { class: 'muted' }, po.status))))) : null);
  }
  const stageWords = (p) => ({ starting: 'Starting…', uploading: `Uploading ${fmtBytes(p.sent)} of ${fmtBytes(p.total)}`, processing: 'The platform is processing the video…', publishing: 'Publishing…', done: 'Done' }[p.stage] || p.stage);

  async function post(c) {
    const p = c.platform, f = formFor(p);
    if (p === 'youtube' && !f.title.trim()) { toast('YouTube needs a title.', true); return; }
    if (p === 'tiktok' && !f.tiktok_draft && !f.privacy) { toast('Choose who can view the TikTok post.', true); return; }
    const where = p === 'tiktok' && f.tiktok_draft ? 'your TikTok inbox as a draft' : `${c.label} (${c.account.handle || c.account.name})`;
    const visibility = p === 'youtube' ? ` It will be ${f.privacy}.` : p === 'tiktok' && !f.tiktok_draft ? ` Visible to: ${PRIVACY_WORDS[f.privacy] || f.privacy}.` : '';
    if (!(await confirmDialog({ title: `Post to ${c.label}?`, message: `This uploads the video to ${where}.${visibility}`, action: p === 'tiktok' && f.tiktok_draft ? 'Send draft' : 'Post it', danger: false }))) return;
    await persist.flush();
    st.busy = `publish:${p}`;
    st.job = jobId('pub');
    st.pub.progress[p] = { stage: 'starting', sent: 0, total: 0 };
    delete st.pub.results[p];
    panelPublish();
    try {
      const request = { video: st.pub.video, title: f.title || '', text: f.text || '', tags: (f.tags || '').split(',').map((s) => s.trim()).filter(Boolean), privacy: f.privacy || '',
        made_for_kids: !!f.made_for_kids, ai_generated: !!f.ai_generated, tiktok_draft: !!f.tiktok_draft,
        allow_comments: f.allow_comments !== false, allow_duet: f.allow_duet !== false, allow_stitch: f.allow_stitch !== false, share_to_feed: f.share_to_feed !== false };
      const result = await call('publish', { projectId: id, platform: p, request, job: st.job });
      st.pub.results[p] = result;
      project.posts.unshift({ platform: p, id: result.id, url: result.url, status: result.status, at: Math.floor(Date.now() / 1000) });
      toast(result.note || `Posted to ${c.label}`);
    } catch (e) {
      fail(e);
    } finally {
      delete st.pub.progress[p];
      st.busy = null;
      st.job = null;
      if (st.alive) { drawTabs(); drawPanel(); }
    }
  }
  offs.push(listen('publish:progress', (pr) => {
    if (pr.job !== st.job) return;
    st.pub.progress[pr.platform] = pr;
    if (st.tab !== 'publish') return;
    const plat = el.panel.querySelectorAll('.plat')[PLATFORMS.indexOf(pr.platform)];
    const bar = plat && plat.querySelector('.bar > i'), label = plat && plat.querySelector('.inline b.num');
    if (bar && label) { bar.style.width = `${pr.total ? (pr.sent / pr.total) * 100 : 0}%`; label.textContent = stageWords(pr); } else panelPublish();
  }));

  // ------------------------------------------------------------------ keys
  const onKey = (e) => {
    const a = document.activeElement;
    const neutral = !a || a === document.body || a.id === 'view';
    if (e.code === 'Space' && neutral && !e.repeat) { e.preventDefault(); st.playing ? pause() : play(); }
  };
  document.addEventListener('keydown', onKey);

  // ------------------------------------------------------------------ go
  drawBar(); drawPage(); drawTabs(); drawTransport(); drawPanel();
  await prepareAudio();
  await loadScene({ at: 0 });
  if (st.meta && !st.sceneError) seek(Math.min(1.2, st.meta.duration / 3));

  return () => {
    st.alive = false;
    persist.flush();
    document.removeEventListener('keydown', onKey);
    offs.forEach((off) => off());
    for (const a of audio.values()) { a.el.pause(); URL.revokeObjectURL(a.url); }
    stopSample();
    for (const url of samples.values()) URL.revokeObjectURL(url);
    if (player) player.destroy();
    if (st.job) call('cancel', { job: st.job }).catch(() => {});
  };
}
