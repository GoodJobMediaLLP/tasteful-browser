/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { PlacesQuery } from "resource://gre/modules/PlacesQuery.sys.mjs";
import { PlacesUtils } from "resource://gre/modules/PlacesUtils.sys.mjs";
import { watchFavicons } from "./faviconContrast.mjs";

watchFavicons(".visit img");
const $ = id => document.getElementById(id);
const browserWindow = window.browsingContext.topChromeWindow;
const history = new PlacesQuery();
const search = $("query");
const period = $("period");
const dates = $("dates");
const menu = $("actions");
const batchSize = 100;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

let resultCount = 0;
let groups = new Map();
let shown = batchSize;
let siteFilter = "";
let searchMode = "fuzzy";
let worker;
let workerTimeout;
let anchor;
let current;
let menuPoint;
let pendingMenu;
let deleting = false;
let noticeTimer;
const selected = new Map();

function midnight(offset = 0) {
  const date = new Date();
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime();
}

function notify(message) {
  clearTimeout(noticeTimer);
  $("notice").textContent = message;
  noticeTimer = setTimeout(() => ($("notice").textContent = ""), 3000);
}

function dayTitle(day) {
  const date = dateFormat.format(day);
  if (day == midnight()) {
    return "Today – " + date;
  }
  if (day == midnight(-1)) {
    return "Yesterday – " + date;
  }
  return date;
}

function updateSelection() {
  const selecting = selected.size > 0;
  document.querySelector(".search").hidden = selecting;
  $("selection").hidden = !selecting;
  $("count").textContent = selecting ? selected.size.toLocaleString() + " selected" : "";
}

function clearSelection() {
  selected.clear();
  anchor = null;
  for (const input of document.querySelectorAll("li input:checked")) {
    input.checked = false;
  }
  updateSelection();
}

function toggle(visit, checked) {
  if (checked) {
    selected.set(visit.key, visit);
  } else {
    selected.delete(visit.key);
  }
}

function selectRow(input, extend) {
  const checked = input.checked;
  if (extend && anchor && anchor !== input && anchor.isConnected) {
    const inputs = Array.from(document.querySelectorAll("li input"));
    const from = inputs.indexOf(anchor);
    const to = inputs.indexOf(input);
    for (const box of inputs.slice(Math.min(from, to), Math.max(from, to) + 1)) {
      box.checked = checked;
      toggle(box.closest("li").visit, checked);
    }
  } else {
    toggle(input.closest("li").visit, checked);
  }
  anchor = input;
  updateSelection();
}

function open(visit, where, inBackground = false) {
  // History is untrusted input. Never navigate with the about page's principal.
  browserWindow.openWebLinkIn(visit.url, where, { inBackground, disallowInheritPrincipal: true });
}

function positionPopup(popup, trigger, point = null) {
  const rect = point ?? trigger.getBoundingClientRect();
  const gap = point ? 2 : 6;
  const top = rect.bottom + gap;
  const below = innerHeight - top - 8;
  const above = rect.top - gap - 8;
  popup.style.maxHeight = Math.max(above, below, 0) + "px";
  const maxLeft = document.documentElement.clientWidth - popup.offsetWidth - 8;
  const opensRight = point && rect.left <= maxLeft;
  const left = opensRight ? rect.left : rect.right - popup.offsetWidth;
  popup.style.left = Math.max(8, Math.min(left, maxLeft)) + "px";
  const opensAbove = popup.offsetHeight > below && above > below;
  popup.style.top = (opensAbove ? rect.top - popup.offsetHeight - gap : top) + "px";
  popup.style.transformOrigin = (opensAbove ? "bottom " : "top ") + (opensRight ? "left" : "right");
}

function highlight(element, text, ranges) {
  if (!ranges?.length) {
    element.textContent = text;
    return;
  }
  const fragment = document.createDocumentFragment();
  let offset = 0;
  for (const [start, end] of ranges) {
    const mark = document.createElement("mark");
    mark.textContent = text.slice(start, end);
    fragment.append(text.slice(offset, start), mark);
    offset = end;
  }
  fragment.append(text.slice(offset));
  element.replaceChildren(fragment);
}

function updateText(row, visit) {
  const title = visit.title === visit.url ? "" : visit.title || "";
  highlight(row.querySelector(".title"), title, visit.titleMatches);
  highlight(row.querySelector(".url"), visit.url, visit.urlMatches);
  row.visit = visit;
}

