const OVERVIEW_KEY = "__overview__";
const TIMER_CONFIG = {
  focus: { duration: 25 * 60, label: "Focus" },
  short: { duration: 5 * 60, label: "Short Break" },
  long: { duration: 15 * 60, label: "Long Break" },
};

const state = {
  templates: {},
  allTasks: [],
  tasks: [],
  selectedMatrix: "eisenhower",
  selectedTaskId: null,
  focusMode: false,
  activeTimerKey: null,
  timers: {
    focus: { ...TIMER_CONFIG.focus, remainingSeconds: TIMER_CONFIG.focus.duration, intervalId: null },
    short: { ...TIMER_CONFIG.short, remainingSeconds: TIMER_CONFIG.short.duration, intervalId: null },
    long: { ...TIMER_CONFIG.long, remainingSeconds: TIMER_CONFIG.long.duration, intervalId: null },
  },
};

const el = {
  matrixSelect: document.querySelector("#matrixSelect"),
  quadrantSelect: document.querySelector("#quadrant"),
  matrixGrid: document.querySelector("#matrixGrid"),
  xAxis: document.querySelector("#xAxis"),
  yAxis: document.querySelector("#yAxis"),
  taskForm: document.querySelector("#taskForm"),
  title: document.querySelector("#title"),
  description: document.querySelector("#description"),
  summary: document.querySelector("#summary"),
  totalSummary: document.querySelector("#totalSummary"),
  cardTemplate: document.querySelector("#taskCardTemplate"),
  focusBtn: document.querySelector("#focusBtn"),
  focusScreen: document.querySelector("#focusScreen"),
  timerButtons: document.querySelectorAll(".focus-screen button[data-action]"),
  timeFocus: document.querySelector("#time-focus"),
  timeShort: document.querySelector("#time-short"),
  timeLong: document.querySelector("#time-long"),
  ringFocus: document.querySelector("#ring-focus"),
  ringShort: document.querySelector("#ring-short"),
  ringLong: document.querySelector("#ring-long"),
};

const overviewTemplate = {
  name: "Overview (All Tasks)",
  x_axis: "Urgency",
  y_axis: "Importance",
  quadrants: {
    q1: "Do First",
    q2: "Plan",
    q3: "Delegate",
    q4: "Drop",
  },
};

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (res.ok === false) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error || "Request failed");
  }

  return res.json();
}

function currentTemplate() {
  if (state.selectedMatrix === OVERVIEW_KEY) {
    return overviewTemplate;
  }
  return state.templates[state.selectedMatrix];
}

async function loadTemplates() {
  const data = await api("/api/templates");
  state.templates = data.templates;
  el.matrixSelect.innerHTML = "";

  const overviewOption = document.createElement("option");
  overviewOption.value = OVERVIEW_KEY;
  overviewOption.textContent = overviewTemplate.name;
  el.matrixSelect.appendChild(overviewOption);

  Object.entries(state.templates).forEach(([key, template]) => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = template.name;
    el.matrixSelect.appendChild(option);
  });

  if (state.templates[state.selectedMatrix] === undefined) {
    state.selectedMatrix = "eisenhower";
  }

  el.matrixSelect.value = state.selectedMatrix;
  refreshMatrixOptions();
}

function refreshMatrixOptions() {
  const template = currentTemplate();
  el.quadrantSelect.innerHTML = "";

  Object.entries(template.quadrants).forEach(([qKey, qLabel]) => {
    const option = document.createElement("option");
    option.value = qKey;
    option.textContent = qLabel;
    el.quadrantSelect.appendChild(option);
  });

  el.xAxis.textContent = `${template.x_axis} ->`;
  el.yAxis.textContent = `${template.y_axis} ->`;
}

async function loadTasks() {
  const all = await api("/api/tasks");
  state.allTasks = all.tasks;
  state.tasks =
    state.selectedMatrix === OVERVIEW_KEY
      ? state.allTasks
      : state.allTasks.filter((task) => task.matrix_key === state.selectedMatrix);

  if (state.tasks.some((task) => task.id === state.selectedTaskId) === false) {
    state.selectedTaskId = null;
  }

  renderBoard();
  renderSummary();
  renderTotalSummary();
}

