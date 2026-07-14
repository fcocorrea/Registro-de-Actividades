"use strict";

const STORAGE_KEY = "registro_actividades";
const THEME_KEY = "theme";
const TICK_MS = 250;

// ---------- Tema claro/oscuro ----------

const themeToggleBtn = document.getElementById("theme-toggle");

function applyThemeIcon() {
  themeToggleBtn.textContent = document.documentElement.classList.contains("light-mode") ? "☀️" : "🌙";
}

applyThemeIcon();

themeToggleBtn.addEventListener("click", () => {
  const isLight = document.documentElement.classList.toggle("light-mode");
  localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
  applyThemeIcon();
});

const el = {
  setupScreen: document.getElementById("setup-screen"),
  setupForm: document.getElementById("setup-form"),
  activityInput: document.getElementById("activity-input"),
  activitySuggestions: document.getElementById("activity-suggestions"),
  modeTimer: document.getElementById("mode-timer"),
  durationField: document.getElementById("timer-duration-field"),
  durationHours: document.getElementById("duration-hours"),
  durationMinutes: document.getElementById("duration-minutes"),
  durationSeconds: document.getElementById("duration-seconds"),

  sessionScreen: document.getElementById("session-screen"),
  sessionActivityName: document.getElementById("session-activity-name"),
  sessionClock: document.getElementById("session-clock"),
  sessionStatus: document.getElementById("session-status"),
  btnPause: document.getElementById("btn-pause"),
  btnResume: document.getElementById("btn-resume"),
  btnFinish: document.getElementById("btn-finish"),

  commentModal: document.getElementById("comment-modal"),
  commentForm: document.getElementById("comment-form"),
  commentInput: document.getElementById("comment-input"),

  btnExport: document.getElementById("btn-export"),
  historyBody: document.getElementById("history-body"),
  historyEmpty: document.getElementById("history-empty"),

  editModal: document.getElementById("edit-modal"),
  editForm: document.getElementById("edit-form"),
  editActivity: document.getElementById("edit-activity"),
  editDate: document.getElementById("edit-date"),
  editTime: document.getElementById("edit-time"),
  editDurationHours: document.getElementById("edit-duration-hours"),
  editDurationMinutes: document.getElementById("edit-duration-minutes"),
  editDurationSeconds: document.getElementById("edit-duration-seconds"),
  editComment: document.getElementById("edit-comment"),
  btnDeleteRecord: document.getElementById("btn-delete-record"),
  btnCloseEdit: document.getElementById("btn-close-edit"),

  btnStats: document.getElementById("btn-stats"),
  statsModal: document.getElementById("stats-modal"),
  btnCloseStats: document.getElementById("btn-close-stats"),
  statsRangeDays: document.getElementById("stats-range-days"),
  statsChartWrap: document.getElementById("stats-chart-wrap"),
  statsPie: document.getElementById("stats-pie"),
  statsLegend: document.getElementById("stats-legend"),
  statsEmpty: document.getElementById("stats-empty"),
};

/** Estado de la sesión activa (null cuando no hay ninguna en curso). */
let session = null;
let tickIntervalId = null;

/** id del registro abierto en el modal de edición (null si no hay ninguno). */
let editingId = null;

// ---------- Persistencia ----------

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(history) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

function appendRecord(record) {
  const history = loadHistory();
  history.push(record);
  saveHistory(history);
  return history;
}

// ---------- Utilidades de formato ----------

function pad(n) {
  return String(n).padStart(2, "0");
}

function formatHMS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

function todayISODate(date) {
  return date.toLocaleDateString("sv-SE"); // YYYY-MM-DD
}

function nowHMS(date) {
  return date.toTimeString().slice(0, 8); // HH:MM:SS
}

// ---------- Poblado de selects de duración ----------

function fillSelect(select, max) {
  for (let i = 0; i <= max; i++) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = pad(i);
    select.appendChild(opt);
  }
}

fillSelect(el.durationHours, 23);
fillSelect(el.durationMinutes, 59);
fillSelect(el.durationSeconds, 59);
el.durationMinutes.value = "5";

fillSelect(el.editDurationHours, 23);
fillSelect(el.editDurationMinutes, 59);
fillSelect(el.editDurationSeconds, 59);

// ---------- Setup: toggle de modo ----------

document.querySelectorAll('input[name="mode"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    el.durationField.hidden = !el.modeTimer.checked;
  });
});

function refreshActivitySuggestions() {
  const names = [...new Set(loadHistory().map((r) => r.actividad))];
  el.activitySuggestions.innerHTML = names
    .map((name) => `<option value="${escapeHtml(name)}"></option>`)
    .join("");
}

// ---------- Inicio de sesión ----------

el.setupForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const activity = el.activityInput.value.trim();
  if (!activity) return;

  const mode = document.querySelector('input[name="mode"]:checked').value;
  const targetSeconds =
    mode === "temporizador"
      ? Number(el.durationHours.value) * 3600 +
        Number(el.durationMinutes.value) * 60 +
        Number(el.durationSeconds.value)
      : null;

  if (mode === "temporizador" && targetSeconds <= 0) {
    alert("Elegí una duración mayor a cero para el temporizador.");
    return;
  }

  startSession(activity, mode, targetSeconds);
});