function makeRow(visit) {
  const row = $("row").content.firstElementChild.cloneNode(true);
  updateText(row, visit);
  const title = visit.title || visit.url;
  const input = row.querySelector("input");
  input.setAttribute("aria-label", "Select " + title);
  input.checked = selected.has(visit.key);
  const time = row.querySelector("time");
  time.dateTime = visit.date.toISOString();
  time.title = visit.date.toLocaleString();
  time.textContent = timeFormat.format(visit.date);
  row.querySelector("img").src = "page-icon:" + visit.url;
  row.querySelector(".actions").setAttribute("aria-label", "More actions for " + title);
  return row;
}

// Keep unchanged rows, focus and favicon loads intact across Places updates.
function syncChildren(parent, nodes) {
  const keep = new Set(nodes);
  for (const child of Array.from(parent.children)) {
    if (!keep.has(child)) {
      child.remove();
    }
  }
  let next = parent.firstElementChild;
  for (const node of nodes) {
    if (node === next) {
      next = next.nextElementSibling;
    } else {
      parent.insertBefore(node, next);
    }
  }
}

const loadMore = new IntersectionObserver(entries => {
  if (entries.at(-1).isIntersecting && shown < resultCount) {
    const previous = shown;
    shown += batchSize;
    render(previous);
  }
}, { rootMargin: "0px 0px 900px" });

function render(previous = 0) {
  const results = $("results");
  const existing = previous ? null :
    new Map(Array.from(results.children, section => [section.groupKey, section]));
  const sections = [];
  let remaining = shown - previous;
  let skip = previous;
  for (const [key, items] of groups) {
    if (!remaining) {
      break;
    }
    if (skip >= items.length) {
      skip -= items.length;
      continue;
    }
    // A batch may continue the last visible day.
    let section = skip ? results.lastElementChild : existing?.get(key);
    if (!section) {
      section = document.createElement("section");
      section.groupKey = key;
      section.append(document.createElement("h2"), document.createElement("ul"));
    }
    const [heading, list] = section.children;
    heading.textContent = dayTitle(key);
    const existingRows = previous ? null :
      new Map(Array.from(list.children, row => [row.visit.key, row]));
    const rows = [];
    for (let i = skip; i < items.length && remaining; i++, remaining--) {
      const visit = items[i];
      let row = existingRows?.get(visit.key);
      if (!row || row.visit.title !== visit.title || row.visit.url !== visit.url ||
          row.visit.date.getTime() !== visit.date.getTime()) {
        row = makeRow(visit);
      } else if (row.visit.titleMatches !== visit.titleMatches ||
                 row.visit.urlMatches !== visit.urlMatches) {
        updateText(row, visit);
      }
      row.classList.toggle("break", i > 0 && items[i - 1].date - visit.date > 3600000);
      rows.push(row);
    }
    if (previous) {
      list.append(...rows);
      if (!skip) {
        results.append(section);
      }
    } else {
      syncChildren(list, rows);
      sections.push(section);
    }
    skip = 0;
  }
  const end = $("listEnd");
  loadMore.unobserve(end);
  end.hidden = shown >= resultCount;
  if (!end.hidden) {
    loadMore.observe(end);
  }
  if (previous) {
    return;
  }
  syncChildren(results, sections);
  if (menu.matches(":popover-open")) {
    const trigger = results.querySelector(".actions[aria-expanded=true]");
    if (trigger) {
      positionPopup(menu, trigger, menuPoint);
    } else {
      menu.hidePopover();
    }
  }
  const total = resultCount;
  const filtered = search.value.trim() || period.value != "all";
  $("summary").textContent = filtered && total ?
    total.toLocaleString() + (total === 1 ? " result" : " results") : "";
  $("empty").hidden = total > 0;
  $("message").textContent = filtered ? "No matching history" : "No browsing history yet";
  $("showAll").hidden = !filtered;
  updateSelection();
}

function cancelSearch() {
  clearTimeout(workerTimeout);
  worker?.terminate();
  worker = null;
  $("results").removeAttribute("aria-busy");
}

function showError(message) {
  search.setAttribute("aria-invalid", "true");
  search.setAttribute("aria-errormessage", "searchError");
  $("searchError").textContent = message;
  $("searchError").hidden = false;
  groupResults([]);
  $("empty").hidden = true;
}

