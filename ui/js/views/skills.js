// Skills: what is installed, a catalog of skills found on GitHub, and adding skills from a
// repository, a .skill package or a folder.

import { call, openUrl } from '../api.js';
import { h, icon, swap, clear, toast, fail, errText, debounce, jobId, openDrawer, confirmDialog } from '../dom.js';
import { hasSample, posterUrl } from '../../samples/index.js';
import { openSample } from '../sample.js';

const KINDS = [
  ['style', 'Styles', 'How a scene looks and moves. One per short.'],
  ['script', 'Writing', 'Hooks, scripts, captions and story structure.'],
  ['design', 'Design', 'Typography, colour, layout and motion taste.'],
  ['social', 'Publishing', 'Titles, tags and platform know-how.'],
  ['knowledge', 'Other', 'Everything else Claude can read as background.'],
  ['core', 'Built into the Studio', 'The renderer contract. Always on.'],
];
const CATEGORIES = [['', 'All'], ['video', 'Video'], ['script', 'Writing'], ['audio', 'Voice and music'], ['image', 'Images'], ['design', 'Design'], ['social', 'Publishing']];
const SOURCE_KINDS = [['official', 'Tool makers'], ['creator', 'Creators'], ['aggregator', 'Collections']];
const NEEDS = { node: 'Node.js', python: 'Python', ffmpeg: 'ffmpeg', 'api-key': 'API key', browser: 'Browser' };

const state = { tab: 'library', q: '', category: '', kinds: ['official', 'creator'], featured: true, spec: '', scan: null };