function startSession(activity, mode, targetSeconds) {
  const startDate = new Date();
  session = {
    activity,
    mode,
    targetSeconds,
    startDate,
    accumulatedMs: 0,
    runStartMs: performance.now(),
    isPaused: false,
  };

  el.sessionActivityName.textContent = activity;
  el.sessionStatus.textContent = "";
  el.sessionStatus.classList.remove("is-paused");
  el.btnPause.hidden = false;
  el.btnResume.hidden = true;

  el.setupScreen.hidden = true;
  el.sessionScreen.hidden = false;

  tickIntervalId = setInterval(tick, TICK_MS);
  tick();
}

function currentElapsedMs() {
  const running = session.isPaused ? 0 : performance.now() - session.runStartMs;
  return session.accumulatedMs + running;
}

function tick() {
  const elapsedSeconds = currentElapsedMs() / 1000;

  if (session.mode === "temporizador") {
    const remaining = session.targetSeconds - elapsedSeconds;
    if (remaining <= 0) {
      el.sessionClock.textContent = formatHMS(0);
      finishSession(true);
      return;
    }
    el.sessionClock.textContent = formatHMS(remaining);
  } else {
    el.sessionClock.textContent = formatHMS(elapsedSeconds);
  }
}

// ---------- Pausar / reanudar ----------

el.btnPause.addEventListener("click", () => {
  if (!session || session.isPaused) return;
  session.accumulatedMs = currentElapsedMs();
  session.isPaused = true;
  el.btnPause.hidden = true;
  el.btnResume.hidden = false;
  el.sessionStatus.textContent = "Pausado";
  el.sessionStatus.classList.add("is-paused");
});

el.btnResume.addEventListener("click", () => {
  if (!session || !session.isPaused) return;
  session.runStartMs = performance.now();
  session.isPaused = false;
  el.btnPause.hidden = false;
  el.btnResume.hidden = true;
  el.sessionStatus.textContent = "";
  el.sessionStatus.classList.remove("is-paused");
});

// ---------- Finalizar ----------

el.btnFinish.addEventListener("click", () => finishSession(false));

function finishSession(autoCompleted) {
  clearInterval(tickIntervalId);
  tickIntervalId = null;

  if (!session.isPaused) {
    session.accumulatedMs = currentElapsedMs();
  }
  session.isPaused = true;
  session.autoCompleted = autoCompleted;

  el.commentInput.value = "";
  el.commentModal.showModal();
}

el.commentForm.addEventListener("submit", () => {
  const durationSeconds = session.autoCompleted
    ? session.targetSeconds
    : Math.round(session.accumulatedMs / 1000);

  const record = {
    id: crypto.randomUUID(),
    actividad: session.activity,
    tipo: session.mode,
    fecha: todayISODate(session.startDate),
    hora_inicio: nowHMS(session.startDate),
    duracion_total_segundos: durationSeconds,
    comentarios: el.commentInput.value.trim(),
  };

  appendRecord(record);
  renderHistory();
  refreshActivitySuggestions();

  session = null;
  el.sessionScreen.hidden = true;
  el.setupScreen.hidden = false;
  el.setupForm.reset();
  el.durationField.hidden = true;
});

// ---------- Historial ----------

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderHistory() {
  const history = loadHistory().slice().reverse();
  el.historyBody.innerHTML = "";
  el.historyEmpty.hidden = history.length > 0;

  for (const record of history) {
    const tr = document.createElement("tr");
    tr.className = "history-row";
    tr.dataset.id = record.id;
    tr.innerHTML = `
      <td>${escapeHtml(record.actividad)}</td>
      <td>${record.tipo === "temporizador" ? "Temporizador" : "Cronómetro"}</td>
      <td>${record.fecha}</td>
      <td>${record.hora_inicio}</td>
      <td>${formatHMS(record.duracion_total_segundos)}</td>
      <td>${escapeHtml(record.comentarios || "—")}</td>
    `;
    tr.addEventListener("click", () => openEditModal(record.id));
    el.historyBody.appendChild(tr);
  }
}

// ---------- Editar / eliminar registro ----------

function openEditModal(id) {
  const record = loadHistory().find((r) => r.id === id);
  if (!record) return;

  editingId = id;
  el.editActivity.value = record.actividad;
  el.editDate.value = record.fecha;
  el.editTime.value = record.hora_inicio;

  const total = record.duracion_total_segundos;
  el.editDurationHours.value = String(Math.floor(total / 3600));
  el.editDurationMinutes.value = String(Math.floor((total % 3600) / 60));
  el.editDurationSeconds.value = String(total % 60);
  el.editComment.value = record.comentarios || "";

  el.editModal.showModal();
}

