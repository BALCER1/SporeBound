// SporeBound test runner: plays the real game in headless Chrome and checks what it does.
//
//   node tests/run.mjs                 every test file in tests/ (*.test.mjs)
//   node tests/run.mjs shop items      only tests/shop.test.mjs and tests/items.test.mjs
//   SHOTS=1 node tests/run.mjs rooms   also save screenshots to tests/out/
//   UPDATE=1 node tests/run.mjs        save the snapshots in tests/snapshots/ again (after a change on purpose)
//   CHROME=/path/to/chrome node tests/run.mjs   use that browser (Chrome, Chromium or Edge)
//
// Needs Node 22 or newer (built-in fetch and WebSocket) and Chrome. Nothing to install: the runner
// serves the game folder itself, starts Chrome with a throw-away profile, blocks Supabase (so the game
// runs offline) and opens Proj.html?intro=0 once per test file, so every file starts fresh.
// It prints one line per check and exits with code 1 if any check failed.
//
// Writing a test: add tests/<name>.test.mjs with
//
//     export default async function (t) {
//         t.section('Wallet');
//         const total = await t.page(() => { Spores.reset(); Spores.add(5, 'dev'); return Spores.total; });
//         t.equal('adding 5 Spores', total, 5);
//     }
//
// `t.page(fn, ...args)` runs `fn` inside the game page (it cannot see variables from the test file,
// so pass what it needs as arguments; they and the result must be plain JSON data). The page also
// has `T`, helpers for tests (see PAGE_HELPERS below). Other tools on `t`:
//   t.ok(label, condition, detail)   a check that passes when `condition` is true
//   t.equal(label, actual, expected) passes when both are the same (compared as JSON)
//   t.report(list)                   reports checks made inside the page: return a list of
//                                    [label, passed, detail] from t.page and pass it here
//   t.snapshot(label, name, value)   passes when `value` matches tests/snapshots/<name>.json; the file
//                                    is saved the first time. After a change on purpose (a new room
//                                    type, new items), save them again with UPDATE=1.
//   t.section(name)                  a heading in the output
//   t.enterRoom(seed, type)          start a run and walk into the first room of that type
//   t.devRoom(start)                 a one-room dev run: 'arena', 'items', 'unique' or an event id
//   t.play(seconds)                  let the game run (undoes the pause from Chrome not locking the mouse)
//   t.sleep(ms), t.reload(), t.shot(name), t.mouse(...), t.key(code)
// Every file also gets a final "no errors in the page" check.

import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(HERE, 'out');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Helpers put in the page before each file runs, as `T`.
const PAGE_HELPERS = `window.T = {
    sent: [],
    // Record network messages instead of sending them: T.sent holds ['send' | 'all', msg] and ['to', id, msg].
    stubNet() {
        Net.send = m => T.sent.push(['send', m]);
        Net.sendTo = (to, m) => T.sent.push(['to', to, m]);
        Net.broadcast = m => T.sent.push(['all', m]);
        T.sent.length = 0;
    },
    // Messages of type t that went out ('send', 'all' or 'to').
    msgs(how, t) {
        return T.sent.filter(s => s[0] === how && (s[0] === 'to' ? s[2] : s[1]).t === t).map(s => s[0] === 'to' ? s[2] : s[1]);
    },
    // A co-op run on this page as the host, with one guest 'G' (a player record, no real connection).
    host(seed) {
        T.stubNet();
        Settings.values.devMode = false;
        Game.startRun(seed, 'normal');
        Net.role = 'host';
        Net.id = 'H';
        Net.roster = [{ id: 'H', name: 'Host', host: true, c: 0 }, { id: 'G', name: 'Guest', host: false, c: 1 }];
        Coop.running = true;
        const G = Object.assign(Players.make('G'), { id: 'G', local: false });
        Players.list.push(G);
        return G;
    },
    // Back to singleplayer.
    solo() {
        Coop.running = false;
        Net.role = null;
        for (let i = Players.list.length - 1; i >= 0; i--) {
            if (!Players.list[i].local) {
                Players.list.splice(i, 1);
            }
        }
    },
    node(type) {
        return RunMap.layers.flat().find(n => n.type === type && n.layer > 0) || RunMap.layers.flat().find(n => n.type === type);
    },
    key(n) {
        return n.layer + ':' + n.index;
    },
    // Stand the local player at x, z.
    standAt(x, z) {
        Player.pos.x = x;
        Player.pos.z = z;
        Player.vel.set(0, 0, 0);
        Game.state = 'playing';
    }
};`;

// Errors that are expected while offline or headless.
const IGNORED = /supabase|ERR_CONNECTION|ERR_NAME|Failed to load resource|Failed to fetch|net::|pointer ?lock|requestPointerLock|WebSocket|peerjs/i;

