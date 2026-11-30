const STORAGE_KEY = "html-planner";
const SEMESTER_WEEKS = 16;
const DAYS = [
  { value: 1, label: "월" },
  { value: 2, label: "화" },
  { value: 3, label: "수" },
  { value: 4, label: "목" },
  { value: 5, label: "금" },
  { value: 6, label: "토" },
];
const GRADES = ["A+", "A0", "B+", "B0", "C+", "C0"];
const TASK_TYPES = ["예습", "복습", "과제", "시험", "시험준비"];
const STUDY_TYPES = ["예습", "복습", "시험준비"];
const DEFAULT_STUDY_MINUTES = 60;
const CATEGORIES = ["식당", "카페", "학습", "문화"];
const DEFAULT_SCALE = { "A+": 95, A0: 90, "B+": 85, B0: 80, "C+": 75, C0: 70 };
const TONES = [
  { border: "#b7d5d0", bg: "#d7eeea", text: "#163e3a", dot: "#3d8f86" },
  { border: "#e4bfb8", bg: "#f6d9d3", text: "#5c2a24", dot: "#c46a5e" },
  { border: "#d2c0e2", bg: "#eadcf4", text: "#3f2758", dot: "#8a63b0" },
  { border: "#e4d09a", bg: "#f6e6bc", text: "#5c3f0c", dot: "#c4963a" },
  { border: "#bdd9c8", bg: "#d9efe2", text: "#1c4630", dot: "#4d9a68" },
  { border: "#c3d4ea", bg: "#dce8f7", text: "#1d3558", dot: "#5d86b8" },
];
const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
const HOUR_HEIGHT = 52;
const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const app = document.querySelector(".app");
const view = document.querySelector("#view");
const ui = {
  message: "",
  draft: null,
  editing: false,
  confirmingDelete: false,
  planEditing: false,
  daily: false,
  week: null,
  calYear: null,
  calMonth: null,
  selectedDate: null,
  campusQuery: "",
  campusCategory: "전체",
  noticeQuery: "",
  focusTodo: false,
  planPending: false,
  catchup: null,
  catchupHours: "2",
  catchupDays: "7",
  syllabusDraft: null,
  breakPlan: null,
  breakGoal: "",
  breakStart: "",
  breakEnd: "",
  confirmingNext: false,
  archiveId: null,
  nextTerm: null,
  openPanels: { catchup: false, break: false, next: false, home: false },
  calFocus: null,
  timetableImage: "",
};

let state = loadState();

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return emptyState();
    return {
      settings: saved.settings || null,
      gradeScale: normalizeScale(saved.gradeScale),
      courses: Array.isArray(saved.courses) ? saved.courses : [],
      tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
      todos: Array.isArray(saved.todos) ? saved.todos : [],
      goals: saved.goals && typeof saved.goals === "object" && !Array.isArray(saved.goals) ? saved.goals : {},
      goalSeeded: Boolean(saved.goalSeeded),
      profile: saved.profile || null,
      hintDismissed: Boolean(saved.hintDismissed),
      sampleVersion: saved.sampleVersion || 0,
      archives: Array.isArray(saved.archives) ? saved.archives : [],
      blankSemester: Boolean(saved.blankSemester),
      home: saved.home && typeof saved.home === "object" ? saved.home : null,
    };
  } catch {
    return emptyState();
  }
}

function emptyState() {
  return { settings: null, gradeScale: { ...DEFAULT_SCALE }, courses: [], tasks: [], todos: [], goals: {}, goalSeeded: false, profile: null, hintDismissed: false, sampleVersion: 0, archives: [], blankSemester: false, home: null };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function tone(id) {
  let hash = 0;
  for (const char of String(id)) hash = (hash + char.charCodeAt(0)) % TONES.length;
  return TONES[hash];
}

function toneStyle(id) {
  const color = tone(id);
  return `border-color:${color.border};background:${color.bg};color:${color.text}`;
}

function seoulToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parseISODate(value) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatKoreanDate(value) {
  const date = parseISODate(value);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function formatMonthDay(value) {
  const date = parseISODate(value);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addDaysIso(value, days) {
  return formatISODate(addDays(parseISODate(value), days));
}

function diffDays(from, to) {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86400000);
}

function mondayOnOrBefore(value) {
  const date = parseISODate(value);
  const back = date.getDay() === 0 ? 6 : date.getDay() - 1;
  return addDays(date, -back);
}

function sundayOnOrBefore(value) {
  const date = parseISODate(value);
  return formatISODate(addDays(date, -date.getDay()));
}

function weekRange(startDate, week) {
  const monday = addDays(mondayOnOrBefore(startDate), (week - 1) * 7);
  return { start: formatISODate(monday), end: formatISODate(addDays(monday, 6)) };
}

function dueDateForWeek(startDate, week) {
  return weekRange(startDate, week).end;
}

function academicWeek(startDate, day) {
  const first = formatISODate(mondayOnOrBefore(startDate));
  const target = formatISODate(mondayOnOrBefore(day));
  return Math.floor(diffDays(first, target) / 7) + 1;
}

function clampWeek(week) {
  return Math.min(SEMESTER_WEEKS, Math.max(1, week));
}

function isISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return formatISODate(parseISODate(value)) === value;
}

function shiftMonth(year, month, delta) {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

function monthCells(year, month) {
  const first = new Date(year, month - 1, 1);
  const leading = first.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const total = Math.ceil((leading + daysInMonth) / 7) * 7;
  const start = new Date(year, month - 1, 1 - leading);
  return Array.from({ length: total }, (_, index) => {
    const date = addDays(start, index);
    return { date: formatISODate(date), inMonth: date.getMonth() === month - 1 };
  });
}

function toMinutes(value) {
  if (!CLOCK_RE.test(value)) return Number.NaN;
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function formatMinutes(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function dayLabel(value) {
  return DAYS.find((day) => day.value === value)?.label ?? "";
}

function courseById(id) {
  return state.courses.find((course) => course.id === id) ?? null;
}

function courseName(id) {
  return courseById(id)?.name ?? "과목";
}

function visibleTasks() {
  return state.tasks.filter((task) => !task.archived && task.taskType !== "평가");
}

function dateInWeek(startDate, week, dayIndex) {
  return addDaysIso(weekRange(startDate, week).start, dayIndex);
}

function resolvedEvents() {
  const start = state.settings && state.settings.startDate;
  if (!start) return [];
  return (SCHOOL.events || []).map((event) => {
    const date = dateInWeek(start, event.week, event.startDay || 0);
    const end = dateInWeek(start, event.endWeek || event.week, event.endDay ?? event.startDay ?? 0);
    return { title: event.title, date, end };
  });
}

function resolvedNotices() {
  const start = state.settings && state.settings.startDate;
  return (SCHOOL.notices || []).map((notice) => ({
    ...notice,
    date: start && notice.week ? dateInWeek(start, notice.week, notice.day || 0) : notice.date || "",
  }));
}

function eventsOnDate(date) {
  return resolvedEvents().filter((event) => {
    const end = event.end && event.end >= event.date ? event.end : event.date;
    return date >= event.date && date <= end;
  });
}

function normalizeScale(value) {
  const source = value && typeof value === "object" ? value : {};
  const scale = {};
  for (const grade of GRADES) {
    const numeric = Number(source[grade]);
    scale[grade] = Number.isFinite(numeric) ? Math.round(numeric) : DEFAULT_SCALE[grade];
  }
  return scale;
}

function scaleError(scale) {
  for (const grade of GRADES) {
    if (!Number.isInteger(scale[grade]) || scale[grade] < 0 || scale[grade] > 100) {
      return "기준 점수는 0부터 100 사이의 정수로 입력해 주세요.";
    }
  }
  for (let index = 0; index < GRADES.length - 1; index += 1) {
    if (scale[GRADES[index]] <= scale[GRADES[index + 1]]) {
      return "높은 학점일수록 기준 점수가 더 높아야 합니다.";
    }
  }
  return "";
}

function adviseGrade(course) {
  const items = Object.entries(course.grading || {}).filter(([, weight]) => weight > 0);
  if (items.length === 0) return { kind: "empty", message: "" };
  const scale = state.settings ? state.gradeScale : DEFAULT_SCALE;
  const targetScore = scale[course.targetGrade];
  if (!Number.isFinite(targetScore)) return { kind: "empty", message: "" };

  let earned = 0;
  const blanks = [];
  for (const [name, weight] of items) {
    const score = course.scores?.[name];
    if (typeof score === "number" && Number.isFinite(score)) earned += (score * weight) / 100;
    else blanks.push({ name, weight });
  }

  const needed = targetScore - earned;
  if (needed <= 0) {
    return { kind: "met", message: `현재 점수로 목표 ${course.targetGrade}를 이미 충족했습니다.` };
  }
  const remaining = blanks.reduce((sum, item) => sum + item.weight, 0);
  if (needed > remaining + 0.001 || blanks.length === 0) {
    return { kind: "impossible", message: "현재 기준 목표 달성 어려움, 목표를 조정해보세요" };
  }
  if (blanks.length === 1) {
    const required = minimumScore(needed, blanks[0].weight);
    if (required > 100) {
      return { kind: "impossible", message: "현재 기준 목표 달성 어려움, 목표를 조정해보세요" };
    }
    return { kind: "single", message: `목표 ${course.targetGrade} 기준 ${blanks[0].name} 최소 ${required}점 필요` };
  }
  const average = minimumScore(needed, remaining);
  if (average > 100) {
    return { kind: "impossible", message: "현재 기준 목표 달성 어려움, 목표를 조정해보세요" };
  }
  return { kind: "average", message: `목표 ${course.targetGrade} 기준 남은 항목 평균 최소 ${average}점 필요` };
}

function gradeLimits(course) {
  const limits = [];
  const weights = Object.values(course.grading || {}).filter((weight) => Number(weight) > 0);
  if (weights.length === 0) return limits;
  const sum = weights.reduce((total, weight) => total + Number(weight), 0);
  if (Math.abs(sum - 100) > 0.001) {
    limits.push(`비중 합계가 ${sum}%입니다. 필요한 점수는 입력한 항목만으로 계산했고, 100%가 아닌 부분은 반영되지 않습니다.`);
  }
  if (course.relative) {
    limits.push("상대평가입니다. 목표 점수는 절대 기준이라, 같은 점수라도 학점은 수강생 분포에 따라 달라질 수 있습니다.");
  }
  return limits;
}

async function requestStudyPlan(course) {
  const week = currentAcademicWeek(seoulToday()) || 9;
  try {
    const response = await fetch("http://127.0.0.1:3000/api/study-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: course.name,
        targetGrade: course.targetGrade,
        grading: course.grading || {},
        scores: course.scores || {},
        relative: Boolean(course.relative),
        reflection: course.reflection || "",
        fromWeek: week,
      }),
    });
    const body = await response.json();
    ui.planPending = false;
    if (!response.ok || !body.ok) {
      ui.message = body.message || "기말 계획을 만들지 못했습니다.";
      render();
      return;
    }
    course.studyPlan = { priorities: body.priorities, weeks: body.weeks };
    saveState();
    ui.message = "";
    render();
  } catch {
    ui.planPending = false;
    ui.message = "기말 계획 서버에 연결하지 못했습니다. 학기 플래너 개발 서버가 켜져 있는지 확인해 주세요.";
    render();
  }
}

function minimumScore(pointsNeeded, weight) {
  return Math.ceil((pointsNeeded * 100) / weight - 1e-9);
}

function readScore(value) {
  if (!String(value).trim()) return { ok: true, score: null };
  const score = Number(value);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return { ok: false, score: null };
  }
  return { ok: true, score };
}

function parseCourse(input) {
  const name = input.name.trim();
  const room = input.room.trim();
  const syllabus = input.syllabus.trim();
  const startTime = input.startTime.slice(0, 5);
  const endTime = input.endTime.slice(0, 5);
  const days = [...new Set(input.days)].filter((day) => DAYS.some((item) => item.value === day)).sort((a, b) => a - b);
  if (!name) return { ok: false, message: "과목명을 입력해 주세요." };
  if (name.length > 40) return { ok: false, message: "과목명은 40자 이하로 입력해 주세요." };
  if (days.length === 0) return { ok: false, message: "요일을 하나 이상 선택해 주세요." };
  if (!CLOCK_RE.test(startTime)) return { ok: false, message: "시작 시간을 입력해 주세요." };
  if (!CLOCK_RE.test(endTime)) return { ok: false, message: "종료 시간을 입력해 주세요." };
  if (toMinutes(startTime) >= toMinutes(endTime)) {
    return { ok: false, message: "종료 시간은 시작 시간보다 뒤여야 합니다." };
  }
  if (room.length > 40) return { ok: false, message: "강의실은 40자 이하로 입력해 주세요." };
  if (!GRADES.includes(input.targetGrade)) return { ok: false, message: "목표 학점을 선택해 주세요." };
  if (syllabus.length > 8000) return { ok: false, message: "강의계획서는 8000자 이하로 입력해 주세요." };
  return { ok: true, data: { name, days, startTime, endTime, room, targetGrade: input.targetGrade, syllabus } };
}

function placeDayBlocks(courses) {
  const sorted = courses
    .filter((course) => Number.isFinite(toMinutes(course.startTime)) && Number.isFinite(toMinutes(course.endTime)))
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || toMinutes(a.endTime) - toMinutes(b.endTime));
  const columnById = new Map();
  const active = [];
  for (const course of sorted) {
    const start = toMinutes(course.startTime);
    const end = toMinutes(course.endTime);
    for (let index = active.length - 1; index >= 0; index -= 1) {
      if (active[index].end <= start) active.splice(index, 1);
    }
    const used = new Set(active.map((item) => item.column));
    let column = 0;
    while (used.has(column)) column += 1;
    columnById.set(course.id, column);
    active.push({ end, column });
  }
  return sorted.map((course) => ({
    course,
    column: columnById.get(course.id) ?? 0,
    columnCount: clusterColumnCount(course, sorted, columnById),
  }));
}

function overlaps(a, b) {
  return toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime);
}

function clusterColumnCount(course, courses, columnById) {
  const seen = new Set();
  const queue = [course.id];
  let count = 1;
  while (queue.length > 0) {
    const id = queue.pop();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    count = Math.max(count, (columnById.get(id) ?? 0) + 1);
    const current = courses.find((item) => item.id === id);
    if (!current) continue;
    for (const other of courses) {
      if (!seen.has(other.id) && overlaps(current, other)) queue.push(other.id);
    }
  }
  return count;
}

function meetingsOf(course) {
  if (Array.isArray(course.meetings) && course.meetings.length) return course.meetings;
  return (course.days || []).map((day) => ({
    day,
    startTime: course.startTime,
    endTime: course.endTime,
    room: course.room,
  }));
}

function gridBounds(courses) {
  let start = 9 * 60;
  let end = 18 * 60;
  for (const course of courses) {
    for (const meeting of meetingsOf(course)) {
      const courseStart = toMinutes(meeting.startTime);
      const courseEnd = toMinutes(meeting.endTime);
      if (!Number.isFinite(courseStart) || !Number.isFinite(courseEnd)) continue;
      start = Math.min(start, courseStart);
      end = Math.max(end, courseEnd);
    }
  }
  start = Math.floor(start / 60) * 60;
  end = Math.ceil(end / 60) * 60;
  if (end <= start) end = start + 60;
  return { start, end };
}