export async function skillsView(root, app, arg) {
  if (arg && arg.tab) state.tab = arg.tab;
  let skills = await call('list_skills');
  let removed = await call('removed_skills').catch(() => []);
  let pack = await call('collection_status').catch(() => null);
  let info = null;
  const reload = async () => { skills = await call('list_skills'); removed = await call('removed_skills').catch(() => []); pack = await call('collection_status').catch(() => null); draw(); };
  const body = h('div', { class: 'vbody' });
  const tabs = h('div', { class: 'subtabs', role: 'tablist' });
  const installedFrom = (repo, path) => skills.find((s) => s.source.type === 'github' && s.source.repo === repo && s.source.path === path);

  const sourceLabel = (s) => (s.source.type === 'builtin' ? 'Built in' : s.source.type === 'local' ? 'From this computer' : s.source.repo);

  /** Delete a skill after asking. Built-in skills are hidden and can be restored. */
  async function remove(s, after) {
    const builtin = s.source.type === 'builtin';
    const ok = await confirmDialog({
      title: `Delete ${s.title || s.name}?`,
      message: builtin
        ? 'This skill is part of the Studio. It is taken out of your list, and "Restore built-in skills" on this screen brings it back.'
        : 'The skill is deleted from this computer. You can add it again later.',
      action: 'Delete skill',
    });
    if (!ok) return;
    try { await call('remove_skill', { id: s.id }); toast(`Deleted ${s.title || s.name}`); if (after) after(); await reload(); } catch (e) { fail(e); }
  }

  /** Ask what to do with incoming skills whose name is taken. Resolves with the choices, or null. */
  function askAboutExisting(items) {
    return new Promise((resolve) => {
      const root = document.getElementById('drawer-root');
      const done = (v) => { clear(root); resolve(v); };
      const answers = new Map(items.map((i) => [i.key, { key: i.key, action: 'rename', name: i.suggestion }]));
      const block = (i) => {
        const a = answers.get(i.key);
        const pick = (value, disabled) => h('input', { type: 'radio', name: `skill-${i.key}`, value, checked: a.action === value, disabled: !!disabled, onChange: () => { a.action = value; } });
        const keepBoth = pick('rename');
        const name = h('input', { class: 'input', value: a.name, spellcheck: 'false', 'aria-label': `Name for the new ${i.title}`,
          onInput: (e) => { a.name = e.target.value; }, onFocus: () => { a.action = 'rename'; keepBoth.checked = true; } });
        return h('div', { class: 'conflict' },
          h('div', null, h('b', null, i.title), h('span', { class: 'muted' }, ` in ${i.from}`)),
          h('label', { class: i.existing.builtin ? 'check off' : 'check' }, pick('replace', i.existing.builtin),
            h('span', null, i.existing.builtin ? 'Replace: not possible, the one you have is built into the Studio' : `Replace the “${i.existing.title}” you have`)),
          h('label', { class: 'check' }, keepBoth, h('span', { style: { flex: 'none' } }, 'Keep both, and name the new one'), name),
          h('label', { class: 'check' }, pick('skip'), h('span', null, 'Skip it')));
      };
      const ok = h('button', { class: 'btn primary', onClick: () => done([...answers.values()].map((a) => ({ key: a.key, action: a.action, name: a.action === 'rename' ? a.name : null }))) }, 'Continue');
      swap(root,
        h('div', { class: 'scrim', onClick: () => done(null) }),
        h('div', { class: 'dialog wide', role: 'dialog', 'aria-label': 'Skills with the same name' },
          h('h2', null, items.length === 1 ? `“${items[0].title}” is already in your skills` : `${items.length} of these skills are already in your list`),
          h('p', { class: 'muted' }, 'Replace the one you have, or keep both by giving the new one another name.'),
          h('div', null, items.map(block)),
          h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => done(null) }, 'Cancel'), ok)));
      ok.focus();
    });
  }

  /** Add skills from package files ('file') or a folder ('folder'), then show them in the list. */
  async function importFrom(kind, button) {
    const label = button ? [...button.childNodes] : [];
    const busy = (on) => {
      if (!button || !button.isConnected) return;
      button.disabled = on;
      if (on) swap(button, h('span', { class: 'spin' }), 'Adding…'); else swap(button, ...label);
    };
    try {
      const picked = await call('pick_skills', { from: kind });
      if (!picked) return;
      const taken = picked.items.filter((i) => i.existing);
      let choices = picked.items.filter((i) => !i.existing).map((i) => ({ key: i.key, action: 'add', name: null }));
      if (taken.length) {
        const answers = await askAboutExisting(taken);
        if (!answers) return;
        choices = choices.concat(answers);
      }
      busy(true);
      const added = await call('import_picked_skills', { token: picked.token, choices });
      toast(added.length === 0 ? 'Nothing was added' : added.length === 1 ? `Added ${added[0].title || added[0].name}` : `Added ${added.length} skills`);
      if (added.length) state.tab = 'library';
      await reload();
    } catch (e) {
      fail(e);
      busy(false);
    }
  }

  function read(s) {
    const text = h('pre', { class: 'md selectable' }, 'Loading…');
    call('read_skill', { id: s.id, file: null }).then((t) => { text.textContent = t; }, (e) => { text.textContent = errText(e); });
    openDrawer({
      title: s.title || s.name,
      sub: sourceLabel(s) + (s.license ? `, licence: ${s.license}` : ''),
      body: [
        hasSample(s.id) ? h('div', { class: 'withposter' },
          h('div', { class: 'poster' }, h('img', { src: posterUrl(s.id), alt: `A frame from the ${s.title || s.name} sample`, onError: (e) => e.target.remove() })),
          h('p', null, s.description)) : h('p', null, s.description),
        s.needs.length ? h('p', { class: 'note warn' }, `These instructions were written for other tools (${s.needs.map((n) => NEEDS[n] || n).join(', ')}). The Studio cannot run those, so Claude uses this skill for its ideas and advice only.`) : null,
        s.source.type === 'github' ? h('p', { class: 'hint' }, 'This text comes from someone else\'s repository. Read it before you switch it on: Claude follows what a skill says.') : null,
        s.files.length > 1 ? h('p', { class: 'hint' }, `${s.files.length} files. Markdown and text files are read by Claude; scripts and other files are kept but never run.`) : null,
        text,
      ],
      footer: (close) => [
        hasSample(s.id) ? h('button', { class: 'btn primary', onClick: async (e) => { e.currentTarget.disabled = true; try { const pid = await openSample(s.id); close(); app.go('studio', pid); } catch (err) { fail(err); } } }, icon('play'), 'Open the sample') : null,
        s.source.type === 'github' ? h('button', { class: 'btn', onClick: () => openUrl(`https://github.com/${s.source.repo}`).catch(fail) }, icon('link'), 'Open the repository') : null,
        s.kind !== 'core' ? h('button', { class: 'btn danger', onClick: () => remove(s, close) }, icon('trash'), 'Delete') : null,
      ],
    });
  }

  function library() {
    const groups = KINDS.map(([kind, label, hint]) => [label, hint, skills.filter((s) => s.kind === kind)]).filter((g) => g[2].length);
    const addBar = h('div', { class: 'addbar' },
      h('button', { class: 'btn', onClick: (e) => importFrom('file', e.currentTarget) }, icon('plus'), 'Add a .skill or .zip file'),
      h('button', { class: 'btn', onClick: (e) => importFrom('folder', e.currentTarget) }, icon('folder'), 'Add a folder'),
      h('span', { class: 'hint' }, 'A skill is a folder with a SKILL.md file, or a .skill package of one.'));
    const restore = removed.length ? h('p', { class: 'note', style: { marginTop: '22px' } },
      `${removed.length} built-in skill${removed.length === 1 ? ' is' : 's are'} deleted: ${removed.map((r) => r.title || r.name).join(', ')}. `,
      h('button', { class: 'btn small', style: { marginLeft: '8px' }, onClick: async () => { try { await call('restore_builtin_skills'); toast('Built-in skills restored'); await reload(); } catch (e) { fail(e); } } }, icon('undo'), 'Restore built-in skills')) : null;
    // The bundled explainer-video collection: add what is missing, or take all of it out again.
    const collection = pack && pack.total ? h('p', { class: 'note', style: { marginTop: '14px' } },
      `Explainer video collection: ${pack.installed} of ${pack.total} style guides are in your library. They are written guidance from the open-source explainer-video project, without samples. `,
      pack.installed < pack.total ? h('button', { class: 'btn small', style: { marginLeft: '8px' }, onClick: async (e) => { e.currentTarget.disabled = true; try { await call('collection_add'); toast('Collection added'); await reload(); } catch (err) { fail(err); } } }, icon('plus'), 'Add the rest') : null,
      pack.installed ? h('button', { class: 'btn small quiet', style: { marginLeft: '8px' }, onClick: async (e) => { e.currentTarget.disabled = true; try { const n = await call('collection_remove'); toast(`${n} removed`); await reload(); } catch (err) { fail(err); } } }, 'Remove them all') : null) : null;
    return [addBar, collection, ...groups.map(([label, hint, list]) => [
      h('div', { class: 'group-h' }, h('h3', null, label), h('span', null, hint)),
      h('div', { class: 'rows' }, list.map((s) =>
        h('div', { class: 'r click', style: { gridTemplateColumns: '44px minmax(0, 220px) minmax(0, 1fr) minmax(0, 190px) 34px' }, onClick: () => read(s) },
          h('input', { type: 'checkbox', class: 'switch', checked: s.enabled, disabled: s.kind === 'core', 'aria-label': `Use ${s.title || s.name}`,
            onClick: (e) => e.stopPropagation(),
            onChange: async (e) => { try { await call('set_skill_enabled', { id: s.id, enabled: e.target.checked }); s.enabled = e.target.checked; } catch (err) { e.target.checked = !e.target.checked; fail(err); } } }),
          h('div', { class: 'name' }, s.title || s.name),
          h('div', { class: 'desc' }, s.description),
          h('div', null, h('div', { class: 'meta' }, sourceLabel(s)),
            s.needs.length ? h('div', { class: 'tags', style: { marginTop: '4px' } }, h('span', { class: 'tag warn', title: 'Written for other tools; used as guidance only' }, 'Guidance only')) : null),
          s.kind === 'core' ? h('span') : h('button', { class: 'iconbtn', title: `Delete ${s.title || s.name}`, 'aria-label': `Delete ${s.title || s.name}`, onClick: (e) => { e.stopPropagation(); remove(s); } }, icon('trash'))))),
    ]), restore];
  }

  // ---- Discover
  const results = h('div');
  const search = debounce(async () => {
    try {
      const page = await call('catalog_search', { query: { text: state.q, category: state.category || null, kinds: state.kinds, featured: state.featured && !state.q, repo: null, offset: 0, limit: 80 } });
      swap(results,
        h('p', { class: 'hint', style: { marginBottom: '10px' } }, state.featured && !state.q ? `${page.total} good places to start. Search or pick a category to see everything.` : `${page.total} skill${page.total === 1 ? '' : 's'}${page.total > page.items.length ? `, showing the first ${page.items.length}` : ''}.`),
        page.items.length ? h('div', { class: 'rows' }, page.items.map((c) => {
          const have = installedFrom(c.repo, c.path);
          const btn = have ? h('span', { class: 'tag ok' }, 'Installed')
            : h('button', { class: 'btn small', onClick: async (e) => {
                const b = e.currentTarget;
                b.disabled = true;
                swap(b, h('span', { class: 'spin' }), 'Installing');
                try {
                  const added = await call('github_install', { repo: c.repo, reference: c.ref, paths: [c.path], job: jobId('gh') });
                  skills = await call('list_skills');
                  toast(`Installed ${added.map((s) => s.title || s.name).join(', ')}`);
                  drawTabs();
                  search.flush();
                } catch (err) { b.disabled = false; swap(b, 'Install'); fail(err); }
              } }, 'Install');
          return h('div', { class: 'r', style: { gridTemplateColumns: 'minmax(0, 230px) minmax(0, 1fr) minmax(0, 200px) 96px' } },
            h('div', null, h('div', { class: 'name' }, c.name), h('button', { class: 'link meta', onClick: () => openUrl(`https://github.com/${c.repo}/tree/${c.ref}/${c.path}`).catch(fail) }, c.repo)),
            h('div', { class: 'desc' }, c.description),
            h('div', { class: 'tags' }, c.needs.filter((n) => NEEDS[n]).map((n) => h('span', { class: 'tag', title: 'What the skill\'s own instructions rely on' }, NEEDS[n])), h('span', { class: 'tag' }, c.license)),
            h('div', { style: { textAlign: 'right' } }, btn));
        })) : h('div', { class: 'empty' }, h('h2', null, 'Nothing matches'), h('p', null, 'Try a broader word, another category, or include collections. Any repository can also be installed from the GitHub tab.')));
    } catch (e) { swap(results, h('p', { class: 'note bad' }, errText(e))); }
  }, 180);

  function discover() {
    const seg = h('div', { class: 'seg' }, CATEGORIES.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(state.category === v), onClick: () => { state.category = v; state.featured = false; draw(); } }, l)));
    const kinds = h('div', { class: 'inline' }, SOURCE_KINDS.map(([v, l]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.kinds.includes(v), onChange: (e) => { state.kinds = e.target.checked ? [...state.kinds, v] : state.kinds.filter((k) => k !== v); search(); } }), l)));
    const box = h('input', { class: 'input search', type: 'search', placeholder: 'Search: remotion, hooks, voice-over, captions…', value: state.q, onInput: (e) => { state.q = e.target.value; search(); } });
    search.flush();
    return [
      h('p', { class: 'lede muted', style: { maxWidth: '86ch', marginBottom: '14px' } },
        info ? `An index of ${info.total} skills for making videos, picked out of ${info.sources.reduce((n, s) => n + s.skills_in_repo, 0).toLocaleString()} found in ${info.sources.length} public GitHub repositories (indexed ${info.generated}). ` : '',
        'Installing downloads the skill from its repository. Each one keeps its own licence. Many were written for other tools such as Remotion; the Studio uses those as guidance for Claude and does not run their scripts.'),
      h('div', { class: 'toolbar' }, box, seg),
      h('div', { class: 'toolbar' }, h('span', { class: 'label' }, 'Published by'), kinds,
        h('label', { class: 'check', style: { marginLeft: 'auto' } }, h('input', { type: 'checkbox', checked: state.featured, onChange: (e) => { state.featured = e.target.checked; search(); } }), 'Starting points only')),
      results,
    ];
  }

  // ---- GitHub
  function github() {
    const scanBox = h('div');
    const input = h('input', { class: 'input', placeholder: 'owner/repo, or a GitHub link to a repository or folder', value: state.spec, spellcheck: 'false', onInput: (e) => { state.spec = e.target.value; },
      onKeydown: (e) => { if (e.key === 'Enter') scan(); } });
    const go = h('button', { class: 'btn primary', onClick: () => scan() }, icon('search'), 'Look for skills');

    const showScan = () => {
      const sc = state.scan;
      if (!sc) return swap(scanBox);
      const picked = new Set(sc.skills.length <= 3 ? sc.skills.map((s) => s.path) : []);
      const install = h('button', { class: 'btn primary', onClick: async () => {
        install.disabled = true;
        swap(install, h('span', { class: 'spin' }), 'Installing');
        try {
          const added = await call('github_install', { repo: sc.repo, reference: sc.reference, paths: [...picked], job: jobId('gh') });
          skills = await call('list_skills');
          toast(`Installed ${added.length} skill${added.length === 1 ? '' : 's'}`);
          state.tab = 'library';
          draw();
        } catch (e) { fail(e); paint(); }
      } });
      const paint = () => { install.disabled = !picked.size; swap(install, picked.size ? `Install ${picked.size} skill${picked.size === 1 ? '' : 's'}` : 'Tick the skills to install'); };
      paint();
      swap(scanBox,
        h('div', { class: 'group-h' }, h('h3', null, sc.repo), h('span', null, `${sc.skills.length} skill${sc.skills.length === 1 ? '' : 's'} found${sc.path ? ` under ${sc.path}` : ''}`), h('span', { style: { marginLeft: 'auto' } }, install)),
        h('div', { class: 'rows' }, sc.skills.map((s) => {
          const have = installedFrom(sc.repo, s.path);
          return h('label', { class: 'r click', style: { gridTemplateColumns: '26px minmax(0, 240px) minmax(0, 1fr) 150px' } },
            h('input', { type: 'checkbox', checked: picked.has(s.path), onChange: (e) => { e.target.checked ? picked.add(s.path) : picked.delete(s.path); paint(); } }),
            h('div', null, h('div', { class: 'name' }, s.name), h('div', { class: 'meta' }, s.path || '(repository root)')),
            h('div', { class: 'desc' }, s.description || 'No description.'),
            h('div', { class: 'meta' }, `${s.files} file${s.files === 1 ? '' : 's'}`, have ? ', installed (will update)' : ''));
        })));
    };

    async function scan() {
      if (!state.spec.trim()) { input.focus(); return; }
      go.disabled = true;
      swap(go, h('span', { class: 'spin' }), 'Downloading the repository…');
      try {
        state.scan = await call('github_scan', { spec: state.spec.trim(), job: jobId('gh') });
      } catch (e) { state.scan = null; fail(e); }
      go.disabled = false;
      swap(go, icon('search'), 'Look for skills');
      showScan();
    }

    showScan();
    return [
      h('section', { class: 'section', style: { maxWidth: '860px' } },
        h('h2', null, 'Install from any GitHub repository'),
        h('p', { class: 'lede' }, 'A skill is a folder with a SKILL.md file. Paste a public repository and the Studio lists every skill in it. Nothing in the repository is run.'),
        h('div', { class: 'inline' }, h('div', { class: 'grow' }, input), go),
        h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Examples: remotion-dev/skills, vyralcontent/content-skills, https://github.com/anthropics/skills/tree/main/skills/algorithmic-art')),
      scanBox,
      h('section', { class: 'section', style: { maxWidth: '860px' } },
        h('h2', null, 'Add a skill from this computer'),
        h('p', { class: 'lede' }, 'Add a .skill file (the package Claude\'s apps install; a .zip of a skill folder works too), or pick a folder. A folder can be one skill, or hold several skills or packages: all of them are found. Files are copied into the Studio and nothing in them is run.'),
        h('div', { class: 'inline' },
          h('button', { class: 'btn primary', onClick: (e) => importFrom('file', e.currentTarget) }, icon('plus'), 'Choose a .skill or .zip file'),
          h('button', { class: 'btn', onClick: (e) => importFrom('folder', e.currentTarget) }, icon('folder'), 'Choose a folder'))),
      info ? h('section', { class: 'section' },
        h('h2', null, 'Repositories in the catalog'),
        h('p', { class: 'lede' }, 'Where the Discover list comes from. Open one here to see all of its skills, not only the video-related ones.'),
        h('div', { class: 'rows' }, info.sources.map((s) => h('div', { class: 'r', style: { gridTemplateColumns: 'minmax(0, 1fr) 130px 120px 150px 92px' } },
          h('div', { class: 'name' }, s.repo),
          h('div', { class: 'meta' }, { official: 'Tool maker', creator: 'Creator', aggregator: 'Collection' }[s.kind] || s.kind),
          h('div', { class: 'meta' }, s.license),
          h('div', { class: 'meta num' }, `${s.skills_in_repo.toLocaleString()} skills, ${s.indexed} listed`),
          h('button', { class: 'btn small', onClick: () => { state.spec = s.repo; draw(); document.querySelector('.vbody').scrollTop = 0; } }, 'Browse'))))) : null,
    ];
  }

  function drawTabs() {
    const user = skills.filter((s) => s.source.type !== 'builtin').length;
    swap(tabs, [['library', 'Installed', skills.length], ['discover', 'Discover', info ? info.total : null], ['github', 'Add skills', null]].map(([key, label, n]) =>
      h('button', { role: 'tab', 'aria-selected': String(state.tab === key), onClick: () => { state.tab = key; draw(); } }, label, n !== null ? h('span', { class: 'count' }, String(n)) : null)));
    void user;
  }
  function draw() {
    drawTabs();
    swap(body, state.tab === 'library' ? library() : state.tab === 'discover' ? discover() : github());
  }

  swap(root,
    h('header', { class: 'vh' }, h('h1', null, 'Skills'),
      h('p', { class: 'sub' }, 'Skills are instruction packs Claude reads before it writes. Styles shape the picture; the others sharpen scripts, design and post details.')),
    tabs, body);
  draw();
  call('catalog_info').then((i) => { info = i; draw(); }).catch(() => {});
}