function refresh() {
  cancelSearch();
  if (!history.cachedHistory) {
    return;
  }
  search.removeAttribute("aria-invalid");
  search.removeAttribute("aria-errormessage");
  $("searchError").hidden = true;
  $("searchError").textContent = "";
  const start = { today: midnight(), yesterday: midnight(-1), week: midnight(-6), month: midnight(-29) }[period.value] ?? -Infinity;
  const end = period.value == "yesterday" ? midnight() : Infinity;
  const query = siteFilter ? "" : search.value;
  const entries = [];
  for (const [day, visits] of history.cachedHistory) {
    if (day < start || day >= end) {
      continue;
    }
    for (const entry of visits) {
      entries.push({ day, entry });
    }
  }
  if (!query.trim()) {
    groupResults(entries);
    return;
  }

  // Keep even pathological expressions off the browser UI thread. A new
  // query, a Places update or navigation discards the previous snapshot.
  const request = new Worker("chrome://browser/content/places/historySearch.js");
  worker = request;
  $("results").setAttribute("aria-busy", "true");
  function finish({ matches, error }) {
    if (request !== worker) {
      return;
    }
    cancelSearch();
    if (error) {
      showError(error);
      return;
    }
    groupResults(matches.map(([index, titleMatches, urlMatches]) => ({
      ...entries[index], titleMatches, urlMatches,
    })));
  }
  request.onmessage = event => finish(event.data);
  request.onerror = () => finish({ error: "Search failed. Try a simpler query." });
  workerTimeout = setTimeout(() => finish({
    error: "Search took too long. Simplify the pattern or narrow the date range.",
  }), 3000);
  request.postMessage({
    query,
    mode: searchMode,
    rows: entries.map(({ entry }) => [entry.title || "", entry.url]),
  });
}

function groupResults(entries) {
  $("results").classList.toggle("searching", !!search.value.trim() && !siteFilter);
  groups = new Map();
  resultCount = 0;
  const retained = new Set();
  for (const { day, entry, titleMatches, urlMatches } of entries) {
    const url = URL.parse(entry.url);
    if (!url || (siteFilter && url.hostname !== siteFilter)) {
      continue;
    }
    const host = url.hostname;
    if (!groups.has(day)) {
      groups.set(day, []);
    }
    const visit = { ...entry, day, host, key: entry.guid + ":" + day, titleMatches, urlMatches };
    groups.get(day).push(visit);
    resultCount++;
    if (selected.has(visit.key)) {
      retained.add(visit.key);
    }
  }
  for (const key of selected.keys()) {
    if (!retained.has(key)) {
      selected.delete(key);
    }
  }
  // New days can arrive after the initial query, out of Map insertion order.
  groups = new Map(Array.from(groups).sort(([a], [b]) => b - a));
  render();
}

function changeView() {
  clearTimeout(timer);
  clearSelection();
  shown = batchSize;
  $("reset").hidden = !search.value;
  refresh();
  window.scrollTo(0, 0);
}

function searchFor(value, exactHost = false) {
  clearTimeout(timer);
  siteFilter = exactHost ? value : "";
  search.value = value;
  changeView();
  search.focus();
}

async function removeVisits(items) {
  if (deleting || !items.length) {
    return;
  }
  deleting = true;
  menu.hidePopover();
  $("remove").disabled = $("forget").disabled = true;
  try {
    // Rows represent one URL on one local calendar day, including DST days.
    for (const { day, url } of items) {
      const endDate = new Date(day);
      endDate.setHours(23, 59, 59, 999);
      await PlacesUtils.history.removeVisitsByFilter({ url, beginDate: new Date(day), endDate });
    }
    for (const item of items) {
      selected.delete(item.key);
    }
    for (const row of document.querySelectorAll("li")) {
      row.querySelector("input").checked = selected.has(row.visit.key);
    }
    anchor = null;
    updateSelection();
    notify("Removed from history");
  } catch (error) {
    console.error(error);
    notify("Could not remove all selected entries");
  } finally {
    deleting = false;
    $("remove").disabled = $("forget").disabled = false;
  }
}

