// Attendance page module — Step 18 Final
// Class Teacher class scope + persistent attendance records.

(function () {

    window.Pages = window.Pages || {};

    const ATTENDANCE_KEY = "edumanage_attendance_records";

    const records = {};
    const recordDates = {};

    // ---------- Load Stored Attendance ----------

    function refreshAttendanceFromStorage() {

        try {

            const stored = JSON.parse(
                localStorage.getItem(ATTENDANCE_KEY) || "{}"
            );

            if (
                !stored ||
                typeof stored !== "object"
            ) {
                return;
            }

            Object.keys(stored).forEach(id => {

                const row = stored[id];

                if (typeof row === "string") {

                    records[id] = row;

                } else if (row && typeof row === "object") {

                    records[id] = row.status || "Present";

                    recordDates[id] =
                        row.date ||
                        new Date().toISOString().slice(0, 10);
                }

            });

        } catch (error) {}

    }

    // ---------- Save Attendance ----------

    function persistAttendance() {

        const snapshot = {};

        Object.keys(records).forEach(id => {

            snapshot[id] = {

                status: records[id],

                date:
                    recordDates[id] ||
                    new Date().toISOString().slice(0, 10)

            };

        });

        try {

            localStorage.setItem(
                ATTENDANCE_KEY,
                JSON.stringify(snapshot)
            );

            return true;

        } catch (error) {

            return false;
        }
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

    function scopedStudents(all) {
        return scope()
            ? scope().filterStudents(all)
            : all.slice();
    }

    // ---------- Date ----------

    function todayText() {
        return new Date().toLocaleDateString(
            "en-PK",
            {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            }
        );
    }

    // ---------- Phone Validation ----------

    function validPhone(phone) {
        return /^03\d{2}-?\d{7}$/.test(
            String(phone || "").trim()
        );
    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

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

            <div class="date-chip">
                <i class="bi bi-calendar3"></i>
                ${todayText()}
            </div>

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
                        <select
                            class="form-select filter-select"
                            id="attClassFilter"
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
                        >
                            <i class="bi bi-check2-all"></i>
                            Mark All Present
                        </button>

                        <button
                            class="primary-btn"
                            id="saveAttBtn"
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
                    <h5>Student Attendance</h5>
                    <p id="attCount"></p>
                </div>

            </div>

            <div class="table-responsive">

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

        // Missing records ke liye default Present.
        // Existing saved status ko overwrite nahi karna.

        allStudents.forEach(function (s) {

            if (!records[s.id]) {

                records[s.id] = "Present";

                recordDates[s.id] =
                    new Date().toISOString().slice(0, 10);
            }

        });

        persistAttendance();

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
                .textContent = list.length + " students";

            const tbody =
                document.getElementById("attRows");

            if (!list.length) {

                tbody.innerHTML = `

                    <tr>

                        <td
                            colspan="4"
                            class="empty-state"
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
                                            class="att-btn ${label.toLowerCase()} ${
                                                status === label ? "active" : ""
                                            }"
                                            data-id="${s.id}"
                                            data-status="${label}"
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

                    <td>

                        <div class="d-flex align-items-center gap-2">

                            <div class="profile-avatar small-avatar">
                                ${esc(initials)}
                            </div>

                            <strong>${esc(s.name)}</strong>

                        </div>

                    </td>

                    <td>${esc(s.cls)}</td>

                    <td>${esc(s.roll)}</td>

                    <td>${statusCell}</td>

                </tr>

                `;

            }).join("");

            updateCounts();
        }

        // ---------- WhatsApp Preview Log ----------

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

                    const ok = a.status === "Ready";

                    const numberControl = canEdit()

                        ? `

                            <label
                                class="wa-number-label"
                                for="attPhone${a.id}"
                            >
                                WhatsApp number (manual edit allowed)
                            </label>

                            <div class="wa-number-controls">

                                <input
                                    type="tel"
                                    class="form-control wa-phone-input"
                                    id="attPhone${a.id}"
                                    data-att-phone="${a.id}"
                                    value="${esc(a.phone)}"
                                    placeholder="03XX-XXXXXXX"
                                >

                                <button
                                    type="button"
                                    class="outline-btn small-btn"
                                    data-att-retry="${a.id}"
                                >
                                    <i class="bi bi-arrow-repeat"></i>
                                    Validate / Retry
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
                                    ok
                                        ? "Ready (Preview only)"
                                        : "Failed — number check required"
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
                        Attendance WhatsApp Preview —
                        ${visibleAlerts.length} record(s)
                    </strong>

                </div>

                <p class="notify-note">

                    ${
                        canEdit()
                            ? "Number ko isi preview mein edit karke Validate / Retry karein."
                            : "Linked child ke attendance preview records — read only."
                    }

                    “Ready” ka matlab number valid hai;
                    message abhi send nahi hua.

                </p>

                ${entries}

            </div>

            `;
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

                recordDates[student.id] =
                    new Date().toISOString().slice(0, 10);

                persistAttendance();

                renderRows();

            });

        // ---------- Mark All Present ----------

        const markAllBtn =
            document.getElementById("markAllBtn");

        if (markAllBtn) {

            markAllBtn.addEventListener("click", function () {

                if (!canEdit()) return;

                visibleStudents().forEach(s => {

                    records[s.id] = "Present";

                    recordDates[s.id] =
                        new Date().toISOString().slice(0, 10);

                });

                persistAttendance();

                renderRows();

            });

        }

        // ---------- Save Attendance ----------

        const saveBtn =
            document.getElementById("saveAttBtn");

        if (saveBtn) {

            saveBtn.addEventListener("click", function () {

                if (!canEdit()) return;

                const current = visibleStudents();

                current.forEach(student => {

                    if (!recordDates[student.id]) {
                        recordDates[student.id] =
                            new Date().toISOString().slice(0, 10);
                    }

                });

                persistAttendance();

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
                                    kisi parent ka WhatsApp preview nahi bana.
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

                const date = new Date().toLocaleDateString(
                    "en-PK",
                    {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                    }
                );

                absent.forEach(function (s) {

                    const message =
                        `Assalam o Alaikum, aap ke bachay ${s.name} (Class ${s.cls}) aaj ${date} ko school mein ghair hazir hain.`;

                    const alert = {

                        id: alertId++,

                        studentId: s.id,

                        parent: s.father,

                        student: s.name,

                        phone: s.phone || "",

                        message: message,

                        date: date,

                        status: validPhone(s.phone)
                            ? "Ready"
                            : "Failed"

                    };

                    attendanceAlerts.unshift(alert);

                });

                if (attendanceAlerts.length > 50) {
                    attendanceAlerts.length = 50;
                }

                if (typeof window.logAudit === "function") {

                    window.logAudit(
                        "Attendance",
                        "Class attendance save ki; " +
                        absent.length +
                        " absent WhatsApp preview(s) banaye"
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

                if (typeof window.logAudit === "function") {

                    window.logAudit(
                        "Attendance",
                        "WhatsApp preview number " +
                        (
                            entry.status === "Ready"
                                ? "validate"
                                : "failed"
                        ) +
                        " ki — " +
                        entry.student
                    );
                }

                renderAlertLog();

            });

        renderRows();

        renderAlertLog();

    }

    // ==================================================
    // STUDENT PROFILE + REPORTS READ APIs
    // ==================================================

    window.getAttendanceStatus = function (studentId) {

        refreshAttendanceFromStorage();

        const student =
            typeof window.getStudentById === "function"
                ? window.getStudentById(studentId)
                : null;

        return student
            ? (records[student.id] || "Not marked")
            : null;
    };

    window.getAttendanceForStudent = function (studentId) {

        refreshAttendanceFromStorage();

        const student =
            typeof window.getStudentById === "function"
                ? window.getStudentById(studentId)
                : null;

        if (!student) return null;

        return {

            studentId: student.id,

            studentName: student.name,

            className: student.cls,

            status: records[student.id] || "Not marked",

            date: recordDates[student.id] ||
                new Date().toISOString().slice(0, 10)

        };
    };

    window.getAttendanceRecords = function (studentId) {

        refreshAttendanceFromStorage();

        const rows = (
            typeof window.getStudents === "function"
                ? window.getStudents()
                : []
        ).map(s => ({

            studentId: s.id,

            studentName: s.name,

            className: s.cls,

            status: records[s.id] || "Not marked",

            date: recordDates[s.id] ||
                new Date().toISOString().slice(0, 10)

        }));

        return studentId == null
            ? rows
            : rows.filter(
                r => Number(r.studentId) === Number(studentId)
            );
    };

    window.getAttendanceAlerts = function (studentId) {

        refreshAttendanceFromStorage();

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