/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Keep the cache local to the window. Gecko's provider ID identifies the
// decoded image, so replacing the icon at the same URL invalidates the sample.
const samples = new Map();
const size = 24;
let context;
const dark = matchMedia("(prefers-color-scheme: dark)");
const forced = matchMedia("(forced-colors: active)");
const attribute = "data-tb-favicon-contrast";

const sheet = new CSSStyleSheet();
sheet.replaceSync(`
  [data-tb-favicon-contrast="mono"] { filter: grayscale(1) invert(1); }
  [data-tb-favicon-contrast="light"] {
    background-color: #ccc;
    box-shadow: 0 0 0 1px #ccc;
    border-radius: 3px;
  }
  [data-tb-favicon-contrast="dark"] {
    background-color: #414141;
    box-shadow: 0 0 0 1px #414141;
    border-radius: 3px;
  }
`);

function sample(image) {
  const request = image.getRequest(Ci.nsIImageLoadingContent.CURRENT_REQUEST);
  const id = request?.image?.providerId;
  if (!id) {
    return null;
  }
  if (samples.has(id)) {
    return samples.get(id);
  }
  if (!context) {
    const canvas = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
    canvas.width = canvas.height = size;
    context = canvas.getContext("2d", { willReadFrequently: true });
  }
  context.clearRect(0, 0, size, size);
  context.drawImage(image, 0, 0, size, size);
  const entry = { pixels: context.getImageData(0, 0, size, size).data };
  if (samples.size >= 256) {
    samples.delete(samples.keys().next().value);
  }
  samples.set(id, entry);
  return entry;
}

function linear(value) {
  value /= 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(r, g, b) {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

// Composite translucent rows and toolbar surfaces onto their ancestors.
// The selected tab paints its background in a sibling of .tab-content.
function background(icon) {
  const tab = icon.closest(".tabbrowser-tab");
  let node = tab?.querySelector(".tab-background") || icon.parentElement;
  let r = 0, g = 0, b = 0, remaining = 1;
  while (node && remaining > 0.01) {
    const color = InspectorUtils.colorToRGBA(getComputedStyle(node).backgroundColor);
    if (color?.a) {
      r += color.r * color.a * remaining;
      g += color.g * color.a * remaining;
      b += color.b * color.a * remaining;
      remaining *= 1 - color.a;
    }
    node = node.parentElement || node.getRootNode().host;
  }
  const base = dark.matches ? 0 : 255 * remaining;
  return [r + base, g + base, b + base];
}

function correction(pixels, [br, bg, bb]) {
  const surface = luminance(br, bg, bb);
  let weight = 0, visible = 0, colored = 0, contrast = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    // Ignore transparent padding and faint antialiased edges.
    if (alpha < 0.25) {
      continue;
    }
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const light = luminance(
      br + alpha * (r - br), bg + alpha * (g - bg), bb + alpha * (b - bb)
    );
    const ratio = (Math.max(light, surface) + 0.05) / (Math.min(light, surface) + 0.05);
    weight += alpha;
    contrast += ratio * alpha;
    if (ratio >= 3) {
      visible += alpha;
    }
    if (Math.max(r, g, b) - Math.min(r, g, b) > 16) {
      colored += alpha;
    }
  }
  // Preserve logos with legible internal detail, even on a low-contrast tile.
  if (!weight || visible >= weight * 0.1 || contrast >= weight * 2.5) {
    return null;
  }
  if (colored <= weight * 0.02) {
    return "mono";
  }
  return surface < 0.18 ? "light" : "dark";
}

function treatmentFor(image, icon) {
  const entry = sample(image);
  if (!entry) {
    return null;
  }
  const surface = background(icon);
  const key = surface.map(Math.round).join();
  if (entry.key !== key) {
    entry.treatment = correction(entry.pixels, surface);
    entry.key = key;
  }
  return entry.treatment;
}

const sources = new WeakMap();
const visible = new Set();
const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) {
      visible.add(target);
      update(target);
    } else {
      visible.delete(target);
    }
  }
});

