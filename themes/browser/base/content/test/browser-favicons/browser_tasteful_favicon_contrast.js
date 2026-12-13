/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function faviconContrast() {
  const NS = "http://www.w3.org/1999/xhtml";
  const fixture = document.createElementNS(NS, "div");
  fixture.style.cssText = "position:fixed;top:10px;left:10px;z-index:1000";
  const image = document.createElementNS(NS, "img");
  image.className = "urlbarView-favicon";
  image.width = image.height = 16;
  fixture.append(image);
  document.documentElement.append(fixture);
  registerCleanupFunction(() => fixture.remove());

  const canvas = document.createElementNS(NS, "canvas");
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext("2d");
  async function check(background, foreground, expected, detail) {
    fixture.style.backgroundColor = background;
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = foreground;
    ctx.fillRect(3, 3, 10, 10);
    if (detail) {
      ctx.fillStyle = detail;
      ctx.fillRect(6, 6, 4, 4);
    }
    const src = canvas.toDataURL();
    const loaded = BrowserTestUtils.waitForEvent(image, "load");
    image.src = src;
    await loaded;
    await TestUtils.waitForCondition(
      () => image.getAttribute("data-tb-favicon-contrast") === expected,
      `Correct treatment for ${foreground} on ${background}`
    );
    Assert.equal(image.src, src, "The original icon is preserved");
  }

  // Reuse the same result row, including transitions back to normal artwork.
  await check("#101010", "#24292f", "mono");
  await check("#101010", "white", null);
  await check("white", "#fafafa", "mono");
  await check("white", "black", null);
  await check("#101010", "#141d54", "light");
  await check("#101010", "orange", null);
  await check("white", "#cce7ff", "dark");
  await check("#101010", "#111", null, "white");
});
