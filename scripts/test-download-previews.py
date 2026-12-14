"""Run with python3 scripts/test-download-previews.py /path/to/tasteful-browser.

Uses Selenium, geckodriver and FFmpeg in an isolated headless browser profile.
"""

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait


def fixtures(directory):
    logo = Path(__file__).resolve().parents[1] / "themes/browser/branding/tasteful/default128.png"
    shutil.copyfile(logo, directory / "image.png")
    (directory / "broken.jpg").write_bytes(b"invalid")
    (directory / "broken.mp4").write_bytes(b"invalid")
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
        "testsrc2=size=320x240:rate=20:duration=4", "-an", "-c:v", "libvpx-vp9",
        "-speed", "6", str(directory / "clip.webm"),
    ], check=True)


def test_previews(driver, directory):
    driver.set_window_size(1060, 900)
    wait = WebDriverWait(driver, 10, poll_frequency=0.05)
    with driver.context(driver.CONTEXT_CHROME):
        result = driver.execute_async_script("""
          const [paths, done] = arguments;
          (async () => {
            const { Downloads } = ChromeUtils.importESModule("resource://gre/modules/Downloads.sys.mjs");
            const list = await Downloads.getList(Downloads.PUBLIC);
            for (const target of paths) {
              const item = await Downloads.createDownload({
                target, succeeded: true, stopped: true, startTime: new Date(),
                source: "https://example.invalid/" + PathUtils.filename(target),
              });
              await item.refresh();
              await list.add(item);
            }
          })().then(() => done(null), error => done(String(error)));
        """, [str(path) for path in directory.iterdir()])
        assert result is None, result

    tab = driver.current_window_handle
    driver.get("about:downloads")
    # First-run extension tabs may steal focus and suspend the previews.
    def ready(browser):
        browser.switch_to.window(tab)
        return browser.execute_script(
            "return !document.hidden && !!document.querySelector('.downloadMediaPreview')"
        )

    wait.until(ready)
    cards = {
        card.find_element(By.CSS_SELECTOR, ".downloadTarget").get_attribute("value"): card
        for card in driver.find_elements(By.CSS_SELECTOR, "#downloadsListBox > richlistitem")
    }

    def snapshot(card):
        return driver.execute_script(
            'return arguments[0].querySelector("canvas")?.toDataURL()', card
        )

    def move(card, *offsets):
        actions = ActionChains(driver, duration=40)
        for offset in offsets:
            actions.move_to_element_with_offset(card, offset, 0)
        actions.perform()

    image, clip = cards["image.png"], cards["clip.webm"]
    wait.until(lambda _: snapshot(image))
    assert not snapshot(cards["broken.jpg"])
    poster = wait.until(lambda _: snapshot(clip))
    move(clip, -200)
    wait.until(lambda _: snapshot(clip) not in (None, poster))
    first = snapshot(clip)
    move(clip, 120, -170, 200, -300, 300)
    wait.until(lambda _: snapshot(clip) not in (first, None))
    assert driver.execute_script(
        'return getComputedStyle(arguments[0], "::after").content', clip
    ) == "none"
    move(cards["broken.mp4"], 0)
    wait.until(lambda _: snapshot(clip) == poster)
    assert not snapshot(cards["broken.mp4"])

    search = driver.find_element(By.ID, "downloadsSearchInput")
    search.send_keys("clip")
    wait.until(lambda _: not snapshot(image))
    search.clear()
    search.send_keys("image")
    wait.until(lambda _: snapshot(image) and not snapshot(clip))
    search.clear()
    search.send_keys("clip")
    wait.until(lambda _: snapshot(clip) == poster)


if __name__ == "__main__":
    options = webdriver.FirefoxOptions()
    options.binary_location = str(Path(sys.argv[1]).resolve())
    options.add_argument("-headless")
    options.set_preference("browser.download.alwaysOpenPanel", False)
    options.set_preference("browser.aboutwelcome.enabled", False)
    service = Service(executable_path=shutil.which("geckodriver"), service_args=["--allow-system-access"])
    with tempfile.TemporaryDirectory() as tmp:
        fixtures(Path(tmp))
        with webdriver.Firefox(options=options, service=service) as browser:
            test_previews(browser, Path(tmp))
    print("Download preview checks passed.")