function parseRoute() {
  const parts = (location.hash.replace(/^#/, "") || "/").split("/").filter(Boolean);
  if (parts[0] === "timetable" && parts[1] === "add") return { name: "timetable", adding: true };
  if (parts[0] === "timetable") return { name: "timetable" };
  if (parts[0] === "plan") return { name: "plan" };
  if (parts[0] === "review") return { name: "review" };
  if (parts[0] === "calendar") return { name: "calendar" };
  if (parts[0] === "campus") return { name: "campus" };
  if (parts[0] === "notices") return { name: "notices" };
  if (parts[0] === "course" && parts[1]) return { name: "course", id: decodeURIComponent(parts[1]) };
  return { name: "today" };
}

function routeTitle(route) {
  if (route.name === "today") return "오늘";
  if (route.name === "plan") return "계획표";
  if (route.name === "review") return "성취";
  if (route.name === "calendar") return "달력";
  if (route.name === "campus") return "학교생활";
  if (route.name === "notices") return "학사 공지";
  if (route.name === "course") return "강의계획서";
  if (route.adding) return "과목 추가";
  return "시간표";
}

function routeEyebrow(route) {
  if (route.name === "today") {
    return state.settings ? `${state.settings.year}-${state.settings.term}학기` : "학기";
  }
  if (route.name === "plan") return "이번 주";
  if (route.name === "review") return "학습";
  if (route.name === "calendar") return "일정";
  if (route.name === "campus" || route.name === "notices") return "학교";
  if (route.name === "course") return "과목";
  return "수업";
}

function isTabActive(route, href) {
  if (href === "#/") return route.name === "today";
  if (href === "#/timetable") return route.name === "timetable" || route.name === "course";
  if (href === "#/plan") return route.name === "plan";
  if (href === "#/review") return route.name === "review";
  if (href === "#/calendar") return route.name === "calendar";
  return route.name === "campus" || route.name === "notices";
}

const TABS = [
  { href: "#/", label: "오늘", icon: "today" },
  { href: "#/timetable", label: "시간표", icon: "timetable" },
  { href: "#/plan", label: "계획표", icon: "plan" },
  { href: "#/review", label: "성취", icon: "review" },
  { href: "#/calendar", label: "달력", icon: "calendar" },
  { href: "#/campus", label: "학교생활", icon: "campus" },
];

function icon(name) {
  const props = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  if (name === "today") return `<svg ${props}><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/></svg>`;
  if (name === "timetable") return `<svg ${props}><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l2.5 1.5"/></svg>`;
  if (name === "plan") return `<svg ${props}><path d="M9 7h9M9 12h9M9 17h6M5 7h.01M5 12h.01M5 17h.01"/></svg>`;
  if (name === "review") return `<svg ${props}><path d="M5 19V10M12 19V5M19 19v-7"/></svg>`;
  if (name === "calendar") return `<svg ${props}><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3.5v3M16 3.5v3M4 10h16"/></svg>`;
  return `<svg ${props}><path d="M4 19.5V6.8A1.8 1.8 0 0 1 5.8 5H19M8 5v14.5M8 5h10.2A1.8 1.8 0 0 1 20 6.8V19.5M11.5 9.5H16M11.5 13H16"/></svg>`;
}

function star() {
  return '<svg class="star" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M6 1.2 7.3 4.4l3.5.3-2.7 2.2.8 3.4L6 8.6 3.1 10.3l.8-3.4L1.2 4.7l3.5-.3z"/></svg>';
}

function captureFocus() {
  const el = document.activeElement;
  if (!el || !el.id || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return null;
  return { id: el.id, start: el.selectionStart, end: el.selectionEnd };
}

function restoreFocus(focus) {
  if (!focus) return;
  const next = document.getElementById(focus.id);
  if (!next) return;
  next.focus();
  if (typeof focus.start === "number" && next.setSelectionRange) {
    next.setSelectionRange(focus.start, focus.end);
  }
}

function rememberPanels() {
  document.querySelectorAll("details[data-panel]").forEach((node) => {
    ui.openPanels[node.dataset.panel] = node.open;
  });
}

function foldHtml(name, title, body) {
  if (!body) return "";
  return `<details class="card fold" data-panel="${name}" ${ui.openPanels[name] ? "open" : ""}><summary>${title}</summary><div class="stack fold-body">${body}</div></details>`;
}

function render() {
  rememberPanels();
  const route = parseRoute();
  const focus = captureFocus();
  document.title = `${routeTitle(route)} · 대학생활 플래너`;
  document.getElementById("title").textContent = routeTitle(route);
  document.getElementById("eyebrow").textContent = routeEyebrow(route);
  document.body.dataset.bg = homePrefs().background;
  view.innerHTML = viewHtml(route);
  document.querySelectorAll("[data-nav]").forEach((button) => {
    const active = isTabActive(route, button.dataset.nav);
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  const openCount = visibleTasks().filter((task) => !task.completed).length;
  const badge = document.getElementById("badge-plan");
  badge.hidden = openCount === 0;
  badge.textContent = String(openCount);
  const profileName = state.profile && state.profile.name ? state.profile.name : "학생";
  document.getElementById("profile-name").textContent = profileName;
  document.getElementById("avatar").textContent = profileName.slice(0, 1);
  const semester = document.getElementById("profile-semester");
  semester.textContent = state.settings
    ? `${state.settings.year}년 ${state.settings.term}학기`
    : "학기를 정해 주세요";
  const addMenu = document.getElementById("add-menu");
  if (addMenu) addMenu.hidden = route.name !== "today";
  restoreFocus(focus);
  if (ui.focusTodo) {
    ui.focusTodo = false;
    document.getElementById("today-todo")?.focus();
  }
}

function navLinks(route, withIcon) {
  return TABS.map((tab) => {
    const active = isTabActive(route, tab.href);
    return `<li><a class="${withIcon ? "tab-link" : "nav-link"}${active ? " is-active" : ""}" href="${tab.href}"${active ? ' aria-current="page"' : ""}>${withIcon ? icon(tab.icon) : ""}${esc(tab.label)}</a></li>`;
  }).join("");
}

function viewHtml(route) {
  if (route.name === "today") return todayHtml();
  if (route.name === "plan") return planHtml();
  if (route.name === "review") return reviewHtml();
  if (route.name === "calendar") return calendarHtml();
  if (route.name === "campus") return campusHtml();
  if (route.name === "notices") return noticesHtml();
  if (route.name === "course") return courseHtml(route.id);
  return timetableHtml();
}

function messageHtml() {
  return ui.message ? `<p class="alert" role="alert">${esc(ui.message)}</p>` : "";
}

function seoulHour(now = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now));
}

function greeting(hour) {
  if (hour < 5) return "아직 늦은 밤이에요";
  if (hour < 12) return "좋은 아침이에요";
  if (hour < 18) return "좋은 오후예요";
  if (hour < 22) return "좋은 저녁이에요";
  return "오늘도 수고했어요";
}

function formatWeekdayDate(iso) {
  const date = parseISODate(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}`;
}

function ddayText(diff) {
  if (diff === 0) return "D-Day";
  return diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
}

function meetingsOnDate(iso) {
  const day = parseISODate(iso).getDay();
  const items = [];
  for (const course of state.courses) {
    for (const meeting of meetingsOf(course)) {
      if (meeting.day === day) items.push({ course, meeting });
    }
  }
  items.sort((a, b) => toMinutes(a.meeting.startTime) - toMinutes(b.meeting.startTime) || a.course.name.localeCompare(b.course.name, "ko"));
  return items;
}

function openTypedTasks(type, today) {
  return visibleTasks()
    .filter((task) => !task.completed && task.taskType === type && task.dueDate && task.dueDate >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || courseName(a.courseId).localeCompare(courseName(b.courseId), "ko"));
}

const HOME_BLOCKS = [
  { id: "stats", label: "한눈에 보기" },
  { id: "goal", label: "이번 주 목표" },
  { id: "tomorrow", label: "내일 수업" },
  { id: "ahead", label: "앞으로 7일" },
  { id: "todo", label: "할 일" },
  { id: "deadline", label: "마감 임박" },
  { id: "exam", label: "시험" },
];

const BACKGROUNDS = [
  { id: "warm", label: "따뜻한 베이지", color: "#efe8dc" },
  { id: "paper", label: "종이", color: "#f4efe4" },
  { id: "sage", label: "세이지", color: "#e5eee7" },
  { id: "sky", label: "하늘", color: "#e6eef6" },
  { id: "blush", label: "복숭아", color: "#f8ebe6" },
];

function normalizeHome(home) {
  if (!home || typeof home !== "object") return null;
  const known = HOME_BLOCKS.map((block) => block.id);
  const order = Array.isArray(home.order) ? home.order.filter((id) => known.includes(id)) : [];
  const hidden = Array.isArray(home.hidden) ? home.hidden.filter((id) => known.includes(id)) : [];
  const background = BACKGROUNDS.some((item) => item.id === home.background) ? home.background : "warm";
  return {
    order: [...order, ...known.filter((id) => !order.includes(id))],
    hidden,
    background,
  };
}

function homePrefs() {
  return normalizeHome(state.home) || {
    order: HOME_BLOCKS.map((block) => block.id),
    hidden: [],
    background: "warm",
  };
}

function homeIsClassic(prefs) {
  return prefs.hidden.length === 0
    && prefs.order.join() === HOME_BLOCKS.map((block) => block.id).join();
}

function ensureHome() {
  state.home = homePrefs();
}

function todayHtml() {
  const today = seoulToday();
  const prefs = homePrefs();
  const blocks = todayBlockHtml(today);
  const sample = state.courses.some((course) => course.name === "수질공학실험");
  const hint = sample && !state.hintDismissed
    ? `<section class="hint"><p>예시로 채워 둔 한 학기 일정이에요. 그대로 고쳐서 써도 되고, 비운 뒤 내 시간표부터 적어도 돼요.</p><div class="hint-actions"><button type="button" class="btn hint-ok" data-action="dismiss-hint">알겠어요</button><button type="button" class="btn" data-action="clear-all">비우고 시작</button></div></section>`
    : "";
  const visible = prefs.order.filter((id) => !prefs.hidden.includes(id) && blocks[id]);
  const body = homeIsClassic(prefs)
    ? classicTodayHtml(today, blocks)
    : `<div class="today-flow">${visible.map((id) => blocks[id]).join("") || '<p class="small muted">표시할 블록을 화면 구성에서 골라 주세요.</p>'}</div>`;
  return `
    ${messageHtml()}
    ${hint}
    ${homeEditorHtml(prefs)}
    ${todayHeroHtml(today)}
    ${body}
  `;
}

function todayBlockHtml(today) {
  const tomorrow = addDaysIso(today, 1);
  const assignments = openTypedTasks("과제", today);
  const exams = openTypedTasks("시험", today);
  const dueSoon = assignments.filter((task) => diffDays(today, task.dueDate) <= 7);
  return {
    stats: `<section class="stats"><a class="stat" href="#/plan"><b>${overdueStudy(today).length}</b><span>밀린 공부</span></a><article class="stat"><b>${assignments.length}</b><span>남은 과제</span></article><article class="stat"><b>${exams.length}</b><span>다가오는 시험</span></article></section>`,
    goal: goalPanel(today),
    tomorrow: tomorrowPanel(tomorrow, meetingsOnDate(tomorrow)),
    ahead: aheadPanel(today),
    todo: todoPanel(),
    deadline: deadlinePanel(today, dueSoon),
    exam: examPanel(today, exams),
  };
}

function todayHeroHtml(today) {
  const tomorrowMeetings = meetingsOnDate(addDaysIso(today, 1));
  const assignments = openTypedTasks("과제", today);
  const exams = openTypedTasks("시험", today);
  const dueSoon = assignments.filter((task) => diffDays(today, task.dueDate) <= 7);
  const countdown = exams[0] || assignments[0] || null;
  const countdownDiff = countdown ? diffDays(today, countdown.dueDate) : null;
  const firstClass = tomorrowMeetings[0];
  const summary = [
    firstClass ? `내일 첫 수업 ${firstClass.meeting.startTime} ${firstClass.course.name}` : "내일은 수업이 없어요",
    `7일 안 마감 ${dueSoon.length}개`,
    countdown ? `${courseName(countdown.courseId)} ${ddayText(countdownDiff)}` : "",
  ].filter(Boolean).join(" · ");
  const date = parseISODate(today);
  const dday = countdown
    ? `<aside class="dday"><div><p class="small">${esc(courseName(countdown.courseId))}</p><p class="muted small">${esc(countdown.taskType)} · ${esc(formatWeekdayDate(countdown.dueDate))}</p></div><strong>${esc(ddayText(countdownDiff))}</strong></aside>`
    : `<aside class="dday"><div><p class="small">다가오는 마감</p><p class="muted small">시험이나 과제를 적으면 여기에 나와요.</p></div></aside>`;
  return `<section class="hero"><div class="hero-main"><p class="hero-day">${date.getDate()}</p><div><p class="muted small">${date.getFullYear()}년 ${date.getMonth() + 1}월 · ${WEEKDAYS[date.getDay()]}</p><h2 class="greet">${greeting(seoulHour())}</h2><p class="muted small">${esc(summary)}</p></div></div>${dday}</section>`;
}

function classicTodayHtml(today, blocks) {
  return `
    ${blocks.stats}
    ${blocks.goal}
    <section class="today-grid">
      <div class="today-stack">${blocks.tomorrow}${blocks.ahead}${blocks.todo}</div>
      <div class="today-stack">${blocks.deadline}${blocks.exam}</div>
    </section>
  `;
}

function homeEditorHtml(prefs) {
  const rows = prefs.order.map((id, index) => {
    const block = HOME_BLOCKS.find((item) => item.id === id);
    const shown = !prefs.hidden.includes(id);
    return `<li class="home-row"><label class="goal-check"><input type="checkbox" data-action="toggle-home-block" data-id="${esc(id)}" ${shown ? "checked" : ""} /><span>${esc(block.label)}</span></label><span class="actions"><button type="button" class="btn" data-action="move-home-block" data-id="${esc(id)}" data-dir="up" ${index === 0 ? "disabled" : ""}>위로</button><button type="button" class="btn" data-action="move-home-block" data-id="${esc(id)}" data-dir="down" ${index === prefs.order.length - 1 ? "disabled" : ""}>아래로</button></span></li>`;
  }).join("");
  const colors = BACKGROUNDS.map((item) => `<button type="button" class="bg-choice${prefs.background === item.id ? " is-on" : ""}" data-action="set-background" data-bg="${esc(item.id)}" aria-pressed="${prefs.background === item.id}"><span class="bg-dot" style="background:${item.color}"></span>${esc(item.label)}</button>`).join("");
  return `<details class="card fold" data-panel="home" ${ui.openPanels.home ? "open" : ""}><summary>화면 구성</summary><div class="stack fold-body"><p class="small muted">날짜와 인사는 위에 둡니다. 아래 블록은 켜고 끄거나 순서를 바꿀 수 있고, 배경은 이 브라우저에 저장됩니다.</p><div class="bg-choices">${colors}</div><ul class="home-list">${rows}</ul><button type="button" class="btn" data-action="reset-home">기본 배치로</button></div></details>`;
}

function currentAcademicWeek(today) {
  if (!state.settings || !state.settings.startDate) return null;
  const week = academicWeek(state.settings.startDate, today);
  if (week < 1 || week > SEMESTER_WEEKS) return null;
  return week;
}

function goalKey(today = seoulToday()) {
  const week = currentAcademicWeek(today);
  if (week) return `${state.settings.year}-${state.settings.term}-${week}`;
  return `cal-${formatISODate(mondayOnOrBefore(today))}`;
}

function goalLabel(today = seoulToday()) {
  const week = currentAcademicWeek(today);
  if (week) {
    const range = weekRange(state.settings.startDate, week);
    return `${week}주차 (${formatMonthDay(range.start)}~${formatMonthDay(range.end)})`;
  }
  const start = formatISODate(mondayOnOrBefore(today));
  return `${formatMonthDay(start)}~${formatMonthDay(addDaysIso(start, 6))}`;
}

function shortWeekday(iso) {
  return ["일", "월", "화", "수", "목", "금", "토"][parseISODate(iso).getDay()];
}

function tasksDueOn(iso) {
  return visibleTasks().filter((task) => !task.completed && task.dueDate === iso).sort(compareTasks);
}

function readGoal(key) {
  const value = state.goals ? state.goals[key] : null;
  if (typeof value === "string") return { text: value, achieved: false };
  if (value && typeof value === "object") return { text: String(value.text || ""), achieved: Boolean(value.achieved) };
  return { text: "", achieved: false };
}

function storeGoal(key, text, achieved) {
  state.goals = state.goals || {};
  const trimmed = String(text || "").trim();
  if (!trimmed) {
    delete state.goals[key];
    return;
  }
  state.goals[key] = achieved ? { text: trimmed, achieved: true } : trimmed;
}

function goalPanel(today) {
  const key = goalKey(today);
  const goal = readGoal(key);
  return `<section class="panel goal-card"><div class="panel-head"><div><h2>이번 주 목표</h2><p class="tiny muted">${esc(goalLabel(today))}</p></div><a href="#/review">성취 확인</a></div><form class="goal-form" data-action="save-goal"><input class="input" id="week-goal" name="goal" maxlength="40" placeholder="예: 기말 범위 절반 정리" value="${esc(goal.text)}" /><button class="btn-dark" type="submit">저장</button></form><label class="goal-check"><input type="checkbox" data-action="toggle-goal" data-key="${esc(key)}" ${goal.achieved ? "checked" : ""} ${goal.text ? "" : "disabled"} /><span>이번 주 목표를 달성했습니다</span></label>${goal.text ? "" : '<p class="tiny muted">목표를 저장한 뒤 달성 여부를 표시할 수 있습니다.</p>'}</section>`;
}

function ratePercent(done, total) {
  if (!total) return null;
  return Math.round((done / total) * 100);
}

function tasksForAcademicWeek(week) {
  const range = weekRange(state.settings.startDate, week);
  return visibleTasks().filter((task) => {
    if (task.week === week) return true;
    return task.week == null && task.dueDate >= range.start && task.dueDate <= range.end;
  });
}

function progressTrack(percent, label, color) {
  const width = percent == null ? 0 : percent;
  const style = color ? `width:${width}%;background:${color}` : `width:${width}%`;
  return `<div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${width}" aria-label="${esc(label)}"><div class="progress-bar" style="${style}"></div></div>`;
}

function weekRatesHtml(today) {
  if (!state.settings) {
    return `<section class="card stack"><h2>주차별 계획 달성률</h2><p class="small muted">학기를 저장하면 1주차부터 16주차 달성률이 나옵니다.</p><a class="btn" href="#/plan">학기 설정</a></section>`;
  }
  const current = currentAcademicWeek(today);
  let pastDone = 0;
  let pastTotal = 0;
  const rows = [];
  for (let week = 1; week <= SEMESTER_WEEKS; week += 1) {
    const tasks = tasksForAcademicWeek(week);
    const done = tasks.filter((task) => task.completed).length;
    if (current && week < current) {
      pastDone += done;
      pastTotal += tasks.length;
    }
    const range = weekRange(state.settings.startDate, week);
    const percent = ratePercent(done, tasks.length);
    if (!tasks.length && week !== current) continue;
    const mark = week === current ? "이번 주" : current && week < current ? "지난 주차" : "예정";
    rows.push(`
      <li class="review-row${week === current ? " is-current" : ""}">
        <div class="review-top">
          <span class="small">${week}주차 · ${formatMonthDay(range.start)}~${formatMonthDay(range.end)} · ${mark}</span>
          <strong>${percent == null ? "계획 없음" : `${percent}%`}</strong>
        </div>
        ${percent == null ? "" : progressTrack(percent, `${week}주차 달성률`)}
        <p class="tiny muted">${tasks.length ? `완료 ${done} / 계획 ${tasks.length}` : "이 주에 넣은 할 일이 없습니다."}</p>
      </li>`);
  }
  const pastPercent = ratePercent(pastDone, pastTotal);
  const summary = !current
    ? "오늘은 1주차 전입니다."
    : current === 1
      ? "이번 주가 1주차입니다."
      : pastTotal
        ? `지난 주차 합계 완료 ${pastDone} / 계획 ${pastTotal} · ${pastPercent}%`
        : "지난 주차에 넣은 할 일이 없습니다.";
  return `<section class="card stack"><h2>주차별 계획 달성률</h2><p class="small">${esc(summary)}</p>${rows.length ? `<ul class="review-list">${rows.join("")}</ul>` : '<p class="small muted">계획이 있는 주가 없습니다.</p>'}</section>`;
}

function courseProgressHtml() {
  const tasks = visibleTasks();
  const courses = state.courses.filter((course) => !course.breakOnly || tasks.some((task) => task.courseId === course.id));
  if (!courses.length) {
    return `<section class="card stack"><h2>과목별 학습 진행 상황</h2><p class="small muted">과목을 추가하면 완료한 할 일 비율이 나옵니다.</p></section>`;
  }
  const rows = courses.map((course) => {
    const mine = tasks.filter((task) => task.courseId === course.id);
    const done = mine.filter((task) => task.completed).length;
    const percent = ratePercent(done, mine.length);
    return `
      <li class="review-row">
        <div class="review-top">
          <span class="small">${esc(course.name)}</span>
          <strong>${percent == null ? "할 일 없음" : `${percent}%`}</strong>
        </div>
        ${percent == null ? "" : progressTrack(percent, `${course.name} 진행`, tone(course.id).dot)}
        <p class="tiny muted">${mine.length ? `완료 ${done} / 전체 ${mine.length}` : "이 과목에 넣은 할 일이 없습니다."}</p>
      </li>`;
  }).join("");
  return `<section class="card stack"><h2>과목별 학습 진행 상황</h2><p class="small muted">완료 체크한 할 일을 과목별로 모았습니다.</p><ul class="review-list">${rows}</ul></section>`;
}

function goalStatusHtml(today) {
  const rows = [];
  if (state.settings) {
    const current = currentAcademicWeek(today);
    for (let week = 1; week <= SEMESTER_WEEKS; week += 1) {
      const key = `${state.settings.year}-${state.settings.term}-${week}`;
      const goal = readGoal(key);
      if (!goal.text && week !== current) continue;
      const range = weekRange(state.settings.startDate, week);
      rows.push({ key, label: `${week}주차 (${formatMonthDay(range.start)}~${formatMonthDay(range.end)})`, goal, current: week === current });
    }
    if (!current) {
      const key = goalKey(today);
      rows.push({ key, label: goalLabel(today), goal: readGoal(key), current: true });
    }
  } else {
    const key = goalKey(today);
    rows.push({ key, label: goalLabel(today), goal: readGoal(key), current: true });
  }
  const body = rows.map((row) => `
    <li class="review-row${row.current ? " is-current" : ""}">
      <div class="review-top"><span class="small">${esc(row.label)}</span><strong>${row.goal.achieved ? "달성" : row.goal.text ? "미달성" : "목표 없음"}</strong></div>
      <p class="small">${row.goal.text ? esc(row.goal.text) : "오늘 화면에서 이번 주 목표를 적을 수 있습니다."}</p>
      ${row.goal.text ? `<label class="goal-check"><input type="checkbox" data-action="toggle-goal" data-key="${esc(row.key)}" ${row.goal.achieved ? "checked" : ""} /><span>달성으로 표시</span></label>` : ""}
    </li>`).join("");
  return `<section class="card stack"><h2>주간 목표 달성 여부</h2><p class="small muted">목표를 적은 주만 모았습니다. 달성 표시는 직접 바꿉니다.</p><ul class="review-list">${body}</ul></section>`;
}

function lastWeekContext(today) {
  const current = currentAcademicWeek(today);
  if (state.settings && current && current > 1) {
    const week = current - 1;
    const range = weekRange(state.settings.startDate, week);
    return {
      label: `${week}주차 (${formatMonthDay(range.start)}~${formatMonthDay(range.end)})`,
      goalKey: `${state.settings.year}-${state.settings.term}-${week}`,
      tasks: tasksForAcademicWeek(week),
    };
  }
  if (state.settings && current === 1) return { empty: "이번 주가 1주차라 지난주 학기 계획이 없습니다." };
  const start = formatISODate(mondayOnOrBefore(addDaysIso(today, -7)));
  const end = addDaysIso(start, 6);
  return {
    label: `${formatMonthDay(start)}~${formatMonthDay(end)}`,
    goalKey: `cal-${start}`,
    tasks: visibleTasks().filter((task) => task.dueDate >= start && task.dueDate <= end),
  };
}

function lastWeekCompareHtml(today) {
  const last = lastWeekContext(today);
  if (last.empty) {
    return `<section class="card stack"><h2>지난주 계획과 실천</h2><p class="small muted">${esc(last.empty)}</p></section>`;
  }
  const done = last.tasks.filter((task) => task.completed).length;
  const percent = ratePercent(done, last.tasks.length);
  const goal = readGoal(last.goalKey);
  const goalLine = goal.text
    ? `지난주 목표 “${goal.text}” · ${goal.achieved ? "달성" : "미달성"}`
    : "지난주 목표를 적지 않았습니다.";
  const sorted = [...last.tasks].sort((a, b) =>
    courseName(a.courseId).localeCompare(courseName(b.courseId), "ko") || a.text.localeCompare(b.text, "ko"),
  );
  const lines = sorted.length
    ? `<ul class="review-list">${sorted.map((task) => `
        <li class="compare-line">
          <span class="small">${esc(courseName(task.courseId))} · ${esc(task.taskType)} · ${esc(task.text)}</span>
          <b>${task.completed ? "완료" : "미완료"}</b>
        </li>`).join("")}</ul>`
    : `<p class="small muted">지난주 마감으로 남아 있는 할 일이 없습니다.</p>`;
  const summary = last.tasks.length
    ? `${last.label} 계획 ${last.tasks.length}개 중 ${done}개 완료${percent == null ? "" : ` · ${percent}%`}`
    : `${last.label}에 넣은 계획이 없습니다.`;
  return `<section class="card stack"><h2>지난주 계획과 실천</h2><p class="small">${esc(summary)}</p><p class="small muted">${esc(goalLine)}</p><p class="tiny muted">실천은 그 주에 남아 있는 할 일의 완료 체크입니다.</p>${lines}</section>`;
}

function reviewHtml() {
  const today = seoulToday();
  return `${messageHtml()}<div class="stack">${weekRatesHtml(today)}${courseProgressHtml()}${goalStatusHtml(today)}${lastWeekCompareHtml(today)}</div>`;
}

function aheadPanel(today) {
  const days = Array.from({ length: 7 }, (_, index) => addDaysIso(today, index + 2));
  const rows = days.map((iso) => {
    const date = parseISODate(iso);
    const bits = [
      ...meetingsOnDate(iso).map(({ course, meeting }) => `${course.name} ${meeting.startTime}`),
      ...tasksDueOn(iso).map((task) => `${task.taskType} ${task.text}`),
    ];
    const body = bits.length ? bits.join(" · ") : "일정 없음";
    return `<li><button type="button" class="ahead-row" data-action="open-date" data-date="${iso}"><span class="ahead-date">${date.getMonth() + 1}/${date.getDate()} ${shortWeekday(iso)}</span><span class="ahead-body${bits.length ? "" : " muted"}">${esc(body)}</span></button></li>`;
  }).join("");
  return `<section class="panel"><div class="panel-head"><div><h2>앞으로 7일</h2><p class="tiny muted">모레부터 일주일의 수업과 마감</p></div><a href="#/calendar">달력</a></div><ul class="ahead-list">${rows}</ul></section>`;
}

function tomorrowPanel(tomorrow, meetings) {
  const date = parseISODate(tomorrow);
  const rows = meetings.length
    ? meetings.map(({ course, meeting }) => `
      <article class="class-row">
        <p class="class-time"><strong>${esc(meeting.startTime)}</strong><span>${esc(meeting.endTime)}</span></p>
        <div class="class-chip" style="${toneStyle(course.id)}">
          <strong>${esc(course.name)}</strong>
          <span>${esc(meeting.room || course.room || "강의실 없음")}</span>
        </div>
        <a class="class-edit" href="#/course/${encodeURIComponent(course.id)}">수정</a>
      </article>
    `).join("")
    : `<p class="empty-copy">내일은 수업이 없어요.</p>`;
  return `<section class="panel"><div class="panel-head"><h2>내일 수업 · ${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}</h2><a href="#/timetable">시간표</a></div><div class="class-list">${rows}</div></section>`;
}

function deadlinePanel(today, tasks) {
  const rows = tasks.length
    ? `<ul class="deadline-list">${tasks.map((task) => `<li><a href="#/course/${encodeURIComponent(task.courseId)}"><strong>${esc(courseName(task.courseId))}</strong><span>${esc(task.text)} · ${esc(ddayText(diffDays(today, task.dueDate)))}</span></a></li>`).join("")}</ul>`
    : `<div class="empty-soon"><p>남은 과제가 없어요</p><p class="small">마감이 있는 과제를 적어두면 여기서 D-day를 볼 수 있어요.</p><a class="btn-dark" href="#/plan">과제 추가</a></div>`;
  return `<section class="panel"><div class="panel-head"><h2>마감 임박</h2><a href="#/plan">전체 보기</a></div>${rows}</section>`;
}

function todoPanel() {
  const todos = state.todos || [];
  const items = todos.length
    ? `<ul class="todo-list">${todos.map((todo) => `<li><label class="todo-check"><input type="checkbox" data-action="toggle-todo" data-id="${esc(todo.id)}" ${todo.completed ? "checked" : ""} /><span class="${todo.completed ? "done" : ""}">${esc(todo.text)}</span></label><button type="button" class="text-btn" data-action="delete-todo" data-id="${esc(todo.id)}">삭제</button></li>`).join("")}</ul>`
    : `<p class="empty-copy">적힌 할 일이 없어요.</p>`;
  return `<section class="panel"><div class="panel-head"><h2>할 일</h2></div><form class="todo-add" data-action="add-todo"><input class="input" id="today-todo" name="text" maxlength="80" placeholder="할 일을 적고 Enter" /><button class="btn-dark" type="submit">추가</button></form>${items}</section>`;
}

function examPanel(today, exams) {
  const rows = exams.length
    ? `<ul class="exam-list">${exams.slice(0, 5).map((task) => `<li><a href="#/course/${encodeURIComponent(task.courseId)}"><strong>${esc(courseName(task.courseId))} · ${esc(ddayText(diffDays(today, task.dueDate)))}</strong><span>${esc(task.text)} · ${esc(formatWeekdayDate(task.dueDate))}</span></a></li>`).join("")}</ul>`
    : `<p class="empty-copy">다가오는 시험이 없어요.</p>`;
  return `<section class="panel"><div class="panel-head"><h2>시험</h2><a href="#/plan">전체 보기</a></div>${rows}</section>`;
}

function scheduledCourses() {
  return state.courses.filter((course) => !course.breakOnly);
}

function shotSrc() {
  return ui.timetableImage.startsWith("data:image/") ? ui.timetableImage : "";
}

function timetableHtml() {
  if (parseRoute().adding) return courseAddHtml();
  if (scheduledCourses().length === 0) return emptyTimetableHtml();
  return `
    ${messageHtml()}
    <div class="between timetable-head">
      <p class="small muted">블록을 누르면 과목을 수정할 수 있어요.</p>
      <a class="btn-primary" href="#/timetable/add">과목 추가</a>
    </div>
    ${weekGridHtml()}
  `;
}

function emptyTimetableHtml() {
  const image = shotSrc();
  return `
    ${messageHtml()}
    <section class="card stack">
      <h2>시간표 사진으로 시작</h2>
      <p class="small muted">에브리타임이나 수강 화면을 캡처해서 올리면, 그 사진을 보면서 과목을 적을 수 있어요.</p>
      <div class="shot-drop" data-drop="timetable" data-action="pick-timetable">
        ${image ? `<img class="shot-preview" src="${esc(image)}" alt="올린 시간표" />` : "<p class=\"small muted\">사진을 올리거나 여기로 끌어다 놓으세요.</p>"}
      </div>
      <div class="actions">
        <button class="btn-primary" type="button" data-action="pick-timetable">${image ? "다른 사진 올리기" : "시간표 사진 올리기"}</button>
        <a class="btn" href="#/timetable/add">과목 추가</a>
      </div>
      ${image ? '<button class="text-btn" type="button" data-action="clear-timetable-shot">사진 지우기</button>' : ""}
    </section>
  `;
}

function courseAddHtml() {
  const image = shotSrc();
  return `
    ${messageHtml()}
    <a class="small" href="#/timetable" style="font-weight:650">시간표로</a>
    <div class="add-layout${image ? " has-shot" : ""}">
      ${courseFormHtml(ui.draft || emptyDraft(), "시간표에 추가", "create-course")}
      ${image ? `<figure class="card shot-side"><img class="shot-preview" src="${esc(image)}" alt="올린 시간표" /><figcaption class="tiny muted">올린 시간표를 보면서 요일과 시간을 적어 주세요.</figcaption></figure>` : ""}
    </div>
  `;
}

function emptyDraft() {
  return { name: "", days: [], startTime: "09:00", endTime: "10:30", room: "", targetGrade: "A+", syllabus: "" };
}

function courseFormHtml(values, label, action) {
  return `
    <form class="card stack" data-action="${action}">
      <h2>과목 ${action === "create-course" ? "추가" : "수정"}</h2>
      <label class="field">과목명
        <input class="input" name="name" maxlength="40" placeholder="예: 자료구조" value="${esc(values.name)}" required />
      </label>
      <div class="field">요일
        <div class="days">
          ${DAYS.map((day) => `<button type="button" class="day-btn${values.days.includes(day.value) ? " is-on" : ""}" data-action="toggle-day" data-day="${day.value}" aria-pressed="${values.days.includes(day.value)}">${day.label}</button>`).join("")}
        </div>
      </div>
      <div class="pair">
        <label class="field">시작<input class="input" type="time" name="startTime" value="${esc(values.startTime)}" required /></label>
        <label class="field">종료<input class="input" type="time" name="endTime" value="${esc(values.endTime)}" required /></label>
      </div>
      <label class="field">강의실
        <input class="input" name="room" maxlength="40" placeholder="예: 공학관 301" value="${esc(values.room)}" />
      </label>
      <label class="field">목표 학점
        <select class="select" name="targetGrade">${GRADES.map((grade) => `<option${grade === values.targetGrade ? " selected" : ""}>${grade}</option>`).join("")}</select>
      </label>
      <label class="field">강의계획서
        <textarea class="textarea" name="syllabus" maxlength="8000" placeholder="수업 목표, 주차별 내용, 평가 방법을 적어 주세요.">${esc(values.syllabus)}</textarea>
      </label>
      <div class="actions">
        <button class="btn-primary" type="submit">${esc(label)}</button>
        ${action === "update-course" ? '<button class="btn" type="button" data-action="cancel-edit">취소</button>' : ""}
      </div>
    </form>
  `;
}

function weekGridHtml() {
  const bounds = gridBounds(state.courses);
  const hours = [];
  for (let minute = bounds.start; minute < bounds.end; minute += 60) hours.push(minute);
  const height = hours.length * HOUR_HEIGHT;
  const columns = DAYS.map((day) => {
    const slices = [];
    for (const course of state.courses) {
      for (const meeting of meetingsOf(course)) {
        if (meeting.day !== day.value) continue;
        slices.push({
          ...course,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          room: meeting.room || course.room,
        });
      }
    }
    const blocks = placeDayBlocks(slices);
    return `<div class="day-col" style="height:${height}px">
      ${hours.map((_, index) => `<div class="hour-line" style="top:${index * HOUR_HEIGHT}px"></div><div class="half-line" style="top:${index * HOUR_HEIGHT + HOUR_HEIGHT / 2}px"></div>`).join("")}
      ${blocks.map((block) => blockHtml(block, bounds, day.value)).join("")}
    </div>`;
  }).join("");
  return `
    <section aria-label="주간 시간표">
      <div class="grid-scroll">
        <div class="week-grid">
          <div class="week-head"><div></div>${DAYS.map((day) => `<div>${day.label}</div>`).join("")}</div>
          <div class="week-body">
            <div class="hour-col" style="height:${height}px">
              ${hours.map((minute, index) => `<span class="hour-label" style="top:${index * HOUR_HEIGHT + 4}px">${formatMinutes(minute)}</span>`).join("")}
            </div>
            ${columns}
          </div>
        </div>
      </div>
    </section>
  `;
}

function blockHtml(block, bounds, day) {
  const start = toMinutes(block.course.startTime);
  const end = toMinutes(block.course.endTime);
  const top = ((start - bounds.start) / 60) * HOUR_HEIGHT + 2;
  const height = Math.max(((end - start) / 60) * HOUR_HEIGHT - 4, 22);
  return `<a class="block" href="#/course/${encodeURIComponent(block.course.id)}" style="top:${top}px;height:${height}px;left:calc(${block.column} * (100% / ${block.columnCount}) + 3px);width:calc(100% / ${block.columnCount} - 6px);${toneStyle(block.course.id)}" aria-label="${esc(block.course.name)}, ${dayLabel(day)} ${esc(block.course.startTime)}부터 ${esc(block.course.endTime)}">
    <strong>${esc(block.course.name)}</strong>
    ${height >= 40 ? `<span>${esc(block.course.startTime)}–${esc(block.course.endTime)}</span>` : ""}
    ${height >= 56 && block.course.room ? `<span>${esc(block.course.room)}</span>` : ""}
  </a>`;
}

function courseHtml(id) {
  const course = courseById(id);
  if (!course) {
    return `<p class="small">이 과목을 찾을 수 없습니다.</p><a class="btn" href="#/">시간표로</a>`;
  }
  if (ui.editing) {
    return `${messageHtml()}${courseFormHtml(ui.draft || course, "수정 내용 저장", "update-course")}`;
  }
  const schedule = meetingsOf(course)
    .map((meeting) => `${dayLabel(meeting.day)} ${meeting.startTime}–${meeting.endTime}${meeting.room ? ` ${meeting.room}` : ""}`)
    .join(" · ");
  return `
    ${messageHtml()}
    <a class="small" href="#/" style="font-weight:650">시간표로</a>
    <section class="card stack">
      <div class="between">
        <div>
          <h2>${esc(course.name)}</h2>
          <p class="small muted">${esc(schedule)}</p>
        </div>
        <div class="actions">
          <button class="btn" type="button" data-action="start-edit">수정</button>
          <button class="btn" type="button" data-action="ask-delete">삭제</button>
        </div>
      </div>
      ${ui.confirmingDelete ? `<div class="actions"><p class="small">이 과목과 할 일을 삭제할까요?</p><button class="btn-primary" type="button" data-action="confirm-delete">삭제</button><button class="btn" type="button" data-action="cancel-delete">취소</button></div>` : ""}
      <p class="small" style="font-weight:650">강의계획서</p>
      <p class="small pre">${course.syllabus ? esc(course.syllabus) : "아직 강의계획서가 없습니다."}</p>
      ${course.breakOnly ? "" : syllabusDraftHtml(course)}
    </section>
    ${gradingHtml(course)}
    ${studyPlanHtml(course)}
    ${tasksHtml(course)}
  `;
}

function gradingHtml(course) {
  const items = Object.entries(course.grading || {});
  const advice = adviseGrade(course);
  const limits = gradeLimits(course);
  const sum = items.reduce((total, [, weight]) => total + weight, 0);
  return `
    <section class="card stack">
      <h2>목표 학점 계산</h2>
      <form class="pair" data-action="add-grading">
        <label class="field">항목<input class="input" name="item" placeholder="예: 기말고사" required /></label>
        <label class="field">비율 %<input class="input" name="weight" inputmode="numeric" placeholder="40" required /></label>
        <button class="btn-primary" type="submit">비율 추가</button>
      </form>
      ${items.length === 0 ? '<p class="small muted">성적 비율을 추가하면 필요한 점수를 계산합니다.</p>' : ""}
      ${items.map(([name, weight]) => `
        <div class="between">
          <label class="field" style="flex:1">${esc(name)} <span class="muted">${weight}%</span>
            <input class="input" data-score="${esc(name)}" value="${course.scores?.[name] ?? ""}" inputmode="decimal" placeholder="현재 점수" />
          </label>
          <button class="btn" type="button" data-action="delete-grading" data-name="${esc(name)}">삭제</button>
        </div>`).join("")}
      ${items.length ? `<p class="tiny muted">비율 합계 ${sum}%</p>` : ""}
      <label class="field">목표 학점
        <select id="target-grade" class="select select-narrow" data-action="target-grade">${GRADES.map((grade) => `<option${grade === course.targetGrade ? " selected" : ""}>${grade}</option>`).join("")}</select>
      </label>
      <label class="task">
        <input type="checkbox" data-action="toggle-relative" ${course.relative ? "checked" : ""} />
        <span class="small">상대평가</span>
      </label>
      ${advice.message ? `<p id="grade-advice" class="status" role="status">${esc(advice.message)}</p>` : '<p id="grade-advice" class="status" role="status" hidden></p>'}
      ${limits.map((text) => `<p class="alert">${esc(text)}</p>`).join("")}
      <details>
        <summary>학점 기준표</summary>
        <form data-action="save-scale">
          <div class="scale-grid">
            ${GRADES.map((grade) => `<label class="field">${grade}<input class="input" name="${grade}" inputmode="numeric" value="${(state.settings ? state.gradeScale : DEFAULT_SCALE)[grade]}" /></label>`).join("")}
          </div>
          <button class="btn" type="submit" style="margin-top:12px" ${state.settings ? "" : "disabled"}>기준표 저장</button>
          ${state.settings ? "" : '<p class="tiny muted" style="margin-top:8px">기준표를 저장하려면 계획표에서 학기를 먼저 저장해 주세요. 계산은 기본 기준표로 됩니다.</p>'}
        </form>
      </details>
    </section>
  `;
}

function studyPlanHtml(course) {
  const plan = course.studyPlan;
  const weeks = plan && Array.isArray(plan.weeks) ? plan.weeks : [];
  const priorities = plan && Array.isArray(plan.priorities) ? plan.priorities : [];
  return `
    <section class="card stack">
      <h2>기말까지의 계획</h2>
      <p class="small muted">필요한 점수는 위 공식으로 계산합니다. 우선순위와 주간 계획은 중간 점수와 회고를 보고 제안합니다.</p>
      <label class="field">회고
        <textarea class="textarea" id="course-reflection" maxlength="800" placeholder="중간고사에서 막힌 점과 남은 기간에 바꾸고 싶은 점을 적어 주세요.">${esc(course.reflection || "")}</textarea>
      </label>
      <button class="btn-primary" type="button" data-action="ask-plan" ${ui.planPending ? "disabled" : ""}>${ui.planPending ? "만드는 중" : "기말 계획 제안"}</button>
      ${priorities.length ? `<div class="stack-sm"><p class="small" style="font-weight:650">우선순위</p><ul class="plain-list stack-sm">${priorities.map((item) => `<li class="small">${esc(item)}</li>`).join("")}</ul></div>` : ""}
      ${weeks.length ? `<div class="stack-sm"><p class="small" style="font-weight:650">주간 공부 계획</p><ul class="plain-list stack-sm">${weeks.map((item) => `<li class="small"><strong>${esc(item.week)}주차</strong> ${esc(item.focus)}</li>`).join("")}</ul></div>` : ""}
    </section>
  `;
}

function tasksHtml(course) {
  const tasks = state.tasks.filter((task) => task.courseId === course.id && !task.archived).sort((a, b) => (a.week || 99) - (b.week || 99));
  return `
    <section class="card stack">
      <h2>할 일</h2>
      <form class="stack" data-action="add-task">
        <div class="pair">
          <label class="field">주차<input class="input" name="week" inputmode="numeric" min="1" max="16" value="1" required /></label>
          <label class="field">종류
            <select class="select" name="taskType">${TASK_TYPES.map((type) => `<option>${type}</option>`).join("")}</select>
          </label>
        </div>
        <label class="field">내용<input class="input" name="text" maxlength="200" placeholder="예: 3장 연습문제" required /></label>
        <button class="btn-primary" type="submit">할 일 추가</button>
      </form>
      ${tasks.length === 0 ? '<p class="small muted">추가한 할 일이 계획표와 달력에 표시됩니다.</p>' : ""}
      <ul class="plain-list stack-sm">
        ${tasks.map((task) => `
          <li class="between">
            <label class="task" style="flex:1">
              <input type="checkbox" data-action="toggle-task" data-id="${task.id}" ${task.completed ? "checked" : ""} />
              <span class="task-body">
                <span class="pill" style="${toneStyle(course.id)}">${task.week ? `${task.week}주차` : "평가"} · ${esc(task.taskType)}</span>
                <span class="small ${task.completed ? "done" : ""}" style="display:block">${esc(task.text)}</span>
              </span>
            </label>
            <button class="btn" type="button" data-action="delete-task" data-id="${task.id}">삭제</button>
          </li>`).join("")}
      </ul>
    </section>
  `;
}

function isStudyTask(task) {
  return STUDY_TYPES.includes(task.taskType);
}

function studyMinutes(task) {
  const minutes = Number(task.minutes);
  if (Number.isInteger(minutes) && minutes >= 15 && minutes <= 12 * 60) return minutes;
  return DEFAULT_STUDY_MINUTES;
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `${hours}시간 ${rest}분`;
  if (hours) return `${hours}시간`;
  return `${rest}분`;
}

function missedTasks(today) {
  return visibleTasks().filter((task) =>
    !task.completed && isISODate(task.dueDate) && task.dueDate < today,
  ).sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate)
    || courseName(a.courseId).localeCompare(courseName(b.courseId), "ko")
    || a.text.localeCompare(b.text, "ko"),
  );
}

function overdueStudy(today) {
  return missedTasks(today).filter((task) => isStudyTask(task));
}

function planCatchup(today, dailyMinutes, periodDays) {
  const dates = Array.from({ length: periodDays }, (_, index) => addDaysIso(today, index));
  const open = new Set(dates);
  const days = dates.map((date) => ({ date, left: dailyMinutes }));
  for (const task of visibleTasks()) {
    if (task.completed || !isStudyTask(task) || !isISODate(task.dueDate)) continue;
    if (task.dueDate < today || !open.has(task.dueDate)) continue;
    const day = days.find((item) => item.date === task.dueDate);
    if (day) day.left -= studyMinutes(task);
  }
  const backlog = overdueStudy(today).sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate)
    || courseName(a.courseId).localeCompare(courseName(b.courseId), "ko")
    || a.text.localeCompare(b.text, "ko"),
  );
  const moved = [];
  const unplaced = [];
  for (const task of backlog) {
    const minutes = studyMinutes(task);
    if (minutes > dailyMinutes) {
      unplaced.push({ id: task.id, from: task.dueDate, minutes, reason: "하루 가용 시간보다 깁니다." });
      continue;
    }
    const day = days.find((item) => item.left >= minutes);
    if (!day) {
      unplaced.push({ id: task.id, from: task.dueDate, minutes, reason: "조정 기간 안의 남은 시간이 부족합니다." });
      continue;
    }
    day.left -= minutes;
    moved.push({ id: task.id, from: task.dueDate, to: day.date, minutes });
  }
  return { today, dailyMinutes, periodDays, moved, unplaced };
}

