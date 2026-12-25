// Accounts: connect YouTube, TikTok and Instagram. Each needs a developer app that you
// create once on the platform; the steps are listed next to the form.

import { call, openUrl } from '../api.js';
import { shortsPanel } from './projects.js';
import { h, icon, swap, toast, fail, fmtAgo, jobId, copyText, confirmDialog } from '../dom.js';

const GUIDE = {
  youtube: {
    idLabel: 'Client ID', secretLabel: 'Client secret',
    console: ['Google Cloud credentials', 'https://console.cloud.google.com/apis/credentials'],
    steps: [
      ['In Google Cloud, create a project and enable ', ['b', 'YouTube Data API v3'], '.'],
      ['Set up the OAuth consent screen and add your own Google account as a test user.'],
      ['Create an OAuth client ID. Type ', ['b', 'Desktop app'], ' works as it is. For type Web application, add the redirect address shown here.'],
      ['Paste the client ID and secret, save, then connect.'],
    ],
    notes: [
      'A vertical or square video of up to three minutes becomes a Short on its own; there is nothing extra to set.',
      'While the consent screen is in Testing, Google ends the sign-in after 7 days and you connect again.',
      'A new Google Cloud project can upload about 100 videos a day.',
    ],
  },
  tiktok: {
    idLabel: 'Client key', secretLabel: 'Client secret',
    console: ['TikTok for Developers', 'https://developers.tiktok.com/apps'],
    steps: [
      ['Create an app on TikTok for Developers and add ', ['b', 'Login Kit'], ' and ', ['b', 'Content Posting API'], ' (turn on Direct Post).'],
      ['In Login Kit, choose Desktop and add the redirect address shown here.'],
      ['Add the scopes ', ['code', 'user.info.basic'], ', ', ['code', 'video.publish'], ' and ', ['code', 'video.upload'], '.'],
      ['Paste the client key and secret, save, then connect.'],
    ],
    notes: [
      'Until TikTok has audited the app, posts made through it are private: the TikTok account must be set to private and the post to "Only me".',
      '"Send as a draft" puts the video in your TikTok inbox so you finish and post it in the TikTok app.',
    ],
  },
  instagram: {
    idLabel: 'App ID', secretLabel: 'App secret',
    console: ['Meta for Developers', 'https://developers.facebook.com/apps'],
    steps: [
      ['Switch the Instagram account to a professional account (Business or Creator) and link it to a Facebook Page you manage.'],
      ['Create a Business app on Meta for Developers and add ', ['b', 'Instagram'], ' with ', ['b', 'Facebook Login for Business'], '.'],
      ['Leave the app in ', ['b', 'Development'], ' mode. Meta only allows the localhost redirect in that mode, and it works for people with a role on the app.'],
      ['Paste the app ID and secret, save, then connect. Tick the Page and the Instagram account when Facebook asks.'],
    ],
    notes: [
      'Reels are uploaded straight from this computer through the Page that the Instagram account is linked to.',
      'A Meta sign-in lasts about 60 days; after that you connect again.',
    ],
  },
};

const rich = (parts) => parts.map((p) => (Array.isArray(p) ? h(p[0], null, p[1]) : p));

