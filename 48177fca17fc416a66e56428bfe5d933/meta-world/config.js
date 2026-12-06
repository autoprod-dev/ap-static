/* Meta World public config. Only the Bypau project's PUBLISHABLE key (made for browsers).
   No service keys, no Square token, no WeightClass key. Live figures need the Hub owner session. */
window.META_WORLD_CONFIG = {
  version: '0.1.0',
  bypau: { url: 'https://whngcnyxlmjlyzotpdne.supabase.co', publishableKey: 'sb_publishable_rJ9M2i5tk1S0cgWa-NZd0Q_WptWWzTt' },
  wcFeedUrl: 'https://whngcnyxlmjlyzotpdne.supabase.co/functions/v1/wc-hub-feed',
  hubUrl: '../hub/',
  sessionKey: 'aphub:bypau-auth', // shared with Autoprod Hub (same site), read + token refresh only
  pollMs: 60000,
};
