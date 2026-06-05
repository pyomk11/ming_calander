const state = {
  password: "",
  token: localStorage.getItem("mingYeoniToken") || "",
  user: JSON.parse(localStorage.getItem("mingYeoniUser") || "null"),
  config: null,
  events: [],
  selectedDate: toDateKey(new Date()),
  visibleMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  dialogMode: "personal"
};

const screens = {
  gate: document.querySelector("#gateScreen"),
  profile: document.querySelector("#profileScreen"),
  calendar: document.querySelector("#calendarScreen")
};

const elements = {
  passwordForm: document.querySelector("#passwordForm"),
  passwordInput: document.querySelector("#passwordInput"),
  passwordError: document.querySelector("#passwordError"),
  profileButtons: document.querySelector("#profileButtons"),
  profileError: document.querySelector("#profileError"),
  currentUserLabel: document.querySelector("#currentUserLabel"),
  logoutButton: document.querySelector("#logoutButton"),
  prevMonthButton: document.querySelector("#prevMonthButton"),
  nextMonthButton: document.querySelector("#nextMonthButton"),
  monthTitle: document.querySelector("#monthTitle"),
  calendarGrid: document.querySelector("#calendarGrid"),
  selectedDateTitle: document.querySelector("#selectedDateTitle"),
  selectedDateCount: document.querySelector("#selectedDateCount"),
  dayEvents: document.querySelector("#dayEvents"),
  undatedEvents: document.querySelector("#undatedEvents"),
  addPersonalButton: document.querySelector("#addPersonalButton"),
  addUndatedButton: document.querySelector("#addUndatedButton"),
  eventDialog: document.querySelector("#eventDialog"),
  eventForm: document.querySelector("#eventForm"),
  eventIdInput: document.querySelector("#eventIdInput"),
  eventOwnerInput: document.querySelector("#eventOwnerInput"),
  eventOwnerChoiceField: document.querySelector("#eventOwnerChoiceField"),
  eventOwnerChoices: document.querySelectorAll("input[name='eventOwnerChoice']"),
  eventTitleInput: document.querySelector("#eventTitleInput"),
  eventDateInput: document.querySelector("#eventDateInput"),
  eventFormMessage: document.querySelector("#eventFormMessage"),
  dialogTitle: document.querySelector("#dialogTitle"),
  closeDialogButton: document.querySelector("#closeDialogButton"),
  deleteEventButton: document.querySelector("#deleteEventButton"),
  toast: document.querySelector("#toast")
};

const ownerLabels = { ming: "밍규", yeon: "여니", both: "함께" };
const ownerColors = { ming: "#2f7fd1", yeon: "#e8556f", both: "#2f9d72" };

init();

async function init() {
  bindEvents();
  await loadConfig();

  if (state.token && state.user) {
    try {
      const data = await api("/api/me");
      state.user = data.user;
      localStorage.setItem("mingYeoniUser", JSON.stringify(state.user));
      showCalendar();
      await loadEvents();
      return;
    } catch {
      clearSession();
    }
  }

  showScreen("gate");
  elements.passwordInput.focus();
}

function bindEvents() {
  elements.passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    state.password = elements.passwordInput.value.trim();
    elements.passwordError.textContent = "";

    if (!state.password) {
      elements.passwordError.textContent = "비밀번호를 입력해 주세요.";
      return;
    }

    try {
      await api("/api/unlock", {
        auth: false,
        method: "POST",
        body: { password: state.password }
      });
      renderProfiles();
      showScreen("profile");
    } catch (error) {
      elements.passwordError.textContent = error.message;
    }
  });

  elements.logoutButton.addEventListener("click", () => {
    clearSession();
    state.password = "";
    elements.passwordInput.value = "";
    showScreen("gate");
    elements.passwordInput.focus();
  });

  elements.prevMonthButton.addEventListener("click", () => {
    state.visibleMonth = new Date(
      state.visibleMonth.getFullYear(),
      state.visibleMonth.getMonth() - 1,
      1
    );
    render();
  });

  elements.nextMonthButton.addEventListener("click", () => {
    state.visibleMonth = new Date(
      state.visibleMonth.getFullYear(),
      state.visibleMonth.getMonth() + 1,
      1
    );
    render();
  });

  elements.addPersonalButton.addEventListener("click", () => {
    openEventDialog({
      mode: "add",
      title: "",
      date: state.selectedDate,
      ownerId: state.user.id
    });
  });

  elements.addUndatedButton.addEventListener("click", () => {
    openEventDialog({
      mode: "undated",
      title: "",
      date: null,
      ownerId: "both"
    });
  });

  elements.closeDialogButton.addEventListener("click", closeDialog);
  elements.eventDialog.addEventListener("click", (event) => {
    if (event.target === elements.eventDialog) closeDialog();
  });
  elements.eventForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveEvent();
  });
  elements.deleteEventButton.addEventListener("click", deleteEvent);
  elements.eventOwnerChoices.forEach((choice) => {
    choice.addEventListener("change", syncOwnerChoice);
  });
}

