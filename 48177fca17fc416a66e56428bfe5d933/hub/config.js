/* Public browser config for Autoprod Hub.
   Same Supabase project as WeightClass HQ; Hub data is schema `hub` only.
   Stripe stays disconnected until product sign-off — leave configured false. */
window.AUTOPROD_HUB_CONFIG = {
  // Bypau-only read sync (separate Bypau Supabase project). Publishable key is client-side by design.
  // General cloud sign-in stays off. Stripe stays off.
  bypauCloud: {
    url: 'https://whngcnyxlmjlyzotpdne.supabase.co',
    publishableKey: 'sb_publishable_rJ9M2i5tk1S0cgWa-NZd0Q_WptWWzTt',
    businessId: 'biz_bypau',
  },
  // Public function URL on the Bypau project. No WeightClass key is stored here.
  wcHubFeed: {
    url: 'https://whngcnyxlmjlyzotpdne.supabase.co/functions/v1/wc-hub-feed',
  },
  supabaseUrl: '', // same project URL as WC HQ when wiring
  supabaseAnonKey: '',
  billingUrl: '', // e.g. .../functions/v1/hub-billing (not WC billing)
  dbSchema: 'hub',
  configured: false,
  mode: 'local-seed', // 'local-seed' | 'supabase'
  stripeEnabled: false,
};
window.AUTOPROD_HUB_STRIPE = {
  billingUrl: '',
  configured: false, // keep false — Stripe deferred
  accessToken: '',
};
