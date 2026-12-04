(() => {
  const keys = ["rf.rider.tokens","rf.rider.user","rf.rider.activeRideId","hoatien_mock_rides_v1"];
  const extra = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (
      k.startsWith('rf.rider') ||
      k.startsWith('sb-') ||
      k.includes('supabase') ||
      k.includes('hoatien_mock') ||
      k.startsWith('EXPO_') ||
      keys.includes(k)
    ) {
      extra.push(k);
    }
  }
  const all = [...new Set([...keys, ...extra])];
  for (const k of all) {
    try { localStorage.removeItem(k); } catch {}
    try { sessionStorage.removeItem(k); } catch {}
  }
  try {
    document.cookie = 'hoatien_mock_rides_v1=;path=/;max-age=0';
    document.cookie.split(';').forEach((c) => {
      const n = c.split('=')[0]?.trim();
      if (n && (n.startsWith('sb-') || n.includes('hoatien'))) {
        document.cookie = n + '=;path=/;max-age=0';
      }
    });
  } catch {}
  try { indexedDB.deleteDatabase('AsyncStorage'); } catch {}
  console.log('[Hỏa Tiễn Rider] Đã xóa local keys:', all);
  location.reload();
})();
