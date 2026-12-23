// Penghubung iklan portal game. Tanpa SDK portal semua fungsi diam: tidak ada tombol iklan, tidak ada jeda.
import * as AU from './audio.js';
let sdk = null, main = false;
export const iklan = {
  get ada() { return !!sdk; },
  async siap() { const c = window.CrazyGames?.SDK; if (!c) return; try { await c.init(); if (c.environment !== 'disabled') sdk = c; } catch (e) { console.warn('SDK portal tidak aktif:', e?.message || e); } },
  // jenis: 'midgame' (jeda antar misi) atau 'rewarded' (hadiah). Selesai -> true hanya bila iklan benar-benar tuntas.
  putar(jenis) { return new Promise(res => { if (!sdk) { res(false); return; } let beres = false; const usai = v => { if (beres) return; beres = true; AU.diam(false); res(v); }; try { sdk.ad.requestAd(jenis, { adStarted: () => AU.diam(true), adFinished: () => usai(true), adError: () => usai(false) }); } catch { usai(false); } }); },
  // portal minta tahu kapan pemain benar-benar sedang bermain
  bermain(v) { if (!sdk || v === main) return; main = v; try { v ? sdk.game.gameplayStart() : sdk.game.gameplayStop(); } catch { /* tak apa */ } },
  senang() { try { sdk?.game.happytime(); } catch { /* tak apa */ } },
};