el.editForm.addEventListener("submit", () => {
  const history = loadHistory();
  const idx = history.findIndex((r) => r.id === editingId);
  if (idx === -1) return;

  history[idx] = {
    ...history[idx],
    actividad: el.editActivity.value.trim(),
    fecha: el.editDate.value,
    hora_inicio: el.editTime.value,
    duracion_total_segundos:
      Number(el.editDurationHours.value) * 3600 +
      Number(el.editDurationMinutes.value) * 60 +
      Number(el.editDurationSeconds.value),
    comentarios: el.editComment.value.trim(),
  };

  saveHistory(history);
  renderHistory();
  refreshActivitySuggestions();
  editingId = null;
});

el.btnCloseEdit.addEventListener("click", () => {
  editingId = null;
  el.editModal.close();
});

el.btnDeleteRecord.addEventListener("click", () => {
  if (!editingId) return;
  if (!confirm("¿Eliminar este registro? Esta acción no se puede deshacer.")) return;

  saveHistory(loadHistory().filter((r) => r.id !== editingId));
  renderHistory();
  refreshActivitySuggestions();
  editingId = null;
  el.editModal.close();
});

// ---------- Estadísticas ----------

function statsCutoffISODate(days) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (days - 1));
  return todayISODate(cutoff);
}

function computeStats(days) {
  const cutoffISODate = statsCutoffISODate(days);
  const totals = new Map();

  for (const record of loadHistory()) {
    if (record.fecha < cutoffISODate) continue;
    totals.set(record.actividad, (totals.get(record.actividad) || 0) + record.duracion_total_segundos);
  }

  return [...totals.entries()].sort((a, b) => b[1] - a[1]);
}

const PIE_SLOT_COUNT = 8;
const PIE_CENTER = 100;
const PIE_RADIUS = 90;

function pieSlices(stats) {
  if (stats.length <= PIE_SLOT_COUNT) {
    return stats.map(([actividad, totalSeconds], i) => ({
      actividad,
      totalSeconds,
      color: `var(--series-${i + 1})`,
    }));
  }

  const head = stats.slice(0, PIE_SLOT_COUNT - 1).map(([actividad, totalSeconds], i) => ({
    actividad,
    totalSeconds,
    color: `var(--series-${i + 1})`,
  }));
  const otherSeconds = stats.slice(PIE_SLOT_COUNT - 1).reduce((sum, [, s]) => sum + s, 0);
  head.push({ actividad: "Otros", totalSeconds: otherSeconds, color: "var(--series-other)" });
  return head;
}

function polarToCartesian(angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: PIE_CENTER + PIE_RADIUS * Math.cos(a),
    y: PIE_CENTER + PIE_RADIUS * Math.sin(a),
  };
}

function describeSlice(startAngle, endAngle) {
  const start = polarToCartesian(endAngle);
  const end = polarToCartesian(startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${PIE_CENTER} ${PIE_CENTER} L ${start.x} ${start.y} A ${PIE_RADIUS} ${PIE_RADIUS} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

function renderStats() {
  const days = Math.max(1, Number(el.statsRangeDays.value) || 10);
  const stats = computeStats(days);
  const total = stats.reduce((sum, [, s]) => sum + s, 0);

  el.statsChartWrap.hidden = stats.length === 0;
  el.statsEmpty.hidden = stats.length > 0;
  el.statsPie.innerHTML = "";
  el.statsLegend.innerHTML = "";

  if (stats.length === 0) return;

  const slices = pieSlices(stats);

  if (slices.length === 1) {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", String(PIE_CENTER));
    circle.setAttribute("cy", String(PIE_CENTER));
    circle.setAttribute("r", String(PIE_RADIUS));
    circle.setAttribute("fill", slices[0].color);
    el.statsPie.appendChild(circle);
  } else {
    let angle = 0;
    for (const slice of slices) {
      const sliceAngle = (slice.totalSeconds / total) * 360;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", describeSlice(angle, angle + sliceAngle));
      path.setAttribute("fill", slice.color);
      el.statsPie.appendChild(path);
      angle += sliceAngle;
    }
  }

  for (const slice of slices) {
    const li = document.createElement("li");
    const pct = Math.round((slice.totalSeconds / total) * 100);
    li.innerHTML = `
      <span class="stats-legend__swatch" style="background:${slice.color}"></span>
      <span class="stats-legend__name">${escapeHtml(slice.actividad)}</span>
      <span class="stats-legend__value">${formatHMS(slice.totalSeconds)} · ${pct}%</span>
    `;
    el.statsLegend.appendChild(li);
  }
}

el.btnStats.addEventListener("click", () => {
  renderStats();
  el.statsModal.showModal();
});

el.btnCloseStats.addEventListener("click", () => {
  el.statsModal.close();
});

el.statsRangeDays.addEventListener("input", renderStats);

// ---------- Exportar ----------

el.btnExport.addEventListener("click", () => {
  const history = loadHistory();
  const blob = new Blob([JSON.stringify(history, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `registro_actividades_${todayISODate(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

// ---------- Inicialización ----------

renderHistory();
refreshActivitySuggestions();
