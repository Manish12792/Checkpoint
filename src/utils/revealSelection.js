// Scroll just the horizontal strip, keeping the document's vertical position.
export function revealSelection(button) {
  if (!button) return;
  const parent = button.parentElement;
  const reveal = () => {
    const strip = getComputedStyle(parent).overflowX === 'visible' ? parent.parentElement : parent;
    const left = button.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
    const right = left + button.offsetWidth;
    const inset = parseFloat(getComputedStyle(strip).scrollPaddingRight) || 0;
    if (left < strip.scrollLeft || right > strip.scrollLeft + strip.clientWidth - inset) {
      strip.scrollLeft = left - (strip.clientWidth - button.offsetWidth) / 2;
    }
  };
  reveal();
  const observer = new ResizeObserver(reveal);
  observer.observe(parent);
  observer.observe(parent.parentElement);
  observer.observe(button);
  return () => observer.disconnect();
}
