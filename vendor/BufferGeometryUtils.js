// Small local copy of the draw-mode conversion needed by GLTFLoader.
export function toTrianglesDrawMode(geometry, drawMode) {
  const index = geometry.getIndex();
  const count = index ? index.count : geometry.getAttribute('position').count;
  const source = index ? Array.from(index.array) : Array.from({ length: count }, (_, i) => i);
  const triangles = [];
  if (drawMode === 1) {
    for (let i = 0; i < source.length - 2; i++) {
      if (i % 2) triangles.push(source[i + 1], source[i], source[i + 2]);
      else triangles.push(source[i], source[i + 1], source[i + 2]);
    }
  } else if (drawMode === 2 && source.length >= 3) {
    for (let i = 1; i < source.length - 1; i++) triangles.push(source[0], source[i], source[i + 1]);
  } else {
    throw new Error('GLTFLoader: modo de dibujo no compatible.');
  }
  const converted = geometry.clone();
  converted.setIndex(triangles);
  return converted;
}
