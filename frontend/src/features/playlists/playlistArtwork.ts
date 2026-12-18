/** Center-crop native image files to a small, portable square cover. */
export async function preparePlaylistArtwork(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error("Elige un archivo JPG, PNG o WebP de hasta 12 MB.");
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("No se pudo abrir la imagen."); });
  try {
    const edge = Math.min(bitmap.width, bitmap.height);
    const size = 384;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("No se pudo preparar la portada.");
    ctx.fillStyle = "#151719";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(bitmap, (bitmap.width - edge) / 2, (bitmap.height - edge) / 2, edge, edge, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.87);
  } finally {
    bitmap.close();
  }
}
