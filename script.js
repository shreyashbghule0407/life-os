/* ==========================================================================
   LIFE OS — CORE APPLICATION SCRIPT (WITH FIREBASE CLOUD SYNC)
   ========================================================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ==========================================================================
// PASTE YOUR FIREBASE CONFIG OBJECT BELOW (From Firebase Project Settings)
// ==========================================================================
const firebaseConfig = {
    apiKey: "AIzaSyDGHfw3pBcHBYqLeenuYcEpSzXk3KMF8VU",
    authDomain: "life-os-cloud.firebaseapp.com",
    projectId: "life-os-cloud",
    storageBucket: "life-os-cloud.firebasestorage.app",
    messagingSenderId: "913319215223",
    appId: "1:913319215223:web:02325bb1b1bc92d546c672",
    measurementId: "G-4VH2E02Z5Y"
};

// Initialize Firebase & Firestore Document Reference
let db = null;
let cloudDocRef = null;
let isApplyingRemoteUpdate = false;

try {
    if (firebaseConfig.apiKey !== "PASTE_YOUR_API_KEY_HERE") {
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        // Single cloud document shared across your phone & laptop
        cloudDocRef = doc(db, "life_os_data", "primary_user_state");
    }
} catch (err) {
    console.error("Firebase initialization error:", err);
}

const STORAGE_KEYS = {
    TASKS: "life_os_tasks_v1",
    HABITS: "life_os_habits_v1",
    STUDY: "life_os_study_v1",
    GOALS: "life_os_goals_v1",
    SETTINGS: "life_os_settings_v1"
};

const MOTIVATIONAL_QUOTES = [
    { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
    { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear" },
    { text: "Small daily improvements over time lead to stunning results.", author: "Robin Sharma" },
    { text: "Discipline is choosing between what you want now and what you want most.", author: "Abraham Lincoln" },
    { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
    { text: "The secret of getting ahead is getting started.", author: "Mark Twain" }
];

function getDateStringOffset(daysOffset = 0) {
    const date = new Date();
    date.setDate(date.getDate() + daysOffset);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function createDefaultHabits() {
    const yesterday = getDateStringOffset(-1);
    const twoDaysAgo = getDateStringOffset(-2);
    return [
        { id: "habit-1", name: "Morning walk", category: "Fitness", icon: "ri-walk-line", completedDates: [twoDaysAgo, yesterday] },
        { id: "habit-2", name: "Gym / Exercise", category: "Fitness", icon: "ri-heart-pulse-line", completedDates: [yesterday] },
        { id: "habit-3", name: "Python practice", category: "Learning", icon: "ri-code-s-slash-line", completedDates: [twoDaysAgo, yesterday] },
        { id: "habit-4", name: "Data Analytics learning", category: "Learning", icon: "ri-bar-chart-grouped-line", completedDates: [yesterday] },
        { id: "habit-5", name: "Reading", category: "Growth", icon: "ri-book-2-line", completedDates: [] },
        { id: "habit-6", name: "Meditation", category: "Mindfulness", icon: "ri-mental-health-line", completedDates: [yesterday] },
        { id: "habit-7", name: "Drinking sufficient water", category: "Health", icon: "ri-drop-line", completedDates: [twoDaysAgo, yesterday] }
    ];
}

function createDefaultSettings() {
    return {
        username: "Commander",
        role: "Here is your daily command overview.",
        theme: "dark"
    };
}

// Central Application State
let tasks = [];
let habits = createDefaultHabits();
let studySessions = [];
let goals = [];
let userSettings = createDefaultSettings();
let activeDateStr = getDateStringOffset(0);

let weeklyStudyChartInstance = null;
let subjectChartInstance = null;
let overviewChartInstance = null;

/* ==========================================================================
   0. HYBRID LOCAL + CLOUD PERSISTENCE LAYER
   ========================================================================== */
function loadFromLocalStorage() {
    try {
        const savedTasks = localStorage.getItem(STORAGE_KEYS.TASKS);
        if (savedTasks) tasks = JSON.parse(savedTasks);

        const savedHabits = localStorage.getItem(STORAGE_KEYS.HABITS);
        if (savedHabits) habits = JSON.parse(savedHabits);

        const savedStudy = localStorage.getItem(STORAGE_KEYS.STUDY);
        if (savedStudy) studySessions = JSON.parse(savedStudy);

        const savedGoals = localStorage.getItem(STORAGE_KEYS.GOALS);
        if (savedGoals) goals = JSON.parse(savedGoals);

        const savedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
        if (savedSettings) {
            userSettings = { ...createDefaultSettings(), ...JSON.parse(savedSettings) };
        }
    } catch (error) {
        console.error("Failed to load data from LocalStorage:", error);
    }
}

function saveToLocalStorage(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
        console.error(`Failed to save ${key} to LocalStorage:`, error);
    }
    // Push full state snapshot to Firebase Cloud whenever local state updates
    if (!isApplyingRemoteUpdate) {
        syncStateToCloud();
    }
}

async function syncStateToCloud() {
    if (!cloudDocRef) return;
    try {
        await setDoc(cloudDocRef, {
            tasks,
            habits,
            studySessions,
            goals,
            userSettings,
            updatedAt: Date.now()
        });
    } catch (error) {
        console.error("Cloud sync write failed:", error);
    }
}

