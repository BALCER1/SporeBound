// Saved settings and key binds: defaults, saving, bad saved data, reset.
export default async function (t) {
    t.section('Defaults');
    t.report(await t.page(() => [
        ['a fresh browser gets the default settings', JSON.stringify(Settings.values) === JSON.stringify(Settings.defaults)],
        ['nothing is saved until something changes', localStorage.getItem('sporebound.settings') === null],
        ['every key bind starts on its default', Object.keys(Keys.defaults).every(id => Keys.binds[id].join() === Keys.defaults[id].join())],
        ['the page is always dark', document.documentElement.classList.contains('dark')],
        ['every slider has its input and output', Settings.ranges.every(([id]) => document.getElementById(id) && document.getElementById(id + 'Out'))],
        ['every checkbox has its input', Settings.toggles.every(([id]) => document.getElementById(id))]
    ]));

    t.section('Saving');
    await t.page(() => {
        Settings.set('fov', 100);
        Settings.set('uiScale', 1.2);
        Settings.set('crossStyle', 'circle');
        Settings.set('expColor', '#e0457b');
        Keys.waiting = { id: 'inventory', slot: 0 };
        Keys.assign('KeyF');
    });
    await t.reload();
    t.report(await t.page(() => [
        ['settings survive a reload', Settings.values.fov === 100 && Settings.values.crossStyle === 'circle' && Settings.values.expColor === '#e0457b'],
        ['the field of view reaches the camera', camera.fov === 100],
        ['UI scale reaches the page', document.documentElement.style.getPropertyValue('--ui-scale').trim() === '1.2'],
        ['the EXP colour reaches the page', document.documentElement.style.getPropertyValue('--exp-color').trim() === '#e0457b'],
        ['a new key bind survives a reload', Keys.binds.inventory[0] === 'KeyF']
    ]));
    t.report(await t.page(() => {
        const was = Keys.binds.reload[0];
        Keys.waiting = { id: 'interact', slot: 0 };
        Keys.assign(was);
        const r = [['binding a key that is in use takes it from the other action', Keys.binds.interact[0] === was && !Keys.binds.reload.includes(was)]];
        Keys.waiting = { id: 'interact', slot: 1 };
        Keys.assign(null);
        r.push(['a slot can be cleared', Keys.binds.interact[1] === null]);
        return r;
    }));

    t.section('Bad saved data');
    await t.page(() => {
        localStorage.setItem('sporebound.settings', JSON.stringify({
            quality: 'ultra', expColor: 'red', crossColor: 5, fov: 'wide', crossStyle: 'star', hitmarkers: 'loud',
            reducedMotion: 'yes', notASetting: 1, devMode: true
        }));
        localStorage.setItem('sporebound.keys', JSON.stringify({ forward: 'KeyW', back: [1, 2], left: ['KeyQ', null], jump: ['Space', 'KeyX', 'KeyY'] }));
    });
    await t.reload();
    t.report(await t.page(() => {
        const v = Settings.values;
        const d = Settings.defaults;
        return [
            ['an unknown quality falls back', v.quality === d.quality],
            ['a colour that is not #rrggbb falls back', v.expColor === d.expColor && v.crossColor === d.crossColor],
            ['a value of the wrong type falls back', v.fov === d.fov && v.reducedMotion === d.reducedMotion],
            ['an unknown choice falls back', v.crossStyle === d.crossStyle && v.hitmarkers === d.hitmarkers],
            ['unknown keys are not read', !('notASetting' in v)],
            ['good saved values are still read', v.devMode === true],
            ['bad saved key binds fall back to the defaults', Keys.binds.forward.join() === Keys.defaults.forward.join() && Keys.binds.back.join() === Keys.defaults.back.join() && Keys.binds.jump.join() === Keys.defaults.jump.join()],
            ['good saved key binds are read', Keys.binds.left[0] === 'KeyQ' && Keys.binds.left[1] === null]
        ];
    }));
    await t.page(() => localStorage.setItem('sporebound.settings', '{ not json'));
    await t.reload();
    t.ok('broken saved settings give the defaults', await t.page(() => JSON.stringify(Settings.values) === JSON.stringify(Settings.defaults) && Game.state === 'menu'));

    t.section('Reset');
    t.report(await t.page(() => {
        Settings.set('fov', 70);
        Settings.set('volMaster', 0.1);
        Keys.waiting = { id: 'map', slot: 0 };
        Keys.assign('KeyZ');
        Settings.resetAll();
        const saved = JSON.parse(localStorage.getItem('sporebound.settings'));
        return [
            ['Reset all settings restores the defaults', JSON.stringify(Settings.values) === JSON.stringify(Settings.defaults)],
            ['and saves them', saved.fov === Settings.defaults.fov && saved.volMaster === Settings.defaults.volMaster],
            ['and resets the key binds', Keys.binds.map.join() === Keys.defaults.map.join()]
        ];
    }));

    t.section('Settings screen');
    await t.page(() => Game.setState('options'));
    await t.sleep(300);
    t.report(await t.page(() => {
        const r = [];
        for (const tab of ['video', 'gameplay', 'controls', 'interface', 'audio', 'developer']) {
            document.querySelector('#optionsMenu .tabs button[data-tab="' + tab + '"]').click();
            const shown = [...document.querySelectorAll('#optionsMenu .tab')].filter(e => !e.hidden).map(e => e.dataset.tab);
            r.push(['the ' + tab + ' tab shows its page and only that', shown.join() === tab, shown]);
        }
        const fov = document.getElementById('setFov');
        if (fov) {
            fov.value = 95;
            fov.dispatchEvent(new Event('input'));
            r.push(['moving the FOV slider changes the setting', Settings.values.fov === 95 && document.getElementById('setFovOut').textContent.includes('95')]);
        }
        return r;
    }));
    await t.shot('options');
}
