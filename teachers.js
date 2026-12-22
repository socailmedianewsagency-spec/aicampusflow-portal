// Teachers & Staff Attendance module
// script.js is page ko window.Pages.teachers se load karta hai

(function () {

    window.Pages = window.Pages || {};

    const STORAGE_KEY = "edumanage_teachers_v1";

    function esc(text) {
        const d = document.createElement("div");
        d.textContent = text || "";
        return d.innerHTML;
    }

    const defaultTeachers = [
        {
            id: 1,
            name: "Sir Kamran Ahmed",
            subject: "Mathematics",
            classes: "5-A, 6-B",
            phone: "0300-4512890",
            todayStatus: "Present",
            checkIn: "07:50 AM"
        },
        {
            id: 2,
            name: "Miss Ayesha Tariq",
            subject: "English & Literature",
            classes: "6-A, 7-B",
            phone: "0304-7823411",
            todayStatus: "Present",
            checkIn: "07:55 AM"
        },
        {
            id: 3,
            name: "Sir Bilal Hassan",
            subject: "General Science",
            classes: "7-A, 8-A",
            phone: "0321-9834120",
            todayStatus: "Absent",
            checkIn: "-"
        },
        {
            id: 4,
            name: "Miss Sana Malik",
            subject: "Computer Science",
            classes: "8-B, 9-A",
            phone: "0333-6541298",
            todayStatus: "Leave",
            checkIn: "-"
        },
        {
            id: 5,
            name: "Sir Usman Ghani",
            subject: "Urdu & Islamiat",
            classes: "5-B, 6-A",
            phone: "0301-7788990",
            todayStatus: "Present",
            checkIn: "08:02 AM"
        }
    ];

    function loadTeachers() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) return JSON.parse(saved);
        } catch (e) {}
        // Cloud mode: no demo staff for a real school.
        if (window.AICF && window.AICF.enabled) return [];
        return defaultTeachers.slice();
    }

    function saveTeachers(list) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        } catch (e) {}
    }

    let teachers = loadTeachers();
    let renderRef = null;

    // Saves directory changes made by accounts.js (teacher ↔ login link).
    window.saveTeacherDirectory = function () {
        saveTeachers(teachers);
    };

    function canManageLogins() {
        return !!(window.AccountManager &&
            window.AccountManager.canManageTeacherLogins());
    }
    let lastNotice = "";

    // ---------- Day-by-day teacher attendance ----------
    // Saved per Pakistan date in AttendanceStore.teachers (core.js).
    // `todayStatus` / `checkIn` on each teacher are filled from today's
    // record, so a new day starts as "Not marked".

    const tStore = window.AttendanceStore.teachers;

    // One-time (local mode only): keep the statuses older builds stored
    // on the teacher. In cloud mode the history comes from Supabase.
    if (!(window.AICF && window.AICF.enabled) && !tStore.hasAnyDay()) {
        teachers.forEach(function (t) {
            if (t.todayStatus && t.todayStatus !== "Not marked") {
                tStore.mark(t.id, t.todayStatus, t.checkIn);
            }
        });
    }

    function applyTodayAttendance() {
        const day = tStore.getDay(window.PKTime.todayKey());
        teachers.forEach(function (t) {
            const rec = day[String(t.id)];
            t.todayStatus = rec ? rec.status : "Not marked";
            t.checkIn = rec ? (rec.checkIn || "-") : "-";
        });
    }

    applyTodayAttendance();

    // Read API used by the dashboard and reports.
    window.getTeachers = function () {
        applyTodayAttendance();
        return teachers.map(function (t) { return Object.assign({}, t); });
    };

    window.getTeacherAttendanceHistory = function (teacherId, from, to) {
        return tStore.history(teacherId, from, to);
    };

    function badgeClass(status) {
        if (status === "Present") return "approved";
        if (status === "Leave") return "ack";
        if (status === "Not marked") return "unmarked";
        return "new";
    }

    function currentTimeStr() {
        return window.PKTime.timeText();
    }

    function ensureModal() {
        if (document.getElementById("teacherModal")) return;

        const modalHTML = [
            '<div class="modal fade" id="teacherModal" tabindex="-1" aria-hidden="true">',
            '  <div class="modal-dialog modal-dialog-centered">',
            '    <div class="modal-content">',
            '      <div class="modal-header">',
            '        <h5 class="modal-title">Add New Teacher</h5>',
            '        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" title="Close"></button>',
            '      </div>',
            '      <form id="teacherForm" novalidate>',
            '        <div class="modal-body">',
            '          <div class="row g-3">',
            '            <div class="col-md-6">',
            '              <label class="form-label" for="tName">Teacher Name</label>',
            '              <input type="text" class="form-control" id="tName" placeholder="e.g. Sir Ali Raza" required>',
            '            </div>',
            '            <div class="col-md-6">',
            '              <label class="form-label" for="tSubject">Subject</label>',
            '              <input type="text" class="form-control" id="tSubject" placeholder="e.g. Physics" required>',
            '            </div>',
            '            <div class="col-md-6">',
            '              <label class="form-label" for="tClasses">Assigned Classes</label>',
            '              <input type="text" class="form-control" id="tClasses" placeholder="e.g. 9-A, 10-A" required>',
            '            </div>',
            '            <div class="col-md-6">',
            '              <label class="form-label" for="tPhone">Phone Number</label>',
            '              <input type="text" class="form-control" id="tPhone" placeholder="e.g. 0300-1234567" required>',
            '            </div>',
            '          </div>',
            '        </div>',
            '        <div class="modal-footer">',
            '          <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>',
            '          <button type="submit" class="primary-btn">Save Teacher</button>',
            '        </div>',
            '      </form>',
            '    </div>',
            '  </div>',
            '</div>'
        ].join("\n");

        document.body.insertAdjacentHTML("beforeend", modalHTML);

        const form = document.getElementById("teacherForm");

        form.addEventListener("submit", function (e) {
            e.preventDefault();

            if (!form.checkValidity()) {
                form.classList.add("was-validated");
                return;
            }

            const newTeacher = {
                id: Date.now(),
                name: document.getElementById("tName").value.trim(),
                subject: document.getElementById("tSubject").value.trim(),
                classes: document.getElementById("tClasses").value.trim(),
                phone: document.getElementById("tPhone").value.trim(),
                todayStatus: "Present",
                checkIn: currentTimeStr()
            };

            teachers.unshift(newTeacher);
            tStore.mark(newTeacher.id, "Present", newTeacher.checkIn);

            // Every new teacher gets a username and password right away
            // (in cloud mode through the manage-account Edge Function).
            const loginPromise = canManageLogins()
                ? Promise.resolve(window.AccountManager.createTeacherLogin(newTeacher))
                : null;

            saveTeachers(teachers);

            if (window.logAudit) {
                window.logAudit(
                    "Teachers",
                    "Added new teacher: " +
                    newTeacher.name +
                    " (" +
                    newTeacher.subject +
                    ")"
                );
            }

            lastNotice =
                '<div class="content-card notify-card">' +
                '<div class="notify-head">' +
                '<i class="bi bi-check-circle-fill"></i>' +
                '<strong>' +
                esc(newTeacher.name) +
                ' has been added to the staff directory.' +
                '</strong></div></div>';

            form.reset();
            form.classList.remove("was-validated");

            const teacherModalEl = document.getElementById("teacherModal");

            if (loginPromise) {
                const closed = new Promise(function (resolve) {
                    teacherModalEl.addEventListener("hidden.bs.modal", resolve, { once: true });
                });

                Promise.all([loginPromise, closed]).then(function (out) {
                    const res = out[0];
                    saveTeachers(teachers);   // keeps the teacher ↔ login link
                    if (renderRef) renderRef();
                    if (res && res.ok) {
                        window.AccountManager.showCredentials(
                            "teacher", newTeacher, res.user, res.password
                        );
                    } else if (res && res.message) {
                        lastNotice =
                            '<div class="content-card notify-card"><div class="notify-head">' +
                            '<i class="bi bi-exclamation-triangle-fill"></i><strong>' +
                            esc(newTeacher.name) + ' was added, but the login could not be created: ' +
                            esc(res.message) + ' Use the Login button to try again.</strong></div></div>';
                        if (renderRef) renderRef();
                    }
                });
            }

            bootstrap.Modal
                .getOrCreateInstance(teacherModalEl)
                .hide();

            if (renderRef) renderRef();
        });
    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {
        return [
            '<div class="att-summary">',

            '  <div class="stat-card">',
            '    <div class="stat-icon blue"><i class="bi bi-person-badge-fill"></i></div>',
            '    <div><span>Total Teachers</span><h3 id="tTotal">0</h3><small>Active Teaching Staff</small></div>',
            '  </div>',

            '  <div class="stat-card">',
            '    <div class="stat-icon green"><i class="bi bi-check-circle-fill"></i></div>',
            '    <div><span>Present Today</span><h3 id="tPresent">0</h3><small>On Duty</small></div>',
            '  </div>',

            '  <div class="stat-card">',
            '    <div class="stat-icon orange"><i class="bi bi-exclamation-circle-fill"></i></div>',
            '    <div><span>Absent / Leave</span><h3 id="tAbsent">0</h3><small>Requires Substitute</small></div>',
            '  </div>',

            '</div>',

            '<div class="page-toolbar">',

            '  <div class="search-box">',
            '    <i class="bi bi-search" aria-hidden="true"></i>',
            '    <label class="visually-hidden" for="teacherSearch">Search teachers by name, subject or class</label>',
            '    <input type="text" id="teacherSearch" placeholder="Search teacher name, subject or class..." aria-label="Search teachers by name, subject or class">',
            '  </div>',

            '  <label class="visually-hidden" for="teacherStatusFilter">Filter teachers by attendance status</label>',

            '  <select class="form-select filter-select" id="teacherStatusFilter" aria-label="Filter teachers by attendance status">',
            '    <option value="">All Attendance</option>',
            '    <option value="Present">Present</option>',
            '    <option value="Absent">Absent</option>',
            '    <option value="Leave">Leave</option>',
            '    <option value="Not marked">Not marked</option>',
            '  </select>',

            '  <button class="primary-btn" id="addTeacherBtn">',
            '    <i class="bi bi-plus-lg"></i> Add Teacher',
            '  </button>',

            '</div>',

            '<div class="content-card table-card">',

            '  <div class="card-heading">',
            '    <div>',
            '      <h5>Teachers Directory &amp; Daily Attendance</h5>',
            '      <p id="teacherCount"></p>',
            '    </div>',
            '  </div>',

            '  <div class="table-responsive mobile-card-table teacher-card-table">',
            '    <div id="teacherTableWrap"></div>',
            '  </div>',

            '</div>',

            '<div id="teacherNoticePanel"></div>'

        ].join("\n");
    }

    // ==================================================
    // PAGE LOGIC
    // ==================================================

    function init() {

        ensureModal();

        // A new Pakistan day starts clean.
        applyTodayAttendance();

        const searchEl =
            document.getElementById("teacherSearch");

        const statusFilterEl =
            document.getElementById("teacherStatusFilter");

        const panel =
            document.getElementById("teacherNoticePanel");

        const tableWrap =
            document.getElementById("teacherTableWrap");

        function updateCounts() {

            document.getElementById("tTotal")
                .textContent = teachers.length;

            document.getElementById("tPresent")
                .textContent = teachers.filter(function (t) {
                    return t.todayStatus === "Present";
                }).length;

            document.getElementById("tAbsent")
                .textContent = teachers.filter(function (t) {
                    return t.todayStatus === "Absent" ||
                        t.todayStatus === "Leave";
                }).length;
        }

        function renderRows() {

            const q =
                searchEl.value.toLowerCase().trim();

            const statusVal =
                statusFilterEl.value;

            const list = teachers.filter(function (t) {

                const text = (
                    t.name + " " +
                    t.subject + " " +
                    t.classes + " " +
                    t.phone
                ).toLowerCase();

                return (
                    (!q || text.includes(q)) &&
                    (!statusVal || t.todayStatus === statusVal)
                );
            });

            document.getElementById("teacherCount")
                .textContent =
                    list.length +
                    " of " +
                    teachers.length +
                    " teachers";

            tableWrap.innerHTML = "";

            const table = document.createElement("table");

            table.className =
                "table align-middle data-table";

            const thead = document.createElement("thead");

            const headRow = document.createElement("tr");

            const showLogins = canManageLogins();

            [
                "Teacher & Contact",
                "Subject & Classes",
                "Check-In",
                "Today's Status",
                "Mark Attendance"
            ].concat(showLogins ? ["Login"] : []).forEach(function (title, idx) {

                const th = document.createElement("th");

                th.textContent = title;

                if (idx === 4) {
                    th.className = "text-end";
                }

                headRow.appendChild(th);
            });

            thead.appendChild(headRow);
            table.appendChild(thead);

            const tbody = document.createElement("tbody");

            if (!list.length) {

                const emptyTr =
                    document.createElement("tr");

                const emptyTd =
                    document.createElement("td");

                emptyTd.colSpan = showLogins ? 6 : 5;
                emptyTd.className = "empty-state mobile-card-empty";
                emptyTd.textContent = "No teachers found.";

                emptyTr.appendChild(emptyTd);
                tbody.appendChild(emptyTr);

            } else {

                list.forEach(function (t) {

                    const tr = document.createElement("tr");

                    const td1 =
                        document.createElement("td");

                    td1.setAttribute(
                        "data-label",
                        "Teacher & Contact"
                    );

                    td1.innerHTML =
                        "<strong>" +
                        esc(t.name) +
                        "</strong><div class='sub-text'>" +
                        esc(t.phone) +
                        "</div>";

                    const td2 =
                        document.createElement("td");

                    td2.setAttribute(
                        "data-label",
                        "Subject & Classes"
                    );

                    td2.innerHTML =
                        "<strong>" +
                        esc(t.subject) +
                        "</strong><div class='sub-text'>Classes: " +
                        esc(t.classes) +
                        "</div>";

                    const td3 =
                        document.createElement("td");

                    td3.setAttribute(
                        "data-label",
                        "Check-In"
                    );

                    td3.textContent = t.checkIn;

                    const td4 =
                        document.createElement("td");

                    td4.setAttribute(
                        "data-label",
                        "Today's Status"
                    );

                    td4.innerHTML =
                        "<span class='status-badge " +
                        badgeClass(t.todayStatus) +
                        "'>" +
                        esc(t.todayStatus) +
                        "</span>";

                    const td5 =
                        document.createElement("td");

                    td5.className =
                        "text-end teacher-action-cell";

                    td5.setAttribute(
                        "data-label",
                        "Mark Attendance"
                    );

                    const actionGroup =
                        document.createElement("div");

                    actionGroup.className =
                        "teacher-attendance-actions";

                    ["Present", "Absent", "Leave"].forEach(function (st) {

                        const btn =
                            document.createElement("button");

                        btn.type = "button";

                        btn.className =
                            "outline-btn small-btn teacher-status-btn";

                        btn.textContent = st;

                        btn.setAttribute("data-mark", st);
                        btn.setAttribute("data-id", t.id);

                        btn.setAttribute(
                            "aria-label",
                            "Mark " + t.name + " " + st
                        );

                        btn.setAttribute(
                            "title",
                            "Mark " + st
                        );

                        btn.setAttribute(
                            "aria-pressed",
                            String(t.todayStatus === st)
                        );

                        if (t.todayStatus === st) {
                            btn.disabled = true;
                        }

                        actionGroup.appendChild(btn);
                    });

                    td5.appendChild(actionGroup);

                    tr.appendChild(td1);
                    tr.appendChild(td2);
                    tr.appendChild(td3);
                    tr.appendChild(td4);
                    tr.appendChild(td5);

                    if (showLogins) {

                        const login =
                            window.AccountManager.findTeacherLogin(t);

                        const td6 =
                            document.createElement("td");

                        td6.className = "text-end login-cell";

                        td6.setAttribute("data-label", "Login");

                        td6.innerHTML =
                            "<button type='button' class='login-btn" +
                            (login ? "" : " none") +
                            "' data-login='" + esc(t.id) + "'" +
                            " aria-label='Login access for " + esc(t.name) + "'>" +
                            "<i class='bi " + (login ? "bi-key-fill" : "bi-person-plus") + "' aria-hidden='true'></i>" +
                            "<span>" + (login ? esc(login.username) : "Create login") + "</span>" +
                            "</button>";

                        tr.appendChild(td6);
                    }

                    tbody.appendChild(tr);
                });
            }

            table.appendChild(tbody);
            tableWrap.appendChild(table);

            updateCounts();

            panel.innerHTML = lastNotice;
        }

        renderRef = renderRows;

        searchEl.addEventListener("input", renderRows);

        statusFilterEl.addEventListener(
            "change",
            renderRows
        );

        document.getElementById("addTeacherBtn")
            .addEventListener("click", function () {

                bootstrap.Modal
                    .getOrCreateInstance(
                        document.getElementById("teacherModal")
                    )
                    .show();
            });

        tableWrap.addEventListener("click", function (e) {

            const loginBtn = e.target.closest("[data-login]");

            if (loginBtn && canManageLogins()) {

                const teacher = teachers.find(function (t) {
                    return String(t.id) === loginBtn.getAttribute("data-login");
                });

                if (teacher) {
                    window.AccountManager.openLoginManager(
                        "teacher",
                        teacher,
                        function () { if (renderRef) renderRef(); }
                    );
                }

                return;
            }

            const btn =
                e.target.closest("[data-mark]");

            if (!btn) return;

            const id =
                Number(btn.getAttribute("data-id"));

            const newStatus =
                btn.getAttribute("data-mark");

            const teacher = teachers.find(function (t) {
                return t.id === id;
            });

            if (teacher && teacher.todayStatus !== newStatus) {

                teacher.todayStatus = newStatus;

                teacher.checkIn =
                    newStatus === "Present"
                        ? currentTimeStr()
                        : "-";

                tStore.mark(teacher.id, newStatus, teacher.checkIn);

                saveTeachers(teachers);

                if (window.logAudit) {
                    window.logAudit(
                        "Teachers",
                        "Marked " +
                        teacher.name +
                        " as " +
                        newStatus
                    );
                }

                lastNotice =
                    '<div class="content-card notify-card">' +
                    '<div class="notify-head">' +
                    '<i class="bi bi-check-circle-fill"></i>' +
                    '<strong>' +
                    esc(teacher.name) +
                    ' attendance has been marked as "' +
                    esc(newStatus) +
                    '".</strong></div></div>';

                renderRows();
            }
        });

        renderRows();
    }

    window.Pages.teachers = {
        html: html,
        init: init
    };

})();