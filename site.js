"use strict";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// Location: on wide screens a map stays pinned beside its text only while the whole figure, caption included, fits in the window.
const ladderFigures = document.querySelectorAll(".ladder-figure");
function fitLadderFigures() {
  // The sticky inset is 1.25rem, so it grows with enlarged text; 8 px keeps the caption's last line off the window edge.
  const inset = 1.25 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  for (const figure of ladderFigures) figure.classList.toggle("can-stick", figure.offsetHeight + inset + 8 <= innerHeight);
}
fitLadderFigures();
const ladderSizes = new ResizeObserver(fitLadderFigures);
for (const figure of ladderFigures) ladderSizes.observe(figure);
addEventListener("resize", fitLadderFigures);

// Location: the satellite comparison becomes a slider; without the script both images stay stacked.
const compare = document.querySelector(".compare");
const compareFrame = compare.querySelector(".compare-frame");
const compareControl = compare.querySelector(".compare-control");
const compareInput = compareControl.querySelector("input");
const compareStatus = compareControl.querySelector(".compare-status");

function setReveal() {
  const value = Number(compareInput.value);
  compareFrame.style.setProperty("--reveal", `${value}%`);
  const text = value <= 0 ? "2024 only" : value >= 100 ? "2018 only" : `${value}% 2018, ${100 - value}% 2024`;
  compareInput.setAttribute("aria-valuetext", text);
  compareStatus.textContent = text.replace(", ", " · ");
}
compareInput.addEventListener("input", setReveal);
// When the slider receives focus, bring the whole comparison into view so the image changing with it is visible too.
// Keyboard focus only: a mouse or touch press must not move the slider out from under the pointer.
compareInput.addEventListener("focus", () => requestAnimationFrame(() => {
  if (!compareInput.matches(":focus-visible")) return;
  const frame = compareFrame.getBoundingClientRect();
  const control = compareInput.getBoundingClientRect();
  // The slider may sit below the image or, in wide short windows, beside it; measure whichever ends lower.
  const bottom = Math.max(control.bottom, frame.bottom);
  const span = bottom - frame.top;
  if (span <= innerHeight - 16) {
    if (frame.top < 0 || bottom > innerHeight) scrollBy(0, frame.top - Math.max(8, (innerHeight - span) / 2));
  } else {
    // The whole comparison does not fit: put the focused slider near the bottom of the window, with as much of the
    // image as fits above it, even if the slider was already visible.
    scrollBy(0, control.bottom - innerHeight + 16);
  }
}));

// The landmark labels sit in one overlay above the divider, so the divider never cuts through them.
const sharedOverlay = compare.querySelector(".compare-before .compare-overlay").cloneNode(true);
sharedOverlay.classList.add("compare-overlay-top");
compareFrame.append(sharedOverlay);
// Choose the larger labels by rendered frame width, including in short landscape windows.
new ResizeObserver(entries => {
  const narrow = entries[0].contentRect.width < 352;
  for (const source of compare.querySelectorAll(".compare-overlay source")) {
    source.media = narrow ? "screen" : "screen and (max-width: 400px)";
  }
}).observe(compareFrame);
// One wrapping row of dates below the image replaces the per-frame captions, which stay available to screen readers.
const dates = document.createElement("div");
dates.className = "compare-dates";
dates.setAttribute("aria-hidden", "true");
for (const caption of compare.querySelectorAll(".compare-image figcaption")) {
  const date = document.createElement("span");
  date.textContent = caption.textContent;
  dates.append(date);
}
compareFrame.after(dates);
const grip = document.createElement("span");
grip.className = "compare-grip";
grip.setAttribute("aria-hidden", "true");
grip.textContent = "↔";
compareFrame.append(grip);

