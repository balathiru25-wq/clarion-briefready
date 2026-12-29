const SIZE = 192;

/** Shrinks a picture to a small square. It is stored in the profile, because Firebase Storage needs a paid plan. */
export async function shrinkPhoto(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const paint = canvas.getContext("2d")!;
  paint.fillStyle = "#fff"; // JPEG has no transparency
  paint.fillRect(0, 0, SIZE, SIZE);
  paint.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}