function catchupTaskLine(item) {
  const task = state.tasks.find((row) => row.id === item.id);
  const name = task ? courseName(task.courseId) : "과목";
  const text = task ? task.text : "공부";
  return `${name} · ${text} · ${formatDuration(item.minutes)}`;
}

function catchupHtml(today) {
  const late = missedTasks(today);
  const plan = ui.catchup && ui.catchup.today === today ? ui.catchup : null;
  const rows = late.map((task) => `
    <li class="between">
      <label class="task" style="flex:1">
        <input type="checkbox" data-action="toggle-task" data-id="${esc(task.id)}" />
        <span class="task-body">
          <span class="small">${esc(courseName(task.courseId))} · ${esc(task.text)}</span>
          <span class="tiny muted" style="display:block">${esc(task.taskType)} · ${esc(formatWeekdayDate(task.dueDate))}</span>
        </span>
      </label>
    </li>`).join("");
  const moved = plan ? plan.moved.map((item) => `
    <li>
      <span class="small">${esc(catchupTaskLine(item))}</span>
      <span class="tiny muted">${esc(formatWeekdayDate(item.from))} → ${esc(formatWeekdayDate(item.to))}</span>
    </li>`).join("") : "";
  const unplaced = plan ? plan.unplaced.map((item) => `
    <li>
      <span class="small">${esc(catchupTaskLine(item))}</span>
      <span class="tiny muted">${esc(formatWeekdayDate(item.from))} · ${esc(item.reason)}</span>
    </li>`).join("") : "";
  return `
    <p class="small muted">마감이 지난 일입니다. 체크하면 완료됩니다.</p>
    ${late.length ? `<ul class="plain-list stack-sm">${rows}</ul>${overdueStudy(today).length ? '<button class="btn-primary" type="button" data-action="preview-catchup">공부만 오늘부터 다시 배치</button>' : ""}` : '<p class="small muted">밀린 일이 없습니다.</p>'}
    ${plan ? `
      ${plan.moved.length ? `<div class="stack-sm"><p class="small" style="font-weight:650">옮길 공부</p><ul class="catchup-list">${moved}</ul></div>` : ""}
      ${plan.unplaced.length ? `<div class="stack-sm"><p class="small" style="font-weight:650">배치하지 못한 공부</p><ul class="catchup-list">${unplaced}</ul></div>` : ""}
      <div class="actions">
        <button class="btn-primary" type="button" data-action="apply-catchup" ${plan.moved.length ? "" : "disabled"}>이대로 반영</button>
        <button class="btn" type="button" data-action="cancel-catchup">미리보기 지우기</button>
      </div>` : ""}
  `;
}

