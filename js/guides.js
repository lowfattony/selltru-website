(() => {
  const article = document.querySelector('.blog-article');
  if (!article) return;

  const toc = article.querySelector('.st-toc');
  const desktop = matchMedia('(min-width: 981px)');
  const adjustContents = () => {
    toc.open = desktop.matches;
  };
  desktop.addEventListener('change', adjustContents);
  adjustContents();

  const items = [...toc.querySelectorAll('nav a')]
    .map((link) => ({
      link,
      section: document.getElementById(link.hash.slice(1)),
    }))
    .filter((item) => item.section);
  let active;
  function showSection() {
    if (!desktop.matches || !toc.open) return;
    const current = items.findLast(
      (item) => item.section.getBoundingClientRect().top <= innerHeight * 0.3,
    );
    if (current === active) return;
    active?.link.removeAttribute('aria-current');
    active = current;
    if (!current) return;
    current.link.setAttribute('aria-current', 'location');
    const nav = current.link.parentElement;
    const bounds = nav.getBoundingClientRect();
    const link = current.link.getBoundingClientRect();
    if (link.bottom > bounds.bottom || link.top < bounds.top) {
      nav.scrollTop += link.top - bounds.top - nav.clientHeight / 3;
    }
  }
  window.addEventListener('scroll', showSection, { passive: true });
  toc.addEventListener('toggle', showSection);
  showSection();

  const regions = article.querySelectorAll('.guide-scroll');
  if (!regions.length) return;
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const overflow = target.scrollWidth > target.clientWidth + 1;
      target.nextElementSibling.hidden = !overflow;
      target.tabIndex = overflow ? 0 : -1;
    }
  });
  regions.forEach((region) => observer.observe(region));
})();
