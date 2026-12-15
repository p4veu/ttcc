# TTCC

Custom TizenBrew module built from the clean TizenTube 1.15.0 source
(upstream commit 893b663d35efa558d8bdf9f54f0c4f9a31ab6a07).

Changes:
- Recover a selected film that stalls at zero, including after opening the app with the remote. Preserve intentional pauses.
- TizenBrew early-injection protection from TizenTube PR #759: defer DOM-dependent startup, wait for PiP services, and guard missing/malformed account-action data; includes startup regression tests.
- Keep TizenBrew's normal module navigation so the Home-screen tile launches reliably; use the guarded one-time reload as a fallback when injection arrives after YouTube has started.
- Strip the two non-BMP glyphs from i18next's log banner; TizenBrew 2.0.5 uses CDP Runtime.evaluate and older Tizen Chromium builds can fail to parse those surrogate pairs before the userscript starts.
- direct "Turn off screen / Wyłącz ekran" player button;
- safe wake-up: the first non-media remote-key sequence only restores the picture;
- Play/Pause keeps controlling playback while Screen Off stays black, including Samsung trailing key events;
- blackout uses an html pseudo-element so resuming playback cannot remove it during a YouTube UI rerender;
- no global display:block restore, preventing Theme Configuration from appearing on wake;
- DIAL/casting launches the version-specific gh/p4veu/ttcc@ttcc-23-release module.
- TEST: POST /ttcc/search on local port 8096 to show HA voice search results.
- Visibility diagnostics: /ttcc/status reports hidden, focused and visibilityState from the TV page.
- TEST: POST /ttcc/screen supports voice screen on/off via the same HA bridge.
- TEST: POST /ttcc/search accepts auto_screen_off=true to darken after a selected film starts playing.
- TEST: POST /ttcc/playlist opens a playlist by playlist_id and attempts to start playback.
- TEST: Chapter markers and the selected chapter name appear on the playback bar; one fallback metadata request per video.
- Chapter overlay stays outside YouTube's frequently rebuilt progress-bar DOM.
- Chapter title tracks the preview clock while seeking before the position is confirmed.
- Screen Off is first in native engagement actions; empty native action rows remain untouched.
- AutoRecover: distinguish Play from Pause/Stop commands, so a Play key after TV wake cannot suppress recovery when Samsung reports a delayed pause event.\n          - AutoRecover: detect system-paused playback and app returns when Tizen omits visibilitychange; retry or refresh a stalled player once.
- AutoRecover: preserve the video and its position after the TV suspends playback, with extra focus and pause-event detection.
- No startup autoplay: normal browsing or pausing never persists or reopens the last video.
- AutoRecover remains limited to recovery after a detected app return or genuinely stalled playback.
- TEST: add Screen Off only after YouTube has a native rendered action; keep loading rows free of synthetic controls.
- Previous confirmed-working version .5 is preserved on stable-fully-working-ttcc-1.15.0-ttcc.5 branch.

Upstream: https://github.com/reisxd/TizenTube
License: GPL-3.0-only
