import { useLayoutEffect, useRef } from 'react';
import { revealSelection } from '../utils/revealSelection';
import { ChevronDown } from 'lucide-react';

import { YEARS, SORTS } from '../utils/catalogFilters';

function Dropdown({ label, value, options, onChange }) {
  return (
    <label className="filter-select">
      {label}
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
  );
}

export default function CatalogFilters({ genres, genre = '', years = '', sort = '-added', onChange }) {
  const genreStrip = useRef(null);

  useLayoutEffect(() => {
    const strip = genreStrip.current;
    // On phones the entire filter bar scrolls, including the dropdowns.
    const bar = strip.parentElement;
    function updateFade() {
      const scroller = getComputedStyle(strip).overflowX === 'visible' ? bar : strip;
      const more = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 1;
      strip.classList.toggle('has-more', more && scroller === strip);
      bar.classList.toggle('has-more', more && scroller === bar);
    }
    const observer = new ResizeObserver(updateFade);
    observer.observe(bar);
    observer.observe(strip);
    for (const pill of strip.children) observer.observe(pill);
    strip.addEventListener('scroll', updateFade);
    bar.addEventListener('scroll', updateFade);
    updateFade();
    return () => {
      observer.disconnect();
      strip.removeEventListener('scroll', updateFade);
      bar.removeEventListener('scroll', updateFade);
    };
  }, [genres]);

  return (
    <section className="catalog-filters" aria-label="Filter games">
      <div className="genre-scroll" ref={genreStrip}>
        <span>Genre</span>
        {[{ slug: '', name: 'All Genres' }, ...genres].map(({slug, name}) => (
          <button key={slug} type="button" ref={slug === genre ? revealSelection : null}
            className="filter-pill" aria-pressed={genre === slug} onClick={() => onChange({genre: slug})}>
            {name}
          </button>
        ))}
      </div>
      <Dropdown label="Year" value={years} options={YEARS} onChange={years => onChange({years})} />
      <Dropdown label="Sort" value={sort} options={SORTS} onChange={sort => onChange({sort})} />
    </section>
  );
}
