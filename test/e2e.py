"""Browser test for the card using the mock hass in test/index.html.

Run from the repo root (needs `pip install playwright`; uses the installed Google Chrome):
    python3 test/e2e.py
Files are served from the repo by Playwright request interception (no web server needed).
Screenshots go to test/screenshots/ (git-ignored).
"""
import mimetypes
import os
import sys

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BASE = "http://card.test/test/index.html"
OUT = os.path.join(os.path.dirname(__file__), "screenshots")
os.makedirs(OUT, exist_ok=True)
TAG = "open-litter-robot-card"
P = "litter_robot_4"
VAC = f"vacuum.{P}_litter_box"
failures = []


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)


def open_page(browser, w, h, query=""):
    phone = w < 600
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if phone else 1,
                              has_touch=phone, is_mobile=phone, timezone_id="UTC", locale="en-US")

    def serve(route):
        path = os.path.join(ROOT, route.request.url.split("http://card.test/", 1)[1].split("?")[0])
        if not os.path.isfile(path):
            return route.fulfill(status=404, body="not found")
        ctype = "text/javascript" if path.endswith(".js") else (mimetypes.guess_type(path)[0] or "application/octet-stream")
        with open(path, "rb") as f:
            route.fulfill(status=200, body=f.read(), headers={"content-type": ctype, "cache-control": "no-store"})

    ctx.route("http://card.test/**", serve)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{BASE}?{query}")
    page.wait_for_function("window.__ready === true")
    page.wait_for_timeout(300)
    return ctx, page, errors


def q(page, js):
    """Evaluate `js` with r = the card's shadow root."""
    return page.evaluate(f"() => {{ const c = document.querySelector('{TAG}'); const r = c.shadowRoot; return ({js}); }}")


def click(page, selector):
    page.locator(f"{TAG} >> {selector}").first.click()
    page.wait_for_timeout(120)


def tab(page, name):
    click(page, f'button[data-tab="{name}"]')


def calls(page):
    return page.evaluate("window.__calls")


def last_call(page):
    c = calls(page)
    return c[-1] if c else None


def dialog_open(page):
    return page.locator(f"{TAG} >> #dlg").is_visible()


def row(page):
    """[text, data-act, disabled, class, icon, left, top, width, height, overflows] per button in the Main button row."""
    return q(page, "[...r.querySelectorAll('.btns .btn')].map(b => { const x = b.getBoundingClientRect(); return [b.textContent.trim(), b.dataset.act, b.disabled, b.className, b.querySelector('ha-icon')?.getAttribute('icon'), Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height), b.scrollWidth > b.clientWidth]; })")


def no_cancel_button(page):
    """True when no separate Cancel button exists anywhere in the card (old data-act=cancel or a third button)."""
    return q(page, "!r.querySelector('[data-act=cancel]') && r.querySelectorAll('.btns .btn').length <= 2")


