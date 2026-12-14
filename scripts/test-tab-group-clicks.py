"""Run with python3 scripts/test-tab-group-clicks.py /path/to/tasteful-browser.

Requires Selenium and geckodriver. Uses a disposable headless profile.
"""

import shutil
import sys
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait


def check_group(browser):
    wait = WebDriverWait(browser, 5, poll_frequency=0.05)
    browser.execute_script("""
        const tabs = Array.from({length: 6}, () =>
          gBrowser.addTrustedTab("about:blank", {inBackground: true, skipAnimation: true})
        );
        const group = gBrowser.addTabGroup(tabs, {label: "AI", color: "blue"});
        group.setAttribute("ai-control-group", "true");
        group.collapsed = true;
    """)

    def run(script, *args):
        return browser.execute_script(
            """
            const group = document.querySelector("tab-group[ai-control-group]");
            const panel = document.getElementById("tabgroup-preview-panel");
            const box = group.labelContainerElement.getBoundingClientRect();
            // Exercise popup hit testing. Calling label.click() bypasses it.
            function mouse(type, x, y) {
              window.synthesizeMouseEvent(type, x, y, {
                button: 0, clickCount: 1, inputSource: MouseEvent.MOZ_SOURCE_MOUSE,
                identifier: window.windowUtils.DEFAULT_MOUSE_POINTER_ID,
              }, {isDOMEventSynthesized: true});
            }
            function click(x, y) {
              mouse("mousedown", x, y);
              mouse("mouseup", x, y);
            }
        """
            + script,
            *args,
        )

    def check_label():
        # Restored groups keep their label and color but lose the live AI marker.
        live, restored = run("""
            function appearance() {
              const style = getComputedStyle(group.labelElement);
              const band = getComputedStyle(group.labelContainerElement, "::before");
              return [box.width, band.height, band.borderRadius, band.getPropertyValue("corner-shape"),
                      band.backgroundColor, style.color, style.fontSize];
            }
            const live = appearance();
            group.removeAttribute("ai-control-group");
            const restored = appearance();
            group.setAttribute("ai-control-group", "true");
            return [live, restored];
        """)
        assert live == restored, (live, restored)
        assert live[3] in ("squircle", "superellipse(2)"), live
        # Compare both ends of the band with the regular tab background.
        assert run("""
            const { collapsed, hasActiveTab, labelContainerElement, overflowContainer, tabs } = group;
            const end = !collapsed ? tabs.at(-1) : hasActiveTab ? overflowContainer : labelContainerElement;
            const startStyle = getComputedStyle(labelContainerElement, "::before");
            const endStyle = getComputedStyle(end, "::before");
            const tab = getComputedStyle(gBrowser.selectedTab.querySelector(".tab-background"));
            return [startStyle, endStyle].every(s =>
              s.height === tab.height && s.top === tab.marginTop && s.bottom === tab.marginBottom &&
              s.getPropertyValue("corner-shape") === tab.getPropertyValue("corner-shape") &&
              s.backgroundColor === startStyle.backgroundColor
            ) && startStyle.borderStartStartRadius === tab.borderStartStartRadius &&
                 endStyle.borderEndEndRadius === tab.borderEndEndRadius;
        """), "Group edges should use the same geometry as the tab background"

    def show_preview():
        run('mouse("mousemove", 400, 400);')
        wait.until(
            lambda _: run("""
            return group.tabs.every(tab => tab.getBoundingClientRect().width === 0);
        """),
            "Hidden tabs still occupy space",
        )
        check_label()
        run('mouse("mousemove", box.x + box.width / 2, box.y + box.height / 2);')
        wait.until(
            lambda _: run("""
            return panel.state === "open" && !panel.hasAttribute("animating");
        """),
            "Group preview did not open",
        )

    for x, y in [(0.5, 0.5), (0.5, 0.05), (0.5, 0.95), (0.95, 0.5)]:
        show_preview()
        run("click(box.x + box.width * arguments[0], box.y + box.height * arguments[1]);", x, y)
        assert run("return !group.collapsed;"), f"Missed first click at {x}, {y}"
        wait.until(lambda _: run('return panel.state === "closed";'))
        wait.until(
            lambda _: run("return group.tabs.every(tab => tab.getBoundingClientRect().width > 4);")
        )
        check_label()
        run("click(box.x + box.width / 2, box.y + box.height / 2);")
        assert run("return group.collapsed;"), "Clicking the expanded label did not collapse it"

    show_preview()
    run("""
        const row = panel.querySelectorAll(".group-preview-button")[1].getBoundingClientRect();
        click(row.x + row.width / 2, row.y + row.height / 2);
    """)
    wait.until(
        lambda _: run("""
        return group.collapsed && gBrowser.selectedTab === group.tabs[1] && panel.state === "closed";
    """),
        "Preview row did not select the corresponding tab",
    )
    check_label()
    assert run("""
        const tab = group.tabs[1];
        const background = tab.querySelector(".tab-background");
        const tint = () => getComputedStyle(background).backgroundColor;
        const original = tint();
        group.color = "purple";
        return original !== tint() && getComputedStyle(tab, "::before").backgroundColor ===
          getComputedStyle(group.labelContainerElement, "::before").backgroundColor &&
          getComputedStyle(tab.querySelector(".tab-group-line")).display === "none";
    """), "The selected tab should follow the group's tint without an underline"


if __name__ == "__main__":
    options = webdriver.FirefoxOptions()
    options.binary_location = str(Path(sys.argv[1]).resolve())
    options.add_argument("-headless")
    options.add_argument("-purgecaches")
    options.set_preference("browser.aboutwelcome.enabled", False)
    options.set_preference("sidebar.verticalTabs", False)
    options.set_preference("browser.tabs.groups.hoverPreview.enabled", True)
    # Exercise the transparent shadow margin even on headless GTK.
    options.set_preference("ui.GtkCSDTransparencyAvailable", 1)
    options.set_preference("layout.css.devPixelsPerPx", "1.6")
    service = Service(
        executable_path=shutil.which("geckodriver"), service_args=["--allow-system-access"]
    )
    with webdriver.Firefox(options=options, service=service) as browser:
        browser.set_window_size(1300, 900)
        with browser.context(browser.CONTEXT_CHROME):
            check_group(browser)
    print("Tab group click checks passed.")
