/* ==========================================================
   AI CAMPUS FLOW — LOGIN ACCOUNTS
   Usernames and passwords for teachers and students.

   - Administrator / Principal: create, reset, set and remove
     logins for teachers AND students.
   - Teacher: the same for students of their own classes only.
     Teacher logins are managed only by the Administrator.
   - A new password is shown once on a credentials card with
     Copy and WhatsApp buttons, so it can be forwarded.
   - Every password box in the app gets a show/hide eye button.

   Works on the local UserStore (auth.js) for now; Step 2 moves
   the same actions to Supabase Auth.
   ========================================================== */
(function (window, document) {
    "use strict";

    const ADMIN_ROLES = ["Owner / Principal", "Administrator"];
    const STUDENT_ROLE = "Parent / Student";
    const TEACHER_ROLE = "Teacher";
    const MIN_PASSWORD = 8;

    // Cloud mode: logins are real Supabase Auth users, created and
    // changed by the "manage-account" Edge Function.
    function cloud() {
        return !!(window.AICF && window.AICF.enabled);
    }

    // ---------------- helpers ----------------

    function esc(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function users() {
        return window.UserStore ? window.UserStore.list() : [];
    }

    function saveUsers() {
        if (window.UserStore && typeof window.UserStore.save === "function") {
            window.UserStore.save();
        }
    }

    function role() {
        return window.RoleScope ? window.RoleScope.getRole() : "";
    }

    function currentUser() {
        return window.RoleScope ? window.RoleScope.getUser() : null;
    }

    function isAdmin() {
        return ADMIN_ROLES.includes(role());
    }

    function audit(action) {
        if (typeof window.logAudit === "function") {
            window.logAudit("Users", action);
        }
    }

    function normClass(value) {
        return String(value == null ? "" : value)
            .trim()
            .toLowerCase()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    function randomInt(max) {
        const buf = new Uint32Array(1);
        (window.crypto || window.msCrypto).getRandomValues(buf);
        return buf[0] % max;
    }

    // ---------------- usernames & passwords ----------------

    const TITLES = ["sir", "miss", "mr", "mrs", "ms", "madam", "dr", "prof", "mian", "syed", "hafiz"];

    function usernameTaken(name, exceptId) {
        const n = String(name).toLowerCase();
        return users().some(u =>
            String(u.username || "").toLowerCase() === n &&
            Number(u.id) !== Number(exceptId)
        );
    }

    // "Miss Aiman Khan" -> "aiman.khan" (then aiman.khan2, aiman.khan3 ...)
    function generateUsername(fullName, fallback) {
        const words = String(fullName || "")
            .toLowerCase()
            .normalize("NFKD")
            .replace(/[^a-z\s]/g, " ")
            .split(/\s+/)
            .filter(w => w && !TITLES.includes(w));

        let base = words.length >= 2
            ? words[0] + "." + words[words.length - 1]
            : (words[0] || fallback || "user");

        base = base.slice(0, 24);

        let candidate = base;
        let n = 2;
        while (usernameTaken(candidate)) {
            candidate = base + n;
            n++;
        }
        return candidate;
    }

    // Easy to read out on the phone: "Kmtz-4827" (no 0/O, 1/l/I).
    function generatePassword() {
        const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const lower = "abcdefghijkmnpqrstuvwxyz";
        const digits = "23456789";
        let out = upper[randomInt(upper.length)];
        for (let i = 0; i < 3; i++) out += lower[randomInt(lower.length)];
        out += "-";
        for (let i = 0; i < 4; i++) out += digits[randomInt(digits.length)];
        return out;
    }

    // ---------------- linking records to logins ----------------

    function findStudentLogin(student) {
        if (!student) return null;
        return users().find(u =>
            u.role === STUDENT_ROLE &&
            u.childId != null &&
            Number(u.childId) === Number(student.id)
        ) || null;
    }

    function simpleName(name) {
        return String(name || "")
            .toLowerCase()
            .replace(/[^a-z\s]/g, " ")
            .split(/\s+/)
            .filter(Boolean)
            .join(" ");
    }

    // A directory teacher is linked by teacher.userId, or (for older
    // data) by a Teacher account whose name starts the same way.
    function findTeacherLogin(teacher) {
        if (!teacher) return null;
        const list = users().filter(u => u.role === TEACHER_ROLE);

        if (teacher.userId != null) {
            const byId = list.find(u => Number(u.id) === Number(teacher.userId));
            if (byId) return byId;
        }

        const linked = list.find(u =>
            u.teacherRecordId != null &&
            String(u.teacherRecordId) === String(teacher.id)
        );
        if (linked) return linked;

        const tName = simpleName(teacher.name);
        if (!tName) return null;
        return list.find(u => {
            const uName = simpleName(u.name);
            return uName && uName.split(" ").length >= 2 &&
                (tName === uName || tName.indexOf(uName + " ") === 0);
        }) || null;
    }

    // ---------------- permissions ----------------

    // A teacher manages logins of students in their Class Teacher
    // classes: the roster they can see on the Students page.
    function teacherClasses() {
        return window.RoleScope && typeof window.RoleScope.getClassTeacherClasses === "function"
            ? window.RoleScope.getClassTeacherClasses().map(normClass)
            : [];
    }

    function canManageTeacherLogins() {
        return isAdmin();
    }

    function canManageStudentLogin(student) {
        if (!student) return false;
        if (isAdmin()) return true;
        return role() === TEACHER_ROLE &&
            teacherClasses().includes(normClass(student.cls));
    }

    // ---------------- account actions ----------------

    function addUser(data) {
        return window.UserStore.add(data);
    }

    function localCreateTeacherLogin(teacher) {
        if (!canManageTeacherLogins()) return { ok: false, message: "Only the Administrator can create teacher logins." };
        const existing = findTeacherLogin(teacher);
        if (existing) return { ok: false, message: "This teacher already has a login." };

        const password = generatePassword();
        const classes = String(teacher.classes || "")
            .split(/[,،;]+/)
            .map(normClass)
            .filter(Boolean);

        const user = addUser({
            name: teacher.name,
            username: generateUsername(teacher.name, "teacher"),
            password: password,
            phone: teacher.phone || "",
            role: TEACHER_ROLE,
            assignedClasses: Array.from(new Set(classes)),
            teacherRecordId: teacher.id
        });

        addTeacherAssignments(user, teacher, classes);

        teacher.userId = user.id;
        audit("Created login for teacher " + teacher.name + " (" + user.username + ")");
        return { ok: true, user: user, password: password };
    }

    function teacherClassList(teacher) {
        return Array.from(new Set(String(teacher.classes || "")
            .split(/[,،;]+/)
            .map(normClass)
            .filter(Boolean)));
    }

    function addTeacherAssignments(user, teacher, classes) {
        // Class access for teachers comes from the shared assignment store.
        const store = window.TeacherAssignmentStore;
        if (store && typeof store.add === "function") {
            // The teacher becomes Class Teacher of each listed class that
            // has none yet (so they can add and manage its students);
            // otherwise they are added as a subject teacher. The
            // Administrator can change this in Settings → Teacher Assignments.
            Array.from(new Set(classes)).forEach(cls => {
                const row = {
                    teacherId: user.id,
                    teacherName: user.name,
                    className: cls,
                    subject: teacher.subject || "General Science",
                    classTeacher: true
                };
                try {
                    const res = store.add(row);
                    if (!res || !res.ok) {
                        row.classTeacher = false;
                        store.add(row);
                    }
                } catch (error) {}
            });
        }
    }

    function localCreateStudentLogin(student) {
        if (!canManageStudentLogin(student)) return { ok: false, message: "You can manage logins only for students of your own classes." };
        if (findStudentLogin(student)) return { ok: false, message: "This student already has a login." };

        const password = generatePassword();
        const user = addUser({
            name: student.father ? student.father + " (" + student.name + ")" : student.name,
            username: generateUsername(student.name, "student"),
            password: password,
            phone: student.phone || "",
            role: STUDENT_ROLE,
            childId: student.id,
            childName: student.name,
            childClass: String(student.cls || "")
        });

        audit("Created login for student " + student.name + " (" + user.username + ")");
        return { ok: true, user: user, password: password };
    }

    function localSetPassword(user, password, label) {
        user.password = password;
        user.passwordUpdatedAt = new Date().toISOString();
        saveUsers();
        audit("Password changed for " + (label || user.name) + " (" + user.username + ")");
    }

    function localRemoveLogin(user, label) {
        window.UserStore.remove(user.id);
        audit("Login removed for " + (label || user.name) + " (" + user.username + ")");
    }

    // ---------------- actions (Promise in both modes) ----------------

    function findCloudUser(profile) {
        return users().find(u => profile && u.uuid === profile.id) || null;
    }

    async function createTeacherLogin(teacher) {
        if (!cloud()) return localCreateTeacherLogin(teacher);
        if (!canManageTeacherLogins()) return { ok: false, message: "Only the Administrator can create teacher logins." };
        if (findTeacherLogin(teacher)) return { ok: false, message: "This teacher already has a login." };
        try {
            const res = await window.AICF.invoke("manage-account", {
                action: "create",
                role: TEACHER_ROLE,
                full_name: teacher.name,
                phone: teacher.phone || "",
                teacher_record_id: String(teacher.id)
            });
            await window.AICF.refreshProfiles();
            const user = findCloudUser(res.profile);
            if (!user) return { ok: false, message: "The login was created but could not be loaded. Refresh the page." };
            addTeacherAssignments(user, teacher, teacherClassList(teacher));
            teacher.userId = user.id;
            return { ok: true, user: user, password: res.password };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async function createStudentLogin(student) {
        if (!cloud()) return localCreateStudentLogin(student);
        if (!canManageStudentLogin(student)) return { ok: false, message: "You can manage logins only for students of your own classes." };
        if (findStudentLogin(student)) return { ok: false, message: "This student already has a login." };
        try {
            const res = await window.AICF.invoke("manage-account", {
                action: "create",
                role: STUDENT_ROLE,
                full_name: student.father ? student.father + " (" + student.name + ")" : student.name,
                username: generateUsername(student.name, "student"),
                phone: student.phone || "",
                child_local_id: String(student.id),
                child_name: student.name,
                child_class: String(student.cls || "")
            });
            await window.AICF.refreshProfiles();
            const user = findCloudUser(res.profile);
            if (!user) return { ok: false, message: "The login was created but could not be loaded. Refresh the page." };
            return { ok: true, user: user, password: res.password };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    // password empty → a new one is generated. Resolves to the password.
    async function changePassword(user, password, label) {
        const pw = password || generatePassword();
        if (!cloud()) {
            localSetPassword(user, pw, label);
            return pw;
        }
        const res = await window.AICF.invoke("manage-account", {
            action: "set_password",
            profile_id: user.uuid,
            password: password || undefined
        });
        return res.password;
    }

    async function removeLogin(user, label) {
        if (!cloud()) return localRemoveLogin(user, label);
        await window.AICF.invoke("manage-account", { action: "remove", profile_id: user.uuid });
        await window.AICF.refreshProfiles();
    }

    // ---------------- modal shell ----------------

    let modalEl = null;
    let modal = null;

    function ensureModal() {
        if (modalEl) return;
        document.body.insertAdjacentHTML("beforeend", `
            <div class="modal fade" id="accountModal" tabindex="-1" aria-hidden="true" aria-labelledby="accountModalTitle">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title" id="accountModalTitle">Login access</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body" id="accountModalBody"></div>
                    </div>
                </div>
            </div>`);
        modalEl = document.getElementById("accountModal");
        modal = window.bootstrap ? new window.bootstrap.Modal(modalEl) : null;
        modalEl.addEventListener("hidden.bs.modal", function () {
            document.getElementById("accountModalBody").innerHTML = "";
            if (typeof afterClose === "function") {
                const fn = afterClose;
                afterClose = null;
                fn();
            }
        });
    }

    let afterClose = null;

    function openModal(title, html) {
        ensureModal();
        document.getElementById("accountModalTitle").textContent = title;
        document.getElementById("accountModalBody").innerHTML = html;
        if (modal && !modalEl.classList.contains("show")) modal.show();
        return document.getElementById("accountModalBody");
    }

    // ---------------- credentials card ----------------

    function portalUrl() {
        return window.location.origin + window.location.pathname;
    }

    function waNumber(phone) {
        let d = String(phone || "").replace(/\D/g, "");
        if (d.startsWith("0") && d.length === 11) d = "92" + d.slice(1);
        return d.length >= 10 ? d : "";
    }

    function credentialsText(info) {
        return [
            "Assalam o Alaikum " + info.person + ",",
            "",
            "AI Campus Flow login (" + info.roleLabel + "):",
            "Portal: " + portalUrl(),
            "Username: " + info.username,
            "Password: " + info.password,
            "",
            "Please keep this private. If you forget it, ask " + info.resetBy + " for a new password."
        ].join("\n");
    }

    function showCredentials(info) {
        const text = credentialsText(info);
        const phone = waNumber(info.phone);
        const waHref = "https://wa.me/" + (phone || "") + "?text=" + encodeURIComponent(text);

        const body = openModal("Login details", `
            <div class="cred-card">
                <div class="cred-head">
                    <i class="bi bi-person-badge" aria-hidden="true"></i>
                    <div>
                        <strong>${esc(info.person)}</strong>
                        <span>${esc(info.roleLabel)}</span>
                    </div>
                </div>
                <dl class="cred-list">
                    <div><dt>Username</dt><dd><code id="credUser">${esc(info.username)}</code></dd></div>
                    <div><dt>Password</dt><dd><code id="credPass">${esc(info.password)}</code></dd></div>
                    <div><dt>Portal</dt><dd class="cred-url">${esc(portalUrl())}</dd></div>
                </dl>
                <p class="cred-note">
                    <i class="bi bi-info-circle" aria-hidden="true"></i>
                    <span>This password is shown only now. Copy it or send it on WhatsApp.
                    You can give a new password any time from <em>Login access</em>.</span>
                </p>
                <div class="cred-actions">
                    <button type="button" class="outline-btn" id="credCopy">
                        <i class="bi bi-clipboard"></i> Copy details
                    </button>
                    <a class="primary-btn cred-wa" id="credWa" href="${esc(waHref)}" target="_blank" rel="noopener">
                        <i class="bi bi-whatsapp"></i> Send on WhatsApp
                    </a>
                </div>
                ${phone ? `<p class="cred-small">WhatsApp goes to ${esc(info.phone)}.</p>` : `<p class="cred-small">No phone number saved: WhatsApp will ask you to pick a chat.</p>`}
            </div>`);

        body.querySelector("#credCopy").addEventListener("click", function () {
            const btn = this;
            const done = () => { btn.innerHTML = '<i class="bi bi-check2"></i> Copied'; };
            try {
                navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
            } catch (error) {
                fallbackCopy(text, done);
            }
        });
    }

    function fallbackCopy(text, done) {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        try { document.execCommand("copy"); done(); } catch (error) {}
        area.remove();
    }

    // ---------------- login access manager ----------------

    // kind: "teacher" | "student"; record: directory teacher or student.
    function openLoginManager(kind, record, onChange) {
        const isTeacher = kind === "teacher";
        const allowed = isTeacher ? canManageTeacherLogins() : canManageStudentLogin(record);
        if (!allowed) return;

        const roleLabel = isTeacher ? "Teacher" : "Student / Parent";
        const resetBy = isTeacher ? "the school Administrator" : "the class teacher or Administrator";
        const person = isTeacher
            ? record.name
            : (record.father ? record.father + " / " + record.name : record.name);
        const findLogin = () => isTeacher ? findTeacherLogin(record) : findStudentLogin(record);
        const changed = () => { if (typeof onChange === "function") onChange(); };

        function credentials(user, password) {
            showCredentials({
                person: person,
                roleLabel: roleLabel,
                username: user.username,
                password: password,
                phone: isTeacher ? record.phone : (record.phone || user.phone),
                resetBy: resetBy
            });
        }

        function render(message) {
            const user = findLogin();

            const body = openModal("Login access — " + record.name, user ? `
                <div class="acct-summary">
                    <div class="acct-row"><span>Role</span><strong>${esc(roleLabel)}</strong></div>
                    <div class="acct-row"><span>Username</span><strong><code>${esc(user.username)}</code></strong></div>
                    <div class="acct-row"><span>Status</span>
                        ${user.password || cloud()
                            ? '<span class="status-badge approved">Active</span>'
                            : '<span class="status-badge new">No password</span>'}
                    </div>
                </div>
                ${message ? `<div class="acct-msg">${esc(message)}</div>` : ""}
                <div class="acct-actions">
                    <button type="button" class="primary-btn" data-acct="reset">
                        <i class="bi bi-arrow-repeat"></i> Generate new password
                    </button>
                    <button type="button" class="outline-btn" data-acct="custom">
                        <i class="bi bi-key"></i> Set password myself
                    </button>
                </div>
                <form class="acct-custom" id="acctCustom" hidden novalidate>
                    <label class="form-label" for="acctNewPass">New password</label>
                    <input type="password" class="form-control" id="acctNewPass" minlength="${MIN_PASSWORD}" autocomplete="new-password">
                    <small class="auth-field-note">At least ${MIN_PASSWORD} characters.</small>
                    <div class="acct-error" id="acctErr" role="alert" hidden></div>
                    <button type="submit" class="primary-btn"><i class="bi bi-check2"></i> Save password</button>
                </form>
                <div class="acct-danger">
                    <button type="button" class="acct-remove" data-acct="remove">
                        <i class="bi bi-person-x"></i> Remove login
                    </button>
                    <div class="acct-confirm" id="acctConfirm" hidden>
                        <span>${esc(record.name)} will not be able to sign in. ${isTeacher ? "Teacher record stays." : "Student record and marks stay."}</span>
                        <button type="button" class="acct-remove-yes" data-acct="remove-yes">Yes, remove login</button>
                        <button type="button" class="outline-btn" data-acct="remove-no">Cancel</button>
                    </div>
                </div>` : `
                <div class="acct-empty">
                    <i class="bi bi-person-lock" aria-hidden="true"></i>
                    <p><strong>${esc(record.name)}</strong> has no login yet.</p>
                    <p class="sub-text">A username and password will be created for ${esc(roleLabel.toLowerCase())} access.</p>
                </div>
                ${message ? `<div class="acct-msg">${esc(message)}</div>` : ""}
                <div class="acct-actions">
                    <button type="button" class="primary-btn" data-acct="create">
                        <i class="bi bi-person-plus"></i> Create login
                    </button>
                </div>`);

            function busy(on) {
                body.querySelectorAll("button, input").forEach(el => { el.disabled = on; });
                body.classList.toggle("acct-busy", on);
            }

            body.onclick = async function (event) {
                const btn = event.target.closest("[data-acct]");
                if (!btn || btn.disabled) return;
                const action = btn.dataset.acct;
                const current = findLogin();

                if (action === "custom") {
                    const form = body.querySelector("#acctCustom");
                    form.hidden = !form.hidden;
                    if (!form.hidden) body.querySelector("#acctNewPass").focus();
                    return;
                }
                if (action === "remove") {
                    body.querySelector("#acctConfirm").hidden = false;
                    return;
                }
                if (action === "remove-no") {
                    body.querySelector("#acctConfirm").hidden = true;
                    return;
                }

                busy(true);
                try {
                    if (action === "create") {
                        const res = isTeacher ? await createTeacherLogin(record) : await createStudentLogin(record);
                        if (!res.ok) return render(res.message);
                        if (isTeacher && typeof window.saveTeacherDirectory === "function") window.saveTeacherDirectory();
                        changed();
                        credentials(res.user, res.password);
                    } else if (action === "reset" && current) {
                        const pw = await changePassword(current, "", record.name);
                        changed();
                        credentials(current, pw);
                    } else if (action === "remove-yes" && current) {
                        await removeLogin(current, record.name);
                        if (isTeacher && record.userId != null) {
                            delete record.userId;
                            if (typeof window.saveTeacherDirectory === "function") window.saveTeacherDirectory();
                        }
                        changed();
                        render("Login removed.");
                    }
                } catch (error) {
                    render(error.message || "Something went wrong. Please try again.");
                } finally {
                    if (document.body.contains(btn)) busy(false);
                }
            };

            const custom = body.querySelector("#acctCustom");
            if (custom) {
                custom.onsubmit = async function (event) {
                    event.preventDefault();
                    const current = findLogin();
                    const pw = body.querySelector("#acctNewPass").value;
                    const err = body.querySelector("#acctErr");
                    if (pw.length < MIN_PASSWORD) {
                        err.textContent = "The password must be at least " + MIN_PASSWORD + " characters.";
                        err.hidden = false;
                        return;
                    }
                    if (!current) return render();
                    busy(true);
                    try {
                        const saved = await changePassword(current, pw, record.name);
                        changed();
                        credentials(current, saved);
                    } catch (error) {
                        err.textContent = error.message || "The password could not be saved.";
                        err.hidden = false;
                        busy(false);
                    }
                };
            }
        }

        render();
    }

    // ---------------- show / hide password on every password box ----------------

    function enhancePasswordInputs(root) {
        (root || document).querySelectorAll('input[type="password"]:not([data-pw-eye])').forEach(input => {
            input.setAttribute("data-pw-eye", "1");
            // The sign-in form already has its own eye button.
            if (input.closest(".auth-pass")) return;

            const wrap = document.createElement("span");
            wrap.className = "pw-wrap";
            input.parentNode.insertBefore(wrap, input);
            wrap.appendChild(input);

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "pw-eye";
            btn.setAttribute("aria-label", "Show password");
            btn.innerHTML = '<i class="bi bi-eye" aria-hidden="true"></i>';
            btn.addEventListener("click", function () {
                const show = input.type === "password";
                input.type = show ? "text" : "password";
                btn.innerHTML = '<i class="bi ' + (show ? "bi-eye-slash" : "bi-eye") + '" aria-hidden="true"></i>';
                btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
                input.focus();
            });
            wrap.appendChild(btn);
        });
    }

    function startObserver() {
        enhancePasswordInputs(document);
        let queued = false;
        new MutationObserver(function () {
            if (queued) return;
            queued = true;
            requestAnimationFrame(function () {
                queued = false;
                enhancePasswordInputs(document);
            });
        }).observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startObserver);
    } else {
        startObserver();
    }

    // ---------------- public API ----------------

    window.AccountManager = Object.freeze({
        generateUsername: generateUsername,
        generatePassword: generatePassword,
        findStudentLogin: findStudentLogin,
        findTeacherLogin: findTeacherLogin,
        canManageTeacherLogins: canManageTeacherLogins,
        canManageStudentLogin: canManageStudentLogin,
        createTeacherLogin: createTeacherLogin,
        createStudentLogin: createStudentLogin,
        openLoginManager: openLoginManager,
        showCredentials: function (kind, record, user, password) {
            const isTeacher = kind === "teacher";
            showCredentials({
                person: isTeacher ? record.name : (record.father ? record.father + " / " + record.name : record.name),
                roleLabel: isTeacher ? "Teacher" : "Student / Parent",
                username: user.username,
                password: password,
                phone: record.phone || user.phone,
                resetBy: isTeacher ? "the school Administrator" : "the class teacher or Administrator"
            });
        },
        enhancePasswordInputs: enhancePasswordInputs
    });

})(window, document);
