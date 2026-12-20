const alternate = document.querySelector('.language a');
export function syncLanguageLink() {
  const target = new URL(alternate.href);
  target.search = location.search;
  target.hash = location.hash;
  alternate.href = target.href;
}
syncLanguageLink();
window.addEventListener('hashchange', syncLanguageLink);
window.addEventListener('pageshow', syncLanguageLink);

const dialog = document.querySelector('dialog');
const copy = document.querySelector('.copy');
const email = document.querySelector('.mail');
const title = dialog.querySelector('h2');
const defaultTitle = title.textContent;
const copyLabel = copy.textContent;
document.querySelectorAll('[data-discuss]').forEach(link => {
  link.addEventListener('click', event => {
    if (!dialog.showModal || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const topic = link.dataset.discuss || dialog.dataset.subject;
    title.textContent = link.dataset.discuss || defaultTitle;
    document.getElementById('mail').href = 'mailto:hello@gpaul.xyz?subject=' + encodeURIComponent(topic);
    copy.textContent = copyLabel;
    dialog.showModal();
  });
});
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(email.textContent);
    copy.textContent = copy.dataset.copied;
  } catch {
    const range = document.createRange();
    range.selectNodeContents(email);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    copy.textContent = copy.dataset.fallback;
  }
});

// Open the full article for old chapter links and for the browser's Back action.
function openChapter() {
  const target = document.getElementById(location.hash.slice(1));
  const article = target?.closest('details.long-read');
  if (article && !article.open) {
    article.open = true;
    target.scrollIntoView();
  }
}
openChapter();
window.addEventListener('hashchange', openChapter);

if (document.querySelector('.categories')) {
  const filters = document.querySelector('.categories');
  const cases = [...document.querySelectorAll('.case-tile')];
  const choices = [...filters.querySelectorAll('button')];
  const count = document.querySelector('.match-count');
  function selectCategory(value) {
    const active = choices.find(b => b.value === value) || choices[0];
    for (const choice of choices) choice.setAttribute('aria-pressed', choice === active);
    for (const item of cases) item.hidden = active.value !== 'all' && item.dataset.category !== active.value;
    count.textContent = count.dataset.label + ' ' + cases.filter(item => !item.hidden).length;
  }
  filters.hidden = false;
  selectCategory(new URLSearchParams(location.search).get('task'));
  filters.addEventListener('click', event => {
    const selected = event.target.closest('button');
    if (!selected) return;
    selectCategory(selected.value);
    const url = new URL(location.href);
    if (selected.value === 'all') url.searchParams.delete('task');
    else url.searchParams.set('task', selected.value);
    url.hash = 'projects';
    history.replaceState(null, '', url);
    syncLanguageLink();
  });
}
