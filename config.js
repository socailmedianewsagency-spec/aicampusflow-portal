/* ==========================================================
   AI CAMPUS FLOW — CONFIGURATION
   ----------------------------------------------------------
   Paste your Supabase details here (Supabase Dashboard →
   Project Settings → API):

     supabaseUrl      = "Project URL"   e.g. https://abcdxyz.supabase.co
     supabaseAnonKey  = "anon public" key (or the newer "publishable" key)

   The anon / publishable key is MEANT to be public: Row Level
   Security in the database protects the data. NEVER put the
   "service_role" / "secret" key in this file or anywhere in the
   website.

   Leave both empty to run the app in local demo mode
   (data stays in this browser only).
   ========================================================== */
window.AICF_CONFIG = {

supabaseUrl: "https://kugaozihayatgqjwaqni.supabase.co/rest/v1/",

    supabaseAnonKey: "sb_publishable_XNnDpkztGTLY0-9Fvjs_DQ_o0TFSRHT",

    // Main domain. A visit to sirsyed.aicampusflow.com fills in the
    // school code "sirsyed" on the login screen automatically.
    appDomain: "aicampusflow.com",

    // Staff and students sign in with a username + school code.
    // Behind the scenes Supabase needs an email, so the app uses
    // username@schoolcode.<userEmailDomain>. No email is ever sent
    // to these addresses. Must match USER_EMAIL_DOMAIN in the
    // manage-account Edge Function.
    userEmailDomain: "users.aicampusflow.com",

    // Days of attendance history kept on each device (older days stay
    // in Supabase).
    attendanceDays: 62
};
