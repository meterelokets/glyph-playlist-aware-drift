// Playlist-aware Drift companion addon for Glyph 0.21.5+.
// Uses only documented Glyph plugin calls; never deletes/reorders user tracks.
(() => {
  "use strict";

  const BATCH_SIZE = 3;
  const SEARCH_LIMIT = 50;
  const MAX_PLAYLIST_SIZE = 500; // Glyph's library.playlist API returns at most 500.
  let enabled = true;
  let maxBatches = 3;
  let context = null;
  let session = null;
  let blockedContext = false;
  let scheduled = false;
  let busy = false;

  function normalize(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function matches(name, track) {
    const target = normalize(name);
    if (!target || !track) return false;
    const artist = String(track.artist || "").replace(/\s*-\s*topic\s*$/i, "");
    if (normalize(artist) === target) return true;
    const credits = artist.split(/\s*(?:,|;|\/|\s+(?:feat\.?|ft\.?|featuring|with|vs\.?|x|&)\s+)\s*/i);
    if (credits.some(credit => normalize(credit) === target)) return true;
    return (" " + normalize(track.title) + " ").includes(" " + target + " ");
  }

  function key(track) {
    return normalize(track.title) + "|" + normalize(track.artist);
  }

  function detect(playlist) {
    if (!playlist || !Array.isArray(playlist.songs)) return false;
    return Boolean(normalize(playlist.name)) &&
      playlist.songs.length >= 3 &&
      playlist.total === playlist.songs.length &&
      playlist.total <= MAX_PLAYLIST_SIZE &&
      playlist.songs.every(track => matches(playlist.name, track));
  }

  function schedule() {
    if (!enabled || scheduled) return;
    scheduled = true;
    glyph.after(350, () => {
      scheduled = false;
      if (busy || !enabled) return;
      busy = true;
      try { tick(); }
      catch (err) { glyph.log("Playlist-aware Drift:", String(err)); }
      finally { busy = false; }
    });
  }

  function tick() {
    const player = glyph.player.state();
    const name = player && player.playing_from;
    if (name !== context) {
      context = name;
      session = null;
      blockedContext = false;
    }
    if (!player || !player.song || !player.playing || player.loading ||
        player.repeat !== "off" || typeof name !== "string" ||
        !name.trim() || blockedContext) return;

    const q = glyph.queue.get();
    if (!q || q.next_from !== name || q.total > 2) return;

    if (!session) {
      // Exact, unique context match. Never guess which same-named playlist is playing.
      const lists = glyph.library.playlists().playlists || [];
      const candidates = lists.filter(p => p.id !== "liked" && p.name === name);
      if (candidates.length !== 1) { blockedContext = true; return; }
      const playlist = glyph.library.playlist(candidates[0].id);
      if (!detect(playlist)) { blockedContext = true; return; }
      const original = new Set(playlist.songs.map(key));
      if (!original.has(key(player.song))) { blockedContext = true; return; }
      session = {
        name,
        original,
        seen: new Set(original),
        added: new Set(),
        pool: [],
        searched: false,
        batches: 0,
        skips: 0,
        stopped: false
      };
    }

    const s = session;
    if (s.stopped || s.batches >= maxBatches) return;
    const currentKey = key(player.song);
    if (!s.original.has(currentKey) && !s.added.has(currentKey)) {
      s.stopped = true;
      return;
    }

    // Prefetch while the last two playlist songs are still waiting.
    // Search only once per context, so provider quota is bounded.
    if (!s.searched) {
      s.searched = true;
      const result = glyph.search(s.name, SEARCH_LIMIT);
      const found = result && Array.isArray(result.songs) ? result.songs : [];
      const unique = new Set(s.seen);
      s.pool = found.filter(track => {
        if (!track.ref || !matches(s.name, track)) return false;
        const k = key(track);
        if (unique.has(k)) return false;
        unique.add(k);
        return true;
      });
      if (!s.pool.length) { s.stopped = true; return; }
    }

    // Search is synchronous but playback may change while waiting for it.
    // Re-check the context, current track and queue before inserting anything.
    const now = glyph.player.state();
    const queue = glyph.queue.get();
    if (!enabled || !now || !now.song || !now.playing || now.loading ||
        now.repeat !== "off" || now.playing_from !== s.name ||
        key(now.song) !== currentKey ||
        queue.next_from !== s.name || queue.total !== 0) return;

    const addedBefore = s.added.size;
    for (let i = 0; i < BATCH_SIZE && s.pool.length; i++) {
      const song = s.pool.shift();
      const k = key(song);
      if (s.seen.has(k)) continue;

      // Preserve any manually queued songs and stop if user changes context.
      const live = glyph.player.state();
      const pending = glyph.queue.get();
      const addedNow = s.added.size - addedBefore;
      if (!live || !live.song || live.playing_from !== s.name ||
          key(live.song) !== currentKey || !live.playing || live.loading ||
          live.repeat !== "off" || pending.next_from !== s.name ||
          pending.total !== addedNow) break;

      s.seen.add(k);
      try {
        glyph.queue.add({ref: song.ref, next: false});
        // Queue API may silently reject a track due to playback filters.
        const after = glyph.queue.get();
        if ((after.up_next || []).concat(after.later || []).some(t => key(t) === k)) {
          s.added.add(k);
        }
      } catch (error) {
        glyph.log("Could not queue matching song:", String(error));
        break;
      }
    }

    const count = s.added.size - addedBefore;
    if (count) {
      s.batches++;
      glyph.toast("Playlist-aware Drift: added " + count + " matching song" + (count === 1 ? "" : "s"));
    } else {
      s.stopped = true;
    }
    if (!s.pool.length) s.stopped = true;
  }

  glyph.on("ready", event => {
    const values = event.settings || {};
    enabled = values.enabled !== false;
    maxBatches = Math.max(1, Math.min(8, Number(values.batches) || 3));
    schedule();
  });
  glyph.on("track", schedule);
  glyph.on("queue", schedule);
  glyph.on("playback", schedule);
  glyph.on("track_end", event => {
    const s = session;
    if (!s || !event.song || !s.added.has(key(event.song))) return;
    if (event.reason === "skipped" && Number(event.played_s) < 30) {
      if (++s.skips >= 2) s.stopped = true;
    } else { s.skips = 0; }
  });
  glyph.onSetting("enabled", event => {
    enabled = event.value !== false;
    if (!enabled) { session = null; blockedContext = true; }
    else { blockedContext = false; schedule(); }
  });
  glyph.onSetting("batches", event => {
    maxBatches = Math.max(1, Math.min(8, Number(event.value) || 3));
    schedule();
  });
  glyph.onCommand("stop-session", () => {
    blockedContext = true;
    if (session) session.stopped = true;
    glyph.toast("Playlist-aware Drift stopped for this playlist session.");
  });
})();
