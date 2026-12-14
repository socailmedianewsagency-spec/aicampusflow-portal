document.addEventListener("DOMContentLoaded", function () {

    const pageContent =
        document.getElementById("pageContent");

    const pageTitle =
        document.getElementById("pageTitle");

    const pageSubtitle =
        document.getElementById("pageSubtitle");

    const sidebar =
        document.getElementById("sidebar");

    // Dashboard ka original HTML save kar lo.
    const dashboardHTML = pageContent.innerHTML;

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

        const heading =
            pageContent.querySelector(".welcome-section h2");

        if (heading) {
            heading.textContent =
                "Good Morning, " + displayName + "!";
        }
    }

    window.refreshDashboardGreeting =
        updateDashboardGreeting;

    // ---------- Date ----------

    document.getElementById("currentDate").textContent =
        new Date().toLocaleDateString(
            "en-PK",
            {
                day: "numeric",
                month: "short",
                year: "numeric"
            }
        );

    // ---------- Mobile Sidebar ----------

    document.getElementById("menuToggle")
        .addEventListener("click", function () {

            sidebar.classList.toggle("show");

        });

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

    let nextId = students.reduce(
        (max, student) =>
            Math.max(max, Number(student.id) || 0),
        0
    ) + 1;

    // ---------- Public Student APIs ----------

    window.__getAllStudents = function () {
        return students;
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

    // ---------- Demo Fee Records / Reporting Adapter ----------

    // Fee screen student.fee ko use karta hai.
    // Yeh additional records Student Profile aur reports ke liye hain.

    function monthlyFeeForClass(cls) {

        const n = Number(
            String(cls).replace(/[^0-9]/g, "")
        );

        if (!n) return 2000;
        if (n <= 5) return 2000;
        if (n <= 8) return 2500;

        return 3000;
    }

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

        const records = students.map(
            (student, index) => ({

                id: index + 1,

                studentId: Number(student.id),

                studentName: student.name,

                className: student.cls,

                month: "December 2026",

                amount: monthlyFeeForClass(student.cls),

                dueDate: "2026-12-01",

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

        const visibleStudents = window.getStudents();

        const visibleIds = new Set(
            visibleStudents.map(student => Number(student.id))
        );

        const rows = records.filter(record =>
            visibleIds.has(Number(record.studentId))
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
    // CONSISTENT DEMO DATA — TEACHER ASSIGNMENTS / ATTENDANCE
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

                password: "teacher123",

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

        // Sirf auto-migrated Other placeholders remove karna hai.
        // Real named assignments delete nahi honge.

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

                // Existing configured Class Teacher ko preserve karo.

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

    // ---------- Demo Attendance Records ----------

    function ensureDemoAttendanceRecords() {

        const key = "edumanage_attendance_records";

        try {

            const existing = JSON.parse(
                localStorage.getItem(key) || "null"
            );

            if (
                existing &&
                typeof existing === "object" &&
                Object.keys(existing).length
            ) {
                return existing;
            }

        } catch (error) {}

        const statuses = [
            "Present",
            "Present",
            "Present",
            "Absent",
            "Present",
            "Leave"
        ];

        const today = new Date()
            .toISOString()
            .slice(0, 10);

        const records = {};

        students.forEach(function (student, index) {

            records[String(student.id)] = {

                status: statuses[index % statuses.length],

                date: today,

                studentId: student.id,

                studentName: student.name,

                className: student.cls

            };

        });

        try {
            localStorage.setItem(
                key,
                JSON.stringify(records)
            );
        } catch (error) {}

        return records;
    }

    // Seed once after auth/settings modules have registered their stores.

    ensureDemoTeacherAssignments();

    ensureDemoAttendanceRecords();

    ensureDemoFeeRecords();

    // ---------- Classes ----------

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
        const className = String(value == null ? "" : value).trim();
        return /^(1st Year|2nd Year)$/i.test(className)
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
        c => `<option value="${c}">${c}</option>`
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

                                <label class="form-label">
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

                                <label class="form-label">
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

                                <label class="form-label">
                                    Class
                                </label>

                                <select
                                    class="form-select"
                                    id="sClass"
                                    required
                                >
                                    ${classOptions}
                                </select>

                            </div>

                            <div class="col-md-4">

                                <label class="form-label">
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

                                <label class="form-label">
                                    Fee Status
                                </label>

                                <select
                                    class="form-select"
                                    id="sFee"
                                >

                                    <option>Paid</option>
                                    <option>Pending</option>

                                </select>

                            </div>

                            <div class="col-12">

                                <label class="form-label">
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

    // ---------- Save New Student ----------

    form.addEventListener("submit", function (e) {

        e.preventDefault();

        if (
            window.RoleScope &&
            !window.RoleScope.canManageStudents()
        ) {
            return;
        }

        if (!form.checkValidity()) {

            form.classList.add("was-validated");

            return;
        }

        const newStudent = {

            id: nextId++,

            name:
                document.getElementById("sName")
                    .value.trim(),

            father:
                document.getElementById("sFather")
                    .value.trim(),

            cls:
                document.getElementById("sClass").value,

            roll:
                document.getElementById("sRoll")
                    .value.trim(),

            phone:
                document.getElementById("sPhone")
                    .value.trim(),

            fee:
                document.getElementById("sFee").value

        };

        students.unshift(newStudent);

        persistStudents();

        if (typeof window.logAudit === "function") {

            window.logAudit(
                "Students",
                newStudent.name +
                " ko Class " +
                newStudent.cls +
                " mein add kiya"
            );
        }

        form.reset();

        form.classList.remove("was-validated");

        modal.hide();

        renderStudentRows();

    });

    // ==================================================
    // STUDENTS PAGE
    // ==================================================

    function studentsPageHTML() {

        const filterOptions = classes.map(
            c => `<option value="${esc(c)}">${esc(classOptionLabel(c))}</option>`
        ).join("");

        const canManage =
            !window.RoleScope ||
            window.RoleScope.canManageStudents();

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
                                canManage
                                    ? "<th></th>"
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

        const list = scopedStudents.filter(function (s) {

            const matchText =
                !q ||
                s.name.toLowerCase().includes(q) ||
                s.father.toLowerCase().includes(q) ||
                s.roll.toLowerCase().includes(q);

            const matchClass =
                !cls || s.cls === cls;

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
                        colspan="${
                            (
                                !window.RoleScope ||
                                window.RoleScope.canManageStudents()
                            )
                                ? 7
                                : 6
                        }"
                        class="empty-state"
                    >
                        No students found.
                    </td>

                </tr>

            `;

            return;
        }

        tbody.innerHTML = list.map(function (s) {

            const initials = s.name
                .split(" ")
                .map(w => w[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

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

                <td>${esc(s.father)}</td>

                <td>${esc(s.cls)}</td>

                <td>${esc(s.roll)}</td>

                <td>${esc(s.phone)}</td>

                <td>

                    <span class="status-badge ${
                        s.fee === "Paid" ? "paid" : "pending"
                    }">

                        ${s.fee}

                    </span>

                </td>

                ${
                    (
                        !window.RoleScope ||
                        window.RoleScope.canManageStudents()
                    )

                        ? `
                            <td class="text-end">

                                <button
                                    class="icon-btn"
                                    data-delete="${s.id}"
                                    title="Delete"
                                >
                                    <i class="bi bi-trash"></i>
                                </button>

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

                if (
                    window.RoleScope &&
                    !window.RoleScope.canManageStudents()
                ) {
                    return;
                }

                modal.show();

            });

        }

        // ---------- Delete Student ----------

        document.getElementById("studentRows")
            .addEventListener("click", function (e) {

                const btn = e.target.closest("[data-delete]");

                if (
                    !btn ||
                    (
                        window.RoleScope &&
                        !window.RoleScope.canManageStudents()
                    )
                ) {
                    return;
                }

                if (confirm("Is student ko delete karna hai?")) {

                    const deleted = students.find(
                        s =>
                            s.id === Number(btn.dataset.delete)
                    );

                    students = students.filter(
                        s =>
                            s.id !== Number(btn.dataset.delete)
                    );

                    persistStudents();

                    if (
                        deleted &&
                        typeof window.logAudit === "function"
                    ) {

                        window.logAudit(
                            "Students",
                            deleted.name + " ko student records se delete kiya"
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
                Yeh module agle phase mein banega.
            </p>

        </div>

        `;
    }

    // ==================================================
    // PAGE SWITCHING
    // ==================================================

    window.loadPage = loadPage;

    function loadPage(name) {

        const info = pages[name] || pages.dashboard;

        pageTitle.textContent = info.title;

        pageSubtitle.textContent = name === "dashboard"
            ? (
                "Signed in as " +
                ((window.AppConfig && window.AppConfig.role) || "User")
            )
            : info.sub;

        if (name === "dashboard") {

            pageContent.innerHTML = dashboardHTML;

            updateDashboardGreeting();

        }

        else if (name === "students") {

            pageContent.innerHTML = studentsPageHTML();

            initStudentsPage();

        }

        else if (window.Pages && window.Pages[name]) {

            pageContent.innerHTML =
                window.Pages[name].html();

            window.Pages[name].init();

        }

        else {

            pageContent.innerHTML =
                comingSoonHTML(info.title);

        }

    }

    // ---------- Sidebar Navigation ----------

    const navLinks = document.querySelectorAll(
        ".sidebar-nav .nav-link"
    );

    navLinks.forEach(function (link) {

        link.addEventListener("click", function (event) {

            event.preventDefault();

            navLinks.forEach(
                item => item.classList.remove("active")
            );

            link.classList.add("active");

            loadPage(link.dataset.page);

            if (window.innerWidth <= 768) {

                sidebar.classList.remove("show");

            }

        });

    });

    // ---------- Dashboard Button ----------

    pageContent.addEventListener("click", function (e) {

        if (
            e.target.closest(
                ".welcome-section .primary-btn"
            )
        ) {

            alert(
                "Report generation will be connected in the next phase."
            );
        }

    });

});