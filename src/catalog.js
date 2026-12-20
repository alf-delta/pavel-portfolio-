const filters = document.getElementById('filterPanel');
const choices = [...filters.querySelectorAll('[data-filter]')];
const entries = document.querySelectorAll('.case-card');
function applyFilters() {
    const active = choices.filter(choice => choice.getAttribute('aria-pressed') === 'true');
    for (const entry of entries) {
        const tags = entry.dataset.tags.split(' ');
        entry.hidden = active.length > 0 && !active.some(choice => tags.includes(choice.dataset.filter));
    }
}
filters.hidden = false;
filters.addEventListener('click', event => {
    const choice = event.target.closest('[data-filter]');
    if (choice) {
        choice.setAttribute('aria-pressed', choice.getAttribute('aria-pressed') !== 'true');
    } else if (event.target.id === 'reset-filters') {
        for (const button of choices) button.setAttribute('aria-pressed', 'false');
    } else return;
    applyFilters();
});
