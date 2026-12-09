// iOS / Android: React Native's URL implementation is incomplete, and
// supabase-js needs a full one. Browsers already have it, so the web build
// uses the empty lib/url-polyfill.ts instead and skips this ~70 KB polyfill.
import 'react-native-url-polyfill/auto';
