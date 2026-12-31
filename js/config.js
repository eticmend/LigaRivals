(function () {
  window.LR_CONFIG = {
    SUPABASE_URL: 'https://pwqljsuobtjytoflbezm.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_Vrhh5Z8nLKTAQU04mAz92w_RSWwJLr4',
    ADMIN_EMAIL: 'ekonorm1337@gmail.com',
    START_ELO: 500,
    MAPS: ['Arena', 'Station', 'Docks', 'Crossroads', 'Construction']
  };

  if (window.supabase && typeof window.supabase.createClient === 'function') {
    window.sb = window.supabase.createClient(
      window.LR_CONFIG.SUPABASE_URL,
      window.LR_CONFIG.SUPABASE_ANON_KEY
    );
  } else {
    window.sb = null;
    console.error('Supabase SDK не завантажився.');
  }
})();