function applyCatchup() {
  const plan = ui.catchup;
  const today = seoulToday();
  if (!plan || plan.today !== today) {
    ui.catchup = null;
    ui.message = "날짜가 바뀌어 미리보기를 다시 만들어 주세요.";
    render();
    return;
  }
  let count = 0;
  for (const move of plan.moved) {
    const task = state.tasks.find((item) => item.id === move.id);
    if (!task || task.completed || task.archived || !isStudyTask(task) || task.dueDate !== move.from) continue;
    task.dueDate = move.to;
    task.pinnedDate = true;
    if (state.settings) {
      const week = academicWeek(state.settings.startDate, move.to);
      if (week >= 1 && week <= SEMESTER_WEEKS) task.week = week;
    }
    count += 1;
  }
  ui.catchup = null;
  saveState();
  ui.message = "";
  render();
  toast(count ? `${count}개의 공부를 새 날짜로 옮겼습니다.` : "옮길 수 있는 공부가 없습니다.");
}

function planHtml() {
  const settings = state.settings;
  const today = seoulToday();
  const tasks = visibleTasks();
  const focus = tasks.filter((task) => isDueSoon(task, today));
  return `
    ${messageHtml()}
    <section class="card">
      ${settings && !ui.planEditing ? `
        <div class="between">
          <div>
            <p style="font-weight:650">${settings.year}년 ${settings.term}학기</p>
            <p class="tiny muted">개강 ${formatMonthDay(settings.startDate)}</p>
          </div>
          <button class="btn" type="button" data-action="edit-semester">학기 수정</button>
        </div>` : semesterFormHtml(settings)}
    </section>
    ${settings && (focus.length > 0 || ui.daily) ? `
      <div class="status">
        <p>${focus.length > 0 ? `시험·과제 마감이 7일 안에 ${focus.length}개 있습니다.` : "7일 안의 시험·과제 마감이 없습니다."}</p>
        <button class="btn-primary" type="button" data-action="toggle-daily" style="margin-top:8px">${ui.daily ? "주간 계획 보기" : "일일 계획 보기"}</button>
      </div>` : ""}
    ${settings && ui.daily ? dailyHtml(today, tasks) : ""}
    ${settings && !ui.daily ? weekCardHtml(settings, tasks, today) : ""}
    ${settings && !ui.planEditing ? foldHtml("catchup", `밀린 일${missedTasks(today).length ? ` · ${missedTasks(today).length}개` : ""}`, catchupHtml(today)) : ""}
    ${foldHtml("break", "방학 목표", breakHtml())}
    ${foldHtml("next", "다음 학기", `${nextSemesterHtml(settings)}${archivesHtml()}`)}
  `;
}

