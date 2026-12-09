// Extends app.json with values that come from the environment at build time.
//
// GOOGLE_MAPS_API_KEY — the Android address map (react-native-maps) uses
// Google Maps and needs a key. Set it as an EAS environment variable
// (see README → "Android & iPhone apps"). Without it the Android build still
// works: the map is replaced by a note to type the address. iPhone uses
// Apple Maps and needs no key.
module.exports = ({ config }) => {
  const googleMapsKey = process.env.GOOGLE_MAPS_API_KEY;
  return {
    ...config,
    android: {
      ...config.android,
      ...(googleMapsKey
        ? { config: { ...(config.android?.config ?? {}), googleMaps: { apiKey: googleMapsKey } } }
        : {}),
    },
    extra: {
      ...config.extra,
      hasGoogleMapsKey: Boolean(googleMapsKey),
    },
  };
};
