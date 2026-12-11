
(() => {
    const SUPABASE_URL = "https://iawdnigxzpnqjncvtrco.supabase.co";
    const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RaHT3uXyctsC3n9TPgMngw_S3ZuTDDA";

    if (!window.supabase || !window.supabase.createClient) {
        console.error("Supabase library has not loaded.");
        return;
    }

    window.ledgerlySupabase = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {
                autoRefreshToken: true,
                persistSession: true,
                detectSessionInUrl: true
            }
        }
    );
})();