function initCloudRealtimeListener() {
    if (!cloudDocRef) return;

    onSnapshot(
        cloudDocRef,
        (snapshot) => {
            if (!snapshot.exists()) {
                // First-time setup: push current local state up to Firestore
                syncStateToCloud();
                return;
            }

            const cloudData = snapshot.data();
            isApplyingRemoteUpdate = true;

            if (Array.isArray(cloudData.tasks)) {
                tasks = cloudData.tasks;
                localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
            }
            if (Array.isArray(cloudData.habits)) {
                habits = cloudData.habits;
                localStorage.setItem(STORAGE_KEYS.HABITS, JSON.stringify(habits));
            }
            if (Array.isArray(cloudData.studySessions)) {
                studySessions = cloudData.studySessions;
                localStorage.setItem(STORAGE_KEYS.STUDY, JSON.stringify(studySessions));
            }
            if (Array.isArray(cloudData.goals)) {
                goals = cloudData.goals;
                localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(goals));
            }
            if (cloudData.userSettings) {
                userSettings = { ...createDefaultSettings(), ...cloudData.userSettings };
                localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(userSettings));
            }

            // Re-render entire UI with incoming cloud changes
            applySettingsToUI();
            updateDateTime();
            renderTasks();
            renderHabits();
            renderStudyTracker();
            renderGoals();
            renderAnalytics();

            isApplyingRemoteUpdate = false;
        },
        (error) => {
            console.error("Cloud real-time listener error:", error);
        }
    );
}

/* ==========================================================================
   1. INITIALIZATION
   ========================================================================== */
document.addEventListener("DOMContentLoaded", () => {
    loadFromLocalStorage();

    initSettingsManager();
    initNavigation();
    initMobileSidebar();
    initDateTimeAndGreeting();
    loadDailyQuote();
    initTaskManager();
    initHabitTracker();
    initStudyTracker();
    initGoalsManager();
    renderAnalytics();

    // Start listening for real-time updates across devices
    initCloudRealtimeListener();
});

/* ==========================================================================
   2. SIDEBAR NAVIGATION & VIEW SWITCHING
   ========================================================================== */
function initNavigation() {
    const navButtons = document.querySelectorAll(".nav-item");
    const viewSections = document.querySelectorAll(".view-section");

    navButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const targetViewId = button.getAttribute("data-target");

            navButtons.forEach((btn) => btn.classList.remove("active"));
            viewSections.forEach((section) => section.classList.remove("active"));

            button.classList.add("active");
            const targetSection = document.getElementById(targetViewId);
            if (targetSection) {
                targetSection.classList.add("active");
            }

            if (targetViewId === "analytics") {
                renderAnalytics();
            }

            closeMobileSidebar();
        });
    });
}

/* ==========================================================================
   3. MOBILE SIDEBAR DRAWER CONTROLS
   ========================================================================== */
function initMobileSidebar() {
    const openBtn = document.getElementById("open-sidebar-btn");
    const closeBtn = document.getElementById("close-sidebar-btn");
    const overlay = document.getElementById("sidebar-overlay");

    if (openBtn) openBtn.addEventListener("click", openMobileSidebar);
    if (closeBtn) closeBtn.addEventListener("click", closeMobileSidebar);
    if (overlay) overlay.addEventListener("click", closeMobileSidebar);
}

function openMobileSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebar-overlay");
    if (sidebar) sidebar.classList.add("open");
    if (overlay) overlay.classList.add("active");
}

function closeMobileSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebar-overlay");
    if (sidebar) sidebar.classList.remove("open");
    if (overlay) overlay.classList.remove("active");
}

/* ==========================================================================
   4. LIVE CLOCK, CURRENT DATE & TIME-BASED GREETING
   ========================================================================== */
function initDateTimeAndGreeting() {
    updateDateTime();
    setInterval(updateDateTime, 1000);
}

function updateDateTime() {
    const now = new Date();

    const currentDayStr = getDateStringOffset(0);
    if (currentDayStr !== activeDateStr) {
        activeDateStr = currentDayStr;
        loadDailyQuote();
        renderHabits();
        renderStudyTracker();
        renderAnalytics();
    }

    const dateOptions = { weekday: "long", month: "short", day: "numeric", year: "numeric" };
    const formattedDate = now.toLocaleDateString("en-US", dateOptions);
    const formattedTime = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });

    const dateEl = document.getElementById("current-date");
    const clockEl = document.getElementById("live-clock");

    if (dateEl) dateEl.textContent = formattedDate;
    if (clockEl) clockEl.textContent = formattedTime;

    const hour = now.getHours();
    let greetingPrefix = "Good Evening";
    if (hour < 12) {
        greetingPrefix = "Good Morning";
    } else if (hour < 18) {
        greetingPrefix = "Good Afternoon";
    }

    const greetingEl = document.getElementById("dynamic-greeting");
    if (greetingEl) {
        greetingEl.textContent = `${greetingPrefix}, ${userSettings.username}`;
    }
}

/* ==========================================================================
   5. DAILY MOTIVATIONAL QUOTE
   ========================================================================== */
function loadDailyQuote() {
    const quoteEl = document.getElementById("daily-quote");
    const authorEl = document.getElementById("quote-author");

    if (!quoteEl || !authorEl) return;

    const dayOfMonth = new Date().getDate();
    const quoteIndex = dayOfMonth % MOTIVATIONAL_QUOTES.length;
    const selectedQuote = MOTIVATIONAL_QUOTES[quoteIndex];

    quoteEl.textContent = `"${selectedQuote.text}"`;
    authorEl.textContent = `— ${selectedQuote.author}`;
}