function renderBoard() {
  const template = currentTemplate();
  el.matrixGrid.innerHTML = "";

  Object.entries(template.quadrants).forEach(([qKey, qLabel]) => {
    const quadrant = document.createElement("section");
    quadrant.className = `quadrant ${qKey}`;
    quadrant.dataset.quadrant = qKey;

    const title = document.createElement("h3");
    title.textContent = qLabel;

    const dropZone = document.createElement("div");
    dropZone.className = "drop-zone";
    dropZone.dataset.quadrant = qKey;

    dropZone.addEventListener("dragover", (event) => {
      event.preventDefault();
      quadrant.classList.add("drag-over");
    });

    dropZone.addEventListener("dragleave", () => {
      quadrant.classList.remove("drag-over");
    });

    dropZone.addEventListener("drop", async (event) => {
      event.preventDefault();
      quadrant.classList.remove("drag-over");
      const taskId = event.dataTransfer.getData("text/plain");
      if (taskId === "") {
        return;
      }
      await moveTask(taskId, qKey);
    });

    const tasks = state.tasks.filter((task) => task.quadrant === qKey);
    tasks.forEach((task) => {
      dropZone.appendChild(buildTaskCard(task));
    });

    quadrant.appendChild(title);
    quadrant.appendChild(dropZone);
    el.matrixGrid.appendChild(quadrant);
  });
}