function weekCardHtml(settings, tasks, today) {
  const week = clampWeek(ui.week || academicWeek(settings.startDate, today));
  const range = weekRange(settings.startDate, week);
  const weekTasks = tasks.filter((task) => task.week === week);
  const done = weekTasks.filter((task) => task.completed).length;
  const percent = weekTasks.length === 0 ? 0 : Math.round((done / weekTasks.length) * 100);
  return `
    <section class="card stack">
      <div class="between">
        <button class="btn" type="button" data-action="prev-week" ${week <= 1 ? "disabled" : ""}>이전 주</button>
        <h2 class="week-title">${week}주차 (${formatMonthDay(range.start)}~${formatMonthDay(range.end)})</h2>
        <button class="btn" type="button" data-action="next-week" ${week >= SEMESTER_WEEKS ? "disabled" : ""}>다음 주</button>
      </div>
      ${weekTasks.length ? `
        <div>
          <div class="between"><span class="small">이번 주 달성률</span><strong>${percent}%</strong></div>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="이번 주 달성률"><div class="progress-bar" style="width:${percent}%"></div></div>
        </div>` : ""}
      ${weekCourseGroups(week, weekTasks)}
    </section>
  `;
}

function weekCourseGroups(week, weekTasks) {
  const courses = scheduledCourses();
  const shown = new Set(courses.map((course) => course.id));
  const extras = [];
  for (const task of weekTasks) {
    if (shown.has(task.courseId) || extras.includes(task.courseId)) continue;
    extras.push(task.courseId);
  }
  if (courses.length === 0 && extras.length === 0) {
    return '<p class="small muted">시간표에 과목이 없습니다. 과목을 추가하면 여기서 할 일을 넣을 수 있습니다.</p>';
  }
  return [
    ...courses.map((course) => courseWeekGroup(course, week, weekTasks.filter((task) => task.courseId === course.id))),
    ...extras.map((courseId) => courseWeekGroup(
      courseById(courseId) || { id: courseId, name: courseName(courseId) },
      week,
      weekTasks.filter((task) => task.courseId === courseId),
    )),
  ].join("");
}

function courseWeekGroup(course, week, items) {
  const key = `course:${course.id}`;
  return `
    <details class="group group-fold" data-panel="${esc(key)}" ${ui.openPanels[key] ? "open" : ""}>
      <summary style="${toneStyle(course.id)}"><span>${esc(course.name)}</span>${items.length ? `<span class="tiny">${items.length}개</span>` : ""}</summary>
      ${items.length ? `<ul>${items.map((task) => taskRowHtml(task, false)).join("")}</ul>` : '<p class="small muted group-empty">할 일이 없습니다.</p>'}
      ${planAddHtml(week, course.id)}
    </details>
  `;
}

function ensurePlanCourse() {
  const found = state.courses.find((course) => course.id === "plan");
  if (found) return found;
  const course = {
    id: "plan",
    name: "할 일",
    days: [],
    startTime: "09:00",
    endTime: "10:00",
    room: "",
    targetGrade: "A+",
    syllabus: "",
    grading: {},
    scores: {},
    breakOnly: true,
  };
  state.courses.push(course);
  return course;
}

function planAddHtml(week, courseId) {
  return `
    <form class="week-add" data-action="add-task">
      <input class="input" name="text" maxlength="200" placeholder="할 일" required />
      <select class="select" name="taskType">${TASK_TYPES.map((type) => `<option>${type}</option>`).join("")}</select>
      <input type="hidden" name="week" value="${week}" />
      <input type="hidden" name="courseId" value="${esc(courseId)}" />
      <button class="btn-primary" type="submit">추가</button>
    </form>
  `;
}