/* ==========================================================================
   6. DAILY TASK MANAGER
   ========================================================================== */
function initTaskManager() {
    const taskForm = document.getElementById("task-form");
    if (!taskForm) return;

    taskForm.addEventListener("submit", handleTaskFormSubmit);
    renderTasks();
}

function handleTaskFormSubmit(event) {
    event.preventDefault();

    const editIdInput = document.getElementById("task-edit-id");
    const titleInput = document.getElementById("task-title");
    const categoryInput = document.getElementById("task-category");
    const priorityInput = document.getElementById("task-priority");
    const submitBtn = document.getElementById("task-submit-btn");

    const title = titleInput.value.trim();
    if (!title) return;

    const editId = editIdInput.value;

    if (editId) {
        const taskIndex = tasks.findIndex((t) => t.id === editId);
        if (taskIndex !== -1) {
            tasks[taskIndex].title = title;
            tasks[taskIndex].category = categoryInput.value;
            tasks[taskIndex].priority = priorityInput.value;
        }
        editIdInput.value = "";
        submitBtn.innerHTML = '<i class="ri-add-line"></i> Add Task';
    } else {
        const newTask = {
            id: Date.now().toString(),
            title: title,
            category: categoryInput.value,
            priority: priorityInput.value,
            completed: false
        };
        tasks.unshift(newTask);
    }

    titleInput.value = "";
    saveToLocalStorage(STORAGE_KEYS.TASKS, tasks);
    renderTasks();
    renderAnalytics();
}

function toggleTaskComplete(taskId) {
    const task = tasks.find((t) => t.id === taskId);
    if (task) {
        task.completed = !task.completed;
        saveToLocalStorage(STORAGE_KEYS.TASKS, tasks);
        renderTasks();
        renderAnalytics();
    }
}

function startEditTask(taskId) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    document.getElementById("task-edit-id").value = task.id;
    document.getElementById("task-title").value = task.title;
    document.getElementById("task-category").value = task.category;
    document.getElementById("task-priority").value = task.priority;

    const submitBtn = document.getElementById("task-submit-btn");
    submitBtn.innerHTML = '<i class="ri-save-line"></i> Update Task';
    document.getElementById("task-title").focus();
}

function deleteTask(taskId) {
    tasks = tasks.filter((t) => t.id !== taskId);

    const editIdInput = document.getElementById("task-edit-id");
    if (editIdInput.value === taskId) {
        editIdInput.value = "";
        document.getElementById("task-title").value = "";
        document.getElementById("task-submit-btn").innerHTML = '<i class="ri-add-line"></i> Add Task';
    }

    saveToLocalStorage(STORAGE_KEYS.TASKS, tasks);
    renderTasks();
    renderAnalytics();
}

function renderTasks() {
    const pendingListEl = document.getElementById("pending-tasks-list");
    const completedListEl = document.getElementById("completed-tasks-list");
    const pendingCountEl = document.getElementById("pending-tasks-count");
    const completedCountEl = document.getElementById("completed-tasks-count");
    const completionRateEl = document.getElementById("task-completion-rate");

    if (!pendingListEl || !completedListEl) return;

    const pendingTasks = tasks.filter((t) => !t.completed);
    const completedTasks = tasks.filter((t) => t.completed);

    pendingCountEl.textContent = pendingTasks.length;
    completedCountEl.textContent = completedTasks.length;

    const totalTasks = tasks.length;
    const completionPercent = totalTasks === 0 ? 0 : Math.round((completedTasks.length / totalTasks) * 100);
    completionRateEl.textContent = `${completionPercent}%`;

    if (pendingTasks.length === 0) {
        pendingListEl.innerHTML = '<li class="empty-state">No pending tasks. Add one above!</li>';
    } else {
        pendingListEl.innerHTML = pendingTasks.map((task) => createTaskHTML(task)).join("");
    }

    if (completedTasks.length === 0) {
        completedListEl.innerHTML = '<li class="empty-state">No completed tasks yet.</li>';
    } else {
        completedListEl.innerHTML = completedTasks.map((task) => createTaskHTML(task)).join("");
    }

    updateDashboardTasks(pendingTasks, completedTasks.length, totalTasks, completionPercent);
}

function createTaskHTML(task) {
    const priorityClass = `badge-${task.priority.toLowerCase()}`;
    const completedClass = task.completed ? "completed" : "";
    const checkedAttr = task.completed ? "checked" : "";

    return `
        <li class="task-item ${completedClass}">
            <div class="task-left">
                <input 
                    type="checkbox" 
                    class="task-checkbox" 
                    ${checkedAttr} 
                    onchange="toggleTaskComplete('${task.id}')"
                    aria-label="Mark task complete"
                >
                <div>
                    <div class="task-title-text">${escapeHTML(task.title)}</div>
                    <div class="task-meta">
                        <span class="badge ${priorityClass}">${task.priority}</span>
                        <span class="badge badge-category">${task.category}</span>
                    </div>
                </div>
            </div>
            <div class="task-actions">
                <button class="btn btn-secondary btn-sm" onclick="startEditTask('${task.id}')" title="Edit Task">
                    <i class="ri-pencil-line"></i>
                </button>
                <button class="btn btn-danger btn-sm" onclick="deleteTask('${task.id}')" title="Delete Task">
                    <i class="ri-delete-bin-line"></i>
                </button>
            </div>
        </li>
    `;
}

