export function paletteSwatches(palette: string) {
  return [1, 2, 3, 4].map((index) => `var(--zukx-swatch-${palette}-${index})`);
}
