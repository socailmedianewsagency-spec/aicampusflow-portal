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

    // Cloud mode (Supabase configured in config.js): real Supabase Auth,
    // the user list is a read-only cache of the school's profiles and
    // no password is kept in the browser.
    const CLOUD = !!(window.AICF && window.AICF.enabled);
    const QA_SESSION_KEY = "edumanage_qa_session";

    // No built-in passwords. On a fresh install the school owner sets
    // the Principal password on the setup screen; every other account
    // gets its password from Settings → Users & Roles.
    // (Placeholder until Supabase Auth replaces this local store.)

    // ---------- User Store ----------

    function seedUsers() {

        return [

            {
                id: 1,
                name: "Principal",
                username: "principal",
                password: "",
                phone: "0300-0000001",
                role: "Owner / Principal"
            },

            {
                id: 2,
                name: "Administrator",
                username: "admin",
                password: "",
                phone: "0300-0000002",
                role: "Administrator"
            },

            {
                id: 3,
                name: "Teacher",
                username: "teacher",
                password: "",
                phone: "0300-0000003",
                role: "Teacher",
                assignedClasses: ["5", "6"]
            },

            {
                id: 4,
                name: "Accountant",
                username: "accountant",
                password: "",
                phone: "0300-0000004",
                role: "Accountant"
            },

            {
                id: 5,
                name: "Parent",
                username: "parent",
                password: "",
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

        if (CLOUD) return storedUsers;

        return storedUsers.length ? storedUsers : seedUsers();
    }

    // Older builds shipped well-known default passwords such as
    // "<username>123" or "teacher123". Those are cleared, so the
    // account needs a password set by the Principal before it can sign in.
    function clearLegacyDefaultPasswords(list) {

        let changed = false;

        list.forEach(function (user) {

            const pw = String(user.password || "");

            if (!pw) return;

            const name = normalizedUsername(user.username);
            const roleWord = String(user.role || "")
                .trim()
                .split(/[\s/]+/)[0]
                .toLowerCase();

            if (pw === name + "123" || (roleWord && pw === roleWord + "123")) {
                user.password = "";
                changed = true;
            }
        });

        return changed;
    }

    let users = loadUsers();

    const legacyPasswordsCleared = CLOUD ? false : clearLegacyDefaultPasswords(users);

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

        if (CLOUD) return;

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

                Boolean(user.password) &&
                user.password === password

            ) || null;
        },

        byId: function (id) {
            return users.find(user => user.id === id) || null;
        },

        // Cloud mode: supabase-sync.js swaps in the school's profiles.
        _replaceFromCloud: function (list) {
            if (Array.isArray(list)) users = list;
        }

    };

    if (CLOUD) {
        // Accounts are created by the manage-account Edge Function;
        // a local add would create a login that cannot sign in.
        window.UserStore.add = function () {
            console.warn("[Auth] In cloud mode accounts are created through AccountManager / Settings.");
            return null;
        };
    }

    migrateUserLinks();

    if (legacyPasswordsCleared) save();

    // True until a Principal / Owner account has a password.
    function needsOwnerSetup() {
        if (CLOUD) return false;
        return !users.some(user =>
            String(user.role || "") === "Owner / Principal" &&
            Boolean(user.password)
        );
    }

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

        // Administrators add students to any class. A teacher adds
        // students only to the classes where they are Class Teacher
        // (the same classes whose roster they can see).
        canAddStudents: function () {

            if (this.canManageStudents()) return true;

            return this.isTeacher() &&
                teacherClassTeacherClasses(currentUser()).length > 0;
        },

        canAddStudentToClass: function (className) {

            if (this.canManageStudents()) return true;

            return this.isTeacher() &&
                teacherClassTeacherClasses(currentUser()).some(cls =>
                    matchesClass(cls, className)
                );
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

        const principalUser = users.find(user =>
            String(user.role || "") === "Owner / Principal"
        ) || null;

        // First-run: the school owner creates the Principal login.
        const setupPanel = `
            <section id="authSetupPanel" class="auth-panel" hidden>

                <div class="auth-setup-intro">
                    <i class="bi bi-shield-lock" aria-hidden="true"></i>
                    <div>
                        <strong>Set up your school</strong>
                        <p>
                            ${CLOUD
                                ? "Create your school and the Principal / Owner login. Staff and student logins are then made from the app."
                                : "Create the Principal / Owner login. After signing in, set passwords for other staff in Settings → Users &amp; Roles."}
                        </p>
                    </div>
                </div>

                <form id="setupForm" novalidate>

                    ${CLOUD ? `
                    <div class="auth-field">
                        <label class="form-label" for="suSchool">School name</label>
                        <input type="text" class="form-control" id="suSchool"
                            autocomplete="organization" required maxlength="120"
                            placeholder="e.g. Sir Syed Model School">
                    </div>

                    <div class="auth-field">
                        <label class="form-label" for="suCode">School code</label>
                        <input type="text" class="form-control" id="suCode"
                            required maxlength="40" pattern="[a-z0-9][a-z0-9-]{1,38}[a-z0-9]"
                            placeholder="e.g. sirsyed" autocapitalize="none" spellcheck="false">
                        <small class="auth-field-note">Lowercase letters, numbers and dashes. Staff use it to sign in; it can also be your address: <span id="suCodePreview">code</span>.${esc(window.AICF_CONFIG.appDomain || "aicampusflow.com")}</small>
                    </div>

                    <div class="auth-field">
                        <label class="form-label" for="suEmail">Principal's email</label>
                        <input type="email" class="form-control" id="suEmail"
                            autocomplete="email" required maxlength="120">
                        <small class="auth-field-note">The Principal signs in with this email.</small>
                    </div>
                    ` : ""}

                    <div class="auth-field">
                        <label class="form-label" for="suName">Principal name</label>
                        <input type="text" class="form-control" id="suName"
                            autocomplete="name" required maxlength="80"
                            value="${esc(principalUser ? principalUser.name : "")}">
                    </div>

                    <div class="auth-field" ${CLOUD ? "hidden" : ""}>
                        <label class="form-label" for="suUser">Username</label>
                        <input type="text" class="form-control" id="suUser"
                            autocomplete="username" required maxlength="40"
                            pattern="[A-Za-z0-9._-]{3,40}"
                            value="${esc(principalUser ? principalUser.username : "")}">
                        <small class="auth-field-note">3–40 letters, numbers, dot, dash or underscore.</small>
                    </div>

                    <div class="auth-field-grid">
                        <div class="auth-field">
                            <label class="form-label" for="suPass">Password</label>
                            <input type="password" class="form-control" id="suPass"
                                autocomplete="new-password" required minlength="8">
                        </div>
                        <div class="auth-field">
                            <label class="form-label" for="suPass2">Confirm password</label>
                            <input type="password" class="form-control" id="suPass2"
                                autocomplete="new-password" required minlength="8">
                        </div>
                    </div>
                    <small class="auth-field-note">At least 8 characters.</small>

                    <div class="auth-error" id="suError" role="alert" hidden></div>

                    <button type="submit" class="primary-btn auth-submit">
                        <i class="bi bi-check2-circle"></i>
                        ${CLOUD ? "Create school" : "Create Principal account"}
                    </button>

                </form>

            </section>
        `;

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

                ${setupPanel}

                ${CLOUD ? `
                <p class="auth-switch" id="authSetupBack" hidden>
                    Already registered?
                    <button type="button" class="auth-link-btn" id="authShowSignIn">Sign in</button>
                </p>` : ""}

                <!-- SIGN IN -->
                <section id="authSignInPanel" class="auth-panel">

                    <form id="loginForm" novalidate>

                        ${CLOUD ? `
                        <div class="auth-field" id="lgSchoolField">
                            <label class="form-label" for="lgSchool">School code</label>
                            <input type="text" class="form-control" id="lgSchool"
                                autocomplete="organization" autocapitalize="none" spellcheck="false"
                                placeholder="e.g. sirsyed" maxlength="40"
                                value="${esc(window.AICF.rememberedSchoolCode())}">
                            <small class="auth-field-note" id="lgSchoolName"></small>
                        </div>
                        ` : ""}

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

                    ${CLOUD ? `
                    <p class="auth-switch">
                        New school?
                        <button type="button" class="auth-link-btn" id="authShowSetup">Create a school account</button>
                    </p>` : ""}

                </section>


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
                        Forgot your password? Your school can reset it for you.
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

        const loginError = $("lgError");

        // Accounts are created by the school (Administrator for staff,
        // Administrator or class teacher for students), so the sign-in
        // form is the only tab.
        function setTab() {
            $("authSignInPanel").hidden = false;
            loginError.hidden = true;
        }

        function showLoginError(message) {

            loginError.textContent = message;

            loginError.hidden = false;

            $("lgNotice").hidden = true;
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

        [loginForm].forEach(form => {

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

        $("lgEye").addEventListener("click", function () {
            togglePassword("lgPass", this);
        });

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

            if (CLOUD) {

                const school = $("lgSchool") ? $("lgSchool").value.trim().toLowerCase() : "";

                if (username.indexOf("@") < 0 && !school) {
                    showLoginError("Enter your school code, or sign in with your email.");
                    return;
                }

                const button = loginForm.querySelector("button[type=submit]");
                button.disabled = true;
                loginError.hidden = true;
                $("lgNotice").textContent = "Signing in and loading your school…";
                $("lgNotice").hidden = false;

                window.AICF.signIn(username, password, school).then(function (res) {
                    if (!res.ok) {
                        button.disabled = false;
                        $("lgNotice").hidden = true;
                        showLoginError(res.message);
                        return;
                    }
                    if (typeof window.logAudit === "function") {
                        window.logAudit("Login", res.user.name + " signed in", res.user.name);
                    }
                    // Data is now in place: reload so every module reads it.
                    window.location.reload();
                });

                return;
            }

            const user =
                window.UserStore.find(username, password);

            if (!user) {

                const known = users.find(item =>
                    normalizedUsername(item.username) ===
                    normalizedUsername(username)
                );

                showLoginError(
                    known && !known.password
                        ? "This account does not have a password yet. Ask the Principal to set one in Settings → Users & Roles."
                        : "The username or password is incorrect."
                );

                return;
            }

            loginError.hidden = true;

            $("lgNotice").hidden = true;

            try {

                if ($("lgRemember").checked) {

                    localStorage.setItem(
                        SESSION_KEY,
                        String(user.id)
                    );

                    sessionStorage.removeItem(SESSION_KEY);

                } else {

                    sessionStorage.setItem(
                        SESSION_KEY,
                        String(user.id)
                    );

                    localStorage.removeItem(SESSION_KEY);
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
                "Passwords are reset by your school. Teachers and staff: ask the school Administrator. Students and parents: ask your class teacher or the Administrator. They can give you a new password from the portal.";

        });

        // ---------- First-run Principal setup ----------

        function showSetupMode(on) {
            $("authSetupPanel").hidden = !on;
            if (on) {
                $("authSignInPanel").hidden = true;
            } else {
                setTab();
            }
        }

        showSetupMode(needsOwnerSetup());

        if (CLOUD) {

            const back = $("authSetupBack");

            const toggleBack = () => {
                if (back) back.hidden = $("authSetupPanel").hidden;
            };

            $("authShowSetup").addEventListener("click", function () {
                showSetupMode(true);
                toggleBack();
                $("suSchool").focus();
            });

            $("authShowSignIn").addEventListener("click", function () {
                showSetupMode(false);
                toggleBack();
            });

            $("suCode").addEventListener("input", function () {
                this.value = this.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
                $("suCodePreview").textContent = this.value || "code";
            });

            // School name under the school code, so users see they are
            // signing in to the right school.
            const schoolInput = $("lgSchool");
            let lookupTimer = null;
            const lookup = () => {
                const code = schoolInput.value.trim().toLowerCase();
                const out = $("lgSchoolName");
                if (!code) { out.textContent = ""; return; }
                window.AICF.schoolPublic(code).then(function (school) {
                    if (schoolInput.value.trim().toLowerCase() !== code) return;
                    out.textContent = school ? "✓ " + school.name : "No school found with this code.";
                    out.dataset.ok = school ? "1" : "0";
                });
            };
            schoolInput.addEventListener("input", function () {
                clearTimeout(lookupTimer);
                lookupTimer = setTimeout(lookup, 400);
            });
            if (schoolInput.value) lookup();

            // A school subdomain fills the code; the field can be hidden.
            if (window.AICF.schoolCodeFromHost()) {
                $("lgSchoolField").hidden = true;
            }

            // Supabase keeps the session itself.
            const remember = $("lgRemember");
            if (remember && remember.closest("label")) remember.closest("label").hidden = true;
        }

        $("setupForm").addEventListener("submit", function (event) {

            event.preventDefault();

            const err = $("suError");
            err.hidden = true;

            const name = $("suName").value.trim().replace(/\s+/g, " ");
            const username = normalizedUsername($("suUser").value);
            const pass = $("suPass").value;
            const pass2 = $("suPass2").value;

            if (CLOUD) {

                const schoolName = $("suSchool").value.trim().replace(/\s+/g, " ");
                const code = $("suCode").value.trim().toLowerCase();
                const email = $("suEmail").value.trim();
                let msg = "";

                if (schoolName.length < 2) msg = "Enter the school's name.";
                else if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(code)) msg = "School code: 3–40 lowercase letters, numbers or dashes.";
                else if (!name) msg = "Enter the Principal's name.";
                else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) msg = "Enter a valid email address.";
                else if (pass.length < 8) msg = "The password must be at least 8 characters.";
                else if (pass !== pass2) msg = "The two passwords do not match.";

                if (msg) {
                    err.textContent = msg;
                    err.hidden = false;
                    return;
                }

                const button = $("setupForm").querySelector("button[type=submit]");
                button.disabled = true;

                window.AICF.signUpSchool({
                    schoolName: schoolName,
                    schoolCode: code,
                    fullName: name,
                    email: email,
                    password: pass
                }).then(function (res) {
                    button.disabled = false;
                    if (!res.ok) {
                        err.textContent = res.message;
                        err.hidden = false;
                        return;
                    }
                    $("suPass").value = "";
                    $("suPass2").value = "";
                    if (res.needsConfirm) {
                        showSetupMode(false);
                        $("lgUser").value = email;
                        $("lgNotice").textContent =
                            "Almost done: open the confirmation email we sent to " + email +
                            ", then sign in here with that email and your password.";
                        $("lgNotice").hidden = false;
                        return;
                    }
                    window.location.reload();
                });

                return;
            }

            let message = "";

            if (!name) message = "Enter the Principal's name.";
            else if (!/^[a-z0-9._-]{3,40}$/.test(username)) message = "Choose a username of 3–40 letters, numbers, dot, dash or underscore.";
            else if (pass.length < 8) message = "The password must be at least 8 characters.";
            else if (pass !== pass2) message = "The two passwords do not match.";
            else if (users.some(u =>
                normalizedUsername(u.username) === username &&
                String(u.role || "") !== "Owner / Principal"
            )) message = "This username is already used by another account.";

            if (message) {
                err.textContent = message;
                err.hidden = false;
                return;
            }

            let owner = users.find(u => String(u.role || "") === "Owner / Principal");

            if (owner) {
                owner.name = name;
                owner.username = username;
                owner.password = pass;
                save();
            } else {
                owner = window.UserStore.add({
                    name: name,
                    username: username,
                    password: pass,
                    phone: "",
                    role: "Owner / Principal"
                });
            }

            $("suPass").value = "";
            $("suPass2").value = "";

            try {
                sessionStorage.setItem(SESSION_KEY, String(owner.id));
                localStorage.removeItem(SESSION_KEY);
            } catch (error) {}

            showSetupMode(false);

            enterApp(owner, false);

            if (typeof window.logAudit === "function") {
                window.logAudit("Login", name + " set up the Principal account", name);
            }
        });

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
        // A restored session (page refresh, or a cloud update reload)
        // stays on the page it was showing; a fresh sign-in goes home.
        if (typeof window.applyRoleAccess === "function") {

            const match = /^#\/([a-z-]+)/.exec(window.location.hash || "");
            const pageLink = restored && match
                ? document.querySelector('.sidebar [data-page="' + match[1] + '"]')
                : null;
            const stay = pageLink && !pageLink.classList.contains("role-hidden");

            window.applyRoleAccess(user.role, !stay);

            // Draw the page again now that the real role is known.
            if (stay && !pageLink.classList.contains("role-hidden")) {
                pageLink.click();
            }
        }

        if (CLOUD) window.AICF.start();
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

        if (CLOUD) {
            window.AICF.signOut().then(function () {
                window.location.replace(
                    window.location.pathname + window.location.search
                );
            });
            return;
        }

        // Reload the application after removing both session tokens.
        // Persistent school records are intentionally preserved.
        window.location.replace(
            window.location.pathname + window.location.search
        );
    }

    function showStartMessage(message) {
        const box = document.getElementById("lgError");
        if (box) {
            box.textContent = message;
            box.hidden = false;
        }
    }

    // ---------- Start / Restore Session ----------

    function start() {

        buildLoginScreen();

        if (CLOUD) {

            const screen = document.getElementById("loginScreen");
            screen.classList.add("auth-checking");

            window.AICF.ready.then(function (res) {

                screen.classList.remove("auth-checking");

                if (res && res.user) {
                    // Keep the newest name / role from the profile cache.
                    const fresh = window.UserStore.byId(res.user.id) || res.user;
                    fresh.uuid = res.user.uuid;
                    screen.hidden = true;
                    const go = () => enterApp(fresh, true);
                    if (document.readyState === "complete") go();
                    else window.addEventListener("load", go, { once: true });
                } else if (res && res.message) {
                    showStartMessage(res.message);
                }
            });

            return;
        }

        let uid = null;

        try {

            // Sessions opened through the removed ?demo=1 QA mode are ended.
            const qaSession =
                sessionStorage.getItem(QA_SESSION_KEY) ||
                localStorage.getItem(QA_SESSION_KEY);

            if (qaSession) {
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

        let user = uid
            ? window.UserStore.byId(uid)
            : null;

        // An account without a password (e.g. a cleared default) cannot
        // keep a remembered session.
        if (user && !user.password) {
            user = null;
            try {
                sessionStorage.removeItem(SESSION_KEY);
                localStorage.removeItem(SESSION_KEY);
            } catch (error) {}
        }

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