function updateDashboardTasks(pendingTasks, completedCount, totalCount, completionPercent) {
    const dashCountEl = document.getElementById("dash-tasks-count");
    const dashPercentEl = document.getElementById("dash-tasks-percent");
    const dashPriorityListEl = document.getElementById("dash-priority-tasks");

    if (dashCountEl) dashCountEl.textContent = `${completedCount} / ${totalCount}`;
    if (dashPercentEl) dashPercentEl.textContent = `${completionPercent}% completion rate`;

    if (dashPriorityListEl) {
        if (pendingTasks.length === 0) {
            dashPriorityListEl.innerHTML = '<li class="empty-state">No pending tasks for today.</li>';
        } else {
            const priorityWeight = { High: 1, Medium: 2, Low: 3 };
            const topTasks = [...pendingTasks]
                .sort((a, b) => priorityWeight[a.priority] - priorityWeight[b.priority])
                .slice(0, 4);

            dashPriorityListEl.innerHTML = topTasks
                .map(
                    (task) => `
                    <li class="task-item">
                        <div class="task-left">
                            <span class="badge badge-${task.priority.toLowerCase()}">${task.priority}</span>
                            <span>${escapeHTML(task.title)}</span>
                        </div>
                        <span class="muted-text">${task.category}</span>
                    </li>
                `
                )
                .join("");
        }
    }
}

/* ==========================================================================
   7. HABIT TRACKER
   ========================================================================== */
function initHabitTracker() {
    renderHabits();
}

function toggleHabitToday(habitId) {
    const today = getDateStringOffset(0);
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;

    if (habit.completedDates.includes(today)) {
        habit.completedDates = habit.completedDates.filter((date) => date !== today);
    } else {
        habit.completedDates.push(today);
    }

    saveToLocalStorage(STORAGE_KEYS.HABITS, habits);
    renderHabits();
    renderAnalytics();
}

function calculateHabitStreak(completedDates) {
    let streak = 0;
    const today = getDateStringOffset(0);
    const yesterday = getDateStringOffset(-1);

    let offset = completedDates.includes(today) ? 0 : completedDates.includes(yesterday) ? -1 : null;
    if (offset === null) return 0;

    while (completedDates.includes(getDateStringOffset(offset))) {
        streak++;
        offset--;
    }

    return streak;
}

function getLast7DaysStatus(completedDates) {
    const days = [];
    for (let i = -6; i <= 0; i++) {
        const dateStr = getDateStringOffset(i);
        days.push(completedDates.includes(dateStr));
    }
    return days;
}

function renderHabits() {
    const container = document.getElementById("habits-container");
    const rateEl = document.getElementById("habit-completion-rate");
    const progressBarEl = document.getElementById("habit-progress-bar");

    if (!container) return;

    const today = getDateStringOffset(0);
    let completedTodayCount = 0;

    container.innerHTML = habits
        .map((habit) => {
            const isDoneToday = habit.completedDates.includes(today);
            if (isDoneToday) completedTodayCount++;

            const streak = calculateHabitStreak(habit.completedDates);
            const last7Days = getLast7DaysStatus(habit.completedDates);
            const weeklyCount = last7Days.filter(Boolean).length;

            const dotsHTML = last7Days
                .map((done) => `<span class="week-dot ${done ? "filled" : ""}" title="${done ? "Completed" : "Missed"}"></span>`)
                .join("");

            return `
                <div class="card habit-card ${isDoneToday ? "done" : ""}">
                    <div class="habit-top">
                        <div class="habit-title-group">
                            <div class="habit-icon">
                                <i class="${habit.icon}"></i>
                            </div>
                            <div>
                                <h4>${escapeHTML(habit.name)}</h4>
                                <span class="muted-text">${habit.category}</span>
                            </div>
                        </div>
                        <button 
                            class="btn ${isDoneToday ? "btn-secondary" : "btn-primary"} btn-sm" 
                            onclick="toggleHabitToday('${habit.id}')"
                        >
                            <i class="${isDoneToday ? "ri-check-double-line" : "ri-checkbox-blank-circle-line"}"></i>
                            ${isDoneToday ? "Done" : "Check In"}
                        </button>
                    </div>

                    <div class="habit-stats-row">
                        <span class="streak-badge">
                            <i class="ri-fire-fill"></i> ${streak} day streak
                        </span>
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span>${weeklyCount}/7d</span>
                            <div class="week-dots">${dotsHTML}</div>
                        </div>
                    </div>
                </div>
            `;
        })
        .join("");

    const totalHabits = habits.length;
    const completionPercent = totalHabits === 0 ? 0 : Math.round((completedTodayCount / totalHabits) * 100);

    if (rateEl) rateEl.textContent = `${completionPercent}%`;
    if (progressBarEl) progressBarEl.style.width = `${completionPercent}%`;

    updateDashboardHabits(completedTodayCount, totalHabits, completionPercent);
}

function updateDashboardHabits(completedCount, totalCount, completionPercent) {
    const dashPercentEl = document.getElementById("dash-habits-percent");
    const dashCountEl = document.getElementById("dash-habits-count");

    if (dashPercentEl) dashPercentEl.textContent = `${completionPercent}%`;
    if (dashCountEl) dashCountEl.textContent = `${completedCount} / ${totalCount} completed today`;
}

/* ==========================================================================
   8. STUDY TRACKER
   ========================================================================== */
function initStudyTracker() {
    const studyForm = document.getElementById("study-form");
    if (!studyForm) return;

    studyForm.addEventListener("submit", handleStudyFormSubmit);
    renderStudyTracker();
}

