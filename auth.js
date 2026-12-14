// Login / Sign-In module (Step 18)
// Authentication, user linking and role-based data scoping.

(function () {

    const USERS_KEY = "edumanage_users";
    const SESSION_KEY = "edumanage_session";

    // ---------- Users ka store ----------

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

    let users = (function () {
        try {
            const raw = localStorage.getItem(USERS_KEY);

            if (raw) {
                const arr = JSON.parse(raw);

                if (Array.isArray(arr) && arr.length) {
                    return arr;
                }
            }
        } catch (e) {
            // Neeche seed data use hogi.
        }

        return seedUsers();
    })();

    function save() {
        try {
            localStorage.setItem(
                USERS_KEY,
                JSON.stringify(users)
            );
        } catch (e) {}
    }

    // Existing users ko new linking fields par migrate karo.

    function migrateUserLinks() {
        let changed = false;

        users.forEach(function (u) {

            if (
                u.username === "parent" &&
                u.role === "Parent / Student"
            ) {
                if (u.childId == null) {
                    u.childId = 1;
                    changed = true;
                }

                if (!u.childName) {
                    u.childName = "Ahmed Raza";
                    changed = true;
                }

                if (!u.childClass) {
                    u.childClass = "5-A";
                    changed = true;
                }
            }

            if (
                u.username === "teacher" &&
                u.role === "Teacher" &&
                !Array.isArray(u.assignedClasses)
            ) {
                u.assignedClasses = ["5", "6"];
                changed = true;
            }

            if (
                u.role === "Teacher" &&
                !Array.isArray(u.assignedClasses)
            ) {
                u.assignedClasses = [];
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

        add: function (u) {
            u.id = users.reduce(
                (m, x) => Math.max(m, x.id),
                0
            ) + 1;

            users.push(u);
            save();

            return u;
        },

        remove: function (id) {
            users = users.filter(x => x.id !== id);
            save();
        },

        find: function (username, password) {
            const un = String(username)
                .trim()
                .toLowerCase();

            return users.find(
                x =>
                    String(x.username || "").trim().toLowerCase() === un &&
                    x.password === password
            ) || null;
        },

        byId: function (id) {
            return users.find(x => x.id === id) || null;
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
                s => Number(s.id) === Number(user.childId)
            );

            if (byId) return byId;
        }

        if (user.childName) {

            const name = String(user.childName)
                .trim()
                .toLowerCase();

            const byName = all.find(function (student) {
                const sameName =
                    String(student.name || "").trim().toLowerCase() === name;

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
                const raw = localStorage.getItem("edumanage_teacher_assignments");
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
                String(row.teacherName || "").trim().toLowerCase() ===
                String(user.name || "").trim().toLowerCase();

            return idMatch || nameMatch;
        });
    }

    function isClassTeacherAssignment(row) {
        return !!row && (
            row.classTeacher === true ||
            String(row.classTeacher || "").trim().toLowerCase() === "yes"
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
                user.assignedClasses.map(normalizedClass).filter(Boolean)
            ))
            : [];
    }

    function teacherClassTeacherClasses(user) {
        return uniqueClassNames(
            teacherAssignmentsFor(user).filter(isClassTeacherAssignment)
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
                // All assigned classes are needed by assignment selectors.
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

        canAccessClassSubject: function (className, subject, ownerId) {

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
                    String(row.subject || "").trim().toLowerCase() ===
                    wantedSubject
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
                ownerFields: ["teacherUserId", "createdById"]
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
                            s => Number(s.id) === Number(studentId)
                        );
                    }

                    if (!student && studentName) {
                        student = sourceStudents().find(s =>
                            String(s.name || "").trim().toLowerCase() ===
                            String(studentName).trim().toLowerCase()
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
                        s => Number(s.id) === Number(linked.id)
                    );
                }

                // Fallback: exact student name only.
                // Parent ko poori class ka data nahi milega.

                const name = user &&
                    String(user.childName || "")
                        .trim()
                        .toLowerCase();

                return name
                    ? rows.filter(
                        s =>
                            String(s.name || "")
                                .trim()
                                .toLowerCase() === name
                    )
                    : [];
            }

            if (this.isTeacher()) {

                // Student roster is class-wide only for classes where
                // the signed-in teacher is explicitly the Class Teacher.
                const classes = teacherClassTeacherClasses(currentUser());

                return rows.filter(s =>
                    classes.some(c => matchesClass(s.cls, c))
                );
            }

            return rows.slice();
        },

        // Class-level records filtering.

        filterClassRecords: function (list, classField) {

            const rows = Array.isArray(list) ? list : [];

            const keys = classField ? [classField] : [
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
                        classes.some(c => matchesClass(cls, c));
                });
            }

            if (this.isTeacher()) {

                const classes = teacherClassTeacherClasses(currentUser());

                return rows.filter(record => {
                    const cls = getRecordValue(record, keys);
                    return cls != null &&
                        classes.some(c => matchesClass(cls, c));
                });
            }

            return rows.slice();
        },

        // Filter student-level records by ID, name or class.
        // Useful for homework, fines and complaints.

        filterStudentRecords: function (list, fields) {

            const rows = Array.isArray(list) ? list : [];
            const f = Object.assign({}, fields || {});

            const idKeys = [
                f.studentId, "studentId", "student_id", "childId"
            ].filter(Boolean);

            const nameKeys = [
                f.studentName, "studentName", "student", "childName"
            ].filter(Boolean);

            const classKeys = [
                f.className, "className", "class", "cls", "grade"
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
                    if (id != null) return Number(id) === targetId;

                    const name = getRecordValue(record, nameKeys);
                    if (name != null) {
                        return !!targetName &&
                            String(name).trim().toLowerCase() === targetName;
                    }

                    // Class-level entries (for example homework) belong to
                    // the linked child's class, not the parent's full school.
                    const cls = getRecordValue(record, classKeys);
                    return cls != null && !!targetClass &&
                        matchesClass(cls, targetClass);
                });
            }

            if (roleName === "Teacher") {

                // Generic student-level records (such as student profile,
                // fines or attendance-linked rows) are visible only for
                // Class Teacher classes. Subject-specific records should
                // use filterTeacherAcademicRecords instead.
                const classes = teacherClassTeacherClasses(currentUser());

                return rows.filter(record => {

                    let cls = getRecordValue(record, classKeys);

                    if (cls == null) {

                        const id = getRecordValue(record, idKeys);
                        const name = getRecordValue(record, nameKeys);

                        let student = null;

                        if (id != null) {
                            student = sourceStudents().find(
                                s => Number(s.id) === Number(id)
                            );
                        }

                        if (!student && name != null) {
                            student = sourceStudents().find(s =>
                                String(s.name || "").trim().toLowerCase() ===
                                String(name).trim().toLowerCase()
                            );
                        }

                        cls = student && student.cls;
                    }

                    return cls != null && classes.some(
                        c => matchesClass(cls, c)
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
            .map(w => w[0].toUpperCase())
            .join("");
    }

    // Body par auth-locked class:
    // login se pehle baqi app chhupi rahegi.

    document.body.classList.add("auth-locked");

    // ---------- Login Screen ----------

    function buildLoginScreen() {

        if (document.getElementById("loginScreen")) return;

        const CLASS_OPTIONS = [
            "Nursery", "Prep", "1", "2", "3", "4", "5",
            "6", "7", "8", "9", "10"
        ];

        const SUBJECT_OPTIONS = [
            "Urdu", "English", "Mathematics", "Science",
            "Islamiat", "Social Studies", "Computer",
            "General Science", "Other"
        ];

        const demoBtns = [
            ["principal", "Principal", "bi-person-badge"],
            ["admin", "Admin", "bi-person-gear"],
            ["teacher", "Teacher", "bi-person-workspace"],
            ["accountant", "Accountant", "bi-calculator"],
            ["parent", "Parent", "bi-people"]
        ].map(b => `
            <button type="button" class="auth-demo-btn" data-fill="${b[0]}">
                <i class="bi ${b[2]}"></i> ${b[1]}
            </button>
        `).join("");

        const classOptions =
            `<option value="" disabled selected>Select class...</option>` +
            CLASS_OPTIONS.map(value =>
                `<option value="${esc(value)}">Class ${esc(value)}</option>`
            ).join("");

        const subjectOptions =
            `<option value="" disabled selected>Select subject...</option>` +
            SUBJECT_OPTIONS.map(value =>
                `<option value="${esc(value)}">${esc(value)}</option>`
            ).join("");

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
                        <h3>${esc(window.AppConfig.schoolName || "EduManage")}</h3>
                        <p class="auth-sub">School &amp; College Management Portal</p>
                    </div>
                </div>

                <div class="auth-tabs" role="tablist">
                    <button type="button" id="authTabSignIn"
                        class="auth-tab active" aria-selected="true">
                        <i class="bi bi-box-arrow-in-right"></i> Sign In
                    </button>
                    <button type="button" id="authTabRegister"
                        class="auth-tab" aria-selected="false">
                        <i class="bi bi-person-plus"></i> First-Time Registration
                    </button>
                </div>

                <!-- SIGN IN -->
                <section id="authSignInPanel" class="auth-panel">
                    <form id="loginForm" novalidate>

                        <div class="auth-field">
                            <label class="form-label" for="lgUser">Username / Email</label>
                            <input type="text" class="form-control"
                                id="lgUser" autocomplete="username"
                                placeholder="Enter username or email" required>
                        </div>

                        <div class="auth-field">
                            <label class="form-label" for="lgPass">Password</label>
                            <div class="auth-pass">
                                <input type="password" class="form-control"
                                    id="lgPass" autocomplete="current-password"
                                    placeholder="Enter password" required>
                                <button type="button" class="auth-eye"
                                    id="lgEye" aria-label="Show password">
                                    <i class="bi bi-eye"></i>
                                </button>
                            </div>
                        </div>

                        <div class="auth-helper-row">
                            <label class="auth-remember" for="lgRemember">
                                <input type="checkbox" id="lgRemember">
                                <span>Remember me</span>
                            </label>
                            <button type="button" class="auth-link-btn" id="forgotBtn">
                                Forgot Password?
                            </button>
                        </div>

                        <div class="auth-error" id="lgError" role="alert" hidden></div>
                        <div class="auth-success" id="lgNotice" role="status" hidden></div>

                        <button type="submit" class="primary-btn auth-submit">
                            <i class="bi bi-unlock"></i> Sign In
                        </button>
                    </form>
                </section>

                <!-- FIRST-TIME REGISTRATION -->
                <section id="authRegisterPanel" class="auth-panel" hidden>
                    <form id="registerForm" novalidate>

                        <div class="auth-field">
                            <label class="form-label" for="regName">Full Name</label>
                            <input type="text" class="form-control"
                                id="regName" autocomplete="name"
                                placeholder="Your full name" minlength="2" required>
                        </div>

                        <div class="auth-field">
                            <label class="form-label" for="regUsername">Username / Email</label>
                            <input type="text" class="form-control"
                                id="regUsername" autocomplete="username"
                                placeholder="Choose username or enter email" required>
                        </div>

                        <div class="auth-field-grid">
                            <div class="auth-field">
                                <label class="form-label" for="regPassword">Password</label>
                                <div class="auth-pass">
                                    <input type="password" class="form-control"
                                        id="regPassword" autocomplete="new-password"
                                        minlength="8" placeholder="At least 8 characters" required>
                                    <button type="button" class="auth-eye"
                                        id="regEye" aria-label="Show password">
                                        <i class="bi bi-eye"></i>
                                    </button>
                                </div>
                            </div>

                            <div class="auth-field">
                                <label class="form-label" for="regConfirm">Confirm Password</label>
                                <input type="password" class="form-control"
                                    id="regConfirm" autocomplete="new-password"
                                    minlength="8" placeholder="Repeat password" required>
                            </div>
                        </div>

                        <div class="auth-field">
                            <label class="form-label" for="regRole">Register as</label>
                            <select class="form-select" id="regRole" required>
                                <option value="Parent / Student">Parent / Student</option>
                                <option value="Teacher">Teacher</option>
                            </select>
                            <small class="auth-field-note">
                                Public registration mein Admin aur Principal roles available nahi hain.
                            </small>
                        </div>

                        <div id="regParentFields" class="auth-role-fields">
                            <div class="auth-field">
                                <label class="form-label" for="regChildName">Child Name (roster ke mutabiq)</label>
                                <input type="text" class="form-control"
                                    id="regChildName" placeholder="Student's full name" required>
                            </div>
                            <div class="auth-field">
                                <label class="form-label" for="regChildClass">Child Class</label>
                                <select class="form-select" id="regChildClass" required>
                                    ${classOptions}
                                </select>
                            </div>
                        </div>

                        <div id="regTeacherFields" class="auth-role-fields" hidden>
                            <div class="auth-field-grid">
                                <div class="auth-field">
                                    <label class="form-label" for="regTeacherClass">Assigned Class</label>
                                    <select class="form-select" id="regTeacherClass" disabled>
                                        ${classOptions}
                                    </select>
                                </div>
                                <div class="auth-field">
                                    <label class="form-label" for="regTeacherSubject">Assigned Subject</label>
                                    <select class="form-select" id="regTeacherSubject" disabled>
                                        ${subjectOptions}
                                    </select>
                                </div>
                            </div>
                            <small class="auth-field-note">
                                Registration se teacher ko Subject Teacher access milega.
                                Class Teacher access Administrator, Teacher Assignments mein set karega.
                            </small>
                        </div>

                        <div class="auth-error" id="regError" role="alert" hidden></div>
                        <div class="auth-success" id="regSuccess" role="status" hidden></div>

                        <button type="submit" class="primary-btn auth-submit">
                            <i class="bi bi-person-check"></i> Create Account
                        </button>
                    </form>
                </section>

                <div class="auth-divider"><span>Demo accounts · 1-click fill</span></div>
                <div class="auth-demo">${demoBtns}</div>

                <p class="auth-footnote">
                    Demo accounts are for local testing. Real deployment ke liye
                    server-side authentication zaroori hogi.
                </p>
            </div>

            <div class="auth-forgot-backdrop" id="authForgotBox" hidden>
                <div class="auth-forgot-card" role="dialog"
                    aria-modal="true" aria-labelledby="authForgotTitle">
                    <button type="button" class="auth-forgot-close"
                        id="forgotClose" aria-label="Close">&times;</button>
                    <div class="auth-forgot-icon"><i class="bi bi-key"></i></div>
                    <h4 id="authForgotTitle">Account Recovery</h4>
                    <p>
                        Apna registered username/email enter karein.
                        Password yahan display nahi kiya jayega.
                    </p>
                    <label class="form-label" for="forgotUser">Username / Email</label>
                    <input type="text" class="form-control"
                        id="forgotUser" placeholder="Registered username/email">
                    <div id="forgotResult" class="auth-forgot-result" hidden></div>
                    <button type="button" class="primary-btn auth-submit" id="forgotLookup">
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

            $("authTabSignIn").classList.toggle("active", signIn);
            $("authTabRegister").classList.toggle("active", !signIn);
            $("authTabSignIn").setAttribute("aria-selected", String(signIn));
            $("authTabRegister").setAttribute("aria-selected", String(!signIn));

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

        function togglePassword(inputId, button) {
            const input = $(inputId);
            const show = input.type === "password";

            input.type = show ? "text" : "password";
            button.innerHTML = `<i class="bi ${show ? "bi-eye-slash" : "bi-eye"}"></i>`;
            button.setAttribute("aria-label", show ? "Hide password" : "Show password");
        }

        function updateRegistrationRoleFields() {
            const isTeacher = $("regRole").value === "Teacher";

            $("regParentFields").hidden = isTeacher;
            $("regTeacherFields").hidden = !isTeacher;

            [ $("regChildName"), $("regChildClass") ].forEach(control => {
                control.disabled = isTeacher;
                control.required = !isTeacher;
            });

            [ $("regTeacherClass"), $("regTeacherSubject") ].forEach(control => {
                control.disabled = !isTeacher;
                control.required = isTeacher;
            });
        }

        function createTeacherAssignment(user, className, subject) {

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
                const result = window.TeacherAssignmentStore.add(record);

                if (!result || !result.ok) {
                    throw new Error(
                        result && result.message ||
                        "Teacher assignment save nahi hui."
                    );
                }

            } else {
                let rows = [];

                try {
                    const raw = localStorage.getItem("edumanage_teacher_assignments");
                    rows = raw ? JSON.parse(raw) : [];
                } catch (error) {
                    rows = [];
                }

                if (!Array.isArray(rows)) rows = [];

                const duplicate = rows.some(row =>
                    Number(row.teacherId) === Number(user.id) &&
                    normalizedClass(row.className) === normalizedClass(className) &&
                    String(row.subject || "").trim().toLowerCase() ===
                        String(subject).trim().toLowerCase()
                );

                if (duplicate) {
                    throw new Error("Yeh class/subject assignment pehle se maujood hai.");
                }

                const nextId = rows.reduce(
                    (max, row) => Math.max(max, Number(row.id) || 0),
                    0
                ) + 1;

                rows.push({ id: nextId, ...record });
                localStorage.setItem("edumanage_teacher_assignments", JSON.stringify(rows));
            }

            user.assignedClasses = [String(className)];

            if (window.UserStore && typeof window.UserStore.save === "function") {
                window.UserStore.save();
            }
        }

        $("authTabSignIn").addEventListener("click", () => setTab("signin"));
        $("authTabRegister").addEventListener("click", () => setTab("register"));
        $("regRole").addEventListener("change", updateRegistrationRoleFields);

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

            const username = $("lgUser").value.trim();
            const password = $("lgPass").value;

            if (!username || !password) {
                showLoginError("Username/email aur password dono enter karein.");
                return;
            }

            const user = window.UserStore.find(username, password);

            if (!user) {
                showLoginError("Username/email ya password ghalat hai.");
                return;
            }

            loginError.hidden = true;
            $("lgNotice").hidden = true;

            try {
                if ($("lgRemember").checked) {
                    localStorage.setItem(SESSION_KEY, String(user.id));
                    sessionStorage.removeItem(SESSION_KEY);
                } else {
                    sessionStorage.setItem(SESSION_KEY, String(user.id));
                    localStorage.removeItem(SESSION_KEY);
                }
            } catch (error) {}

            enterApp(user, false);

            if (typeof window.logAudit === "function") {
                window.logAudit(
                    "Login",
                    user.name + " ne login kiya",
                    user.name
                );
            }
        });

        // ---------- Registration ----------

        registerForm.addEventListener("submit", function (event) {
            event.preventDefault();

            regError.hidden = true;
            regSuccess.hidden = true;

            if (!registerForm.checkValidity()) {
                registerForm.classList.add("was-validated");
                showRegisterError(
                    "Tamam required fields complete karein. Password kam az kam 8 characters ka ho."
                );
                return;
            }

            const name = $("regName").value.trim().replace(/\s+/g, " ");
            const username = $("regUsername").value.trim().toLowerCase();
            const password = $("regPassword").value;
            const confirm = $("regConfirm").value;
            const selectedRole = $("regRole").value;

            if (name.length < 2) {
                showRegisterError("Full Name kam az kam 2 characters ka hona chahiye.");
                return;
            }

            const validUsername =
                /^[a-z0-9._-]{3,40}$/.test(username) ||
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username);

            if (!validUsername) {
                showRegisterError(
                    "Username 3–40 characters ka rakhein ya valid email enter karein."
                );
                return;
            }

            if (password.length < 8) {
                showRegisterError("Password kam az kam 8 characters ka rakhein.");
                return;
            }

            if (password !== confirm) {
                showRegisterError("Password aur Confirm Password match nahi karte.");
                return;
            }

            if (!["Parent / Student", "Teacher"].includes(selectedRole)) {
                showRegisterError(
                    "Public registration mein sirf Parent / Student ya Teacher allowed hai."
                );
                return;
            }

            const duplicate = window.UserStore.list().some(user =>
                String(user.username || "").trim().toLowerCase() === username
            );

            if (duplicate) {
                showRegisterError(
                    "Yeh username/email pehle se registered hai. Doosra username use karein."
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

                const childName = $("regChildName").value.trim().replace(/\s+/g, " ");
                const childClass = $("regChildClass").value;

                const matches = sourceStudents().filter(student =>
                    String(student.name || "").trim().toLowerCase() ===
                        childName.toLowerCase() &&
                    matchesClass(student.cls, childClass)
                );

                if (matches.length !== 1) {
                    showRegisterError(
                        matches.length > 1
                            ? "Is naam aur class ke multiple students hain. Administrator se child record verify karwayein."
                            : "Is exact Child Name aur Class ka student roster mein nahi mila. Naam/class verify karein."
                    );
                    return;
                }

                const child = matches[0];
                userRecord.childId = Number(child.id);
                userRecord.childName = child.name;
                userRecord.childClass = String(child.cls);

            } else {

                teacherClass = $("regTeacherClass").value;
                teacherSubject = $("regTeacherSubject").value;

                if (!teacherClass || !teacherSubject) {
                    showRegisterError("Teacher ke liye assigned class aur subject select karein.");
                    return;
                }

                userRecord.assignedClasses = [teacherClass];
            }

            let createdUser = null;

            try {
                createdUser = window.UserStore.add(userRecord);

                if (!createdUser || !createdUser.id) {
                    throw new Error("User account save nahi ho saka.");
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
                    "Account register nahi ho saka. Dobara koshish karein."
                );
                return;
            }

            registerForm.reset();
            registerForm.classList.remove("was-validated");
            updateRegistrationRoleFields();
            setTab("signin");

            $("lgUser").value = username;
            $("lgPass").value = "";
            $("lgNotice").textContent =
                "Account successfully create ho gaya. Ab apne username/email aur password se Sign In karein.";
            $("lgNotice").hidden = false;
        });

        // ---------- Forgot Password Helper ----------

        $("forgotBtn").addEventListener("click", function () {
            $("forgotUser").value = $("lgUser").value.trim();
            $("forgotResult").hidden = true;
            $("authForgotBox").hidden = false;
            $("forgotUser").focus();
        });

        $("forgotClose").addEventListener("click", function () {
            $("authForgotBox").hidden = true;
        });

        $("authForgotBox").addEventListener("click", function (event) {
            if (event.target === this) this.hidden = true;
        });

        $("forgotLookup").addEventListener("click", function () {

            const username = $("forgotUser").value.trim().toLowerCase();
            const user = window.UserStore.list().find(row =>
                String(row.username || "").trim().toLowerCase() === username
            );

            const result = $("forgotResult");
            result.hidden = false;
            result.textContent = user
                ? "Account found: " + user.name + " (" + user.role +"). Password reset ke liye school administrator se rabta karein."
                : "Is username/email ke saath koi account nahi mila. Spelling check karein.";
        });

        // ---------- 1-click Demo Fill ----------

        screen.querySelectorAll("[data-fill]").forEach(function (button) {

            button.addEventListener("click", function () {

                const user = window.UserStore.list().find(row =>
                    String(row.username || "").trim().toLowerCase() ===
                    String(button.dataset.fill || "").trim().toLowerCase()
                );

                if (!user) {
                    setTab("signin");
                    showLoginError(
                        "Yeh demo user ab available nahi. Settings mein user list check karein."
                    );
                    return;
                }

                setTab("signin");
                $("lgUser").value = user.username;
                $("lgPass").value = user.password;
                $("lgRemember").checked = false;
                loginError.hidden = true;
                $("lgNotice").hidden = true;
            });
        });
    }

    // ---------- Topbar User Chip ----------

    function buildUserChip(user) {

        const old = document.getElementById("authUser");

        if (old) old.remove();

        // Purana Demo Role dropdown agar kahin bacha ho.

        const oldSwitch = document.getElementById("roleSwitch");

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
                title="Logout"
            >
                <i class="bi bi-box-arrow-right"></i>
                Logout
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

        const screen = document.getElementById("loginScreen");

        if (screen) screen.hidden = true;

        document.body.classList.remove("auth-locked");

        buildUserChip(user);

        // roles.js sidebar access.

        if (typeof window.applyRoleAccess === "function") {

            window.applyRoleAccess(user.role, true);
        }
    }

    // ---------- Logout ----------

    function logout() {

        if (typeof window.logAudit === "function") {
            window.logAudit(
                "Login",
                window.AppConfig.currentUser + " ne logout kiya"
            );
        }

        try {
            sessionStorage.removeItem(SESSION_KEY);
            localStorage.removeItem(SESSION_KEY);
        } catch (error) {}

        window.AppConfig.currentUserId = null;
        window.AppConfig.currentUser = "";
        window.AppConfig.role = "";
        window.AppConfig.currentUserData = null;

        const chip = document.getElementById("authUser");
        if (chip) chip.remove();

        document.body.classList.add("auth-locked");

        const screen = document.getElementById("loginScreen");

        document.getElementById("lgUser").value = "";
        document.getElementById("lgPass").value = "";
        document.getElementById("lgError").hidden = true;

        if (document.getElementById("lgNotice")) {
            document.getElementById("lgNotice").hidden = true;
        }

        if (document.getElementById("lgRemember")) {
            document.getElementById("lgRemember").checked = false;
        }

        screen.hidden = false;
    }

    // ---------- Start / Restore Session ----------

    function start() {

        buildLoginScreen();

        let uid = null;

        try {
            const storedId =
                sessionStorage.getItem(SESSION_KEY) ||
                localStorage.getItem(SESSION_KEY);

            uid = storedId ? Number(storedId) : null;
        } catch (error) {}

        const user = uid
            ? window.UserStore.byId(uid)
            : null;

        if (user) {

            document.getElementById("loginScreen").hidden = true;

            if (document.readyState === "complete") {
                enterApp(user, true);
            } else {
                window.addEventListener("load", function () {
                    enterApp(user, true);
                }, { once: true });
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