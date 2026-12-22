// Settings module — School Configuration, Teacher Assignments and WhatsApp Alerts
// Compatible with RoleScope and Complaint Conversation modules.

(function () {
    "use strict";

    window.Pages = window.Pages || {};
    window.AppConfig = window.AppConfig || {};

    const ASSIGNMENT_KEY = "edumanage_teacher_assignments";

    const ROLES = [
        "Owner / Principal",
        "Administrator",
        "Teacher",
        "Accountant",
        "Parent / Student"
    ];

    const CLASSES = [
        "Nursery", "Prep",
        "1", "2", "3", "4", "5",
        "6", "7", "8", "9", "10",
        "1st Year", "2nd Year"
    ];

    const SUBJECTS = (window.SchoolSubjects || [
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
    ]).slice();

    function normalizeSubject(value) {
        const subject = String(value || "").trim();

        const aliases = {
            "science": "General Science",
            "computer": "Computer Science",
            "social studies": "Pakistan Studies"
        };

        return aliases[subject.toLowerCase()] || subject;
    }

    function esc(value) {
        const node = document.createElement("div");
        node.textContent = value == null ? "" : String(value);
        return node.innerHTML;
    }

    function normalizeClass(value) {
        return String(value == null ? "" : value).trim()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0].trim();
    }

    function classOptionLabel(value) {
        const className = normalizeClass(value);
        return /^(1st Year|2nd Year)$/i.test(className)
            ? className
            : "Class " + className;
    }

    function currentRole() {
        return window.RoleScope
            ? window.RoleScope.getRole()
            : (window.AppConfig.role || "");
    }

    // The Principal / Owner has every right the Administrator has.
    function isAdministrator() {
        return ["Administrator", "Owner / Principal"].includes(currentRole());
    }

    function isOwner() {
        return currentRole() === "Owner / Principal";
    }

    function isCloud() {
        return !!(window.AICF && window.AICF.enabled);
    }

    // Only the Principal can change the Principal's own account.
    function canEditUser(user) {
        return isAdministrator() &&
            (user.role !== "Owner / Principal" || isOwner());
    }

    function usersList() {
        return window.UserStore
            ? window.UserStore.list()
            : [];
    }

    function teachersList() {
        return usersList().filter(
            user => user.role === "Teacher"
        );
    }

    // ---------- Shared School Configuration ----------

    if (!window.AppConfig.package) {
        try {
            window.AppConfig.package =
                localStorage.getItem("edumanage_package") === "basic"
                    ? "basic"
                    : "premium";
        } catch (error) {
            window.AppConfig.package = "premium";
        }
    }

    // Saved school details (synced to Supabase in cloud mode).
    try {
        const info = JSON.parse(localStorage.getItem("edumanage_school_info") || "null");
        if (info && typeof info === "object") {
            if (info.schoolName) window.AppConfig.schoolName = info.schoolName;
            if (info.phone != null) window.AppConfig.phone = info.phone;
            if (info.address != null) window.AppConfig.address = info.address;
        }
    } catch (error) {}

    if (!window.AppConfig.schoolName) {
        window.AppConfig.schoolName = "AI Campus Flow";
    }

    if (!window.AppConfig.currentUser) {
        window.AppConfig.currentUser = "Administrator";
    }

    // WhatsApp alerts go through the "school-events" Supabase Edge
    // Function; the n8n address and secret are kept on the server.
    window.AppConfig.n8n = Object.assign({
        enabled: true,
        timeoutMs: 20000
    }, window.AppConfig.n8n || {});

    // ---------- Audit Log ----------

    window.AuditLog = window.AuditLog || [];

    window.logAudit = function (module, action, by) {

        window.AuditLog.unshift({

            time: new Date(),

            by: by || window.AppConfig.currentUser || "System",

            module: module,

            action: action

        });

        // Let open screens (dashboard, notifications) refresh at once.
        try {
            window.dispatchEvent(new CustomEvent("aicampusflow:audit", {
                detail: { module: module, action: action }
            }));
        } catch (error) {}

    };

    // ---------- Reminder Rules ----------

    // `day` is a day of the month (1-31) or "last" for the month's
    // real last day (28/29 Feb, 30 or 31). Days past the end of a short
    // month run on its last day (see PKTime.resolveMonthDay).
    const REMINDER_RULES_KEY = "edumanage_reminder_rules";

    const defaultReminderRules = [

        {
            id: 1,
            day: "last",
            label: "Pre-due reminder",
            onlyUnpaid: true,
            enabled: true,
            msg: "Dear Parent, the fee of Rs. {amount} for {student} is due on the 1st of next month. Please arrange payment by the due date. Thank you."
        },

        {
            id: 2,
            day: 1,
            label: "Due-date reminder",
            onlyUnpaid: true,
            enabled: true,
            msg: "Dear Parent, today is the due date for {student}’s fee of Rs. {amount}. Please arrange payment today. Thank you."
        },

        {
            id: 3,
            day: 5,
            label: "Overdue follow-up",
            onlyUnpaid: true,
            enabled: true,
            msg: "Dear Parent, the fee of Rs. {amount} for {student} is still outstanding. Please arrange payment as soon as possible. Thank you."
        }

    ];

    function normalizeRuleDay(day, id, legacy) {
        if (String(day).toLowerCase() === "last") return "last";
        const n = Math.round(Number(day));
        if (!n) return id === 1 ? "last" : 1;
        // Older builds used a fixed 30 for the pre-due reminder, meaning
        // "the day before the 1st": that is the month's last day.
        if (legacy && id === 1 && n === 30) return "last";
        return Math.min(31, Math.max(1, n));
    }

    function loadReminderRules() {
        let saved = null;
        try {
            saved = JSON.parse(localStorage.getItem(REMINDER_RULES_KEY) || "null");
        } catch (error) {}

        const fromStorage = Array.isArray(saved) && saved.length;
        const source = fromStorage
            ? saved
            : (Array.isArray(window.ReminderRules) ? window.ReminderRules : defaultReminderRules);

        return defaultReminderRules.map(base => {
            const found = source.find(r => Number(r.id) === base.id) || {};
            const rule = Object.assign({}, base, found);
            rule.day = normalizeRuleDay(rule.day, base.id, !fromStorage);
            return rule;
        });
    }

    window.ReminderRules = loadReminderRules();

    window.saveReminderRules = function () {
        try {
            localStorage.setItem(REMINDER_RULES_KEY, JSON.stringify(window.ReminderRules));
            return true;
        } catch (error) {
            return false;
        }
    };

    // ==================================================
    // TEACHER ASSIGNMENT STORE
    // ==================================================

    function loadAssignments() {

        try {

            const raw = localStorage.getItem(ASSIGNMENT_KEY);

            const parsed = raw ? JSON.parse(raw) : [];

            return Array.isArray(parsed)
                ? parsed.map(normalizeAssignment)
                : [];

        } catch (error) {

            return [];
        }
    }

    function normalizeAssignment(item, index) {

        const flag = String(item.classTeacher == null ? "" : item.classTeacher)
            .trim()
            .toLowerCase();

        return {

            id: Number(item.id) || (index + 1),

            teacherId: Number(item.teacherId) || null,

            teacherName: String(item.teacherName || "").trim(),

            className: String(item.className || item.cls || "").trim(),

            subject: normalizeSubject(item.subject || "General Science"),

            classTeacher:
                item.classTeacher === true ||
                flag === "yes" ||
                flag === "true" ||
                flag === "1"

        };
    }

    let teacherAssignments = loadAssignments();

    function persistAssignments() {

        try {
            localStorage.setItem(
                ASSIGNMENT_KEY,
                JSON.stringify(teacherAssignments)
            );
        } catch (error) {
            return false;
        }

        syncTeacherClassAccess();
        return true;
    }

    // Synchronize each teacher's assigned classes from the assignment records.

    function syncTeacherClassAccess() {

        if (!window.UserStore) return;

        usersList()
            .filter(user => user.role === "Teacher")
            .forEach(function (teacher) {

                teacher.assignedClasses = Array.from(
                    new Set(

                        teacherAssignments

                            .filter(row =>
                                Number(row.teacherId) === Number(teacher.id)
                            )

                            .map(row => normalizeClass(row.className))

                            .filter(Boolean)

                    )
                );

            });

        if (typeof window.UserStore.save === "function") {
            window.UserStore.save();
        }
    }

    // Migrate legacy class assignments into the current assignment store.

    function migrateLegacyTeacherClasses() {

        let changed = false;

        teachersList().forEach(function (teacher) {

            const hasRows = teacherAssignments.some(
                row =>
                    Number(row.teacherId) === Number(teacher.id)
            );

            if (hasRows) return;

            const legacyClasses = Array.isArray(
                teacher.assignedClasses
            )
                ? teacher.assignedClasses
                : [];

            legacyClasses.forEach(function (className) {

                teacherAssignments.push({

                    id: nextAssignmentId(),

                    teacherId: Number(teacher.id),

                    teacherName: teacher.name,

                    className: String(className),

                    subject: "General Science",

                    classTeacher: false

                });

                changed = true;

            });

        });

        if (changed) {

            try {
                localStorage.setItem(
                    ASSIGNMENT_KEY,
                    JSON.stringify(teacherAssignments)
                );
            } catch (error) {}
        }

        syncTeacherClassAccess();
    }

    function nextAssignmentId() {

        return teacherAssignments.reduce(
            (max, row) =>
                Math.max(max, Number(row.id) || 0),
            0
        ) + 1;
    }

    function sameAssignment(a, b) {

        return (

            Number(a.teacherId) === Number(b.teacherId) &&

            normalizeClass(a.className) ===
                normalizeClass(b.className) &&

            String(a.subject).toLowerCase() ===
                String(b.subject).toLowerCase()

        );
    }

    function isClassTeacherRow(row) {
        return !!row && row.classTeacher === true;
    }

    function classTeacherConflict(row, excludeId) {
        if (!isClassTeacherRow(row)) return false;

        return teacherAssignments.some(existing =>
            Number(existing.id) !== Number(excludeId) &&
            normalizeClass(existing.className) === normalizeClass(row.className) &&
            isClassTeacherRow(existing)
        );
    }

    function validateAssignment(row) {
        if (!row.teacherId || !teachersList().some(user =>
            Number(user.id) === Number(row.teacherId)
        )) {
            return "Please select a valid Teacher account.";
        }

        if (!normalizeClass(row.className)) {
            return "Please select a valid class.";
        }

        if (!String(row.subject || "").trim()) {
            return "Please select a subject.";
        }

        if (classTeacherConflict(row, row.id)) {
            return "Another Class Teacher is already assigned to this class.";
        }

        return "";
    }

    // Public shared assignment API.
    // The Complaints module reads this shared assignment store.

    window.TeacherAssignmentStore = {

        list: function () {

            migrateLegacyTeacherClasses();

            return teacherAssignments.map(
                row => ({ ...row })
            );
        },

        forTeacher: function (teacherId) {

            return teacherAssignments

                .filter(row =>
                    Number(row.teacherId) === Number(teacherId)
                )

                .map(row => ({ ...row }));
        },

        add: function (record) {

            const row = normalizeAssignment({
                ...record,
                id: nextAssignmentId()
            });

            const validationError = validateAssignment(row);
            if (validationError) {
                return { ok: false, message: validationError };
            }

            if (teacherAssignments.some(existing => sameAssignment(existing, row))) {
                return {
                    ok: false,
                    message: "This teacher, class and subject assignment already exists."
                };
            }

            teacherAssignments.push(row);

            if (!persistAssignments()) {
                teacherAssignments.pop();
                return {
                    ok: false,
                    message: "The assignment could not be saved. Check available browser storage."
                };
            }

            return {
                ok: true,
                record: { ...row }
            };
        },

        update: function (id, record) {

            const index = teacherAssignments.findIndex(
                row => Number(row.id) === Number(id)
            );

            if (index < 0) {
                return {
                    ok: false,
                    message: "The assignment record could not be found."
                };
            }

            const row = normalizeAssignment({
                ...record,
                id: Number(id)
            });

            const validationError = validateAssignment(row);
            if (validationError) {
                return { ok: false, message: validationError };
            }

            if (teacherAssignments.some(existing =>
                Number(existing.id) !== Number(id) && sameAssignment(existing, row)
            )) {
                return {
                    ok: false,
                    message: "This teacher, class and subject assignment already exists."
                };
            }

            const previous = teacherAssignments[index];
            teacherAssignments[index] = row;

            if (!persistAssignments()) {
                teacherAssignments[index] = previous;
                return {
                    ok: false,
                    message: "The updated assignment could not be saved. Check available browser storage."
                };
            }

            return {
                ok: true,
                record: { ...row }
            };
        },

        remove: function (id) {

            const before = teacherAssignments;

            const next = before.filter(
                row => Number(row.id) !== Number(id)
            );

            if (next.length === before.length) return false;

            teacherAssignments = next;

            if (!persistAssignments()) {
                teacherAssignments = before;
                return false;
            }

            return true;
        },

        save: persistAssignments

    };

    migrateLegacyTeacherClasses();

    // ---------- Common Helpers ----------

    function noticeHTML(title, message) {

        return `
            <div class="content-card notify-card">

                <div class="notify-head">
                    <i class="bi bi-check-circle-fill"></i>
                    <strong>${esc(title)}</strong>
                </div>

                <p class="notify-note">
                    ${esc(message)}
                </p>

            </div>
        `;
    }

    function formatTime(value) {

        const date =
            value instanceof Date ? value : new Date(value);

        if (Number.isNaN(date.getTime())) return "";

        return window.PKTime.format(
            date,
            { day: "2-digit", month: "short" }
        ) + ", " + window.PKTime.format(
            date,
            { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
        );
    }

    function applyPackageToUI() {

        const premium =
            window.AppConfig.package !== "basic";

        document.querySelectorAll("[data-premium]")
            .forEach(function (element) {

                if (element.dataset.premium !== "lock") {
                    element.hidden = !premium;
                }

            });

        if (typeof window.applyPackageLocks === "function") {
            window.applyPackageLocks();
        }
    }

    let activeTab = "info";
    let editingUserId = null;
    let editingAssignmentId = null;

    // These tabs are visible only to Administrators and Principals.
    const ADMIN_ONLY_TABS = ["assignments", "whatsapp"];

    function canSeeTab(tabKey) {
        return !ADMIN_ONLY_TABS.includes(tabKey) ||
            ["Administrator", "Owner / Principal"].includes(currentRole());
    }

    const TABS = [

        ["info", "bi-building", "School Info"],

        ["package", "bi-box-seam", "Package"],

        ["users", "bi-people", "Users & Roles"],

        ["assignments", "bi-person-workspace", "Teacher Assignments"],

        ["whatsapp", "bi-whatsapp", "WhatsApp Alerts"],

        ["reminders", "bi-bell", "Reminder Rules"],

        ["audit", "bi-clock-history", "Audit Log"]

    ];

    // ==================================================
    // USERS & ROLES MODAL
    // ==================================================

    function studentOptions(selectedId) {

        const students =
            typeof window.__getAllStudents === "function"

                ? window.__getAllStudents()

                : (
                    typeof window.getStudents === "function"
                        ? window.getStudents()
                        : []
                );

        return `
            <option value="">Select linked child...</option>
        ` + students.map(student => `

            <option
                value="${Number(student.id)}"
                ${
                    Number(student.id) === Number(selectedId)
                        ? "selected"
                        : ""
                }
            >
                ${esc(student.name)} — Class ${esc(student.cls)}
            </option>

        `).join("");
    }

    function ensureUserModal() {

        if (document.getElementById("userModal")) return;

        document.body.insertAdjacentHTML("beforeend", `

        <div
            class="modal fade"
            id="userModal"
            tabindex="-1"
            aria-hidden="true"
        >

            <div class="modal-dialog modal-dialog-centered">

                <div class="modal-content">

                    <div class="modal-header">

                        <h5
                            class="modal-title"
                            id="userModalTitle"
                        >
                            Add User
                        </h5>

                        <button
                            type="button"
                            class="btn-close"
                            data-bs-dismiss="modal"
                            aria-label="Close"
                        ></button>

                    </div>

                    <form id="userForm" novalidate>

                        <div class="modal-body">

                            <div class="row g-3">

                                <div class="col-12">

                                    <label class="form-label" for="uName">
                                        Name
                                    </label>

                                    <input
                                        class="form-control"
                                        id="uName"
                                        required
                                    >

                                </div>

                                <div class="col-md-6">

                                    <label class="form-label" for="uUser">
                                        Username
                                    </label>

                                    <input
                                        class="form-control"
                                        id="uUser"
                                        autocomplete="off"
                                        required
                                    >

                                </div>

                                <div class="col-md-6">

                                    <label class="form-label" for="uPass">
                                        Password
                                    </label>

                                    <input
                                        type="password"
                                        class="form-control"
                                        id="uPass"
                                        minlength="8"
                                        autocomplete="new-password"
                                    >

                                    <small
                                        class="form-text"
                                        id="uPassHint"
                                    >
                                        At least 8 characters.
                                    </small>

                                </div>

                                <div class="col-12">

                                    <label class="form-label" for="uPhone">
                                        Phone
                                    </label>

                                    <input
                                        class="form-control"
                                        id="uPhone"
                                        placeholder="03XX-XXXXXXX"
                                        required
                                    >

                                </div>

                                <div class="col-12">

                                    <label class="form-label" for="uRole">
                                        Role
                                    </label>

                                    <select class="form-select" id="uRole">

                                        ${ROLES.map(role => `
                                            <option value="${esc(role)}">
                                                ${esc(role)}
                                            </option>
                                        `).join("")}

                                    </select>

                                </div>

                                <div
                                    class="col-12 role-scope-field"
                                    id="uParentFields"
                                    hidden
                                >

                                    <label class="form-label" for="uChildId">
                                        Linked Child
                                    </label>

                                    <select
                                        class="form-select"
                                        id="uChildId"
                                    >
                                        ${studentOptions("")}
                                    </select>

                                    <label class="form-label mt-2" for="uChildClass">
                                        Linked Class
                                    </label>

                                    <input
                                        class="form-control"
                                        id="uChildClass"
                                        readonly
                                    >

                                </div>

                                <div
                                    class="col-12 role-scope-field"
                                    id="uTeacherFields"
                                    hidden
                                >

                                    <label class="form-label" for="uAssignedClasses">
                                        Assigned Classes
                                    </label>

                                    <select
                                        class="form-select"
                                        id="uAssignedClasses"
                                        multiple
                                        size="5"
                                    >

                                        ${CLASSES.map(cls => `
                                            <option value="${esc(cls)}">
                                                ${esc(classOptionLabel(cls))}
                                            </option>
                                        `).join("")}

                                    </select>

                                    <small class="form-text">
                                        Detailed subject and Class Teacher assignments
                                        are managed in the Teacher Assignments tab.
                                        The initial subject for this class will be General Science.
                                    </small>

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
                                id="uSaveBtn"
                            >
                                Save User
                            </button>

                        </div>

                    </form>

                </div>

            </div>

        </div>

        `);

        const form = document.getElementById("userForm");

        const roleSelect =
            document.getElementById("uRole");

        const childSelect =
            document.getElementById("uChildId");

        function updateRoleFields() {

            const selectedRole = roleSelect.value;

            document.getElementById("uParentFields").hidden =
                selectedRole !== "Parent / Student";

            document.getElementById("uTeacherFields").hidden =
                selectedRole !== "Teacher";

            childSelect.required =
                selectedRole === "Parent / Student";
        }

        childSelect.addEventListener("change", function () {

            const id = Number(childSelect.value);

            const student = (
                typeof window.__getAllStudents === "function"
                    ? window.__getAllStudents()
                    : []
            ).find(item => Number(item.id) === id);

            document.getElementById("uChildClass").value =
                student ? String(student.cls) : "";

        });

        roleSelect.addEventListener("change", updateRoleFields);

        // ---------- Save User ----------

        form.addEventListener("submit", function (event) {

            event.preventDefault();

            if (!isAdministrator()) return;

            if (!form.checkValidity()) {
                form.classList.add("was-validated");
                return;
            }

            const username =
                document.getElementById("uUser").value.trim();

            const selectedRole = roleSelect.value;

            const duplicate = usersList().some(user =>

                String(user.username).toLowerCase() ===
                    username.toLowerCase() &&

                (
                    !editingUserId ||
                    Number(user.id) !== Number(editingUserId)
                )

            );

            if (duplicate) {

                const field =
                    document.getElementById("uUser");

                field.setCustomValidity(
                    "This username already exists."
                );

                field.reportValidity();

                field.setCustomValidity("");

                return;
            }

            const editing = editingUserId != null;

            const existing = editing
                ? usersList().find(
                    user =>
                        Number(user.id) === Number(editingUserId)
                )
                : null;

            if (editing && !existing) return;

            const childId = Number(childSelect.value);

            const child = (
                typeof window.__getAllStudents === "function"
                    ? window.__getAllStudents()
                    : []
            ).find(student => Number(student.id) === childId);

            if (
                selectedRole === "Parent / Student" &&
                !child
            ) {

                alert("Select the student linked to this parent account.");

                return;
            }

            const assigned = Array.from(
                document.getElementById("uAssignedClasses")
                    .selectedOptions
            ).map(option => option.value);

            if (
                selectedRole === "Teacher" &&
                !assigned.length &&
                !teacherAssignments.some(
                    row =>
                        Number(row.teacherId) ===
                        Number(editingUserId)
                )
            ) {

                alert(
                    "Select at least one class for this teacher or create an assignment in the Teacher Assignments tab."
                );

                return;
            }

            const password =
                document.getElementById("uPass").value;

            if ((!editing || password) && password.length < 8) {
                alert("The password must contain at least 8 characters.");

                return;
            }

            const payload = {

                name: document.getElementById("uName")
                    .value.trim(),

                username: username,

                phone: document.getElementById("uPhone")
                    .value.trim(),

                role: selectedRole,

                childId:
                    selectedRole === "Parent / Student"
                        ? Number(child.id)
                        : null,

                childName:
                    selectedRole === "Parent / Student"
                        ? child.name
                        : "",

                childClass:
                    selectedRole === "Parent / Student"
                        ? String(child.cls)
                        : "",

                assignedClasses:
                    selectedRole === "Teacher"
                        ? assigned
                        : []

            };

            if (password) {
                payload.password = password;
            }

            // ---- Cloud mode: accounts live in Supabase Auth ----
            if (window.AICF && window.AICF.enabled) {

                const saveBtn = document.getElementById("uSaveBtn");
                saveBtn.disabled = true;

                const request = editing
                    ? window.AICF.invoke("manage-account", {
                        action: "update",
                        profile_id: existing.uuid,
                        full_name: payload.name,
                        username: payload.username,
                        phone: payload.phone,
                        role: payload.role,
                        child_local_id: payload.childId != null ? String(payload.childId) : null,
                        child_name: payload.childName || null,
                        child_class: payload.childClass || null
                    }).then(res => password
                        ? window.AICF.invoke("manage-account", {
                            action: "set_password",
                            profile_id: existing.uuid,
                            password: password
                        }).then(() => res)
                        : res)
                    : window.AICF.invoke("manage-account", {
                        action: "create",
                        role: payload.role,
                        full_name: payload.name,
                        username: payload.username,
                        phone: payload.phone,
                        password: password,
                        child_local_id: payload.childId != null ? String(payload.childId) : null,
                        child_name: payload.childName || null,
                        child_class: payload.childClass || null
                    });

                request
                    .then(res => window.AICF.refreshProfiles().then(() => res))
                    .then(res => {
                        const savedUser = usersList().find(
                            user => res && res.profile && user.uuid === res.profile.id
                        );
                        if (savedUser) finishUserSave(savedUser);
                    })
                    .catch(error => {
                        alert(error.message || "The account could not be saved.");
                    })
                    .finally(() => { saveBtn.disabled = false; });

                return;
            }

            let saved;

            if (editing) {

                Object.assign(existing, payload);

                // Blank password means keep the existing password unchanged.

                if (typeof window.UserStore.save === "function") {
                    window.UserStore.save();
                }

                saved = existing;

                teacherAssignments.forEach(row => {
                    if (Number(row.teacherId) === Number(saved.id)) {
                        row.teacherName = saved.name;
                    }
                });

                window.logAudit(
                    "Users",
                    "Updated user record for " + saved.name
                );

            } else {

                if (!window.UserStore) return;

                saved = window.UserStore.add({
                    ...payload,
                    password: password
                });

                window.logAudit(
                    "Users",
                    "Added " + saved.name + " with the " + saved.role + " role"
                );
            }

            finishUserSave(saved);
        });

        function finishUserSave(saved) {

            const editing = editingUserId != null;

            const assigned = Array.from(
                document.getElementById("uAssignedClasses")
                    .selectedOptions
            ).map(option => option.value);

            // Create initial class entries for the teacher when required.

            if (saved.role === "Teacher") {

                assigned.forEach(function (className) {

                    const exists = teacherAssignments.some(row =>

                        Number(row.teacherId) === Number(saved.id) &&

                        normalizeClass(row.className) ===
                            normalizeClass(className)

                    );

                    if (!exists) {

                        teacherAssignments.push({

                            id: nextAssignmentId(),

                            teacherId: Number(saved.id),

                            teacherName: saved.name,

                            className: className,

                            subject: "General Science",

                            classTeacher: false

                        });
                    }

                });

            } else if (editing) {

                teacherAssignments =
                    teacherAssignments.filter(
                        row =>
                            Number(row.teacherId) !==
                            Number(saved.id)
                    );
            }

            persistAssignments();

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("userModal")
            ).hide();

            form.reset();

            form.classList.remove("was-validated");

            editingUserId = null;

            if (window.__settingsRender) {
                window.__settingsRender();
            }

        }

        // ---------- Open User Modal ----------

        window.__openSettingsUserModal = function (user) {

            if (!isAdministrator()) return;

            editingUserId = user ? user.id : null;

            form.reset();

            form.classList.remove("was-validated");

            document.getElementById("userModalTitle").textContent =
                user ? "Edit User" : "Add User";

            document.getElementById("uSaveBtn").textContent =
                user ? "Save Changes" : "Save User";

            document.getElementById("uPass").required = !user;

            document.getElementById("uPassHint").textContent =
                user
                    ? "Enter a new password to change it. Leave this field blank to keep the current password."
                    : "At least 8 characters.";

            document.getElementById("uChildId").innerHTML =
                studentOptions(user ? user.childId : "");

            document.getElementById("uName").value =
                user ? user.name || "" : "";

            document.getElementById("uUser").value =
                user ? user.username || "" : "";

            document.getElementById("uPhone").value =
                user ? user.phone || "" : "";

            // The Principal role is created with the school: it cannot be
            // given to a new user or moved to another account.
            const ownerRow = !!user && user.role === "Owner / Principal";

            Array.from(roleSelect.options).forEach(option => {
                const isOwnerRole = option.value === "Owner / Principal";
                option.hidden = isOwnerRole !== ownerRow;
                option.disabled = isOwnerRole !== ownerRow;
            });

            roleSelect.value =
                user ? user.role : "Administrator";

            document.getElementById("uChildClass").value =
                user ? user.childClass || "" : "";

            const userAssignments =
                user && Array.isArray(user.assignedClasses)
                    ? user.assignedClasses
                    : [];

            Array.from(
                document.getElementById("uAssignedClasses").options
            ).forEach(option => {

                option.selected = userAssignments.some(
                    value =>
                        normalizeClass(value) ===
                        normalizeClass(option.value)
                );

            });

            updateRoleFields();

            const child = (
                typeof window.__getAllStudents === "function"
                    ? window.__getAllStudents()
                    : []
            ).find(
                student =>
                    Number(student.id) ===
                    Number(document.getElementById("uChildId").value)
            );

            document.getElementById("uChildClass").value =
                child
                    ? String(child.cls)
                    : (user ? user.childClass || "" : "");

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("userModal")
            ).show();

        };

    }

    // ==================================================
    // TEACHER ASSIGNMENT MODAL
    // ==================================================

    function ensureAssignmentModal() {

        if (document.getElementById("teacherAssignmentModal")) {
            return;
        }

        document.body.insertAdjacentHTML("beforeend", `

        <div
            class="modal fade"
            id="teacherAssignmentModal"
            tabindex="-1"
            aria-hidden="true"
        >

            <div class="modal-dialog modal-dialog-centered">

                <div class="modal-content">

                    <div class="modal-header">

                        <h5
                            class="modal-title"
                            id="taModalTitle"
                        >
                            Assign Teacher
                        </h5>

                        <button
                            type="button"
                            class="btn-close"
                            data-bs-dismiss="modal"
                            aria-label="Close"
                        ></button>

                    </div>

                    <form id="teacherAssignmentForm" novalidate>

                        <div class="modal-body">

                            <div class="mb-3">

                                <label class="form-label" for="taTeacher">
                                    Teacher
                                </label>

                                <select
                                    class="form-select"
                                    id="taTeacher"
                                    required
                                ></select>

                            </div>

                            <div class="row g-3">

                                <div class="col-md-6">

                                    <label class="form-label" for="taClass">
                                        Class
                                    </label>

                                    <select
                                        class="form-select"
                                        id="taClass"
                                        required
                                    >

                                        ${CLASSES.map(cls => `
                                            <option value="${esc(cls)}">
                                                ${esc(classOptionLabel(cls))}
                                            </option>
                                        `).join("")}

                                    </select>

                                </div>

                                <div class="col-md-6">

                                    <label class="form-label" for="taSubject">
                                        Subject
                                    </label>

                                    <select
                                        class="form-select"
                                        id="taSubject"
                                        required
                                    >

                                        ${SUBJECTS.map(subject => `
                                            <option value="${esc(subject)}">
                                                ${esc(subject)}
                                            </option>
                                        `).join("")}

                                    </select>

                                </div>

                            </div>

                            <div class="form-check form-switch mt-3">

                                <input
                                    class="form-check-input"
                                    type="checkbox"
                                    role="switch"
                                    id="taClassTeacher"
                                >

                                <label class="form-check-label" for="taClassTeacher">
                                    Class Teacher (Yes)
                                </label>

                            </div>

                            <small class="form-text">
                                Only one assignment per class can be
                                marked as Class Teacher.
                            </small>

                            <div
                                class="text-danger small mt-2"
                                id="taError"
                                hidden
                            ></div>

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
                                Save Assignment
                            </button>

                        </div>

                    </form>

                </div>

            </div>

        </div>

        `);

        const form =
            document.getElementById("teacherAssignmentForm");

        form.addEventListener("submit", function (event) {

            event.preventDefault();

            if (!isAdministrator()) return;

            if (!form.checkValidity()) {
                form.classList.add("was-validated");
                return;
            }

            const teacherId =
                Number(document.getElementById("taTeacher").value);

            const teacher = teachersList().find(
                user => Number(user.id) === teacherId
            );

            if (!teacher) return;

            const record = {

                teacherId: teacher.id,

                teacherName: teacher.name,

                className:
                    document.getElementById("taClass").value,

                subject:
                    document.getElementById("taSubject").value,

                classTeacher:
                    document.getElementById("taClassTeacher").checked

            };

            const errorBox =
                document.getElementById("taError");

            errorBox.hidden = true;

            // Only one Class Teacher per class.

            if (record.classTeacher) {

                const conflict = teacherAssignments.find(row =>

                    Number(row.id) !==
                        Number(editingAssignmentId) &&

                    normalizeClass(row.className) ===
                        normalizeClass(record.className) &&

                    row.classTeacher

                );

                if (conflict) {

                    errorBox.textContent =
                        "A Class Teacher is already assigned to this class. Update the existing assignment first.";

                    errorBox.hidden = false;

                    return;
                }
            }

            const result = editingAssignmentId

                ? window.TeacherAssignmentStore.update(
                    editingAssignmentId,
                    record
                )

                : window.TeacherAssignmentStore.add(record);

            if (!result.ok) {

                errorBox.textContent = result.message;

                errorBox.hidden = false;

                return;
            }

            window.logAudit(
                "Teacher Assignments",

                record.teacherName +
                " — Class " +
                record.className +
                " — " +
                record.subject +
                (record.classTeacher
                    ? " (Class Teacher)"
                    : " (Subject Teacher)")
            );

            form.reset();

            form.classList.remove("was-validated");

            editingAssignmentId = null;

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("teacherAssignmentModal")
            ).hide();

            if (window.__settingsRender) {
                window.__settingsRender();
            }

        });

    }

    // ---------- Open Assignment Modal ----------

    function openAssignmentModal(record) {

        if (!isAdministrator()) return;

        ensureAssignmentModal();

        migrateLegacyTeacherClasses();

        const teachers = teachersList();

        if (!teachers.length) {

            alert(
                "Add a Teacher account in Users & Roles first."
            );

            return;
        }

        const form =
            document.getElementById("teacherAssignmentForm");

        form.reset();

        form.classList.remove("was-validated");

        document.getElementById("taError").hidden = true;

        document.getElementById("taTeacher").innerHTML =
            teachers.map(user => `

                <option value="${Number(user.id)}">
                    ${esc(user.name)} (${esc(user.username)})
                </option>

            `).join("");

        editingAssignmentId = record
            ? record.id
            : null;

        document.getElementById("taModalTitle").textContent =
            record
                ? "Edit Teacher Assignment"
                : "Assign Teacher";

        if (record) {

            document.getElementById("taTeacher").value =
                String(record.teacherId);

            document.getElementById("taClass").value =
                normalizeClass(record.className);

            document.getElementById("taSubject").value =
                record.subject;

            document.getElementById("taClassTeacher").checked =
                !!record.classTeacher;
        }

        bootstrap.Modal.getOrCreateInstance(
            document.getElementById("teacherAssignmentModal")
        ).show();

    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

        const tabs = TABS.filter(tab => canSeeTab(tab[0]));

        return `

            <div class="tab-bar">

                ${tabs.map(tab => `

                    <button
                        class="tab-btn ${
                            activeTab === tab[0] ? "active" : ""
                        }"
                        data-tab="${tab[0]}"
                    >

                        <i class="bi ${tab[1]}"></i>
                        ${esc(tab[2])}

                    </button>

                `).join("")}

            </div>

            <div id="stNotice"></div>

            <div id="stBody"></div>

        `;
    }

    // ==================================================
    // PAGE INIT
    // ==================================================

    function init() {

        ensureUserModal();

        ensureAssignmentModal();

        const body =
            document.getElementById("stBody");

        const noticeBox =
            document.getElementById("stNotice");

        // ---------- TAB 1: SCHOOL INFO ----------

        function viewInfo() {

            const config = window.AppConfig;

            body.innerHTML = `

                <div class="content-card">

                    <div class="card-heading">

                        <div>
                            <h5>School Information</h5>
                            <p>School branding and contact details.</p>
                        </div>

                    </div>

                    <div class="row g-3">

                        <div class="col-md-6">

                            <label class="form-label" for="siName">
                                School Name
                            </label>

                            <input
                                class="form-control"
                                id="siName"
                                value="${esc(config.schoolName || "")}"
                            >

                        </div>

                        <div class="col-md-6">

                            <label class="form-label" for="siPhone">
                                Phone
                            </label>

                            <input
                                class="form-control"
                                id="siPhone"
                                value="${esc(config.phone || "")}"
                            >

                        </div>

                        <div class="col-12">

                            <label class="form-label" for="siAddress">
                                Address
                            </label>

                            <input
                                class="form-control"
                                id="siAddress"
                                value="${esc(config.address || "")}"
                            >

                        </div>

                    </div>

                    <button
                        class="primary-btn mt-3"
                        id="siSave"
                    >
                        <i class="bi bi-check-lg"></i>
                        Save Information
                    </button>

                </div>

            `;

            document.getElementById("siSave")
                .addEventListener("click", function () {

                    if (!isAdministrator()) return;

                    config.schoolName =
                        document.getElementById("siName")
                            .value.trim() || "School";

                    config.phone =
                        document.getElementById("siPhone")
                            .value.trim();

                    config.address =
                        document.getElementById("siAddress")
                            .value.trim();

                    try {
                        localStorage.setItem("edumanage_school_info", JSON.stringify({
                            schoolName: config.schoolName,
                            phone: config.phone,
                            address: config.address
                        }));
                    } catch (error) {}

                    window.logAudit(
                        "Settings",
                        "School information updated"
                    );

                    noticeBox.innerHTML = noticeHTML(
                        "Information saved",
                        "School contact details have been saved."
                    );

                });

        }

        // ---------- TAB 2: PACKAGE ----------

        function viewPackage() {

            const premium =
                window.AppConfig.package !== "basic";

            body.innerHTML = `

                <div class="content-card">

                    <div class="card-heading">
                        <div>
                            <h5>Application Package</h5>
                            <p>${isCloud() ? "The package is set by AI Campus Flow for your school." : "Choose which package features are available."}</p>
                        </div>
                    </div>

                    <div class="st-package">

                        <label class="st-pkg-opt ${
                            !premium ? "active" : ""
                        }">

                            <input
                                type="radio"
                                name="pkg"
                                value="basic"
                                ${!premium ? "checked" : ""}
                                ${isCloud() ? "disabled" : ""}
                            >

                            <strong>Basic</strong>

                            <span>
                                Core student, attendance, fees,
                                complaints and school operations.
                            </span>

                        </label>

                        <label class="st-pkg-opt ${
                            premium ? "active" : ""
                        }">

                            <input
                                type="radio"
                                name="pkg"
                                value="premium"
                                ${premium ? "checked" : ""}
                                ${isCloud() ? "disabled" : ""}
                            >

                            <strong>Premium</strong>

                            <span>
                                Includes all available premium pages
                                and assistant features.
                            </span>

                        </label>

                    </div>

                </div>

            `;

            body.querySelectorAll("input[name='pkg']")
                .forEach(radio => {

                    radio.addEventListener("change", function () {

                        if (!isAdministrator()) return;

                        window.AppConfig.package = radio.value;

                        try {
                            localStorage.setItem(
                                "edumanage_package",
                                radio.value
                            );
                        } catch (error) {}

                        window.logAudit(
                            "Settings",
                            "Package changed to " + radio.value
                        );

                        applyPackageToUI();

                        viewPackage();

                        noticeBox.innerHTML = noticeHTML(
                            "Package updated",
                            "Package selection has been applied to the available page locks."
                        );

                    });

                });

        }

        // ---------- TAB 3: USERS & ROLES ----------

        function viewUsers() {

            const users = usersList();

            const rows = users.map(function (user) {

                const scopeText =
                    user.role === "Parent / Student"

                        ? "Child: " +
                            (user.childName || "Not linked") +
                            " · Class " +
                            (user.childClass || "—")

                        : user.role === "Teacher"

                            ? "Classes: " +
                                (
                                    (user.assignedClasses || []).join(", ") ||
                                    "Not assigned"
                                )

                            : "General access";

                return `

                    <tr>

                        <td>
                            <strong>${esc(user.name)}</strong>
                        </td>

                        <td>
                            ${esc(user.username)}
                            ${user.password || isCloud()
                                ? ""
                                : `<span class="status-badge new" title="Edit this user to set a password">No password</span>`}
                        </td>

                        <td>${esc(user.phone || "—")}</td>

                        <td>${esc(user.role)}</td>

                        <td>${esc(scopeText)}</td>

                        <td class="text-end text-nowrap">

                            ${
                                canEditUser(user)
                                    ? `
                                        <button
                                            class="icon-btn"
                                            type="button"
                                            data-user-edit="${Number(user.id)}"
                                            title="Edit"
                                            aria-label="Edit user ${esc(user.name)}"
                                        >
                                            <i class="bi bi-pencil-square" aria-hidden="true"></i>
                                        </button>

                                        ${user.role === "Owner / Principal" ? "" : `
                                        <button
                                            class="icon-btn"
                                            type="button"
                                            data-user-delete="${Number(user.id)}"
                                            title="Delete"
                                            aria-label="Delete user ${esc(user.name)}"
                                        >
                                            <i class="bi bi-trash" aria-hidden="true"></i>
                                        </button>`}

                                    `

                                    : "Read only"
                            }

                        </td>

                    </tr>

                `;

            }).join("");

            body.innerHTML = `

                <div class="page-toolbar">

                    <span class="role-scope-note">
                        Parent users are linked to one child.
                        Teacher class access is synced from Teacher Assignments.
                    </span>

                    ${
                        isAdministrator()
                            ? `
                                <button class="primary-btn" id="addUserBtn">
                                    <i class="bi bi-plus-lg"></i>
                                    Add User
                                </button>
                            `
                            : ""
                    }

                </div>

                <div class="content-card table-card">

                    <div class="card-heading">
                        <div>
                            <h5>Users & Roles</h5>
                            <p>${users.length} accounts</p>
                        </div>
                    </div>

                    <div class="table-responsive">

                        <table class="table align-middle data-table">

                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Username</th>
                                    <th>Phone</th>
                                    <th>Role</th>
                                    <th>Data Scope</th>
                                    <th class="text-end">Actions</th>
                                </tr>
                            </thead>

                            <tbody>

                                ${
                                    rows ||
                                    `
                                        <tr>
                                            <td colspan="6" class="empty-state">
                                                No user accounts found.
                                            </td>
                                        </tr>
                                    `
                                }

                            </tbody>

                        </table>

                    </div>

                </div>

            `;

            const add =
                document.getElementById("addUserBtn");

            if (add) {

                add.addEventListener("click", function () {

                    window.__openSettingsUserModal(null);

                });

            }

            body.querySelectorAll("[data-user-edit]")
                .forEach(button => {

                    button.addEventListener("click", function () {

                        const user = usersList().find(
                            item =>
                                Number(item.id) ===
                                Number(button.dataset.userEdit)
                        );

                        if (user) {
                            window.__openSettingsUserModal(user);
                        }

                    });

                });

            body.querySelectorAll("[data-user-delete]")
                .forEach(button => {

                    button.addEventListener("click", function () {

                        if (!isAdministrator() || !window.UserStore) return;

                        const id = Number(button.dataset.userDelete);

                        const user = usersList().find(
                            item => Number(item.id) === id
                        );

                        if (!user) return;

                        const currentId =
                            Number(window.AppConfig.currentUserId);

                        const adminCount = usersList().filter(
                            item => item.role === "Administrator"
                        ).length;

                        if (
                            id === currentId ||
                            (
                                user.role === "Administrator" &&
                                adminCount <= 1 &&
                                !isOwner()
                            )
                        ) {

                            noticeBox.innerHTML = noticeHTML(
                                "Cannot delete account",
                                "The active account and the last Administrator account are protected."
                            );

                            return;
                        }

                        if (!confirm("Delete user " + user.name + "?")) {
                            return;
                        }

                        if (window.AICF && window.AICF.enabled) {
                            window.AICF.invoke("manage-account", {
                                action: "remove",
                                profile_id: user.uuid
                            })
                                .then(() => window.AICF.refreshProfiles())
                                .then(() => {
                                    teacherAssignments = teacherAssignments.filter(
                                        row => Number(row.teacherId) !== id
                                    );
                                    persistAssignments();
                                    viewUsers();
                                })
                                .catch(error => {
                                    noticeBox.innerHTML = noticeHTML(
                                        "Could not delete account",
                                        error.message || "Please try again."
                                    );
                                });
                            return;
                        }

                        window.UserStore.remove(id);

                        teacherAssignments =
                            teacherAssignments.filter(
                                row =>
                                    Number(row.teacherId) !== id
                            );

                        persistAssignments();

                        window.logAudit(
                            "Users",
                            user.name + " account deleted"
                        );

                        viewUsers();

                    });

                });

        }

        // ---------- TAB 4: TEACHER ASSIGNMENTS ----------

        function viewAssignments() {

            migrateLegacyTeacherClasses();

            const rows =
                window.TeacherAssignmentStore.list();

            const canManage = isAdministrator();

            body.innerHTML = `

                <div class="page-toolbar">

                    <div>
                        <h5 class="mb-1">
                            Teacher Class & Subject Assignments
                        </h5>
                        <p class="sub-text mb-0">
                            Assignments are shared with role filtering
                            and the complaint form.
                        </p>
                    </div>

                    ${
                        canManage
                            ? `
                                <button
                                    class="primary-btn"
                                    id="addTeacherAssignment"
                                >
                                    <i class="bi bi-plus-lg"></i>
                                    Add Assignment
                                </button>
                            `
                            : ""
                    }

                </div>

                <div class="content-card table-card">

                    <div class="table-responsive">

                        <table class="table align-middle data-table">

                            <thead>

                                <tr>
                                    <th>Teacher</th>
                                    <th>Class</th>
                                    <th>Subject</th>
                                    <th>Class Teacher</th>
                                    <th class="text-end">Actions</th>
                                </tr>

                            </thead>

                            <tbody>

                                ${
                                    rows.length

                                        ? rows.map(row => `

                                            <tr>

                                                <td>
                                                    <strong>
                                                        ${esc(row.teacherName)}
                                                    </strong>
                                                </td>

                                                <td>
                                                    ${esc(classOptionLabel(row.className))}
                                                </td>

                                                <td>${esc(row.subject)}</td>

                                                <td>

                                                    <span class="status-badge ${
                                                        row.classTeacher ? "paid" : ""
                                                    }">

                                                        ${row.classTeacher ? "Yes" : "No"}

                                                    </span>

                                                </td>

                                                <td class="text-end text-nowrap">

                                                    ${
                                                        canManage
                                                            ? `

                                                                <button
                                                                    type="button"
                                                                    class="icon-btn"
                                                                    data-assignment-edit="${row.id}"
                                                                    title="Edit"
                                                                    aria-label="Edit assignment for ${esc(row.teacherName)}"
                                                                >
                                                                    <i class="bi bi-pencil-square" aria-hidden="true"></i>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    class="icon-btn"
                                                                    data-assignment-delete="${row.id}"
                                                                    title="Delete"
                                                                    aria-label="Delete assignment for ${esc(row.teacherName)}"
                                                                >
                                                                    <i class="bi bi-trash" aria-hidden="true"></i>
                                                                </button>

                                                            `
                                                            : "Read only"
                                                    }

                                                </td>

                                            </tr>

                                        `).join("")

                                        : `
                                            <tr>
                                                <td colspan="5" class="empty-state">
                                                    No teacher assignments yet.
                                                </td>
                                            </tr>
                                        `
                                }

                            </tbody>

                        </table>

                    </div>

                </div>

            `;

            const add =
                document.getElementById("addTeacherAssignment");

            if (add) {

                add.addEventListener("click", function () {

                    openAssignmentModal(null);

                });

            }

            body.querySelectorAll("[data-assignment-edit]")
                .forEach(button => {

                    button.addEventListener("click", function () {

                        const record =
                            window.TeacherAssignmentStore.list().find(
                                row =>
                                    Number(row.id) ===
                                    Number(button.dataset.assignmentEdit)
                            );

                        if (record) {
                            openAssignmentModal(record);
                        }

                    });

                });

            body.querySelectorAll("[data-assignment-delete]")
                .forEach(button => {

                    button.addEventListener("click", function () {

                        if (!isAdministrator()) return;

                        const id =
                            Number(button.dataset.assignmentDelete);

                        const row =
                            window.TeacherAssignmentStore.list().find(
                                item => Number(item.id) === id
                            );

                        if (
                            !row ||
                            !confirm("Remove this teacher assignment?")
                        ) {
                            return;
                        }

                        window.TeacherAssignmentStore.remove(id);

                        window.logAudit(
                            "Teacher Assignments",
                            row.teacherName +
                            " removed from Class " +
                            row.className +
                            " — " +
                            row.subject
                        );

                        viewAssignments();

                    });

                });

        }

        // ---------- TAB 5: WHATSAPP ALERTS ----------

        function viewWhatsapp() {

            const bridge = window.N8NBridge;

            if (!bridge) {
                body.innerHTML = `
                    <div class="content-card">
                        <h5>WhatsApp Alerts</h5>
                        <p class="text-danger">The WhatsApp service is currently unavailable. Refresh the page or contact the administrator.</p>
                    </div>
                `;
                return;
            }

            const cfg = bridge.getConfig();
            const log = bridge.getLog().slice(0, 20);
            const canEdit = isAdministrator();

            const statusColor = {
                sent: "#16a34a",
                failed: "#dc2626",
                pending: "#d97706",
                skipped: "#6b7280"
            };

            const eventLabels = {
                absent_student: "Attendance alert",
                fee_reminder: "Fee reminder",
                homework_assigned: "Homework notification",
                fine_issued: "Fine notification",
                complaint_update: "Complaint update",
                test_message: "Test message"
            };

            body.innerHTML = `
                <div class="content-card">
                    <div class="card-heading">
                        <div>
                            <h5>WhatsApp Integration</h5>
                            <p>Manage automated attendance, fee, homework, fine and complaint notifications.</p>
                        </div>
                    </div>

                    <div class="row g-3">

                        <div class="col-12">
                            <div class="form-check form-switch">
                                <input
                                    class="form-check-input"
                                    type="checkbox"
                                    id="waEnabled"
                                    ${cfg.enabled ? "checked" : ""}
                                    ${canEdit ? "" : "disabled"}
                                >
                                <label class="form-check-label" for="waEnabled">
                                    Enable WhatsApp alerts
                                </label>
                            </div>
                        </div>

                        <div class="col-12">
                            <div class="wa-server-note">
                                <i class="bi bi-shield-lock" aria-hidden="true"></i>
                                <div>
                                    <strong>${window.AICF && window.AICF.enabled ? "Connected through the secure school server" : "Available after connecting Supabase"}</strong>
                                    <p>
                                        Alerts are sent by the AI Campus Flow server (Supabase Edge Function
                                        <code>school-events</code>) to the WhatsApp automation. The connection
                                        address and secret are stored on the server only, never in this app.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div class="col-md-6">
                            <label class="form-label" for="waTimeout">
                                Response timeout (seconds)
                            </label>
                            <input
                                type="number"
                                min="5"
                                max="60"
                                class="form-control"
                                id="waTimeout"
                                value="${Math.round((Number(cfg.timeoutMs) || 15000) / 1000)}"
                                ${canEdit ? "" : "disabled"}
                            >
                        </div>

                    </div>

                    ${
                        canEdit
                            ? `
                                <button class="primary-btn mt-3" id="waSave">
                                    <i class="bi bi-check-lg"></i>
                                    Save Settings
                                </button>
                            `
                            : `
                                <p class="sub-text mt-3">
                                    Only an Administrator can change these settings.
                                </p>
                            `
                    }
                </div>

                ${
                    canEdit
                        ? `
                            <div class="content-card mt-3">
                                <div class="card-heading">
                                    <div>
                                        <h5>Send a Test Message</h5>
                                        <p>Send a test notification to verify the connection.</p>
                                    </div>
                                </div>

                                <div class="row g-3 align-items-end">
                                    <div class="col-md-6">
                                        <label class="form-label" for="waTestPhone">
                                            Test phone number
                                        </label>
                                        <input
                                            class="form-control"
                                            id="waTestPhone"
                                            placeholder="03XX-XXXXXXX"
                                            inputmode="tel"
                                        >
                                    </div>

                                    <div class="col-md-6">
                                        <button class="primary-btn" id="waTest">
                                            <i class="bi bi-send"></i>
                                            Send Test Message
                                        </button>
                                    </div>
                                </div>
                            </div>
                        `
                        : ""
                }

                <div class="content-card table-card mt-3">
                    <div class="card-heading">
                        <div>
                            <h5>Notification Activity</h5>
                            <p>Most recent ${log.length} notification requests.</p>
                        </div>

                        ${
                            canEdit && log.length
                                ? `
                                    <button
                                        type="button"
                                        class="icon-btn"
                                        id="waClearLog"
                                        title="Clear notification history"
                                        aria-label="Clear notification history"
                                    >
                                        <i class="bi bi-trash"></i>
                                    </button>
                                `
                                : ""
                        }
                    </div>

                    <div class="table-responsive">
                        <table class="table align-middle data-table">
                            <thead>
                                <tr>
                                    <th>Time</th>
                                    <th>Notification</th>
                                    <th>Student</th>
                                    <th>Phone</th>
                                    <th>Status</th>
                                    <th class="text-end">Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                ${
                                    log.length
                                        ? log.map(row => `
                                            <tr>
                                                <td>${esc(formatTime(row.time))}</td>

                                                <td>
                                                    ${esc(eventLabels[row.payload && row.payload.event_type] || "WhatsApp notification")}
                                                </td>

                                                <td>
                                                    ${esc(row.payload && row.payload.student_name || "—")}
                                                </td>

                                                <td>
                                                    ${esc(row.payload && row.payload.parent_phone || "—")}
                                                </td>

                                                <td>
                                                    <strong style="color:${statusColor[row.status] || "#6b7280"}">
                                                        ${
                                                            row.status === "sent"
                                                                ? "Sent"
                                                                : row.status === "failed"
                                                                    ? "Failed"
                                                                    : esc(row.status)
                                                        }
                                                    </strong>

                                                    <div class="sub-text">
                                                        ${
                                                            row.status === "sent"
                                                                ? "WhatsApp alert sent successfully."
                                                                : row.status === "failed"
                                                                    ? "Message could not be processed. Please verify the contact number and retry."
                                                                    : "Notification is being processed."
                                                        }
                                                    </div>
                                                </td>

                                                <td class="text-end">
                                                    ${
                                                        row.status === "failed" && canEdit
                                                            ? `
                                                                <button
                                                                    type="button"
                                                                    class="icon-btn"
                                                                    data-wa-retry="${esc(row.id)}"
                                                                    title="Retry notification"
                                                                    aria-label="Retry notification"
                                                                >
                                                                    <i class="bi bi-arrow-repeat"></i>
                                                                </button>
                                                            `
                                                            : ""
                                                    }
                                                </td>
                                            </tr>
                                        `).join("")
                                        : `
                                            <tr>
                                                <td colspan="6" class="empty-state">
                                                    No notification activity has been recorded.
                                                </td>
                                            </tr>
                                        `
                                }
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            // ---------- Save Notification Settings ----------

            const saveBtn = document.getElementById("waSave");

            if (saveBtn) {
                saveBtn.addEventListener("click", function () {

                    if (!isAdministrator()) return;

                    const ok = bridge.setConfig({
                        enabled:
                            document.getElementById("waEnabled").checked,

                        timeoutMs:
                            Math.min(
                                60,
                                Math.max(
                                    5,
                                    Number(
                                        document.getElementById("waTimeout").value
                                    ) || 15
                                )
                            ) * 1000
                    });

                    window.logAudit(
                        "Settings",
                        "WhatsApp integration settings updated"
                    );

                    noticeBox.innerHTML = ok
                        ? noticeHTML(
                            "Settings saved",
                            "WhatsApp integration settings have been saved."
                        )
                        : noticeHTML(
                            "Unable to save settings",
                            "Browser storage is unavailable or full."
                        );

                });
            }

            // ---------- Test Notification ----------

            const testBtn = document.getElementById("waTest");

            if (testBtn) {
                testBtn.addEventListener("click", async function () {

                    testBtn.disabled = true;

                    await bridge.send(bridge.EVENTS.TEST, {
                        student_name: "Test Student",
                        parent_phone:
                            document.getElementById("waTestPhone").value,
                        class_name: "5-A",
                        details:
                            "This is a test notification from AI Campus Flow."
                    });

                    viewWhatsapp();
                });
            }

            // ---------- Retry Failed Notification ----------

            body.querySelectorAll("[data-wa-retry]")
                .forEach(button => {

                    button.addEventListener("click", async function () {

                        button.disabled = true;

                        await bridge.retry(button.dataset.waRetry);

                        viewWhatsapp();
                    });

                });

            // ---------- Clear Notification History ----------

            const clearBtn =
                document.getElementById("waClearLog");

            if (clearBtn) {
                clearBtn.addEventListener("click", function () {

                    if (!confirm("Clear notification history?")) return;

                    bridge.clearLog();

                    viewWhatsapp();
                });
            }
        }

        // ---------- TAB 6: REMINDER RULES ----------

        function viewReminders() {

            const rules = window.ReminderRules;

            body.innerHTML = `

                <div class="content-card">

                    <div class="card-heading">
                        <div>
                            <h5>Fee Reminder Rules</h5>
                            <p>
                                Reminder schedule and message templates used by Fees.
                            </p>
                        </div>
                    </div>

                    ${rules.map(rule => `

                        <div class="st-rule">

                            <div class="st-rule-head">

                                <div>

                                    <strong>${esc(rule.label)}</strong>

                                    <div class="sub-text">

                                        Monthly day

                                        <select
                                            class="st-day"
                                            data-rule-day="${rule.id}"
                                            aria-label="Day of the month for ${esc(rule.label)}"
                                        >
                                            <option value="last" ${rule.day === "last" ? "selected" : ""}>
                                                Last day of month
                                            </option>
                                            ${Array.from({ length: 31 }, (_, i) => i + 1).map(d => `
                                                <option value="${d}" ${Number(rule.day) === d ? "selected" : ""}>${d}</option>
                                            `).join("")}
                                        </select>

                                        <span class="st-day-note">
                                            This month: ${window.PKTime.resolveMonthDay(rule.day)} ${esc(window.PKTime.monthLabel())}
                                        </span>

                                    </div>

                                </div>

                                <div class="form-check form-switch">

                                    <input
                                        class="form-check-input"
                                        type="checkbox"
                                        data-rule-enabled="${rule.id}"
                                        ${rule.enabled ? "checked" : ""}
                                    >

                                </div>

                            </div>

                            <div class="form-check form-switch st-only-unpaid">

                                <input
                                    class="form-check-input"
                                    type="checkbox"
                                    data-rule-unpaid="${rule.id}"
                                    ${rule.onlyUnpaid ? "checked" : ""}
                                >

                                <label class="form-check-label">
                                    Pending / unpaid students only
                                </label>

                            </div>

                            <textarea
                                class="form-control st-msg"
                                rows="2"
                                data-rule-message="${rule.id}"
                            >${esc(rule.msg)}</textarea>

                        </div>

                    `).join("")}

                    ${
                        isAdministrator()
                            ? `
                                <button
                                    class="primary-btn mt-3"
                                    id="saveReminderRules"
                                >
                                    <i class="bi bi-save"></i>
                                    Save Reminder Rules
                                </button>
                            `
                            : ""
                    }

                </div>

            `;

            const saveButton =
                document.getElementById("saveReminderRules");

            if (!saveButton) return;

            saveButton.addEventListener("click", function () {

                rules.forEach(rule => {

                    const picked = body.querySelector(
                        `[data-rule-day="${rule.id}"]`
                    ).value;

                    rule.day = picked === "last"
                        ? "last"
                        : Math.min(31, Math.max(1, Number(picked) || 1));

                    rule.enabled = body.querySelector(
                        `[data-rule-enabled="${rule.id}"]`
                    ).checked;

                    rule.onlyUnpaid = body.querySelector(
                        `[data-rule-unpaid="${rule.id}"]`
                    ).checked;

                    rule.msg = body.querySelector(
                        `[data-rule-message="${rule.id}"]`
                    ).value.trim();

                });

                window.saveReminderRules();

                window.logAudit(
                    "Settings",
                    "Fee reminder rules updated"
                );

                noticeBox.innerHTML = noticeHTML(
                    "Reminder rules saved",
                    "The Fees page will use the updated rules and message templates."
                );

                viewReminders();

            });

        }

        // ---------- TAB 7: AUDIT LOG ----------

        function viewAudit() {

            const modules = Array.from(
                new Set(
                    window.AuditLog.map(entry => entry.module)
                )
            );

            body.innerHTML = `

                <div class="page-toolbar">

                    <label class="visually-hidden" for="auditFilter">
                        Filter audit records by module
                    </label>

                    <select
                        class="form-select filter-select"
                        id="auditFilter"
                        aria-label="Filter audit records by module"
                    >

                        <option value="">
                            All Modules
                        </option>

                        ${modules.map(module => `

                            <option value="${esc(module)}">
                                ${esc(module)}
                            </option>

                        `).join("")}

                    </select>

                </div>

                <div class="content-card table-card">

                    <div class="card-heading">
                        <div>
                            <h5>Audit Log</h5>
                            <p id="auditCount"></p>
                        </div>
                    </div>

                    <div class="table-responsive">

                        <table class="table align-middle data-table">

                            <thead>
                                <tr>
                                    <th>Time</th>
                                    <th>User</th>
                                    <th>Module</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody id="auditRows"></tbody>

                        </table>

                    </div>

                </div>

            `;

            function draw() {

                const selected =
                    document.getElementById("auditFilter").value;

                const entries = window.AuditLog.filter(
                    entry =>
                        !selected ||
                        entry.module === selected
                );

                document.getElementById("auditCount")
                    .textContent = entries.length + " entries";

                document.getElementById("auditRows")
                    .innerHTML = entries.length

                    ? entries.map(entry => `

                        <tr>

                            <td>
                                ${esc(formatTime(entry.time))}
                            </td>

                            <td>
                                ${esc(entry.by)}
                            </td>

                            <td>
                                ${esc(entry.module)}
                            </td>

                            <td>
                                ${esc(entry.action)}
                            </td>

                        </tr>

                    `).join("")

                    : `

                        <tr>
                            <td colspan="4" class="empty-state">
                                No audit entries found.
                            </td>
                        </tr>

                    `;

            }

            document.getElementById("auditFilter")
                .addEventListener("change", draw);

            draw();

        }

        // ---------- Tab Views ----------

        const views = {

            info: viewInfo,

            package: viewPackage,

            users: viewUsers,

            assignments: viewAssignments,

            whatsapp: viewWhatsapp,

            reminders: viewReminders,

            audit: viewAudit

        };

        // ---------- Render ----------

        function render() {

            noticeBox.innerHTML = "";

            if (!views[activeTab] || !canSeeTab(activeTab)) {
                activeTab = "info";
            }

            views[activeTab]();

        }

        window.__settingsRender = render;

        // ---------- Tab Navigation ----------

        document.querySelectorAll(".tab-btn[data-tab]")
            .forEach(button => {

                button.addEventListener("click", function () {

                    const tab = button.dataset.tab;

                    if (!views[tab]) return;

                    if (!canSeeTab(tab)) return;

                    activeTab = tab;

                    document.querySelectorAll(".tab-btn[data-tab]")
                        .forEach(item => {

                            item.classList.toggle(
                                "active",
                                item === button
                            );

                        });

                    noticeBox.innerHTML = "";

                    views[activeTab]();

                });

            });

        render();

    }

    // ---------- Wire Sidebar Settings Link ----------

    function wireSettingsLink() {
        document.querySelectorAll('[data-page="settings"]').forEach(function (el) {
            if (el.dataset.settingsWired) return;

            el.dataset.settingsWired = "1";

            el.addEventListener("click", function (e) {
                e.preventDefault();

                if (typeof window.loadPage === "function") {
                    window.loadPage("settings");
                }
            });
        });
    }

    // Re-run after DOM ready and expose a helper for dynamically rebuilt sidebars.
    window.__wireSettingsLink = wireSettingsLink;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", wireSettingsLink, { once: true });
    } else {
        wireSettingsLink();
    }

    // ---------- Register Page ----------

    window.Pages.settings = {
        html: html,
        init: init
    };

})();