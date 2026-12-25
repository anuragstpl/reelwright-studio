// Opening a style's sample as a new short.

import { call, callRaw } from './api.js';
import { loadSample } from '../samples/index.js';

// Samples marked `voice` are spoken with one of this computer's voices as they open. The sample
// still opens if there is no voice for the language or the speech fails.
async function narrate(projectId, language) {
  try {
    const want = /hindi/i.test(language) ? 'hi' : 'en';
    const voices = await call('list_voices', { provider: 'system' });
    const tagOf = (v) => (v.languages || []).find((l) => String(l).toLowerCase().startsWith(want));
    const voice = voices.find(tagOf);
    if (!voice) return;
    const request = { provider: 'system', voice_id: voice.id, voice_name: voice.name, language: tagOf(voice), pace: 1, volume: 1 };
    await call('voice_generate', { projectId, request, job: `sample-${Date.now()}` });
  } catch (_) { /* no voice-over; the Sound tab can make one later */ }
}

/** Create a short from the sample of `styleId` and return its id. */
export async function openSample(styleId) {
  const s = await loadSample(styleId);
  const brief = { topic: '', audience: '', tone: '', language: 'English', duration: 30, notes: '', ...s.brief };
  // Opening the same sample again shows the copy that is already there, unless its scene was changed.
  const name = `${s.name} (sample)`;
  for (const p of (await call('list_projects')).filter((x) => x.style === styleId && x.name === name)) {
    const kept = await call('get_project', { id: p.id });
    if (kept.scene === s.scene) return p.id;
  }
  const project = await call('create_project', { name, brief, style: styleId });
  project.script = s.script;
  await call('save_project', { project });
  for (const a of s.assets) await callRaw('add_asset', a.bytes, { 'x-rw-project': project.id, 'x-rw-name': a.name });
  await call('save_scene', { id: project.id, code: s.scene });
  if (s.voice) await narrate(project.id, brief.language);
  return project.id;
}