function handleStudyFormSubmit(event) {
    event.preventDefault();

    const subjectInput = document.getElementById("study-subject");
    const durationInput = document.getElementById("study-duration");
    const notesInput = document.getElementById("study-notes");

    const durationMinutes = parseInt(durationInput.value, 10);
    if (isNaN(durationMinutes) || durationMinutes <= 0) return;

    const newSession = {
        id: Date.now().toString(),
        subject: subjectInput.value,
        durationMinutes: durationMinutes,
        notes: notesInput.value.trim(),
        date: getDateStringOffset(0)
    };

    studySessions.unshift(newSession);

    durationInput.value = "";
    notesInput.value = "";

    saveToLocalStorage(STORAGE_KEYS.STUDY, studySessions);
    renderStudyTracker();
    renderAnalytics();
}

function deleteStudySession(sessionId) {
    studySessions = studySessions.filter((s) => s.id !== sessionId);
    saveToLocalStorage(STORAGE_KEYS.STUDY, studySessions);
    renderStudyTracker();
    renderAnalytics();
}

function renderStudyTracker() {
    const historyListEl = document.getElementById("study-history-list");
    const todayTotalEl = document.getElementById("study-today-total");
    const weekTotalEl = document.getElementById("study-week-total");
    const topSubjectEl = document.getElementById("study-top-subject");

    if (!historyListEl) return;

    const todayStr = getDateStringOffset(0);
    const sevenDaysAgoStr = getDateStringOffset(-6);

    const todaySessions = studySessions.filter((s) => s.date === todayStr);
    const weekSessions = studySessions.filter((s) => s.date >= sevenDaysAgoStr);

    const todayMinutes = todaySessions.reduce((sum, s) => sum + s.durationMinutes, 0);
    const weekMinutes = weekSessions.reduce((sum, s) => sum + s.durationMinutes, 0);

    const todayHours = (todayMinutes / 60).toFixed(1);
    const weekHours = (weekMinutes / 60).toFixed(1);

    if (todayTotalEl) todayTotalEl.textContent = `${todayHours} hrs`;
    if (weekTotalEl) weekTotalEl.textContent = `${weekHours} hrs`;

    const subjectTotals = {};
    studySessions.forEach((s) => {
        subjectTotals[s.subject] = (subjectTotals[s.subject] || 0) + s.durationMinutes;
    });

    let topSubject = "—";
    let maxMinutes = 0;
    for (const [subject, mins] of Object.entries(subjectTotals)) {
        if (mins > maxMinutes) {
            maxMinutes = mins;
            topSubject = subject;
        }
    }
    if (topSubjectEl) topSubjectEl.textContent = topSubject;

    if (studySessions.length === 0) {
        historyListEl.innerHTML = '<li class="empty-state">No study sessions recorded yet.</li>';
    } else {
        historyListEl.innerHTML = studySessions
            .map(
                (session) => `
                <li class="task-item">
                    <div class="task-left">
                        <span class="badge badge-category">${escapeHTML(session.subject)}</span>
                        <div>
                            <div class="task-title-text">
                                <strong>${session.durationMinutes} mins</strong>
                                ${session.notes ? ` — ${escapeHTML(session.notes)}` : ""}
                            </div>
                            <div class="task-meta">
                                <span class="muted-text"><i class="ri-calendar-line"></i> ${session.date}</span>
                            </div>
                        </div>
                    </div>
                    <button class="btn btn-danger btn-sm" onclick="deleteStudySession('${session.id}')" title="Delete Session">
                        <i class="ri-delete-bin-line"></i>
                    </button>
                </li>
            `
            )
            .join("");
    }

    updateDashboardStudy(todayHours, todaySessions.length);
}

function updateDashboardStudy(todayHours, todaySessionCount) {
    const dashHoursEl = document.getElementById("dash-study-hours");
    const dashSessionsEl = document.getElementById("dash-study-sessions");
    const dashRecentListEl = document.getElementById("dash-recent-studies");

    if (dashHoursEl) dashHoursEl.textContent = `${todayHours} hrs`;
    if (dashSessionsEl) {
        dashSessionsEl.textContent = `${todaySessionCount} ${todaySessionCount === 1 ? "session" : "sessions"} logged`;
    }

    if (dashRecentListEl) {
        if (studySessions.length === 0) {
            dashRecentListEl.innerHTML = '<li class="empty-state">No study sessions logged yet.</li>';
        } else {
            dashRecentListEl.innerHTML = studySessions
                .slice(0, 4)
                .map(
                    (session) => `
                    <li class="task-item">
                        <div class="task-left">
                            <span class="badge badge-category">${escapeHTML(session.subject)}</span>
                            <span>${session.notes ? escapeHTML(session.notes) : "Focused Study Session"}</span>
                        </div>
                        <span class="accent-teal" style="font-weight: 600;">${session.durationMinutes}m</span>
                    </li>
                `
                )
                .join("");
        }
    }
}

/* ==========================================================================
   9. GOALS MANAGEMENT
   ========================================================================== */
function initGoalsManager() {
    const goalForm = document.getElementById("goal-form");
    if (!goalForm) return;

    const deadlineInput = document.getElementById("goal-deadline");
    if (deadlineInput && !deadlineInput.value) {
        deadlineInput.value = getDateStringOffset(30);
    }

    goalForm.addEventListener("submit", handleGoalFormSubmit);
    renderGoals();
}