export async function connectionsView(root, app, arg) {
  let list = await call('connections');
  const body = h('div', { class: 'vbody' });
  let waiting = null; // { platform, job }


  async function refresh() {
    list = await call('connections');
    draw();
  }

  function block(c) {
    const g = GUIDE[c.platform];
    const idInput = h('input', { class: 'input', value: c.client_id, spellcheck: 'false', autocomplete: 'off' });
    const secretInput = h('input', { class: 'input', type: 'password', placeholder: c.has_secret ? 'Saved. Type a new one to replace it.' : '', autocomplete: 'off' });
    const portInput = h('input', { class: 'input num', type: 'number', min: '1024', max: '65535', value: String(c.redirect_port) });
    const busy = waiting && waiting.platform === c.platform;

    const save = async (quiet) => {
      await call('save_connection', { platform: c.platform, clientId: idInput.value.trim(), clientSecret: secretInput.value || null, redirectPort: Number(portInput.value) || null });
      if (!quiet) { toast(`${c.label} app details saved`); await refresh(); }
    };
    const connect = async () => {
      try {
        await save(true);
        waiting = { platform: c.platform, job: jobId('connect') };
        draw();
        const account = await call('connect', { platform: c.platform, job: waiting.job });
        toast(`Connected ${c.label}: ${account.handle || account.name}`);
      } catch (e) { fail(e); }
      waiting = null;
      await refresh();
    };
    const disconnect = async () => {
      if (!(await confirmDialog({ title: `Disconnect ${c.label}?`, message: 'The saved sign-in is removed from this computer. Your app details stay, and nothing changes on the platform.', action: 'Disconnect', danger: false }))) return;
      try { await call('disconnect', { platform: c.platform }); toast(`${c.label} disconnected`); await refresh(); } catch (e) { fail(e); }
    };

    const expires = c.token_expires_at && c.platform === 'instagram'
      ? (c.token_expires_at * 1000 < Date.now() ? 'The sign-in has expired. Connect again.' : `Signed in until ${new Date(c.token_expires_at * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`)
      : null;

    return h('section', { class: 'conn' },
      h('div', null,
        h('h2', null, c.label),
        h('div', { class: 'who' },
          c.account ? [h('span', { class: 'tag ok' }, 'Connected'), h('b', null, c.account.handle || c.account.name), c.account.handle && c.account.name !== c.account.handle ? h('span', null, c.account.name) : null, h('span', { class: 'muted' }, fmtAgo(c.account.connected_at))]
            : h('span', { class: 'tag' }, 'Not connected')),
        expires ? h('p', { class: 'hint', style: { marginBottom: '10px' } }, expires) : null,
        h('ol', null, g.steps.map((s) => h('li', null, rich(s)))),
        h('p', { style: { margin: '12px 0 10px' } }, h('button', { class: 'link', onClick: () => openUrl(g.console[1]).catch(fail) }, `Open ${g.console[0]}`)),
        g.notes.map((n) => h('p', { class: 'note', style: { marginTop: '8px' } }, n))),
      h('div', { class: 'stack' },
        h('label', { class: 'field' }, h('span', null, g.idLabel), idInput),
        h('label', { class: 'field' }, h('span', null, g.secretLabel), secretInput, h('span', { class: 'hint' }, 'Kept in this computer\'s credential store, not in a file.')),
        h('div', { class: 'field' }, h('span', null, 'Redirect address to register on the platform'),
          h('div', { class: 'copyline' }, h('span', null, c.redirect_uri), h('button', { class: 'iconbtn', title: 'Copy', 'aria-label': 'Copy the redirect address', onClick: () => copyText(c.redirect_uri) }, icon('copy')))),
        h('label', { class: 'field', style: { maxWidth: '180px' } }, h('span', null, 'Port'), portInput, h('span', { class: 'hint' }, 'Change it only if another program uses this port. Save to update the address.')),
        busy
          ? h('div', { class: 'stack tight' },
              h('div', { class: 'inline' }, h('span', { class: 'spin' }), h('b', null, `Finish signing in to ${c.label} in your browser…`)),
              h('p', { class: 'hint' }, 'A browser tab opened with the platform\'s own sign-in page. Reelwright never sees your password. This waits up to five minutes.'),
              h('div', null, h('button', { class: 'btn', onClick: () => call('cancel', { job: waiting.job }) }, 'Stop waiting')))
          : h('div', { class: 'inline' },
              h('button', { class: 'btn', disabled: !!waiting, onClick: () => save(false).catch(fail) }, 'Save'),
              h('button', { class: 'btn primary', disabled: !!waiting, onClick: connect }, c.account ? 'Connect again' : `Connect ${c.label}`),
              c.account ? h('button', { class: 'btn quiet', disabled: !!waiting, onClick: disconnect }, 'Disconnect') : null)));
  }

  function draw() {
    swap(body, list.map(block));
  }

  // Two tabs: the connected accounts, and the shorts kept on this computer.
  let tab = arg === 'shorts' ? 'shorts' : 'accounts';
  let count = (await call('list_projects').catch(() => [])).length;
  const tabs = h('div', { class: 'subtabs', role: 'tablist' });
  const shorts = h('div', { class: 'vbody' });
  async function show() {
    if (tab === 'shorts') {
      const panel = await shortsPanel(app, show);
      count = panel.count;
      swap(shorts, panel.el);
    }
    body.hidden = tab !== 'accounts';
    shorts.hidden = tab !== 'shorts';
    swap(tabs, [['accounts', 'Accounts', null], ['shorts', 'Your shorts', count]].map(([key, label, n]) =>
      h('button', { role: 'tab', 'aria-selected': String(tab === key), onClick: () => { tab = key; show(); } }, label, n !== null ? h('span', { class: 'count' }, String(n)) : null)));
  }

  swap(root,
    h('header', { class: 'vh' }, h('h1', null, 'Accounts'),
      h('p', { class: 'sub' }, 'Posting uses each platform\'s official upload service through a developer app that belongs to you. It takes a few minutes per platform, once.')),
    tabs, body, shorts);
  draw();
  show();
  return () => { if (waiting) call('cancel', { job: waiting.job }).catch(() => {}); };
}
