/** What an image is kept as: the PDF can hold it, and no browser runs anything in it. */
export const IMAGE_TYPES = ["image/png", "image/jpeg"];

const IMAGE_DATA = /^data:(image\/(?:png|jpeg));base64,/;

/** The type of the image a data URL holds; undefined for anything that is not kept. */
export const imageTypeOf = (dataUrl: unknown): string | undefined =>
  typeof dataUrl === "string" ? IMAGE_DATA.exec(dataUrl)?.[1] : undefined;

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** The image a data URL holds. Any other address is refused: reading it would contact whoever it names. */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  if (!imageTypeOf(dataUrl)) throw new Error("An image is not a PNG or a JPEG.");
  return (await fetch(dataUrl)).blob();
}
