/* Public browser config for Autoprod Hub.
   The Hub gets its OWN separate Supabase project ("autoprod-hub", Sydney); Hub data is schema `hub` only.
   Not the WeightClass HQ project. Stripe (Hub subscriptions) stays OFF.
   cloudEnabled: cloud sign-in + sync UI. Off until the separate project exists and Gerard approves. */
window.AUTOPROD_HUB_CONFIG = {
  // Bypau-only read sync. Publishable key is designed for client-side use. Write-back stays off.
  bypauCloud: {
    url: 'https://whngcnyxlmjlyzotpdne.supabase.co',
    publishableKey: 'sb_publishable_rJ9M2i5tk1S0cgWa-NZd0Q_WptWWzTt',
    businessId: 'biz_bypau',
  },
  // Public function URL on the Bypau project. No WeightClass key is stored here.
  wcHubFeed: {
    url: 'https://whngcnyxlmjlyzotpdne.supabase.co/functions/v1/wc-hub-feed',
  },
  supabaseUrl: '', // separate autoprod-hub project URL
  supabaseAnonKey: '',
  billingUrl: '', // e.g. .../functions/v1/hub-billing (not WC billing)
  dbSchema: 'hub',
  configured: false,
  mode: 'local-seed', // 'local-seed' | 'supabase'
  stripeEnabled: false,
  cloudEnabled: false,
};
window.AUTOPROD_HUB_STRIPE = {
  billingUrl: '',
  configured: false, // keep false — Stripe deferred
  accessToken: '',
};
