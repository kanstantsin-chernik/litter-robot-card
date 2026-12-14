# Open Litter-Robot Card

A compact, English Lovelace card for Whisker **Litter-Robot** boxes on Home Assistant's core
[Litter-Robot integration](https://www.home-assistant.io/integrations/litterrobot/) (`litterrobot`):
status with a live LED ring, litter and drawer levels, a Clean button that turns into Cancel while a
cycle runs, Reset, your cats, the activity history and the robot's settings, in four tabs.

<p>
  <img src="docs/screenshots/phone-light-main.png" width="320" alt="Main tab on a phone, light theme">
  <img src="docs/screenshots/phone-dark-main.png" width="320" alt="Main tab on a phone, dark theme">
</p>
<p>
  <img src="docs/screenshots/phone-dark-cats.png" width="240" alt="Cats tab, phone, dark">
  <img src="docs/screenshots/phone-light-history.png" width="240" alt="History tab, phone, light">
</p>

All screenshots come from the mock test harness with a made-up robot, made-up cats and synthetic
history; its icons are the same Material Design Icons Home Assistant draws.

- Lovelace type: `custom:open-litter-robot-card`
- One ES module (`litter-robot-card.js`), vanilla custom element, no build step, no external imports.
- An independent rewrite inspired by [smokedropp23/ha-litter-robot-card](https://github.com/smokedropp23/ha-litter-robot-card)
  ("Nova UI"). It uses a different element name, so it can be loaded next to
  the original `custom:ha-litter-robot-card`.

## Requirements

- Home Assistant with the core **Litter-Robot** integration set up for your Whisker account.
- Tested with Home Assistant 2026.12 on a **Litter-Robot 4** with a LitterHopper. The Litter-Robot 3 and 5
  use the same entities for the most part; anything your model doesn't have is simply not shown.

## Install

### HACS (custom repository)

1. HACS → ⋮ → **Custom repositories** → add `https://github.com/kanstantsin-chernik/litter-robot-card`,
   type **Dashboard**.
2. Find **Open Litter-Robot Card** in HACS and **Download** it.
3. Reload the browser (or the Companion app).

### Manual

1. Download `litter-robot-card.js` from the
   [latest release](https://github.com/kanstantsin-chernik/litter-robot-card/releases/latest).
2. Copy it to `/config/www/litter-robot-card.js`.
3. **Settings → Dashboards → ⋮ → Resources → Add resource**: URL `/local/litter-robot-card.js`,
   type **JavaScript module**. (YAML alternative: `frontend: extra_module_url: [/local/litter-robot-card.js]`
   in `configuration.yaml`, then restart.)
4. Reload the browser. After updating the file later, add or bump a `?v=` suffix on the resource URL
   (e.g. `/local/litter-robot-card.js?v=1.0.3`) so phones don't keep a cached copy.

### Add the card

```yaml
type: custom:open-litter-robot-card
device_id: 0123456789abcdef0123456789abcdef
```

It also shows up in the dashboard card picker as *Open Litter-Robot Card*, with the first Litter-Robot
already filled in. To find a device id by hand: **Settings → Devices & services → Devices**, open the
robot, and copy the last part of the page URL.

## Configuration

```yaml
type: custom:open-litter-robot-card
device_id: 0123456789abcdef0123456789abcdef   # required
title: Upstairs box                          # optional
entities:                                    # optional overrides
  waste: sensor.my_drawer_level
cats:                                        # optional, replaces the auto-discovered cats
  - name: Mochi
    weight: sensor.mochi_weight
    visits: sensor.mochi_visits_today
```

| Option | Default | Description |
|---|---|---|
| `device_id` | required | The Litter-Robot device. |
| `title` | device name | Title in the header. |
| `entities` | auto | Override any discovered entity, keyed as in the table below. |
| `cats` | auto | List of `{name, weight, visits, image}` entity ids; replaces the discovered pets. |

### How entities are found

Everything is discovered from Home Assistant's entity registry: entities of the robot's device are
matched by the integration's `translation_key` (falling back to the entity id suffix), never by their
names, so renamed entities and other languages work. Cats are the integration's per-pet devices
(`<cat> Weight`, `<cat> Visits today`, the pet image) that belong to the same config entry as the robot.
Entities that are missing or disabled just hide their row.

| Key | Entity (translation key) | Used for |
|---|---|---|
| `vacuum` | `vacuum.*` (`litter_box`) | Clean / Cancel button, sleep mode |
| `status` | `sensor.*_status_code` | Status chip, LED colour, history |
| `litter`, `waste` | `sensor.*_litter_level`, `sensor.*_waste_drawer` | Level bars |
| `reset` | `button.*_reset` | Reset |
| `hopper_status`, `hopper_connected` | `sensor.*_hopper_status`, `binary_sensor.*_hopper_connected` | Hopper line, hopper history |
| `pet_weight` | `sensor.*_pet_weight` | Cat visits in the history |
| `sleeping`, `sleep_mode`, `sleep_start`, `sleep_end` | `binary_sensor.*_sleeping`, `binary_sensor.*_sleep_mode`, `sensor.*_sleep_mode_{start,end}_time` | Header, sleep settings |
| `cycle_delay`, `globe_light`, `globe_brightness`, `panel_brightness` | `select.*` (`cycle_delay`, `globe_light`, `globe_brightness`, `brightness_level`) | Settings |
| `panel_lockout`, `night_light_mode`, `night_light` | `switch.*_panel_lockout`, `switch.*_night_light_mode` (LR3), `light.*_night_light` (LR5) | Settings |
| `power`, `online`, `last_seen`, `firmware`, `total_cycles` | `binary_sensor.*_power_status`, `binary_sensor.*_online`, `sensor.*_last_seen`, `update.*_firmware`, `sensor.*_total_cycles` | Device info |
| `laser_dirty`, `drawer_removed`, `bonnet_removed` | `binary_sensor.*` | Warning lines on Main |

Some of these (sleeping, sleep mode, power status, hopper connected, total cycles) are disabled by
default in the integration; enable them under the device page if you want them on the card.

## Features

### Header

<img src="docs/screenshots/phone-light-cycling.png" width="240" alt="Cycling"> <img src="docs/screenshots/phone-dark-drawer-full.png" width="240" alt="Drawer full, dark">

A small drawing of the robot whose LED ring follows the status: **blue** ready, **yellow** cycling or
cat detected, **orange** drawer almost full, **red** drawer full or a fault, **grey** off, offline or
sleeping. Next to it the name, a status chip (tap it for the status sensor's details) and one line such
as *Last cycle 16 min ago · Sleep 10:00 PM–7:00 AM*, *Sleeping until 7:00 AM*, or *Last seen 3 h ago*
when the robot is offline. State texts use Home Assistant's own translations, with the integration's
English texts as a fallback.

### Main

<img src="docs/screenshots/phone-light-main.png" width="240" alt="Main tab, idle: Clean and Reset"> <img src="docs/screenshots/phone-dark-cycling.png" width="240" alt="Main tab mid-cycle, dark: Cancel and Reset">

- **Litter** and **Drawer** level bars (orange from 80 % drawer / 35 % litter, red at full / 15 %).
- Two buttons: **Clean** (or **Cancel** during a cycle) and **Reset**.
- **Clean** starts a clean cycle: `vacuum.start` on the litter box entity.
- While a cycle runs (or is paused) the same button turns into a red **Cancel** with a stop icon. It
  stops the cycle with `vacuum.stop` and asks first, because the core integration implements *stop* by
  switching the robot's power off; **Clean** switches it back on and cycles. When the cycle ends the
  button reads **Clean** again. It is disabled while the robot is offline or unavailable.
- **Reset** presses the integration's Reset button (`button.press`), after a confirmation: it clears
  errors and may start a cycle.
- One-line warnings when they apply, such as dirty laser sensors or a removed drawer.

### Cats

One row per cat: photo (the integration's pet image, or an initial), name, visits today, time of the
last visit, current weight in the sensor's unit and a 30-day weight sparkline from the recorder.

### History

The last 15 events, newest first, with **Show all**: cat visits (named by the cat's visit counter or the
closest weight), completed clean cycles, drawer-full and fault states, offline periods and, with a
hopper, hopper status changes. Filter pills: **All / Cycles / Cats / Hopper**.

The core integration (as of 2026.12) offers no activity-history action or event entities, so the card
builds this from the recorder's history of the status, pet-weight, hopper and per-cat sensors over the
last 30 days (`history/history_during_period`). Anything the recorder excludes or has purged won't appear.

### Settings

<img src="docs/screenshots/phone-light-settings.png" width="240" alt="Settings tab">

Cycle delay, globe light mode and brightness, panel brightness, night light (LR3/LR5), sleep mode with
its start time (through the integration's `litterrobot.set_sleep_mode` action) and the sleep window,
panel lockout, and device info: power source, LitterHopper status (only with a hopper connected; tap
for its history), connection and last seen, firmware
(with a pending update) and the total cycle count. Each uses the native action of its domain
(`select.select_option`, `switch.turn_on` / `turn_off`, …).

### Layout

Light and dark themes through Home Assistant's theme variables; works from a 360 px phone up.

<img src="docs/screenshots/desktop-dark-history.png" width="420" alt="History, desktop, dark">

## Development

```sh
python3 -m venv .venv && .venv/bin/pip install playwright pillow
.venv/bin/python test/e2e.py              # browser tests against the mock hass (uses installed Chrome)
.venv/bin/python test/docs_screenshots.py # regenerate docs/screenshots/
```

`test/index.html` is a mock Home Assistant (`hass.states`, `entities`, `devices`, `formatEntityState`,
`callService`, `callWS` for history) fed by the synthetic `test/fixture.json`; `?variant=` switches to
cycling, drawer-full, offline, sleeping, missing-entities and other states. The tests check every tab,
the exact service calls of each button and setting, the confirmations, missing entities, the dark
theme and a 360 px width.

`./deploy.sh` copies the file to a Home Assistant host over SSH and bumps the `?v=` of its
`extra_module_url` entry; settings live in a git-ignored `deploy.json` (see `deploy.example.json`),
and `DRY_RUN=1 ./deploy.sh` only reports what it would do.

## Credits

- [smokedropp23/ha-litter-robot-card](https://github.com/smokedropp23/ha-litter-robot-card) ("Nova UI",
  MIT), where this card started: the idea of a device-like Litter-Robot card with
  status, levels, cats and the Clean / Stop / Reset controls. This version is a rewrite: English UI,
  device-based auto-discovery, a compact tabbed layout, history and settings. It ships no device
  photos; the robot is an original SVG drawing.
- Status and hopper texts follow Home Assistant's core `litterrobot` integration.
- The test harness draws the card's icons from [Material Design Icons](https://pictogrammers.com/library/mdi/)
  path data (`@mdi/js`, Apache-2.0), vendored in `test/mdi-icons.js`; the card itself uses Home
  Assistant's own `ha-icon`.
- The tab layout follows [Open Dreame Vacuum Card](https://github.com/kanstantsin-chernik/dreame-vacuum-card).

Litter-Robot, LitterHopper and Whisker are trademarks of their owner. This project is not affiliated
with or endorsed by Whisker.

## License

MIT, see [LICENSE](LICENSE).
