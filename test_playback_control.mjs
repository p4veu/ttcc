import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { isUserStopOrPauseControl, playbackStartIntent } from './ttcc_playback_control.mjs';

const playing = { paused: false, ended: false };
const paused = { paused: true, ended: false };
const key = (key, keyCode) => ({ type: 'keydown', key, keyCode, which: keyCode });
const element = (tagName, label) => ({
    tagName,
    textContent: '',
    className: '',
    getAttribute(name) { return name === 'aria-label' ? label : null; },
    closest() { return this; }
});

test('MediaPlay is not mistaken for an intentional pause', () => {
    assert.equal(isUserStopOrPauseControl(key('MediaPlay', 415), paused, null), false);
    assert.equal(isUserStopOrPauseControl(key('MediaPlay', 415), playing, null), false);
});

test('MediaPause and MediaStop preserve an explicit user stop/pause', () => {
    assert.equal(isUserStopOrPauseControl(key('MediaPause', 19), playing, null), true);
    assert.equal(isUserStopOrPauseControl(key('MediaStop', 413), playing, null), true);
    assert.equal(isUserStopOrPauseControl(key('MediaPause', 19), paused, null), false);
});

test('Play/Pause toggle is interpreted using the state before the key event', () => {
    assert.equal(isUserStopOrPauseControl(key('MediaPlayPause', 10252), playing, null), true);
    assert.equal(isUserStopOrPauseControl(key('MediaPlayPause', 10252), paused, null), false);
});

test('Enter on a Play button does not suppress recovery', () => {
    assert.equal(isUserStopOrPauseControl(key('Enter', 13), paused,
        element('BUTTON', 'Play')), false);
});

test('Enter on a Pause button is treated as intentional', () => {
    assert.equal(isUserStopOrPauseControl(key('Enter', 13), playing,
        element('BUTTON', 'Pause')), true);
});

test('video click is a pause only when it starts from active playback', () => {
    assert.equal(isUserStopOrPauseControl({ type: 'click', target: element('VIDEO', '') }, paused, null), false);
    assert.equal(isUserStopOrPauseControl({ type: 'click', target: element('VIDEO', '') }, playing, null), true);
});

test('Polish playback labels distinguish Play from Pause', () => {
    assert.equal(isUserStopOrPauseControl({ type: 'click', target: element('BUTTON', 'Odtwórz') }, paused, null), false);
    assert.equal(isUserStopOrPauseControl({ type: 'click', target: element('BUTTON', 'Wstrzymaj') }, playing, null), true);
});

test('combined Play/Pause button follows the current playback state', () => {
    assert.equal(isUserStopOrPauseControl({ type: 'click', target: element('BUTTON', 'Play/Pause') }, paused, null), false);
    assert.equal(isUserStopOrPauseControl({ type: 'click', target: element('BUTTON', 'Play/Pause') }, playing, null), true);
});

test('a remote selection or explicit Play can start recovery, unlike synthetic input and Pause', () => {
    assert.equal(playbackStartIntent(key('Enter', 13), paused, element('BUTTON', 'A video')), 'selection');
    assert.equal(playbackStartIntent(key('MediaPlay', 415), paused, null), 'play');
    assert.equal(playbackStartIntent(key('MediaPause', 19), paused, null), null);
    assert.equal(playbackStartIntent({ ...key('Enter', 13), isTrusted: false }, paused, null), null);
});

const patch = readFileSync(new URL('./build_patch.py', import.meta.url), 'utf8');
const resumeScript = patch.split('resume_playback = r"""')[1].split('"""')[0]
    .replace(/^import .*;$/gm, '');

function playerPage({ id = 'abcdefghijk', paused = true, time = 0 } = {}) {
    let now = 100000;
    let reloads = 0;
    let currentId = id;
    let currentTime = time;
    const handlers = new Map();
    const timers = new Map();
    let timerId = 0;
    const media = {
        paused, ended: false, playCalls: 0,
        get currentTime() { return currentTime; },
        play() { this.playCalls++; return Promise.resolve(); },
    };
    const addEventListener = (name, fn) => handlers.set(name, fn);
    const schedule = (fn, delay, interval = 0) => {
        const id = ++timerId;
        timers.set(id, { fn, at: now + delay, interval });
        return id;
    };
    const context = {
        isUserStopOrPauseControl,
        playbackStartIntent,
        addEventListener,
        document: {
            addEventListener, hidden: false, hasFocus: () => true,
            querySelector(selector) {
                if (selector === 'video') return media;
                return { getVideoData: () => ({ video_id: currentId }) };
            },
        },
        location: { hash: '', reload() { reloads++; } },
        sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
        setInterval: (fn, delay) => schedule(fn, delay, delay),
        setTimeout: schedule,
        clearTimeout: id => timers.delete(id),
        clearInterval: id => timers.delete(id),
        Date: { now: () => now },
        console: { warn() {} },
    };
    context.window = context;
    vm.runInNewContext(resumeScript, context);
    return {
        media,
        get reloads() { return reloads; },
        select(id) { currentId = id; },
        progress(time) { currentTime = time; media.paused = false; },
        emit(name, event) { handlers.get(name)(event); },
        tick(ms) {
            const end = now + ms;
            while (true) {
                const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
                if (!next || next[1].at > end) break;
                const [id, timer] = next;
                now = timer.at;
                if (timer.interval) timer.at += timer.interval;
                else timers.delete(id);
                timer.fn();
            }
            now = end;
        },
    };
}

test('a newly selected film paused at zero retries playback and stops recovery when it plays', () => {
    const page = playerPage();
    page.emit('keydown', key('Enter', 13));
    page.select('newVideo123');
    page.tick(7500);
    assert.equal(page.media.playCalls, 1);
    page.progress(1.2);
    page.tick(20000);
    assert.equal(page.reloads, 0);
});

test('a stalled manual start reloads once, while an intentional pause cancels recovery', () => {
    const stuck = playerPage();
    stuck.emit('keydown', key('MediaPlay', 415));
    stuck.tick(40000);
    assert.equal(stuck.media.playCalls, 1);
    assert.equal(stuck.reloads, 1);

    const pausedAtStart = playerPage();
    pausedAtStart.emit('keydown', key('MediaPlay', 415));
    pausedAtStart.tick(3000);
    pausedAtStart.emit('keydown', key('MediaPause', 19));
    pausedAtStart.tick(40000);
    assert.equal(pausedAtStart.media.playCalls, 0);
    assert.equal(pausedAtStart.reloads, 0);
});

test('an idle or intentionally paused film does not autoplay when the page loads', () => {
    const page = playerPage();
    page.tick(35000);
    assert.equal(page.media.playCalls, 0);
    assert.equal(page.reloads, 0);
});

test('a focus return can resume recent playback without a visibility event', () => {
    const page = playerPage({ paused: false, time: 23 });
    page.emit('timeupdate', { target: page.media });
    page.media.paused = true;
    page.emit('focus');
    page.tick(1500);
    assert.equal(page.media.playCalls, 1);
});
