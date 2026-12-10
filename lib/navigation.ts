import { router, type Href } from 'expo-router';

/**
 * Goes back one screen, or to `fallback` when there is nothing to go back to
 * (for example, the screen was opened straight from a link or after a reload).
 */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
