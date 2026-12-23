document.addEventListener("DOMContentLoaded", function () {

    const pageContent =
        document.getElementById("pageContent");

    const pageTitle =
        document.getElementById("pageTitle");

    const pageSubtitle =
        document.getElementById("pageSubtitle");

    const sidebar =
        document.getElementById("sidebar");

    // Preserve the dashboard shell supplied by index.html.
    document.title = "AI Campus Flow";
    const dashboardHTML = pageContent.innerHTML;

    // Keep audit activity available across reloads for the dashboard and audit log.
    const AUDIT_STORAGE_KEY = "aicampusflow_audit_log";

    try {
        const storedAudit = JSON.parse(
            localStorage.getItem(AUDIT_STORAGE_KEY) || "[]"
        );

        if (Array.isArray(storedAudit)) {
            window.AuditLog = storedAudit
                .concat(Array.isArray(window.AuditLog) ? window.AuditLog : [])
                .slice(0, 300);
        }

    } catch (error) {
        window.AuditLog = window.AuditLog || [];
    }

    if (
        typeof window.logAudit === "function" &&
        !window.logAudit.__aicampusflowPersistent
    ) {

        const originalLogAudit = window.logAudit;

        const wrappedLogAudit = function () {

            const result = originalLogAudit.apply(this, arguments);

            try {
                localStorage.setItem(
                    AUDIT_STORAGE_KEY,
                    JSON.stringify((window.AuditLog || []).slice(0, 300))
                );
            } catch (error) {
                console.warn("Audit log could not be persisted.", error);
            }

            return result;
        };

        wrappedLogAudit.__aicampusflowPersistent = true;
        window.logAudit = wrappedLogAudit;
    }

    // ---------- Pakistan Time Helpers ----------

    function karachiDateParts(date) {

        return new Intl.DateTimeFormat("en-GB", {

            timeZone: "Asia/Karachi",

            year: "numeric",

            month: "2-digit",

            day: "2-digit",

            hour: "2-digit",

            hourCycle: "h23"

        }).formatToParts(date || new Date()).reduce((out, part) => {

            if (part.type !== "literal") {
                out[part.type] = part.value;
            }

            return out;

        }, {});
    }

    function karachiDateKey(date) {
        return window.PKTime.todayKey(date);
    }

    function updateDateDisplay() {

        const dateNode =
            document.getElementById("currentDate");

        if (!dateNode) return;

        dateNode.textContent = new Intl.DateTimeFormat("en-GB", {

            timeZone: "Asia/Karachi",

            day: "2-digit",

            month: "short",

            year: "numeric"

        }).format(new Date());
    }

    // ---------- Dynamic Dashboard Greeting ----------

    function updateDashboardGreeting() {

        if (!pageContent) return;

        const role =
            (window.AppConfig && window.AppConfig.role) || "";

        const userName =
            (window.AppConfig && window.AppConfig.currentUser) || "";

        const displayName = userName || (
            role === "Owner / Principal"
                ? "Principal"
                : role || "User"
        );

        const hour = Number(
            karachiDateParts(new Date()).hour || 0
        );

        const greeting =
            hour < 12
                ? "Good Morning"
                : hour < 17
                    ? "Good Afternoon"
                    : "Good Evening";

        const heading = pageContent.querySelector(
            "#dashboardGreeting, .welcome-section h2"
        );

        if (heading) {
            heading.textContent = `${greeting}, ${displayName}!`;
        }

        const subtitle = pageContent.querySelector(
            "#dashboardGreetingSubtitle"
        );

        if (subtitle) {
            subtitle.textContent =
                "Here is your school's current overview.";
        }
    }

    window.refreshDashboardGreeting =
        updateDashboardGreeting;

    // ---------- Dynamic Dashboard Metrics ----------

    function currency(value) {
        return "Rs. " +
            Math.round(Number(value) || 0).toLocaleString("en-PK");
    }

    function getDashboardMetrics() {

        let studentRows = [];

        try {

            studentRows = typeof window.getStudents === "function"
                ? window.getStudents()
                : (
                    typeof window.__getAllStudents === "function"
                        ? window.__getAllStudents()
                        : []
                );

        } catch (error) {
            studentRows = [];
        }

        if (!Array.isArray(studentRows)) {
            studentRows = [];
        }

        // Teachers: use the module API when available, then UserStore.
        let teacherRows = [];

        try {

            if (typeof window.getTeachers === "function") {

                teacherRows = window.getTeachers() || [];

            } else if (
                window.UserStore &&
                typeof window.UserStore.list === "function"
            ) {

                teacherRows = window.UserStore.list().filter(
                    user =>
                        String(user.role || "").toLowerCase() === "teacher"
                );
            }

        } catch (error) {
            teacherRows = [];
        }

        if (!Array.isArray(teacherRows)) {
            teacherRows = [];
        }

        // Attendance records.
        let attendanceRows = [];

        try {

            if (typeof window.getAttendanceRecords === "function") {

                attendanceRows = window.getAttendanceRecords() || [];

            } else if (window.AttendanceStore) {

                const today = window.PKTime.todayKey();
                const day = window.AttendanceStore.students.getDay(today);

                attendanceRows = Object.keys(day).map(id => ({
                    studentId: Number(id),
                    status: day[id],
                    date: today
                }));
            }

        } catch (error) {
            attendanceRows = [];
        }

        if (!Array.isArray(attendanceRows)) {
            attendanceRows = [];
        }

        const todayKey = karachiDateKey(new Date());

        const attendanceToday = attendanceRows.filter(row => {

            const rowDate = String(
                row.date || row.attendanceDate || ""
            ).slice(0, 10);

            return rowDate === todayKey;
        });

        const attendanceByStudent = new Map();

        attendanceToday.forEach(row => {

            const id = Number(
                row.studentId != null
                    ? row.studentId
                    : row.id
            );

            if (id) {
                attendanceByStudent.set(
                    id,
                    String(row.status || "").toLowerCase()
                );
            }
        });

        let present = 0;
        let absent = 0;
        let leave = 0;

        studentRows.forEach(student => {

            const status =
                attendanceByStudent.get(Number(student.id));

            if (status === "present") {
                present++;
            } else if (status === "absent") {
                absent++;
            } else if (status === "leave" || status === "on leave") {
                leave++;
            }

        });

        const marked = present + absent + leave;

        const attendancePct = marked
            ? Math.round((present / marked) * 100)
            : 0;

        // Current fee records and student fee statuses.
        let feeRows = [];

        try {

            feeRows = typeof window.getFeeRecords === "function"
                ? window.getFeeRecords() || []
                : [];

        } catch (error) {
            feeRows = [];
        }

        if (!Array.isArray(feeRows)) {
            feeRows = [];
        }

        const feeByStudent = new Map(
            feeRows.map(row => [
                Number(row.studentId),
                row
            ])
        );

        let pendingFees = 0;
        let pendingFeeCount = 0;

        studentRows.forEach(student => {

            const feeRecord =
                feeByStudent.get(Number(student.id));

            const status = String(
                student.fee ||
                (feeRecord && feeRecord.status) ||
                "Pending"
            ).toLowerCase();

            if (status !== "paid" && status !== "received") {

                const amount = window.studentFee(student);

                pendingFees += amount;
                pendingFeeCount++;
            }

        });

        // Admission inquiries.
        let inquiries = [];

        try {

            inquiries = typeof window.getInquiries === "function"
                ? window.getInquiries() || []
                : [];

        } catch (error) {
            inquiries = [];
        }

        if (!Array.isArray(inquiries)) {
            inquiries = [];
        }

        const contacted = inquiries.filter(item =>

            /contact|replied|converted|admitted/i.test(
                String(item.status || item.followUpStatus || "")
            )

        ).length;

        return {

            totalStudents: studentRows.length,

            totalTeachers: teacherRows.length,

            present,

            absent,

            leave,

            marked,

            attendancePct,

            pendingFees,

            pendingFeeCount,

            inquiryCount: inquiries.length,

            contacted

        };
    }

    // ---------- Recent Activities ----------

    // Any new audit entry (login, save, delete...) refreshes the
    // dashboard list and notifications straight away, and is saved.
    window.addEventListener("aicampusflow:audit", function () {

        try {
            localStorage.setItem(
                AUDIT_STORAGE_KEY,
                JSON.stringify((window.AuditLog || []).slice(0, 300))
            );
        } catch (error) {}

        renderRecentActivities();
        renderNotifications();
    });

    function renderRecentActivities() {

        const host =
            document.getElementById("recentActivitiesList");

        if (!host) return;

        const auditRows = Array.isArray(window.AuditLog)
            ? window.AuditLog.slice(0, 5)
            : [];

        if (!auditRows.length) {

            host.innerHTML = `
                <p class="text-secondary mb-0">
                    No recent activity has been recorded.
                </p>
            `;

            return;
        }

        host.innerHTML = auditRows.map(function (entry, index) {

            const moduleName =
                String(entry.module || "Activity");

            const action =
                String(entry.action || "");

            const timeValue =
                entry.time instanceof Date
                    ? entry.time
                    : new Date(entry.time || Date.now());

            const timeText = Number.isNaN(timeValue.getTime())
                ? ""
                : timeValue.toLocaleTimeString("en-GB", {
                    timeZone: "Asia/Karachi",
                    hour: "2-digit",
                    minute: "2-digit"
                });

            const icon =
                /fee|payment/i.test(moduleName)
                    ? "bi-cash-stack"
                    : /student|admission/i.test(moduleName)
                        ? "bi-person-plus"
                        : /complaint/i.test(moduleName)
                            ? "bi-chat-left-text"
                            : "bi-activity";

            return `
                <div class="activity-item">

                    <div class="activity-icon ${
                        index % 2 ? "green" : "blue"
                    }">
                        <i class="bi ${icon}"></i>
                    </div>

                    <div>
                        <strong>${esc(moduleName)}</strong>
                        <p>${esc(action)}</p>
                    </div>

                    <span>${esc(timeText)}</span>

                </div>
            `;

        }).join("");
    }

    function updateDashboardMetrics() {

        const metrics = getDashboardMetrics();

        const setText = (id, value) => {

            const node = document.getElementById(id);

            if (node) {
                node.textContent = value;
            }

        };

        setText(
            "dashTotalStudents",
            metrics.totalStudents.toLocaleString("en-PK")
        );

        setText(
            "dashPresentToday",
            metrics.present.toLocaleString("en-PK")
        );

        setText(
            "dashTotalTeachers",
            metrics.totalTeachers.toLocaleString("en-PK")
        );

        setText(
            "dashPendingFees",
            currency(metrics.pendingFees)
        );

        setText(
            "dashStudentsCaption",
            "Current student records"
        );

        setText(
            "dashAttendanceCaption",
            metrics.attendancePct + "% of marked attendance"
        );

        setText(
            "dashPendingFeeCaption",
            metrics.pendingFeeCount + " students pending"
        );

        setText(
            "dashAttendancePct",
            metrics.attendancePct + "%"
        );

        setText(
            "dashAttendancePresent",
            metrics.present.toLocaleString("en-PK")
        );

        setText(
            "dashAttendanceAbsent",
            metrics.absent.toLocaleString("en-PK")
        );

        setText(
            "dashAttendanceTotal",
            metrics.totalStudents.toLocaleString("en-PK")
        );

        setText(
            "dashInquiryCount",
            metrics.inquiryCount.toLocaleString("en-PK")
        );

        setText(
            "dashInquiryCaption",
            metrics.contacted + " inquiries contacted"
        );

        const bar =
            document.getElementById("dashInquiryProgress");

        if (bar) {

            bar.style.width = (
                metrics.inquiryCount
                    ? Math.round(
                        metrics.contacted / metrics.inquiryCount * 100
                    )
                    : 0
            ) + "%";
        }

        renderRecentActivities();
    }

    window.refreshDashboardMetrics =
        updateDashboardMetrics;

    // ---------- Notifications Dropdown ----------

    function renderNotifications() {

        const host =
            document.getElementById("notificationDropdownList");

        if (!host) return;

        const entries = Array.isArray(window.AuditLog)
            ? window.AuditLog.slice(0, 6)
            : [];

        host.innerHTML = entries.length

            ? entries.map(entry => {

                const time =
                    entry.time instanceof Date
                        ? entry.time
                        : new Date(entry.time || Date.now());

                const label = Number.isNaN(time.getTime())
                    ? ""
                    : time.toLocaleString("en-GB", {
                        timeZone: "Asia/Karachi",
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit"
                    });

                return `
                    <div class="notification-entry">

                        <strong>${esc(entry.module || "Activity")}</strong>

                        <p>${esc(entry.action || "")}</p>

                        <small>${esc(label)}</small>

                    </div>
                `;

            }).join("")

            : `
                <p class="notification-empty">
                    No recent notifications.
                </p>
            `;
    }

    const notificationButton =
        document.getElementById("notificationButton");

    const notificationDropdown =
        document.getElementById("notificationDropdown");

    if (notificationButton && notificationDropdown) {

        notificationButton.addEventListener("click", function (event) {

            event.stopPropagation();

            const opening = notificationDropdown.hidden;

            renderNotifications();

            notificationDropdown.hidden = !opening;

            notificationButton.setAttribute(
                "aria-expanded",
                String(opening)
            );

        });

        document.addEventListener("click", function (event) {

            if (!event.target.closest(".notification-menu-wrap")) {

                notificationDropdown.hidden = true;

                notificationButton.setAttribute(
                    "aria-expanded",
                    "false"
                );
            }

        });
    }

    // ---------- Responsive Sidebar Drawer ----------

    const menuToggle =
        document.getElementById("menuToggle");

    const sidebarBackdrop =
        document.getElementById("sidebarBackdrop");

    function setSidebarOpen(open) {

        if (!sidebar) return;

        sidebar.classList.toggle("show", Boolean(open));

        if (sidebarBackdrop) {
            sidebarBackdrop.hidden = !open;
        }

        if (menuToggle) {
            menuToggle.setAttribute(
                "aria-expanded",
                String(Boolean(open))
            );
        }

        document.body.classList.toggle(
            "sidebar-open",
            Boolean(open)
        );
    }

    if (menuToggle) {

        menuToggle.addEventListener("click", () =>
            setSidebarOpen(!sidebar.classList.contains("show"))
        );
    }

    if (sidebarBackdrop) {

        sidebarBackdrop.addEventListener(
            "click",
            () => setSidebarOpen(false)
        );
    }

    document.addEventListener("keydown", event => {

        if (event.key === "Escape") {
            setSidebarOpen(false);
        }

    });

    updateDateDisplay();

    // ==================================================
    // STUDENT MASTER DATA
    // ==================================================

    const STUDENTS_KEY =
        "edumanage_students_master";

    const seededStudents = [

        // ---------- Class 5 ----------

        {
            id: 1,
            name: "Ahmed Raza",
            father: "Raza Hussain",
            cls: "5",
            section: "A",
            roll: "501",
            phone: "0300-1234567",
            fee: "Paid"
        },

        {
            id: 4,
            name: "Ayesha Khan",
            father: "Khan Zafar",
            cls: "5",
            section: "A",
            roll: "502",
            phone: "0303-4567890",
            fee: "Paid"
        },

        {
            id: 7,
            name: "Hassan Ahmed",
            father: "Ahmed Rauf",
            cls: "5",
            section: "A",
            roll: "503",
            phone: "0306-1234501",
            fee: "Pending"
        },

        {
            id: 8,
            name: "Zoya Malik",
            father: "Malik Imran",
            cls: "5",
            section: "A",
            roll: "504",
            phone: "0307-1234502",
            fee: "Paid"
        },

        {
            id: 9,
            name: "Bilal Hussain",
            father: "Hussain Ali",
            cls: "5",
            section: "A",
            roll: "505",
            phone: "0308-1234503",
            fee: "Paid"
        },

        {
            id: 10,
            name: "Hira Shah",
            father: "Shahid Iqbal",
            cls: "5",
            section: "A",
            roll: "506",
            phone: "0309-1234504",
            fee: "Pending"
        },

        // ---------- Class 6 ----------

        {
            id: 2,
            name: "Fatima Noor",
            father: "Noor Ahmad",
            cls: "6",
            section: "A",
            roll: "601",
            phone: "0301-2345678",
            fee: "Pending"
        },

        {
            id: 11,
            name: "Abdullah Tariq",
            father: "Tariq Mehmood",
            cls: "6",
            section: "A",
            roll: "602",
            phone: "0310-1234505",
            fee: "Paid"
        },

        {
            id: 12,
            name: "Eman Aslam",
            father: "Aslam Javed",
            cls: "6",
            section: "A",
            roll: "603",
            phone: "0311-1234506",
            fee: "Paid"
        },

        {
            id: 13,
            name: "Saad Khalid",
            father: "Khalid Mehmood",
            cls: "6",
            section: "A",
            roll: "604",
            phone: "0312-1234507",
            fee: "Pending"
        },

        {
            id: 14,
            name: "Laiba Rauf",
            father: "Rauf Ahmad",
            cls: "6",
            section: "A",
            roll: "605",
            phone: "0313-1234508",
            fee: "Paid"
        },

        {
            id: 15,
            name: "Huzaifa Akram",
            father: "Akram Ali",
            cls: "6",
            section: "A",
            roll: "606",
            phone: "0314-1234509",
            fee: "Paid"
        },

        // ---------- Class 7 ----------

        {
            id: 3,
            name: "Hamza Ali",
            father: "Ali Akbar",
            cls: "7",
            section: "A",
            roll: "701",
            phone: "0302-3456789",
            fee: "Paid"
        },

        {
            id: 16,
            name: "Anaya Siddiqui",
            father: "Imran Siddiqui",
            cls: "7",
            section: "A",
            roll: "702",
            phone: "0315-1234510",
            fee: "Paid"
        },

        {
            id: 17,
            name: "Ibrahim Qureshi",
            father: "Qureshi Ahmed",
            cls: "7",
            section: "A",
            roll: "703",
            phone: "0316-1234511",
            fee: "Pending"
        },

        {
            id: 18,
            name: "Minahil Abbas",
            father: "Abbas Raza",
            cls: "7",
            section: "A",
            roll: "704",
            phone: "0317-1234512",
            fee: "Paid"
        },

        {
            id: 19,
            name: "Daniyal Sheikh",
            father: "Sheikh Irfan",
            cls: "7",
            section: "A",
            roll: "705",
            phone: "0318-1234513",
            fee: "Pending"
        },

        {
            id: 20,
            name: "Areeba Yousaf",
            father: "Yousaf Khan",
            cls: "7",
            section: "A",
            roll: "706",
            phone: "0319-1234514",
            fee: "Paid"
        },

        // ---------- Class 8 ----------

        {
            id: 5,
            name: "Usman Tariq",
            father: "Tariq Mehmood",
            cls: "8",
            section: "A",
            roll: "801",
            phone: "0304-5678901",
            fee: "Pending"
        },

        {
            id: 6,
            name: "Maryam Iqbal",
            father: "Iqbal Shah",
            cls: "8",
            section: "A",
            roll: "802",
            phone: "0305-6789012",
            fee: "Paid"
        },

        {
            id: 21,
            name: "Ahmed Mustafa",
            father: "Mustafa Kamal",
            cls: "8",
            section: "A",
            roll: "803",
            phone: "0320-1234515",
            fee: "Paid"
        },

        {
            id: 22,
            name: "Fatima Zahra",
            father: "Zahid Hussain",
            cls: "8",
            section: "A",
            roll: "804",
            phone: "0321-1234516",
            fee: "Pending"
        },

        {
            id: 23,
            name: "Shahzaib Raza",
            father: "Raza Ali",
            cls: "8",
            section: "A",
            roll: "805",
            phone: "0322-1234517",
            fee: "Paid"
        },

        {
            id: 24,
            name: "Noor ul Ain",
            father: "Asif Mahmood",
            cls: "8",
            section: "A",
            roll: "806",
            phone: "0323-1234518",
            fee: "Paid"
        }

    ];

    // ---------- Load / Save Students ----------

    function loadStudentMaster() {

        try {

            const raw =
                localStorage.getItem(STUDENTS_KEY);

            const parsed = raw ? JSON.parse(raw) : null;

            if (Array.isArray(parsed) && parsed.length) {
                return parsed;
            }

            // Cloud mode: the school's real list (even if empty) comes
            // from Supabase; demo students are never created.
            if (window.AICF && window.AICF.enabled) {
                return Array.isArray(parsed) ? parsed : [];
            }

            localStorage.setItem(
                STUDENTS_KEY,
                JSON.stringify(seededStudents)
            );

        } catch (error) {}

        return seededStudents.map(
            student => ({ ...student })
        );
    }

    let students = loadStudentMaster();

    function persistStudents() {

        try {

            localStorage.setItem(
                STUDENTS_KEY,
                JSON.stringify(students)
            );

            return true;

        } catch (error) {

            return false;
        }
    }

    window.saveStudents = persistStudents;

    // Sets the monthly fee allotted to one student and saves it.
    window.setAllottedFee = function (id, amount) {

        const student = window.getStudentById(id);
        const value = Math.round(Number(amount));

        if (
            !student ||
            !canSetFees() ||
            String(amount).trim() === "" ||
            !Number.isFinite(value) ||
            value < 0
        ) {
            return false;
        }

        student.allottedFee = value;

        if (!persistStudents()) return false;

        if (typeof window.logAudit === "function") {
            window.logAudit(
                "Fees",
                "Allotted fee for " + student.name + " set to " + currency(value)
            );
        }

        if (document.getElementById("studentRows")) {
            renderStudentRows();
        }

        return true;
    };

    let nextId = students.reduce(
        (max, student) =>
            Math.max(max, Number(student.id) || 0),
        0
    ) + 1;

    // ---------- Public Student APIs ----------

    window.__getAllStudents = function () {
        return students;
    };

    // New student ids: in cloud mode a time-based id, so two devices
    // adding students at the same moment never pick the same number.
    function newStudentId() {
        if (window.AICF && window.AICF.enabled) {
            const used = new Set(students.map(s => Number(s.id)));
            let id = Date.now();
            while (used.has(id)) id++;
            return id;
        }
        return nextId++;
    }

    // Adds and saves a student (used by Admissions → Enroll).
    window.addStudentRecord = function (student) {
        const record = Object.assign({}, student, { id: newStudentId() });
        students.unshift(record);
        persistStudents();
        return record;
    };

    window.getStudents = function () {

        return window.RoleScope

            ? window.RoleScope.filterStudents(students)

            : students.slice();
    };

    window.getStudentById = function (id) {

        const student = students.find(
            s => Number(s.id) === Number(id)
        ) || null;

        if (!student) return null;

        if (
            window.RoleScope &&
            !window.RoleScope.filterStudents([student]).length
        ) {
            return null;
        }

        return student;
    };

    // ==================================================
    // STUDENT PROFILE AGGREGATE API
    // ==================================================

    window.getStudentProfileData = function (id) {

        const student = window.getStudentById(id);

        if (!student) return null;

        return {

            student: student,

            attendance:
                typeof window.getAttendanceForStudent === "function"
                    ? window.getAttendanceForStudent(id)
                    : null,

            fees:
                typeof window.getFeesForStudent === "function"
                    ? window.getFeesForStudent(id)
                    : null,

            complaints:
                typeof window.getComplaints === "function"
                    ? window.getComplaints(id)
                    : [],

            homework:
                typeof window.getHomeworkForStudent === "function"
                    ? window.getHomeworkForStudent(id)
                    : [],

            fines:
                typeof window.getFinesForStudent === "function"
                    ? window.getFinesForStudent(id)
                    : [],

            results:
                typeof window.getResultsForStudent === "function"
                    ? window.getResultsForStudent(id)
                    : []

        };
    };

    // ---------- Fee Records / Reporting Adapter ----------

    // Fee management reads the current fee status from each Student record.
    // These additional records are used by Student Profile and Reports.

    const FEE_RECORDS_KEY =
        "edumanage_fee_records";

    function ensureDemoFeeRecords() {

        let existing = null;

        try {
            existing = JSON.parse(
                localStorage.getItem(FEE_RECORDS_KEY) || "null"
            );
        } catch (error) {}

        if (
            Array.isArray(existing) &&
            existing.length
        ) {
            return existing;
        }

        if (window.AICF && window.AICF.enabled) {
            return Array.isArray(existing) ? existing : [];
        }

        const records = students.map(
            (student, index) => ({

                id: index + 1,

                studentId: Number(student.id),

                studentName: student.name,

                className: student.cls,

                month: window.PKTime.monthLabel(),

                amount: window.studentFee(student),

                dueDate: window.PKTime.monthKey() + "-01",

                status:
                    student.fee === "Paid"
                        ? "Paid"
                        : "Pending"

            })
        );

        try {
            localStorage.setItem(
                FEE_RECORDS_KEY,
                JSON.stringify(records)
            );
        } catch (error) {}

        return records;
    }

    window.getFeeRecords = function (studentId) {

        const records = ensureDemoFeeRecords();

        const recordByStudent = new Map(
            records.map(record => [Number(record.studentId), record])
        );

        // Each record is the student's fee for the running month, so
        // the month and due date always follow the Pakistan calendar.
        const month = window.PKTime.monthLabel();
        const dueDate = window.PKTime.monthKey() + "-01";

        // Amount and status always come from the Student record.
        const rows = window.getStudents().map(student =>
            Object.assign({}, recordByStudent.get(Number(student.id)), {
                studentId: Number(student.id),
                studentName: student.name,
                className: student.cls,
                amount: window.studentFee(student),
                status: student.fee === "Paid" ? "Paid" : "Pending",
                month: month,
                dueDate: dueDate
            })
        );

        return studentId == null
            ? rows
            : rows.filter(
                record =>
                    Number(record.studentId) === Number(studentId)
            );
    };

    window.getFeesForStudent = function (studentId) {

        const student =
            window.getStudentById(studentId);

        if (!student) return null;

        return window.getFeeRecords(studentId);
    };

    // ==================================================
    // CONSISTENT DATA — TEACHER ASSIGNMENTS / ATTENDANCE
    // ==================================================

    function findOrCreateDemoTeacher(username, name, phone) {

        if (!window.UserStore) return null;

        let user = window.UserStore.list().find(
            item =>
                String(item.username || "").toLowerCase() ===
                username.toLowerCase()
        );

        if (!user) {

            user = window.UserStore.add({

                name: name,

                username: username,

                // No default password: the Principal sets one in Settings.
                password: "",

                phone: phone,

                role: "Teacher",

                assignedClasses: []

            });
        }

        return user;
    }

    function normalizeDemoClass(value) {

        return String(value == null ? "" : value)
            .trim()
            .toLowerCase()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    function ensureDemoTeacherAssignments() {

        if (window.AICF && window.AICF.enabled) return;

        const store = window.TeacherAssignmentStore;

        if (!store || typeof store.list !== "function") {
            return;
        }

        const demoTeacher = window.UserStore
            ? window.UserStore.list().find(
                user =>
                    String(user.username || "").toLowerCase() === "teacher"
            )
            : null;

        const missAyesha = findOrCreateDemoTeacher(
            "demo_teacher_6",
            "Miss Ayesha",
            "0300-5550101"
        );

        const sirBilal = findOrCreateDemoTeacher(
            "demo_teacher_7",
            "Sir Bilal",
            "0300-5550102"
        );

        const missSana = findOrCreateDemoTeacher(
            "demo_teacher_8",
            "Miss Sana",
            "0300-5550103"
        );

        const seedTeachers = [

            {
                teacher: demoTeacher,
                rows: [
                    {
                        className: "5",
                        subject: "Mathematics",
                        classTeacher: true
                    },
                    {
                        className: "6",
                        subject: "English",
                        classTeacher: false
                    }
                ]
            },

            {
                teacher: missAyesha,
                rows: [
                    {
                        className: "6",
                        subject: "Urdu",
                        classTeacher: true
                    },
                    {
                        className: "7",
                        subject: "Mathematics",
                        classTeacher: false
                    }
                ]
            },

            {
                teacher: sirBilal,
                rows: [
                    {
                        className: "7",
                        subject: "Science",
                        classTeacher: true
                    },
                    {
                        className: "8",
                        subject: "Urdu",
                        classTeacher: false
                    }
                ]
            },

            {
                teacher: missSana,
                rows: [
                    {
                        className: "8",
                        subject: "English",
                        classTeacher: true
                    },
                    {
                        className: "5",
                        subject: "English",
                        classTeacher: false
                    }
                ]
            }

        ];

        // Remove only auto-migrated Other placeholders.
        // Preserve named assignments.

        if (demoTeacher) {

            store.list().filter(row =>

                Number(row.teacherId) === Number(demoTeacher.id) &&

                String(row.subject || "").trim().toLowerCase() === "other" &&

                !row.classTeacher

            ).forEach(row => store.remove(row.id));

        }

        const classTeacherExists = className =>

            store.list().some(row =>

                normalizeDemoClass(row.className) ===
                    normalizeDemoClass(className) &&

                !!row.classTeacher

            );

        seedTeachers.forEach(group => {

            if (!group.teacher) return;

            group.rows.forEach(row => {

                const alreadyExists = store.list().some(existing =>

                    Number(existing.teacherId) ===
                        Number(group.teacher.id) &&

                    normalizeDemoClass(existing.className) ===
                        normalizeDemoClass(row.className) &&

                    String(existing.subject || "").trim().toLowerCase() ===
                        row.subject.toLowerCase()

                );

                if (alreadyExists) return;

                // Preserve the existing Class Teacher assignment.

                if (
                    row.classTeacher &&
                    classTeacherExists(row.className)
                ) {
                    return;
                }

                store.add({

                    teacherId: group.teacher.id,

                    teacherName: group.teacher.name,

                    className: row.className,

                    subject: row.subject,

                    classTeacher: row.classTeacher

                });

            });

        });
    }

    // ---------- Attendance Records ----------

    function ensureDemoAttendanceRecords() {

        if (window.AICF && window.AICF.enabled) return;

        // First run only: seed today's attendance (Pakistan date) so a new
        // install has something to show. Never touches existing history.
        const store = window.AttendanceStore && window.AttendanceStore.students;

        if (!store || store.days().length) return;

        let seeded = false;

        try {
            seeded = localStorage.getItem("edumanage_attendance_seeded") === "1";
        } catch (error) {}

        if (seeded) return;

        const statuses = [
            "Present",
            "Present",
            "Present",
            "Absent",
            "Present",
            "Leave"
        ];

        const day = {};

        students.forEach(function (student, index) {
            day[String(student.id)] = statuses[index % statuses.length];
        });

        store.setDay(window.PKTime.todayKey(), day);

        try {
            localStorage.setItem("edumanage_attendance_seeded", "1");
        } catch (error) {}
    }

    // Initialize existing local data adapters once.
    ensureDemoTeacherAssignments();
    ensureDemoAttendanceRecords();
    ensureDemoFeeRecords();

    // ---------- Shared Class List ----------

    const classes = [

        "Nursery",
        "Prep",
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "1st Year",
        "2nd Year"

    ];

    function classOptionLabel(value) {

        const className =
            String(value == null ? "" : value).trim();

        return /^(Nursery|Prep|1st Year|2nd Year)$/i.test(className)
            ? className
            : "Class " + className;
    }

    // ==================================================
    // PAGE DEFINITIONS
    // ==================================================

    const pages = {

        dashboard: {
            title: "Dashboard Overview",
            sub: "Your school overview and daily activity."
        },

        students: {
            title: "Student Management",
            sub: "View, search and add student records."
        },

        teachers: {
            title: "Teacher Management",
            sub: "Manage your teaching staff."
        },

        attendance: {
            title: "Attendance Management",
            sub: "Track daily and teacher attendance."
        },

        admissions: {
            title: "Admission Management",
            sub: "Handle new admission inquiries."
        },

        fees: {
            title: "Fee Management",
            sub: "Track fee collection and pending dues."
        },

        complaints: {
            title: "Complaints Management",
            sub: "Track and acknowledge parent complaints."
        },

        books: {
            title: "Books & Syllabus",
            sub: "Upload and organise books and syllabus."
        },

        reports: {
            title: "Reports & Analytics",
            sub: "Daily reports for the Principal."
        },

        homework: {
            title: "Daily Homework",
            sub: "Assign and view class-wise homework."
        },

        fines: {
            title: "Fines & Challans",
            sub: "Issue and track fines."
        },

        inquiries: {
            title: "Inquiry Inbox",
            sub: "WhatsApp, Facebook and Instagram inquiries."
        },

        "ai-assistant": {
            title: "AI Assistant",
            sub: "Ask questions about homework, fines and more."
        },

        settings: {
            title: "Settings",
            sub: "School info, package, users and audit log."
        }

    };

    // ---------- Escape HTML ----------

    function esc(text) {

        const d = document.createElement("div");

        d.textContent = text;

        return d.innerHTML;
    }

    // ==================================================
    // ADD STUDENT MODAL
    // ==================================================

    const classOptions = classes.map(
        c => `<option value="${esc(c)}">${esc(classOptionLabel(c))}</option>`
    ).join("");

    document.body.insertAdjacentHTML("beforeend", `

    <div
        class="modal fade"
        id="studentModal"
        tabindex="-1"
        aria-hidden="true"
    >

        <div class="modal-dialog modal-dialog-centered">

            <div class="modal-content">

                <div class="modal-header">

                    <h5 class="modal-title">
                        Add New Student
                    </h5>

                    <button
                        type="button"
                        class="btn-close"
                        data-bs-dismiss="modal"
                    ></button>

                </div>

                <form id="studentForm" novalidate>

                    <div class="modal-body">

                        <div class="row g-3">

                            <div class="col-md-6">

                                <label class="form-label" for="sName">
                                    Student Name
                                </label>

                                <input
                                    type="text"
                                    class="form-control"
                                    id="sName"
                                    required
                                >

                            </div>

                            <div class="col-md-6">

                                <label class="form-label" for="sFather">
                                    Father Name
                                </label>

                                <input
                                    type="text"
                                    class="form-control"
                                    id="sFather"
                                    required
                                >

                            </div>

                            <div class="col-md-4">

                                <label class="form-label" for="sClass">
                                    Class
                                </label>

                                <select
                                    class="form-select"
                                    id="sClass"
                                    required
                                >
                                    <option value="" disabled selected>Select class</option>
                                    ${classOptions}
                                </select>

                            </div>

                            <div class="col-md-4">

                                <label class="form-label" for="sRoll">
                                    Roll No
                                </label>

                                <input
                                    type="text"
                                    class="form-control"
                                    id="sRoll"
                                    required
                                >

                            </div>

                            <div class="col-md-4">

                                <label class="form-label" for="sFee">
                                    Fee Status
                                </label>

                                <select
                                    class="form-select"
                                    id="sFee"
                                    required
                                >
                                    <option value="Paid">Paid</option>
                                    <option value="Pending">Pending</option>
                                </select>

                            </div>

                            <div class="col-md-6" id="sAllottedFeeCol">

                                <label class="form-label" for="sAllottedFee">
                                    Allotted Fee (Rs. / month)
                                </label>

                                <input
                                    type="number"
                                    class="form-control"
                                    id="sAllottedFee"
                                    min="0"
                                    step="any"
                                    inputmode="numeric"
                                    placeholder="e.g. 3000"
                                    required
                                >

                            </div>

                            <div class="col-md-6" id="sPhoneCol">

                                <label class="form-label" for="sPhone">
                                    Parent WhatsApp / Phone
                                </label>

                                <input
                                    type="text"
                                    class="form-control"
                                    id="sPhone"
                                    placeholder="03XX-XXXXXXX"
                                    required
                                >

                            </div>

                        </div>

                    </div>

                    <div class="modal-footer">

                        <button
                            type="button"
                            class="btn btn-light"
                            data-bs-dismiss="modal"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            class="primary-btn"
                        >
                            Save Student
                        </button>

                    </div>

                </form>

            </div>

        </div>

    </div>

    `);

    const modalEl =
        document.getElementById("studentModal");

    const modal =
        new bootstrap.Modal(modalEl);

    const form =
        document.getElementById("studentForm");

    // ---------- Student Form Validation ----------

    function getFieldError(control) {

        if (control.disabled || control.type === "hidden") {
            return "";
        }

        if (
            control.required &&
            !String(control.value || "").trim()
        ) {
            return "This field is required.";
        }

        if (control.validity && control.validity.typeMismatch) {
            return "Enter a valid value.";
        }

        if (control.validity && control.validity.patternMismatch) {
            return "Please use the required format.";
        }

        if (control.validity && control.validity.tooShort) {
            return `Enter at least ${control.minLength} characters.`;
        }

        if (control.validity && control.validity.rangeUnderflow) {
            return `Value must be at least ${control.min}.`;
        }

        return "";
    }

    function showFieldErrors(targetForm) {

        let firstInvalid = null;

        targetForm.querySelectorAll(
            "input, select, textarea"
        ).forEach(control => {

            if (
                control.type === "submit" ||
                control.type === "button" ||
                control.type === "checkbox"
            ) {
                return;
            }

            let error = targetForm.querySelector(
                `[data-field-error-for="${control.id}"]`
            );

            if (!error) {

                error = document.createElement("small");

                error.className = "field-error";

                error.dataset.fieldErrorFor = control.id;

                control.insertAdjacentElement("afterend", error);
            }

            const message = getFieldError(control);

            error.textContent = message;

            error.hidden = !message;

            control.classList.toggle(
                "is-invalid",
                Boolean(message)
            );

            if (message && !firstInvalid) {
                firstInvalid = control;
            }

        });

        if (firstInvalid) {
            firstInvalid.focus();
        }

        return !firstInvalid;
    }

    form.addEventListener("input", event => {

        const control = event.target;

        if (!control.matches("input, select, textarea")) {
            return;
        }

        const error = form.querySelector(
            `[data-field-error-for="${control.id}"]`
        );

        if (!error) return;

        const message = getFieldError(control);

        error.textContent = message;
        error.hidden = !message;

        control.classList.toggle(
            "is-invalid",
            Boolean(message)
        );
    });

    // ---------- Save New Student ----------

    form.addEventListener("submit", function (event) {

        event.preventDefault();

        if (!canAddStudents()) {
            return;
        }

        if (
            !form.checkValidity() ||
            !showFieldErrors(form)
        ) {

            form.classList.add("was-validated");

            showFieldErrors(form);

            return;
        }

        const newStudent = {

            id: newStudentId(),

            name: document.getElementById("sName")
                .value.trim(),

            father: document.getElementById("sFather")
                .value.trim(),

            cls: document.getElementById("sClass").value,

            roll: document.getElementById("sRoll")
                .value.trim(),

            phone: document.getElementById("sPhone")
                .value.trim(),

            fee: document.getElementById("sFee").value

        };

        if (canSetFees()) {
            newStudent.allottedFee = Math.round(
                Number(document.getElementById("sAllottedFee").value)
            );
        }

        if (!canAddStudentToClass(newStudent.cls)) {
            return;
        }

        students.unshift(newStudent);

        persistStudents();

        // Every new student gets a username and password for the
        // student / parent portal, shown once to forward.
        // In cloud mode the student row is uploaded first, so the
        // server can check the class before creating the login.
        if (canManageLogin(newStudent)) {

            const closed = new Promise(resolve => {
                document.getElementById("studentModal").addEventListener(
                    "hidden.bs.modal", resolve, { once: true }
                );
            });

            const loginPromise = Promise.resolve(
                window.AICF && window.AICF.enabled ? window.AICF.flush() : null
            ).then(() => window.AccountManager.createStudentLogin(newStudent));

            Promise.all([loginPromise, closed]).then(([res]) => {
                renderStudentRows();
                if (res && res.ok) {
                    window.AccountManager.showCredentials(
                        "student", newStudent, res.user, res.password
                    );
                } else if (res && res.message) {
                    alert(newStudent.name + " was added, but the login could not be created: " +
                        res.message + " Use the Login button to try again.");
                }
            });
        }

        if (typeof window.logAudit === "function") {

            window.logAudit(
                "Students",
                "Added " +
                newStudent.name +
                " to " +
                classOptionLabel(newStudent.cls)
            );
        }

        form.reset();

        form.classList.remove("was-validated");

        form.querySelectorAll(".field-error").forEach(node => {
            node.textContent = "";
            node.hidden = true;
        });

        form.querySelectorAll(".is-invalid").forEach(node => {
            node.classList.remove("is-invalid");
        });

        modal.hide();

        renderStudentRows();

    });

    // ---------- Student add / login permissions ----------

    function canAddStudents() {
        return !window.RoleScope ||
            (typeof window.RoleScope.canAddStudents === "function"
                ? window.RoleScope.canAddStudents()
                : window.RoleScope.canManageStudents());
    }

    // Principal, Administrator and Accountant decide the fee.
    function canSetFees() {
        return !window.RoleScope || window.RoleScope.canManageFees();
    }

    function canAddStudentToClass(cls) {
        return !window.RoleScope ||
            (typeof window.RoleScope.canAddStudentToClass === "function"
                ? window.RoleScope.canAddStudentToClass(cls)
                : window.RoleScope.canManageStudents());
    }

    function canManageStudentRecords() {
        return !window.RoleScope || window.RoleScope.canManageStudents();
    }

    function canManageLogin(student) {
        return !!(window.AccountManager &&
            window.AccountManager.canManageStudentLogin(student));
    }

    // Actions column: Administrators (delete + login) and teachers (login).
    function showStudentActions() {
        return canManageStudentRecords() || canAddStudents();
    }

    // ==================================================
    // STUDENTS PAGE
    // ==================================================

    function studentsPageHTML() {

        const filterOptions = classes.map(
            c => `
                <option value="${esc(c)}">
                    ${esc(classOptionLabel(c))}
                </option>
            `
        ).join("");

        const canManage = canAddStudents();

        const showActions = showStudentActions();

        return `

        <div class="page-toolbar">

            <div class="search-box">

                <i class="bi bi-search"></i>

                <input
                    type="text"
                    id="studentSearch"
                    placeholder="Search by name, father name or roll no..."
                >

            </div>

            <select
                class="form-select filter-select"
                id="classFilter"
            >

                <option value="">
                    All Classes
                </option>

                ${filterOptions}

            </select>

            ${
                canManage

                    ? `
                        <button
                            class="primary-btn"
                            id="addStudentBtn"
                            type="button"
                        >
                            <i class="bi bi-plus-lg"></i>
                            Add Student
                        </button>
                    `

                    : ""
            }

        </div>

        <div class="content-card table-card">

            <div class="card-heading">

                <div>
                    <h5>Student Records</h5>
                    <p id="studentCount"></p>
                </div>

            </div>

            <div class="table-responsive">

                <table class="table align-middle data-table">

                    <thead>

                        <tr>

                            <th>Student</th>

                            <th>Father Name</th>

                            <th>Class</th>

                            <th>Roll No</th>

                            <th>Parent Phone</th>

                            <th>Fee</th>

                            ${
                                showActions
                                    ? "<th>Actions</th>"
                                    : ""
                            }

                        </tr>

                    </thead>

                    <tbody id="studentRows"></tbody>

                </table>

            </div>

        </div>

        `;
    }

    // ---------- Render Student Rows ----------

    function renderStudentRows() {

        const q = document.getElementById("studentSearch")
            .value.toLowerCase().trim();

        const cls =
            document.getElementById("classFilter").value;

        const scopedStudents = window.RoleScope

            ? window.RoleScope.filterStudents(students)

            : students.slice();

        const list = scopedStudents.filter(function (student) {

            const matchText =
                !q ||
                String(student.name || "").toLowerCase().includes(q) ||
                String(student.father || "").toLowerCase().includes(q) ||
                String(student.roll || "").toLowerCase().includes(q);

            const matchClass =
                !cls || student.cls === cls;

            return matchText && matchClass;

        });

        document.getElementById("studentCount")
            .textContent =
                list.length +
                " of " +
                scopedStudents.length +
                " students";

        const tbody =
            document.getElementById("studentRows");

        if (!list.length) {

            tbody.innerHTML = `

                <tr>

                    <td
                        colspan="${showStudentActions() ? 7 : 6}"
                        class="empty-state"
                    >
                        No students found.
                    </td>

                </tr>

            `;

            return;
        }

        tbody.innerHTML = list.map(function (student) {

            const initials = String(student.name || "")
                .split(" ")
                .map(word => word[0] || "")
                .join("")
                .slice(0, 2)
                .toUpperCase();

            return `

            <tr>

                <td data-label="Student">

                    <div class="d-flex align-items-center gap-2">

                        <div class="profile-avatar small-avatar">
                            ${esc(initials)}
                        </div>

                        <strong>${esc(student.name)}</strong>

                    </div>

                </td>

                <td data-label="Father Name">
                    ${esc(student.father)}
                </td>

                <td data-label="Class">
                    ${esc(classOptionLabel(student.cls))}
                </td>

                <td data-label="Roll No">
                    ${esc(student.roll)}
                </td>

                <td data-label="Parent Phone">
                    ${esc(student.phone)}
                </td>

                <td data-label="Fee Status">

                    <span class="status-badge ${
                        student.fee === "Paid" ? "paid" : "pending"
                    }">

                        ${esc(student.fee)}

                    </span>

                    <div class="sub-text">
                        ${currency(window.studentFee(student))}
                    </div>

                </td>

                ${
                    showStudentActions()

                        ? `
                            <td
                                class="text-end text-nowrap"
                                data-label="Actions"
                            >

                                ${
                                    canManageLogin(student)
                                        ? (() => {
                                            const login = window.AccountManager.findStudentLogin(student);
                                            return `
                                                <button
                                                    class="login-btn${login ? "" : " none"}"
                                                    type="button"
                                                    data-student-login="${student.id}"
                                                    title="Login access"
                                                    aria-label="Login access for ${esc(student.name)}"
                                                >
                                                    <i class="bi ${login ? "bi-key-fill" : "bi-person-plus"}" aria-hidden="true"></i>
                                                    <span>${login ? esc(login.username) : "Create login"}</span>
                                                </button>
                                            `;
                                        })()
                                        : ""
                                }

                                ${
                                    canManageStudentRecords()
                                        ? `
                                            <button
                                                class="icon-btn"
                                                type="button"
                                                data-delete="${student.id}"
                                                title="Delete"
                                                aria-label="Delete ${esc(student.name)}"
                                            >
                                                <i class="bi bi-trash"></i>
                                            </button>
                                        `
                                        : ""
                                }

                            </td>
                        `

                        : ""
                }

            </tr>

            `;

        }).join("");
    }

    // ---------- Init Students Page ----------

    function initStudentsPage() {

        document.getElementById("studentSearch")
            .addEventListener(
                "input",
                renderStudentRows
            );

        document.getElementById("classFilter")
            .addEventListener(
                "change",
                renderStudentRows
            );

        const addBtn =
            document.getElementById("addStudentBtn");

        if (addBtn) {

            addBtn.addEventListener("click", function () {

                if (!canAddStudents()) {
                    return;
                }

                // Teachers can pick only their own classes.
                const classSelect = document.getElementById("sClass");

                Array.from(classSelect.options).forEach(option => {
                    if (!option.value) return;
                    const ok = canAddStudentToClass(option.value);
                    option.hidden = !ok;
                    option.disabled = !ok;
                });

                if (
                    classSelect.selectedOptions[0] &&
                    classSelect.selectedOptions[0].disabled
                ) {
                    classSelect.value = "";
                }

                // Teachers add students; the school office sets the fee.
                const feeInput = document.getElementById("sAllottedFee");
                feeInput.disabled = !canSetFees();
                document.getElementById("sAllottedFeeCol").hidden = !canSetFees();
                document.getElementById("sPhoneCol").className =
                    canSetFees() ? "col-md-6" : "col-12";

                modal.show();

            });

        }

        // ---------- Delete Student ----------

        document.getElementById("studentRows")
            .addEventListener("click", function (event) {

                const loginButton =
                    event.target.closest("[data-student-login]");

                if (loginButton) {

                    const student = students.find(item =>
                        Number(item.id) ===
                        Number(loginButton.dataset.studentLogin)
                    );

                    if (student && canManageLogin(student)) {
                        window.AccountManager.openLoginManager(
                            "student",
                            student,
                            renderStudentRows
                        );
                    }

                    return;
                }

                const button =
                    event.target.closest("[data-delete]");

                if (
                    !button ||
                    (
                        window.RoleScope &&
                        !window.RoleScope.canManageStudents()
                    )
                ) {
                    return;
                }

                if (confirm("Delete this student record?")) {

                    const deleted = students.find(
                        student =>
                            Number(student.id) ===
                            Number(button.dataset.delete)
                    );

                    students = students.filter(
                        student =>
                            Number(student.id) !==
                            Number(button.dataset.delete)
                    );

                    persistStudents();

                    // The student's portal login goes with the record.
                    const orphanLogin =
                        deleted && window.AccountManager
                            ? window.AccountManager.findStudentLogin(deleted)
                            : null;

                    if (orphanLogin && window.UserStore) {
                        window.UserStore.remove(orphanLogin.id);
                    }

                    if (
                        deleted &&
                        typeof window.logAudit === "function"
                    ) {

                        window.logAudit(
                            "Students",
                            "Deleted student record: " + deleted.name
                        );
                    }

                    renderStudentRows();

                }

            });

        renderStudentRows();

    }

    // ==================================================
    // COMING SOON PLACEHOLDER
    // ==================================================

    function comingSoonHTML(title) {

        return `

        <div class="content-card coming-soon">

            <i class="bi bi-tools"></i>

            <h5>${esc(title)}</h5>

            <p>
                This module is not available yet.
            </p>

        </div>

        `;
    }

    // ==================================================
    // PAGE SWITCHING, HASH ROUTING AND AUDIT LOG
    // ==================================================

    pages["audit-log"] = {
        title: "Audit Log",
        sub: "Review recorded account and school activity."
    };

    function currentRoleHome() {

        const role =
            (window.AppConfig && window.AppConfig.role) || "Administrator";

        return typeof window.getRoleHome === "function"

            ? window.getRoleHome(role)

            : (
                role === "Teacher" || role === "Parent / Student"
                    ? "attendance"
                    : role === "Accountant"
                        ? "fees"
                        : "dashboard"
            );
    }

    let lastRenderedRoute = "";

    function setActiveSidebarPage(name) {

        document.querySelectorAll(".sidebar [data-page]")
            .forEach(link => {

                link.classList.toggle(
                    "active",
                    link.dataset.page === name
                );

                if (link.dataset.page === name) {
                    link.setAttribute("aria-current", "page");
                } else {
                    link.removeAttribute("aria-current");
                }

            });
    }

    function auditLogHTML() {

        const rows = Array.isArray(window.AuditLog)
            ? window.AuditLog
            : [];

        if (!rows.length) {

            return `
                <div class="content-card">
                    <p class="text-secondary mb-0">
                        No audit activity has been recorded.
                    </p>
                </div>
            `;
        }

        return `

            <div class="content-card table-card">

                <div class="table-responsive">

                    <table class="table align-middle data-table">

                        <thead>
                            <tr>
                                <th>Date &amp; Time</th>
                                <th>User</th>
                                <th>Module</th>
                                <th>Activity</th>
                            </tr>
                        </thead>

                        <tbody>

                            ${rows.map(entry => {

                                const dt =
                                    entry.time instanceof Date
                                        ? entry.time
                                        : new Date(entry.time || Date.now());

                                const dateText = Number.isNaN(dt.getTime())
                                    ? ""
                                    : dt.toLocaleString("en-GB", {
                                        timeZone: "Asia/Karachi",
                                        day: "2-digit",
                                        month: "short",
                                        year: "numeric",
                                        hour: "2-digit",
                                        minute: "2-digit"
                                    });

                                return `

                                    <tr>

                                        <td>${esc(dateText)}</td>

                                        <td>${esc(entry.by || "System")}</td>

                                        <td>${esc(entry.module || "General")}</td>

                                        <td>${esc(entry.action || "")}</td>

                                    </tr>

                                `;

                            }).join("")}

                        </tbody>

                    </table>

                </div>

            </div>

        `;
    }

    function parseRoute() {

        const match = String(window.location.hash || "")
            .match(/^#\/?([a-z0-9-]+)$/i);

        return match
            ? match[1].toLowerCase()
            : "";
    }

    window.loadPage = function (name, options) {

        return loadPage(
            name,
            options || { pushState: true }
        );
    };

    function loadPage(name, options) {

        options = options || {};

        let target = pages[name]
            ? name
            : "dashboard";

        const role =
            (window.AppConfig && window.AppConfig.role) || "Administrator";

        if (
            target === "audit-log" &&
            !["Administrator", "Owner / Principal"].includes(role)
        ) {

            target = currentRoleHome();

        } else if (
            target !== "audit-log" &&
            typeof window.canAccess === "function" &&
            !window.canAccess(target)
        ) {

            target = currentRoleHome();
        }

        if (options.pushState) {

            const routeHash = `#/${target}`;

            if (window.location.hash !== routeHash) {
                window.history.pushState(
                    { page: target },
                    "",
                    routeHash
                );
            }

        } else if (options.replaceState) {

            const routeHash = `#/${target}`;

            if (window.location.hash !== routeHash) {
                window.history.replaceState(
                    { page: target },
                    "",
                    routeHash
                );
            }
        }

        const info = pages[target];

        lastRenderedRoute = target;

        pageTitle.textContent = info.title;

        pageSubtitle.textContent =
            target === "dashboard"
                ? "Signed in as " + role
                : info.sub;

        setActiveSidebarPage(target);

        setSidebarOpen(false);

        if (target === "dashboard") {

            pageContent.innerHTML = dashboardHTML;

            updateDashboardGreeting();

            updateDashboardMetrics();

        } else if (target === "students") {

            pageContent.innerHTML = studentsPageHTML();

            initStudentsPage();

        } else if (target === "audit-log") {

            pageContent.innerHTML = auditLogHTML();

        } else if (
            window.Pages &&
            window.Pages[target]
        ) {

            pageContent.innerHTML =
                window.Pages[target].html();

            window.Pages[target].init();

        } else {

            pageContent.innerHTML =
                comingSoonHTML(info.title);
        }

        window.AppConfig.currentPage = target;

        return target;
    }

    // Sidebar and in-page navigation.
    document.addEventListener("click", event => {

        const link = event.target.closest(
            ".sidebar [data-page], .page-content [data-page]"
        );

        if (!link) return;

        event.preventDefault();

        const target = link.dataset.page;

        if (target) {
            loadPage(target, { pushState: true });
        }

    });

    // Dashboard View All opens the full audit log.
    document.addEventListener("click", event => {

        const viewAll =
            event.target.closest("#viewAllActivities");

        if (viewAll) {

            event.preventDefault();

            loadPage(
                "audit-log",
                { pushState: true }
            );
        }

    });

    function restoreRouteFromAddress() {

        const route =
            parseRoute() || currentRoleHome();

        if (route === lastRenderedRoute) return;

        loadPage(
            route,
            { replaceState: true }
        );
    }

    window.addEventListener(
        "popstate",
        restoreRouteFromAddress
    );

    window.addEventListener(
        "hashchange",
        restoreRouteFromAddress
    );

    // Initial page. Authentication may subsequently move the user to the role home page.
    restoreRouteFromAddress();

    // Keep the dashboard timestamp current when the browser remains open.
    window.setInterval(
        updateDateDisplay,
        60000
    );

    // Refresh dashboard data when other modules write activity.
    window.addEventListener("storage", function () {

        if (window.AppConfig.currentPage === "dashboard") {
            updateDashboardMetrics();
        }

    });

});