function setupSlider(button, getItems) {
  button.append($("slider").content.cloneNode(true));
  const thumb = button.querySelector(".thumb");
  const progress = button.querySelector(".progress");
  const release = button.querySelector(".release");
  const label = button.querySelector(".slideLabel");
  let pointerId, startX, startY, travel, items, frame;

  function start() {
    items = getItems();
    travel = Math.max(1, button.clientWidth - thumb.offsetWidth - 2 * thumb.offsetLeft);
    button.classList.add("sliding");
    label.textContent = "Slide right";
    move(0);
  }

  function canRelease(distance) {
    return pointerId !== undefined && travel > 5 && distance >= travel - 5;
  }

  function move(distance) {
    const ready = canRelease(distance);
    const offset = ready ? travel : Math.max(0, Math.min(distance, travel));
    button.style.setProperty("--offset", offset + "px");
    button.style.setProperty("--hint", Math.max(0, 1 - offset / 38));
    const percent = Math.floor(100 * offset / travel);
    const text = !ready && offset >= 38 ? percent + "%" : "";
    if (progress.textContent !== text) {
      progress.textContent = text;
    }
    if (button.classList.contains("ready") !== ready) {
      button.classList.toggle("ready", ready);
      release.textContent = ready ? (travel < 120 ? "Release" : "Release to delete") : "";
    }
  }

  function reset() {
    if (!items) {
      return;
    }
    cancelAnimationFrame(frame);
    if (pointerId !== undefined && button.hasPointerCapture(pointerId)) {
      button.releasePointerCapture(pointerId);
    }
    items = pointerId = undefined;
    button.classList.remove("sliding", "ready");
    label.textContent = "Slide to delete";
    progress.textContent = release.textContent = "";
    button.style.removeProperty("--offset");
    button.style.removeProperty("--hint");
  }

  function finish() {
    const confirmed = items;
    reset();
    removeVisits(confirmed);
  }

  function dragDistance(event) {
    // Pulling away vertically cancels a drag, even at the end of the track.
    return Math.abs(event.clientY - startY) <= button.clientHeight ? event.clientX - startX : 0;
  }

  // Only a drag starting on the thumb can confirm. Track clicks never delete.
  thumb.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary || items || deleting) {
      return;
    }
    button.setPointerCapture(event.pointerId);
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    start();
  });
  button.addEventListener("pointermove", event => {
    if (event.pointerId === pointerId) {
      move(dragDistance(event));
    }
  });
  button.addEventListener("pointerup", event => {
    if (event.pointerId === pointerId) {
      if (canRelease(dragDistance(event))) {
        finish();
      } else {
        reset();
      }
    }
  });
  button.addEventListener("lostpointercapture", reset);
  button.addEventListener("pointercancel", reset);
  button.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("blur", reset);
  window.addEventListener("resize", reset);
  if (button.closest("[popover]")) {
    menu.addEventListener("beforetoggle", reset);
  }

  button.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      reset();
    } else if (event.key === " ") {
      event.preventDefault();
      if (event.repeat || items || deleting) {
        return;
      }
      start();
      const began = performance.now();
      function advance(now) {
        const progress = (now - began) / 1000;
        if (progress >= 1) {
          finish();
        } else {
          move(travel * progress);
          frame = requestAnimationFrame(advance);
        }
      }
      frame = requestAnimationFrame(advance);
    }
  });
  button.addEventListener("keyup", event => {
    if (event.key === " " && pointerId === undefined) {
      reset();
    }
  });
}

setupSlider($("remove"), () => Array.from(selected.values()));
setupSlider($("forget"), () => [current]);

$("results").addEventListener("mousedown", event => {
  // Shift extends a row range. Don't let Gecko extend the document selection first.
  if (event.button === 0 && event.shiftKey && event.target.closest("li")) {
    event.preventDefault();
  }
});
$("results").addEventListener("click", event => {
  const row = event.target.closest("li");
  if (!row) {
    return;
  }
  const trigger = event.target.closest(".actions");
  if (trigger) {
    // The same trigger toggles natively. Switch directly between different rows.
    if (menu.matches(":popover-open") && trigger.getAttribute("aria-expanded") !== "true") {
      event.preventDefault();
      menu.hidePopover();
      menu.showPopover({ source: trigger });
    }
    return;
  }
  if (event.target.matches("input")) {
    selectRow(event.target, event.shiftKey);
  } else if (!event.ctrlKey && !event.metaKey && (event.shiftKey || selected.size)) {
    // A label's forwarded click can lose Shift. Handle it once on the original target.
    event.preventDefault();
    const input = row.querySelector("input");
    input.checked = !input.checked;
    selectRow(input, event.shiftKey);
  } else if (event.target.closest(".visit")) {
    const modifier = event.ctrlKey || event.metaKey;
    open(row.visit, modifier ? "tab" : "current", modifier && !event.shiftKey);
  }
});
$("results").addEventListener("auxclick", event => {
  if (event.button === 1 && event.target.closest(".visit")) {
    open(event.target.closest("li").visit, "tab", !event.shiftKey);
  }
});
function openRowMenu({ trigger, point }) {
  if (trigger.isConnected) {
    menu.hidePopover();
    menuPoint = point;
    menu.showPopover({ source: trigger });
  }
}