// Dragging the divider, or anywhere on the images, moves it; the range input stays the keyboard and screen-reader control.
// A drag previews the new position and keeps it on release inside the images. Releasing outside them, pressing Escape,
// or a browser cancellation restores the starting position (WCAG 2.5.2). A touch waits for a mostly horizontal movement
// (or a tap), so vertical swipes still scroll the page. Touches are counted across the whole page, so a pinch with one
// finger off the images is still a pinch: the second finger cancels the gesture and restores the divider.
let draggingPointer = null;
let pendingTouch = null;
let startValue = null;
let pageTouches = 0;
let inputDrag = null;
// After a second finger cancels a gesture, the comparison stays at this value until every finger has lifted.
let touchLock = null;
function revealAt(clientX) {
  const { left, width } = compareFrame.getBoundingClientRect();
  compareInput.value = String(Math.round(Math.min(Math.max((clientX - left) / width, 0), 1) * 100));
  setReveal();
}
function insideFrame(event) {
  const { left, right, top, bottom } = compareFrame.getBoundingClientRect();
  return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
}
function startDrag(event) {
  draggingPointer = event.pointerId;
  compareFrame.setPointerCapture(event.pointerId);
  revealAt(event.clientX);
}
function endGesture() {
  if (draggingPointer !== null && compareFrame.hasPointerCapture(draggingPointer)) compareFrame.releasePointerCapture(draggingPointer);
  draggingPointer = null;
  pendingTouch = null;
  startValue = null;
}
function cancelGesture() {
  if (startValue !== null) {
    compareInput.value = startValue;
    setReveal();
  }
  endGesture();
}
// Capture-phase listeners run before the frame's own, so the count is current when the frame decides.
document.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch") return;
  // The primary pointer starts a new gesture, which resets a count left over from a scroll the browser took over.
  pageTouches = event.isPrimary ? 1 : pageTouches + 1;
  if (pageTouches > 1) {
    // A second finger cancels a drag on the image or on the range input itself.
    if (touchLock === null) touchLock = inputDrag ? inputDrag.start : startValue ?? compareInput.value;
    cancelGesture();
    if (inputDrag) inputDrag.cancelled = true;
    compareInput.value = touchLock;
    setReveal();
  }
}, true);
for (const type of ["pointerup", "pointercancel"]) {
  document.addEventListener(type, event => {
    if (event.pointerType !== "touch") return;
    pageTouches = Math.max(0, pageTouches - 1);
  }, true);
}
// Touch events count every finger on the screen, including one whose pointer the browser cancelled to scroll, so they
// decide when a multi-finger gesture begins and when it ends.
let firstTouchValue = null;
document.addEventListener("touchstart", event => {
  if (event.touches.length === 1) firstTouchValue = compareInput.value;
  if (event.touches.length < 2) return;
  if (touchLock === null) touchLock = inputDrag ? inputDrag.start : startValue ?? firstTouchValue ?? compareInput.value;
  cancelGesture();
  if (inputDrag) inputDrag.cancelled = true;
  compareInput.value = touchLock;
  setReveal();
}, { capture: true, passive: true });
for (const type of ["touchend", "touchcancel"]) {
  document.addEventListener(type, event => {
    if (event.touches.length === 0) {
      touchLock = null;
      firstTouchValue = null;
    }
  }, { capture: true, passive: true });
}
compareFrame.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch") {
    if (pageTouches === 1) {
      pendingTouch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      startValue = compareInput.value;
    }
    return;
  }
  if (event.button !== 0) return;
  startValue = compareInput.value;
  startDrag(event);
});
compareFrame.addEventListener("pointermove", event => {
  if (event.pointerId === draggingPointer) {
    revealAt(event.clientX);
  } else if (pendingTouch?.id === event.pointerId) {
    const dx = Math.abs(event.clientX - pendingTouch.x);
    const dy = Math.abs(event.clientY - pendingTouch.y);
    if (dx >= 8 && dx > dy) {
      pendingTouch = null;
      startDrag(event);
    } else if (dy >= 8) {
      pendingTouch = null;
      startValue = null;
    }
  }
});
compareFrame.addEventListener("pointerup", event => {
  const pending = pendingTouch?.id === event.pointerId;
  if (!pending && event.pointerId !== draggingPointer) return;
  if (!insideFrame(event)) cancelGesture();
  else {
    if (pending) revealAt(event.clientX);
    endGesture();
  }
});
compareFrame.addEventListener("pointercancel", event => {
  if (event.pointerId === draggingPointer || pendingTouch?.id === event.pointerId) cancelGesture();
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (draggingPointer !== null || pendingTouch) cancelGesture();
  if (inputDrag) {
    inputDrag.cancelled = true;
    compareInput.value = inputDrag.start;
    setReveal();
  }
});
// Dragging the range input itself follows the same rule: release off the input, Escape, or a cancellation restores
// the starting position. Keyboard use of the input is unchanged.
compareInput.addEventListener("pointerdown", event => {
  // Extra fingers during a drag, or any finger while a cancelled gesture is still down, do not start a new one.
  if (inputDrag || touchLock !== null) return;
  inputDrag = { id: event.pointerId, start: compareInput.value, cancelled: false };
});
compareInput.addEventListener("input", () => {
  if (touchLock !== null || inputDrag?.cancelled) {
    compareInput.value = touchLock ?? inputDrag.start;
    setReveal();
  }
});
function finishInputDrag(event, keep) {
  if (inputDrag?.id !== event.pointerId) return;
  if (!keep || inputDrag.cancelled) {
    compareInput.value = inputDrag.start;
    setReveal();
  }
  inputDrag = null;
}
document.addEventListener("pointerup", event => {
  if (inputDrag?.id !== event.pointerId) return;
  const { left, right, top, bottom } = compareInput.getBoundingClientRect();
  finishInputDrag(event, event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom);
}, true);
document.addEventListener("pointercancel", event => finishInputDrag(event, false), true);
compare.classList.add("is-enhanced");
compareControl.hidden = false;
setReveal();

