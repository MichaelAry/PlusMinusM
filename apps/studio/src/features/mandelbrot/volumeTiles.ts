export const volumeTileSize = 48;

export function viewportTiles(width: number, height: number, size = volumeTileSize) {
  const tiles = [];
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      const w = Math.min(size, width - x), h = Math.min(size, height - y);
      const distance = ((2*x + w - width)/width)**2 + ((2*y + h - height)/height)**2;
      tiles.push({x, y, width: w, height: h, distance});
    }
  }
  return tiles.sort((a,b) => a.distance - b.distance);
}
