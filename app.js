const STORAGE_KEY = "tf_tasks"; // LocalStorage key name

/**
 * loadTasks – Reads tasks from localStorage and parses JSON.
 * If nothing is stored yet, returns an empty array.
 * @returns {Array} Array of task objects
 */
function loadTasks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

/**
 * saveTasks – Converts the tasks array to JSON and writes to localStorage.
 * @param {Array} tasks - The current tasks array to persist
 */
function saveTasks(tasks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// Our in-memory tasks array, initialised from localStorage on page load.
let tasks = loadTasks();

/* A variable to track which task ID is pending deletion (used by modal). */
let pendingDeleteId = null;

/* A variable to track which task is being viewed in the detail modal. */
let viewingTaskId = null;

/**
 * generateId – Returns a unique ID string using timestamp + random number.
 * @returns {string} Unique ID like "tf_1711234567890_42"
 */
function generateId() {
  return `tf_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

/**
 * formatDate – Converts an ISO date string (YYYY-MM-DD) to a readable format.
 * @param {string} dateStr - Date in "YYYY-MM-DD" format
 * @returns {string} Formatted date like "23 Mar 2026" or "" if none
 */
function formatDate(dateStr) {
  if (!dateStr) return "";
  // Create date at noon to avoid timezone shift issues
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * isOverdue – Checks if a task's due date is in the past.
 * @param {string} dateStr - Due date string "YYYY-MM-DD"
 * @returns {boolean}
 */
function isOverdue(dateStr) {
  if (!dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0); // Compare dates, not times
  const due = new Date(dateStr + "T00:00:00");
  return due < today;
}

/**
 * getCategoryEmoji – Returns an emoji for a category string.
 * @param {string} cat - Category value
 * @returns {string} Emoji character
 */
function getCategoryEmoji(cat) {
  const map = { general: "🗂", work: "💼", personal: "🏠", study: "📚", health: "🏃", finance: "💰" };
  return map[cat] || "🗂";
}

/**
 * showToast – Displays a Bootstrap toast with a given message and type.
 * @param {string} message - Text to display
 * @param {string} type    - "success" | "error" | "info"
 */
function showToast(message, type = "success") {
  const toastEl  = document.getElementById("appToast");
  const toastMsg = document.getElementById("toastMessage");

  // Update message text
  toastMsg.textContent = message;

  // Remove old type classes, add the new one
  toastEl.classList.remove("toast-success", "toast-error", "toast-info");
  toastEl.classList.add(`toast-${type}`);

  // Use Bootstrap's Toast class to show it
  const bsToast = bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 3000 });
  bsToast.show();
}



/**
 * updateStats – Counts tasks by status and priority, then updates the DOM.
 * Demonstrates: reduce() to tally up counts.
 */
function updateStats() {
  const total = tasks.length;

  // ✅ HIGHER-ORDER: reduce() to count completed tasks
  const completed = tasks.reduce((count, task) => {
    return task.completed ? count + 1 : count;
  }, 0);

  const pending = total - completed;

  // ✅ HIGHER-ORDER: filter() to get high-priority tasks, then .length
  const highPriority = tasks.filter(t => t.priority === "high").length;

  // Update DOM elements
  document.getElementById("statTotal").textContent     = total;
  document.getElementById("statPending").textContent   = pending;
  document.getElementById("statCompleted").textContent = completed;
  document.getElementById("statHigh").textContent      = highPriority;

  // Pulse animation on high priority counter when > 0
  const highEl = document.getElementById("statHigh");
  highEl.classList.toggle("stat-pulse", highPriority > 0);
}


/**
 * renderTasks – Clears the task list and re-renders based on current filter state.
 * Demonstrates: filter() for filtering, map() for rendering.
 */
function renderTasks() {
  const listEl       = document.getElementById("taskList");
  const emptyEl      = document.getElementById("emptyState");
  const countLabel   = document.getElementById("taskCountLabel");

  // Read current filter values
  const searchVal    = document.getElementById("searchInput").value.toLowerCase().trim();
  const statusFilter = document.getElementById("filterStatus").value;
  const prioFilter   = document.getElementById("filterPriority").value;
  const catFilter    = document.getElementById("filterCategory").value;

  // ── STEP A: Apply filters using filter() ─────────────────────
  // ✅ HIGHER-ORDER: filter() to narrow down tasks
  const filtered = tasks.filter(task => {
    // Search filter: check title and description
    const matchSearch = task.title.toLowerCase().includes(searchVal) ||
                        task.description.toLowerCase().includes(searchVal);

    // Status filter
    const matchStatus = statusFilter === "all" ||
                        (statusFilter === "completed" && task.completed) ||
                        (statusFilter === "pending" && !task.completed);

    // Priority filter
    const matchPrio = prioFilter === "all" || task.priority === prioFilter;

    // Category filter
    const matchCat = catFilter === "all" || task.category === catFilter;

    return matchSearch && matchStatus && matchPrio && matchCat;
  });

  

  // Sort: pending first, then by creation (newest first)
  const sorted = [...filtered].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  // Build HTML strings for each task card using map()
  const cardHTMLs = sorted.map(task => createTaskCardHTML(task));

  // ── STEP C: DOM Manipulation — replace list contents ──────────
  listEl.innerHTML = cardHTMLs.join(""); // Inject all card HTML at once

  // ── STEP D: Show/hide empty state ─────────────────────────────
  const isEmpty = sorted.length === 0;
  emptyEl.style.display = isEmpty ? "block" : "none";

  // Update count label
  if (tasks.length === 0) {
    countLabel.textContent = "No tasks yet. Add one above!";
  } else {
    countLabel.textContent = `Showing ${sorted.length} of ${tasks.length} task${tasks.length !== 1 ? "s" : ""}`;
  }

  // ── STEP E: Reattach event listeners after DOM rebuild ─────────
  attachCardListeners();

  // Always update stats too
  updateStats();
}

/**
 * createTaskCardHTML – Generates the HTML string for a single task card.
 * Pure function: takes a task object, returns an HTML string.
 * @param {Object} task - The task object
 * @returns {string} HTML markup
 */
function createTaskCardHTML(task) {
  const dueBadge = task.dueDate
    ? `<span class="task-badge badge-due ${isOverdue(task.dueDate) && !task.completed ? "overdue" : ""}">
         📅 ${formatDate(task.dueDate)}${isOverdue(task.dueDate) && !task.completed ? " ⚠️" : ""}
       </span>`
    : "";

  const reminderBadge = task.reminder
    ? `<span class="task-badge badge-reminder">🔔 Reminder</span>`
    : "";

  const checkedAttr = task.completed ? "checked" : "";
  const completedClass = task.completed ? "completed" : "";

  return `
    <article class="task-card priority-${task.priority} ${completedClass}" data-id="${task.id}">
      <!-- Checkbox to toggle completion -->
      <input type="checkbox"
             class="task-checkbox"
             ${checkedAttr}
             data-action="toggle"
             data-id="${task.id}"
             title="${task.completed ? "Mark as pending" : "Mark as complete"}"
             aria-label="Toggle task completion" />

      <!-- Task info block -->
      <div class="task-info">
        <h3 class="task-title">${escapeHTML(task.title)}</h3>
        <div class="task-meta">
          <span class="task-badge badge-priority-${task.priority}">
            ${getPriorityLabel(task.priority)}
          </span>
          <span class="task-badge badge-category">
            ${getCategoryEmoji(task.category)} ${capitalise(task.category)}
          </span>
          ${dueBadge}
          ${reminderBadge}
        </div>
      </div>

      <!-- Action buttons (View Details, Delete) -->
      <div class="task-actions">
        <button class="btn-task-action btn-view"
                data-action="view" data-id="${task.id}"
                title="View details" aria-label="View task details">
          <i class="bi bi-eye"></i>
        </button>
        <button class="btn-task-action btn-delete"
                data-action="delete" data-id="${task.id}"
                title="Delete task" aria-label="Delete task">
          <i class="bi bi-trash3"></i>
        </button>
      </div>
    </article>
  `;
}

/**
 * escapeHTML – Sanitizes a string to prevent XSS when inserting into innerHTML.
 * @param {string} str - Raw string
 * @returns {string} HTML-safe string
 */
function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/**
 * capitalise – Capitalises the first letter of a word.
 * @param {string} str
 * @returns {string}
 */
function capitalise(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * getPriorityLabel – Returns a formatted label for priority value.
 * @param {string} priority
 * @returns {string}
 */
function getPriorityLabel(priority) {
  const labels = { low: "🟢 Low", medium: "🟡 Medium", high: "🔴 High" };
  return labels[priority] || priority;
}



/**
 * attachCardListeners – Attaches a single delegated click listener to task list.
 * Uses event delegation: one listener handles all card buttons.
 */
function attachCardListeners() {
  const listEl = document.getElementById("taskList");

  // Remove previous listener to avoid duplicates (clone trick)
  const newList = listEl.cloneNode(true);
  listEl.parentNode.replaceChild(newList, listEl);

  // Attach a single click event listener to the container
  newList.addEventListener("click", handleCardClick);

  // Checkbox change uses a separate listener
  newList.addEventListener("change", handleCardChange);
}

/**
 * handleCardClick – Handles clicks on View/Delete buttons inside task cards.
 * Event handling: reads data-action and data-id attributes.
 * @param {Event} e - Click event
 */
function handleCardClick(e) {
  // Walk up the DOM to find button with data-action
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  const id     = btn.dataset.id;

  if (action === "view")   openDetailModal(id);
  if (action === "delete") openDeleteModal(id);
}

/**
 * handleCardChange – Handles checkbox changes (toggle task completion).
 * @param {Event} e - Change event
 */
function handleCardChange(e) {
  if (e.target.dataset.action !== "toggle") return;
  const id = e.target.dataset.id;
  toggleTaskComplete(id);
}



/**
 * addTask – Creates a new task object and adds it to the tasks array.
 * Demonstrates: object creation, array push, localStorage save.
 * @param {Object} taskData - Form data object
 */
function addTask(taskData) {
  // Build a task object
  const newTask = {
    id:          generateId(),
    title:       taskData.title,
    description: taskData.description,
    category:    taskData.category,
    dueDate:     taskData.dueDate,
    priority:    taskData.priority,
    reminder:    taskData.reminder,
    completed:   false,
    createdAt:   Date.now()   // Unix timestamp for sorting
  };

  // Add to the array (mutable push)
  tasks.push(newTask);

  // Persist to localStorage
  saveTasks(tasks);

  // Re-render task list and update stats
  renderTasks();

  showToast("✅ Task added successfully!", "success");
}

/**
 * toggleTaskComplete – Flips the completed status of a task.
 * @param {string} id - Task ID
 */
function toggleTaskComplete(id) {
  // Find task by id using findIndex
  const idx = tasks.findIndex(t => t.id === id);
  if (idx === -1) return;

  tasks[idx].completed = !tasks[idx].completed;
  saveTasks(tasks);
  renderTasks();

  const msg = tasks[idx].completed ? "✅ Task marked complete!" : "🔄 Task marked pending.";
  showToast(msg, tasks[idx].completed ? "success" : "info");
}

/**
 * deleteTask – Removes a task from the array by its ID.
 * Demonstrates: filter() to create a new array without the deleted item.
 * @param {string} id - Task ID
 */
function deleteTask(id) {
  // ✅ HIGHER-ORDER: filter() creates a new array excluding the deleted task
  tasks = tasks.filter(t => t.id !== id);
  saveTasks(tasks);
  renderTasks();
  showToast("🗑️ Task deleted.", "error");
}

/**
 * clearAllTasks – Removes ALL tasks.
 */
function clearAllTasks() {
  tasks = [];
  saveTasks(tasks);
  renderTasks();
  showToast("🗑️ All tasks cleared.", "error");
}

/**
 * getTaskById – Finds and returns a task object by its ID.
 * @param {string} id
 * @returns {Object|undefined}
 */
function getTaskById(id) {
  return tasks.find(t => t.id === id); // Array.find() method
}


/**
 * openDetailModal – Shows the task detail Bootstrap modal for a specific task.
 * DOM manipulation: builds detail rows and injects into modal body.
 * @param {string} id - Task ID to show
 */
function openDetailModal(id) {
  const task = getTaskById(id);
  if (!task) return;

  viewingTaskId = id; // Track for the "Mark Complete" button

  // Build the modal body HTML
  const bodyEl = document.getElementById("modalBody");
  bodyEl.innerHTML = `
    <div class="detail-row">
      <span class="detail-label">Title</span>
      <span class="detail-value fw-semibold">${escapeHTML(task.title)}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Description</span>
      <span class="detail-value">${task.description ? escapeHTML(task.description) : "<em class='text-muted'>No description provided.</em>"}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Priority</span>
      <span class="detail-value">${getPriorityLabel(task.priority)}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Category</span>
      <span class="detail-value">${getCategoryEmoji(task.category)} ${capitalise(task.category)}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Due Date</span>
      <span class="detail-value">${task.dueDate ? formatDate(task.dueDate) : "—"}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Reminder</span>
      <span class="detail-value">${task.reminder ? "🔔 Yes" : "No"}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Status</span>
      <span class="detail-value">
        ${task.completed
          ? '<span class="badge bg-success">✅ Completed</span>'
          : '<span class="badge bg-warning text-dark">⏳ Pending</span>'}
      </span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Created</span>
      <span class="detail-value">${new Date(task.createdAt).toLocaleString()}</span>
    </div>
  `;

  // Show/hide the "Mark Complete" button
  const completeBtn = document.getElementById("modalCompleteBtn");
  if (task.completed) {
    completeBtn.textContent = "↩ Mark Pending";
    completeBtn.className = "btn btn-warning";
  } else {
    completeBtn.innerHTML = '<i class="bi bi-check-lg me-1"></i>Mark Complete';
    completeBtn.className = "btn btn-success";
  }

  // Show the Bootstrap modal
  const modal = new bootstrap.Modal(document.getElementById("taskDetailModal"));
  modal.show();
}

/**
 * openDeleteModal – Shows a confirmation dialog before deleting.
 * @param {string} id - Task ID to delete
 */
function openDeleteModal(id) {
  pendingDeleteId = id;
  const modal = new bootstrap.Modal(document.getElementById("confirmDeleteModal"));
  modal.show();
}



// Fallback quotes array (used if fetch fails or for offline mode)
const FALLBACK_QUOTES = [
  { q: "The secret of getting ahead is getting started.", a: "Mark Twain" },
  { q: "It does not matter how slowly you go as long as you do not stop.", a: "Confucius" },
  { q: "The only way to do great work is to love what you do.", a: "Steve Jobs" },
  { q: "Don't watch the clock; do what it does. Keep going.", a: "Sam Levenson" },
  { q: "Start where you are. Use what you have. Do what you can.", a: "Arthur Ashe" },
  { q: "Believe you can and you're halfway there.", a: "Theodore Roosevelt" },
  { q: "Act as if what you do makes a difference. It does.", a: "William James" },
];


async function fetchQuote() {
  const btn = document.getElementById("quoteBtn");
  const banner = document.getElementById("quoteBanner");
  const quoteText = document.getElementById("quoteText");
  const quoteAuthor = document.getElementById("quoteAuthor");

  // Visual feedback while loading
  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat me-1 spin"></i>Loading...';

  // Show the banner immediately with loading text
  banner.style.display = "block";
  quoteText.textContent = "Fetching a quote for you...";
  quoteAuthor.textContent = "";

  try {
    // ✅ FETCH API with async/await
    // Using a free, no-auth quote API
    const response = await fetch("https://dummyjson.com/quotes/random");

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const data = await response.json();

    // Update DOM with fetched quote
    quoteText.textContent  = `"${data.quote}"`;
    quoteAuthor.textContent = `— ${data.author}`;

  } catch (error) {
    // If fetch fails, use a fallback quote from our local array
    console.warn("Quote fetch failed, using fallback:", error.message);
    const fallback = FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)];
    quoteText.textContent  = `"${fallback.q}"`;
    quoteAuthor.textContent = `— ${fallback.a}`;
  } finally {
    // Re-enable button regardless of success or failure
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-lightbulb me-1"></i>Get Inspired';
  }
}



/**
 * validateForm – Checks form fields and shows Bootstrap validation feedback.
 * Uses HTML5 Constraint Validation API.
 * @returns {boolean} true if form is valid, false otherwise
 */
function validateForm() {
  const form = document.getElementById("taskForm");
  const titleInput = document.getElementById("taskTitle");

  // Check if form passes HTML5 built-in validation
  if (!form.checkValidity()) {
    // Bootstrap: add class to show red borders + error messages
    form.classList.add("was-validated");
    titleInput.focus();
    return false;
  }

  // Title: strip whitespace to catch blank submissions
  if (titleInput.value.trim().length === 0) {
    titleInput.setCustomValidity("Please enter a task title.");
    form.classList.add("was-validated");
    titleInput.focus();
    return false;
  }

  // Reset custom validity if OK
  titleInput.setCustomValidity("");
  return true;
}

/**
 * resetForm – Clears all form fields and removes validation state.
 */
function resetForm() {
  const form = document.getElementById("taskForm");
  form.reset();              // Reset all native fields
  form.classList.remove("was-validated");  // Remove Bootstrap validation classes
  document.getElementById("descCount").textContent = "0";  // Reset char counter
  // Reset priority to "low" (default)
  document.querySelector('input[name="priority"][value="low"]').checked = true;
}



/**
 * Self-executing setup function — runs once when the page loads.
 * Attaches all event listeners to the static DOM elements.
 */
(function init() {

  
  document.getElementById("taskForm").addEventListener("submit", function(e) {
    e.preventDefault();  // Stop page reload

    // Validate before proceeding
    if (!validateForm()) return;

    // Read form values
    const taskData = {
      title:       document.getElementById("taskTitle").value.trim(),
      description: document.getElementById("taskDesc").value.trim(),
      category:    document.getElementById("taskCategory").value,
      dueDate:     document.getElementById("taskDue").value,
      priority:    document.querySelector('input[name="priority"]:checked').value,
      reminder:    document.getElementById("taskReminder").checked,
    };

    addTask(taskData);
    resetForm();
  });

  // ── 2. CHARACTER COUNTER for description textarea ─────────────
  // INPUT EVENT: fires on every keystroke
  document.getElementById("taskDesc").addEventListener("input", function() {
    document.getElementById("descCount").textContent = this.value.length;
  });

  // ── 3. SEARCH + FILTER EVENTS ─────────────────────────────────
  // input event: re-renders as user types in search box
  document.getElementById("searchInput").addEventListener("input", renderTasks);

  // change event: re-renders when dropdown selection changes
  document.getElementById("filterStatus").addEventListener("change", renderTasks);
  document.getElementById("filterPriority").addEventListener("change", renderTasks);
  document.getElementById("filterCategory").addEventListener("change", renderTasks);

  // ── 4. QUOTE BUTTON CLICK ─────────────────────────────────────
  document.getElementById("quoteBtn").addEventListener("click", fetchQuote);

  // ── 5. CLOSE QUOTE BANNER ─────────────────────────────────────
  document.getElementById("closeQuote").addEventListener("click", function() {
    document.getElementById("quoteBanner").style.display = "none";
  });

  // ── 6. CONFIRM DELETE BUTTON (inside modal) ───────────────────
  document.getElementById("confirmDeleteBtn").addEventListener("click", function() {
    if (pendingDeleteId) {
      // Hide the modal first
      bootstrap.Modal.getInstance(document.getElementById("confirmDeleteModal")).hide();
      deleteTask(pendingDeleteId);
      pendingDeleteId = null;
    }
  });

  // ── 7. MODAL "MARK COMPLETE" BUTTON ───────────────────────────
  document.getElementById("modalCompleteBtn").addEventListener("click", function() {
    if (viewingTaskId) {
      toggleTaskComplete(viewingTaskId);
      // Close the modal after toggling
      bootstrap.Modal.getInstance(document.getElementById("taskDetailModal")).hide();
    }
  });

  // ── 8. CLEAR ALL BUTTON ───────────────────────────────────────
  document.getElementById("clearAllBtn").addEventListener("click", function() {
    if (tasks.length === 0) {
      showToast("No tasks to clear!", "info");
      return;
    }
    const modal = new bootstrap.Modal(document.getElementById("clearAllModal"));
    modal.show();
  });

  // ── 9. CONFIRM CLEAR ALL ──────────────────────────────────────
  document.getElementById("confirmClearBtn").addEventListener("click", function() {
    bootstrap.Modal.getInstance(document.getElementById("clearAllModal")).hide();
    clearAllTasks();
  });

  // ── 10. TITLE INPUT – clear custom validity on type ───────────
  document.getElementById("taskTitle").addEventListener("input", function() {
    this.setCustomValidity("");
  });

  // ── 11. INITIAL RENDER ────────────────────────────────────────
  // On page load, render any existing tasks from localStorage
  renderTasks();

  console.log("✅ TaskFlow initialized. Tasks loaded:", tasks.length);

})(); 
