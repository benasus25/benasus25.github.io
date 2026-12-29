/* ============================================================
   SPARSH HQ v3 — main.js
   Splash → load the real models → cinematic arrival.
   ============================================================ */

(function boot() {
  const start = () => {
    const canvas = document.getElementById("scene");
    UI.init();
    try {
      if (/nowebgl/.test(location.hash)) throw new Error("forced fallback (#nowebgl)");
      Game.init(canvas);
      Game.setQuality(Game.guessQuality());
    } catch (e) {
      // no WebGL (locked-down laptop, old browser): the building can't open, but the résumé can
      console.error(e);
      Analytics.event("no_webgl", {});
      Game.state = "fallback";
      window.HQ_UP = true; const cover = document.getElementById("splash"); if (cover) cover.remove();
      const note = document.createElement("div");
      note.className = "no3d-note";
      note.textContent = "Your browser can't run the 3D building (WebGL is off) — so here's the one-page version.";
      document.body.appendChild(note);
      document.getElementById("dossier").classList.add("over-splash");
      UI.dossier("no_webgl");
      document.querySelectorAll("#dossier .d-x, #dossier .d-visit, #dossier [onclick*='openGuestbook']").forEach((b) => b.remove());
      return;
    }

    // the title page is already up (index.html): take it over
    const splash = document.getElementById("splash"); splash.classList.remove("boot"); window.HQ_UP = true;
    document.getElementById("sp-cred").innerHTML = `${CONTENT.profile.name} · ${CONTENT.profile.role} @ ${CONTENT.profile.company} · headphones recommended 🎧${Analytics.on || Analytics.replay ? `<br><span class="sp-priv">Visits are counted anonymously (Google Analytics${Analytics.replay ? " · Microsoft Clarity" : ""}).</span>` : ""}`;
    const btn = document.getElementById("enter-btn");
    const fill = document.getElementById("sp-fill"), status = document.getElementById("sp-status");

    let step = 0; const steps = { n: 3 };
    const lines = ["Furnishing the building…", "Hiring the staff…", "Watering the plants…", "Brewing the espresso…", "Polishing the marble…"];
    const progress = (p) => { fill.style.width = Math.round(14 + p * 86) + "%";      // the bar has crept a little by itself while the scripts came
      status.textContent = lines[Math.min(lines.length - 1, Math.floor(p * lines.length))]; };
    const did = () => progress(Math.min(1, ++step / steps.n) * 0.94), tick = () => new Promise((r) => setTimeout(r, 0));
    // everything at once: while you and the square's furniture travel, the square goes up and its shaders are prepared
    (async () => {
      const cast0 = People.loadEager(did);
      // signs and book spines are painted once: wait for their typefaces, but not for long
      const sheet = document.getElementById("fonts"), by = performance.now() + 3000, faces = async () => { while (!sheet.dataset.ok && performance.now() < by) await new Promise((r) => setTimeout(r, 30)); await Promise.all(["600 40px Outfit", "600 40px Fraunces"].map((f) => document.fonts.load(f))); };
      if (sheet && document.fonts) await Promise.race([faces().catch(() => 0), new Promise((r) => setTimeout(r, 3000))]);
      const F = Game.build("P"); F.group.visible = false; Assets.now = false; steps.n = 2 + F.pending.length + CONTENT.floors.length;
      Game.applyMood(F.mood || {}); Game.prime(); Game.warm(F, 40);
      const here = Assets.furnish(F, did); let due = 0; for (const j of F.pending) j.then(() => { clearTimeout(due); due = setTimeout(() => Game.warm(F, 40), 60); });      // and each piece's own shaders as it lands
      // the other floors, in the time the line would keep us waiting anyway
      for (let k = 0; k < CONTENT.floors.length; k++) { await tick(); try { Game.build(k).group.visible = false; } catch (e) { console.warn("floor", k, "didn't build:", e); } did(); }      // the lift copes with a missing floor
      await Promise.all([cast0, here]);
      Game.createActors(); status.textContent = "Switching the lights on…"; clearTimeout(due); Game.applyMood(F.mood || {});
      for (const o of [Game.player.root, Game.guide.root]) Game.warm({ group: o }, 40); await Game.warm(F, 40); await Game.upload(F, 40); await tick(); AudioSys.open(); await tick(); await UI.rehearse(); Game.rehearse(F); progress(1); People.more(); Assets.open(); const cast = People.loadRest(), soon = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 15000))]);
      // then, one floor at a time as its furniture lands: shaders for all, textures for the lobby next door
      Game.warming = true;
      (async () => { for (let k = 0; k < CONTENT.floors.length; k++) { const F = Game.floorsBuilt[k]; if (!F) continue; if (k === 1) await soon(cast); await soon(Promise.allSettled(F.pending || [])); await Game.warm(F); if (k === 0) { await Game.upload(F); await Game.presend(F); } } if (Game.floorsBuilt[0]) await Game.warm(Game.floorsBuilt[0]); })().catch((e) => console.warn("warm-up:", e)).then(() => { Game.warming = false; });
      status.textContent = "The doors are open.";
      btn.disabled = false;
      btn.classList.add("ready");
      Analytics.fetch();
      if (location.hash.includes("dev")) {   // dev shortcut: skip the intro, expose a shot helper
        try { localStorage.setItem("shq_tut_done", "1"); } catch (e) {}
        splash.remove(); AudioSys.init(); Game.state = "play"; Game.guide.met = true;
        window.T = {
          go(f, x, z, ry, yaw, pitch, dist) {
            gsap.globalTimeline.clear(); UI.letterbox(false); Game.cam.mode = "follow"; Game.cutTo(); Game.state = "play";
            Game.loadFloor(f, x === undefined ? undefined : { spawn: { x, z, ry } });
            ChatBot.close(); UI.closeAll();
            Game.setView(yaw, pitch, dist);
            setTimeout(() => ["intro", "subtitle", "tryhint", "nowplaying"].forEach((k) => UI.els[k].classList.add("hidden")), 50);
            return "ok";
          },
        };
        // render a settled frame into an <img> (works even when the tab is backgrounded)
        T.shot = (f, x, z, ry, yaw, pitch, dist, n = 45) => {
          if (f !== null) T.go(f, x, z, ry, yaw, pitch, dist);
          ["intro", "subtitle", "tryhint", "nowplaying", "prompt"].forEach((k) => UI.els[k].classList.add("hidden"));
          const dt = 1 / 30;
          for (let i = 0; i < n; i++) {
            Game.time += dt; const t = Game.time;
            Game.updateEnvironment(dt); Kit.tickScreens(dt, t);
            for (const d of Game.F.dynamic) d.update(dt, t);
            for (const np of Game.F.npcs) np.update(dt, t);
            Game.updatePlayer(dt); Game.updateGuide(dt, t); Game.updateCamera(dt); Game.updateMarkers(dt, t); Game.updateParticles(dt);
          }
          Game.composer.render();
          const url = Game.renderer.domElement.toDataURL("image/jpeg", 0.9);
          let img = document.getElementById("__snap");
          if (!img) { img = document.createElement("img"); img.id = "__snap"; img.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:9;pointer-events:none"; document.body.appendChild(img); }
          img.src = url;
          return Game.floorIndex;
        };
        T.go(0);
      }
    })().catch((e) => { console.error(e); status.textContent = "Couldn't load the models — please serve this folder over http (see README)."; });

    document.getElementById("fast-btn").addEventListener("click", () => {
      document.getElementById("dossier").classList.add("over-splash");
      UI.dossier("splash");
    });
    btn.addEventListener("click", () => {
      Analytics.event("experience_start", {});
      document.getElementById("dossier").classList.remove("over-splash");
      AudioSys.init();
      AudioSys.sfx("chime");
      splash.classList.add("gone");
      setTimeout(() => splash.remove(), 1500);
      Game.intro(() => {
        Tutorial.start();
      });
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
