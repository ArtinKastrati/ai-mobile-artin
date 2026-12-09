/**
 * Returns an image URL sized for where it is shown.
 *
 * Menu and restaurant photos come from Unsplash, which resizes on request.
 * The stored URLs are 400–800px wide, but most are shown as small thumbnails,
 * so asking for the displayed size (×2 for sharp phone screens) makes pages
 * download far less. Non-Unsplash URLs (e.g. pasted by an admin) are returned
 * unchanged.
 *
 * @param url   the stored image URL
 * @param width the width the image is displayed at, in screen points
 */
export function sizedImage(url: string | undefined | null, width: number): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('https://images.unsplash.com/')) return url;
  try {
    const u = new URL(url);
    // 2× for high-density screens, rounded up to a few fixed sizes so the
    // browser can reuse cached copies between screens.
    const wanted = Math.ceil(width * 2);
    // Capped at 800px, the size the photos were originally stored at.
    const steps = [120, 200, 320, 480, 640, 800];
    const w = steps.find((s) => s >= wanted) ?? steps[steps.length - 1];
    u.searchParams.set('w', String(w));
    u.searchParams.set('q', '70');
    u.searchParams.set('auto', 'format');
    u.searchParams.set('fit', 'crop');
    return u.toString();
  } catch {
    return url;
  }
}
