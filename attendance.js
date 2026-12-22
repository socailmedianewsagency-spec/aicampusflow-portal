// Attendance page module — Step 18 Final
// Class Teacher class scope + persistent attendance records.

(function () {

    window.Pages = window.Pages || {};

    // Attendance is stored day by day in Pakistan time through
    // window.AttendanceStore (core.js). `records` holds the statuses
    // of the day currently open on the page (`viewDate`).

    const store = window.AttendanceStore.students;
    const PK = window.PKTime;

    const records = {};
    const recordDates = {};

    let viewDate = PK.todayKey();

    // ---------- Load Stored Attendance ----------

    function refreshAttendanceFromStorage() {

        Object.keys(records).forEach(id => { delete records[id]; });
        Object.keys(recordDates).forEach(id => { delete recordDates[id]; });

        const day = store.getDay(viewDate);

        Object.keys(day).forEach(id => {
            records[id] = day[id];
            recordDates[id] = viewDate;
        });
    }

    // ---------- Save Attendance ----------

    function persistAttendance() {

        Object.keys(records).forEach(id => {
            recordDates[id] = viewDate;
        });

        return store.setDay(viewDate, records);
    }

    function isToday() {
        return viewDate === PK.todayKey();
    }

    const attendanceAlerts = [];

    let alertId = 1;

    const classOrder = [
        "Nursery", "Prep",
        "1", "2", "3", "4", "5",
        "6", "7", "8", "9", "10",
        "1st Year", "2nd Year"
    ];

    function esc(text) {
        const d = document.createElement("div");
        d.textContent = text == null ? "" : String(text);
        return d.innerHTML;
    }

    // ---------- Role Helpers ----------

    function scope() {
        return window.RoleScope || null;
    }

    function isParent() {
        return !!(scope() && scope().isParent());
    }

    function isTeacher() {
        return !!(scope() && scope().isTeacher());
    }

    function canEdit() {
        return !isParent();
    }

    function linkedChild() {
        return scope() && typeof scope().getLinkedStudent === "function"
            ? scope().getLinkedStudent()
            : null;
    }

    function linkedChildName() {
        const child = linkedChild();

        const user = scope() && typeof scope().getUser === "function"
            ? scope().getUser()
            : null;

        return (child && child.name) ||
            (user && user.childName) ||
            "Your Child";
    }

    function scopedStudents(all) {
        return scope()
            ? scope().filterStudents(all)
            : all.slice();
    }

    // ---------- Date ----------

    function todayText() {
        return PK.format(
            viewDate,
            {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            },
            "en-PK"
        );
    }

    // ---------- Phone Validation ----------

    function validPhone(phone) {
        return Boolean(toWhatsAppPhone(phone));
    }

    // Pakistan mobile ko Wapio/n8n international format mein convert karo.
    function toWhatsAppPhone(phone) {
        const digits = String(phone || "").replace(/\D/g, "");

        if (/^03\d{9}$/.test(digits)) return "92" + digits.slice(1);
        if (/^3\d{9}$/.test(digits)) return "92" + digits;
        if (/^923\d{9}$/.test(digits)) return digits;

        return "";
    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

        // Every visit starts on today's Pakistan date.
        viewDate = PK.todayKey();

        const allowed = scope()
            ? (
                isTeacher() &&
                typeof scope().getClassTeacherClasses === "function"
                    ? scope().getClassTeacherClasses()
                    : scope().getAllowedClasses()
            )
            : [];

        const restricted = isParent() || isTeacher();

        const visibleClasses = restricted
            ? allowed
            : classOrder;

        const options = visibleClasses.map(
            c => `
                <option value="${esc(c)}">
                    ${c === "1st Year" || c === "2nd Year" ? esc(c) : `Class ${esc(c)}`}
                </option>
            `
        ).join("");

        const parentClass = isParent()
            ? (allowed[0] || "Not linked")
            : "";

        return `

        <div class="att-summary">

            <div class="stat-card">

                <div class="stat-icon green">
                    <i class="bi bi-person-check-fill"></i>
                </div>

                <div>
                    <span>Present</span>
                    <h3 id="cntPresent">0</h3>
                </div>

            </div>

            <div class="stat-card">

                <div class="stat-icon red">
                    <i class="bi bi-person-x-fill"></i>
                </div>

                <div>
                    <span>Absent</span>
                    <h3 id="cntAbsent">0</h3>
                </div>

            </div>

            <div class="stat-card">

                <div class="stat-icon orange">
                    <i class="bi bi-calendar-minus"></i>
                </div>

                <div>
                    <span>On Leave</span>
                    <h3 id="cntLeave">0</h3>
                </div>

            </div>

        </div>

        <div class="page-toolbar">

            <label class="date-chip att-date-chip" for="attDate">
                <i class="bi bi-calendar3" aria-hidden="true"></i>
                <span id="attDateText">${todayText()}</span>
                <input
                    type="date"
                    id="attDate"
                    class="att-date-input"
                    value="${viewDate}"
                    max="${PK.todayKey()}"
                    aria-label="Attendance date"
                >
                <span class="att-day-state" id="attDayState"></span>
            </label>

            ${
                restricted

                    ? `
                        <div class="role-scope-note">

                            <i class="bi bi-shield-lock"></i>

                            ${
                                isParent()
                                    ? `Linked child class: ${esc(parentClass)}`
                                    : `Class Teacher classes: ${esc(allowed.join(", ") || "None")}`
                            }

                        </div>
                    `

                    : `
                        <label
                            class="visually-hidden"
                            for="attClassFilter"
                        >
                            Filter attendance by class
                        </label>

                        <select
                            class="form-select filter-select"
                            id="attClassFilter"
                            aria-label="Filter attendance by class"
                        >

                            <option value="">All Classes</option>

                            ${options}

                        </select>
                    `
            }

            ${
                canEdit()

                    ? `
                        <button
                            class="outline-btn ms-auto"
                            id="markAllBtn"
                            type="button"
                            aria-label="Mark all visible students present"
                            title="Mark all visible students Present"
                        >
                            <i class="bi bi-check2-all"></i>
                            Mark All Present
                        </button>

                        <button
                            class="primary-btn"
                            id="saveAttBtn"
                            type="button"
                            aria-label="Save attendance"
                            title="Save attendance"
                        >
                            <i class="bi bi-save"></i>
                            Save Attendance
                        </button>
                    `

                    : ""
            }

        </div>

        <div class="content-card table-card">

            <div class="card-heading">

                <div>
                    <h5>${isParent() ? `${esc(linkedChildName())}'s Attendance` : "Student Attendance"}</h5>
                    <p id="attCount"></p>
                </div>

            </div>

            <div class="table-responsive mobile-card-table attendance-card-table">

                <table class="table align-middle data-table">

                    <thead>

                        <tr>
                            <th>Student</th>
                            <th>Class</th>
                            <th>Roll No</th>
                            <th>Status</th>
                        </tr>

                    </thead>

                    <tbody id="attRows"></tbody>

                </table>

            </div>

        </div>

        <div id="notifyPanel"></div>

        `;
    }

    // ==================================================
    // PAGE LOGIC
    // ==================================================

    function init() {

        // Attendance students ka master source Students module hai.
        // Yahan koi demo/sample student create ya localStorage mein insert nahi hota.
        refreshAttendanceFromStorage();

        let allStudents = [];

        try {
            allStudents = typeof window.getStudents === "function"
                ? window.getStudents()
                : [];

            if (!Array.isArray(allStudents)) {
                allStudents = [];
            }
        } catch (error) {
            allStudents = [];
        }

        const students = scopedStudents(allStudents);

        const classFilter =
            document.getElementById("attClassFilter");

        // Today's unmarked students are shown as Present by default,
        // but nothing is saved until a teacher marks or saves.
        // Past days show exactly what was saved.

        function applyDefaults() {

            if (!isToday() || !canEdit()) return;

            allStudents.forEach(function (s) {

                if (!records[s.id]) {
                    records[s.id] = "Present";
                }

            });
        }

        function updateDayState() {

            const state = document.getElementById("attDayState");
            const text = document.getElementById("attDateText");

            if (text) text.textContent = todayText();

            if (!state) return;

            if (store.hasDay(viewDate)) {
                state.textContent = "Saved";
                state.className = "att-day-state saved";
            } else if (isToday() && canEdit()) {
                state.textContent = "Not saved yet";
                state.className = "att-day-state pending";
            } else {
                state.textContent = "No record";
                state.className = "att-day-state empty";
            }
        }

        applyDefaults();

        // ---------- Visible Students ----------

        function visibleStudents() {

            const base = students;

            const cls = classFilter
                ? classFilter.value
                : "";

            return base.filter(
                s =>
                    !cls ||
                    (
                        scope()
                            ? scope().matchesClass(s.cls, cls)
                            : s.cls === cls
                    )
            );
        }

        // ---------- Summary Counts ----------

        function updateCounts() {

            let p = 0;
            let a = 0;
            let l = 0;

            students.forEach(function (s) {

                if (records[s.id] === "Present") {
                    p++;
                }

                else if (records[s.id] === "Absent") {
                    a++;
                }

                else if (records[s.id] === "Leave") {
                    l++;
                }

            });

            document.getElementById("cntPresent")
                .textContent = p;

            document.getElementById("cntAbsent")
                .textContent = a;

            document.getElementById("cntLeave")
                .textContent = l;

        }

        // ---------- Render Attendance Rows ----------

        function renderRows() {

            const list = visibleStudents();

            document.getElementById("attCount")
                .textContent =
                    list.length +
                    (list.length === 1 ? " student" : " students");

            const tbody =
                document.getElementById("attRows");

            if (!list.length) {

                tbody.innerHTML = `

                    <tr>

                        <td
                            colspan="4"
                            class="empty-state mobile-card-empty"
                        >
                            No students linked to this account / class.
                        </td>

                    </tr>

                `;

                updateCounts();

                return;
            }

            tbody.innerHTML = list.map(function (s) {

                const initials = s.name
                    .split(" ")
                    .map(w => w[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();

                const status =
                    records[s.id] || "Not marked";

                // Parent = read only.

                const statusCell = canEdit()

                    ? `

                        <div class="att-group">

                            ${
                                ["Present", "Absent", "Leave"]
                                    .map(label => `

                                        <button
                                            type="button"
                                            class="att-btn ${label.toLowerCase()} ${
                                                status === label ? "active" : ""
                                            }"
                                            data-id="${s.id}"
                                            data-status="${label}"
                                            aria-label="Mark ${esc(s.name)} ${label}"
                                            title="Mark ${label}"
                                            aria-pressed="${status === label}"
                                        >
                                            ${label}
                                        </button>

                                    `).join("")
                            }

                        </div>

                    `

                    : `

                        <span class="status-badge ${
                            status === "Present"
                                ? "paid"
                                : status === "Absent"
                                    ? "pending"
                                    : ""
                        }">

                            ${esc(status)}

                        </span>

                    `;

                return `

                <tr>

                    <td data-label="Student">

                        <div class="d-flex align-items-center gap-2">

                            <div class="profile-avatar small-avatar">
                                ${esc(initials)}
                            </div>

                            <strong>${esc(s.name)}</strong>

                        </div>

                    </td>

                    <td data-label="Class">${esc(s.cls)}</td>

                    <td data-label="Roll No">${esc(s.roll)}</td>

                    <td data-label="Attendance Status">${statusCell}</td>

                </tr>

                `;

            }).join("");

            updateCounts();
        }

        // ---------- WhatsApp Alert Log ----------

        function renderAlertLog() {

            const panel =
                document.getElementById("notifyPanel");

            const visibleIds = new Set(

                (
                    typeof window.getStudents === "function"
                        ? window.getStudents()
                        : []
                ).map(s => Number(s.id))

            );

            const visibleAlerts = attendanceAlerts.filter(
                a => visibleIds.has(Number(a.studentId))
            );

            if (!visibleAlerts.length) {

                panel.innerHTML = "";

                return;
            }

            const entries = visibleAlerts
                .slice(0, 20)
                .map(function (a) {

                    const accepted = a.status === "accepted_by_n8n";
                    const sending = a.status === "Sending";
                    const ok = accepted;

                    const numberControl = canEdit()

                        ? `

                            <label
                                class="wa-number-label"
                                for="attPhone${a.id}"
                            >
                                Parent WhatsApp number (edit allowed)
                            </label>

                            <div class="wa-number-controls">

                                <input
                                    type="tel"
                                    class="form-control wa-phone-input"
                                    id="attPhone${a.id}"
                                    data-att-phone="${a.id}"
                                    value="${esc(a.phone)}"
                                    placeholder="03XX-XXXXXXX"
                                    aria-label="Parent WhatsApp number for ${esc(a.student)}"
                                >

                                <button
                                    type="button"
                                    class="outline-btn small-btn"
                                    data-att-retry="${a.id}"
                                    aria-label="Retry WhatsApp alert for ${esc(a.student)}"
                                    title="Send or retry WhatsApp alert"
                                >
                                    <i class="bi bi-arrow-repeat"></i>
                                    Send / Retry
                                </button>

                            </div>

                        `

                        : `
                            <div class="sub-text">
                                WhatsApp: ${esc(a.phone)} · Read only
                            </div>
                        `;

                    return `

                    <div class="notify-item wa-preview-row">

                        <div class="notify-icon">
                            <i class="bi bi-whatsapp"></i>
                        </div>

                        <div class="wa-preview-content">

                            <strong>
                                ${esc(a.parent)} — ${esc(a.student)}
                            </strong>

                            ${numberControl}

                            <span class="status-badge ${
                                ok ? "paid" : "pending"
                            }">

                                ${
                                    accepted
                                        ? "Accepted by n8n"
                                        : sending
                                            ? "Sending..."
                                            : a.status === "Failed"
                                                ? "Failed — retry required"
                                                : "Not sent — check number"
                                }

                            </span>

                            <p>${esc(a.message)}</p>

                        </div>

                    </div>

                    `;

                }).join("");

            panel.innerHTML = `

            <div class="content-card notify-card">

                <div class="notify-head">

                    <i class="bi bi-whatsapp"></i>

                    <strong>
                        Attendance WhatsApp Alerts —
                        ${visibleAlerts.length} record(s)
                    </strong>

                </div>

                <p class="notify-note">

                    ${
                        canEdit()
                            ? "Number edit karke Send / Retry karein."
                            : "Linked child ke attendance alert records — read only."
                    }

                    Accepted by n8n ka matlab workflow ne request accept ki hai.
                    WhatsApp ki final delivery receipt Wapio callback se verify hoti hai.

                </p>

                ${entries}

            </div>

            `;
        }

        // ---------- Send Real Attendance WhatsApp Alert ----------

        function sendAttendanceAlert(alert) {

            if (!alert || alert.status === "Sending" ||
                alert.status === "accepted_by_n8n") {
                return;
            }

            const parentPhone = toWhatsAppPhone(alert.phone);

            if (!parentPhone) {
                alert.status = "Failed";
                alert.deliveryMessage = "Valid Pakistani mobile number required.";
                renderAlertLog();
                return;
            }

            if (!window.N8NBridge || typeof window.N8NBridge.send !== "function") {
                alert.status = "Failed";
                alert.deliveryMessage = "n8n bridge is not loaded.";
                renderAlertLog();
                return;
            }

            alert.status = "Sending";
            alert.deliveryMessage = "Request bheji ja rahi hai...";
            renderAlertLog();

            window.N8NBridge.send({
                event_type: "absent_student",
                student_name: alert.student,
                parent_phone: parentPhone,
                class_name: alert.className || "",
                subject: "Attendance Alert",
                amount: null,
                details: alert.message
            }).then(function (result) {
                alert.status = result && result.ok
                    ? "accepted_by_n8n"
                    : "Failed";
                alert.deliveryMessage = result && result.message
                    ? result.message
                    : "n8n request failed.";
                renderAlertLog();
            }).catch(function (error) {
                alert.status = "Failed";
                alert.deliveryMessage = error.message || "WhatsApp request failed.";
                renderAlertLog();
            });
        }

        // ---------- Class Filter ----------

        if (classFilter) {

            classFilter.addEventListener(
                "change",
                renderRows
            );
        }

        // ---------- Mark Attendance ----------

        document.getElementById("attRows")
            .addEventListener("click", function (e) {

                if (!canEdit()) return;

                const btn = e.target.closest(".att-btn");

                if (!btn) return;

                const student = students.find(
                    s =>
                        Number(s.id) ===
                        Number(btn.dataset.id)
                );

                if (!student) return;

                records[student.id] = btn.dataset.status;

                persistAttendance();

                renderRows();

                updateDayState();

            });

        // ---------- Mark All Present ----------

        const markAllBtn =
            document.getElementById("markAllBtn");

        if (markAllBtn) {

            markAllBtn.addEventListener("click", function () {

                if (!canEdit()) return;

                visibleStudents().forEach(s => {

                    records[s.id] = "Present";

                });

                persistAttendance();

                renderRows();

                updateDayState();

            });

        }

        // ---------- Save Attendance ----------

        const saveBtn =
            document.getElementById("saveAttBtn");

        if (saveBtn) {

            saveBtn.addEventListener("click", function () {

                if (!canEdit()) return;

                const current = visibleStudents();

                if (!persistAttendance()) {
                    const errorPanel = document.getElementById("notifyPanel");
                    if (errorPanel) errorPanel.innerHTML = `
                        <div class="content-card notify-card">
                            <div class="notify-head">
                                <i class="bi bi-exclamation-triangle-fill"></i>
                                <strong>Attendance save nahi ho saki. WhatsApp alerts send nahi kiye gaye.</strong>
                            </div>
                        </div>
                    `;
                    return;
                }

                updateDayState();

                const absent = current.filter(
                    s => records[s.id] === "Absent"
                );

                const panel =
                    document.getElementById("notifyPanel");

                if (!absent.length) {

                    panel.innerHTML = `

                        <div class="content-card notify-card">

                            <div class="notify-head ok">

                                <i class="bi bi-check-circle-fill"></i>

                                <strong>
                                    Attendance saved.
                                    Koi student absent nahi,
                                    kisi parent ko absent alert send nahi hua.
                                </strong>

                            </div>

                        </div>

                    `;

                    if (typeof window.logAudit === "function") {

                        window.logAudit(
                            "Attendance",
                            "Attendance save ki — " +
                            current.length +
                            " students; no absentees"
                        );
                    }

                    return;
                }

                const date = PK.format(
                    viewDate,
                    {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                    },
                    "en-PK"
                );

                const dateKey = viewDate;

                const dayWord = isToday() ? "aaj " : "";

                absent.forEach(function (s) {

                    const message =
                        `Assalam o Alaikum, aap ke bachay ${s.name} (Class ${s.cls}) ${dayWord}${date} ko school mein ghair hazir hain.`;

                    // Same student/date par Save button dobara dabne se
                    // duplicate WhatsApp request na bhejein.
                    let alert = attendanceAlerts.find(item =>
                        Number(item.studentId) === Number(s.id) &&
                        item.dateKey === dateKey
                    );

                    if (!alert) {
                        alert = {
                            id: alertId++,
                            studentId: s.id,
                            parent: s.father || s.parent || "Parent",
                            student: s.name,
                            className: String(s.cls || ""),
                            phone: s.phone || s.parentPhone || "",
                            message: message,
                            date: date,
                            dateKey: dateKey,
                            status: "Ready"
                        };

                        attendanceAlerts.unshift(alert);
                    } else {
                        alert.phone = s.phone || s.parentPhone || alert.phone;
                        alert.message = message;
                        alert.className = String(s.cls || alert.className || "");
                    }

                    sendAttendanceAlert(alert);

                });

                if (attendanceAlerts.length > 50) {
                    attendanceAlerts.length = 50;
                }

                if (typeof window.logAudit === "function") {

                    window.logAudit(
                        "Attendance",
                        "Class attendance save ki; " +
                        absent.length +
                        " absent WhatsApp alert request(s) process ki"
                    );
                }

                renderAlertLog();

                panel.scrollIntoView({
                    behavior: "smooth"
                });

            });

        }

        // ---------- Validate / Retry Number ----------

        document.getElementById("notifyPanel")
            .addEventListener("click", function (e) {

                if (!canEdit()) return;

                const btn =
                    e.target.closest("[data-att-retry]");

                if (!btn) return;

                const entry = attendanceAlerts.find(
                    x =>
                        Number(x.id) ===
                        Number(btn.dataset.attRetry)
                );

                if (!entry) return;

                const input = document.querySelector(
                    `[data-att-phone="${entry.id}"]`
                );

                entry.phone = input
                    ? input.value.trim()
                    : entry.phone;

                entry.status = validPhone(entry.phone)
                    ? "Ready"
                    : "Failed";

                if (entry.status === "Ready") {
                    sendAttendanceAlert(entry);
                } else {
                    renderAlertLog();
                }

                if (typeof window.logAudit === "function") {

                    window.logAudit(
                        "Attendance",
                        "WhatsApp number " +
                        (
                            entry.status === "Sending"
                                ? "retry request bheji"
                                : "invalid"
                        ) +
                        " ki — " +
                        entry.student
                    );
                }

                renderAlertLog();

            });

        // ---------- Attendance Date (history) ----------

        const dateInput =
            document.getElementById("attDate");

        if (dateInput) {

            dateInput.addEventListener("change", function () {

                const picked = dateInput.value;
                const today = PK.todayKey();

                viewDate = PK.isKey(picked) && picked <= today
                    ? picked
                    : today;

                dateInput.value = viewDate;

                refreshAttendanceFromStorage();
                applyDefaults();
                renderRows();
                updateDayState();
            });
        }

        renderRows();

        updateDayState();

        renderAlertLog();

    }

    // ==================================================
    // STUDENT PROFILE + REPORTS READ APIs
    // ==================================================

    // These always answer for today's Pakistan date, whatever day
    // the attendance page currently has open.

    window.getAttendanceStatus = function (studentId) {

        const student =
            typeof window.getStudentById === "function"
                ? window.getStudentById(studentId)
                : null;

        return student
            ? store.status(student.id, PK.todayKey())
            : null;
    };

    window.getAttendanceForStudent = function (studentId) {

        const student =
            typeof window.getStudentById === "function"
                ? window.getStudentById(studentId)
                : null;

        if (!student) return null;

        const today = PK.todayKey();

        return {

            studentId: student.id,

            studentName: student.name,

            className: student.cls,

            status: store.status(student.id, today),

            date: today,

            month: store.monthSummary(student.id)

        };
    };

    // Rows for one day (default today). Pass a date "YYYY-MM-DD"
    // as the second argument to read an older day.
    window.getAttendanceRecords = function (studentId, day) {

        const date = PK.isKey(day) ? day : PK.todayKey();
        const saved = store.getDay(date);

        const rows = (
            typeof window.getStudents === "function"
                ? window.getStudents()
                : []
        ).map(s => ({

            studentId: s.id,

            studentName: s.name,

            className: s.cls,

            status: saved[String(s.id)] || "Not marked",

            date: date

        }));

        return studentId == null
            ? rows
            : rows.filter(
                r => Number(r.studentId) === Number(studentId)
            );
    };

    // Day-by-day history for one student: [{ date, status }], newest first.
    window.getAttendanceHistory = function (studentId, from, to) {
        return store.history(studentId, from, to);
    };

    window.getAttendanceMonthSummary = function (studentId, month) {
        return store.monthSummary(studentId, month);
    };

    window.getAttendanceAlerts = function (studentId) {

        const visibleIds = new Set(

            (
                typeof window.getStudents === "function"
                    ? window.getStudents()
                    : []
            ).map(s => Number(s.id))

        );

        const visible = attendanceAlerts.filter(
            a => visibleIds.has(Number(a.studentId))
        );

        return studentId == null
            ? visible
            : visible.filter(
                a => Number(a.studentId) === Number(studentId)
            );
    };

    window.Pages.attendance = {
        html: html,
        init: init
    };

})();