async function loadConfig() {
  const data = await api("/api/config", { auth: false });
  state.config = data;

  for (const [id, user] of Object.entries(data.users)) {
    ownerLabels[id] = user.name;
    ownerColors[id] = user.color;
  }
  ownerLabels.both = data.together.name;
  ownerColors.both = data.together.color;
}

function renderProfiles() {
  elements.profileButtons.innerHTML = "";

  for (const user of Object.values(state.config.users)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profile-button";
    button.dataset.userId = user.id;
    button.innerHTML = `<span>${escapeHtml(user.name)}</span><small>내 일정 색상</small>`;
    button.style.setProperty("--profile-color", user.color);
    button.addEventListener("click", () => login(user.id));
    elements.profileButtons.append(button);
  }
}

async function login(userId) {
  elements.profileError.textContent = "";

  try {
    const data = await api("/api/login", {
      auth: false,
      method: "POST",
      body: { password: state.password, userId }
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem("mingYeoniToken", state.token);
    localStorage.setItem("mingYeoniUser", JSON.stringify(state.user));
    showCalendar();
    await loadEvents();
  } catch (error) {
    elements.profileError.textContent = error.message;
  }
}

async function loadEvents() {
  const data = await api("/api/events");
  state.events = data.events.sort(sortEvents);
  render();
}

function showCalendar() {
  showScreen("calendar");
  elements.currentUserLabel.textContent = `${state.user.name}로 보는 중`;
  elements.addPersonalButton.style.background = state.user.color;
}

function showScreen(name) {
  for (const [key, screen] of Object.entries(screens)) {
    screen.classList.toggle("hidden", key !== name);
  }
}

function render() {
  renderCalendar();
  renderSelectedDateEvents();
  renderUndatedEvents();
}

function renderCalendar() {
  const year = state.visibleMonth.getFullYear();
  const month = state.visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const start = new Date(year, month, 1 - firstDay.getDay());
  const formatter = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long" });

  elements.monthTitle.textContent = formatter.format(state.visibleMonth);
  elements.calendarGrid.innerHTML = "";

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const dateKey = toDateKey(date);
    const dayEvents = state.events.filter((event) => event.date === dateKey);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "day-cell";
    button.classList.toggle("outside", date.getMonth() !== month);
    button.classList.toggle("today", dateKey === toDateKey(new Date()));
    button.classList.toggle("selected", dateKey === state.selectedDate);
    button.setAttribute("aria-label", formatDateLong(dateKey));
    button.addEventListener("click", () => {
      state.selectedDate = dateKey;
      if (date.getMonth() !== state.visibleMonth.getMonth()) {
        state.visibleMonth = new Date(date.getFullYear(), date.getMonth(), 1);
      }
      render();
    });

    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = String(date.getDate());
    button.append(number);

    const markers = document.createElement("span");
    markers.className = "event-markers";
    dayEvents.slice(0, 3).forEach((event) => {
      const marker = document.createElement("span");
      marker.className = "event-marker";
      marker.style.background = ownerColors[event.ownerId];
      marker.title = `${ownerLabels[event.ownerId]}: ${event.title}`;
      markers.append(marker);
    });
    button.append(markers);

    if (dayEvents.length > 3) {
      const more = document.createElement("span");
      more.className = "more-count";
      more.textContent = `+${dayEvents.length - 3}`;
      button.append(more);
    }

    elements.calendarGrid.append(button);
  }
}

function renderSelectedDateEvents() {
  const selectedEvents = state.events.filter((event) => event.date === state.selectedDate);
  elements.selectedDateTitle.textContent = formatDateLong(state.selectedDate);
  elements.selectedDateCount.textContent = String(selectedEvents.length);
  renderEventList(elements.dayEvents, selectedEvents, "이 날짜의 일정이 없습니다.");
}

function renderUndatedEvents() {
  const events = state.events.filter((event) => event.date === null && event.ownerId === "both");
  renderEventList(elements.undatedEvents, events, "날짜 미정으로 담아둔 항목이 없습니다.");
}

function renderEventList(container, events, emptyText) {
  container.innerHTML = "";

  if (!events.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = emptyText;
    container.append(empty);
    return;
  }

  events.forEach((event) => {
    const item = document.createElement("article");
    item.className = "event-card";

    const accent = document.createElement("span");
    accent.className = "event-accent";
    accent.style.background = ownerColors[event.ownerId];

    const content = document.createElement("div");
    const title = document.createElement("p");
    title.className = "event-title";
    title.textContent = event.title;

    const meta = document.createElement("p");
    meta.className = "event-meta";
    meta.textContent = event.date
      ? `${ownerLabels[event.ownerId]} · ${formatShortDate(event.date)}`
      : `${ownerLabels[event.ownerId]} · 날짜 미정`;

    content.append(title, meta);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "event-edit-button";
    editButton.textContent = canModify(event) ? "수정" : "잠김";
    editButton.disabled = !canModify(event);
    editButton.addEventListener("click", () => openEventDialog({ mode: "edit", ...event }));

    item.append(accent, content, editButton);
    container.append(item);
  });
}

function openEventDialog(event) {
  state.dialogMode = event.mode;
  elements.eventIdInput.value = event.id || "";
  elements.eventOwnerInput.value = event.ownerId;
  elements.eventTitleInput.value = event.title || "";
  elements.eventDateInput.value = event.date || "";
  elements.eventDateInput.disabled = event.mode === "undated";
  elements.eventOwnerChoiceField.classList.toggle("hidden", event.mode === "edit" || event.mode === "undated");
  setOwnerChoice(event.ownerId);
  elements.eventFormMessage.textContent = "";
  elements.deleteEventButton.classList.toggle("hidden", !event.id);

  if (event.mode === "add") elements.dialogTitle.textContent = "일정 추가";
  if (event.mode === "undated") elements.dialogTitle.textContent = "날짜 미정 추가";
  if (event.mode === "edit") elements.dialogTitle.textContent = "일정 수정";

  elements.eventDialog.showModal();
  elements.eventTitleInput.focus();
}

function closeDialog() {
  elements.eventDialog.close();
}

async function saveEvent() {
  const id = elements.eventIdInput.value;
  const ownerId = getSelectedOwnerId();
  const dateValue = elements.eventDateInput.disabled ? null : elements.eventDateInput.value;
  const payload = {
    title: elements.eventTitleInput.value.trim(),
    date: dateValue || null,
    ownerId
  };

  elements.eventFormMessage.textContent = "";

  try {
    if (id) {
      await api(`/api/events/${encodeURIComponent(id)}`, { method: "PUT", body: payload });
      showToast("수정했습니다.");
    } else {
      await api("/api/events", { method: "POST", body: payload });
      showToast("추가했습니다.");
    }
    closeDialog();
    await loadEvents();
  } catch (error) {
    elements.eventFormMessage.textContent = error.message;
  }
}

function setOwnerChoice(ownerId) {
  const choiceValue = ownerId === "both" ? "both" : "personal";
  elements.eventOwnerChoices.forEach((choice) => {
    choice.checked = choice.value === choiceValue;
  });
  syncOwnerChoice();
}

function syncOwnerChoice() {
  elements.eventOwnerInput.value = getSelectedOwnerId();
}

function getSelectedOwnerId() {
  if (elements.eventOwnerChoiceField.classList.contains("hidden")) {
    return elements.eventOwnerInput.value;
  }

  const selectedChoice = document.querySelector("input[name='eventOwnerChoice']:checked");
  return selectedChoice?.value === "both" ? "both" : state.user.id;
}

async function deleteEvent() {
  const id = elements.eventIdInput.value;
  if (!id) return;

  try {
    await api(`/api/events/${encodeURIComponent(id)}`, { method: "DELETE" });
    closeDialog();
    showToast("삭제했습니다.");
    await loadEvents();
  } catch (error) {
    elements.eventFormMessage.textContent = error.message;
  }
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (options.auth !== false && state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(path, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) throw new Error(data.error || "요청을 처리하지 못했습니다.");
  return data;
}

function clearSession() {
  state.token = "";
  state.user = null;
  localStorage.removeItem("mingYeoniToken");
  localStorage.removeItem("mingYeoniUser");
}

function canModify(event) {
  return event.ownerId === "both" || event.ownerId === state.user?.id;
}

function sortEvents(a, b) {
  if (a.date === b.date) return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
  if (a.date === null) return 1;
  if (b.date === null) return -1;
  return a.date.localeCompare(b.date);
}

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateLong(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short"
  }).format(new Date(year, month - 1, day));
}

function formatShortDate(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("ko-KR", {
    month: "numeric",
    day: "numeric"
  }).format(new Date(year, month - 1, day));
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timeoutId);
  showToast.timeoutId = window.setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 1800);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
