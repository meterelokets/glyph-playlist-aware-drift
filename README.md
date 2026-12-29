# Playlist-aware Drift

An unofficial Glyph Music extension that extends artist- and keyword-focused playlists with matching songs before normal playback resumes.

## What it does

A uniquely named playlist qualifies when it contains at least three tracks and **every track** matches its name through the title or artist credit. For example, an artist playlist can contain original tracks, collaborations and remixes uploaded by other artists if the playlist name appears in the title or credit.

The extension prefetches up to 50 results through Glyph's own search when the queue has two or fewer upcoming songs. When the queue is empty, it adds up to three previously unqueued matching tracks. By default it adds no more than three batches, configurable from one to eight. It stops after two consecutive early skips of extension-added tracks.

- No modification of the original playlist or manually queued songs.
- No direct external HTTP requests, account access, or credentials.
- No separate build step or npm dependencies.
- Quick-search command: **Stop playlist-aware Drift for this session**.
- Native Glyph Drift can continue afterwards if enabled.

## Install

Requires Glyph **0.21.5 or later**, native app. Code-only plugins do not run in the web player.

1. Download the install ZIP from the repository's Releases page, if available.
2. Open **Settings > Plugins > Install from .zip** in Glyph.
3. Choose the file, review the permissions and enable the extension.

Alternatively, download the source and build the ZIP locally:

```sh
python3 package.py
```

On Windows use `py -3 package.py`. The output is in `dist/`.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| playback | Read the now-playing context and append matching songs when the queue is empty. |
| library | Determine whether the context corresponds to a uniquely named playlist and inspect its contents. |
| search | Find additional matching songs using Glyph's built-in search. |

Glyph's built-in search may contact music providers; the plugin itself makes no independent external network calls.

## Limitations

This is a companion queue extension, not a patch to the native Drift scoring engine. The public plugin API does not expose that engine, all of its exclusions, the native radio setting, or the sleep timer. The extension's own automatic continuation can run independently of native Drift; disable the extension or its setting if you do not want that behaviour. Songs already appended remain queued when the extension stops.

Separate uploader data is not exposed: uploader name matching works only if it is included in the returned artist or title. Playlists over 500 tracks and ambiguous duplicate names are intentionally ignored. The extension only acts when playing, repeat is off and the remaining queue is empty. Search and queue mutations remain subject to Glyph's filters and permissions. Session state is not persisted; replaying the same playlist without a context change may not reset the session.

## Development

```sh
node --check main.js
node --test tests/plugin.test.cjs
python3 package.py
```

The tests use a simulated Glyph host, not a live app. A live test using [Glyph's plugin testing instructions](https://docs.glyph.my/plugins/testing) is recommended before submitting a release. The code was originally checked using Glyph's actual JS API prelude with a mocked host.

## Publishing

1. Set the manifest's `author` to your GitHub username if desired.
2. Push this repository to a new **public** GitHub repository. Keep `glyph-plugin.json` and `main.js` at the root.
3. Add the exact repository topic `glyph-plugin`.
4. Run the official [plugin checker](https://glyph.my/plugins/check) against your public repo.
5. For in-app catalog installation, submit a pull request to [glyphmusic/plugins](https://github.com/glyphmusic/plugins) using the checker's submission button or add `plugins/playlist-aware-drift.json` to that repository, pointing to your full commit SHA. See the [publishing guide](https://docs.glyph.my/plugins/publishing).

The source repository alone is sufficient for manual ZIP installation; catalog installs of executable plugins require listing. For an update, increment the manifest version and submit the new commit to the index. Do not edit the index directly.

### Optional release

Run `python3 package.py`, then attach the resulting ZIP to a GitHub Release tagged with the manifest version (e.g. `v1.0.0`). The ZIP is for direct installation; the Glyph index pins the source commit separately.

## License

MIT. This is an independent community project, not an official Glyph Music plugin.