function handleGoalFormSubmit(event) {
    event.preventDefault();

    const titleInput = document.getElementById("goal-title");
    const typeInput = document.getElementById("goal-type");
    const deadlineInput = document.getElementById("goal-deadline");

    const title = titleInput.value.trim();
    if (!title || !deadlineInput.value) return;

    const newGoal = {
        id: Date.now().toString(),
        title: title,
        type: typeInput.value,
        deadline: deadlineInput.value,
        progress: 0
    };

    goals.unshift(newGoal);

    titleInput.value = "";
    deadlineInput.value = getDateStringOffset(30);

    saveToLocalStorage(STORAGE_KEYS.GOALS, goals);
    renderGoals();
    renderAnalytics();
}

function updateGoalProgress(goalId, newProgressValue) {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return;

    const clamped = Math.max(0, Math.min(100, parseInt(newProgressValue, 10) || 0));
    goal.progress = clamped;

    saveToLocalStorage(STORAGE_KEYS.GOALS, goals);
    renderGoals();
    renderAnalytics();
}

function deleteGoal(goalId) {
    goals = goals.filter((g) => g.id !== goalId);
    saveToLocalStorage(STORAGE_KEYS.GOALS, goals);
    renderGoals();
    renderAnalytics();
}

function getDeadlineBadgeText(deadlineStr, isCompleted) {
    if (isCompleted) {
        return '<span class="accent-teal"><i class="ri-checkbox-circle-fill"></i> Completed!</span>';
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(deadlineStr + "T00:00:00");

    const diffMs = target - today;
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays > 1) return `<span class="muted-text"><i class="ri-time-line"></i> ${diffDays} days left</span>`;
    if (diffDays === 1) return `<span class="accent-purple"><i class="ri-time-line"></i> Due tomorrow</span>`;
    if (diffDays === 0) return `<span style="color: var(--warning);"><i class="ri-alarm-warning-line"></i> Due today</span>`;
    return `<span class="danger-text"><i class="ri-error-warning-line"></i> Overdue by ${Math.abs(diffDays)}d</span>`;
}

function renderGoals() {
    const container = document.getElementById("goals-container");
    if (!container) return;

    if (goals.length === 0) {
        container.innerHTML = '<p class="empty-state">No goals created yet. Set your first milestone above!</p>';
        updateDashboardGoals(0, 0);
        return;
    }

    container.innerHTML = goals
        .map((goal) => {
            const isCompleted = goal.progress === 100;
            const typeBadgeClass = goal.type === "Short-Term" ? "badge-short" : "badge-long";
            const statusText = getDeadlineBadgeText(goal.deadline, isCompleted);

            return `
                <div class="card goal-card ${isCompleted ? "completed-goal" : ""}">
                    <div>
                        <div class="goal-header">
                            <div class="goal-badges">
                                <span class="badge ${typeBadgeClass}">${goal.type}</span>
                                <span class="muted-text" style="font-size: 0.78rem;">Target: ${goal.deadline}</span>
                            </div>
                            <button class="btn btn-danger btn-sm" onclick="deleteGoal('${goal.id}')" title="Delete Goal">
                                <i class="ri-delete-bin-line"></i>
                            </button>
                        </div>
                        <h3 style="font-size: 1.05rem;">${escapeHTML(goal.title)}</h3>
                    </div>

                    <div class="goal-progress-section">
                        <div class="goal-progress-labels">
                            <span class="muted-text">Progress</span>
                            <span class="${isCompleted ? "accent-teal" : "accent-purple"}">${goal.progress}%</span>
                        </div>
                        <div class="progress-bar-container">
                            <div class="progress-bar-fill" style="width: ${goal.progress}%;"></div>
                        </div>
                        <input 
                            type="range" 
                            class="goal-slider" 
                            min="0" 
                            max="100" 
                            step="5" 
                            value="${goal.progress}" 
                            onchange="updateGoalProgress('${goal.id}', this.value)"
                            aria-label="Adjust goal progress percentage"
                        >
                    </div>

                    <div class="goal-footer">
                        ${statusText}
                        ${
                            !isCompleted
                                ? `<button class="btn btn-secondary btn-sm" onclick="updateGoalProgress('${goal.id}', ${goal.progress + 10})">+10%</button>`
                                : `<span class="badge badge-low">Achieved</span>`
                        }
                    </div>
                </div>
            `;
        })
        .join("");

    const activeGoalsCount = goals.filter((g) => g.progress < 100).length;
    const totalProgressSum = goals.reduce((sum, g) => sum + g.progress, 0);
    const avgProgress = Math.round(totalProgressSum / goals.length);

    updateDashboardGoals(activeGoalsCount, avgProgress);
}

function updateDashboardGoals(activeCount, avgProgress) {
    const dashActiveEl = document.getElementById("dash-active-goals");
    const dashAvgEl = document.getElementById("dash-avg-goal-progress");

    if (dashActiveEl) dashActiveEl.textContent = activeCount;
    if (dashAvgEl) dashAvgEl.textContent = `${avgProgress}% average progress`;
}

/* ==========================================================================
   10. PERFORMANCE ANALYTICS & CHART.JS VISUALIZATIONS
   ========================================================================== */
