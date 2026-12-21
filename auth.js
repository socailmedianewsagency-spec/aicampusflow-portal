// Login / Sign-In module
// Authentication, user linking and role-based data scoping.

(function () {

    // Shared academic subject catalogue used by registration and academic modules.
    const MASTER_SUBJECTS = Object.freeze([
        "English",
        "Urdu",
        "Mathematics",
        "Physics",
        "Chemistry",
        "Biology",
        "Computer Science",
        "Islamiat",
        "Pakistan Studies",
        "General Science",
        "Tarjuma-tul-Quran",
        "Economics",
        "Accounting",
        "Statistics",
        "Civics",
        "Education",
        "History",
        "Geography"
    ]);

    window.SchoolSubjects = MASTER_SUBJECTS;

    const USERS_KEY = "edumanage_users";
    const SESSION_KEY = "edumanage_session";
    const QA_SESSION_KEY = "edumanage_qa_session";

    // QA mode is enabled only by the exact ?demo=1 query parameter.
    // This is a UI/testing switch, not a security boundary.
    const DEMO_MODE = new URLSearchParams(window.location.search).get("demo") === "1";
    const DEMO_PASSWORD = "12345678";
    const DEMO_USERNAMES = ["principal", "admin", "teacher", "accountant", "parent"];

    // ---------- User Store ----------

    function seedUsers() {

        return [

            {
                id: 1,
                name: "Principal",
                username: "principal",
                password: "principal123",
                phone: "0300-0000001",
                role: "Owner / Principal"
            },

            {
                id: 2,
                name: "Administrator",
                username: "admin",
                password: "admin123",
                phone: "0300-0000002",
                role: "Administrator"
            },

            {
                id: 3,
                name: "Teacher",
                username: "teacher",
                password: "teacher123",
                phone: "0300-0000003",
                role: "Teacher",
                assignedClasses: ["5", "6"]
            },

            {
                id: 4,
                name: "Accountant",
                username: "accountant",
                password: "accountant123",
                phone: "0300-0000004",
                role: "Accountant"
            },

            {
                id: 5,
                name: "Parent",
                username: "parent",
                password: "parent123",
                phone: "0300-0000005",
                role: "Parent / Student",
                childId: 1,
                childName: "Ahmed Raza",
                childClass: "5-A"
            }

        ];
    }

    function normalizedUsername(username) {
        return String(username || "").trim().toLowerCase();
    }

    function isDemoUsername(username) {
        return DEMO_USERNAMES.includes(normalizedUsername(username));
    }

    function loadUsers() {

        let storedUsers = [];

        try {

            const raw = localStorage.getItem(USERS_KEY);
            const parsed = raw ? JSON.parse(raw) : [];

            if (Array.isArray(parsed)) {
                storedUsers = parsed.filter(user =>
                    user && typeof user === "object"
                );
            }

        } catch (error) {
            // Invalid stored data falls back to the local seed records.
            storedUsers = [];
        }

        // In QA mode, merge all five test accounts into existing data.
        // The shared QA password is accepted only in demo mode.
        if (DEMO_MODE) {
            return ensureDemoUsers(storedUsers);
        }

        // Preserve the existing first-run behavior outside QA mode.
        return storedUsers.length ? storedUsers : seedUsers();
    }

    function ensureDemoUsers(existingUsers) {

        const mergedUsers = Array.isArray(existingUsers)
            ? existingUsers.slice()
            : [];

        const defaults = seedUsers();

        let nextId = mergedUsers.reduce((max, user) =>
            Math.max(max, Number(user.id) || 0), 0
        );

        defaults.forEach(function (template) {

            const username = normalizedUsername(template.username);

            const existingIndex = mergedUsers.findIndex(user =>
                normalizedUsername(user.username) === username
            );

            if (existingIndex === -1) {

                nextId += 1;

                const newUser = {
                    ...template,
                    id: nextId
                };

                mergedUsers.push(newUser);
                return;
            }

            const existing = mergedUsers[existingIndex];
            const existingId = Number(existing.id);

            mergedUsers[existingIndex] = {
                ...template,
                ...existing,
                id: Number.isFinite(existingId) && existingId > 0
                    ? existingId
                    : ++nextId,
                name: template.name,
                username: template.username,
                password: existing.password || template.password,
                phone: existing.phone || template.phone,
                role: template.role
            };

            // Add required test defaults without erasing existing QA data.
            const ensured = mergedUsers[existingIndex];

            if (
                template.role === "Teacher" &&
                (
                    !Array.isArray(ensured.assignedClasses) ||
                    ensured.assignedClasses.length === 0
                )
            ) {
                ensured.assignedClasses = ["5", "6"];
            }

            if (template.role === "Parent / Student") {

                if (ensured.childId == null) {
                    ensured.childId = template.childId;
                }

                if (!ensured.childName) {
                    ensured.childName = template.childName;
                }

                if (!ensured.childClass) {
                    ensured.childClass = template.childClass;
                }
            }

        });

        return mergedUsers;
    }

    let users = loadUsers();

    function save() {

        try {

            localStorage.setItem(
                USERS_KEY,
                JSON.stringify(users)
            );

        } catch (error) {}
    }

    // Migrate existing users to the current student-link fields.

    function migrateUserLinks() {

        let changed = false;

        users.forEach(function (user) {

            if (
                user.username === "parent" &&
                user.role === "Parent / Student"
            ) {

                if (user.childId == null) {
                    user.childId = 1;
                    changed = true;
                }

                if (!user.childName) {
                    user.childName = "Ahmed Raza";
                    changed = true;
                }

                if (!user.childClass) {
                    user.childClass = "5-A";
                    changed = true;
                }
            }

            if (
                user.username === "teacher" &&
                user.role === "Teacher" &&
                !Array.isArray(user.assignedClasses)
            ) {

                user.assignedClasses = ["5", "6"];
                changed = true;
            }

            if (
                user.role === "Teacher" &&
                !Array.isArray(user.assignedClasses)
            ) {

                user.assignedClasses = [];
                changed = true;
            }

        });

        if (changed) save();
    }

    window.UserStore = {

        list: function () {
            return users;
        },

        save: save,

        add: function (user) {

            user.id = users.reduce(
                (max, item) => Math.max(max, item.id),
                0
            ) + 1;

            users.push(user);

            save();

            return user;
        },

        remove: function (id) {

            users = users.filter(
                user => user.id !== id
            );

            save();
        },

        find: function (username, password) {

            const normalizedUsername = String(username)
                .trim()
                .toLowerCase();

            return users.find(user =>

                String(user.username || "")
                    .trim()
                    .toLowerCase() === normalizedUsername &&

                (
                    user.password === password ||
                    (
                        DEMO_MODE &&
                        password === DEMO_PASSWORD &&
                        isDemoUsername(user.username)
                    )
                )

            ) || null;
        },

        byId: function (id) {
            return users.find(user => user.id === id) || null;
        }

    };

    migrateUserLinks();

    save();

    window.AppConfig = window.AppConfig || {};

    // ---------- Central Role / Data Scope Helpers ----------

    function normalizedClass(value) {

        return String(value == null ? "" : value)
            .trim()
            .toLowerCase()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    function authClassLabel(value) {

        const label =
            String(value == null ? "" : value).trim();

        return /^(Nursery|Prep|1st Year|2nd Year)$/i.test(label)
            ? label
            : "Class " + label;
    }

    function currentUser() {

        const id = Number(
            window.AppConfig.currentUserId
        );

        return id && window.UserStore
            ? (window.UserStore.byId(id) || null)
            : null;
    }

    function currentRole() {

        const user = currentUser();

        return user
            ? user.role
            : (window.AppConfig.role || "");
    }

    function sourceStudents() {

        if (
            typeof window.__getAllStudents === "function"
        ) {
            return window.__getAllStudents();
        }

        return typeof window.getStudents === "function"
            ? window.getStudents()
            : [];
    }

    // ---------- Parent Linked Student ----------

    function linkedStudent(user) {

        user = user || currentUser();

        if (
            !user ||
            user.role !== "Parent / Student"
        ) {
            return null;
        }

        const all = sourceStudents();

        if (user.childId != null) {

            const byId = all.find(
                student =>
                    Number(student.id) === Number(user.childId)
            );

            if (byId) return byId;
        }

        if (user.childName) {

            const name = String(user.childName)
                .trim()
                .toLowerCase();

            const byName = all.find(function (student) {

                const sameName =
                    String(student.name || "")
                        .trim()
                        .toLowerCase() === name;

                const sameClass =
                    !user.childClass ||
                    matchesClass(student.cls, user.childClass);

                return sameName && sameClass;
            });

            if (byName) return byName;
        }

        return null;
    }

    // ---------- Teacher Assigned Classes ----------

    function assignedClasses(user) {

        user = user || currentUser();

        return (
            user &&
            Array.isArray(user.assignedClasses)
        )
            ? user.assignedClasses
                .map(normalizedClass)
                .filter(Boolean)
            : [];
    }

    function matchesClass(a, b) {

        return (
            normalizedClass(a) !== "" &&
            normalizedClass(a) === normalizedClass(b)
        );
    }

    // ---------- Teacher Class / Subject Access Helpers ----------

    function teacherAssignmentsFor(user) {

        if (!user || user.role !== "Teacher") return [];

        let rows = [];

        try {

            if (
                window.TeacherAssignmentStore &&
                typeof window.TeacherAssignmentStore.list === "function"
            ) {

                rows = window.TeacherAssignmentStore.list();

            } else {

                const raw = localStorage.getItem(
                    "edumanage_teacher_assignments"
                );

                rows = raw ? JSON.parse(raw) : [];
            }

        } catch (error) {
            rows = [];
        }

        if (!Array.isArray(rows)) return [];

        return rows.filter(row => {

            const idMatch =
                row.teacherId != null &&
                Number(row.teacherId) === Number(user.id);

            const nameMatch =
                !row.teacherId &&
                String(row.teacherName || "")
                    .trim()
                    .toLowerCase() ===
                String(user.name || "")
                    .trim()
                    .toLowerCase();

            return idMatch || nameMatch;
        });
    }

    function isClassTeacherAssignment(row) {

        return !!row && (
            row.classTeacher === true ||
            String(row.classTeacher || "")
                .trim()
                .toLowerCase() === "yes"
        );
    }

    function uniqueClassNames(rows) {

        return Array.from(new Set(

            rows
                .map(row => normalizedClass(row.className))
                .filter(Boolean)

        ));
    }

    function teacherAssignedClasses(user) {

        const rows = teacherAssignmentsFor(user);

        const classes = uniqueClassNames(rows);

        if (classes.length) return classes;

        // Fallback for legacy accounts before assignment migration.
        return user && Array.isArray(user.assignedClasses)

            ? Array.from(new Set(

                user.assignedClasses
                    .map(normalizedClass)
                    .filter(Boolean)

            ))

            : [];
    }

    function teacherClassTeacherClasses(user) {

        return uniqueClassNames(
            teacherAssignmentsFor(user)
                .filter(isClassTeacherAssignment)
        );
    }

    function getRecordValue(record, keys) {

        for (const key of keys) {

            if (
                record &&
                record[key] != null &&
                record[key] !== ""
            ) {
                return record[key];
            }
        }

        return null;
    }

    // ---------- Public RoleScope API ----------

    window.RoleScope = {

        getUser: currentUser,

        getRole: currentRole,

        isParent: function () {
            return currentRole() === "Parent / Student";
        },

        isTeacher: function () {
            return currentRole() === "Teacher";
        },

        isReadOnly: function () {
            return currentRole() === "Parent / Student";
        },

        canManageStudents: function () {

            return [
                "Administrator",
                "Owner / Principal"
            ].includes(currentRole());
        },

        canManageFees: function () {

            return [
                "Accountant",
                "Administrator",
                "Owner / Principal"
            ].includes(currentRole());
        },

        canAcknowledge: function (complaintType) {

            const role = currentRole();

            if (role === "Parent / Student") {
                return complaintType === "TS";
            }

            if (role === "Teacher") {
                return complaintType === "PT";
            }

            return [
                "Administrator",
                "Owner / Principal"
            ].includes(role);
        },

        canApprove: function () {

            return [
                "Administrator",
                "Owner / Principal"
            ].includes(currentRole());
        },

        getLinkedStudent: linkedStudent,

        getAllowedClasses: function () {

            if (this.isParent()) {

                const user = currentUser();

                const student = linkedStudent(user);

                const cls =
                    (student && student.cls) ||
                    (user && user.childClass) ||
                    "";

                return cls ? [String(cls)] : [];
            }

            if (this.isTeacher()) {
                return teacherAssignedClasses(currentUser());
            }

            return [];
        },

        getTeacherAssignments: function () {

            return teacherAssignmentsFor(currentUser())
                .map(row => ({ ...row }));
        },

        getClassTeacherClasses: function () {

            return teacherClassTeacherClasses(currentUser());
        },

        canAccessTeacherClass: function (className) {

            if (!this.isTeacher()) return false;

            return teacherAssignmentsFor(currentUser()).some(row =>
                matchesClass(row.className, className)
            );
        },

        canAccessClassSubject: function (
            className,
            subject,
            ownerId
        ) {

            if (!this.isTeacher()) return false;

            const user = currentUser();

            const rows = teacherAssignmentsFor(user).filter(row =>
                matchesClass(row.className, className)
            );

            if (!rows.length) return false;

            // A Class Teacher can access all academic subjects in this class.
            if (rows.some(isClassTeacherAssignment)) return true;

            const wantedSubject =
                String(subject || "").trim().toLowerCase();

            if (wantedSubject) {

                return rows.some(row =>
                    String(row.subject || "")
                        .trim()
                        .toLowerCase() === wantedSubject
                );
            }

            // If the academic subject is missing, limit access to the
            // teacher's own record rather than exposing the class record.
            return (
                ownerId != null &&
                Number(ownerId) === Number(user.id)
            );
        },

        filterTeacherAcademicRecords: function (list, fields) {

            const rows = Array.isArray(list) ? list : [];

            if (!this.isTeacher()) return rows.slice();

            const f = Object.assign({

                classField: "cls",

                subjectField: "subject",

                studentIdField: "studentId",

                studentNameField: "student",

                ownerFields: [
                    "teacherUserId",
                    "createdById"
                ]

            }, fields || {});

            const ownerFields = Array.isArray(f.ownerFields)
                ? f.ownerFields
                : [f.ownerFields];

            return rows.filter(record => {

                let cls = getRecordValue(record, [

                    f.classField,

                    "className",

                    "class",

                    "cls",

                    "grade"

                ]);

                // Resolve class via linked student if the row has no class field.
                if (!cls) {

                    const studentId = getRecordValue(record, [

                        f.studentIdField,

                        "studentId",

                        "student_id",

                        "childId"

                    ]);

                    const studentName = getRecordValue(record, [

                        f.studentNameField,

                        "studentName",

                        "student",

                        "childName"

                    ]);

                    let student = null;

                    if (studentId != null) {

                        student = sourceStudents().find(
                            item =>
                                Number(item.id) === Number(studentId)
                        );
                    }

                    if (!student && studentName) {

                        student = sourceStudents().find(item =>
                            String(item.name || "")
                                .trim()
                                .toLowerCase() ===
                            String(studentName)
                                .trim()
                                .toLowerCase()
                        );
                    }

                    cls = student && student.cls;
                }

                const subject = getRecordValue(record, [

                    f.subjectField,

                    "academicSubject",

                    "subjectName"

                ]);

                const ownerId = getRecordValue(record, ownerFields);

                return !!cls && this.canAccessClassSubject(
                    cls,
                    subject,
                    ownerId
                );
            });
        },

        // Parent: only linked child.
        // Teacher: only Class Teacher classes.

        filterStudents: function (list) {

            const rows = Array.isArray(list)
                ? list
                : [];

            if (this.isParent()) {

                const user = currentUser();

                const linked = linkedStudent(user);

                if (linked) {

                    return rows.filter(
                        student =>
                            Number(student.id) === Number(linked.id)
                    );
                }

                // Fallback: exact student name only.
                // Parent access is limited to the linked student only.

                const name = user &&
                    String(user.childName || "")
                        .trim()
                        .toLowerCase();

                return name

                    ? rows.filter(student =>
                        String(student.name || "")
                            .trim()
                            .toLowerCase() === name
                    )

                    : [];
            }

            if (this.isTeacher()) {

                // Student roster is class-wide only for classes where
                // the signed-in teacher is explicitly the Class Teacher.

                const classes =
                    teacherClassTeacherClasses(currentUser());

                return rows.filter(student =>
                    classes.some(className =>
                        matchesClass(student.cls, className)
                    )
                );
            }

            return rows.slice();
        },

        // Class-level records filtering.

        filterClassRecords: function (list, classField) {

            const rows = Array.isArray(list)
                ? list
                : [];

            const keys = classField
                ? [classField]
                : [
                    "class",
                    "className",
                    "cls",
                    "grade",
                    "assignedClass"
                ];

            if (this.isParent()) {

                const classes = this.getAllowedClasses();

                return rows.filter(record => {

                    const cls = getRecordValue(record, keys);

                    return cls != null &&
                        classes.some(className =>
                            matchesClass(cls, className)
                        );
                });
            }

            if (this.isTeacher()) {

                const classes =
                    teacherClassTeacherClasses(currentUser());

                return rows.filter(record => {

                    const cls = getRecordValue(record, keys);

                    return cls != null &&
                        classes.some(className =>
                            matchesClass(cls, className)
                        );
                });
            }

            return rows.slice();
        },

        // Filter student-level records by ID, name or class.
        // Useful for homework, fines and complaints.

        filterStudentRecords: function (list, fields) {

            const rows = Array.isArray(list)
                ? list
                : [];

            const f = Object.assign({}, fields || {});

            const idKeys = [
                f.studentId,
                "studentId",
                "student_id",
                "childId"
            ].filter(Boolean);

            const nameKeys = [
                f.studentName,
                "studentName",
                "student",
                "childName"
            ].filter(Boolean);

            const classKeys = [
                f.className,
                "className",
                "class",
                "cls",
                "grade"
            ].filter(Boolean);

            const roleName = currentRole();

            if (roleName === "Parent / Student") {

                const user = currentUser();

                const student = linkedStudent(user);

                const targetId = student
                    ? Number(student.id)
                    : Number(user && user.childId);

                const targetName = String(

                    (student && student.name) ||
                    (user && user.childName) ||
                    ""

                ).trim().toLowerCase();

                const targetClass =
                    (student && student.cls) ||
                    (user && user.childClass) ||
                    "";

                return rows.filter(record => {

                    const id = getRecordValue(record, idKeys);

                    if (id != null) {
                        return Number(id) === targetId;
                    }

                    const name = getRecordValue(record, nameKeys);

                    if (name != null) {

                        return !!targetName &&
                            String(name).trim().toLowerCase() === targetName;
                    }

                    // Class-level entries belong to the linked student's class.
                    const cls = getRecordValue(record, classKeys);

                    return cls != null &&
                        !!targetClass &&
                        matchesClass(cls, targetClass);
                });
            }

            if (roleName === "Teacher") {

                // Generic student-level records are limited to Class Teacher classes.
                const classes =
                    teacherClassTeacherClasses(currentUser());

                return rows.filter(record => {

                    let cls = getRecordValue(record, classKeys);

                    if (cls == null) {

                        const id = getRecordValue(record, idKeys);

                        const name = getRecordValue(record, nameKeys);

                        let student = null;

                        if (id != null) {

                            student = sourceStudents().find(
                                item =>
                                    Number(item.id) === Number(id)
                            );
                        }

                        if (!student && name != null) {

                            student = sourceStudents().find(item =>
                                String(item.name || "")
                                    .trim()
                                    .toLowerCase() ===
                                String(name)
                                    .trim()
                                    .toLowerCase()
                            );
                        }

                        cls = student && student.cls;
                    }

                    return cls != null && classes.some(
                        className =>
                            matchesClass(cls, className)
                    );
                });
            }

            return rows.slice();
        },

        matchesClass: matchesClass

    };

    // ---------- Utility ----------

    function esc(text) {

        const d = document.createElement("div");

        d.textContent = text;

        return d.innerHTML;
    }

    function initials(name) {

        return String(name)
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map(word => word[0].toUpperCase())
            .join("");
    }

    // Keep the application hidden until a user signs in.
    document.body.classList.add("auth-locked");

    // ---------- Login Screen ----------

    function buildLoginScreen() {

        if (document.getElementById("loginScreen")) return;

        const CLASS_OPTIONS = [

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

        const SUBJECT_OPTIONS = window.SchoolSubjects.slice();

        const classOptions =
            `<option value="" disabled selected>Select class...</option>` +
            CLASS_OPTIONS.map(value => `
                <option value="${esc(value)}">
                    ${esc(authClassLabel(value))}
                </option>
            `).join("");

        const subjectOptions =
            `<option value="" disabled selected>Select subject...</option>` +
            SUBJECT_OPTIONS.map(value => `
                <option value="${esc(value)}">
                    ${esc(value)}
                </option>
            `).join("");

        const demoPills = DEMO_MODE ? `
            <div class="auth-divider">
                <span>QA Demo Access · 1-click role fill</span>
            </div>

            <div class="auth-demo" aria-label="QA demo accounts">

                <button
                    type="button"
                    class="auth-demo-btn"
                    data-demo-user="principal"
                >
                    <i class="bi bi-person-badge"></i>
                    Principal
                </button>

                <button
                    type="button"
                    class="auth-demo-btn"
                    data-demo-user="admin"
                >
                    <i class="bi bi-person-gear"></i>
                    Admin
                </button>

                <button
                    type="button"
                    class="auth-demo-btn"
                    data-demo-user="teacher"
                >
                    <i class="bi bi-person-workspace"></i>
                    Teacher
                </button>

                <button
                    type="button"
                    class="auth-demo-btn"
                    data-demo-user="accountant"
                >
                    <i class="bi bi-calculator"></i>
                    Accountant
                </button>

                <button
                    type="button"
                    class="auth-demo-btn"
                    data-demo-user="parent"
                >
                    <i class="bi bi-people"></i>
                    Parent
                </button>

            </div>

            <p class="auth-footnote">
                QA testing only. Demo accounts use the shared test password.
            </p>
        ` : "";

        const screen = document.createElement("div");

        screen.id = "loginScreen";

        screen.className = "auth-screen";

        screen.innerHTML = `

            <div class="auth-card auth-card-modern">

                <div class="auth-brand-row">

                    <div class="auth-logo">
                        <i class="bi bi-mortarboard-fill"></i>
                    </div>

                    <div>
                        <h3>AI Campus Flow</h3>

                        <p class="auth-sub">
                            School &amp; College Management Portal
                        </p>
                    </div>

                </div>

                <div class="auth-tabs" role="tablist">

                    <button
                        type="button"
                        id="authTabSignIn"
                        class="auth-tab active"
                        aria-selected="true"
                    >
                        <i class="bi bi-box-arrow-in-right"></i>
                        Sign In
                    </button>

                    <button
                        type="button"
                        id="authTabRegister"
                        class="auth-tab"
                        aria-selected="false"
                    >
                        <i class="bi bi-person-plus"></i>
                        First-Time Registration
                    </button>

                </div>

                <!-- SIGN IN -->
                <section id="authSignInPanel" class="auth-panel">

                    <form id="loginForm" novalidate>

                        <div class="auth-field">

                            <label
                                class="form-label"
                                for="lgUser"
                            >
                                Username / Email
                            </label>

                            <input
                                type="text"
                                class="form-control"
                                id="lgUser"
                                autocomplete="username"
                                placeholder="Enter username or email"
                                required
                            >

                        </div>

                        <div class="auth-field">

                            <label
                                class="form-label"
                                for="lgPass"
                            >
                                Password
                            </label>

                            <div class="auth-pass">

                                <input
                                    type="password"
                                    class="form-control"
                                    id="lgPass"
                                    autocomplete="current-password"
                                    placeholder="Enter password"
                                    required
                                >

                                <button
                                    type="button"
                                    class="auth-eye"
                                    id="lgEye"
                                    aria-label="Show password"
                                >
                                    <i class="bi bi-eye"></i>
                                </button>

                            </div>

                        </div>

                        <div class="auth-helper-row">

                            <label
                                class="auth-remember"
                                for="lgRemember"
                            >
                                <input
                                    type="checkbox"
                                    id="lgRemember"
                                >
                                <span>Remember me</span>
                            </label>

                            <button
                                type="button"
                                class="auth-link-btn"
                                id="forgotBtn"
                            >
                                Forgot Password?
                            </button>

                        </div>

                        <div
                            class="auth-error"
                            id="lgError"
                            role="alert"
                            hidden
                        ></div>

                        <div
                            class="auth-success"
                            id="lgNotice"
                            role="status"
                            hidden
                        ></div>

                        <button
                            type="submit"
                            class="primary-btn auth-submit"
                        >
                            <i class="bi bi-unlock"></i>
                            Sign In
                        </button>

                    </form>

                </section>

                <!-- FIRST-TIME REGISTRATION -->
                <section
                    id="authRegisterPanel"
                    class="auth-panel"
                    hidden
                >

                    <form id="registerForm" novalidate>

                        <div class="auth-field">

                            <label
                                class="form-label"
                                for="regName"
                            >
                                Full Name
                            </label>

                            <input
                                type="text"
                                class="form-control"
                                id="regName"
                                autocomplete="name"
                                placeholder="Your full name"
                                minlength="2"
                                required
                            >

                        </div>

                        <div class="auth-field">

                            <label
                                class="form-label"
                                for="regUsername"
                            >
                                Username / Email
                            </label>

                            <input
                                type="text"
                                class="form-control"
                                id="regUsername"
                                autocomplete="username"
                                placeholder="Choose username or enter email"
                                required
                            >

                        </div>

                        <div class="auth-field-grid">

                            <div class="auth-field">

                                <label
                                    class="form-label"
                                    for="regPassword"
                                >
                                    Password
                                </label>

                                <div class="auth-pass">

                                    <input
                                        type="password"
                                        class="form-control"
                                        id="regPassword"
                                        autocomplete="new-password"
                                        minlength="8"
                                        placeholder="At least 8 characters"
                                        required
                                    >

                                    <button
                                        type="button"
                                        class="auth-eye"
                                        id="regEye"
                                        aria-label="Show password"
                                    >
                                        <i class="bi bi-eye"></i>
                                    </button>

                                </div>

                            </div>

                            <div class="auth-field">

                                <label
                                    class="form-label"
                                    for="regConfirm"
                                >
                                    Confirm Password
                                </label>

                                <input
                                    type="password"
                                    class="form-control"
                                    id="regConfirm"
                                    autocomplete="new-password"
                                    minlength="8"
                                    placeholder="Repeat password"
                                    required
                                >

                            </div>

                        </div>

                        <div class="auth-field">

                            <label
                                class="form-label"
                                for="regRole"
                            >
                                Register as
                            </label>

                            <select
                                class="form-select"
                                id="regRole"
                                required
                            >
                                <option value="Parent / Student">
                                    Parent / Student
                                </option>

                                <option value="Teacher">
                                    Teacher
                                </option>
                            </select>

                            <small class="auth-field-note">
                                Administrator and Principal accounts are created by the school administration.
                            </small>

                        </div>

                        <div
                            id="regParentFields"
                            class="auth-role-fields"
                        >

                            <div class="auth-field">

                                <label
                                    class="form-label"
                                    for="regChildName"
                                >
                                    Child Name (as listed in student records)
                                </label>

                                <input
                                    type="text"
                                    class="form-control"
                                    id="regChildName"
                                    placeholder="Student's full name"
                                    required
                                >

                            </div>

                            <div class="auth-field">

                                <label
                                    class="form-label"
                                    for="regChildClass"
                                >
                                    Child Class
                                </label>

                                <select
                                    class="form-select"
                                    id="regChildClass"
                                    required
                                >
                                    ${classOptions}
                                </select>

                            </div>

                        </div>

                        <div
                            id="regTeacherFields"
                            class="auth-role-fields"
                            hidden
                        >

                            <div class="auth-field-grid">

                                <div class="auth-field">

                                    <label
                                        class="form-label"
                                        for="regTeacherClass"
                                    >
                                        Assigned Class
                                    </label>

                                    <select
                                        class="form-select"
                                        id="regTeacherClass"
                                        disabled
                                    >
                                        ${classOptions}
                                    </select>

                                </div>

                                <div class="auth-field">

                                    <label
                                        class="form-label"
                                        for="regTeacherSubject"
                                    >
                                        Assigned Subject
                                    </label>

                                    <select
                                        class="form-select"
                                        id="regTeacherSubject"
                                        disabled
                                    >
                                        ${subjectOptions}
                                    </select>

                                </div>

                            </div>

                            <small class="auth-field-note">
                                Registration creates a Subject Teacher assignment.
                                Class Teacher access is configured by an Administrator in Teacher Assignments.
                            </small>

                        </div>

                        <div
                            class="auth-error"
                            id="regError"
                            role="alert"
                            hidden
                        ></div>

                        <div
                            class="auth-success"
                            id="regSuccess"
                            role="status"
                            hidden
                        ></div>

                        <button
                            type="submit"
                            class="primary-btn auth-submit"
                        >
                            <i class="bi bi-person-check"></i>
                            Create Account
                        </button>

                    </form>

                </section>

                ${demoPills}

            </div>

            <div
                class="auth-forgot-backdrop"
                id="authForgotBox"
                hidden
            >

                <div
                    class="auth-forgot-card"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="authForgotTitle"
                >

                    <button
                        type="button"
                        class="auth-forgot-close"
                        id="forgotClose"
                        aria-label="Close"
                    >
                        &times;
                    </button>

                    <div class="auth-forgot-icon">
                        <i class="bi bi-key"></i>
                    </div>

                    <h4 id="authForgotTitle">
                        Account Recovery
                    </h4>

                    <p>
                        Enter your registered username or email address.
                    </p>

                    <label
                        class="form-label"
                        for="forgotUser"
                    >
                        Username / Email
                    </label>

                    <input
                        type="text"
                        class="form-control"
                        id="forgotUser"
                        placeholder="Enter your username or email"
                    >

                    <div
                        id="forgotResult"
                        class="auth-forgot-result"
                        hidden
                    ></div>

                    <button
                        type="button"
                        class="primary-btn auth-submit"
                        id="forgotLookup"
                    >
                        Find Account
                    </button>

                </div>

            </div>

        `;

        document.body.appendChild(screen);

        const $ = id => document.getElementById(id);

        const loginForm = $("loginForm");

        const registerForm = $("registerForm");

        const loginError = $("lgError");

        const regError = $("regError");

        const regSuccess = $("regSuccess");

        function setTab(tab) {

            const signIn = tab === "signin";

            $("authSignInPanel").hidden = !signIn;

            $("authRegisterPanel").hidden = signIn;

            $("authTabSignIn").classList.toggle(
                "active",
                signIn
            );

            $("authTabRegister").classList.toggle(
                "active",
                !signIn
            );

            $("authTabSignIn").setAttribute(
                "aria-selected",
                String(signIn)
            );

            $("authTabRegister").setAttribute(
                "aria-selected",
                String(!signIn)
            );

            loginError.hidden = true;

            regError.hidden = true;

            regSuccess.hidden = true;
        }

        function showLoginError(message) {

            loginError.textContent = message;

            loginError.hidden = false;

            $("lgNotice").hidden = true;
        }

        function showRegisterError(message) {

            regError.textContent = message;

            regError.hidden = false;

            regSuccess.hidden = true;
        }

        // ---------- Inline Field Validation ----------

        function showFieldError(fieldId, message) {

            const control = $(fieldId);

            if (!control) return;

            const field =
                control.closest(".auth-field") ||
                control.parentElement;

            let error = field.querySelector(
                `[data-field-error-for="${fieldId}"]`
            );

            if (!error) {

                error = document.createElement("small");

                error.className = "auth-field-error";

                error.dataset.fieldErrorFor = fieldId;

                const wrapper = control.closest(".auth-pass");

                (wrapper || control).insertAdjacentElement(
                    "afterend",
                    error
                );
            }

            error.textContent = message || "";

            error.hidden = !message;

            control.classList.toggle(
                "is-invalid",
                Boolean(message)
            );

            control.setAttribute(
                "aria-invalid",
                String(Boolean(message))
            );
        }

        function validateFormFields(form) {

            let firstInvalid = null;

            form.querySelectorAll(
                "input, select, textarea"
            ).forEach(control => {

                if (
                    control.disabled ||
                    control.type === "hidden" ||
                    control.type === "button" ||
                    control.type === "submit"
                ) {
                    return;
                }

                const isVisible = Boolean(
                    control.offsetWidth ||
                    control.offsetHeight ||
                    control.getClientRects().length
                );

                if (!isVisible) return;

                let message = "";

                if (
                    control.required &&
                    !String(control.value || "").trim()
                ) {
                    message = "This field is required.";

                } else if (
                    control.validity &&
                    control.validity.typeMismatch
                ) {
                    message = "Enter a valid value.";

                } else if (
                    control.validity &&
                    control.validity.tooShort
                ) {
                    message =
                        `Enter at least ${control.minLength} characters.`;

                } else if (
                    control.validity &&
                    control.validity.patternMismatch
                ) {
                    message = "Use the required format.";
                }

                showFieldError(control.id, message);

                if (message && !firstInvalid) {
                    firstInvalid = control;
                }

            });

            if (firstInvalid) {
                firstInvalid.focus();
            }

            return !firstInvalid;
        }

        function clearFormFieldErrors(form) {

            form.querySelectorAll(".auth-field-error")
                .forEach(error => {
                    error.textContent = "";
                    error.hidden = true;
                });

            form.querySelectorAll(".is-invalid")
                .forEach(control => {
                    control.classList.remove("is-invalid");
                    control.removeAttribute("aria-invalid");
                });
        }

        [loginForm, registerForm].forEach(form => {

            form.addEventListener("input", event => {

                const control = event.target;

                if (!control.id) return;

                const err = form.querySelector(
                    `[data-field-error-for="${control.id}"]`
                );

                if (!err) return;

                let message =
                    control.required &&
                    !String(control.value || "").trim()
                        ? "This field is required."
                        : "";

                if (
                    !message &&
                    control.validity &&
                    control.validity.tooShort
                ) {
                    message =
                        `Enter at least ${control.minLength} characters.`;
                }

                if (
                    !message &&
                    control.validity &&
                    control.validity.typeMismatch
                ) {
                    message = "Enter a valid value.";
                }

                showFieldError(control.id, message);

            });

        });

        function togglePassword(inputId, button) {

            const input = $(inputId);

            const show = input.type === "password";

            input.type = show ? "text" : "password";

            button.innerHTML = `
                <i class="bi ${
                    show ? "bi-eye-slash" : "bi-eye"
                }"></i>
            `;

            button.setAttribute(
                "aria-label",
                show ? "Hide password" : "Show password"
            );
        }

        function updateRegistrationRoleFields() {

            const isTeacher =
                $("regRole").value === "Teacher";

            $("regParentFields").hidden = isTeacher;

            $("regTeacherFields").hidden = !isTeacher;

            [
                $("regChildName"),
                $("regChildClass")
            ].forEach(control => {

                control.disabled = isTeacher;

                control.required = !isTeacher;

            });

            [
                $("regTeacherClass"),
                $("regTeacherSubject")
            ].forEach(control => {

                control.disabled = !isTeacher;

                control.required = isTeacher;

            });
        }

        function createTeacherAssignment(
            user,
            className,
            subject
        ) {

            const record = {

                teacherId: Number(user.id),

                teacherName: user.name,

                className: String(className),

                subject: String(subject),

                classTeacher: false

            };

            if (
                window.TeacherAssignmentStore &&
                typeof window.TeacherAssignmentStore.add === "function"
            ) {

                const result =
                    window.TeacherAssignmentStore.add(record);

                if (!result || !result.ok) {

                    throw new Error(
                        result && result.message ||
                        "Teacher assignment could not be saved."
                    );
                }

            } else {

                let rows = [];

                try {

                    const raw = localStorage.getItem(
                        "edumanage_teacher_assignments"
                    );

                    rows = raw ? JSON.parse(raw) : [];

                } catch (error) {
                    rows = [];
                }

                if (!Array.isArray(rows)) {
                    rows = [];
                }

                const duplicate = rows.some(row =>

                    Number(row.teacherId) === Number(user.id) &&

                    normalizedClass(row.className) ===
                        normalizedClass(className) &&

                    String(row.subject || "").trim().toLowerCase() ===
                        String(subject).trim().toLowerCase()

                );

                if (duplicate) {

                    throw new Error(
                        "This class and subject assignment already exists."
                    );
                }

                const nextId = rows.reduce(
                    (max, row) =>
                        Math.max(max, Number(row.id) || 0),
                    0
                ) + 1;

                rows.push({
                    id: nextId,
                    ...record
                });

                localStorage.setItem(
                    "edumanage_teacher_assignments",
                    JSON.stringify(rows)
                );
            }

            user.assignedClasses = [String(className)];

            if (
                window.UserStore &&
                typeof window.UserStore.save === "function"
            ) {
                window.UserStore.save();
            }
        }

        $("authTabSignIn").addEventListener(
            "click",
            () => setTab("signin")
        );

        $("authTabRegister").addEventListener(
            "click",
            () => setTab("register")
        );

        $("regRole").addEventListener(
            "change",
            updateRegistrationRoleFields
        );

        $("lgEye").addEventListener("click", function () {
            togglePassword("lgPass", this);
        });

        $("regEye").addEventListener("click", function () {
            togglePassword("regPassword", this);
        });

        updateRegistrationRoleFields();

        // ---------- Sign In ----------

        loginForm.addEventListener("submit", function (event) {

            event.preventDefault();

            const username =
                $("lgUser").value.trim();

            const password =
                $("lgPass").value;

            if (!username || !password) {

                validateFormFields(loginForm);

                showLoginError(
                    "Enter both your username or email and password."
                );

                return;
            }

            const user =
                window.UserStore.find(username, password);

            if (!user) {

                showLoginError(
                    "The username or password is incorrect."
                );

                return;
            }

            loginError.hidden = true;

            $("lgNotice").hidden = true;

            try {

                const isQaDemoLogin =
                    DEMO_MODE &&
                    password === DEMO_PASSWORD &&
                    isDemoUsername(user.username);

                if ($("lgRemember").checked) {

                    localStorage.setItem(
                        SESSION_KEY,
                        String(user.id)
                    );

                    sessionStorage.removeItem(SESSION_KEY);

                    if (isQaDemoLogin) {
                        localStorage.setItem(QA_SESSION_KEY, "1");
                    } else {
                        localStorage.removeItem(QA_SESSION_KEY);
                    }

                    sessionStorage.removeItem(QA_SESSION_KEY);

                } else {

                    sessionStorage.setItem(
                        SESSION_KEY,
                        String(user.id)
                    );

                    localStorage.removeItem(SESSION_KEY);

                    if (isQaDemoLogin) {
                        sessionStorage.setItem(QA_SESSION_KEY, "1");
                    } else {
                        sessionStorage.removeItem(QA_SESSION_KEY);
                    }

                    localStorage.removeItem(QA_SESSION_KEY);
                }

            } catch (error) {}

            enterApp(user, false);

            if (typeof window.logAudit === "function") {

                window.logAudit(
                    "Login",
                    user.name + " signed in",
                    user.name
                );
            }

        });

        // ---------- Registration ----------

        registerForm.addEventListener("submit", function (event) {

            event.preventDefault();

            regError.hidden = true;

            regSuccess.hidden = true;

            if (
                !registerForm.checkValidity() ||
                !validateFormFields(registerForm)
            ) {

                registerForm.classList.add("was-validated");

                validateFormFields(registerForm);

                showRegisterError(
                    "Complete the highlighted required fields. Passwords must contain at least 8 characters."
                );

                return;
            }

            const name = $("regName")
                .value
                .trim()
                .replace(/\s+/g, " ");

            const username = $("regUsername")
                .value
                .trim()
                .toLowerCase();

            const password =
                $("regPassword").value;

            const confirm =
                $("regConfirm").value;

            const selectedRole =
                $("regRole").value;

            if (name.length < 2) {

                showFieldError(
                    "regName",
                    "Enter a full name with at least 2 characters."
                );

                showRegisterError(
                    "Please review the highlighted field."
                );

                return;
            }

            const validUsername =
                /^[a-z0-9._-]{3,40}$/.test(username) ||
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username);

            if (!validUsername) {

                showFieldError(
                    "regUsername",
                    "Enter a username with 3–40 characters or a valid email address."
                );

                showRegisterError(
                    "Please review the highlighted field."
                );

                return;
            }

            if (password.length < 8) {

                showFieldError(
                    "regPassword",
                    "Use a password with at least 8 characters."
                );

                showRegisterError(
                    "Please review the highlighted field."
                );

                return;
            }

            if (password !== confirm) {

                showFieldError("regPassword", "");

                showFieldError(
                    "regConfirm",
                    "Passwords do not match."
                );

                showRegisterError(
                    "Please review the highlighted field."
                );

                return;
            }

            if (
                !["Parent / Student", "Teacher"].includes(selectedRole)
            ) {

                showRegisterError(
                    "Public registration is limited to Parent / Student and Teacher accounts."
                );

                return;
            }

            const duplicate = window.UserStore.list().some(user =>

                String(user.username || "")
                    .trim()
                    .toLowerCase() === username

            );

            if (duplicate) {

                showRegisterError(
                    "This username or email is already registered. Choose another one."
                );

                return;
            }

            const userRecord = {

                name: name,

                username: username,

                password: password,

                phone: "",

                role: selectedRole,

                assignedClasses: []

            };

            let teacherClass = "";

            let teacherSubject = "";

            if (selectedRole === "Parent / Student") {

                const childName = $("regChildName")
                    .value
                    .trim()
                    .replace(/\s+/g, " ");

                const childClass =
                    $("regChildClass").value;

                const matches = sourceStudents().filter(student =>

                    String(student.name || "")
                        .trim()
                        .toLowerCase() === childName.toLowerCase() &&

                    matchesClass(student.cls, childClass)

                );

                if (matches.length !== 1) {

                    showFieldError(
                        "regChildName",
                        matches.length > 1
                            ? "Multiple students match this name and class."
                            : "No matching student was found for this name and class."
                    );

                    showFieldError(
                        "regChildClass",
                        "Confirm the student's class."
                    );

                    showRegisterError(
                        "Please verify the child details with the school administrator."
                    );

                    return;
                }

                const child = matches[0];

                userRecord.childId = Number(child.id);

                userRecord.childName = child.name;

                userRecord.childClass = String(child.cls);

            } else {

                teacherClass =
                    $("regTeacherClass").value;

                teacherSubject =
                    $("regTeacherSubject").value;

                if (!teacherClass || !teacherSubject) {

                    showFieldError(
                        "regTeacherClass",
                        "Select an assigned class."
                    );

                    showFieldError(
                        "regTeacherSubject",
                        "Select an assigned subject."
                    );

                    showRegisterError(
                        "Please complete the highlighted assignment fields."
                    );

                    return;
                }

                userRecord.assignedClasses = [teacherClass];
            }

            let createdUser = null;

            try {

                createdUser =
                    window.UserStore.add(userRecord);

                if (!createdUser || !createdUser.id) {

                    throw new Error(
                        "The user account could not be saved."
                    );
                }

                if (selectedRole === "Teacher") {

                    createTeacherAssignment(
                        createdUser,
                        teacherClass,
                        teacherSubject
                    );
                }

            } catch (error) {

                if (
                    createdUser &&
                    window.UserStore &&
                    typeof window.UserStore.remove === "function"
                ) {

                    window.UserStore.remove(createdUser.id);
                }

                showRegisterError(
                    error.message ||
                    "The account could not be registered. Please try again."
                );

                return;
            }

            registerForm.reset();

            registerForm.classList.remove("was-validated");

            clearFormFieldErrors(registerForm);

            updateRegistrationRoleFields();

            setTab("signin");

            $("lgUser").value = username;

            $("lgPass").value = "";

            $("lgNotice").textContent =
                "Your account has been created. Sign in with your username or email and password.";

            $("lgNotice").hidden = false;

        });

        // ---------- Account Recovery ----------

        $("forgotBtn").addEventListener("click", function () {

            $("forgotUser").value =
                $("lgUser").value.trim();

            $("forgotResult").hidden = true;

            $("authForgotBox").hidden = false;

            $("forgotUser").focus();

        });

        $("forgotClose").addEventListener("click", function () {
            $("authForgotBox").hidden = true;
        });

        $("authForgotBox").addEventListener("click", function (event) {
            if (event.target === this) {
                $("authForgotBox").hidden = true;
            }
        });

        $("forgotLookup").addEventListener("click", function () {

            const result = $("forgotResult");

            result.hidden = false;

            result.textContent =
                "If the account exists, password reset instructions will be sent to the registered contact method.";

        });

        // ---------- QA-only 1-click Demo Fill ----------

        if (DEMO_MODE) {

            screen.querySelectorAll("[data-demo-user]")
                .forEach(function (button) {

                    button.addEventListener("click", function () {

                        const username = normalizedUsername(
                            button.dataset.demoUser
                        );

                        const user = window.UserStore.list().find(item =>
                            normalizedUsername(item.username) === username
                        );

                        if (!user) {
                            setTab("signin");
                            showLoginError(
                                "This QA demo account is unavailable. Refresh the page and try again."
                            );
                            return;
                        }

                        setTab("signin");
                        $("lgUser").value = user.username;
                        $("lgPass").value = DEMO_PASSWORD;
                        $("lgRemember").checked = false;
                        loginError.hidden = true;
                        $("lgNotice").hidden = true;
                    });

                });
        }

    }

    // ---------- Topbar User Chip ----------

    function buildUserChip(user) {

        const old =
            document.getElementById("authUser");

        if (old) old.remove();

        // Remove any legacy role-switch control.
        const oldSwitch =
            document.getElementById("roleSwitch");

        if (oldSwitch) oldSwitch.remove();

        const chip = document.createElement("div");

        chip.id = "authUser";

        chip.className = "auth-user";

        chip.innerHTML = `

            <div class="auth-avatar">
                ${esc(initials(user.name))}
            </div>

            <div class="auth-user-info">

                <strong>${esc(user.name)}</strong>

                <span class="auth-role">
                    ${esc(user.role)}
                </span>

            </div>

            <button
                class="auth-logout"
                id="logoutBtn"
                type="button"
                title="Logout"
                aria-label="Logout"
            >
                <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
                <span class="logout-label">Logout</span>
            </button>

        `;

        const topbar =
            document.querySelector(".topbar") ||
            document.querySelector("header");

        if (topbar) {

            topbar.appendChild(chip);

        } else {

            chip.classList.add("auth-user-floating");

            document.body.appendChild(chip);
        }

        document.getElementById("logoutBtn")
            .addEventListener("click", logout);
    }

    // ---------- Enter App ----------

    function enterApp(user, restored) {

        window.AppConfig.currentUserId = user.id;

        window.AppConfig.currentUser = user.name;

        window.AppConfig.role = user.role;

        window.AppConfig.currentUserData = {

            id: user.id,

            name: user.name,

            username: user.username,

            role: user.role,

            childId: user.childId,

            childName: user.childName,

            childClass: user.childClass,

            assignedClasses:
                Array.isArray(user.assignedClasses)
                    ? user.assignedClasses.slice()
                    : []

        };

        const screen =
            document.getElementById("loginScreen");

        if (screen) {
            screen.hidden = true;
        }

        document.body.classList.remove("auth-locked");

        buildUserChip(user);

        // Apply sidebar access and send the user to the assigned role home page.
        if (typeof window.applyRoleAccess === "function") {
            window.applyRoleAccess(user.role, true);
        }
    }

    // ---------- Logout ----------

    function logout() {

        if (typeof window.logAudit === "function") {

            window.logAudit(
                "Login",
                window.AppConfig.currentUser + " signed out"
            );
        }

        try {

            sessionStorage.removeItem(SESSION_KEY);

            localStorage.removeItem(SESSION_KEY);

            sessionStorage.removeItem(QA_SESSION_KEY);

            localStorage.removeItem(QA_SESSION_KEY);

        } catch (error) {}

        window.AppConfig.currentUserId = null;

        window.AppConfig.currentUser = "";

        window.AppConfig.role = "";

        window.AppConfig.currentUserData = null;

        const chip =
            document.getElementById("authUser");

        if (chip) chip.remove();

        document.body.classList.add("auth-locked");

        // Reload the application after removing both session tokens.
        // Persistent school records are intentionally preserved.
        window.location.replace(
            window.location.pathname + window.location.search
        );
    }

    // ---------- Start / Restore Session ----------

    function start() {

        buildLoginScreen();

        let uid = null;

        try {

            const qaSession =
                sessionStorage.getItem(QA_SESSION_KEY) ||
                localStorage.getItem(QA_SESSION_KEY);

            // A QA demo login must not remain active after removing ?demo=1.
            if (!DEMO_MODE && qaSession === "1") {
                sessionStorage.removeItem(SESSION_KEY);
                localStorage.removeItem(SESSION_KEY);
                sessionStorage.removeItem(QA_SESSION_KEY);
                localStorage.removeItem(QA_SESSION_KEY);
            }

            const storedId =
                sessionStorage.getItem(SESSION_KEY) ||
                localStorage.getItem(SESSION_KEY);

            uid = storedId
                ? Number(storedId)
                : null;

        } catch (error) {}

        const user = uid
            ? window.UserStore.byId(uid)
            : null;

        if (user) {

            document.getElementById("loginScreen").hidden = true;

            if (document.readyState === "complete") {

                enterApp(user, true);

            } else {

                window.addEventListener(
                    "load",
                    function () {
                        enterApp(user, true);
                    },
                    { once: true }
                );
            }

        } else if (uid) {

            try {

                sessionStorage.removeItem(SESSION_KEY);

                localStorage.removeItem(SESSION_KEY);

            } catch (error) {}
        }
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            start
        );

    } else {

        start();
    }

})();