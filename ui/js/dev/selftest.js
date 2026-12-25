// Developer smoke test for the desktop build. Runs when the app is started with
// REELWRIGHT_SELFTEST=1 (debug builds only), drives the real IPC, player and encoder,
// prints a JSON report on stdout and exits. See README, "Checking a build".

import { call, callRaw } from '../api.js';
import { Player } from '../player.js';
import { h, swap, errText } from '../dom.js';

export async function selftest(app) {
  const steps = [];
  const view = document.getElementById('view');
  const log = h('pre', { class: 'md', style: { margin: '30px' } }, 'self-test running…\n');
  const box = h('div', { class: 'framebox', style: { height: '480px', margin: '0 30px' } });
  swap(view, log, box);
  const step = async (name, fn) => {
    const t0 = performance.now();
    try {
      const detail = await fn();
      steps.push({ name, ok: true, ms: Math.round(performance.now() - t0), detail });
      log.textContent += `ok    ${name}\n`;
    } catch (e) {
      steps.push({ name, ok: false, error: errText(e) });
      log.textContent += `FAIL  ${name}: ${errText(e)}\n`;
    }
  };
  let projectId = null, player = null, meta = null, sample = '';

  await step('commands without the session token are refused', async () => {
    try {
      await window.__TAURI__.core.invoke('list_skills');
    } catch (e) {
      return errText(e);
    }
    throw new Error('a command ran without the session token');
  });
  await step('a second boot is refused', async () => {
    try { await window.__TAURI__.core.invoke('boot'); } catch (e) { return errText(e); }
    throw new Error('boot handed out a second token');
  });
  await step('events reach the page', async () => {
    const ev = window.__TAURI__.event;
    let off = null;
    const got = new Promise((resolve, reject) => {
      ev.listen('selftest:ping', (e) => resolve(e.payload)).then((un) => { off = un; ev.emit('selftest:ping', { n: 7 }); });
      setTimeout(() => reject(new Error('no event after 3 s')), 3000);
    });
    const payload = await got;
    if (off) off();
    if (!payload || payload.n !== 7) throw new Error('wrong payload');
    return 'listen and emit work';
  });
  await step('built-in skills load', async () => {
    const list = await call('list_skills');
    if (list.length < 34) throw new Error(`only ${list.length} skills`);
    return `${list.length} skills, ${list.filter((s) => s.kind === 'style').length} styles`;
  });
  await step('a built-in skill can be deleted and restored', async () => {
    const before = (await call('list_skills')).length;
    await call('remove_skill', { id: 'style-news-flash' });
    const after = await call('list_skills');
    const gone = await call('removed_skills');
    if (after.length !== before - 1 || after.some((s) => s.id === 'style-news-flash') || gone.length !== 1) throw new Error('the skill is still listed');
    let kept = '';
    try { await call('remove_skill', { id: 'studio-runtime' }); } catch (e) { kept = errText(e); }
    if (!kept) throw new Error('the runtime skill was deleted');
    const back = await call('restore_builtin_skills');
    if (back !== 1 || (await call('list_skills')).length !== before) throw new Error('the skill did not come back');
    return `deleted and restored News flash; the runtime skill stays (${kept})`;
  });
  await step('catalog loads and searches', async () => {
    const info = await call('catalog_info');
    const page = await call('catalog_search', { query: { text: 'remotion', kinds: [], featured: false, offset: 0, limit: 5 } });
    if (info.total < 300 || !page.total) throw new Error('catalog is empty');
    return `${info.total} entries, ${page.total} match "remotion"`;
  });
  await step('project round trip', async () => {
    sample = await (await fetch(new URL('../../samples/style-explainer.js', import.meta.url))).text();
    const p = await call('create_project', { name: 'Self-test', brief: { topic: 'self-test', audience: '', tone: '', language: 'English', duration: 18, notes: '' }, style: 'style-explainer' });
    projectId = p.id;
    await call('save_scene', { id: p.id, code: sample });
    const back = await call('get_project', { id: p.id });
    if (back.scene !== sample) throw new Error('scene did not round-trip');
    return p.id;
  });
  await step('player loads the sample in the sandboxed frame', async () => {
    player = new Player(box);
    meta = await player.load(sample, []);
    const res = await player.check(12);
    if (!res.ok) throw new Error(res.error.message);
    return `${meta.width}x${meta.height} ${meta.fps}fps ${meta.duration}s, ${res.msPerFrame} ms/frame`;
  });
  await step('the sandboxed frame cannot reach the app or the network', async () => {
    const probe = `
      const seen = { tauri: typeof window.__TAURI__, internals: typeof window.__TAURI_INTERNALS__, ipc: typeof window.ipc,
        parentDoc: 'blocked', storage: 'blocked', net: 'blocked', appFiles: 'blocked', command: 'blocked' };
      try { seen.parentDoc = typeof window.parent.document.title; } catch (e) {}
      try { window.localStorage.setItem('x', '1'); seen.storage = 'OPEN'; } catch (e) {}
      defineComposition({ duration: 1, async setup() {
        try { await fetch('https://example.com/', { mode: 'no-cors' }); seen.net = 'OPEN'; } catch (e) {}
        try { await fetch('${location.origin}/index.html', { mode: 'no-cors' }); seen.appFiles = 'OPEN'; } catch (e) {}
        try {
          const bridge = window.__TAURI_INTERNALS__;
          if (bridge && bridge.invoke) {
            await Promise.race([bridge.invoke('plugin:app|version'), new Promise((ok, no) => setTimeout(no, 2500))]);
            seen.command = 'OPEN';
          }
        } catch (e) {}
        throw new Error('probe ' + JSON.stringify(seen));
      }, render() {} });`;
    const p2 = new Player(h('div', { style: { display: 'none' } }));
    document.body.append(p2.frame.parentElement);
    let report = '';
    try { await p2.load(probe, []); } catch (e) { report = errText(e); }
    p2.destroy();
    const m = report.match(/probe (\{.*?\})/);
    if (!m) throw new Error(`probe did not report: ${report}`);
    const seen = JSON.parse(m[1]);
    // What counts is what the frame can do, not whether the webview left a (dead) bridge object in it.
    const open = Object.entries(seen).filter(([, v]) => v === 'OPEN' || (v !== 'undefined' && v !== 'blocked' && v !== 'object' && v !== 'function'));
    if (open.length) throw new Error(`reachable from the frame: ${JSON.stringify(Object.fromEntries(open))}`);
    return JSON.stringify(seen);
  });
  await step('every style sample opens, with its pictures, and renders', async () => {
    const { SAMPLES } = await import('../../samples/index.js');
    const { openSample } = await import('../sample.js');
    const { loadBitmaps } = await import('../player.js');
    const lines = [];
    let previews = 0, slowest = 0;
    for (const styleId of Object.keys(SAMPLES)) {
      const pid = await openSample(styleId);
      const b = await call('get_project', { id: pid });
      const bitmaps = await loadBitmaps(b.assets, (name) => call('read_asset', { id: pid, name }));
      if (bitmaps.length !== (SAMPLES[styleId].assets || []).length) throw new Error(`${styleId}: ${bitmaps.length} pictures decoded`);
      const p2 = new Player(h('div', { class: 'framebox', style: { height: '160px', display: 'inline-block' } }));
      document.getElementById('view').append(p2.frame.parentElement);
      const beats = b.project.script ? b.project.script.beats : [];
      const m = await p2.load(b.scene, bitmaps, 0, beats);
      const res = await p2.check(10);
      p2.destroy();
      await call('delete_project', { id: pid });
      if (!res.ok) throw new Error(`${styleId}: ${res.error.message}`);
      let voice = '';
      if (SAMPLES[styleId].voice && b.project.voice) {
        // A sample that opens with a voice-over has one clip per beat and runs exactly as long as its beats.
        const end = beats[beats.length - 1].end;
        if (b.project.voice.clips.length !== beats.length) throw new Error(`${styleId}: ${b.project.voice.clips.length} voice clips for ${beats.length} beats`);
        if (Math.abs(m.duration - end) > 0.05) throw new Error(`${styleId}: the scene runs ${m.duration}s but the beats end at ${end}s`);
        voice = ` voiced by ${b.project.voice.voice_name}`;
      }
      // The generated previews of the explainer-video collection are counted, not listed one by one.
      if (SAMPLES[styleId].generated) { previews += 1; slowest = Math.max(slowest, res.msPerFrame); continue; }
      lines.push(`${styleId.replace('style-', '')} ${m.duration}s ${res.msPerFrame}ms${voice}`);
    }
    if (previews) lines.push(`and ${previews} generated previews of the explainer-video collection, slowest ${slowest}ms a frame`);
    return lines.join(', ');
  });
  let voiced = '';
  await step('the voices on this computer are listed and speak', async () => {
    const { services } = await call('voice_services');
    const system = services.find((x) => x.id === 'system');
    if (!system || !system.ready) return `no system voice here: ${system ? system.note : 'service missing'}`;
    const voices = await call('list_voices', { provider: 'system' });
    if (!voices.length) throw new Error('the system lists no voices');
    const langs = [...new Set(voices.map((v) => v.languages[0]))];
    const pick = voices.find((v) => /^en/i.test(v.languages[0])) || voices[0];
    const bytes = new Uint8Array(await call('voice_sample', { provider: 'system', voiceId: pick.id, language: pick.languages[0], text: 'This is how your story will sound.', pace: 1, url: null }));
    const head = String.fromCharCode(...bytes.slice(0, 4)) + String.fromCharCode(...bytes.slice(8, 12));
    if (head !== 'RIFFWAVE' || bytes.length < 8000) throw new Error(`not a WAV clip: ${head}, ${bytes.length} bytes`);
    const audio = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
    const seconds = await new Promise((resolve, reject) => { audio.onloadedmetadata = () => resolve(audio.duration); audio.onerror = () => reject(new Error('the page cannot play the clip')); setTimeout(() => reject(new Error('the clip did not load in the page')), 5000); });
    voiced = pick.id;
    return `${voices.length} voices in ${langs.length} languages (${langs.slice(0, 8).join(', ')}${langs.length > 8 ? ', …' : ''}); ${pick.name} spoke ${seconds.toFixed(1)}s`;
  });
  await step('a voice-over is made for the short and fits the beats', async () => {
    if (!voiced) return 'skipped: no system voice';
    const { project } = await call('get_project', { id: projectId });
    project.script = { title: 'Self-test', logline: '', cta: '', beats: [
      { start: 0, end: 0.7, role: 'hook', voice: 'Why does a minute have sixty seconds?', screen: 'WHY 60?', visual: '' },
      { start: 0.7, end: 1.4, role: 'point', voice: 'Because sixty divides cleanly by twelve different numbers.', screen: 'TWELVE WAYS', visual: '' },
    ] };
    await call('save_project', { project });
    const voices = await call('list_voices', { provider: 'system' });
    const pick = voices.find((v) => v.id === voiced);
    let progress = 0;
    const off = await window.__TAURI__.event.listen('voice:progress', () => { progress += 1; });
    const out = await call('voice_generate', { projectId, job: 'selftest-voice', request: { provider: 'system', voice_id: pick.id, voice_name: pick.name, language: pick.languages[0], pace: 1, volume: 1 } });
    off();
    const v = out.project.voice;
    if (!v || v.clips.length !== 2) throw new Error('expected two spoken lines');
    for (const c of v.clips) {
      const b = out.project.script.beats[c.beat];
      if (!(c.seconds > 0.4) || b.end - b.start < c.seconds + 0.2) throw new Error(`line ${c.beat + 1} does not fit its beat`);
    }
    const files = (await call('get_project', { id: projectId })).assets.filter((x) => /^voice-\d+\.wav$/.test(x.name));
    if (files.length !== 2 || !out.timing_changed || progress < 2) throw new Error(`files ${files.length}, timing changed ${out.timing_changed}, progress events ${progress}`);
    return `${v.clips.map((c) => `${c.seconds.toFixed(1)}s`).join(' + ')} spoken by ${v.voice_name}; beats now end at ${out.project.script.beats.map((b) => b.end).join(' and ')}s`;
  });
  await step('export one second to MP4 through ffmpeg', async () => {
    const ff = await call('ffmpeg_status');
    const started = await call('render_start', { projectId, width: meta.width, height: meta.height, fps: meta.fps, duration: 1, format: 'jpeg' });
    for (let i = 0; i < started.frames; i++) {
      const frame = await player.renderFrame(i + 60, 'image/jpeg', 0.92);
      await callRaw('render_frame', new Uint8Array(frame), { 'x-rw-job': started.job });
    }
    const rec = await call('render_finish', { job: started.job });
    if (!(rec.bytes > 5000)) throw new Error(`file too small: ${rec.bytes}`);
    return `ffmpeg ${ff.version}: ${started.frames} frames${voiced ? ' with the voice-over' : ''} -> ${rec.bytes} bytes at ${rec.file}`;
  });
  let video = null;
  await step('the avatar story sample is exported in full, with its voice-over', async () => {
    if (!(app && app.info && app.info.selftest_video)) return 'skipped: no video was asked for';
    const { openSample } = await import('../sample.js');
    const pid = await openSample('style-avatar-story');
    const b = await call('get_project', { id: pid });
    // The player at the top of the page is the one that is on screen, which encoding frames needs.
    const m = await player.load(b.scene, [], 0, b.project.script.beats);
    const started = await call('render_start', { projectId: pid, width: m.width, height: m.height, fps: m.fps, duration: m.duration, format: 'jpeg' });
    for (let i = 0; i < started.frames; i++) {
      const frame = await player.renderFrame(i, 'image/jpeg', 0.92);
      await callRaw('render_frame', new Uint8Array(frame), { 'x-rw-job': started.job });
    }
    const rec = await call('render_finish', { job: started.job });
    video = rec.file;
    return `${started.frames} frames, ${m.duration}s, ${rec.bytes} bytes, ${b.project.voice ? `voiced by ${b.project.voice.voice_name}` : 'no voice'}`;
  });
  await step('clean up', async () => { if (projectId) await call('delete_project', { id: projectId }); return 'project deleted'; });

  const ok = steps.every((s) => s.ok);
  log.textContent += ok ? '\nall steps passed\n' : '\nsome steps failed\n';
  await call('dev_report', { report: JSON.stringify({ ok, steps }, null, 1), ok, video });
}