function renderAnalytics() {
    if (typeof Chart === "undefined") return;

    const todayStr = getDateStringOffset(0);
    const isLight = document.body.classList.contains("light-theme");
    const textColor = isLight ? "#646877" : "#9295A1";
    const gridColor = isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.06)";

    const completedTasksCount = tasks.filter((t) => t.completed).length;
    const taskRate = tasks.length === 0 ? 0 : Math.round((completedTasksCount / tasks.length) * 100);

    const completedHabitsToday = habits.filter((h) => h.completedDates.includes(todayStr)).length;
    const habitRate = habits.length === 0 ? 0 : Math.round((completedHabitsToday / habits.length) * 100);

    const avgGoalRate =
        goals.length === 0 ? 0 : Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length);

    const todayStudyMins = studySessions
        .filter((s) => s.date === todayStr)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
    const studyTargetScore = Math.min(100, Math.round((todayStudyMins / 120) * 100));

    const overallScore = Math.round(taskRate * 0.4 + habitRate * 0.4 + studyTargetScore * 0.2);
    const scoreEl = document.getElementById("overall-productivity-score");
    if (scoreEl) scoreEl.textContent = `${overallScore} / 100`;

    // Chart 1: Weekly Study Hours
    const weeklyCanvas = document.getElementById("weeklyStudyChart");
    if (weeklyCanvas) {
        if (weeklyStudyChartInstance) weeklyStudyChartInstance.destroy();

        const dayLabels = [];
        const dailyHoursData = [];

        for (let i = -6; i <= 0; i++) {
            const dStr = getDateStringOffset(i);
            const dateObj = new Date(dStr + "T00:00:00");
            dayLabels.push(dateObj.toLocaleDateString("en-US", { weekday: "short" }));

            const minsForDay = studySessions
                .filter((s) => s.date === dStr)
                .reduce((sum, s) => sum + s.durationMinutes, 0);
            dailyHoursData.push(Number((minsForDay / 60).toFixed(2)));
        }

        weeklyStudyChartInstance = new Chart(weeklyCanvas, {
            type: "bar",
            data: {
                labels: dayLabels,
                datasets: [
                    {
                        label: "Study Hours",
                        data: dailyHoursData,
                        backgroundColor: "rgba(139, 124, 255, 0.75)",
                        borderColor: "#8B7CFF",
                        borderWidth: 1,
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { color: textColor }, grid: { color: gridColor } },
                    x: { ticks: { color: textColor }, grid: { display: false } }
                }
            }
        });
    }

    // Chart 2: Subject Distribution
    const subjectCanvas = document.getElementById("subjectDistributionChart");
    if (subjectCanvas) {
        if (subjectChartInstance) subjectChartInstance.destroy();

        const subjectMap = {};
        studySessions.forEach((s) => {
            subjectMap[s.subject] = (subjectMap[s.subject] || 0) + s.durationMinutes;
        });

        const hasData = Object.keys(subjectMap).length > 0;
        const labels = hasData ? Object.keys(subjectMap) : ["No Study Data Yet"];
        const values = hasData ? Object.values(subjectMap) : [1];
        const colors = hasData
            ? ["#8B7CFF", "#43C6AC", "#FFB74D", "#FF5C75", "#4FC3F7", "#BA68C8"]
            : ["rgba(146, 149, 161, 0.25)"];

        subjectChartInstance = new Chart(subjectCanvas, {
            type: "doughnut",
            data: {
                labels: labels,
                datasets: [{ data: values, backgroundColor: colors, borderWidth: 0 }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "68%",
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: { color: textColor, boxWidth: 12, padding: 14 }
                    }
                }
            }
        });
    }

    // Chart 3: Task, Habit & Goal Completion Overview
    const overviewCanvas = document.getElementById("productivityOverviewChart");
    if (overviewCanvas) {
        if (overviewChartInstance) overviewChartInstance.destroy();

        overviewChartInstance = new Chart(overviewCanvas, {
            type: "bar",
            data: {
                labels: ["Tasks Done", "Daily Habits", "Goal Progress", "Study Focus"],
                datasets: [
                    {
                        label: "Completion %",
                        data: [taskRate, habitRate, avgGoalRate, studyTargetScore],
                        backgroundColor: [
                            "rgba(139, 124, 255, 0.8)",
                            "rgba(67, 198, 172, 0.8)",
                            "rgba(79, 195, 247, 0.8)",
                            "rgba(255, 183, 77, 0.8)"
                        ],
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: { color: textColor, callback: (val) => `${val}%` },
                        grid: { color: gridColor }
                    },
                    x: { ticks: { color: textColor }, grid: { display: false } }
                }
            }
        });
    }
}

/* ==========================================================================
   11. SYSTEM SETTINGS & DEMO DATA LOADER
   ========================================================================== */