async function update(icon) {
  const source = sources.get(icon);
  if (!source || forced.matches || !icon.isConnected) {
    icon.removeAttribute(attribute);
    return;
  }
  try {
    let image = icon;
    if (icon.localName !== "img") {
      // XUL toolbar images and sidebar CSS backgrounds aren't canvas sources.
      // Only resolve local Places data, never request an icon from a website.
      image = new Image();
      image.src = source;
      await image.decode();
    }
    if (!icon.isConnected || sources.get(icon) !== source) {
      return;
    }
    const treatment = treatmentFor(image, icon);
    if (treatment) {
      const root = icon.getRootNode();
      if (!root.adoptedStyleSheets.includes(sheet)) {
        root.adoptedStyleSheets.push(sheet);
      }
      icon.setAttribute(attribute, treatment);
    } else {
      icon.removeAttribute(attribute);
    }
  } catch {
    // A missing or undecodable favicon must retain the native fallback.
    if (sources.get(icon) === source) {
      icon.removeAttribute(attribute);
    }
  }
}

function track(icon, source) {
  icon.removeAttribute(attribute);
  if (!source) {
    sources.delete(icon);
    observer.unobserve(icon);
    visible.delete(icon);
    return;
  }
  sources.set(icon, source);
  if (visible.has(icon)) {
    update(icon);
  } else {
    observer.observe(icon);
  }
}

let refreshTimer;
function refresh() {
  samples.clear();
  // Toolbar colors can still be transitioning when the scheme changes.
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refreshVisible, 250);
  refreshVisible();
}

function refreshVisible() {
  requestAnimationFrame(() => {
    for (const icon of visible) {
      update(icon);
    }
    if (treeIcons) {
      treeIcons = new WeakMap();
      for (const tree of document.querySelectorAll("tree")) {
        tree.invalidate();
      }
    }
  });
}

dark.addEventListener("change", refresh);
forced.addEventListener("change", refresh);
window.addEventListener("windowlwthemeupdate", refresh);

export function watchFavicons(selector) {
  function loaded(event) {
    const icon = event.target;
    if (icon.ownerDocument !== document || !icon.matches?.(selector)) {
      return;
    }
    const url = icon.currentSrc;
    const eligible = event.type === "load" &&
      /^(?:page-icon:|data:image\/|moz-remote-image:|blob:)/i.test(url) &&
      !icon.closest(".urlbarView-row:is([rich-suggestion], [type^=search], [type=dynamic], [type=tip])");
    track(icon, eligible ? url : null);
  }
  document.addEventListener("load", loaded, true);
  document.addEventListener("error", loaded, true);
}

export function trackPlacesIcon(icon, url) {
  if (icon) {
    track(icon, url?.startsWith("page-icon:") ? url : null);
  }
}

export function watchBookmarkToolbar(root) {
  const selector = ".bookmark-item:not([container]) > .toolbarbutton-icon";
  const check = icon => trackPlacesIcon(icon, icon.getAttribute("src"));
  const mutations = new MutationObserver(records => {
    for (const { target, addedNodes } of records) {
      if (target.matches(selector)) {
        check(target);
      }
      for (const node of addedNodes) {
        if (node.matches?.(selector)) {
          check(node);
        } else {
          node.querySelectorAll?.(selector).forEach(check);
        }
      }
    }
  });
  mutations.observe(root, { subtree: true, childList: true, attributeFilter: ["src"] });
  root.querySelectorAll(selector).forEach(check);
  return mutations;
}

// The classic Bookmarks sidebar and Library use native tree cells. They
// accept an image URI, with no individual DOM element to style.
let treeIcons;
export function treeIcon(tree, node) {
  const source = node.icon;
  if (!source?.startsWith("page-icon:") || forced.matches) {
    return source;
  }
  treeIcons ??= new WeakMap();
  let entry = treeIcons.get(node);
  if (entry?.source !== source) {
    entry = { source, url: source };
    treeIcons.set(node, entry);
    const image = new Image();
    image.src = source;
    image.decode().then(() => {
      if (!tree.isConnected || treeIcons.get(node) !== entry) {
        return;
      }
      const treatment = treatmentFor(image, tree);
      if (!treatment) {
        return;
      }
      const canvas = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
      const width = Math.ceil(16 * devicePixelRatio);
      canvas.width = canvas.height = width;
      const ctx = canvas.getContext("2d");
      if (treatment === "mono") {
        ctx.filter = "grayscale(1) invert(1)";
      } else {
        ctx.fillStyle = treatment === "light" ? "#ccc" : "#414141";
        ctx.fillRect(0, 0, width, width);
      }
      ctx.drawImage(image, 0, 0, width, width);
      entry.url = canvas.toDataURL();
      tree.invalidate();
    }).catch(() => {
      // Leave the original URI in place when the image cannot be read.
    });
  }
  return entry.url;
}

export function forgetTreeIcon(node) {
  treeIcons?.delete(node);
}
