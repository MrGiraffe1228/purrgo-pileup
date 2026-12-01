/* Purrgo Pileup — poki.js
 * Thin wrapper around the Poki SDK. If the SDK isn't there (offline, ad-blocker,
 * another portal) everything still works: ads resolve instantly and rewarded
 * ads show a small dev stub so unlocks can be tested locally.
 */
(function () {
  'use strict';
  const PP = (window.PP = window.PP || {});
  const sdk = () => (window.PokiSDK && typeof window.PokiSDK.init === 'function' ? window.PokiSDK : null);
  let playing = false;
  let usable = false;

  function stub(ms) {
    return new Promise((res) => {
      const el = document.createElement('div');
      el.className = 'adstub';
      el.innerHTML = '<div class="adstub-card">an ad would play here<br><small>local test, no poki sdk</small></div>';
      document.body.appendChild(el);
      setTimeout(() => {
        el.remove();
        res(true);
      }, ms);
    });
  }

  PP.poki = {
    init() {
      const s = sdk();
      if (!s) return Promise.resolve();
      return s
        .init()
        .then(() => {
          usable = true;
        })
        .catch(() => {
          // ad-blocker: keep the game running anyway
          usable = true;
        });
    },
    loadingFinished() {
      try {
        if (usable) sdk().gameLoadingFinished();
      } catch (e) {}
    },
    gameplayStart() {
      if (playing) return;
      playing = true;
      try {
        if (usable) sdk().gameplayStart();
      } catch (e) {}
    },
    gameplayStop() {
      if (!playing) return;
      playing = false;
      try {
        if (usable) sdk().gameplayStop();
      } catch (e) {}
    },
    commercialBreak() {
      PP.poki.gameplayStop();
      if (!usable) return Promise.resolve();
      return sdk()
        .commercialBreak(() => PP.audio.duck(true))
        .catch(() => {})
        .then(() => PP.audio.duck(false));
    },
    // resolves true if the player watched the whole ad
    rewardedBreak() {
      PP.poki.gameplayStop();
      PP.audio.duck(true);
      const done = (ok) => {
        PP.audio.duck(false);
        return !!ok;
      };
      if (!usable) return stub(1300).then(done);
      return sdk()
        .rewardedBreak(() => PP.audio.duck(true))
        .then(done)
        .catch(() => done(false));
    },
  };
})();
