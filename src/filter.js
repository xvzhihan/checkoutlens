// This script is embedded verbatim in the standalone report. All repository
// data is rendered as escaped text before the browser receives the document.
{
  const articles = Array.from(document.querySelectorAll('article'));
  const controls = document.getElementById('filters');
  const query = document.getElementById('search');
  const level = document.getElementById('level');
  const platform = document.getElementById('platform');
  const normalized = value => value.normalize('NFC').toLowerCase();
  const terms = articles.map(node => normalized(node.textContent));
  function update() {
    const term = normalized(query.value.trim());
    let count = 0;
    articles.forEach((node, index) => {
      const matches = (!level.value || level.value === node.dataset.level)
        && (!platform?.value || node.dataset.platform.split(' ').includes(platform.value))
        && terms[index].includes(term);
      node.hidden = !matches;
      if (matches) count++;
    });
    document.getElementById('total').textContent = count;
    document.getElementById('empty').hidden = count > 0;
  }
  if (articles.length) {
    controls.hidden = false;
    controls.addEventListener('input', update);
    update();
  }
}