function findChrome() {
    if (process.env.CHROME) {
        return process.env.CHROME;
    }
    const local = process.env.LOCALAPPDATA || '';
    const list = {
        win32: [
            'C:/Program Files/Google/Chrome/Application/chrome.exe',
            'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
            path.join(local, 'Google/Chrome/Application/chrome.exe'),
            'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
        ],
        darwin: [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
        ]
    }[process.platform] || [];
    for (const p of list) {
        if (fs.existsSync(p)) {
            return p;
        }
    }
    for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
        try {
            return execSync('command -v ' + name, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
        } catch (e) {
        }
    }
    return null;
}

const MIME = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg', '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};

// Serves the game folder on a free local port.
function serve() {
    const server = http.createServer((req, res) => {
        const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        const file = path.join(ROOT, url === '/' ? 'index.html' : url);
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            res.writeHead(404);
            res.end();
            return;
        }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

// Starts Chrome and connects to its page over the DevTools protocol.
async function browser(exe) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sporebound-tests-'));
    const proc = spawn(exe, [
        '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1600,900',
        '--host-resolver-rules=MAP *.supabase.co 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', 'about:blank'
    ], { stdio: 'ignore' });
    let port = null;
    for (let i = 0; i < 80 && !port; i++) {
        await sleep(250);
        try {
            port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim();
        } catch (e) {
        }
    }
    if (!port) {
        proc.kill();
        throw new Error('Chrome did not start (' + exe + ')');
    }
    let page = null;
    for (let i = 0; i < 40 && !page; i++) {
        try {
            page = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page');
        } catch (e) {
        }
        if (!page) {
            await sleep(250);
        }
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, bad) => {
        ws.onopen = ok;
        ws.onerror = bad;
    });
    let id = 0;
    const waiting = {};
    const errors = [];
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && waiting[m.id]) {
            waiting[m.id](m);
            delete waiting[m.id];
        }
        if (m.method === 'Runtime.exceptionThrown') {
            const d = m.params.exceptionDetails;
            errors.push((d.exception && d.exception.description) || d.text);
        }
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
            errors.push(m.params.args.map(a => a.value !== undefined ? a.value : a.description).join(' '));
        }
    };
    const send = (method, params = {}) => new Promise(r => {
        const i = ++id;
        waiting[i] = r;
        ws.send(JSON.stringify({ id: i, method, params }));
    });
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    const close = () => {
        try {
            ws.close();
        } catch (e) {
        }
        proc.kill();
        setTimeout(() => fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }), 1500).unref();
    };
    return { send, errors, close };
}