// §9.4 edit view: the checkbox shows or hides the proposed insertions. Without the script, both stay visible.
const editFigure = document.querySelector(".textbook-edit");
const insertionToggle = editFigure.querySelector("#show-insertions");
const syncInsertions = () => editFigure.toggleAttribute("data-hide-insertions", !insertionToggle.checked);
insertionToggle.addEventListener("change", syncInsertions);
editFigure.querySelector(".edit-toggle").hidden = false;
syncInsertions();
// Scale: draw the explorer from the visible table, so the chart and the table cannot disagree.
const explorer = document.querySelector(".explorer");
const chart = explorer.querySelector(".explorer-chart");
const controls = explorer.querySelector(".explorer-controls");
const notes = explorer.querySelectorAll(".explorer-notes [data-measure]");
const columns = { people: 1, tenure: 3, metro: 4, commute: 5, schools: 6, parks: 7, rent: 8, mix: 9 };
const measures = {
  tenure: { better: "Moved to formal housing", worse: "Stayed informal", format: (v, n) => `${v === "formal" ? "Formal" : "Informal"}, ${n.toLocaleString("en-US")} people` },
  metro: { better: "Nearer the metro", worse: "Farther from the metro", format: v => `${signed(Math.round(Math.abs(v)))} m ${v >= 0 ? "nearer" : "farther"}` },
  commute: { better: "Shorter commute", worse: "Longer commute", format: v => `${(Math.abs(v) / 60).toFixed(1)} min ${v >= 0 ? "shorter" : "longer"}` },
  schools: { better: "More educational institutions nearby", worse: "Fewer nearby", format: v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)} institutions` },
  parks: { better: "More parks nearby", worse: "Fewer parks nearby", format: v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)} parks` },
  rent: { better: "Higher-rent area", worse: "Lower-rent area", neutral: true, format: v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)} yuan/m²/month` },
  mix: { better: "Higher diversity", worse: "Lower diversity", format: v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)} index` },
};
const signed = n => n.toLocaleString("en-US");