$("results").addEventListener("contextmenu", event => {
  const trigger = event.target.closest("li")?.querySelector(".actions");
  if (!trigger) {
    return;
  }
  event.preventDefault();
  const point = event.button === 2 || event.clientX || event.clientY
    ? new DOMRect(event.clientX, event.clientY, 0, 0)
    : null;
  // On Linux contextmenu fires on press. Opening before pointerup would
  // make the same click dismiss the auto popover as an outside click.
  if (event.buttons & 2) {
    pendingMenu = { trigger, point };
  } else {
    openRowMenu({ trigger, point });
  }
});
window.addEventListener("pointerup", event => {
  if (pendingMenu && event.button === 2) {
    openRowMenu(pendingMenu);
    pendingMenu = null;
  }
}, true);
for (const type of ["pointerdown", "pointercancel", "blur"]) {
  window.addEventListener(type, () => (pendingMenu = null));
}
menu.addEventListener("beforetoggle", event => {
  if (event.newState === "closed") {
    menuPoint = null;
    document.querySelector(".actions[aria-expanded=true]")?.setAttribute("aria-expanded", "false");
    return;
  }
  const trigger = event.source;
  current = trigger.closest("li").visit;
  $("matchSite").disabled = !current.host;
  trigger.setAttribute("aria-expanded", "true");
  requestAnimationFrame(() => {
    if (trigger.getAttribute("aria-expanded") === "true") {
      positionPopup(menu, trigger, menuPoint);
      menu.querySelector("button").focus({ preventScroll: true });
    }
  });
});
menu.addEventListener("click", event => {
  const action = event.target.closest("button");
  if (!action || action.classList.contains("slide")) {
    return;
  }
  menu.hidePopover();
  switch (action.id) {
    case "newTab": open(current, "tab"); break;
    case "newWindow": open(current, "window"); break;
    case "copy":
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(current.url);
      notify("Link copied");
      break;
    case "matchSite": searchFor(current.host, true); break;
  }
});
function setPeriod(option) {
  dates.querySelector("[aria-checked=true]").setAttribute("aria-checked", "false");
  option.setAttribute("aria-checked", "true");
  period.value = option.value;
  $("periodLabel").textContent = option.textContent;
  period.setAttribute("aria-label", "Filter history by date, " + option.textContent);
}

