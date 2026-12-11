import { Platform, Share } from 'react-native';

/**
 * Share a link: the phone's share sheet where there is one, otherwise copy
 * it. Returns 'copied' when it was copied, so the caller can say so.
 */
export async function shareLink(message: string, link: string): Promise<'shared' | 'copied' | 'dismissed'> {
  try {
    if (Platform.OS === 'web') {
      const nav: any = typeof navigator !== 'undefined' ? navigator : null;
      if (nav?.share) {
        await nav.share({ title: 'FoodRush', text: message, url: link });
        return 'shared';
      }
      await nav?.clipboard?.writeText(link);
      return 'copied';
    }
    await Share.share({ message });
    return 'shared';
  } catch {
    return 'dismissed';
  }
}

export function appOrigin(): string {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://ai-mobile-artin.vercel.app';
}