// Each value is parsed from the visible cell text, so the chart can only show what the table shows.
const parseCell = text => Number(text.trim().replace("−", "-").replace(/[+,]/g, ""));
const groups = [...explorer.querySelectorAll("#relocation-table tbody tr")].map(row => {
  const cells = row.querySelectorAll("td");
  const text = key => cells[columns[key] - 1].textContent;
  return {
    label: row.querySelector("th").textContent,
    people: parseCell(text("people")),
    values: Object.fromEntries(Object.keys(measures).map(key => [key, key === "tenure" ? text(key).trim().toLowerCase() : parseCell(text(key))])),
  };
});

const axis = document.createElement("div");
axis.className = "explorer-axis";
axis.innerHTML = '<span class="axis-worse"></span><span class="axis-better"></span>';
chart.append(axis);
const rows = groups.map(group => {
  const row = document.createElement("div");
  row.className = "explorer-row";
  row.innerHTML = '<span class="row-label"></span><span class="row-track"><span class="row-bar"></span></span><span class="row-value"></span>';
  row.querySelector(".row-label").textContent = group.label;
  chart.append(row);
  return row;
});
const maxPeople = Math.max(...groups.map(group => group.people));

function show(measure, animate) {
  const spec = measures[measure];
  const scale = measure === "tenure" ? maxPeople : Math.max(...groups.map(group => Math.abs(group.values[measure])));
  // Bars only animate between two signed measures. Housing type anchors bars at the left edge instead of the midpoint,
  // so animating into or out of it would sweep bars across, and past, the track.
  const sameLayout = (chart.dataset.measure === "tenure") === (measure === "tenure");
  chart.toggleAttribute("data-motion", animate && sameLayout && !reducedMotion.matches);
  chart.dataset.measure = measure;
  chart.toggleAttribute("data-neutral", Boolean(spec.neutral));
  axis.querySelector(".axis-worse").textContent = measure === "tenure" ? "" : `← ${spec.worse}`;
  axis.querySelector(".axis-better").textContent = measure === "tenure" ? "Bar length: number of people" : `${spec.better} →`;
  groups.forEach((group, index) => {
    const value = group.values[measure];
    const bar = rows[index].querySelector(".row-bar");
    const size = measure === "tenure" ? group.people / scale : Math.abs(value) / scale;
    const positive = measure === "tenure" ? value === "formal" : value >= 0;
    bar.style.setProperty("--size", size.toFixed(4));
    bar.dataset.direction = positive ? "better" : "worse";
    rows[index].querySelector(".row-value").textContent = spec.format(value, group.people);
  });
  for (const note of notes) note.toggleAttribute("data-current", note.dataset.measure === measure);
}

const status = document.createElement("p");
status.className = "sr-only";
status.setAttribute("role", "status");
explorer.insertBefore(status, explorer.querySelector(":scope > figcaption"));
controls.addEventListener("change", event => {
  show(event.target.value, event.target.matches(":focus-visible") === false);
  status.textContent = explorer.querySelector(".explorer-notes [data-current]").textContent;
});
controls.hidden = false;
chart.hidden = false;
// The chart repeats the table and notes visually; assistive technology reads those instead.
chart.setAttribute("aria-hidden", "true");
explorer.classList.add("is-enhanced");
const currentMeasure = () => controls.querySelector("input:checked")?.value ?? "tenure";
show(currentMeasure(), false);

// After Back or Forward the browser may restore the radio, checkbox, and range values without their displays, so all
// three redraw from the restored values whenever the page is shown.
addEventListener("pageshow", () => {
  show(currentMeasure(), false);
  syncInsertions();
  setReveal();
});

// Scale: show the table's scroll cue whenever columns are hidden, measured on the table's own scroll container.
const tableScroll = explorer.querySelector(".table-scroll");
const scrollCue = explorer.querySelector(".scroll-cue");
scrollCue.classList.add("is-measured");
new ResizeObserver(() => {
  scrollCue.hidden = tableScroll.scrollWidth <= tableScroll.clientWidth + 1;
}).observe(tableScroll);
