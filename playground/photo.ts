/** The storage of the page takes about 5 million characters, and any JPEG of this size stays below that. */
const LONGEST_SIDE = 1600;

/** The picture as the address of a JPEG that fits in the storage of the page. */
export async function photoOf(file: File): Promise<string> {
  const picture = new Image();
  picture.src = URL.createObjectURL(file);
  try {
    await picture.decode();
    const { naturalWidth, naturalHeight } = picture;
    const scale = Math.min(1, LONGEST_SIDE / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.round(naturalWidth * scale), Math.round(naturalHeight * scale)];
    (canvas.getContext('2d') as CanvasRenderingContext2D).drawImage(picture, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg');
  } finally {
    URL.revokeObjectURL(picture.src);
  }
}
