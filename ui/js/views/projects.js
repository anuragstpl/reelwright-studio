import { call } from '../api.js';
import { h, icon, swap, fmtAgo, fail, confirmDialog, toast } from '../dom.js';
import { hasSample, posterUrl, sampleGroup, samplePalette, thumbUrl } from '../../samples/index.js';
import { openSample } from '../sample.js';

const STYLE_NAMES = {};

/** The person's own shorts, newest first, for the Accounts page. `after` runs when one has been deleted. */
export async function shortsPanel(app, after) {
  const [projects, skills] = await Promise.all([call('list_projects'), call('list_skills')]);
  for (const s of skills) STYLE_NAMES[s.id] = s.title || s.name;

  const remove = async (p, ev) => {
    ev.stopPropagation();
    const yes = await confirmDialog({ title: `Delete "${p.name}"?`, message: 'The script, scene, added files and exported videos in this short\'s folder are deleted from this computer. Posts already published stay online.', action: 'Delete short' });
    if (!yes) return;
    try {
      await call('delete_project', { id: p.id });
      if (app.projectId === p.id) app.projectId = null;
      toast('Short deleted');
      after();
    } catch (e) { fail(e); }
  };

  const stage = (p) => {
    if (p.posts) return h('span', { class: 'tag ok' }, `Posted ${p.posts}×`);
    if (p.renders) return h('span', { class: 'tag ok' }, 'Exported');
    if (p.has_scene) return h('span', { class: 'tag' }, 'Scene built');
    if (p.has_script) return h('span', { class: 'tag' }, 'Script written');
    return h('span', { class: 'tag' }, 'Brief');
  };

  const el = projects.length
    ? h('div', { class: 'rows' }, projects.map((p) =>
        h('div', { class: 'r click', style: { gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 2fr) 110px 120px 34px' }, tabindex: '0', role: 'button',
            onClick: () => app.go('studio', p.id), onKeydown: (e) => { if (e.key === 'Enter') app.go('studio', p.id); } },
          h('div', null, h('div', { class: 'name' }, p.name), h('div', { class: 'desc' }, p.topic || 'No topic yet')),
          h('div', { class: 'meta' }, STYLE_NAMES[p.style] || 'No style chosen'),
          h('div', null, stage(p)),
          h('div', { class: 'meta num' }, fmtAgo(p.updated_at)),
          h('button', { class: 'iconbtn', 'aria-label': `Delete ${p.name}`, title: 'Delete', onClick: (e) => remove(p, e) }, icon('trash')))))
    : h('div', { class: 'empty' },
        h('h2', null, 'No shorts yet'),
        h('p', null, 'A short starts as a brief. Claude writes the script, builds the scene in the style you pick, and the Studio exports an MP4 you can post to YouTube, TikTok and Instagram.'),
        h('button', { class: 'btn primary big', onClick: () => app.go('projects') }, icon('plus'), 'Start one from a style'));
  return { el, count: projects.length };
}

export async function projectsView(root, app) {
  const [projects, skills] = await Promise.all([call('list_projects'), call('list_skills')]);
  for (const s of skills) STYLE_NAMES[s.id] = s.title || s.name;
  const styles = skills.filter((s) => s.kind === 'style' && s.enabled);

  const create = async (style) => {
    try {
      const p = await call('create_project', { name: '', brief: null, style: style || (styles[0] && styles[0].id) || null });
      app.go('studio', p.id);
    } catch (e) { fail(e); }
  };

  const more = styles.filter((s) => !posterUrl(s.id));
  // The collection's styles are listed under its eight groups; anything else comes last.
  const byGroup = new Map();
  for (const s of more) {
    const g = sampleGroup(s.id) || { key: 'zz', title: 'Other style guides' };
    if (!byGroup.has(g.key)) byGroup.set(g.key, { title: g.title, list: [] });
    byGroup.get(g.key).list.push(s);
  }
  const grouped = [...byGroup.entries()].sort((x, y) => x[0].localeCompare(y[0]));
  swap(root,
    h('header', { class: 'vh' },
      h('h1', null, 'Shorts'),
      h('p', { class: 'sub' }, 'Pick a style to start a short, or open a sample to see one play.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onClick: () => app.go('connections', 'shorts') }, `Your shorts${projects.length ? ` (${projects.length})` : ''}`),
        h('button', { class: 'btn primary', onClick: () => create() }, icon('plus'), 'New short'))),
    h('div', { class: 'vbody' },
      styles.length ? h('section', { class: 'section' },
        h('h2', null, 'Styles'),
        h('p', { class: 'lede' }, 'Each style is a skill: instructions Claude follows when it designs the scene. Open a sample to see one play, or start a new short in that style.'),
        h('div', { class: 'sheet' }, styles.filter((s) => posterUrl(s.id)).map((s) => {
          const poster = posterUrl(s.id);
          const sample = async (e) => {
            const b = e.currentTarget;
            b.disabled = true;
            try { app.go('studio', await openSample(s.id)); } catch (err) { b.disabled = false; fail(err); }
          };
          return h('div', { class: 'tile' },
            h('div', { class: 'poster' }, poster ? h('img', { src: poster, alt: `A frame from the ${s.title || s.name} sample`, loading: 'lazy', onError: (e) => e.target.remove() }) : h('span', null, 'No sample')),
            h('b', null, s.title || s.name),
            h('p', { title: s.description }, s.description),
            h('div', { class: 'acts' },
              hasSample(s.id) ? h('button', { class: 'btn small', onClick: sample }, icon('play'), 'Open sample') : null,
              h('button', { class: 'btn small', onClick: () => create(s.id) }, 'New short')));
        })),
        more.length ? [
          h('h3', { style: { marginTop: '34px' } }, `${more.length} more styles`),
          h('p', { class: 'lede' }, 'Written style guides, such as the explainer-video collection. Claude follows the guide when it builds the scene. The collection\'s samples are generated previews: the style\'s palette, the motif of its group and what it is best for.'),
          grouped.map(([, g]) => [
            h('h4', { class: 'grouphead' }, g.title, h('small', null, ` ${g.list.length}`)),
            h('div', { class: 'morestyles' }, g.list.map((s) => {
              const colours = samplePalette(s.id), thumb = thumbUrl(s.id);
              const sample = async (e) => { const b = e.currentTarget; b.disabled = true; try { app.go('studio', await openSample(s.id)); } catch (err) { b.disabled = false; fail(err); } };
              // Inside a group the description does not need to repeat the group's name.
              const about = s.description.startsWith(`${g.title} - `) ? s.description.slice(g.title.length + 3) : s.description;
              return h('div', { class: `morestyle${thumb ? ' pic' : ''}`, title: about },
                thumb ? h('img', { src: thumb, alt: '', loading: 'lazy' }) : null,
                h('div', { class: 'info' },
                  colours ? h('div', { class: 'chips' }, colours.map((c) => h('i', { style: { background: c } }))) : null,
                  h('b', null, s.title || s.name), h('span', null, about),
                  h('div', { class: 'acts' },
                    hasSample(s.id) ? h('button', { class: 'btn small', onClick: sample }, icon('play'), 'Open sample') : null,
                    h('button', { class: 'btn small', onClick: () => create(s.id) }, 'New short'))));
            })),
          ]),
        ] : null) : null));
}