function parseSyllabusWeeks(text) {
  const tasks = [];
  const seen = new Set();
  for (const raw of String(text || "").split(/\n/)) {
    const match = raw.trim().match(/^(?:제\s*)?(\d{1,2})\s*주차\s*[:：.\-]?\s*(.+)$/);
    if (!match) continue;
    const week = Number(match[1]);
    const body = match[2].trim();
    if (!Number.isInteger(week) || week < 1 || week > SEMESTER_WEEKS) continue;
    if (body.length < 2 || body.length > 80) continue;
    const key = `${week}:${body}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tasks.push({ week, text: body, taskType: "복습" });
  }
  return tasks.slice(0, SEMESTER_WEEKS);
}

function syllabusDraftHtml(course) {
  const plan = ui.syllabusDraft && ui.syllabusDraft.courseId === course.id ? ui.syllabusDraft : null;
  const rows = plan
    ? plan.tasks.map((task) => `<li class="small">${task.week}주차 · ${esc(task.text)}</li>`).join("")
    : "";
  return `
    <div class="stack-sm">
      <p class="tiny muted">1주차로 시작하는 줄만 복습 할 일 초안으로 만듭니다. 반영 전에 목록을 확인합니다.</p>
      <button class="btn" type="button" data-action="preview-syllabus">주차 초안 만들기</button>
      ${plan ? `
        ${plan.tasks.length ? `<ul class="catchup-list">${rows}</ul><button class="btn-primary" type="button" data-action="apply-syllabus">초안 적용</button>` : '<p class="small">1주차처럼 시작하는 줄을 찾지 못했습니다.</p>'}
      ` : ""}
    </div>
  `;
}

function previewSyllabus(course) {
  ui.syllabusDraft = { courseId: course.id, tasks: parseSyllabusWeeks(course.syllabus) };
  ui.message = "";
  render();
}

function applySyllabus(course) {
  const plan = ui.syllabusDraft;
  if (!plan || plan.courseId !== course.id) return;
  if (!state.settings) {
    ui.message = "초안을 적용하려면 계획표에서 학기를 먼저 저장해 주세요.";
    render();
    return;
  }
  let count = 0;
  for (const item of plan.tasks) {
    const exists = state.tasks.some((task) =>
      task.courseId === course.id && !task.archived && task.week === item.week && task.text === item.text,
    );
    if (exists) continue;
    state.tasks.push({
      id: uid(),
      courseId: course.id,
      week: item.week,
      taskType: item.taskType,
      text: item.text,
      completed: false,
      archived: false,
      dueDate: dueDateForWeek(state.settings.startDate, item.week),
    });
    count += 1;
  }
  ui.syllabusDraft = null;
  saveState();
  ui.message = "";
  render();
  toast(count ? `${count}개의 할 일을 달력에 넣었습니다.` : "새로 넣을 할 일이 없습니다.");
}

function defaultBreakStart() {
  if (state.settings) return addDaysIso(dueDateForWeek(state.settings.startDate, SEMESTER_WEEKS), 1);
  const today = seoulToday();
  const monday = formatISODate(mondayOnOrBefore(today));
  return monday < today ? addDaysIso(monday, 7) : monday;
}

function defaultBreakEnd(start) {
  return addDaysIso(start, 27);
}

function breakLines(goal, weeks) {
  const lines = String(goal || "").split(/\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.some((line) => line.length > 80)) return { ok: false, message: "방학 목표는 한 줄에 80자 이하로 적어 주세요." };
  if (lines.length === 1) {
    return { ok: true, lines: Array.from({ length: weeks }, (_, index) => `${lines[0]} ${index + 1}주차`) };
  }
  if (lines.length === weeks) return { ok: true, lines };
  return { ok: false, message: `이 기간은 ${weeks}주입니다. 목표는 한 줄로 적거나 ${weeks}줄로 적어 주세요.` };
}

function planBreak(goal, startDate, endDate) {
  if (!isISODate(startDate) || !isISODate(endDate)) return { ok: false, message: "방학 시작일과 종료일을 선택해 주세요." };
  if (endDate < startDate) return { ok: false, message: "종료일은 시작일 이후로 선택해 주세요." };
  const weeks = Math.ceil((diffDays(startDate, endDate) + 1) / 7);
  if (weeks > 8) return { ok: false, message: "방학 기간은 8주 이내로 선택해 주세요." };
  const parsed = breakLines(goal, weeks);
  if (!parsed.ok) return parsed;
  const items = parsed.lines.map((text, index) => {
    const start = addDaysIso(startDate, index * 7);
    const weekEnd = addDaysIso(start, 6);
    return { text, start, due: weekEnd < endDate ? weekEnd : endDate, week: index + 1 };
  });
  return { ok: true, goal: goal.trim(), weeks, startDate, endDate, items };
}

function ensureBreakCourse() {
  if (state.courses.some((course) => course.id === "break")) return;
  state.courses.push({
    id: "break",
    name: "방학",
    days: [],
    startTime: "09:00",
    endTime: "10:00",
    room: "",
    targetGrade: "A+",
    syllabus: "",
    grading: {},
    scores: {},
    breakOnly: true,
  });
}

function breakHtml() {
  const start = ui.breakStart || defaultBreakStart();
  const end = ui.breakEnd || defaultBreakEnd(start);
  const plan = ui.breakPlan;
  const rows = plan && plan.ok
    ? plan.items.map((item) => `<li><span class="small">${esc(item.text)}</span><span class="tiny muted">${esc(formatWeekdayDate(item.start))}–${esc(formatWeekdayDate(item.due))}</span></li>`).join("")
    : "";
  return `
    <p class="small muted">시작일부터 종료일까지 7일씩 나눕니다. 한 줄이면 각 주에 같은 목표를 넣고, 여러 줄이면 한 줄이 한 주의 할 일입니다. 수업과 시험, 제출 마감은 만들지 않습니다.</p>
      <form class="stack" data-action="preview-break">
        <label class="field">목표<textarea class="textarea" id="break-goal" name="goal" maxlength="500" placeholder="예: 토목기사 필기">${esc(ui.breakGoal || "")}</textarea></label>
        <div class="catchup-fields">
          <label class="field">시작일<input class="input" id="break-start" name="start" type="date" value="${esc(start)}" required /></label>
          <label class="field">종료일<input class="input" id="break-end" name="end" type="date" value="${esc(end)}" required /></label>
        </div>
        <button class="btn-primary" type="submit">주차별 미리보기</button>
      </form>
      ${plan && plan.ok ? `
        <ul class="catchup-list">${rows}</ul>
        <div class="actions">
          <button class="btn-primary" type="button" data-action="apply-break">할 일로 반영</button>
          <button class="btn" type="button" data-action="cancel-break">미리보기 지우기</button>
        </div>` : ""}
  `;
}

function readBreakInput(form) {
  const data = new FormData(form);
  const goal = String(data.get("goal") || "").trim();
  const start = String(data.get("start") || "");
  const end = String(data.get("end") || "");
  if (goal.length < 2 || goal.length > 500) return { ok: false, message: "방학 목표는 2자 이상 적어 주세요." };
  return planBreak(goal, start, end);
}

function applyBreak() {
  const plan = ui.breakPlan;
  const current = (document.getElementById("break-goal")?.value || "").trim();
  if (!plan || !plan.ok || current !== plan.goal) {
    ui.breakPlan = null;
    ui.message = "목표가 바뀌었습니다. 주차별 미리보기를 다시 만들어 주세요.";
    render();
    return;
  }
  ensureBreakCourse();
  let count = 0;
  for (const item of plan.items) {
    const exists = state.tasks.some((task) =>
      task.courseId === "break" && !task.archived && task.dueDate === item.due && task.text === item.text,
    );
    if (exists) continue;
    state.tasks.push({
      id: uid(),
      courseId: "break",
      week: null,
      taskType: "복습",
      text: item.text,
      completed: false,
      archived: false,
      dueDate: item.due,
      pinnedDate: true,
      breakWeek: item.week,
    });
    count += 1;
  }
  ui.breakPlan = null;
  saveState();
  ui.message = "";
  render();
  toast(count ? `방학 할 일 ${count}개를 달력에 넣었습니다.` : "새로 넣을 방학 할 일이 없습니다.");
}

function nextSemesterHtml(settings) {
  if (!settings || ui.planEditing) return "";
  const upcoming = settings.term === 1
    ? `${settings.year}년 2학기`
    : `${settings.year + 1}년 1학기`;
  return `
      <p class="small muted">지난 학기 기록은 아래에 남고, 시간표와 할 일만 비운 뒤 ${esc(upcoming)}를 시작합니다.</p>
      ${ui.confirmingNext ? `
        <div class="actions">
          <button class="btn-primary" type="button" data-action="confirm-next">기록을 남기고 시작</button>
          <button class="btn" type="button" data-action="cancel-next">취소</button>
        </div>` : '<button class="btn" type="button" data-action="ask-next">다음 학기 시작</button>'}
  `;
}

function startNextSemester() {
  const settings = state.settings;
  if (!settings) return;
  const upcoming = settings.term === 1
    ? { year: settings.year, term: 2 }
    : { year: settings.year + 1, term: 1 };
  const archive = JSON.parse(JSON.stringify({
    id: uid(),
    savedAt: seoulToday(),
    settings,
    gradeScale: state.gradeScale,
    courses: state.courses,
    tasks: state.tasks,
    todos: state.todos || [],
    goals: state.goals || {},
  }));
  state.archives = [archive, ...(state.archives || [])];
  state.settings = null;
  state.courses = [];
  state.tasks = [];
  state.todos = [];
  state.goals = {};
  state.goalSeeded = true;
  state.blankSemester = true;
  ui.nextTerm = upcoming;
  ui.planEditing = true;
  ui.confirmingNext = false;
  ui.catchup = null;
  ui.breakPlan = null;
  ui.syllabusDraft = null;
  ui.archiveId = null;
  ui.week = null;
  saveState();
  ui.message = "";
  render();
  toast(`${upcoming.year}년 ${upcoming.term}학기를 시작했습니다. 지난 학기 기록은 남아 있습니다.`);
}

function archivesHtml() {
  const archives = state.archives || [];
  if (!archives.length) return "";
  const open = archives.find((item) => item.id === ui.archiveId) || null;
  const cards = archives.map((item) => `
    <li class="between">
      <span class="small">${item.settings.year}년 ${item.settings.term}학기 · 과목 ${item.courses.length}개 · 할 일 ${item.tasks.length}개</span>
      <button class="btn" type="button" data-action="view-archive" data-id="${esc(item.id)}">기록 보기</button>
    </li>`).join("");
  const detail = open ? `
    <div class="stack-sm">
      <div class="between"><h3>${open.settings.year}년 ${open.settings.term}학기</h3><button class="btn" type="button" data-action="close-archive">닫기</button></div>
      <p class="tiny muted">${esc(open.savedAt)}에 남긴 기록입니다. 지금 학기 일정은 바뀌지 않습니다.</p>
      <ul class="catchup-list">
        ${open.courses.map((course) => `<li><span class="small">${esc(course.name)}</span></li>`).join("")}
        ${open.tasks.map((task) => `<li><span class="small">${esc(task.completed ? "완료" : "미완료")} · ${esc(task.taskType)} · ${esc(task.text)}</span><span class="tiny muted">${task.dueDate ? esc(formatKoreanDate(task.dueDate)) : ""}</span></li>`).join("")}
      </ul>
    </div>` : "";
  return `<div class="stack-sm"><h3>지난 학기</h3><ul class="catchup-list">${cards}</ul>${detail}</div>`;
}

function semesterFormHtml(settings) {
  const pending = ui.nextTerm;
  const year = settings?.year ?? pending?.year ?? 2026;
  const term = settings?.term ?? pending?.term ?? 1;
  return `
    <form class="stack" data-action="save-semester">
      <h2>학기 설정</h2>
      <div class="semester-grid stack">
        <label class="field">연도<input class="input" name="year" inputmode="numeric" value="${year}" required /></label>
        <label class="field">학기
          <select class="select" name="term">
            <option value="1" ${term === 2 ? "" : "selected"}>1학기</option>
            <option value="2" ${term === 2 ? "selected" : ""}>2학기</option>
          </select>
        </label>
        <label class="field">개강일<input class="input" type="date" name="startDate" value="${settings?.startDate ?? ""}" required /></label>
      </div>
      <p class="tiny muted">1주차는 개강일이 들어 있는 주입니다. 할 일 마감일은 그 주 일요일로 저장됩니다.</p>
      <div class="actions">
        <button class="btn-primary" type="submit">학기 저장</button>
        ${settings ? '<button class="btn" type="button" data-action="cancel-semester">취소</button>' : ""}
      </div>
    </form>
  `;
}

function dailyHtml(today, tasks) {
  const tomorrow = addDaysIso(today, 1);
  return ["오늘", "내일"].map((label, index) => {
    const date = index === 0 ? today : tomorrow;
    const items = tasks.filter((task) => task.dueDate === date).sort(compareTasks);
    return `<section class="stack-sm"><h2>${label} ${formatMonthDay(date)}</h2>${items.length === 0 ? '<p class="small muted">마감인 일이 없습니다.</p>' : `<ul class="plain-list stack-sm">${items.map((task) => taskRowHtml(task, true)).join("")}</ul>`}</section>`;
  }).join("");
}

function courseGroupsHtml(tasks) {
  const groups = new Map();
  for (const task of [...tasks].sort(compareTasks)) {
    const list = groups.get(task.courseId) ?? [];
    list.push(task);
    groups.set(task.courseId, list);
  }
  return [...groups.entries()].map(([courseId, items]) => `
    <section class="group">
      <h3 style="${toneStyle(courseId)}"><a href="#/course/${encodeURIComponent(courseId)}">${esc(courseName(courseId))}</a></h3>
      <ul>${items.map((task) => taskRowHtml(task, false)).join("")}</ul>
    </section>
  `).join("");
}

function taskRowHtml(task, showCourse) {
  const label = showCourse ? `${courseName(task.courseId)} · ${task.taskType}` : task.taskType;
  return `<li><label class="task"><input type="checkbox" data-action="toggle-task" data-id="${task.id}" ${task.completed ? "checked" : ""} /><span class="task-body"><span class="pill" style="${toneStyle(task.courseId)}">${esc(label)}</span><span class="small ${task.completed ? "done" : ""}" style="display:block">${esc(task.text)}</span></span></label></li>`;
}

function compareTasks(a, b) {
  const byName = courseName(a.courseId).localeCompare(courseName(b.courseId), "ko");
  if (byName !== 0) return byName;
  return a.taskType.localeCompare(b.taskType, "ko");
}

function isDueSoon(task, today) {
  if (task.completed || !task.dueDate) return false;
  if (task.taskType !== "시험" && task.taskType !== "과제") return false;
  const days = diffDays(today, task.dueDate);
  return days >= 0 && days <= 7;
}

function calendarHtml() {
  if (!ui.calYear) {
    const today = seoulToday();
    const [year, month] = today.split("-").map(Number);
    ui.calYear = year;
    ui.calMonth = month;
    ui.selectedDate = today;
  }
  const today = seoulToday();
  const cells = monthCells(ui.calYear, ui.calMonth);
  const tasks = visibleTasks();
  const selectedTasks = tasks.filter((task) => task.dueDate === ui.selectedDate).sort(compareTasks);
  const selectedEvents = eventsOnDate(ui.selectedDate);
  const weekday = ["일", "월", "화", "수", "목", "금", "토"][parseISODate(ui.selectedDate).getDay()];
  if (!ui.calFocus || !isISODate(ui.calFocus)) ui.calFocus = sundayOnOrBefore(ui.selectedDate || today);
  const focusDays = Array.from({ length: 7 }, (_, index) => addDaysIso(ui.calFocus, index));
  const weekHead = ["일", "월", "화", "수", "목", "금", "토"].map((label) => `<div>${label}</div>`).join("");
  return `
    ${messageHtml()}
    <div class="cal-layout">
      <section class="card">
        <div class="cal-head cal-month-nav">
          <button class="btn" type="button" data-action="prev-month">이전 달</button>
          <h2>${ui.calYear}년 ${ui.calMonth}월</h2>
          <button class="btn" type="button" data-action="next-month">다음 달</button>
        </div>
        <div class="cal-head cal-week-nav">
          <button class="btn" type="button" data-action="cal-prev-week">이전 주</button>
          <h2>${formatMonthDay(focusDays[0])}~${formatMonthDay(focusDays[6])}</h2>
          <button class="btn" type="button" data-action="cal-next-week">다음 주</button>
        </div>
        <div class="cal-board cal-month">
          <div class="cal-week">${weekHead}</div>
          <div class="cal-days">
            ${cells.map((cell) => calendarCellHtml(cell, tasks, today)).join("")}
          </div>
        </div>
        <div class="cal-board cal-oneweek">
          <div class="cal-week">${weekHead}</div>
          <div class="cal-days">
            ${focusDays.map((date) => calendarCellHtml({ date, inMonth: true }, tasks, today)).join("")}
          </div>
          ${weekAgendaHtml(focusDays, tasks)}
        </div>
        <p class="tiny muted cal-month-note" style="margin-top:12px">날짜를 누르면 그 날의 할 일을 완료로 표시할 수 있습니다. 칸에는 세 개까지 보이고, 나머지는 날짜를 눌러 확인합니다.</p>
        <p class="tiny muted cal-week-note" style="margin-top:12px">날짜 칸에서 요일을 고르면 아래에서 완료로 표시할 수 있습니다.</p>
      </section>
      <section class="card stack-sm">
        <h2>${formatKoreanDate(ui.selectedDate)} (${weekday})</h2>
        ${selectedEvents.map((event) => `<p class="event-card">${esc(event.title)}</p>`).join("")}
        ${selectedTasks.length === 0 ? '<p class="small muted">이 날 마감인 일이 없습니다.</p>' : `<ul class="plain-list stack-sm">${selectedTasks.map((task) => taskRowHtml(task, true)).join("")}</ul>`}
      </section>
    </div>
  `;
}

function calendarCellHtml(cell, tasks, today) {
  const dayTasks = tasks.filter((task) => task.dueDate === cell.date).sort((a, b) => {
    const rank = (task) => (task.taskType === "시험" ? 0 : 1) + (task.completed ? 2 : 0);
    return rank(a) - rank(b) || compareTasks(a, b);
  });
  const events = eventsOnDate(cell.date);
  const classes = ["cal-cell"];
  if (dayTasks.length >= 3) classes.push("is-busy");
  if (dayTasks.length || events.length) classes.push("has-items");
  if (cell.date === ui.selectedDate) classes.push("is-selected");
  if (!cell.inMonth) classes.push("is-out");
  if (cell.date === today) classes.push("is-today");
  const items = [
    ...events.map((event) => `<span class="cal-item is-event">${esc(event.title)}</span>`),
    ...dayTasks.map((task) => `<span class="cal-item${task.completed ? " is-done" : ""}" style="${toneStyle(task.courseId)}">${esc(courseName(task.courseId))} · ${esc(task.text)}</span>`),
  ];
  const shown = items.slice(0, 3).join("");
  const extra = items.length > 3 ? `<span class="cal-more">+${items.length - 3}</span>` : "";
  const dow = ["일", "월", "화", "수", "목", "금", "토"][parseISODate(cell.date).getDay()];
  const names = [
    ...events.map((event) => event.title),
    ...dayTasks.map((task) => `${courseName(task.courseId)} ${task.text}`),
  ].join(", ");
  return `<button type="button" class="${classes.join(" ")}" data-action="select-date" data-date="${cell.date}" aria-pressed="${cell.date === ui.selectedDate}" aria-label="${formatKoreanDate(cell.date)} ${dow}${names ? `, ${esc(names)}` : ", 일정 없음"}"><span class="cal-num">${Number(cell.date.slice(8))}<span class="cal-dow">${dow}</span></span><span class="cal-items">${shown}${extra}</span></button>`;
}

function weekAgendaHtml(dates, tasks) {
  const blocks = dates.map((date) => {
    const dayTasks = tasks.filter((task) => task.dueDate === date).sort(compareTasks);
    const events = eventsOnDate(date);
    if (!dayTasks.length && !events.length) return "";
    const dow = ["일", "월", "화", "수", "목", "금", "토"][parseISODate(date).getDay()];
    const lines = [
      ...events.map((event) => `<p class="cal-line is-event">${esc(event.title)}</p>`),
      ...dayTasks.map((task) => `<p class="cal-line${task.completed ? " is-done" : ""}" style="${toneStyle(task.courseId)}">${esc(courseName(task.courseId))} · ${esc(task.text)}</p>`),
    ].join("");
    return `<section class="cal-day-block"><button type="button" class="cal-day-label" data-action="select-date" data-date="${date}">${formatKoreanDate(date)} ${dow}</button>${lines}</section>`;
  }).join("");
  if (!blocks) return `<p class="small muted">이번 주 할 일이 없습니다.</p>`;
  return `<div class="cal-agenda">${blocks}</div>`;
}

function campusHtml() {
  return `
    <div class="search-row">
      <input id="campus-search" class="input" placeholder="일정, 혜택 검색" value="${esc(ui.campusQuery)}" />
      <a class="btn" href="#/notices">학사 공지</a>
    </div>
    <p class="tiny muted">2026년 2학기 시간표와 공과대학 제휴 목록 예시입니다. 문구는 school.js에서 바꿀 수 있습니다.</p>
    <div id="campus-results">${campusResultsHtml()}</div>
  `;
}

function campusResultsHtml() {
  const keyword = ui.campusQuery.trim().toLowerCase();
  const events = [...resolvedEvents()]
    .filter((event) => !keyword || String(event.title).toLowerCase().includes(keyword))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const benefits = (SCHOOL.benefits || []).filter((item) => {
    const categoryOk = ui.campusCategory === "전체" || item.category === ui.campusCategory;
    const haystack = `${item.category} ${item.name} ${item.benefit}`.toLowerCase();
    return categoryOk && (!keyword || haystack.includes(keyword));
  });
  return `
    <div class="stack">
      <section class="card stack-sm">
        <h2>학사일정</h2>
        ${events.length === 0 ? '<p class="small muted">표시할 학사일정이 없습니다.</p>' : `<ul class="plain-list stack-sm">${events.map((event) => `<li class="event-row"><span>${esc(event.title)}</span><span class="tiny muted">${formatKoreanDate(event.date)}${event.end && event.end !== event.date ? ` – ${formatKoreanDate(event.end)}` : ""}</span></li>`).join("")}</ul>`}
      </section>
      <section class="card stack">
        <h2>제휴와 혜택</h2>
        <div class="days">
          ${["전체", ...CATEGORIES].map((item) => `<button type="button" class="chip${ui.campusCategory === item ? " is-on" : ""}" data-action="set-category" data-category="${esc(item)}" aria-pressed="${ui.campusCategory === item}">${esc(item)}</button>`).join("")}
        </div>
        ${benefits.length === 0 ? '<p class="small muted">표시할 혜택이 없습니다.</p>' : `<ul class="plain-list stack-sm">${benefits.map((item) => `<li class="event-row"><p class="benefit-cat">${esc(item.category)}</p><p style="font-weight:650">${esc(item.name)}</p><p class="small muted">${esc(item.benefit)}</p></li>`).join("")}</ul>`}
      </section>
    </div>
  `;
}

function noticesHtml() {
  return `
    <a class="small" href="#/campus" style="font-weight:650">학교생활로</a>
    <input id="notice-search" class="input" placeholder="공지 검색" value="${esc(ui.noticeQuery)}" style="max-width:20rem" />
    <div id="notice-results">${noticeResultsHtml()}</div>
  `;
}

function noticeResultsHtml() {
  const keyword = ui.noticeQuery.trim().toLowerCase();
  const notices = [...resolvedNotices()]
    .filter((notice) => !keyword || `${notice.title} ${notice.body}`.toLowerCase().includes(keyword))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (notices.length === 0) return '<p class="small muted">표시할 공지가 없습니다.</p>';
  return `<ul class="plain-list stack">${notices.map((notice) => `<li class="card"><p class="tiny muted">${isISODate(notice.date) ? formatKoreanDate(notice.date) : esc(notice.date)}</p><h2 style="margin-top:4px">${esc(notice.title)}</h2><p class="small pre" style="margin-top:8px">${esc(notice.body)}</p></li>`).join("")}</ul>`;
}

function readCourseForm(form) {
  const data = new FormData(form);
  const days = [...form.querySelectorAll("[data-day][aria-pressed='true']")].map((button) => Number(button.dataset.day));
  return {
    name: String(data.get("name") || ""),
    days,
    startTime: String(data.get("startTime") || ""),
    endTime: String(data.get("endTime") || ""),
    room: String(data.get("room") || ""),
    targetGrade: String(data.get("targetGrade") || "A+"),
    syllabus: String(data.get("syllabus") || ""),
  };
}

function refreshDueDates() {
  if (!state.settings) return;
  for (const task of state.tasks) {
    if (task.pinnedDate && isISODate(task.dueDate)) {
      const week = academicWeek(state.settings.startDate, task.dueDate);
      if (week >= 1 && week <= SEMESTER_WEEKS) task.week = week;
      continue;
    }
    if (task.week) task.dueDate = dueDateForWeek(state.settings.startDate, task.week);
  }
}

function activeCourse() {
  const route = parseRoute();
  return route.name === "course" ? courseById(route.id) : null;
}

function toast(message) {
  const node = document.getElementById("toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove("show"), 2200);
}

function backup() {
  const file = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "대학생활-플래너.json";
  link.click();
  URL.revokeObjectURL(link.href);
  toast("백업 파일을 저장했습니다.");
}

function hasData() {
  const goal = state.goals && Object.values(state.goals).some((text) => String(text || "").trim());
  const archived = Array.isArray(state.archives) && state.archives.length > 0;
  return Boolean(state.settings || state.courses.length || state.tasks.length || (state.todos && state.todos.length) || goal || archived);
}

const SHOT_KEY = "html-planner-shot";

function loadShot() {
  try {
    ui.timetableImage = localStorage.getItem(SHOT_KEY) || "";
  } catch {
    ui.timetableImage = "";
  }
  if (!shotSrc()) ui.timetableImage = "";
}

function saveShot(dataUrl) {
  ui.timetableImage = dataUrl;
  try {
    localStorage.setItem(SHOT_KEY, dataUrl);
  } catch {
    toast("사진은 이번 화면에서만 보여요.");
  }
}

function clearShot() {
  ui.timetableImage = "";
  try {
    localStorage.removeItem(SHOT_KEY);
  } catch {
    ui.timetableImage = "";
  }
}

function readTimetableShot(file) {
  if (!file || !String(file.type || "").startsWith("image/")) {
    ui.message = "이미지 파일을 올려 주세요.";
    render();
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      saveShot(canvas.toDataURL("image/jpeg", 0.72));
      ui.message = "";
      render();
      toast("시간표 사진을 올렸습니다.");
    };
    img.onerror = () => toast("사진을 열지 못했습니다.");
    img.src = String(reader.result || "");
  };
  reader.readAsDataURL(file);
}

function clearAll() {
  if (hasData() && !window.confirm("과목, 할 일, 학기 설정을 모두 지울까요?")) return;
  const home = state.home || null;
  state = emptyState();
  state.home = home;
  saveState();
  clearShot();
  ui.week = null;
  ui.draft = null;
  ui.editing = false;
  render();
  toast("모두 지웠습니다.");
}

function sampleSemester() {
  return { year: 2026, term: 2, startDate: "2026-09-01" };
}

function sampleTask(courseId, week, taskType, text, completed) {
  return { id: uid(), courseId, week, taskType, text, completed, archived: false, dueDate: "" };
}

function sampleGoals(settings) {
  const today = seoulToday();
  const week = academicWeek(settings.startDate, today);
  const key = week >= 1 && week <= SEMESTER_WEEKS
    ? `${settings.year}-${settings.term}-${week}`
    : `cal-${formatISODate(mondayOnOrBefore(today))}`;
  return { [key]: "기말 범위 절반 정리" };
}

function seedGoalOnce() {
  const sample = state.courses.some((course) => course.name === "수질공학실험");
  if (!sample || state.goalSeeded || !state.settings) return;
  state.goals = state.goals || {};
  const key = goalKey();
  if (!state.goals[key]) state.goals[key] = "기말 범위 절반 정리";
  state.goalSeeded = true;
  saveState();
}

function loadSample(options = {}) {
  if (!options.quiet && hasData() && !window.confirm("지금 내용을 예시 데이터로 바꿀까요?")) return;
  const archives = state.archives || [];
  const home = state.home || null;
  const settings = sampleSemester();
  state = {
    settings,
    gradeScale: { ...DEFAULT_SCALE },
    profile: { name: "공대생" },
    todos: [{ id: uid(), text: "압밀 침하량 풀이 다시 보기", completed: false }],
    goals: sampleGoals(settings),
    goalSeeded: true,
    hintDismissed: false,
    sampleVersion: 2,
    archives,
    blankSemester: false,
    home,
    courses: [
      {
        id: "water",
        name: "수질공학실험",
        days: [1, 2],
        startTime: "11:00",
        endTime: "13:00",
        room: "공대1호관 219",
        targetGrade: "A0",
        syllabus: "수질 항목을 직접 측정하고 결과 보고서를 제출합니다.",
        grading: { 보고서: 50, 실기: 30, 출석: 20 },
        scores: { 보고서: 88, 실기: null, 출석: 100 },
        meetings: [
          { day: 2, startTime: "09:00", endTime: "11:00", room: "공대1호관 219" },
          { day: 1, startTime: "11:00", endTime: "13:00", room: "공대1호관 219" },
        ],
      },
      {
        id: "struct",
        name: "구조역학 1",
        days: [2, 4],
        startTime: "11:00",
        endTime: "13:00",
        room: "공대1호관 249",
        targetGrade: "B+",
        syllabus: "정정구조물의 반력과 부재력을 계산합니다. 중간 30, 기말 40, 과제 20, 출석 10.",
        grading: { 중간고사: 30, 기말고사: 40, 과제: 20, 출석: 10 },
        scores: { 중간고사: 76, 기말고사: null, 과제: 84, 출석: 100 },
        meetings: [
          { day: 2, startTime: "11:00", endTime: "13:00", room: "공대1호관 249" },
          { day: 4, startTime: "10:00", endTime: "11:00", room: "공대1호관 249" },
        ],
      },
      {
        id: "rc",
        name: "철근콘크리트공학 1",
        days: [1, 3],
        startTime: "11:00",
        endTime: "13:00",
        room: "공대1호관 249",
        targetGrade: "B+",
        syllabus: "휨 부재의 단면 설계를 다룹니다. 중간 30, 기말 40, 과제 20, 출석 10.",
        grading: { 중간고사: 30, 기말고사: 40, 과제: 20, 출석: 10 },
        scores: { 중간고사: 81, 기말고사: null, 과제: 78, 출석: 100 },
        meetings: [
          { day: 3, startTime: "11:00", endTime: "13:00", room: "공대1호관 249" },
          { day: 1, startTime: "13:00", endTime: "14:00", room: "공대1호관 249" },
        ],
      },
      {
        id: "soil1",
        name: "토질역학 1",
        days: [2, 4],
        startTime: "14:00",
        endTime: "15:30",
        room: "공대1호관 225",
        targetGrade: "B+",
        syllabus: "흙의 물리적 성질과 압밀, 전단강도를 다룹니다. 중간 30, 기말 40, 과제 20, 출석 10.",
        grading: { 중간고사: 30, 기말고사: 40, 과제: 20, 출석: 10 },
        scores: { 중간고사: 74, 기말고사: null, 과제: 80, 출석: 100 },
        meetings: [
          { day: 4, startTime: "11:00", endTime: "12:30", room: "공대1호관 225" },
          { day: 2, startTime: "14:00", endTime: "15:30", room: "공대1호관 225" },
        ],
      },
      {
        id: "hydro",
        name: "수리역학 1",
        days: [1, 3],
        startTime: "14:00",
        endTime: "16:00",
        room: "공대1호관 249",
        targetGrade: "A0",
        syllabus: "유체 정역학과 관수로 흐름을 계산합니다. 중간 30, 기말 40, 과제 20, 출석 10.",
        grading: { 중간고사: 30, 기말고사: 40, 과제: 20, 출석: 10 },
        scores: { 중간고사: 90, 기말고사: null, 과제: 86, 출석: 100 },
        meetings: [
          { day: 1, startTime: "14:00", endTime: "16:00", room: "공대1호관 249" },
          { day: 3, startTime: "14:00", endTime: "16:00", room: "공대1호관 249" },
        ],
      },
      {
        id: "math",
        name: "공업수학 2",
        days: [1, 3],
        startTime: "16:00",
        endTime: "18:00",
        room: "공대1호관 249",
        targetGrade: "B+",
        syllabus: "미분방정식과 푸리에 해석을 다룹니다. 중간 30, 기말 40, 과제 20, 출석 10.",
        grading: { 중간고사: 30, 기말고사: 40, 과제: 20, 출석: 10 },
        scores: { 중간고사: 70, 기말고사: null, 과제: 75, 출석: 90 },
        meetings: [
          { day: 1, startTime: "16:00", endTime: "18:00", room: "공대1호관 249" },
          { day: 3, startTime: "16:00", endTime: "18:00", room: "공대1호관 249" },
        ],
      },
    ],
    tasks: [
      sampleTask("water", 4, "과제", "DO, BOD 측정 보고서", true),
      sampleTask("water", 13, "과제", "응집 실험 결과 정리", false),
      sampleTask("struct", 6, "과제", "단순보 전단력도", true),
      sampleTask("struct", 8, "시험", "중간고사", true),
      sampleTask("struct", 13, "복습", "트러스 부재력 오답", false),
      sampleTask("struct", 16, "시험", "기말고사", false),
      sampleTask("rc", 8, "시험", "중간고사", true),
      sampleTask("rc", 13, "과제", "단철근 직사각형보 설계", false),
      sampleTask("rc", 16, "시험", "기말고사", false),
      sampleTask("soil1", 8, "시험", "중간고사", true),
      sampleTask("soil1", 13, "과제", "압밀 침하량 계산", false),
      sampleTask("soil1", 16, "시험", "기말고사", false),
      sampleTask("hydro", 7, "과제", "베르누이 방정식 문제", true),
      sampleTask("hydro", 8, "시험", "중간고사", true),
      sampleTask("hydro", 13, "복습", "관수로 손실 수두", false),
      sampleTask("hydro", 16, "시험", "기말고사", false),
      sampleTask("math", 5, "과제", "2계 미분방정식", true),
      sampleTask("math", 8, "시험", "중간고사", true),
      sampleTask("math", 13, "과제", "푸리에 급수 문제", false),
      sampleTask("math", 16, "시험", "기말고사", false),
    ],
  };
  refreshDueDates();
  saveState();
  ui.week = null;
  ui.calYear = null;
  ui.calMonth = null;
  ui.selectedDate = null;
  ui.draft = null;
  ui.editing = false;
  render();
  if (!options.quiet) toast("예시 데이터로 채웠습니다.");
}

app.addEventListener("click", (event) => {
  const nav = event.target.closest("[data-nav]");
  if (nav) {
    if (location.hash === nav.dataset.nav) render();
    else location.hash = nav.dataset.nav;
    return;
  }
  const target = event.target.closest("[data-action]");
  if (!target || target.closest("form") && target.type === "submit") return;
  const action = target.dataset.action;
  if (action === "toggle-day") {
    const pressed = target.getAttribute("aria-pressed") === "true";
    target.setAttribute("aria-pressed", String(!pressed));
    target.classList.toggle("is-on", !pressed);
    return;
  }
  if (action === "backup") {
    backup();
    return;
  }
  if (action === "restore") {
    document.getElementById("restore-file").click();
    return;
  }
  if (action === "pick-timetable") {
    document.getElementById("timetable-file").click();
    return;
  }
  if (action === "clear-timetable-shot") {
    clearShot();
    render();
    return;
  }
  if (action === "load-sample") {
    loadSample();
    return;
  }
  if (action === "clear-all") {
    clearAll();
    return;
  }
  if (action === "dismiss-hint") {
    state.hintDismissed = true;
    saveState();
    render();
    return;
  }
  if (action === "set-background") {
    const background = target.dataset.bg;
    if (!BACKGROUNDS.some((item) => item.id === background)) return;
    ensureHome();
    state.home.background = background;
    saveState();
    render();
    return;
  }
  if (action === "move-home-block") {
    ensureHome();
    const order = state.home.order;
    const index = order.indexOf(target.dataset.id);
    const next = index + (target.dataset.dir === "up" ? -1 : 1);
    if (index < 0 || next < 0 || next >= order.length) return;
    const [item] = order.splice(index, 1);
    order.splice(next, 0, item);
    saveState();
    render();
    return;
  }
  if (action === "reset-home") {
    state.home = null;
    saveState();
    render();
    return;
  }
  if (action === "focus-todo") {
    document.getElementById("add-menu")?.removeAttribute("open");
    ui.focusTodo = true;
    if (parseRoute().name !== "today") location.hash = "#/";
    else render();
    return;
  }
  if (action === "delete-todo") {
    state.todos = (state.todos || []).filter((todo) => todo.id !== target.dataset.id);
    saveState();
    render();
    return;
  }
  if (action === "open-date") {
    const date = target.dataset.date || "";
    if (!isISODate(date)) return;
    const parsed = parseISODate(date);
    ui.calYear = parsed.getFullYear();
    ui.calMonth = parsed.getMonth() + 1;
    ui.selectedDate = date;
    if (parseRoute().name === "calendar") render();
    else location.hash = "#/calendar";
    return;
  }
  if (action === "open-profile") {
    ui.planEditing = true;
    if ((location.hash || "#/") === "#/plan") render();
    else location.hash = "#/plan";
    return;
  }
  ui.message = "";
  if (action === "start-edit") {
    const course = activeCourse();
    if (!course) return;
    ui.editing = true;
    ui.draft = { ...course, days: [...course.days] };
    ui.confirmingDelete = false;
    render();
    return;
  }
  if (action === "cancel-edit") {
    ui.editing = false;
    ui.draft = null;
    render();
    return;
  }
  if (action === "ask-delete") {
    ui.confirmingDelete = true;
    render();
    return;
  }
  if (action === "cancel-delete") {
    ui.confirmingDelete = false;
    render();
    return;
  }
  if (action === "confirm-delete") {
    const course = activeCourse();
    if (!course) return;
    state.courses = state.courses.filter((item) => item.id !== course.id);
    state.tasks = state.tasks.filter((task) => task.courseId !== course.id);
    saveState();
    location.hash = "#/";
    return;
  }
  if (action === "delete-grading") {
    const course = activeCourse();
    if (!course) return;
    delete course.grading[target.dataset.name];
    delete course.scores[target.dataset.name];
    saveState();
    render();
    return;
  }
  if (action === "ask-plan") {
    const course = activeCourse();
    const reflectionBox = document.getElementById("course-reflection");
    if (!course || !(reflectionBox instanceof HTMLTextAreaElement) || ui.planPending) return;
    const reflection = reflectionBox.value.trim();
    if (reflection.length < 4 || reflection.length > 800) {
      ui.message = "회고는 4자 이상 800자 이하로 입력해 주세요.";
      render();
      return;
    }
    course.reflection = reflection;
    saveState();
    ui.message = "";
    ui.planPending = true;
    render();
    requestStudyPlan(course);
    return;
  }
  if (action === "delete-task") {
    state.tasks = state.tasks.filter((task) => task.id !== target.dataset.id);
    saveState();
    render();
    return;
  }
  if (action === "edit-semester") {
    ui.planEditing = true;
    render();
    return;
  }
  if (action === "cancel-semester") {
    ui.planEditing = false;
    render();
    return;
  }
  if (action === "toggle-daily") {
    ui.daily = !ui.daily;
    render();
    return;
  }
  if (action === "preview-catchup") {
    const hours = Number(ui.catchupHours || "2");
    const days = Number(ui.catchupDays || "7");
    const dailyMinutes = Math.round(hours * 60);
    const period = Number.isInteger(days) && days >= 1 && days <= 21 ? days : 7;
    ui.catchup = planCatchup(seoulToday(), dailyMinutes, period);
    ui.message = "";
    render();
    return;
  }
  if (action === "apply-catchup") {
    applyCatchup();
    return;
  }
  if (action === "cancel-catchup") {
    ui.catchup = null;
    render();
    return;
  }
  if (action === "preview-syllabus") {
    const course = activeCourse();
    if (course) previewSyllabus(course);
    return;
  }
  if (action === "apply-syllabus") {
    const course = activeCourse();
    if (course) applySyllabus(course);
    return;
  }
  if (action === "apply-break") {
    applyBreak();
    return;
  }
  if (action === "cancel-break") {
    ui.breakPlan = null;
    render();
    return;
  }
  if (action === "ask-next") {
    ui.confirmingNext = true;
    render();
    return;
  }
  if (action === "cancel-next") {
    ui.confirmingNext = false;
    render();
    return;
  }
  if (action === "confirm-next") {
    startNextSemester();
    return;
  }
  if (action === "view-archive") {
    ui.archiveId = target.dataset.id || null;
    render();
    return;
  }
  if (action === "close-archive") {
    ui.archiveId = null;
    render();
    return;
  }
  if (action === "prev-week" || action === "next-week") {
    const today = seoulToday();
    const current = clampWeek(ui.week || academicWeek(state.settings.startDate, today));
    ui.week = clampWeek(current + (action === "next-week" ? 1 : -1));
    render();
    return;
  }
  if (action === "prev-month" || action === "next-month") {
    const next = shiftMonth(ui.calYear, ui.calMonth, action === "next-month" ? 1 : -1);
    ui.calYear = next.year;
    ui.calMonth = next.month;
    render();
    return;
  }
  if (action === "cal-prev-week" || action === "cal-next-week") {
    const start = ui.calFocus && isISODate(ui.calFocus) ? ui.calFocus : sundayOnOrBefore(ui.selectedDate || seoulToday());
    ui.calFocus = addDaysIso(start, action === "cal-next-week" ? 7 : -7);
    ui.selectedDate = ui.calFocus;
    render();
    return;
  }
  if (action === "select-date") {
    ui.selectedDate = target.dataset.date;
    ui.calFocus = sundayOnOrBefore(ui.selectedDate);
    render();
    return;
  }
  if (action === "set-category") {
    ui.campusCategory = target.dataset.category;
    render();
    return;
  }
});

app.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const action = form.dataset.action;
  ui.message = "";
  if (action === "create-course" || action === "update-course") {
    const input = readCourseForm(form);
    const parsed = parseCourse(input);
    if (!parsed.ok) {
      ui.message = parsed.message;
      ui.draft = input;
      render();
      return;
    }
    if (action === "create-course") {
      state.courses.push({ ...parsed.data, id: uid(), grading: {}, scores: {} });
      state.courses.sort((a, b) => a.startTime.localeCompare(b.startTime));
      ui.draft = null;
      saveState();
      ui.message = "";
      toast("과목을 시간표에 넣었습니다.");
      if (parseRoute().adding) {
        location.hash = "#/timetable";
        return;
      }
      render();
      return;
    } else {
      const course = activeCourse();
      if (!course) return;
      Object.assign(course, parsed.data);
      delete course.meetings;
      ui.editing = false;
      ui.draft = null;
    }
    saveState();
    ui.message = "";
    render();
    return;
  }
  if (action === "add-grading") {
    const course = activeCourse();
    if (!course) return;
    const data = new FormData(form);
    const name = String(data.get("item") || "").trim();
    const weight = Number(data.get("weight"));
    if (!name || name.length > 20) {
      ui.message = "항목 이름을 20자 이하로 입력해 주세요.";
      render();
      return;
    }
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
      ui.message = "비율은 1부터 100 사이의 정수로 입력해 주세요.";
      render();
      return;
    }
    course.grading[name] = weight;
    if (!(name in course.scores)) course.scores[name] = null;
    saveState();
    render();
    return;
  }
  if (action === "save-scale") {
    if (!state.settings) {
      ui.message = "기준표를 저장하려면 계획표에서 학기를 먼저 저장해 주세요. 계산은 기본 기준표로 됩니다.";
      render();
      return;
    }
    const data = new FormData(form);
    const scale = {};
    for (const grade of GRADES) scale[grade] = Number(data.get(grade));
    const error = scaleError(scale);
    if (error) {
      ui.message = error;
      render();
      return;
    }
    state.gradeScale = scale;
    saveState();
    ui.message = "기준표를 저장했습니다.";
    render();
    return;
  }
  if (action === "add-task") {
    const data = new FormData(form);
    const course = courseById(String(data.get("courseId") || "")) || activeCourse() || ensurePlanCourse();
    const week = Number(data.get("week"));
    const taskType = String(data.get("taskType") || "");
    const text = String(data.get("text") || "").trim();
    if (!Number.isInteger(week) || week < 1 || week > 16) {
      ui.message = "주차는 1부터 16 사이로 입력해 주세요.";
      render();
      return;
    }
    if (!TASK_TYPES.includes(taskType)) {
      ui.message = "할 일 종류를 선택해 주세요.";
      render();
      return;
    }
    if (!text || text.length > 200) {
      ui.message = "할 일은 200자 이하로 입력해 주세요.";
      render();
      return;
    }
    state.tasks.push({
      id: uid(),
      courseId: course.id,
      week,
      taskType,
      text,
      completed: false,
      archived: false,
      dueDate: state.settings ? dueDateForWeek(state.settings.startDate, week) : "",
    });
    saveState();
    ui.message = "";
    render();
    toast("계획을 추가했습니다.");
    return;
  }
  if (action === "add-todo") {
    const text = String(new FormData(form).get("text") || "").trim();
    if (!text || text.length > 80) {
      ui.message = "할 일은 80자 이하로 입력해 주세요.";
      render();
      return;
    }
    state.todos = state.todos || [];
    state.todos.push({ id: uid(), text, completed: false });
    saveState();
    render();
    return;
  }
  if (action === "save-goal") {
    const text = String(new FormData(form).get("goal") || "").trim();
    if (text.length > 40) {
      ui.message = "이번 주 목표는 40자 이하로 입력해 주세요.";
      render();
      return;
    }
    state.goals = state.goals || {};
    const key = goalKey();
    storeGoal(key, text, readGoal(key).achieved);
    saveState();
    ui.message = "";
    render();
    toast(text ? "이번 주 목표를 저장했습니다." : "이번 주 목표를 지웠습니다.");
    return;
  }
  if (action === "preview-break") {
    const data = new FormData(form);
    ui.breakGoal = String(data.get("goal") || "");
    ui.breakStart = String(data.get("start") || "");
    ui.breakEnd = String(data.get("end") || "");
    const parsed = readBreakInput(form);
    if (!parsed.ok) {
      ui.breakPlan = null;
      ui.message = parsed.message;
      render();
      return;
    }
    ui.breakPlan = parsed;
    ui.breakGoal = parsed.goal;
    ui.breakStart = parsed.startDate;
    ui.breakEnd = parsed.endDate;
    ui.message = "";
    render();
    return;
  }
  if (action === "save-semester") {
    const data = new FormData(form);
    const year = Number(data.get("year"));
    const term = Number(data.get("term"));
    const startDate = String(data.get("startDate") || "");
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      ui.message = "연도를 확인해 주세요.";
      render();
      return;
    }
    if (term !== 1 && term !== 2) {
      ui.message = "학기를 선택해 주세요.";
      render();
      return;
    }
    if (!isISODate(startDate)) {
      ui.message = "개강일을 선택해 주세요.";
      render();
      return;
    }
    state.settings = { year, term, startDate };
    state.blankSemester = false;
    ui.nextTerm = null;
    refreshDueDates();
    ui.planEditing = false;
    ui.week = clampWeek(academicWeek(startDate, seoulToday()));
    saveState();
    render();
  }
});

app.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.dataset.action === "toggle-task") {
    const task = state.tasks.find((item) => item.id === target.dataset.id);
    if (!task) return;
    task.completed = target.checked;
    saveState();
    render();
    return;
  }
  if (target.dataset.action === "toggle-home-block") {
    const id = target.dataset.id;
    if (!HOME_BLOCKS.some((block) => block.id === id)) return;
    ensureHome();
    const hidden = new Set(state.home.hidden);
    if (target.checked) hidden.delete(id);
    else hidden.add(id);
    state.home.hidden = [...hidden];
    saveState();
    render();
    return;
  }
  if (target.dataset.action === "toggle-goal") {
    const key = target.dataset.key;
    const goal = readGoal(key);
    if (!goal.text) return;
    storeGoal(key, goal.text, target.checked);
    saveState();
    render();
    return;
  }
  if (target.dataset.action === "toggle-todo") {
    const todo = (state.todos || []).find((item) => item.id === target.dataset.id);
    if (!todo) return;
    todo.completed = target.checked;
    saveState();
    render();
    return;
  }
  if (target.dataset.action === "toggle-relative") {
    const course = activeCourse();
    if (!course || !(target instanceof HTMLInputElement)) return;
    course.relative = target.checked;
    saveState();
    render();
    return;
  }
  if (target.id === "course-reflection" && target instanceof HTMLTextAreaElement) {
    const course = activeCourse();
    if (!course) return;
    course.reflection = target.value.slice(0, 800);
    saveState();
  }
  if (target.dataset.action === "target-grade") {
    const course = activeCourse();
    if (!course) return;
    course.targetGrade = target.value;
    saveState();
    updateAdvice(course);
  }
});

app.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === "campus-search" || target.id === "notice-search") {
    updateSearch(target, event.isComposing);
    return;
  }
  if (target.id === "break-goal") {
    ui.breakGoal = target.value;
    return;
  }
  if (target.id === "break-start" || target.id === "break-end") {
    if (target.id === "break-start") ui.breakStart = target.value;
    else ui.breakEnd = target.value;
    if (ui.breakPlan) {
      ui.breakPlan = null;
      render();
    }
    return;
  }
  if (target.id === "catchup-hours" || target.id === "catchup-days") {
    if (target.id === "catchup-hours") ui.catchupHours = target.value;
    else ui.catchupDays = target.value;
    if (ui.catchup) {
      ui.catchup = null;
      render();
    }
    return;
  }
  if (target.dataset.score) {
    const course = activeCourse();
    if (!course) return;
    const parsed = readScore(target.value);
    const note = document.querySelector("[role='alert']");
    if (!parsed.ok) {
      ui.message = "점수는 0부터 100 사이로 입력해 주세요.";
      if (!note) render();
      return;
    }
    course.scores[target.dataset.score] = parsed.score;
    ui.message = "";
    saveState();
    updateAdvice(course);
    if (note) note.remove();
  }
});

function updateSearch(target, composing) {
  if (target.id !== "campus-search" && target.id !== "notice-search") return;
  if (target.id === "campus-search") ui.campusQuery = target.value;
  if (target.id === "notice-search") ui.noticeQuery = target.value;
  if (composing) return;
  const box = document.getElementById(target.id === "campus-search" ? "campus-results" : "notice-results");
  if (!box) return;
  box.innerHTML = target.id === "campus-search" ? campusResultsHtml() : noticeResultsHtml();
}

function updateAdvice(course) {
  const advice = adviseGrade(course);
  const node = document.getElementById("grade-advice");
  if (!node) return;
  node.hidden = !advice.message;
  node.textContent = advice.message;
}

app.addEventListener("compositionend", (event) => {
  const target = event.target;
  if (target instanceof HTMLElement) updateSearch(target, false);
});

document.getElementById("timetable-file").addEventListener("change", (event) => {
  const input = event.target;
  const file = input.files && input.files[0];
  input.value = "";
  if (file) readTimetableShot(file);
});

app.addEventListener("dragover", (event) => {
  const zone = event.target instanceof Element ? event.target.closest("[data-drop='timetable']") : null;
  if (!zone) return;
  event.preventDefault();
  zone.classList.add("is-over");
});

app.addEventListener("dragleave", (event) => {
  const zone = event.target instanceof Element ? event.target.closest("[data-drop='timetable']") : null;
  if (!zone) return;
  zone.classList.remove("is-over");
});

app.addEventListener("drop", (event) => {
  const zone = event.target instanceof Element ? event.target.closest("[data-drop='timetable']") : null;
  if (!zone) return;
  event.preventDefault();
  zone.classList.remove("is-over");
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
  if (file) readTimetableShot(file);
});

document.getElementById("restore-file").addEventListener("change", async (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    const next = JSON.parse(await file.text());
    if (!next || !Array.isArray(next.courses) || !Array.isArray(next.tasks)) {
      toast("복원할 수 있는 파일이 아닙니다.");
      return;
    }
    state = {
      settings: next.settings || null,
      gradeScale: normalizeScale(next.gradeScale),
      courses: next.courses,
      tasks: next.tasks,
      todos: Array.isArray(next.todos) ? next.todos : [],
      goals: next.goals && typeof next.goals === "object" && !Array.isArray(next.goals) ? next.goals : {},
      goalSeeded: Boolean(next.goalSeeded),
      profile: next.profile || null,
      hintDismissed: Boolean(next.hintDismissed),
      sampleVersion: next.sampleVersion || 0,
      archives: Array.isArray(next.archives) ? next.archives : [],
      blankSemester: Boolean(next.blankSemester),
      home: next.home && typeof next.home === "object" ? next.home : state.home || null,
    };
    saveState();
    ui.week = null;
    render();
    toast("복원했습니다.");
  } catch {
    toast("파일을 읽지 못했습니다.");
  }
});

window.addEventListener("hashchange", () => {
  ui.message = "";
  ui.catchup = null;
  ui.syllabusDraft = null;
  ui.breakPlan = null;
  ui.confirmingNext = false;
  ui.archiveId = null;
  ui.editing = false;
  ui.draft = null;
  ui.confirmingDelete = false;
  document.getElementById("add-menu")?.removeAttribute("open");
  render();
});

loadShot();
if (!location.hash) location.hash = "#/";
const hasPhotoSample = state.courses.some((course) => course.name === "수질공학실험");
const staleSample = state.courses.some((course) => course.name === "토질 대체수업")
  || (hasPhotoSample && (state.settings && state.settings.year !== 2026 || state.sampleVersion !== 2));
const fictionalSample = state.courses.some((course) =>
  ["자료구조", "영어회화", "통계학", "디자인사고", "컴퓨터네트워크"].includes(course.name),
);
if (!state.blankSemester && (staleSample || (!hasPhotoSample && (!hasData() || fictionalSample)))) loadSample({ quiet: true });
else {
  seedGoalOnce();
  render();
}
