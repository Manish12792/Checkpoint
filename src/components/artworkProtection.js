function preventDefault(event) {
  event.preventDefault();
}

export const artworkImageProps = {
  'data-game-artwork': true,
  draggable: false,
  onDragStart: preventDefault,
  onContextMenu: preventDefault,
};

// Hero gradients and cover overlays can receive the event instead of the image.
// Leave menus on nested text, links and controls alone.
export function protectArtworkSurface(event) {
  if (event.target === event.currentTarget) event.preventDefault();
}
