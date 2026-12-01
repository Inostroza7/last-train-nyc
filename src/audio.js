// Game audio (music + SFX generated with ElevenLabs, inlined as data URIs by build.mjs).
// Web Audio; the context starts on the first user gesture (Start run), as browsers require.
(function (root) {
  'use strict';
  const SRC = root.LT_AUDIO || {};
  const MUSIC_VOL = 0.42;
  let ctx = null, master, musicGain, sfxGain, music = null, wantMusic = false;
  const buffers = {};
  let muted = false;
  try { muted = root.localStorage.getItem('lt-muted') === '1'; } catch (e) { /* storage blocked */ }

  function bytes(dataUri) {
    const bin = atob(dataUri.slice(dataUri.indexOf(',') + 1)), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = MUSIC_VOL; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
    for (const name in SRC) {
      ctx.decodeAudioData(bytes(SRC[name])).then(buf => {
        buffers[name] = buf;
        if (name === 'music' && wantMusic) startMusic();
      }).catch(() => { /* a bad clip must never break the game */ });
    }
  }
  function play(name, volume = 1) {
    if (!ctx || !buffers[name]) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffers[name]; gain.gain.value = volume;
    src.connect(gain).connect(sfxGain); src.start();
  }
  function startMusic() {
    wantMusic = true;
    if (!ctx || !buffers.music || music) return;
    music = ctx.createBufferSource(); music.buffer = buffers.music; music.loop = true;
    musicGain.gain.cancelScheduledValues(ctx.currentTime); musicGain.gain.setValueAtTime(MUSIC_VOL, ctx.currentTime);
    music.connect(musicGain); music.start();
  }
  function stopMusic(fade = 0.8) {
    wantMusic = false;
    if (!music) return;
    const m = music; music = null;
    musicGain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
    m.stop(ctx.currentTime + fade);
  }
  function setMuted(v) {
    muted = !!v;
    try { root.localStorage.setItem('lt-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    return muted;
  }
  root.LTSound = {
    init, play, startMusic, stopMusic,
    suspend: () => ctx && ctx.suspend(),
    resume: () => ctx && ctx.resume(),
    toggleMute: () => setMuted(!muted),
    isMuted: () => muted,
    loaded: () => Object.keys(buffers),
  };
})(typeof window !== 'undefined' ? window : globalThis);
