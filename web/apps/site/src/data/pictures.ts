// Our captures in public/backgrounds are 2560 pixels wide, with a 1280 copy beside each
// (`<name>-1280.webp`) for phones and for anything smaller than the page.

/** `srcset` for a capture; undefined for any other picture. */
export function captureSrcset(src: string): string | undefined {
  const m = /^(\/backgrounds\/.+)\.webp$/.exec(src);
  return m ? `${m[1]}-1280.webp 1280w, ${src} 2560w` : undefined;
}
