<div align="center">

<a href="https://balcer1.github.io/SporeBound/media/readme/sporebound-intro.mp4">
  <img src="media/readme/trailer.jpg" alt="SporeBound intro video, click to play" width="100%">
</a>

<sub>Click the picture to watch the intro (11 seconds, with sound)</sub>

### A first person fungi dungeon roguelite that runs in your browser

Pick a route through a random dungeon, shoot things with guns grown out of mushrooms, and take the crown off the Hoard King.

[![Play now](https://img.shields.io/badge/PLAY_NOW-in_your_browser-8fc6b4?style=for-the-badge)](https://balcer1.github.io/SporeBound/)
[![Tests](https://github.com/BALCER1/SporeBound/actions/workflows/tests.yml/badge.svg)](https://github.com/BALCER1/SporeBound/actions/workflows/tests.yml)
![three.js r128](https://img.shields.io/badge/three.js-r128-1d3a40)
![Plain JavaScript](https://img.shields.io/badge/plain_JavaScript-no_build_step-e6d277)

[About](#about) · [Screenshots](#screenshots) · [How a run works](#how-a-run-works) · [Weapons](#weapons) · [Enemies](#enemies) · [Co-op](#co-op) · [Controls](#controls) · [Roadmap](#roadmap) · [Run it yourself](#run-it-yourself)

</div>

## About

SporeBound is a roguelite shooter I'm making in plain JavaScript and three.js, with no engine, framework or build step. Open the link and you're in, there's nothing to install.

A run is 12 stages on a branching map. You fight, pick items, pack them into a grid, spend Spores in the shop and get to the boss. Die and you start again on a new map. You can play it alone or with up to 4 people.

It's still in development. The enemies, weapons, items and boss are in. Most of the rooms are still simple coloured blockouts, and a lot of the item art is placeholder.

## Screenshots

<table>
  <tr>
    <td colspan="2"><img src="media/readme/boss.jpg" alt="Fighting the Hoard King in the Midden"><br><sub>The Hoard King on his trash heap, about to throw a boulder</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="media/readme/elite-fight.jpg" alt="Caplings and Shellcaps rushing the player in an elite room"><br><sub>Caplings and Shellcaps in an elite room</sub></td>
    <td width="50%"><img src="media/readme/hoardmane-fight.jpg" alt="A Hoardmane in a combat room"><br><sub>A Hoardmane keeping its distance</sub></td>
  </tr>
  <tr>
    <td><img src="media/readme/map.jpg" alt="The branching run map"><br><sub>The run map, new every time</sub></td>
    <td><img src="media/readme/spoils.jpg" alt="Choosing one of three items"><br><sub>Pick 1 of 3 after a fight</sub></td>
  </tr>
  <tr>
    <td><img src="media/readme/inventory.jpg" alt="The grid inventory with linked items"><br><sub>Items take up space and link up with their neighbours</sub></td>
    <td><img src="media/readme/shop.jpg" alt="Market stalls in the shop"><br><sub>The shop and its mushroom shopkeepers</sub></td>
  </tr>
  <tr>
    <td><img src="media/readme/unique-room.jpg" alt="Three unique items on plinths"><br><sub>The Unique room, you only get to take one</sub></td>
    <td><img src="media/readme/lobby.jpg" alt="Four players in the co-op lobby"><br><sub>The co-op lobby</sub></td>
  </tr>
</table>

## How a run works

1. **Pick two weapons.** The first room offers you 5 random ones out of 12. You find more on the way.
2. **Pick a route.** The map branches through combat, elite, shop, treasure, event, cellar and rest rooms. Stage 5 is always a Unique room, stage 7 is always an elite room with a new weapon behind it, and stage 12 is always the boss.
3. **Clear the room.** Old playing cards slide past as you walk in and pick a random rule for the fight, good or bad, like low gravity or a bomb stuck to you. Beating a bad one gets you better items. Combat and elite rooms lock behind you until everything is dead. Clearing one heals you a bit.
4. **Take an item.** You get a choice of 3. Keep one, turn it into Spores, or pay to reroll.
5. **Pack it in.** Items have shapes and go in a grid. Touching items that share a tag (Spore, Rot, Shell or Brass) give a set bonus, so where you put them matters.
6. **Spend your Spores.** Kills pay Spores into one wallet for the whole party. The shop sells items, healing and one weapon you don't have yet.
7. **Level up.** Kills give EXP too. Every level is +1% damage and max HP, and every second level makes the grid bigger, from 6x5 up to 8x6.
8. **Don't hang around.** Enemies get tougher the deeper you go, the longer you've been fighting and the better your items are. The clock in the top right shows how bad it has got, from *Dormant* all the way to *HAHAHAHA*.

There are 19 items so far, from common to legendary, and 3 of them are uniques you can only get in the Unique room. You can play on Easy, Normal or Hard.

## Weapons

You start a run with 2 of these, picked from 5 random ones. You get another halfway through and can buy more in shops. Every gun is modelled and animated in code, and shows its ammo on the gun itself, like the spore vial on the carbine draining as you shoot. Magic weapons have no ammo: they share one mana bar that fills back up by itself.

<table>
  <tr>
    <td width="25%" valign="top"><img src="media/readme/weapon-shotgun.jpg" alt="Puffcap Blunderbuss"><br><b>Puffcap Blunderbuss</b><br>Shotgun.<br><i>Alt:</i> hold to charge a bigger blast</td>
    <td width="25%" valign="top"><img src="media/readme/weapon-rifle.jpg" alt="Morel Carbine"><br><b>Morel Carbine</b><br>Automatic rifle.<br><i>Alt:</i> burst fire</td>
    <td width="25%" valign="top"><img src="media/readme/weapon-sniper.jpg" alt="Ironcap Siege Rifle"><br><b>Ironcap Siege Rifle</b><br>Heavy anti-tank rifle.<br>After four shots you ram a stake down the barrel.<br><i>Alt:</i> fire the stake</td>
    <td width="25%" valign="top"><img src="media/readme/weapon-pistols.jpg" alt="Chanterelle Eagles"><br><b>Chanterelle Eagles</b><br>Two bladed revolvers.<br><i>Alt:</i> throw them, then roots burst out of you and haul them back</td>
  </tr>
  <tr>
    <td valign="top"><img src="media/readme/weapon-spear.jpg" alt="Rootbound Spear"><br><b>Rootbound Spear</b><br>Winged spear. A quick poke with a very long reach.<br><i>Alt:</i> charge and throw it. A new one grows back, and its first hits heal you</td>
    <td valign="top"><img src="media/readme/weapon-hammer.jpg" alt="Carapace Maul"><br><b>Carapace Maul</b><br>Living beetle hammer. You take 30% less damage while holding it.<br><i>Alt:</i> ground slam, stronger from the air</td>
    <td valign="top"><img src="media/readme/weapon-wrench.jpg" alt="Wrench"><br><b>Wrench</b><br>Melee. Marks an enemy for your turrets.<br><i>Alt:</i> tap to build a turret, up to 2 at once. Hold to pick gun, slime or healing</td>
    <td valign="top"><img src="media/readme/weapon-sword.jpg" alt="Sword"><br><b>Twin Swords</b><br>Fast, wide slashes with both hands that make enemies bleed, and you move a bit faster.<br><i>Alt:</i> an X slash that flies through enemies</td>
  </tr>
  <tr>
    <td valign="top"><img src="media/readme/weapon-wand.jpg" alt="Coilspark Wand"><br><b>Coilspark Wand</b><br>Magic. Sparks that bend a little toward your target and jump to 2 more enemies.<br><i>Alt:</i> blink forward, through enemies</td>
    <td valign="top"><img src="media/readme/weapon-staff.jpg" alt="Briarroot Staff"><br><b>Briarroot Staff</b><br>Magic. Roots burst out of the ground in a wide arc in front of you and hold small enemies still.<br><i>Alt:</i> a curse ring that slows everything inside</td>
    <td valign="top"><img src="media/readme/weapon-symbols.jpg" alt="Emberbrand Hands"><br><b>Emberbrand Hands</b><br>Magic. Throw burning characters that stick to enemies, up to five on each. Tattoos spread over your hands as you cast.<br><i>Alt:</i> clap to blow them all up in blue fire</td>
    <td valign="top"><img src="media/readme/weapon-doll.jpg" alt="Rotstitch Doll"><br><b>Rotstitch Doll</b><br>Magic. Grow a big black golem with a deer's skull that fights for you, then stab needles (hold to keep going) into your doll to make its infection worse.<br><i>Alt:</i> crush the doll like a can, and the needles fly out of the golem</td>
  </tr>
</table>

## Enemies

<table>
  <tr>
    <td width="40%"><img src="media/readme/enemy-shellcap.jpg" alt="Shellcap"></td>
    <td valign="top"><h3>Shellcap</h3>An armoured hunter that works in a pack. It calls the others when it spots you, climbs, lunges, bashes you with its shell and grows broken plates back. Its glow changes with its mood.<br><br><b>Tip:</b> break the plates, then aim for the head.</td>
  </tr>
  <tr>
    <td><img src="media/readme/enemy-capling.jpg" alt="Capling"></td>
    <td valign="top"><h3>Capling</h3>A small colony worker that is very proud of its armour. One is easy, but they come in groups, surround you and take turns attacking. The more they hurt you, the more bloodthirsty they get.<br><br><b>Tip:</b> the glowing mushrooms on its back take extra damage.</td>
  </tr>
  <tr>
    <td><img src="media/readme/enemy-spitecap.jpg" alt="Spitecap"></td>
    <td valign="top"><h3>Spitecap</h3>A skinny little gunner with a living cannon bigger than itself. It hangs back and lobs exploding seed shells at where you're about to be. Its friends spot for it, so it can hit you without seeing you.<br><br><b>Tip:</b> rush it while it reloads, but inside 6 m it fires point blank.</td>
  </tr>
  <tr>
    <td><img src="media/readme/enemy-hoardmane.jpg" alt="Hoardmane"></td>
    <td valign="top"><h3>Hoardmane <sub>(rare mini-boss)</sub></h3>A huge brute that carries a tower of trash and throws whatever it digs out: spore bombs, slime, poison gas, rocks, logs, bear traps, even live Caplings. It eats mushrooms to heal and runs if you get close.<br><br><b>Tip:</b> its front is armoured, so shoot the pile. Rip the pile open and it goes berserk.</td>
  </tr>
  <tr>
    <td><img src="media/readme/enemy-hoard-king.jpg" alt="The Hoard King"></td>
    <td valign="top"><h3>The Hoard King <sub>(boss)</sub></h3>Lord of the Midden, sitting on a mountain of junk. The fight has four phases:<br><br><b>The Throne:</b> he throws trash, cars and shockwaves from the top of the heap.<br><b>The Rot Bloom:</b> healing pods open around the hall. Break them.<br><b>The Falling:</b> junk rains from the ceiling. Get off the red X.<br><b>The Ruin:</b> he rips out a pillar and swings it at you.</td>
  </tr>
</table>

## Co-op

- Up to 4 players. Host a lobby (with a password if you want), or send someone the invite link.
- Everyone picks their own weapons and items. Spores, EXP and levels are shared.
- If you go down, a teammate has 30 seconds to reach you and hold E. If you bleed out you lose your items and spectate until someone brings you back at the vending machine in a shop.
- Hold Tab to see everyone's health, weapon, items and ping.
- The host's browser runs the enemies and the others connect to it directly over WebRTC, with a relay as backup for awkward networks.

You play as a guest by default. Making an account just keeps your name if you switch browser. If the account server is down you can still play singleplayer.

## Controls

| Key | Action |
|---|---|
| WASD or arrow keys | Move |
| Shift | Sprint |
| Space | Jump |
| C (hold) | Crouch, which makes you harder to notice |
| V | Dash, in rooms with the Dash card |
| Left click / right click | Fire / alt fire |
| R | Reload |
| 1 to 8, or scroll | Switch weapon |
| E | Open door, buy, take, revive |
| I | Inventory (R turns the item you're dragging) |
| M | Map |
| Tab (hold) | Party and ping |
| T | Travel now (co-op) |
| Esc | Pause (hold it to leave fullscreen) |
| P | Pause and resume |

Everything except Esc can be rebound in Settings. Phones and tablets get basic touch controls.

## Roadmap

### Done

- [x] Full run from the menu to the boss, on a random seeded map
- [x] 6 finished weapons and 6 early ones, which you find during the run
- [x] Shellcap, Capling, Spitecap and Hoardmane
- [x] The Hoard King, a four phase final boss
- [x] Online co-op for up to 4, with reviving, spectating and respawns
- [x] Items, the grid inventory and set bonuses
- [x] Difficulty that scales with your run
- [x] Spores, the shop, rerolls, levels and the Unique room
- [x] Room twists, a random rule in half of the fights, marked on the map
- [x] Automated tests on every push
- [x] Real sound effects instead of placeholders

### Next

- [ ] **Elite modifiers:** single enemies that glow and explode, regenerate or shield their friends
- [ ] **More items:** effects, active items on a hotbar, weapon upgrades and cursed items, heading for 50+

### Later

- [ ] New enemy variants, and new moves deeper in the run
- [ ] Something worth finding in the rest, event and cellar rooms, which are mostly empty for now
- [ ] Real room art and item art
- [ ] Two more chapters, each with its own boss

Plans can change as I go.

## Run it yourself

```
git clone https://github.com/BALCER1/SporeBound.git
cd SporeBound
python -m http.server 8000
```

Then open http://localhost:8000. Any static server works, including Live Server in VS Code. You need internet because three.js and the other libraries load from a CDN.

### Tests

```
node tests/run.mjs
```

This plays the real game in headless Chrome and checks what happens. You need Node 22 or newer and Chrome, and there's nothing to install.

### Trying things out

Press the red DEV button in the top left of the main menu. A list appears next to it that takes you straight to a test arena where you summon enemies, a room with every item, the Unique room, the treasure room, a short run for finding weapons, or the boss.

### Where things are

| Folder | What's in it |
|---|---|
| `Proj.html` | The game page |
| `js/` | The game: engine, map, items, shop, menus and co-op |
| `js/weapons/` | One file per weapon, plus the shared weapon code |
| `js/enemies/` | Enemy models, animation and behaviour |
| `js/rooms/` | One file per room type |
| `css/` | Menus and HUD |
| `media/` | Pictures and sound |
| `supabase/` | Database setup for accounts and the lobby list |
| `tests/` | The automated tests |

## Inspiration

- **[Castanzakannon](https://github.com/BALCER1/Castanzakannon)**, a top down roguelike I made last year with Niall Concannon and Giuseppe Castagna. SporeBound is me taking that kind of game into 3D
- **Slay the Spire**, for the branching map where you choose your route
- **Risk of Rain 2**, for the fast movement, the alt fires that play completely differently and the difficulty that never stops climbing
- **Mushroom themed games** in general, for the glowy spore look

## Sounds

The sound effects come from free sound packs and open-source games like Red Eclipse, MegaGlest, LibreQuake and Unvanquished, cut and edited to fit. Everyone who made them is in [the sound credits](media/audio/CREDITS.md).

## Author

**Daniel Balcerzak** · [GitHub](https://github.com/BALCER1)