function buildTaskCard(task) {
  const node = el.cardTemplate.content.firstElementChild.cloneNode(true);
  node.dataset.id = task.id;

  if (task.done) {
    node.classList.add("done");
  }
  if (task.id === state.selectedTaskId) {
    node.classList.add("selected");
  }

  const title = node.querySelector(".task-title");
  const desc = node.querySelector(".task-desc");
  const checkbox = node.querySelector(".done-checkbox");
  const del = node.querySelector(".delete-btn");

  title.textContent =
    state.selectedMatrix === OVERVIEW_KEY ? `${task.title} [${task.matrix_key}]` : task.title;
  desc.textContent = task.description || "No details";
  checkbox.checked = task.done;

  node.addEventListener("click", () => {
    state.selectedTaskId = task.id;
    renderBoard();
  });

  node.addEventListener("dragstart", (event) => {
    node.classList.add("dragging");
    event.dataTransfer.setData("text/plain", task.id);
    event.dataTransfer.effectAllowed = "move";
  });

  node.addEventListener("dragend", () => {
    node.classList.remove("dragging");
  });

  checkbox.addEventListener("click", (event) => {
    event.stopPropagation();
  });

  checkbox.addEventListener("change", async (event) => {
    event.stopPropagation();
    await toggleTaskDone(task.id, checkbox.checked);
  });

  del.addEventListener("click", async (event) => {
    event.stopPropagation();
    await api(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (state.selectedTaskId === task.id) {
      state.selectedTaskId = null;
    }
    await loadTasks();
  });

  return node;
}

function renderSummary() {
  const template = currentTemplate();
  el.summary.innerHTML = "";

  Object.entries(template.quadrants).forEach(([qKey, qLabel]) => {
    const li = document.createElement("li");
    const count = state.tasks.filter((task) => task.quadrant === qKey).length;
    li.textContent = `${qLabel}: ${count}`;
    el.summary.appendChild(li);
  });
}

function renderTotalSummary() {
  el.totalSummary.innerHTML = "";

  const total = document.createElement("li");
  total.textContent = `All Tasks: ${state.allTasks.length}`;
  el.totalSummary.appendChild(total);

  const done = document.createElement("li");
  done.textContent = `Done: ${state.allTasks.filter((task) => task.done).length}`;
  el.totalSummary.appendChild(done);

  Object.keys(state.templates).forEach((matrixKey) => {
    const li = document.createElement("li");
    const count = state.allTasks.filter((task) => task.matrix_key === matrixKey).length;
    const name = state.templates[matrixKey].name;
    li.textContent = `${name}: ${count}`;
    el.totalSummary.appendChild(li);
  });
}

async function moveTask(taskId, quadrant) {
  const task = state.allTasks.find((item) => item.id === taskId);
  if (task === undefined || task.quadrant === quadrant) {
    return;
  }

  await api(`/api/tasks/${taskId}`, {
    method: "PUT",
    body: JSON.stringify({ matrix_key: task.matrix_key, quadrant }),
  });
  await loadTasks();
}

async function moveSelectedTaskToQuadrant(quadrantNumber) {
  if (state.selectedTaskId === null) {
    return;
  }
  const map = { 1: "q1", 2: "q2", 3: "q3", 4: "q4" };
  const target = map[quadrantNumber];
  if (target === undefined) {
    return;
  }
  await moveTask(state.selectedTaskId, target);
}

async function toggleTaskDone(taskId, nextDone = null) {
  const task = state.allTasks.find((item) => item.id === taskId);
  if (task === undefined) {
    return;
  }
  const done = nextDone === null ? task.done === false : Boolean(nextDone);
  await api(`/api/tasks/${task.id}`, {
    method: "PUT",
    body: JSON.stringify({ done }),
  });
  await loadTasks();
}

async function onCreateTask(event) {
  event.preventDefault();

  if (state.selectedMatrix === OVERVIEW_KEY) {
    alert("Select a specific matrix to create a task.");
    return;
  }

  const payload = {
    title: el.title.value.trim(),
    description: el.description.value.trim(),
    matrix_key: state.selectedMatrix,
    quadrant: el.quadrantSelect.value,
  };

  if (payload.title === "") {
    alert("Title is required");
    return;
  }

  await api("/api/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  el.taskForm.reset();
  refreshMatrixOptions();
  await loadTasks();
}

function formatTimer(totalSeconds) {
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function renderFocusTimers() {
  const timerMap = {
    focus: { time: el.timeFocus, ring: el.ringFocus },
    short: { time: el.timeShort, ring: el.ringShort },
    long: { time: el.timeLong, ring: el.ringLong },
  };

  Object.entries(state.timers).forEach(([key, timer]) => {
    const progress = ((timer.duration - timer.remainingSeconds) / timer.duration) * 100;
    timerMap[key].time.textContent = formatTimer(timer.remainingSeconds);
    timerMap[key].ring.style.setProperty("--progress", String(Math.max(0, Math.min(100, progress))));
  });

  el.timerButtons.forEach((button) => {
    if (button.dataset.action !== "start") {
      return;
    }
    const key = button.dataset.timer;
    button.textContent = state.activeTimerKey === key ? "Pause" : "Start";
  });
}

function stopTimer(key) {
  const timer = state.timers[key];
  if (timer.intervalId !== null) {
    window.clearInterval(timer.intervalId);
    timer.intervalId = null;
  }
  if (state.activeTimerKey === key) {
    state.activeTimerKey = null;
  }
}

function stopAllTimers() {
  Object.keys(state.timers).forEach((key) => stopTimer(key));
}

function startOrPauseTimer(key) {
  if (state.activeTimerKey === key) {
    stopTimer(key);
    renderFocusTimers();
    return;
  }

  stopAllTimers();
  state.activeTimerKey = key;
  const timer = state.timers[key];

  timer.intervalId = window.setInterval(() => {
    if (timer.remainingSeconds > 0) {
      timer.remainingSeconds -= 1;
      renderFocusTimers();
      return;
    }

    stopTimer(key);
    renderFocusTimers();
    alert(`${timer.label} complete.`);
  }, 1000);

  renderFocusTimers();
}

function resetTimer(key) {
  stopTimer(key);
  const timer = state.timers[key];
  timer.remainingSeconds = timer.duration;
  renderFocusTimers();
}

async function toggleFocusMode() {
  state.focusMode = state.focusMode === false;
  document.body.classList.toggle("focus-mode", state.focusMode);
  el.focusScreen.setAttribute("aria-hidden", state.focusMode ? "false" : "true");
  el.focusBtn.textContent = state.focusMode ? "Exit Focus (Esc)" : "Focus Mode";

  if (state.focusMode) {
    if (document.fullscreenElement === null && document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
      } catch (_error) {
        // Browser may block fullscreen without direct user gesture.
      }
    }
    return;
  }

  if (document.fullscreenElement !== null && document.exitFullscreen) {
    try {
      await document.exitFullscreen();
    } catch (_error) {
      // Ignore fullscreen exit errors.
    }
  }

  stopAllTimers();
  renderFocusTimers();
}

function onKeyboardShortcuts(event) {
  if (event.key === "Escape" && state.focusMode) {
    event.preventDefault();
    toggleFocusMode();
    return;
  }

  if (state.focusMode) {
    return;
  }

  const tag = event.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "n") {
    event.preventDefault();
    el.title.focus();
    return;
  }

  if (key === "d") {
    event.preventDefault();
    if (state.selectedTaskId !== null) {
      toggleTaskDone(state.selectedTaskId);
    }
    return;
  }

  if (["1", "2", "3", "4"].includes(key)) {
    event.preventDefault();
    moveSelectedTaskToQuadrant(Number(key));
  }
}

async function init() {
  try {
    await loadTemplates();
    await loadTasks();
    renderFocusTimers();

    el.matrixSelect.addEventListener("change", async () => {
      state.selectedMatrix = el.matrixSelect.value;
      state.selectedTaskId = null;
      refreshMatrixOptions();
      await loadTasks();
    });

    el.taskForm.addEventListener("submit", onCreateTask);
    el.focusBtn.addEventListener("click", toggleFocusMode);
    el.timerButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const action = button.dataset.action;
        const timer = button.dataset.timer;
        if (action === "start") {
          startOrPauseTimer(timer);
          return;
        }
        resetTimer(timer);
      });
    });
    window.addEventListener("keydown", onKeyboardShortcuts);
    window.addEventListener("beforeunload", stopAllTimers);
  } catch (error) {
    console.error(error);
    alert(`Failed to load app: ${error.message}`);
  }
}

init();
