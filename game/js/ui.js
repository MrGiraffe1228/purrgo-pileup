/* Purrgo Pileup — ui.js
 * Menus: pause, levels, trails shop, level clear, 2P result, toasts.
 */
(function () {
  'use strict';
  const PP = window.PP;
  const A = PP.art,
    AU = PP.audio;
  const $ = (id) => document.getElementById(id);
  const panel = $('panel'),
    toastEl = $('toast'),
    skipBtn = $('skipBtn');
  const game = () => PP.game;
  const save = () => PP.save.d;

  const ICON = {
    star: (on) => `<svg class="star ${on ? 'on' : ''}" viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.7l-5.6 3.1 1.3-6.2L3 9.3l6.3-.7z" stroke="#26304A" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
    stars: (n) => [1, 2, 3].map((i) => ICON.star(i <= n)).join(''),
    fish: '<svg class="ico" viewBox="0 0 24 16"><path d="M2 8C6 1.5 12 2 15.5 6.5L21 2.5v11L15.5 9.5C12 14 6 14.5 2 8Z" fill="#E9B949" stroke="#26304A" stroke-width="1.6" stroke-linejoin="round"/><circle cx="6.5" cy="7.2" r="1.2" fill="#26304A"/></svg>',
    tv: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.3 9.3v5.4l4.4-2.7z" fill="currentColor"/></svg>',
  };

  let open = false,
    current = null,
    backTo = null,
    lastComplete = null,
    lastWinner = null;

  function show(name, html, mount) {
    if (current && current !== name && ['pause', 'complete', 'versusWin'].includes(current)) backTo = current;
    current = name;
    open = true;
    panel.innerHTML = '<div class="card">' + html + '</div>';
    panel.classList.remove('hidden');
    if (mount) mount(panel);
  }
  function hide() {
    open = false;
    current = null;
    backTo = null;
    panel.classList.add('hidden');
    panel.innerHTML = '';
  }
  function resume() {
    hide();
    game().resume();
    AU.sfx.click();
  }
  function back() {
    const b = backTo;
    if (b === 'pause') return ui.pause();
    if (b === 'complete' && lastComplete) return ui.complete(lastComplete);
    if (b === 'versusWin' && lastWinner != null) return ui.versusWin(lastWinner);
    resume();
  }
  function animate(canvas, draw) {
    const c = canvas.getContext('2d');
    const t0 = performance.now();
    function f(now) {
      if (!canvas.isConnected) return;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      draw(c, (now - t0) / 1000);
      requestAnimationFrame(f);
    }
    requestAnimationFrame(f);
  }
  const label = (i) => PP.levels[i].world + 1 + '-' + ((i % 3) + 1);

  const ui = {
    isOpen: () => open,

    onLevelStart() {
      hide();
      ui.setSkip(false);
    },

    pause() {
      const s = save();
      show(
        'pause',
        `<h1>paused</h1>
         <div class="col">
           <button class="btn main" data-act="resume" data-primary>resume</button>
           <button class="btn" data-act="levels">levels</button>
           <button class="btn" data-act="shop">trails</button>
           <button class="btn notouch" data-act="versusPick">2 player race</button>
           <button class="btn" data-act="restart">restart level</button>
           <div class="row">
             <button class="btn small" data-act="sound">sound ${s.muted ? 'off' : 'on'}</button>
             <button class="btn small" data-act="music">music ${s.music ? 'on' : 'off'}</button>
           </div>
         </div>`
      );
    },

    levels(mode) {
      mode = mode || 'solo';
      const s = save();
      let html = `<h1>${mode === 'versus' ? 'pick a level' : 'levels'}</h1>`;
      if (mode === 'versus') html += `<p class="sub">player 1: A D to spin, W to charge<br>player 2: ← → to spin, ↑ to charge</p>`;
      html += '<div class="lgrid">';
      PP.levels.forEach((lv, i) => {
        const locked = !game().DEV && i + 1 > s.unlocked;
        const st = (s.stars || {})[i] || 0;
        html += `<button class="lvl w${lv.world} ${locked ? 'locked' : ''}" data-act="${locked ? 'nope' : 'lvl'}" data-i="${i}" data-mode="${mode}">
            <b>${label(i)}</b><span class="lstars">${locked ? 'locked' : st ? ICON.stars(st) : '&nbsp;'}</span></button>`;
      });
      html += `</div><button class="btn" data-act="back">back</button>`;
      show('levels', html);
    },

    shop() {
      const s = save();
      let cards = '';
      A.TRAILS.forEach((it) => {
        const have = s.trails.includes(it.id);
        let btn;
        if (have && s.trail === it.id) btn = `<button class="btn tiny" disabled>using</button>`;
        else if (have) btn = `<button class="btn tiny main" data-act="equip" data-id="${it.id}">use</button>`;
        else if (it.cost) btn = `<button class="btn tiny ${s.coins >= it.cost ? '' : 'poor'}" data-act="buy" data-id="${it.id}">${ICON.fish} ${it.cost}</button>`;
        else btn = `<button class="btn tiny" data-act="adunlock" data-id="${it.id}">${ICON.tv} ${s.ads[it.id] || 0}/${it.ad}</button>`;
        cards += `<div class="scard ${s.trail === it.id ? 'on' : ''}"><canvas width="200" height="150" data-prev="${it.id}"></canvas><div class="nm">${it.name}</div>${btn}</div>`;
      });
      show(
        'shop',
        `<h1>trails</h1>
         <div class="wallet">${ICON.fish} ${s.coins}</div>
         <div class="sgrid">${cards}</div>
         <button class="btn" data-act="back" data-primary>done</button>`,
        (root) => {
          root.querySelectorAll('canvas[data-prev]').forEach((cv) => {
            const id = cv.getAttribute('data-prev');
            animate(cv, (c, t) => {
              c.setTransform(2, 0, 0, 2, 0, 0);
              drawTrailPreview(c, id, t);
            });
          });
        }
      );
    },

    complete(st) {
      lastComplete = st;
      const last = st.idx >= PP.levels.length - 1;
      show(
        'complete',
        `<h1>${st.beat ? 'you finished the game' : label(st.idx) + ' done'}</h1>
         <canvas class="celebrate" width="240" height="150"></canvas>
         <div class="bigstars">${ICON.stars(st.stars)}</div>
         <div class="stats">
           <div><span>cats left</span><b>${st.lives}/9</b></div>
           <div><span>time</span><b>${PP.fmtTime(st.time)}</b>${st.newBest ? '<i>new best</i>' : ''}</div>
           <div><span>fish</span><b>+${st.fish}</b></div>
         </div>
         <div class="col">
           ${last ? '<button class="btn main" data-act="levels" data-primary>levels</button>' : '<button class="btn main" data-act="next" data-primary>next</button>'}
           <div class="row"><button class="btn" data-act="replay">replay</button><button class="btn" data-act="shop">trails</button></div>
         </div>`,
        (root) => {
          animate(root.querySelector('.celebrate'), (c, t) => {
            c.setTransform(2, 0, 0, 2, 0, 0);
            const g = { x: 60, y: 66 };
            A.drawGoalBack(c, g, t);
            A.drawPip(c, { x: 60, y: g.y - A.BOX_H - 6 - Math.abs(Math.sin(t * 4)) * 3, skin: 'pip', noStick: true, eyes: 'happy', mouth: 'open', t });
            A.drawGoalFront(c, g, t);
          });
        }
      );
    },

    outOfCats() {
      show(
        'out',
        `<h1>out of cats</h1>
         <p class="sub">all 9 are lying around the level somewhere</p>
         <div class="col">
           <button class="btn main" data-act="retry" data-primary>try again</button>
           <button class="btn" data-act="morecats">${ICON.tv} watch an ad for 3 more cats</button>
         </div>`
      );
    },

    versusWin(i) {
      lastWinner = i;
      const G = game().G;
      show(
        'versusWin',
        `<h1>player ${i + 1} wins</h1>
         <canvas class="celebrate" width="240" height="150"></canvas>
         <p class="sub">flops: p1 ${G.players[0].flops}, p2 ${G.players[1].flops}</p>
         <div class="col">
           <button class="btn main" data-act="rematch" data-primary>rematch</button>
           <div class="row"><button class="btn" data-act="versusPick">other level</button><button class="btn" data-act="solo">back to solo</button></div>
         </div>`,
        (root) => {
          animate(root.querySelector('.celebrate'), (c, t) => {
            c.setTransform(2, 0, 0, 2, 0, 0);
            const g = { x: 60, y: 66 };
            A.drawGoalBack(c, g, t);
            A.drawPip(c, { x: 60, y: g.y - A.BOX_H - 6 - Math.abs(Math.sin(t * 4)) * 3, skin: i ? 'p2' : 'pip', noStick: true, eyes: 'happy', mouth: 'open', t });
            A.drawGoalFront(c, g, t);
          });
        }
      );
    },

    toast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.remove('show');
      void toastEl.offsetWidth;
      toastEl.classList.add('show');
      clearTimeout(ui._tt);
      ui._tt = setTimeout(() => toastEl.classList.remove('show'), 3000);
    },

    setSkip(v) {
      skipBtn.classList.toggle('hidden', !v);
    },
  };

  function drawTrailPreview(c, id, t) {
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const u = i / 11;
      pts.push({ x: 10 + u * 62, y: 64 - Math.sin(u * Math.PI * 0.9) * 40 + Math.sin(t * 3) * 1.5 });
    }
    if (id === 'rainbow') {
      c.lineCap = 'round';
      c.lineWidth = 3;
      A.PALETTE.forEach((col, k) => {
        c.strokeStyle = col;
        c.beginPath();
        pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y + (k - 2) * 3) : c.moveTo(p.x, p.y + (k - 2) * 3)));
        c.stroke();
      });
    } else if (id !== 'none') {
      pts.forEach((p, i) => {
        if (id === 'fish' && i % 3) return;
        const pt = { x: p.x + Math.sin(t * 5 + i) * 1.5, y: p.y + Math.cos(t * 4 + i) * 1.5, life: i / pts.length, max: 1, size: 3 + (i / pts.length) * 3, rot: t * 3 + i };
        pt.type = id === 'sparkle' ? 'spark' : id === 'hearts' ? 'heart' : id === 'fish' ? 'fish' : 'fire';
        if (id === 'sparkle') pt.color = i % 2 ? A.COL.mustard : A.COL.orange;
        if (id === 'fish') {
          pt.size = 7;
          pt.color = [A.COL.mustard, A.COL.teal, A.COL.pink][(i / 3) % 3];
        }
        A.drawParticle(c, pt);
      });
    }
    A.drawPip(c, { x: 78, y: 28, ang: 0.45, skin: 'pip', scale: 0.62, t, eyes: 'happy', mouth: 'open' });
  }

  // ---------------- actions ----------------
  function buy(id) {
    const s = save();
    const it = A.TRAILS.find((x) => x.id === id);
    if (!it || s.coins < it.cost) {
      AU.sfx.nope();
      ui.toast('not enough fish yet');
      return;
    }
    s.coins -= it.cost;
    s.trails.push(id);
    PP.save.write();
    AU.sfx.buy();
    equip(id);
  }
  function equip(id) {
    game().setTrail(id);
    AU.sfx.click();
    ui.shop();
  }
  function adUnlock(id) {
    const s = save();
    const it = A.TRAILS.find((x) => x.id === id);
    PP.poki.rewardedBreak().then((ok) => {
      if (!ok) return ui.toast("the ad didn't finish");
      s.ads[id] = (s.ads[id] || 0) + 1;
      if (s.ads[id] >= it.ad) {
        s.trails.push(id);
        PP.save.write();
        AU.sfx.buy();
        equip(id);
      } else {
        PP.save.write();
        ui.shop();
      }
    });
  }

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.getAttribute('data-act');
    const g = game();
    switch (act) {
      case 'resume':
        return resume();
      case 'levels':
        AU.sfx.click();
        return ui.levels('solo');
      case 'versusPick':
        AU.sfx.click();
        return ui.levels('versus');
      case 'shop':
        AU.sfx.click();
        return ui.shop();
      case 'back':
        AU.sfx.click();
        return back();
      case 'restart':
        hide();
        return g.restart();
      case 'sound': {
        const s = save();
        s.muted = !s.muted;
        AU.setMuted(s.muted);
        PP.save.write();
        syncSoundBtn();
        return ui.pause();
      }
      case 'music': {
        const s = save();
        s.music = !s.music;
        AU.setMusic(s.music);
        PP.save.write();
        return ui.pause();
      }
      case 'lvl':
        hide();
        AU.sfx.click();
        return g.play(+b.getAttribute('data-i'), b.getAttribute('data-mode'));
      case 'nope':
        AU.sfx.nope();
        return ui.toast('finish the level before it first');
      case 'next':
        hide();
        AU.sfx.click();
        return g.next();
      case 'replay':
        hide();
        return g.play(g.G.idx, 'solo');
      case 'retry':
        hide();
        return g.play(g.G.idx, 'solo');
      case 'morecats':
        hide();
        return PP.poki.rewardedBreak().then((ok) => {
          if (ok) g.addLives(3);
          else {
            ui.outOfCats();
            ui.toast("the ad didn't finish");
          }
        });
      case 'rematch':
        hide();
        return g.play(g.G.idx, 'versus');
      case 'solo':
        hide();
        return g.play(Math.max(0, save().unlocked - 1), 'solo');
      case 'buy':
        return buy(b.getAttribute('data-id'));
      case 'equip':
        return equip(b.getAttribute('data-id'));
      case 'adunlock':
        return adUnlock(b.getAttribute('data-id'));
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      const p = panel.querySelector('[data-primary]');
      if (p) {
        e.preventDefault();
        p.click();
      }
    } else if (e.code === 'Escape') {
      if (current === 'pause') resume();
      else if (current === 'levels' || current === 'shop') back();
    }
  });

  // ---------------- top bar & skip ----------------
  const btnPause = $('btnPause'),
    btnSound = $('btnSound'),
    btnShop = $('btnShop');
  function syncSoundBtn() {
    btnSound.classList.toggle('muted', save().muted);
  }
  btnPause.addEventListener('click', () => {
    AU.init();
    if (!open) game().pause();
  });
  btnSound.addEventListener('click', () => {
    AU.init();
    const s = save();
    s.muted = !s.muted;
    AU.setMuted(s.muted);
    PP.save.write();
    syncSoundBtn();
    if (current === 'pause') ui.pause();
  });
  btnShop.addEventListener('click', () => {
    AU.init();
    if (open && current === 'shop') return;
    if (!open) game().pause();
    ui.shop();
  });
  skipBtn.addEventListener('click', () => {
    AU.init();
    game().pause();
    hide();
    PP.poki.rewardedBreak().then((ok) => {
      if (ok) game().skipLevel();
      else {
        game().resume();
        ui.toast("the ad didn't finish");
      }
    });
  });
  [btnPause, btnSound, btnShop, skipBtn].forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));

  ui.syncSoundBtn = syncSoundBtn;
  PP.ui = ui;
})();