// The `t` object a test file gets.
function makeT(b, base, file, tally) {
    const evaluate = async expr => {
        const r = await b.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        const res = r.result || {};
        if (res.exceptionDetails) {
            const d = res.exceptionDetails;
            throw new Error('in the page: ' + ((d.exception && d.exception.description) || d.text));
        }
        return res.result ? res.result.value : undefined;
    };
    const line = (ok, label, detail) => {
        tally[ok ? 'pass' : 'fail']++;
        if (!ok) {
            tally.failed.push(file + ': ' + label);
        }
        console.log((ok ? '  ok   ' : '  FAIL ') + label + (!ok && detail !== undefined && detail !== '' ? '   (' + detail + ')' : ''));
    };
    const t = {
        page: (fn, ...args) => evaluate('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')'),
        ok: (label, cond, detail = '') => line(!!cond, label, typeof detail === 'string' ? detail : JSON.stringify(detail)),
        equal: (label, actual, expected) => {
            const a = JSON.stringify(actual);
            const e = JSON.stringify(expected);
            line(a === e, label, 'got ' + a + ', want ' + e);
        },
        // Report checks made inside the page: a list of [label, passed, detail].
        report: list => {
            for (const [label, ok, detail] of list || []) {
                line(!!ok, label, detail === undefined ? '' : typeof detail === 'string' ? detail : JSON.stringify(detail));
            }
        },
        // Compare with tests/snapshots/<name>.json, saved the first time (or again with UPDATE=1).
        snapshot(label, name, value) {
            const file = path.join(HERE, 'snapshots', name + '.json');
            const text = JSON.stringify(value, null, 1) + '\n';
            if (process.env.UPDATE || !fs.existsSync(file)) {
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, text);
                line(true, label + ' (snapshot saved)');
                return;
            }
            const old = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
            line(old === text, label, 'differs from tests/snapshots/' + name + '.json (run with UPDATE=1 if the change is on purpose)');
        },
        section: name => console.log('\n  ' + name),
        sleep,
        // Load the page fresh (and with it the saved settings), with the test helpers in it.
        async reload() {
            await b.send('Page.navigate', { url: base + '/Proj.html?intro=0' });
            for (let i = 0; i < 120; i++) {
                await sleep(250);
                try {
                    if (await evaluate("typeof Game !== 'undefined' && Game.state === 'menu'")) {
                        break;
                    }
                } catch (e) {
                }
            }
            await evaluate(PAGE_HELPERS);
        },
        // Wait for the loading screen to finish (several seconds in headless Chrome).
        async loaded() {
            for (let i = 0; i < 120; i++) {
                await sleep(500);
                if (await evaluate('!Loading.active && !!Game.room')) {
                    return;
                }
            }
            throw new Error('the room never finished loading');
        },
        // Let the game run for `seconds`. Headless Chrome cannot lock the mouse, which pauses the game,
        // so a pause is undone; any other screen (the board, the inventory) is left open.
        async play(seconds = 1) {
            const end = Date.now() + seconds * 1000;
            do {
                await evaluate("if (Game.state === 'paused' || Game.state === 'entering') Game.state = 'playing'");
                await sleep(Math.min(250, Math.max(0, end - Date.now())));
            } while (Date.now() < end);
        },
        async enterRoom(seed, type) {
            const key = await t.page((seed, type) => {
                T.solo();
                Settings.values.devMode = false;
                Game.startRun(seed, 'normal');
                const n = T.node(type);
                Game.enterRoom(n);
                return T.key(n);
            }, seed, type);
            await t.loaded();
            await t.play(1);
            return key;
        },
        async devRoom(start) {
            await t.page(start => {
                T.solo();
                Settings.values.devMode = true;
                Settings.values.devStart = start;
                Game.startRun(undefined, 'normal');
                Game.enterRoom(RunMap.layers[0][0]);
                Settings.values.devMode = false;
            }, start);
            await t.loaded();
            await t.play(1);
        },
        // Screenshots only with SHOTS=1 (tests/out/<file>-<name>.png). Menus are hidden first.
        async shot(name) {
            if (!process.env.SHOTS) {
                return;
            }
            await evaluate("Game.state = 'paused'; for (const s of document.querySelectorAll('.screen')) s.hidden = true; document.getElementById('hud').hidden = !Game.room; 1");
            await sleep(300);
            const r = await b.send('Page.captureScreenshot', { format: 'png' });
            fs.mkdirSync(OUT, { recursive: true });
            fs.writeFileSync(path.join(OUT, file + '-' + name + '.png'), Buffer.from(r.result.data, 'base64'));
        },
        // Mouse: type 'mouseMoved' | 'mousePressed' | 'mouseReleased' at x, y (page pixels).
        mouse: (type, x, y, extra = {}) => b.send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: 'left', clickCount: 1 }, extra)),
        async key(code, key) {
            await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: key || code });
            await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: key || code });
        }
    };
    return t;
}

async function main() {
    if (typeof WebSocket === 'undefined') {
        console.error('Node 22 or newer is needed (built-in WebSocket).');
        process.exit(2);
    }
    const exe = findChrome();
    if (!exe) {
        console.error('Chrome was not found. Set CHROME to its path.');
        process.exit(2);
    }
    const wanted = process.argv.slice(2).map(n => n.replace(/\.test\.mjs$/, ''));
    const files = fs.readdirSync(HERE).filter(f => f.endsWith('.test.mjs')).map(f => f.slice(0, -9)).sort()
        .filter(f => !wanted.length || wanted.includes(f));
    if (!files.length) {
        console.error('No test files match: ' + wanted.join(' '));
        process.exit(2);
    }
    const server = await serve();
    const base = 'http://127.0.0.1:' + server.address().port;
    const b = await browser(exe);
    const tally = { pass: 0, fail: 0, failed: [] };
    const started = Date.now();
    try {
        for (const file of files) {
            console.log('\n' + file);
            b.errors.length = 0;
            const t = makeT(b, base, file, tally);
            try {
                // Every file starts with no saved settings or key binds.
                await b.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'local_storage' });
                await t.reload();
                const mod = await import(pathToFileURL(path.join(HERE, file + '.test.mjs')).href);
                await mod.default(t);
            } catch (e) {
                t.ok('the test file ran to the end', false, e.message.split('\n')[0]);
            }
            const errs = b.errors.filter(e => !IGNORED.test(e));
            t.ok('no errors in the page', errs.length === 0, errs.slice(0, 3).map(e => e.split('\n')[0]).join(' | '));
        }
    } finally {
        b.close();
        server.close();
    }
    const secs = Math.round((Date.now() - started) / 1000);
    console.log('\n' + tally.pass + ' passed, ' + tally.fail + ' failed (' + files.length + ' files, ' + secs + ' s)');
    for (const f of tally.failed) {
        console.log('  FAIL ' + f);
    }
    process.exit(tally.fail ? 1 : 0);
}

main().catch(e => {
    console.error(e);
    process.exit(2);
});