dates.addEventListener("beforetoggle", event => {
  const opening = event.newState === "open";
  period.setAttribute("aria-expanded", String(opening));
  if (opening) {
    requestAnimationFrame(() => {
      if (dates.matches(":popover-open")) {
        positionPopup(dates, period.closest(".search"));
        dates.querySelector("[aria-checked=true]").focus({ preventScroll: true });
      }
    });
  }
});
period.addEventListener("keydown", event => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    dates.showPopover({ source: period });
  }
});
dates.addEventListener("keydown", event => {
  if (event.key === "Tab") {
    dates.hidePopover();
    period.focus({ preventScroll: true });
    return;
  }
  const items = Array.from(dates.children);
  const index = items.indexOf(document.activeElement);
  const next = {
    ArrowDown: (index + 1) % items.length,
    ArrowUp: (index + items.length - 1) % items.length,
    Home: 0,
    End: items.length - 1,
  }[event.key];
  if (next !== undefined) {
    event.preventDefault();
    items[next].focus();
  }
});
dates.addEventListener("click", event => {
  if (event.target.matches("button")) {
    dates.hidePopover();
    period.focus({ preventScroll: true });
    if (period.value !== event.target.value) {
      setPeriod(event.target);
      changeView();
    }
  }
});
// Native title tooltips follow the pointer. Keep header hints centered on
// the control in viewport coordinates, even when the document has scrolled.
const hint = $("toolbarHint");
let hintTimer;
function hideHint() {
  clearTimeout(hintTimer);
  hint.hidden = true;
}
for (const button of document.querySelectorAll("header [data-tooltip]")) {
  function scheduleHint() {
    hideHint();
    hintTimer = setTimeout(() => {
      if (!button.checkVisibility() || document.querySelector(":popover-open")) {
        return;
      }
      const label = button.ariaLabel || button.textContent.trim();
      hint.textContent = button.ariaDescription ? label + " · " + button.ariaDescription : label;
      hint.hidden = false;
      const rect = button.getBoundingClientRect();
      const center = rect.left + (rect.width - hint.offsetWidth) / 2;
      const limit = document.documentElement.clientWidth - hint.offsetWidth - 8;
      hint.style.left = Math.max(8, Math.min(center, limit)) + "px";
      hint.style.top = (button.closest(".toolbar") ?? button).getBoundingClientRect().bottom + 6 + "px";
    }, 400);
  }
  button.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse" && !event.buttons) {
      scheduleHint();
    }
  });
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) {
      scheduleHint();
    }
  });
  button.addEventListener("pointerleave", hideHint);
  button.addEventListener("blur", hideHint);
}
for (const type of ["pointerdown", "keydown", "blur"]) {
  window.addEventListener(type, hideHint, true);
}
for (const type of ["scroll", "resize"]) {
  window.addEventListener(type, () => {
    hideHint();
    pendingMenu = null;
    menu.hidePopover();
    dates.hidePopover();
  });
}

let timer;
search.addEventListener("input", () => {
  cancelSearch();
  siteFilter = "";
  $("reset").hidden = !search.value;
  clearTimeout(timer);
  timer = setTimeout(changeView, 120);
});
for (const button of [$("fuzzy"), $("regex")]) {
  button.addEventListener("click", () => {
    searchMode = searchMode === button.id ? "plain" : button.id;
    for (const option of [$("fuzzy"), $("regex")]) {
      option.setAttribute("aria-pressed", String(searchMode === option.id));
    }
    search.placeholder = searchMode === "regex" ? "Regular expression" : "Search history";
    searchFor(search.value);
  });
}
$("reset").onclick = () => searchFor("");
$("showAll").onclick = () => {
  setPeriod(dates.firstElementChild);
  searchFor("");
};
$("clear").onclick = () => {
  const widget = browserWindow.CustomizableUI.getWidget("fire-button");
  const button = widget?.forWindow(browserWindow);
  const doc = browserWindow.document;
  // The fire button is unavailable in private windows and when disabled.
  if (!button?.node || !widget.viewId) {
    doc.getElementById("Tools:Sanitize").doCommand();
    return;
  }
  const anchor = button.anchor;
  browserWindow.PanelUI.showSubView(
    widget.viewId,
    anchor?.checkVisibility() ? anchor : doc.getElementById("PanelUI-menu-button")
  );
};
$("cancel").onclick = clearSelection;

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && pendingMenu) {
    pendingMenu = null;
    return;
  }
  if (menu.matches(":popover-open") || dates.matches(":popover-open")) {
    return;
  }
  const accel = event.ctrlKey || event.metaKey;
  if (event.key === "Escape") {
    if (selected.size) {
      clearSelection();
    } else if (search.value) {
      searchFor("");
    }
  } else if (accel && event.key.toLowerCase() === "f") {
    event.preventDefault();
    clearSelection();
    search.focus();
    search.select();
  } else if (event.target !== search && accel && event.key.toLowerCase() === "a") {
    event.preventDefault();
    for (const row of document.querySelectorAll("li")) {
      row.querySelector("input").checked = true;
      toggle(row.visit, true);
    }
    updateSelection();
  } else if (event.key === "Delete" && selected.size) {
    event.preventDefault();
    $("remove").focus({ focusVisible: true });
  }
});

history.observeHistory(refresh);
window.addEventListener("unload", () => {
  cancelSearch();
  clearTimeout(timer);
  loadMore.disconnect();
  history.close();
}, { once: true });
try {
  await history.getHistory({ daysOld: Infinity });
  refresh();
} catch (error) {
  console.error(error);
  $("summary").textContent = "Could not load browsing history.";
}