CANCEL_TEXT = ("Stop the running cycle? Home Assistant's Litter-Robot integration does this by switching the robot off. "
               "Press Clean to switch it on and cycle again.")


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name), full_page=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)

    # ---- 360 px phone, light: header, every tab, no horizontal overflow
    ctx, page, errors = open_page(browser, 360, 780)
    check(q(page, "r.querySelector('.name').textContent") == "Litter-Robot 4", "device name from the device registry")
    chip = q(page, "[r.querySelector('.chip').textContent.trim(), r.querySelector('.chip').className]")
    check(chip[0] == "Ready" and "ready" in chip[1], f"status chip Ready/blue {chip}")
    check("ready" in q(page, "r.querySelector('svg.lr').getAttribute('class')"), "robot LED ring follows status (ready)")
    meta = q(page, "r.querySelector('.meta')?.textContent || ''")
    check("Last cycle 16 min ago" in meta and "Sleep" in meta, f"header meta line {meta!r}")
    rh = q(page, "r.querySelector('.robot').getBoundingClientRect().height")
    check(64 <= rh <= 80, f"header robot is 64-80 px tall ({rh})")
    shot(page, "phone360-light-main.png")
    btns = row(page)
    check([(b[0], b[1]) for b in btns] == [("Clean", "clean"), ("Reset", "reset")], f"exactly two buttons: Clean, Reset {btns}")
    check(no_cancel_button(page), "no separate Cancel button")
    check(len({b[6] for b in btns}) == 1, "the two buttons share one row")
    check(all(32 <= b[8] <= 40 for b in btns), f"buttons are small (32-40 px) {[b[8] for b in btns]}")
    check(btns[0][7] > btns[1][7], f"Clean is wider than Reset {[b[7] for b in btns]}")
    check(btns[0][2] is False and "primary" in btns[0][3] and btns[0][4] == "mdi:refresh", f"idle: Clean enabled, primary, refresh icon {btns[0]}")
    bars = q(page, "[...r.querySelectorAll('.lvl')].map(b => b.querySelector('.ll').textContent + ' ' + b.querySelector('b').textContent)")
    check(bars == ["Litter 84%", "Drawer 62%"], f"litter + drawer bars {bars}")
    check(not q(page, "!!r.querySelector('.line ha-icon[icon=\"mdi:tray-arrow-down\"]')")
          and "Hopper" not in q(page, "r.getElementById('tab').textContent"), "no hopper row on Main")
    check(not q(page, "[...r.querySelectorAll('.line')].some(l => l.textContent.includes('weight'))")
          and not q(page, "!!r.querySelector('.line ha-icon[icon=\"mdi:scale\"]')"), "no Last weight row on Main")
    for t in ["cats", "history", "settings", "main"]:
        tab(page, t)
        page.wait_for_timeout(150)
        html = q(page, "r.getElementById('tab').innerHTML")
        check(len(html) > 200, f"tab {t} renders content")
        missing = q(page, "[...r.querySelectorAll('ha-icon[data-missing]')].map(i => i.getAttribute('icon'))")
        check(not missing, f"tab {t}: every icon is in test/mdi-icons.js {missing}")
        ow = page.evaluate("document.documentElement.scrollWidth")
        check(ow <= 360, f"tab {t}: no horizontal overflow at 360 px ({ow})")
        shot(page, f"phone360-light-{t}.png")
    pills = q(page, "[...r.querySelectorAll('.tab')].map(b => Math.round(b.getBoundingClientRect().height))")
    check(all(h <= 56 for h in pills), f"tab bar is compact {pills}")

    # Clean -> vacuum.start
    click(page, 'button[data-act="clean"]')
    page.wait_for_timeout(100)
    check(last_call(page) == {"domain": "vacuum", "service": "start", "data": {"entity_id": VAC}}, f"Clean payload {last_call(page)}")
    page.wait_for_timeout(200)  # the mock robot starts cycling
    check(q(page, "r.querySelector('.chip').textContent.trim()") == "Cycling", "chip follows the state push (Cycling)")
    check("busy" in q(page, "r.querySelector('svg.lr').getAttribute('class')"), "LED ring turns yellow while cycling")
    btns = row(page)
    check([(b[0], b[1]) for b in btns] == [("Cancel", "stop"), ("Reset", "reset")], f"cycling: Clean turns into Cancel {btns}")
    check(btns[0][2] is False and "stop" in btns[0][3] and "primary" not in btns[0][3] and btns[0][4] == "mdi:stop",
          f"cycling: Cancel enabled, stop style, stop icon {btns[0]}")
    check(not q(page, "!!r.querySelector('[data-act=clean]')") and no_cancel_button(page), "cycling: still one button, no Clean next to it")
    cs = q(page, "(() => { const b = getComputedStyle(r.querySelector('[data-act=stop]')); return [b.color, b.backgroundColor]; })()")
    check(cs[0] != cs[1] and "219, 68, 55" not in cs[1], f"Cancel uses a tonal error style {cs}")
    shot(page, "phone360-light-main-cycling.png")
    # Cancel asks first (same text as the old Cancel button); dismissing sends nothing; confirming sends vacuum.stop
    n0 = len(calls(page))
    click(page, 'button[data-act="stop"]')
    check(dialog_open(page), "Cancel asks for confirmation")
    dlg = q(page, "[r.getElementById('dlg-text').textContent, [...r.querySelectorAll('#dlg-btns button')].map(b => b.textContent)]")
    check(dlg == [CANCEL_TEXT, ["Cancel", "Stop"]], f"Cancel confirmation text and buttons unchanged {dlg}")
    shot(page, "phone360-light-cancel-confirm.png")
    click(page, '#dlg-btns button[data-v="0"]')
    check(len(calls(page)) == n0 and not dialog_open(page), "dismissed Cancel sends nothing")
    check(row(page)[0][:2] == ["Cancel", "stop"], "dismissed Cancel keeps the Cancel button")
    click(page, 'button[data-act="stop"]')
    click(page, '#dlg-btns button[data-v="1"]')
    check(len(calls(page)) == n0 + 1 and last_call(page) == {"domain": "vacuum", "service": "stop", "data": {"entity_id": VAC}},
          f"Cancel payload {last_call(page)}")
    page.wait_for_timeout(200)  # the mock robot switches off
    check(row(page)[0][:3] == ["Clean", "clean", False], f"after Cancel the button reads Clean again {row(page)[0]}")
    # a cycle that ends on its own: Clean -> Cancel -> Clean, then Clean starts a new cycle
    click(page, 'button[data-act="clean"]')
    page.wait_for_timeout(200)
    check(row(page)[0][:2] == ["Cancel", "stop"], "second cycle shows Cancel")
    page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', 'ccc'); window.__push('{VAC}', 'docked'); }}")
    page.wait_for_timeout(150)
    check(q(page, "r.querySelector('.chip').textContent.trim()") == "Ready", "chip back to Ready after the cycle")
    check(row(page)[0][:3] == ["Clean", "clean", False] and no_cancel_button(page), f"button back to Clean after the cycle ends {row(page)[0]}")
    n0 = len(calls(page))
    click(page, 'button[data-act="clean"]')
    check(len(calls(page)) == n0 + 1 and last_call(page) == {"domain": "vacuum", "service": "start", "data": {"entity_id": VAC}} and not dialog_open(page),
          f"Clean after the cycle: vacuum.start without a confirmation {last_call(page)}")
    page.wait_for_timeout(200)
    page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', 'rdy'); window.__push('{VAC}', 'docked'); }}")
    page.wait_for_timeout(100)
    # the same states that enabled the old Cancel: cycling status codes and a cleaning/paused vacuum
    for code, vs, want in [("ec", "docked", "Cancel"), ("p", "docked", "Cancel"), ("csi", "docked", "Cancel"), ("rdy", "paused", "Cancel"),
                           ("rdy", "cleaning", "Cancel"), ("cd", "docked", "Clean"), ("dfs", "docked", "Clean"), ("rdy", "docked", "Clean")]:
        page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', '{code}'); window.__push('{VAC}', '{vs}'); }}")
        page.wait_for_timeout(60)
        check(row(page)[0][0] == want, f"status {code} / vacuum {vs} -> {want} ({row(page)[0][0]})")
    # cycling robot drops offline -> the button is disabled
    page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', 'ccp'); window.__push('{VAC}', 'cleaning'); }}")
    page.wait_for_timeout(60)
    page.evaluate(f"() => window.__push('{VAC}', 'unavailable')")
    page.wait_for_timeout(60)
    b = row(page)[0]
    check(b[2] is True and b[0] == "Clean", f"cycling robot going unavailable -> disabled Clean {b}")
    n0 = len(calls(page))
    page.locator(f'{TAG} >> .btns .btn').first.click(force=True)
    page.wait_for_timeout(100)
    check(len(calls(page)) == n0 and not dialog_open(page), "a disabled button sends nothing")
    page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', 'rdy'); window.__push('{VAC}', 'docked'); }}")
    page.wait_for_timeout(60)
    # Reset asks first
    n0 = len(calls(page))
    click(page, 'button[data-act="reset"]')
    check(dialog_open(page), "Reset asks for confirmation")
    shot(page, "phone360-light-reset-confirm.png")
    click(page, '#dlg-btns button[data-v="0"]')
    check(len(calls(page)) == n0, "dismissed Reset sends nothing")
    click(page, 'button[data-act="reset"]')
    click(page, '#dlg-btns button[data-v="1"]')
    check(last_call(page) == {"domain": "button", "service": "press", "data": {"entity_id": f"button.{P}_reset"}}, f"Reset payload {last_call(page)}")
    check(not errors, f"no console errors (phone light) {errors}")
    ctx.close()

    # ---- Cats
    ctx, page, errors = open_page(browser, 360, 780)
    tab(page, "cats")
    page.wait_for_timeout(150)
    cats = q(page, "[...r.querySelectorAll('.cat')].map(c => ({n: c.querySelector('.cn').textContent, w: c.querySelector('.cw span').textContent, sub: c.querySelector('.cat-main .muted').textContent, img: c.querySelector('img.av') ? 1 : 0, spark: c.querySelector('.spark polyline') ? 1 : 0}))")
    check([c["n"] for c in cats] == ["Mochi", "Tofu"], f"pets discovered via the config entry, other devices ignored {cats}")
    check(cats[0]["w"].replace("\xa0", " ") == "9.8 lb" and cats[1]["w"].replace("\xa0", " ") == "12.4 lb", f"weights in the sensor's unit {[c['w'] for c in cats]}")
    check(cats[0]["img"] == 1 and cats[1]["img"] == 0, "image entity as avatar, initial otherwise")
    check(all(c["spark"] for c in cats), "30-day weight sparklines")
    check(cats[0]["sub"].startswith("3 today") and "min ago" in cats[0]["sub"], f"visits today + last visit {cats[0]['sub']!r}")
    ws = page.evaluate("window.__ws")
    check(ws and ws[0]["type"] == "history/history_during_period" and f"sensor.{P}_status_code" in ws[0]["entity_ids"]
          and "sensor.mochi_weight" in ws[0]["entity_ids"] and ws[0]["minimal_response"] and ws[0]["no_attributes"],
          f"history WS request {ws[:1]}")
    check(len(ws) == 1, f"history fetched once, not per render ({len(ws)})")

    # ---- History
    tab(page, "history")
    rows = q(page, "r.querySelectorAll('.ev').length")
    check(rows == 15, f"15 events before Show all ({rows})")
    first = q(page, "[...r.querySelectorAll('.ev')].slice(0, 2).map(e => e.querySelector('.ev-main').textContent + ' | ' + e.querySelector('time').textContent)")
    check(first[0].startswith("Clean cycle complete") and "16 min ago" in first[0] and first[1].startswith("Mochi visited"), f"newest first with relative times {first}")
    more = q(page, "r.querySelector('[data-act=hist-all]').textContent")
    click(page, '[data-act="hist-all"]')
    allrows = q(page, "r.querySelectorAll('.ev').length")
    check(allrows > 15 and more == f"Show all {allrows}", f"Show all expands ({more} -> {allrows})")
    filters = q(page, "[...r.querySelectorAll('.pills .mbtn')].map(b => [b.textContent, Math.round(b.getBoundingClientRect().height)])")
    check([f[0] for f in filters] == ["All", "Cycles", "Cats", "Hopper"] and all(32 <= f[1] <= 36 for f in filters), f"filter pills (32 px) {filters}")
    click(page, '[data-act="hfilter"][data-f="cat"]')
    labels = q(page, "[...r.querySelectorAll('.ev-main')].map(e => e.textContent)")
    check(labels and all("visited" in l or "Cat" in l for l in labels), f"Cats filter {labels[:3]}")
    click(page, '[data-act="hfilter"][data-f="hopper"]')
    labels = q(page, "[...r.querySelectorAll('.ev-main')].map(e => e.textContent)")
    check(labels == ["Hopper: Enabled", "Hopper: Empty", "Hopper: Litter low"], f"hopper history {labels}")
    click(page, '[data-act="hfilter"][data-f="cycle"]')
    click(page, '[data-act="hist-all"]')
    labels = q(page, "[...r.querySelectorAll('.ev-main')].map(e => e.textContent)")
    check("Overtorque fault" in labels and "Offline" in labels and any(l.startswith("Drawer almost full") for l in labels), f"faults/offline/drawer in Cycles {set(labels)}")
    shot(page, "phone360-light-history-cycles.png")

    # ---- Settings: native controls per domain
    tab(page, "settings")
    labels = q(page, "[...r.querySelectorAll('.ctl .cl')].map(e => e.firstChild.textContent.trim())")
    for want in ["Cycle delay", "Globe light", "Globe brightness", "Panel brightness", "Sleep mode", "Sleep starts", "Panel lockout", "Power", "Connection", "Firmware", "Total cycles"]:
        check(want in labels, f"settings row {want}")
    check(labels.index("Power") < labels.index("LitterHopper") < labels.index("Connection"), f"LitterHopper row in Device, after Power {labels}")
    hop = q(page, "(() => { const b = r.querySelector('button.ctl[data-entity$=\"_hopper_status\"]'); return b && [b.querySelector('.val').textContent.trim(), b.dataset.entity, Math.round(b.getBoundingClientRect().height)]; })()")
    check(hop and hop[0] == "Enabled" and hop[1] == f"sensor.{P}_hopper_status" and 40 <= hop[2] <= 52, f"LitterHopper row shows Enabled, sized like the other rows {hop}")
    page.evaluate("() => window.addEventListener('hass-more-info', (e) => (window.__more = e.detail.entityId))")
    click(page, f'button.ctl[data-entity="sensor.{P}_hopper_status"]')
    check(page.evaluate("window.__more") == f"sensor.{P}_hopper_status", "tapping the LitterHopper row opens its more-info")
    page.locator(f'{TAG} >> select[data-entity="select.{P}_clean_cycle_wait_time_minutes"]').select_option("15")
    page.wait_for_timeout(100)
    check(last_call(page) == {"domain": "select", "service": "select_option", "data": {"entity_id": f"select.{P}_clean_cycle_wait_time_minutes", "option": "15"}}, f"cycle delay payload {last_call(page)}")
    opts = q(page, f"[...r.querySelector('select[data-entity=\"select.{P}_globe_light\"]').options].map(o => o.textContent)")
    check(opts == ["Off", "On", "Auto"], f"select options use HA translations {opts}")
    click(page, f'button[data-act="toggle"][data-entity="switch.{P}_panel_lockout"]')
    check(last_call(page) == {"domain": "switch", "service": "turn_on", "data": {"entity_id": f"switch.{P}_panel_lockout"}}, f"panel lockout payload {last_call(page)}")
    click(page, 'button[data-act="sleep"]')
    check(last_call(page) == {"domain": "litterrobot", "service": "set_sleep_mode", "data": {"entity_id": VAC, "enabled": False}}, f"sleep toggle payload {last_call(page)}")
    page.wait_for_timeout(150)
    click(page, 'button[data-act="sleep"]')
    page.wait_for_timeout(150)
    page.locator(f'{TAG} >> input[data-act="sleep-time"]').fill("23:30")
    page.locator(f'{TAG} >> input[data-act="sleep-time"]').dispatch_event("change")
    page.wait_for_timeout(100)
    check(last_call(page) == {"domain": "litterrobot", "service": "set_sleep_mode", "data": {"entity_id": VAC, "enabled": True, "start_time": "23:30:00"}}, f"sleep start payload {last_call(page)}")
    check(not errors, f"no console errors (cats/history/settings) {errors}")
    stub = page.evaluate(f"customElements.get('{TAG}').getStubConfig(window.__hass)")
    check(stub == {"device_id": "dev0000000000000000000000000robot"}, f"getStubConfig finds the robot device {stub}")
    reg = page.evaluate(f"window.customCards.find(c => c.type === '{TAG}')")
    check(reg and reg["name"] == "Open Litter-Robot Card", "registered in window.customCards")
    err = page.evaluate(f"() => {{ try {{ document.createElement('{TAG}').setConfig({{}}); return ''; }} catch (e) {{ return e.message; }} }}")
    check("device_id" in err, f"setConfig without device_id explains itself {err!r}")
    ctx.close()

    # ---- missing entities: rows disappear, nothing throws
    ctx, page, errors = open_page(browser, 360, 780, "variant=missing")
    btns = q(page, "[...r.querySelectorAll('.btns .btn')].map(b => b.textContent.trim())")
    check(btns == ["Clean"], f"no Reset entity -> only the Clean button {btns}")
    check(q(page, "r.querySelectorAll('.lvl').length") == 1, "no drawer sensor -> no drawer bar")
    check(not q(page, "!!r.querySelector('.line')"), "no hopper / warning lines")
    shot(page, "phone360-missing-main.png")
    tab(page, "settings")
    labels = q(page, "[...r.querySelectorAll('.ctl .cl')].map(e => e.firstChild.textContent.trim())")
    check("Globe brightness" not in labels and "Power" not in labels and "Firmware" not in labels and "Cycle delay" in labels, f"missing settings hidden {labels}")
    check("LitterHopper" not in labels, f"no hopper -> no LitterHopper row in Settings {labels}")
    tab(page, "cats")
    cats = q(page, "[...r.querySelectorAll('.cat')].map(c => c.querySelector('.cn').textContent + ':' + c.querySelector('.cw span').textContent)")
    check(cats == ["Mochi:9.8\xa0lb", "Tofu:–"] or cats == ["Mochi:9.8 lb", "Tofu:–"], f"cat without weight sensor still listed {cats}")
    tab(page, "history")
    page.wait_for_timeout(150)
    check(q(page, "r.querySelectorAll('.ev').length") > 0 and q(page, "!r.querySelector('[data-f=hopper]')"), "history without hopper filter")
    shot(page, "phone360-missing-history.png")
    check(not errors, f"no console errors (missing) {errors}")
    ctx.close()

    for query, label in [("cfg=bad", "unknown device_id"), ("variant=empty", "device without entities"), ("variant=nopets", "no pets"),
                         ("variant=nows", "no callWS"), ("ws=fail", "history WS failing")]:
        ctx, page, errors = open_page(browser, 360, 780, query)
        for t in ["cats", "history", "settings", "main"]:
            tab(page, t)
        txt = q(page, "r.querySelector('ha-card').textContent")
        check(not errors and "Render error" not in txt, f"{label}: renders without errors {errors}")
        if query in ("cfg=bad", "variant=empty"):
            check("No Litter-Robot entities found" in txt, f"{label}: friendly message")
        if query == "ws=fail":
            tab(page, "history")
            check("History unavailable" in q(page, "r.getElementById('tab').textContent"), "history error is shown")
        if query == "variant=nopets":
            tab(page, "cats")
            check("No cats found" in q(page, "r.getElementById('tab').textContent"), "no pets message")
        shot(page, f"phone360-{label.replace(' ', '-')}.png")
        ctx.close()

    # ---- overrides: title, entities, cats
    ctx, page, errors = open_page(browser, 360, 780, "cfg=override")
    check(q(page, "r.querySelector('.name').textContent") == "Upstairs box", "title override")
    check(q(page, "r.querySelector('.lvl b').textContent") == "62%", "entities override (litter -> another sensor)")
    tab(page, "cats")
    check(q(page, "[...r.querySelectorAll('.cn')].map(e => e.textContent)") == ["Mochi"], "cats override")
    check(not errors, f"no console errors (override) {errors}")
    ctx.close()

    # ---- dark, drawer full + fault lines; offline
    ctx, page, errors = open_page(browser, 360, 780, "theme=dark&variant=drawerfull")
    chip = q(page, "[r.querySelector('.chip').textContent.trim(), r.querySelector('.chip').className, r.querySelector('svg.lr').getAttribute('class')]")
    check(chip[0] == "Drawer full" and "bad" in chip[1] and "bad" in chip[2], f"drawer full is red {chip}")
    bg = q(page, "getComputedStyle(r.querySelector('ha-card')).backgroundColor")  # harness ha-card mimics HA's
    check(bg == "rgb(28, 28, 28)", f"dark theme follows HA variables ({bg})")
    check(q(page, "r.querySelector('.lvl.bad') !== null"), "full drawer bar is red")
    check(q(page, "[...r.querySelectorAll('.line')].some(l => l.textContent.includes('Laser'))"), "laser dirty warning line")
    shot(page, "phone360-dark-drawerfull.png")
    check(not q(page, "r.getElementById('tab').textContent.includes('Hopper')"), "hopper problem stays off Main")
    for t in ["cats", "history", "settings"]:
        tab(page, t)
        shot(page, f"phone360-dark-{t}.png")
    hop = q(page, f"(() => {{ const b = r.querySelector('button.ctl[data-entity=\"sensor.{P}_hopper_status\"]'); return b && [b.className, b.querySelector('.val').textContent.trim()]; }})()")
    check(hop and "warn" in hop[0] and hop[1] == "Litter low", f"hopper problem is highlighted in Settings {hop}")
    check(not errors, f"no console errors (dark) {errors}")
    ctx.close()
    ctx, page, errors = open_page(browser, 360, 780, "variant=offline")
    chip = q(page, "[r.querySelector('.chip').textContent.trim(), r.querySelector('svg.lr').getAttribute('class')]")
    check(chip[0] == "Offline" and "off" in chip[1], f"offline is grey {chip}")
    b = row(page)
    check(len(b) == 2 and b[0][:3] == ["Clean", "clean", True] and no_cancel_button(page), f"offline: Clean disabled, no Cancel {b}")
    check(b[1][:3] == ["Reset", "reset", False], f"offline: Reset follows its own entity {b[1]}")
    n0 = len(calls(page))
    page.locator(f'{TAG} >> .btns .btn').first.click(force=True)
    page.wait_for_timeout(100)
    check(len(calls(page)) == n0, "offline: pressing the disabled button sends nothing")
    check("Last seen" in q(page, "r.querySelector('.meta').textContent"), "offline meta shows last seen")
    ctx.close()
    ctx, page, errors = open_page(browser, 360, 780, "variant=sleeping")
    chip = q(page, "[r.querySelector('.chip').textContent.trim(), r.querySelector('.meta').textContent]")
    check(chip[0] == "Sleeping" and "Sleeping until" in chip[1], f"sleeping chip + meta {chip}")
    ctx.close()

    # ---- loaded mid-cycle, button row from 320 to 600 px card widths, light and dark
    for theme in ["light", "dark"]:
        ctx, page, errors = open_page(browser, 640, 900, f"theme={theme}&variant=cycling")
        for w in [320, 360, 420, 520, 600]:
            page.evaluate(f"() => {{ document.getElementById('wrap').style.maxWidth = '{w}px'; }}")
            for code, vs, want in [("ccp", "cleaning", "Cancel"), ("rdy", "docked", "Clean")]:
                page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', '{code}'); window.__push('{VAC}', '{vs}'); }}")
                page.wait_for_timeout(80)
                cw = q(page, "Math.round(r.querySelector('ha-card').getBoundingClientRect().width)")
                b = row(page)
                ok = (len(b) == 2 and b[0][0] == want and b[1][0] == "Reset" and b[0][6] == b[1][6]
                      and b[0][7] > b[1][7] and not b[0][9] and not b[1][9] and all(32 <= x[8] <= 40 for x in b)
                      and b[1][5] + b[1][7] <= q(page, "Math.round(r.querySelector('ha-card').getBoundingClientRect().right)"))
                check(ok and cw == w, f"{theme} {w}px card: [{want}] [Reset] in one row, primary wider, no clipping {[x[0] for x in b]} {[x[7] for x in b]}")
                if w in (320, 600) and want == "Cancel":
                    shot(page, f"w{w}-{theme}-cycling.png")
        page.evaluate("() => { document.getElementById('wrap').style.maxWidth = '360px'; }")
        page.evaluate(f"() => {{ window.__push('sensor.{P}_status_code', 'ccp'); window.__push('{VAC}', 'cleaning'); }}")
        page.wait_for_timeout(80)
        cs = q(page, "(() => { const s = getComputedStyle(r.querySelector('[data-act=stop]')); return [s.color, s.backgroundColor, s.borderTopColor]; })()")
        check(len(set(cs)) == 3, f"{theme}: Cancel colours are distinct (text/background/border) {cs}")
        check(not errors, f"no console errors (widths {theme}) {errors}")
        ctx.close()
    ctx, page, errors = open_page(browser, 360, 780, "variant=cycling")
    b = row(page)
    check([(x[0], x[1], x[2]) for x in b] == [("Cancel", "stop", False), ("Reset", "reset", False)], f"loaded mid-cycle: [Cancel] [Reset] {b}")
    click(page, 'button[data-act="stop"]')
    check(dialog_open(page) and q(page, "r.getElementById('dlg-text').textContent") == CANCEL_TEXT, "loaded mid-cycle: Cancel asks first")
    click(page, '#dlg-btns button[data-v="1"]')
    check(calls(page) == [{"domain": "vacuum", "service": "stop", "data": {"entity_id": VAC}}], f"loaded mid-cycle: only vacuum.stop sent {calls(page)}")
    check(not errors, f"no console errors (cycling) {errors}")
    ctx.close()
    ctx, page, errors = open_page(browser, 360, 780, "variant=cycling,offline")
    b = row(page)
    check(b[0][:3] == ["Clean", "clean", True] and no_cancel_button(page), f"cycling but offline: disabled, no Cancel {b[0]}")
    ctx.close()

    # ---- desktop light + dark
    for theme in ["light", "dark"]:
        ctx, page, errors = open_page(browser, 1280, 800, f"theme={theme}")
        for t in ["main", "cats", "history", "settings"]:
            tab(page, t)
            shot(page, f"desktop-{theme}-{t}.png")
        check(not errors, f"no console errors (desktop {theme}) {errors}")
        ctx.close()

    browser.close()

print(f"\n{len(failures)} failure(s)")
sys.exit(1 if failures else 0)
