/* Public browser config for Autoprod Hub.
   Same Supabase project as WeightClass HQ; Hub data is schema `hub` only.
   Stripe stays disconnected until product sign-off — leave configured false. */
window.AUTOPROD_HUB_CONFIG = {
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
