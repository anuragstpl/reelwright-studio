import { call, openUrl } from '../api.js';
import { h, icon, swap, toast, fail, errText, fmtAgo, confirmDialog } from '../dom.js';

export async function settingsView(root, app) {
  let s = await call('get_settings');
  let models = null;
  let ffmpeg = null;
  let voice = null;
  const body = h('div', { class: 'vbody narrow' });

  const reload = async () => { s = await call('get_settings'); draw(); };
  const savePrefs = async (patch) => {
    const next = { defaultModel: s.default_model, ffmpegPath: s.ffmpeg_path, outputDir: s.output_dir, ...patch };
    await call('save_prefs', next);
    await reload();
  };
  const loadVoice = () => call('voice_services').then((v) => { voice = v; }, () => { voice = { services: [], azure_region: '' }; }).finally(draw);
  const checkFfmpeg = () => call('ffmpeg_status').then((f) => { ffmpeg = f; }, (e) => { ffmpeg = { error: errText(e) }; }).finally(draw);

  function keys() {
    const label = h('input', { class: 'input', placeholder: 'A name for this key, like "Personal" or "Client work"' });
    const key = h('input', { class: 'input', type: 'password', placeholder: 'sk-ant-…', autocomplete: 'off', spellcheck: 'false' });
    const add = async () => {
      try { await call('add_key', { label: label.value, key: key.value }); toast('Key saved'); models = null; await reload(); } catch (e) { fail(e); }
    };
    const test = async (k, btn) => {
      btn.disabled = true;
      swap(btn, h('span', { class: 'spin' }), 'Testing');
      try { const list = await call('list_models', { keyId: k.id }); models = list; toast(`The key works. It can use ${list.length} model${list.length === 1 ? '' : 's'}.`); } catch (e) { fail(e); }
      draw();
    };
    return h('section', { class: 'section' },
      h('h2', null, 'Claude API keys'),
      h('p', { class: 'lede' }, 'The Studio calls Claude with your own key, so usage is billed to your Claude account. Keys are kept in this computer\'s credential store. Keep several and pick which one is in use.'),
      s.keys.length ? h('div', { class: 'rows' }, s.keys.map((k) =>
        h('div', { class: 'r keyrow click', onClick: async () => { try { await call('set_active_key', { id: k.id }); models = null; await reload(); } catch (e) { fail(e); } } },
          h('span', { class: s.active_key === k.id ? 'radio on' : 'radio', role: 'radio', 'aria-checked': String(s.active_key === k.id), 'aria-label': `Use ${k.label}` }),
          h('div', null, h('div', { class: 'name' }, k.label), h('div', { class: 'meta' }, `Ends in ${k.hint}, added ${fmtAgo(k.created_at)}${s.active_key === k.id ? ', in use' : ''}`)),
          h('button', { class: 'btn small', onClick: (e) => { e.stopPropagation(); test(k, e.currentTarget); } }, 'Test'),
          h('button', { class: 'iconbtn', title: 'Remove this key', 'aria-label': `Remove ${k.label}`, onClick: async (e) => {
            e.stopPropagation();
            if (!(await confirmDialog({ title: `Remove "${k.label}"?`, message: 'The key is deleted from this computer. It keeps working elsewhere until you revoke it in the Claude Console.', action: 'Remove key' }))) return;
            try { await call('remove_key', { id: k.id }); await reload(); } catch (err) { fail(err); }
          } }, icon('trash')))))
        : h('p', { class: 'note warn' }, 'No key yet. Add one to let Claude write scripts and scenes.'),
      h('div', { class: 'stack', style: { marginTop: '16px', maxWidth: '560px' } },
        h('label', { class: 'field' }, h('span', null, 'Name'), label),
        h('label', { class: 'field' }, h('span', null, 'API key'), key),
        h('div', { class: 'inline' }, h('button', { class: 'btn primary', onClick: add }, icon('plus'), 'Add key'),
          h('button', { class: 'link', onClick: () => openUrl('https://platform.claude.com/').catch(fail) }, 'Create a key in the Claude Console'))));
  }

  function model() {
    const current = s.default_model || '';
    const options = Array.isArray(models) ? models : [];
    const select = h('select', { class: 'select', onChange: (e) => savePrefs({ defaultModel: e.target.value || null }).catch(fail) },
      h('option', { value: '', selected: !current }, `Not set (uses ${s.fallback_model})`),
      current && !options.some((m) => m.id === current) ? h('option', { value: current, selected: true }, current) : null,
      options.map((m) => h('option', { value: m.id, selected: m.id === current }, m.display_name ? `${m.display_name} (${m.id})` : m.id)));
    return h('section', { class: 'section' },
      h('h2', null, 'Default model'),
      h('p', { class: 'lede' }, 'Used for every short unless you pick another in the Studio. Larger models design richer scenes and cost more per run.'),
      h('div', { class: 'inline', style: { maxWidth: '560px' } }, h('div', { class: 'grow' }, select),
        h('button', { class: 'btn', disabled: !s.active_key, onClick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try { models = await call('list_models', { keyId: null }); } catch (err) { fail(err); }
          draw();
        } }, Array.isArray(models) ? 'Refresh the list' : 'Load models from Claude')),
      !s.active_key ? h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Add a key first; the list of models comes from Claude.') : null);
  }

  function voices() {
    const svc = (id) => (voice ? voice.services.find((x) => x.id === id) : null) || { ready: false, has_key: false, note: '' };
    const system = svc('system'), eleven = svc('elevenlabs'), azure = svc('azure');
    const keyInput = (has, placeholder) => h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: has ? 'A key is saved. Paste a new one to replace it.' : placeholder });
    const elevenKey = keyInput(eleven.has_key, 'Your ElevenLabs API key');
    const azureKey = keyInput(azure.has_key, 'A key of your Azure Speech resource');
    const azureRegion = h('input', { class: 'input', spellcheck: 'false', placeholder: 'For example southeastasia or eastus', value: voice ? voice.azure_region : '' });
    const save = async (provider, key, region) => {
      try { await call('save_voice_service', { provider, key, region }); toast(key === '' ? 'Key removed' : 'Saved'); await loadVoice(); } catch (e) { fail(e); }
    };
    const state = (x) => h('span', { class: x.ready ? 'tag ok' : 'tag warn' }, x.ready ? 'Ready' : 'Not set up');
    const remove = (provider, x) => (x.has_key ? h('button', { class: 'btn quiet danger', onClick: () => save(provider, '', null) }, icon('trash'), 'Remove key') : null);
    return h('section', { class: 'section' },
      h('h2', null, 'Voice services'),
      h('p', { class: 'lede' }, 'The voice-over can use the voices that come with this computer, which need no account, or a voice service with your own key. Usage is billed by that service. Keys are kept in this computer\'s credential store.'),
      !voice ? h('p', { class: 'hint inline' }, h('span', { class: 'spin' }), 'Looking for voices…') : h('div', { class: 'stack', style: { maxWidth: '560px', gap: '22px' } },
        h('div', { class: 'stack' },
          h('div', { class: 'inline' }, h('b', { class: 'grow' }, 'Voices on this computer'), state(system)),
          h('p', { class: 'hint' }, system.ready ? `Free and offline. ${voice.more_voices}` : system.note)),
        h('div', { class: 'stack' },
          h('div', { class: 'inline' }, h('b', { class: 'grow' }, 'ElevenLabs'), state(eleven)),
          h('p', { class: 'hint' }, 'Natural voices in many languages, each with a ready-made sample to listen to.'),
          h('label', { class: 'field' }, h('span', null, 'API key'), elevenKey),
          h('div', { class: 'inline' },
            h('button', { class: 'btn primary', onClick: () => { if (!elevenKey.value.trim()) { elevenKey.focus(); return; } save('elevenlabs', elevenKey.value, null); } }, 'Save key'),
            remove('elevenlabs', eleven),
            h('button', { class: 'link', onClick: () => openUrl('https://elevenlabs.io/').catch(fail) }, 'Get a key at elevenlabs.io'))),
        h('div', { class: 'stack' },
          h('div', { class: 'inline' }, h('b', { class: 'grow' }, 'Azure Speech'), state(azure)),
          h('p', { class: 'hint' }, 'Microsoft\'s neural voices, listed per language and region. Needs a Speech resource in your Azure subscription: its key and its region.'),
          h('label', { class: 'field' }, h('span', null, 'Key'), azureKey),
          h('label', { class: 'field' }, h('span', null, 'Region'), azureRegion),
          !azure.ready && azure.has_key ? h('p', { class: 'note warn' }, azure.note) : null,
          h('div', { class: 'inline' },
            h('button', { class: 'btn primary', onClick: () => { if (!azureKey.value.trim() && !azure.has_key) { azureKey.focus(); return; } save('azure', azureKey.value.trim() ? azureKey.value : null, azureRegion.value); } }, 'Save'),
            remove('azure', azure),
            h('button', { class: 'link', onClick: () => openUrl('https://portal.azure.com/').catch(fail) }, 'Open the Azure portal')))));
  }

  function exporting() {
    const path = h('input', { class: 'input', placeholder: 'Found automatically when ffmpeg is installed', value: s.ffmpeg_path || '', spellcheck: 'false' });
    return h('section', { class: 'section' },
      h('h2', null, 'Export'),
      h('p', { class: 'lede' }, 'Videos are encoded with ffmpeg, a free tool that must be installed on this computer.'),
      ffmpeg === null ? h('p', { class: 'hint inline' }, h('span', { class: 'spin' }), 'Looking for ffmpeg…')
        : ffmpeg.error ? h('p', { class: 'note bad' }, ffmpeg.error)
        : h('p', { class: 'note' }, `Found ffmpeg ${ffmpeg.version} at ${ffmpeg.path}`),
      h('div', { class: 'stack', style: { marginTop: '14px', maxWidth: '560px' } },
        h('label', { class: 'field' }, h('span', null, 'Path to ffmpeg, if it is not found'),
          h('div', { class: 'inline' }, h('div', { class: 'grow' }, path), h('button', { class: 'btn', onClick: async () => { try { await savePrefs({ ffmpegPath: path.value }); ffmpeg = null; draw(); checkFfmpeg(); } catch (e) { fail(e); } } }, 'Save and check'))),
        h('div', { class: 'field' }, h('span', null, 'Where exported videos go'),
          h('div', { class: 'copyline' }, h('span', null, s.output_dir || 'Each short\'s own folder (default)'),
            s.output_dir ? h('button', { class: 'iconbtn', title: 'Back to the default', 'aria-label': 'Use the default folder', onClick: () => savePrefs({ outputDir: null }).catch(fail) }, icon('x')) : null),
          h('div', null, h('button', { class: 'btn', onClick: async () => { try { const dir = await call('pick_folder'); if (dir) await savePrefs({ outputDir: dir }); } catch (e) { fail(e); } } }, icon('folder'), 'Choose a folder')))));
  }

  function about() {
    return h('section', { class: 'section' },
      h('h2', null, 'About'),
      h('dl', { class: 'kv', style: { fontSize: 'var(--t-13)', maxWidth: '760px' } },
        h('dt', null, 'Version'), h('dd', null, app.info.version),
        h('dt', null, 'Your data'), h('dd', { class: 'selectable' }, app.info.data_dir),
        h('dt', null, 'Fonts'), h('dd', null, 'Archivo, Anton, Fraunces, Fredoka, JetBrains Mono, Caveat, Noto Sans Devanagari and Courier Prime, each under the SIL Open Font License.')));
  }

  function draw() {
    swap(body, keys(), model(), voices(), exporting(), about());
  }

  swap(root, h('header', { class: 'vh' }, h('h1', null, 'Settings')), body);
  draw();
  checkFfmpeg();
  loadVoice();
}