function initSettingsManager() {
    applySettingsToUI();

    const profileForm = document.getElementById("profile-form");
    const themeToggleBtn = document.getElementById("theme-toggle-btn");
    const loadDemoBtn = document.getElementById("load-demo-btn");
    const resetDataBtn = document.getElementById("reset-data-btn");

    if (profileForm) {
        profileForm.addEventListener("submit", (event) => {
            event.preventDefault();
            const nameInput = document.getElementById("settings-username");
            const roleInput = document.getElementById("settings-role");

            const newName = nameInput.value.trim();
            if (newName) {
                userSettings.username = newName;
            }
            userSettings.role = roleInput.value.trim() || "Here is your daily command overview.";

            saveToLocalStorage(STORAGE_KEYS.SETTINGS, userSettings);
            applySettingsToUI();
            updateDateTime();

            const submitBtn = profileForm.querySelector("button[type='submit']");
            const originalHTML = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="ri-check-line"></i> Saved!';
            setTimeout(() => {
                submitBtn.innerHTML = originalHTML;
            }, 1500);
        });
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener("click", () => {
            userSettings.theme = userSettings.theme === "dark" ? "light" : "dark";
            saveToLocalStorage(STORAGE_KEYS.SETTINGS, userSettings);
            applySettingsToUI();
            renderAnalytics();
        });
    }

    if (loadDemoBtn) {
        loadDemoBtn.addEventListener("click", populateDemoData);
    }

    if (resetDataBtn) {
        resetDataBtn.addEventListener("click", () => {
            const confirmed = confirm(
                "Are you sure you want to reset ALL LIFE OS data? This will permanently clear your tasks, habits, study logs, and goals."
            );
            if (!confirmed) return;

            Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));

            tasks = [];
            habits = createDefaultHabits();
            studySessions = [];
            goals = [];
            userSettings = createDefaultSettings();

            syncStateToCloud();
            applySettingsToUI();
            updateDateTime();
            renderTasks();
            renderHabits();
            renderStudyTracker();
            renderGoals();
            renderAnalytics();
        });
    }
}

function populateDemoData() {
    const today = getDateStringOffset(0);
    const yesterday = getDateStringOffset(-1);
    const twoDaysAgo = getDateStringOffset(-2);
    const fourDaysAgo = getDateStringOffset(-4);

    tasks = [
        { id: "t-1", title: "Build SQL Customer Churn Cohort Query", category: "Study", priority: "High", completed: false },
        { id: "t-2", title: "Complete 45-minute Strength Workout", category: "Fitness", priority: "Medium", completed: true },
        { id: "t-3", title: "Clean & Validate Retail Sales CSV in Pandas", category: "Work", priority: "High", completed: false },
        { id: "t-4", title: "Read 20 pages of Atomic Habits", category: "Personal", priority: "Low", completed: true }
    ];

    habits = createDefaultHabits();
    habits[0].completedDates.push(today);
    habits[2].completedDates.push(today);
    habits[6].completedDates.push(today);

    studySessions = [
        { id: "s-1", subject: "Python", durationMinutes: 90, notes: "Pandas DataFrames & GroupBy Aggregations", date: today },
        { id: "s-2", subject: "SQL", durationMinutes: 60, notes: "Window Functions & CTEs", date: yesterday },
        { id: "s-3", subject: "Power BI", durationMinutes: 75, notes: "DAX Measures & KPI Cards", date: twoDaysAgo },
        { id: "s-4", subject: "Excel", durationMinutes: 45, notes: "Pivot Tables & XLOOKUP", date: fourDaysAgo }
    ];

    goals = [
        { id: "g-1", title: "Complete 5 End-to-End Data Analytics Projects", type: "Short-Term", deadline: getDateStringOffset(25), progress: 65 },
        { id: "g-2", title: "Master Python, SQL & Power BI Stack", type: "Long-Term", deadline: getDateStringOffset(90), progress: 45 },
        { id: "g-3", title: "Maintain 30-Day Morning Walk Streak", type: "Short-Term", deadline: getDateStringOffset(15), progress: 100 }
    ];

    saveToLocalStorage(STORAGE_KEYS.TASKS, tasks);
    saveToLocalStorage(STORAGE_KEYS.HABITS, habits);
    saveToLocalStorage(STORAGE_KEYS.STUDY, studySessions);
    saveToLocalStorage(STORAGE_KEYS.GOALS, goals);

    renderTasks();
    renderHabits();
    renderStudyTracker();
    renderGoals();
    renderAnalytics();

    const loadDemoBtn = document.getElementById("load-demo-btn");
    if (loadDemoBtn) {
        const orig = loadDemoBtn.innerHTML;
        loadDemoBtn.innerHTML = '<i class="ri-check-line"></i> Loaded!';
        setTimeout(() => (loadDemoBtn.innerHTML = orig), 1500);
    }
}

function applySettingsToUI() {
    if (userSettings.theme === "light") {
        document.body.classList.add("light-theme");
    } else {
        document.body.classList.remove("light-theme");
    }

    const themeToggleBtn = document.getElementById("theme-toggle-btn");
    if (themeToggleBtn) {
        themeToggleBtn.innerHTML =
            userSettings.theme === "light"
                ? '<i class="ri-moon-line"></i> Switch to Dark Mode'
                : '<i class="ri-sun-line"></i> Switch to Light Mode';
    }

    const headerNameEl = document.getElementById("header-username");
    const headerAvatarEl = document.getElementById("header-avatar");
    const dashSubtitleEl = document.querySelector("#dashboard .subtitle");

    if (headerNameEl) headerNameEl.textContent = userSettings.username;
    if (headerAvatarEl) {
        headerAvatarEl.textContent = userSettings.username.charAt(0).toUpperCase();
    }
    if (dashSubtitleEl) {
        dashSubtitleEl.textContent = userSettings.role;
    }

    const nameInput = document.getElementById("settings-username");
    const roleInput = document.getElementById("settings-role");
    if (nameInput) nameInput.value = userSettings.username;
    if (roleInput) roleInput.value = userSettings.role;
}

function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

// Expose functions called from inline HTML onclick/onchange attributes to global window scope
window.toggleTaskComplete = toggleTaskComplete;
window.startEditTask = startEditTask;
window.deleteTask = deleteTask;
window.toggleHabitToday = toggleHabitToday;
window.deleteStudySession = deleteStudySession;
window.updateGoalProgress = updateGoalProgress;
window.deleteGoal = deleteGoal;