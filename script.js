const grid = document.querySelector('#apps');
const status = document.querySelector('#status');
const count = document.querySelector('#count');
const search = document.querySelector('#search');
const retry = document.querySelector('#retry');
let apps = [];
function render() {
  const query = search.value.trim().toLowerCase();
  const visible = apps.filter(app => `${app.name} ${app.description}`.toLowerCase().includes(query));
  grid.replaceChildren();
  count.textContent = `${apps.length} application${apps.length === 1 ? '' : 's'} in your library`;
  status.textContent = !apps.length ? 'Your library is ready. Add an app folder to applications/ and push to GitHub to see it here.' : !visible.length ? 'No matching apps. Try another search.' : '';
  for (const app of visible) {
    const card = document.createElement('a'); card.className = 'card'; card.href = app.url;
    const icon = document.createElement('img'); icon.src = app.icon; icon.alt = `${app.name} icon`; icon.loading = 'lazy';
    icon.addEventListener('error', () => { const initial = document.createElement('span'); initial.className = 'initial'; initial.setAttribute('aria-hidden', 'true'); initial.textContent = app.name.slice(0, 1); icon.replaceWith(initial); }, { once: true });
    const title = document.createElement('h3'); title.textContent = app.name;
    const desc = document.createElement('p'); desc.textContent = app.description || 'Ready when you are.';
    const open = document.createElement('span'); open.className = 'open'; open.textContent = 'Open application ↗';
    card.append(icon, title, desc, open); grid.append(card);
  }
}
async function load() {
  retry.hidden = true; status.textContent = 'Loading applications…';
  try {
    const response = await fetch('./apps.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Registry unavailable');
    const data = await response.json();
    if (!Array.isArray(data) || !data.every(app => /^[a-z0-9][a-z0-9_-]*$/i.test(app.id) && app.url === `applications/${app.id}/` && /^application-icons\/[a-z0-9_.-]+$/i.test(app.icon) && typeof app.name === 'string' && typeof app.description === 'string')) throw new Error('Invalid registry');
    apps = data; search.disabled = false; render();
  } catch { grid.replaceChildren(); search.disabled = true; count.textContent = 'Library unavailable'; status.textContent = 'We couldn’t load your apps. Please try again in a moment.'; retry.hidden = false; }
}
search.addEventListener('input', render); retry.addEventListener('click', load); load();
