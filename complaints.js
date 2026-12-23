// Complaints module — Complaint Conversation Workflow
// Status: Pending -> Resolved
// Question/reply history stays attached to the complaint record.

(function () {
    "use strict";

    window.Pages = window.Pages || {};

    const STORAGE_KEY = "edumanage_complaints";

    // Complaint types in the New Complaint form. To add one, add a line
    // with a new short code. Never change or reuse a code already saved.
    // The student's parent sees every complaint and gets a WhatsApp alert,
    // so do not add staff-only types here.
    const typeLabels = {
        PT: "Parent → Teacher",
        PO: "Parent → School Office",
        PA: "Parent → Accounts / Fee",
        PV: "Parent → Transport",
        ST: "Student → Teacher",
        SS: "Student → Student",
        TS: "Teacher → Student",
        TP: "Teacher → Parent",
        OP: "School → Parent"
    };

    // Set by init(): redraws the list while the Complaints page is open.
    let refreshList = function () {};

    function esc(value) {
        const el = document.createElement("div");
        el.textContent = value == null ? "" : String(value);
        return el.innerHTML;
    }

    function role() {
        return window.RoleScope
            ? window.RoleScope.getRole()
            : ((window.AppConfig && window.AppConfig.role) || "");
    }

    function currentUser() {
        return window.RoleScope
            ? window.RoleScope.getUser()
            : (window.UserStore && window.AppConfig.currentUserId
                ? window.UserStore.byId(window.AppConfig.currentUserId)
                : null);
    }

    function nowISO() {
        return new Date().toISOString();
    }

    function nowText(value) {
        const date = value ? new Date(value) : new Date();

        return date.toLocaleString("en-PK", {
            timeZone: "Asia/Karachi",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function dateOnlyText(value) {
        if (!value || /^(earlier record|filed by user)$/i.test(String(value).trim())) {
            return "Earlier record";
        }

        // Plain "YYYY-MM-DD" is a Pakistan calendar date.
        const parsed = window.PKTime.isKey(value)
            ? window.PKTime.keyToDate(value)
            : new Date(value);
        if (Number.isNaN(parsed.getTime())) return String(value);

        return parsed.toLocaleDateString("en-GB", {
            timeZone: "Asia/Karachi",
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    // Pakistan mobile ko Wapio/n8n international format mein convert karo.
    function toWhatsAppPhone(phone) {
        const digits = String(phone || "").replace(/\D/g, "");

        if (/^03\d{9}$/.test(digits)) return "92" + digits.slice(1);
        if (/^3\d{9}$/.test(digits)) return "92" + digits;
        if (/^923\d{9}$/.test(digits)) return digits;

        return "";
    }

    function audit(action) {
        if (typeof window.logAudit === "function") {
            window.logAudit("Complaints", action);
        }
    }

    function allStudents() {
        if (typeof window.__getAllStudents === "function") {
            return window.__getAllStudents();
        }

        return typeof window.getStudents === "function"
            ? window.getStudents()
            : [];
    }

    function visibleStudents() {
        const rows = allStudents();

        if (isTeacher()) {
            // Complaint form needs students in the teacher's assigned classes.
            // This does NOT grant full roster access in the Students/Attendance pages.
            if (
                window.RoleScope &&
                typeof window.RoleScope.canAccessTeacherClass === "function"
            ) {
                return rows.filter(student =>
                    window.RoleScope.canAccessTeacherClass(student.cls)
                );
            }

            return rows.filter(student =>
                currentTeacherAssignments().some(assignment =>
                    classKey(assignment.className) === classKey(student.cls)
                )
            );
        }

        return window.RoleScope
            ? window.RoleScope.filterStudents(rows)
            : rows;
    }

    function linkedStudent() {
        return window.RoleScope
            ? window.RoleScope.getLinkedStudent()
            : null;
    }

    function isParent() {
        return role() === "Parent / Student";
    }

    function isTeacher() {
        return role() === "Teacher";
    }

    // The Principal / Owner has every right the Administrator has.
    function isAdministrator() {
        return isAdminOrPrincipal();
    }

    function isAdminOrPrincipal() {
        return [
            "Administrator",
            "Owner / Principal"
        ].includes(role());
    }

    function classKey(value) {
        return String(value == null ? "" : value)
            .trim()
            .toLowerCase()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    // ---------- Teacher Assignment Store ----------

    function assignments() {
        if (
            window.TeacherAssignmentStore &&
            typeof window.TeacherAssignmentStore.list === "function"
        ) {
            return window.TeacherAssignmentStore.list();
        }

        try {
            const raw = localStorage.getItem(
                "edumanage_teacher_assignments"
            );

            return raw ? JSON.parse(raw) || [] : [];

        } catch (error) {
            return [];
        }
    }

    function currentTeacherAssignments() {
        const user = currentUser();

        if (!user) return [];

        return assignments().filter(function (assignment) {

            return Number(assignment.teacherId) === Number(user.id) ||
                (
                    !assignment.teacherId &&
                    String(assignment.teacherName || "").toLowerCase() ===
                        String(user.name || "").toLowerCase()
                );

        });
    }

    // ---------- Existing Complaint Records Migration ----------

    const legacySeed = [
        {
            id: 1,
            studentId: 1,
            type: "PT",
            student: "Ahmed Raza",
            cls: "5",
            parent: "Raza Hussain",
            phone: "0300-1234567",
            teacher: "Sir Kamran (Math)",
            subject: "Homework workload concern",
            category: "Academic",
            status: "Pending",
            ackBy: "",
            ackAt: "",
            date: window.PKTime.addDays(window.PKTime.todayKey(), -2),
            thread: []
        },
        {
            id: 2,
            studentId: 2,
            type: "PT",
            student: "Fatima Noor",
            cls: "6",
            parent: "Noor Ahmad",
            phone: "0301-2345678",
            teacher: "Miss Ayesha (English)",
            subject: "Test marking concern",
            category: "Academic",
            status: "Resolved",
            ackBy: "Teacher",
            ackAt: "",
            date: window.PKTime.addDays(window.PKTime.todayKey(), -2),
            thread: []
        },
        {
            id: 3,
            studentId: 3,
            type: "TS",
            student: "Hamza Ali",
            cls: "7",
            parent: "Ali Akbar",
            phone: "0302-3456789",
            teacher: "Sir Bilal (Science)",
            subject: "Repeated talking during class",
            category: "Behaviour",
            status: "Resolved",
            ackBy: "Parent",
            ackAt: "",
            date: window.PKTime.addDays(window.PKTime.todayKey(), -2),
            thread: []
        },
        {
            id: 4,
            studentId: 5,
            type: "TS",
            student: "Usman Tariq",
            cls: "8",
            parent: "Tariq Mehmood",
            phone: "0304-5678901",
            teacher: "Sir Kamran (Math)",
            subject: "Homework not submitted",
            category: "Academic",
            status: "Pending",
            ackBy: "",
            ackAt: "",
            date: window.PKTime.addDays(window.PKTime.todayKey(), -2),
            thread: []
        }
    ];

    function normalizeComplaint(item) {

        // Migrate previous workflow statuses.

        item.status =
            item.status === "Approved" ||
            item.status === "Acknowledged" ||
            item.status === "Resolved"
                ? "Resolved"
                : "Pending";

        item.studentId = item.studentId == null
            ? null
            : Number(item.studentId);

        item.thread = Array.isArray(item.thread)
            ? item.thread
            : [];

        item.className =
            item.className || item.cls || "";

        item.cls =
            item.cls || item.className || "";

        // Migrate legacy placeholders to the actual reporter name available
        // on the complaint record. Never show the generic "User" placeholder.
        if (!item.createdBy || /^(user|filed by user)$/i.test(String(item.createdBy).trim())) {
            item.createdBy = item.type === "PT"
                ? (item.parent || item.parentName || item.createdByName || "")
                : (item.teacherName || item.teacher || item.createdByName || "");
        }

        if (!item.createdBy) {
            item.createdBy = "School Administration";
        }

        item.date = dateOnlyText(
            item.date || item.createdAt || item.created || item.submittedAt
        );

        // Old records stored the complaint statement in `subject` only.
        // Preserve it as the detail text when no dedicated detail field exists.
        item.details = String(
            item.details || item.description || item.message || item.subject || ""
        );

        return item;
    }

    let complaints = (function () {

        try {
            const raw = localStorage.getItem(STORAGE_KEY);

            if (raw) {

                const parsed = JSON.parse(raw);

                if (Array.isArray(parsed)) {
                    return parsed.map(normalizeComplaint);
                }
            }

        } catch (error) {}

        if (window.AICF && window.AICF.enabled) return [];

        return legacySeed.map(
            item => normalizeComplaint({ ...item })
        );

    })();

    function persist() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(complaints)
            );
            return true;
        } catch (error) {
            console.error("[Complaints] Local save failed:", error);
            return false;
        }
    }

    function nextId() {
        return complaints.reduce(
            (max, item) =>
                Math.max(max, Number(item.id) || 0),
            0
        ) + 1;
    }

    persist();

    // ---------- Role-Based Visibility ----------

    function teacherCanAccessComplaint(complaint) {

        const className = complaint.className || complaint.cls;
        const academicSubject = complaint.academicSubject || "";
        const user = currentUser();

        if (window.RoleScope &&
            typeof window.RoleScope.canAccessClassSubject === "function") {
            return window.RoleScope.canAccessClassSubject(
                className,
                academicSubject,
                complaint.teacherUserId
            );
        }

        const rows = currentTeacherAssignments().filter(assignment =>
            classKey(assignment.className) === classKey(className)
        );

        if (!rows.length) return false;

        if (rows.some(assignment =>
            assignment.classTeacher === true ||
            String(assignment.classTeacher || "").trim().toLowerCase() === "yes"
        )) return true;

        const subject = String(academicSubject || "").trim().toLowerCase();

        if (subject) {
            return rows.some(assignment =>
                String(assignment.subject || "").trim().toLowerCase() === subject
            );
        }

        return !!user &&
            complaint.teacherUserId != null &&
            Number(complaint.teacherUserId) === Number(user.id);
    }

    function canSee(complaint) {

        if (isTeacher()) {
            // Class Teacher: all complaints in the assigned Class Teacher class.
            // Subject Teacher: complaints tagged with the assigned subject only.
            return teacherCanAccessComplaint(complaint);
        }

        if (!window.RoleScope) return true;

        return window.RoleScope.filterStudentRecords(
            [complaint],
            {
                studentId: "studentId",
                studentName: "student",
                className: "className"
            }
        ).length > 0;
    }

    function canDelete() {
        return isAdministrator();
    }

    function teacherOwns(complaint) {
        return isTeacher() && teacherCanAccessComplaint(complaint);
    }

    // ---------- Current User Information ----------

    function actorInfo() {

        const user = currentUser();

        return {

            authorName: user
                ? user.name
                : (window.AppConfig.currentUser || "User"),

            role: role() || "User",

            userId: user ? user.id : null

        };
    }

    // ---------- Thread Message ----------

    function pushThread(complaint, text, kind) {

        const actor = actorInfo();

        complaint.thread = complaint.thread || [];

        complaint.thread.push({

            id: Date.now() + Math.floor(Math.random() * 1000),

            kind: kind,

            authorName: actor.authorName,

            role: actor.role,

            userId: actor.userId,

            text: String(text).trim(),

            createdAt: nowISO(),

            createdAtText: nowText()

        });

        const saved = persist();
        if (!saved) complaint.thread.pop();
        return saved;
    }

    // ---------- Real Complaint WhatsApp Notification ----------

    function sendComplaintUpdate(complaint, updateText) {

        if (!complaint || !window.N8NBridge || typeof window.N8NBridge.send !== "function") {
            console.error("[Complaint WhatsApp] The complaint record or n8n bridge is unavailable.");
            return;
        }

        const parentPhone = toWhatsAppPhone(
            complaint.phone || complaint.parentPhone || complaint.parent_phone
        );

        if (!parentPhone) {
            console.warn(
                "[Complaint WhatsApp] Parent phone missing/invalid for complaint #" + complaint.id
            );
            return;
        }

        const details = [
            "Complaint update for " + (complaint.student || "student") + ".",
            "Complaint ID: " + complaint.id,
            "Category: " + (complaint.category || "General"),
            "Status: " + (complaint.status || "Pending"),
            String(updateText || "Complaint record updated."),
            "School: " + (window.AppConfig.schoolName || "School")
        ].join("\n");

        window.N8NBridge.send({
            event_type: "complaint_update",
            student_name: complaint.student || complaint.name || "",
            parent_phone: parentPhone,
            class_name: String(complaint.className || complaint.cls || ""),
            subject: complaint.subject || "Complaint Update",
            amount: null,
            details: details
        }).then(function (result) {
            console.info("[Complaint WhatsApp]", complaint.id, result);
        }).catch(function (error) {
            console.error("[Complaint WhatsApp]", complaint.id, error);
        });
    }

    // ==================================================
    // SHARED APIs FOR STUDENT PROFILE / REPORTS
    // ==================================================

    window.getComplaints = function (studentId) {

        const rows = complaints.filter(canSee);

        return studentId == null
            ? rows
            : rows.filter(
                item =>
                    Number(item.studentId) === Number(studentId)
            );
    };

    window.getComplaintsForStudent = function (studentId) {
        return window.getComplaints(studentId);
    };

    // ---------- Parent: Ask Question ----------

    window.addComplaintQuestion = function (
        complaintId,
        message
    ) {

        if (!isParent()) {

            return {
                ok: false,
                message: "Only the linked parent can add a question."
            };
        }

        const child = linkedStudent();

        const complaint = complaints.find(
            item => Number(item.id) === Number(complaintId)
        );

        if (
            !child ||
            !complaint ||
            Number(complaint.studentId) !== Number(child.id)
        ) {

            return {
                ok: false,
                message: "This complaint is not linked to your account."
            };
        }

        if (!String(message || "").trim()) {

            return {
                ok: false,
                message: "Enter a question first."
            };
        }

        pushThread(complaint, message, "question");

        audit(
            "Parent question added to complaint #" +
            complaint.id
        );

        return {
            ok: true,
            complaint: complaint
        };
    };

    // ---------- Teacher: Reply ----------

    window.addComplaintReply = function (
        complaintId,
        message
    ) {

        if (!isTeacher()) {

            return {
                ok: false,
                message: "Only the assigned teacher can reply here."
            };
        }

        const complaint = complaints.find(
            item => Number(item.id) === Number(complaintId)
        );

        if (
            !complaint ||
            !canSee(complaint) ||
            !teacherOwns(complaint)
        ) {

            return {
                ok: false,
                message: "This complaint is not assigned to your account."
            };
        }

        if (!String(message || "").trim()) {

            return {
                ok: false,
                message: "Enter a reply first."
            };
        }

        const saved = pushThread(complaint, message, "reply");

        if (!saved) {
            return {
                ok: false,
                message: "The reply could not be saved in browser storage; no WhatsApp alert was sent."
            };
        }

        sendComplaintUpdate(
            complaint,
            "Teacher reply: " + message
        );

        audit(
            "Teacher reply added to complaint #" +
            complaint.id
        );

        return {
            ok: true,
            complaint: complaint
        };
    };

    // ---------- Acknowledge / Resolve ----------

    window.acknowledgeComplaint = function (complaintId) {

        const complaint = complaints.find(
            item => Number(item.id) === Number(complaintId)
        );

        if (!complaint || !canSee(complaint)) {

            return {
                ok: false,
                message: "Complaint not found in your permitted scope."
            };
        }

        if (complaint.status === "Resolved") {

            return {
                ok: false,
                message: "This complaint is already resolved."
            };
        }

        if (isParent()) {

            const child = linkedStudent();

            if (
                !child ||
                Number(child.id) !== Number(complaint.studentId)
            ) {

                return {
                    ok: false,
                    message: "This complaint is not linked to your child."
                };
            }

        } else if (isTeacher() && !teacherOwns(complaint)) {

            return {
                ok: false,
                message: "Only the assigned teacher can acknowledge this complaint."
            };

        } else if (!isAdminOrPrincipal() && !isTeacher()) {

            return {
                ok: false,
                message: "Your role cannot acknowledge this complaint."
            };
        }

        const actor = actorInfo();

        const previousState = {
            status: complaint.status,
            ackBy: complaint.ackBy,
            ackAt: complaint.ackAt
        };

        complaint.status = "Resolved";

        complaint.ackBy =
            actor.authorName + " (" + actor.role + ")";

        complaint.ackAt = nowText();

        const saved = pushThread(
            complaint,
            "Complaint acknowledged and marked as resolved.",
            "system"
        );

        if (!saved) {
            complaint.status = previousState.status;
            complaint.ackBy = previousState.ackBy;
            complaint.ackAt = previousState.ackAt;
            return {
                ok: false,
                message: "The complaint update could not be saved; no WhatsApp alert was sent."
            };
        }

        if (!isParent()) {
            sendComplaintUpdate(
                complaint,
                "Your complaint has been acknowledged and marked as Resolved."
            );
        }

        audit(
            "Complaint #" + complaint.id +
            " marked Resolved by " + actor.authorName
        );

        return {
            ok: true,
            complaint: complaint
        };
    };

    // ---------- Administrator: Delete ----------

    window.deleteComplaint = function (complaintId) {

        if (!canDelete()) {

            return {
                ok: false,
                message: "Only an Administrator can delete a complaint."
            };
        }

        const complaint = complaints.find(
            item => Number(item.id) === Number(complaintId)
        );

        if (!complaint) {

            return {
                ok: false,
                message: "Complaint not found."
            };
        }

        complaints = complaints.filter(
            item => Number(item.id) !== Number(complaintId)
        );

        persist();

        audit(
            "Complaint #" + complaint.id +
            " deleted by " + role()
        );

        return { ok: true };
    };

    // ==================================================
    // TEACHER ASSIGNMENT HELPERS
    // ==================================================

    function assignmentLabel(assignment) {

        const classTeacher =
            assignment.classTeacher === true ||
            String(assignment.classTeacher || "").trim().toLowerCase() === "yes";

        return [
            "Class " + assignment.className,
            assignment.subject,
            classTeacher ? "Class Teacher" : "Subject Teacher"
        ].filter(Boolean).join(" — ");
    }

    function studentOptions(list, selectedId) {

        return list.map(student => `
            <option
                value="${Number(student.id)}"
                data-class="${esc(student.cls)}"
                ${
                    Number(student.id) === Number(selectedId)
                        ? "selected"
                        : ""
                }
            >
                ${esc(student.name)} (Class ${esc(student.cls)})
            </option>
        `).join("");
    }

    // ==================================================
    // NEW COMPLAINT MODAL
    // ==================================================

    function ensureModal() {

        if (document.getElementById("complaintModal")) return;

        document.body.insertAdjacentHTML("beforeend", `

            <div
                class="modal fade"
                id="complaintModal"
                tabindex="-1"
                aria-hidden="true"
            >

                <div class="modal-dialog modal-dialog-centered modal-lg">

                    <div class="modal-content">

                        <div class="modal-header">

                            <h5 class="modal-title">
                                New Complaint
                            </h5>

                            <button
                                type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Close"
                            ></button>

                        </div>

                        <form id="complaintForm" novalidate>

                            <div class="modal-body">

                                <div class="row g-3">

                                    <div class="col-md-6" id="cTypeWrap">

                                        <label
                                            class="form-label"
                                            for="cType"
                                        >
                                            Complaint Type
                                        </label>

                                        <select
                                            class="form-select"
                                            id="cType"
                                        >

                                            ${Object.keys(typeLabels).map(code => `
                                                <option value="${code}">
                                                    ${esc(typeLabels[code])}
                                                </option>
                                            `).join("")}

                                        </select>

                                    </div>

                                    <div
                                        class="col-md-6"
                                        id="cAssignmentWrap"
                                        hidden
                                    >

                                        <label
                                            class="form-label"
                                            for="cAssignment"
                                        >
                                            Your Class & Subject Assignment
                                        </label>

                                        <select
                                            class="form-select"
                                            id="cAssignment"
                                        ></select>

                                    </div>

                                    <div class="col-md-6">

                                        <label
                                            class="form-label"
                                            for="cStudent"
                                        >
                                            Student
                                        </label>

                                        <select
                                            class="form-select"
                                            id="cStudent"
                                            required
                                        ></select>

                                    </div>

                                    <div
                                        class="col-md-6"
                                        id="cTeacherWrap"
                                    >

                                        <label
                                            class="form-label"
                                            for="cTeacher"
                                        >
                                            Assigned Teacher
                                        </label>

                                        <select
                                            class="form-select"
                                            id="cTeacher"
                                        ></select>

                                    </div>

                                    <div class="col-md-6">

                                        <label
                                            class="form-label"
                                            for="cClassDisplay"
                                        >
                                            Class
                                        </label>

                                        <input
                                            class="form-control"
                                            id="cClassDisplay"
                                            readonly
                                        >

                                    </div>

                                    <div
                                        class="col-md-6"
                                        id="cSubjectDisplayWrap"
                                    >

                                        <label
                                            class="form-label"
                                            for="cSubjectDisplay"
                                        >
                                            Assigned Subject
                                        </label>

                                        <input
                                            class="form-control"
                                            id="cSubjectDisplay"
                                            readonly
                                        >

                                    </div>

                                    <div class="col-md-6">

                                        <label
                                            class="form-label"
                                            for="cCategory"
                                        >
                                            Category
                                        </label>

                                        <select
                                            class="form-select"
                                            id="cCategory"
                                        >
                                            <option>Academic</option>
                                            <option>Discipline</option>
                                            <option>Behaviour</option>
                                            <option>Other</option>
                                        </select>

                                    </div>

                                    <div class="col-12">

                                        <label
                                            class="form-label"
                                            for="cSubject"
                                        >
                                            Complaint Details
                                        </label>

                                        <textarea
                                            class="form-control"
                                            id="cSubject"
                                            rows="3"
                                            maxlength="1500"
                                            required
                                        ></textarea>

                                    </div>

                                </div>

                                <p class="form-text mt-3 mb-0">
                                    Your complaint will be saved with its full question and reply history.
                                </p>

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
                                    Submit Complaint
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            </div>

        `);

        const form =
            document.getElementById("complaintForm");

        const typeSelect =
            document.getElementById("cType");

        const assignmentSelect =
            document.getElementById("cAssignment");

        const studentSelect =
            document.getElementById("cStudent");

        // ---------- Parent Teacher Options ----------

        function fillParentTeachers(student) {

            const list = assignments().filter(
                assignment =>
                    classKey(assignment.className) ===
                    classKey(student && student.cls)
            );

            const distinct = [];

            list.forEach(function (assignment) {

                if (!distinct.some(item =>
                    Number(item.teacherId) ===
                    Number(assignment.teacherId)
                )) {
                    distinct.push(assignment);
                }

            });

            document.getElementById("cTeacher").innerHTML =
                distinct.length

                    ? distinct.map(item => `

                        <option value="${Number(item.teacherId)}">
                            ${esc(item.teacherName)}
                        </option>

                    `).join("")

                    : `
                        <option value="">
                            No teacher assignment found for this class
                        </option>
                    `;
        }

        // ---------- Fill Student Dropdown ----------

        function setStudentList(list) {

            studentSelect.innerHTML =
                studentOptions(list);

            if (isParent()) {

                studentSelect.disabled = true;

                const child = linkedStudent();

                if (child) {
                    studentSelect.value = String(child.id);
                }

            } else {

                studentSelect.disabled = false;
            }
        }

        // ---------- Update Assignment Context ----------

        function updateAssignmentContext() {

            if (isTeacher()) {

                const selected =
                    currentTeacherAssignments().find(
                        assignment =>
                            String(assignment.id) ===
                            String(assignmentSelect.value)
                    );

                if (!selected) {
                    document.getElementById("cClassDisplay").value = "";
                    document.getElementById("cSubjectDisplay").value = "";
                    setStudentList([]);
                    return;
                }

                // Class and subject are locked to assignment.

                document.getElementById("cClassDisplay").value =
                    selected.className || "";

                document.getElementById("cSubjectDisplay").value =
                    selected.subject || "";

                const list = visibleStudents().filter(
                    student =>
                        classKey(student.cls) ===
                        classKey(selected.className)
                );

                setStudentList(list);

            } else {

                const selectedStudent =
                    visibleStudents().find(
                        student =>
                            Number(student.id) ===
                            Number(studentSelect.value)
                    );

                document.getElementById("cClassDisplay").value =
                    selectedStudent ? selectedStudent.cls : "";

                if (isParent()) {
                    fillParentTeachers(selectedStudent);
                }

            }
        }

        // ---------- Prepare Modal ----------

        function prepareForm() {

            form.reset();

            form.classList.remove("was-validated");

            const students = visibleStudents();

            setStudentList(students);

            if (isParent()) {

                typeSelect.value = "PT";
                typeSelect.disabled = true;

                document.getElementById("cTypeWrap").hidden = true;

                document.getElementById("cAssignmentWrap").hidden = true;

                document.getElementById("cTeacherWrap").hidden = false;

                const child = linkedStudent();

                if (child) {
                    studentSelect.value = String(child.id);
                    updateAssignmentContext();
                }

            } else if (isTeacher()) {

                const list = currentTeacherAssignments();

                typeSelect.value = "TS";
                typeSelect.disabled = true;

                document.getElementById("cTypeWrap").hidden = true;

                document.getElementById("cAssignmentWrap").hidden = false;

                document.getElementById("cTeacherWrap").hidden = true;

                assignmentSelect.innerHTML = list.map(
                    assignment => `

                        <option value="${esc(assignment.id)}">
                            ${esc(assignmentLabel(assignment))}
                        </option>

                    `
                ).join("");

                if (!list.length) {

                    assignmentSelect.innerHTML = `
                        <option value="">
                            No assignments found
                        </option>
                    `;
                    assignmentSelect.disabled = true;
                    studentSelect.disabled = true;
                } else {
                    assignmentSelect.disabled = false;
                    studentSelect.disabled = false;
                }

                updateAssignmentContext();

            } else {

                typeSelect.disabled = false;

                document.getElementById("cTypeWrap").hidden = false;

                document.getElementById("cAssignmentWrap").hidden = true;

                document.getElementById("cTeacherWrap").hidden = true;

                updateAssignmentContext();

            }
        }

        typeSelect.addEventListener(
            "change",
            updateAssignmentContext
        );

        assignmentSelect.addEventListener(
            "change",
            updateAssignmentContext
        );

        studentSelect.addEventListener(
            "change",
            updateAssignmentContext
        );

        document.getElementById("complaintModal")
            .addEventListener(
                "show.bs.modal",
                prepareForm
            );

        // ---------- Submit Complaint ----------

        form.addEventListener("submit", function (event) {

            event.preventDefault();

            if (!form.checkValidity()) {

                form.classList.add("was-validated");

                return;
            }

            const user = currentUser();

            const student = visibleStudents().find(
                item =>
                    Number(item.id) ===
                    Number(studentSelect.value)
            );

            if (!student) return;

            let type = isParent()
                ? "PT"
                : (isTeacher() ? "TS" : typeSelect.value);

            let assignment = null;

            let teacherUserId = null;

            let teacherName = "";

            let academicSubject = "";

            if (isTeacher()) {

                assignment = currentTeacherAssignments().find(
                    item =>
                        String(item.id) ===
                        String(assignmentSelect.value)
                );

                if (!assignment) {

                    alert(
                        "Please ask the Administrator to assign a class and subject to your account."
                    );

                    return;
                }

                const stillAssigned = currentTeacherAssignments().some(row =>
                    Number(row.id) === Number(assignment.id) &&
                    classKey(row.className) === classKey(assignment.className) &&
                    String(row.subject || "").trim().toLowerCase() ===
                        String(assignment.subject || "").trim().toLowerCase()
                );

                if (!stillAssigned) {
                    alert("Selected assignment is no longer linked to your account.");
                    return;
                }

                if (
                    classKey(student.cls) !==
                    classKey(assignment.className)
                ) {

                    alert(
                        "Selected student is outside this assignment."
                    );

                    return;
                }

                teacherUserId = user ? user.id : null;

                teacherName = user
                    ? user.name
                    : (window.AppConfig.currentUser || "");

                academicSubject = assignment.subject;

            } else if (isParent()) {

                const child = linkedStudent();

                if (
                    !child ||
                    Number(child.id) !== Number(student.id)
                ) {
                    return;
                }

                teacherUserId = Number(
                    document.getElementById("cTeacher").value
                ) || null;

                const chosen = assignments().find(
                    item =>
                        Number(item.teacherId) === teacherUserId &&
                        classKey(item.className) === classKey(student.cls)
                );

                teacherName = chosen
                    ? chosen.teacherName
                    : "";

                academicSubject = chosen
                    ? chosen.subject
                    : "";

            } else {

                const recordTeacherId = Number(
                    document.getElementById("cTeacher").value
                ) || null;

                const chosenAssignment = assignments().find(
                    item =>
                        Number(item.teacherId) === recordTeacherId &&
                        classKey(item.className) === classKey(student.cls)
                );

                teacherUserId = recordTeacherId;

                const teacher = window.UserStore &&
                    recordTeacherId
                    ? window.UserStore.byId(recordTeacherId)
                    : null;

                teacherName = chosenAssignment
                    ? chosenAssignment.teacherName
                    : (teacher ? teacher.name : "");

                academicSubject = chosenAssignment
                    ? chosenAssignment.subject
                    : "";
            }

            const record = {

                id: nextId(),

                studentId: Number(student.id),

                student: student.name,

                className: String(student.cls),

                cls: String(student.cls),

                parent:
                    student.father || student.parent || "",

                phone:
                    student.phone || student.parentPhone || "",

                type: type,

                teacherUserId: teacherUserId,

                teacherName: teacherName,

                teacher: teacherName,

                academicSubject: academicSubject,

                category:
                    document.getElementById("cCategory").value,

                subject:
                    document.getElementById("cSubject")
                        .value.trim(),

                details:
                    document.getElementById("cSubject")
                        .value.trim(),

                status: "Pending",

                createdBy: user
                    ? user.name
                    : (window.AppConfig.currentUser || ""),

                createdByRole: role(),

                ackBy: "",

                ackAt: "",

                date: dateOnlyText(nowISO()),

                createdAt: nowISO(),

                thread: []

            };

            complaints.unshift(record);

            const saved = pushThread(
                record,
                "Complaint created: " + record.subject,
                "system"
            );

            if (!saved) {
                complaints = complaints.filter(item => Number(item.id) !== Number(record.id));
                alert("The complaint could not be saved in browser storage; no WhatsApp alert was sent.");
                return;
            }

            // Parent ne khud complaint submit ki ho to usi ko duplicate alert nahi bhejna.
            // Staff-created complaint par linked parent ko update bhejo.
            if (!isParent()) {
                sendComplaintUpdate(
                    record,
                    "A new complaint has been recorded for your child: " + record.subject
                );
            }

            audit(
                "Complaint #" + record.id +
                " created for " + record.student
            );

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("complaintModal")
            ).hide();

            refreshList();

        });

    }

    // ==================================================
    // COMPLAINT THREAD DISPLAY
    // ==================================================

    function renderThread(item) {

        const messages = (item.thread || []).map(
            message => `

                <div class="complaint-thread-message">

                    <div class="complaint-thread-meta">

                        <strong>
                            ${esc(message.authorName)}
                            ·
                            ${esc(message.role)}
                        </strong>

                        <span>
                            ${esc(message.createdAtText || nowText(message.createdAt))}
                        </span>

                    </div>

                    <p>${esc(message.text)}</p>

                </div>

            `
        ).join("");

        const child = linkedStudent();

        const canAsk = isParent() &&
            child &&
            Number(child.id) === Number(item.studentId);

        const canReply = isTeacher() &&
            teacherOwns(item);

        const canResolve =
            item.status !== "Resolved" &&
            canSee(item) &&
            (
                isParent() ||
                isTeacher() ||
                isAdminOrPrincipal()
            );

        const canRemove = canDelete();

        return `

            <div class="complaint-thread">

                <div class="complaint-thread-list">

                    ${
                        messages ||
                        `<p class="sub-text mb-0">
                            No conversation messages yet.
                         </p>`
                    }

                </div>

                ${
                    canAsk
                        ? `

                            <form
                                class="complaint-message-form"
                                data-ask="${item.id}"
                            >

                                <label class="form-label" for="complaintAskMessage${item.id}">
                                    Ask Question
                                </label>

                                <textarea
                                    class="form-control"
                                    id="complaintAskMessage${item.id}"
                                    name="message"
                                    aria-label="Question about complaint ${item.id}"
                                    rows="2"
                                    maxlength="1000"
                                    required
                                    placeholder="Type your question..."
                                ></textarea>

                                <button
                                    class="outline-btn small-btn mt-2"
                                    type="submit"
                                    aria-label="Submit a question about complaint ${item.id}"
                                    title="Ask a question"
                                >
                                    <i class="bi bi-chat-dots"></i>
                                    Ask Question
                                </button>

                            </form>

                        `
                        : ""
                }

                ${
                    canReply
                        ? `

                            <form
                                class="complaint-message-form"
                                data-reply="${item.id}"
                            >

                                <label class="form-label" for="complaintReplyMessage${item.id}">
                                    Teacher Reply
                                </label>

                                <textarea
                                    class="form-control"
                                    id="complaintReplyMessage${item.id}"
                                    name="message"
                                    aria-label="Reply to complaint ${item.id}"
                                    rows="2"
                                    maxlength="1000"
                                    required
                                    placeholder="Write your reply..."
                                ></textarea>

                                <button
                                    class="outline-btn small-btn mt-2"
                                    type="submit"
                                    aria-label="Submit a reply to complaint ${item.id}"
                                    title="Send reply"
                                >
                                    <i class="bi bi-reply"></i>
                                    Reply
                                </button>

                            </form>

                        `
                        : ""
                }

                <div class="complaint-card-actions">

                    ${
                        canResolve
                            ? `

                                <button
                                    class="primary-btn small-btn"
                                    type="button"
                                    data-resolve="${item.id}"
                                >
                                    <i class="bi bi-check2-circle"></i>
                                    Acknowledge / Resolve
                                </button>

                            `
                            : ""
                    }

                    ${
                        canRemove
                            ? `

                                <button
                                    class="outline-btn small-btn text-danger"
                                    type="button"
                                    data-delete="${item.id}"
                                >
                                    <i class="bi bi-trash"></i>
                                    Delete
                                </button>

                            `
                            : ""
                    }

                </div>

            </div>

        `;
    }

    // ---------- Complaint Card ----------

    function renderCard(item) {

        const typeLabel = typeLabels[item.type] || "Complaint";

        const statusClass =
            item.status === "Resolved" ? "paid" : "pending";

        const detailText = String(
            item.details || item.description || item.message || item.subject ||
            "No complaint details were provided."
        );

        const reporter = String(
            item.createdBy ||
            (item.type === "PT" ? item.parent : (item.teacherName || item.teacher)) ||
            "School Administration"
        );

        const dateText = dateOnlyText(
            item.date || item.createdAt || item.created
        );

        const entryCount = Array.isArray(item.thread)
            ? item.thread.length
            : 0;

        const entryLabel = entryCount === 1 ? "entry" : "entries";

        return `

            <article class="content-card complaint-record">

                <div class="complaint-record-head">

                    <div>

                        <div class="complaint-record-title">
                            ${esc(item.title || item.category || "Complaint")}
                        </div>

                        <div class="sub-text">
                            ${esc(item.student)}
                            · Class ${esc(item.className || item.cls)}
                            · ${esc(typeLabel)}
                        </div>

                        <p class="complaint-record-message">
                            ${esc(detailText)}
                        </p>

                        <div class="sub-text complaint-record-meta">
                            ${item.teacherName || item.teacher ? "Assigned teacher: " + esc(item.teacherName || item.teacher) : ""}
                            ${item.academicSubject ? " · Subject: " + esc(item.academicSubject) : ""}
                            · Submitted by ${esc(reporter)}
                            · ${esc(dateText)}
                        </div>

                    </div>

                    <span class="status-badge ${statusClass}">
                        ${esc(item.status)}
                    </span>

                </div>

                <div class="complaint-record-detail">

                    <span class="status-badge">
                        ${esc(item.category || "General")}
                    </span>

                    <span class="sub-text">
                        ${entryCount} ${entryLabel} in conversation
                    </span>

                    ${
                        item.ackBy
                            ? `
                                <span class="sub-text">
                                    Resolved by ${esc(item.ackBy)}
                                    · ${esc(item.ackAt || "")}
                                </span>
                            `
                            : ""
                    }

                </div>

                ${renderThread(item)}

            </article>

        `;
    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

        return `

            <div class="att-summary">

                <div class="stat-card">

                    <div class="stat-icon orange">
                        <i class="bi bi-hourglass-split"></i>
                    </div>

                    <div>
                        <span>Pending</span>
                        <h3 id="complaintPendingCount">0</h3>
                    </div>

                </div>

                <div class="stat-card">

                    <div class="stat-icon green">
                        <i class="bi bi-check2-circle"></i>
                    </div>

                    <div>
                        <span>Resolved</span>
                        <h3 id="complaintResolvedCount">0</h3>
                    </div>

                </div>

                <div class="stat-card">

                    <div class="stat-icon blue">
                        <i class="bi bi-chat-left-text"></i>
                    </div>

                    <div>
                        <span>Visible Complaints</span>
                        <h3 id="complaintTotalCount">0</h3>
                    </div>

                </div>

            </div>

            <div class="page-toolbar">

                <div class="search-box">

                    <i class="bi bi-search" aria-hidden="true"></i>

                    <label class="visually-hidden" for="complaintSearch">Search complaints by student, teacher or detail</label>
                    <input
                        type="text"
                        id="complaintSearch"
                        placeholder="Search student, teacher or complaint..."
                        aria-label="Search complaints by student, teacher or detail"
                    >

                </div>

                <label class="visually-hidden" for="complaintStatusFilter">Filter complaints by status</label>
                <select
                    class="form-select filter-select"
                    id="complaintStatusFilter"
                    aria-label="Filter complaints by status"
                >

                    <option value="">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Resolved">Resolved</option>

                </select>

                <button class="primary-btn" id="newComplaintBtn" type="button" aria-label="Create a new complaint" title="Create a new complaint">

                    <i class="bi bi-plus-lg"></i>
                    New Complaint

                </button>

            </div>

            <div
                id="complaintList"
                class="complaint-record-list"
            ></div>

        `;
    }

    // ==================================================
    // PAGE INITIALIZATION
    // ==================================================

    function init() {

        ensureModal();

        const list =
            document.getElementById("complaintList");

        const search =
            document.getElementById("complaintSearch");

        const filter =
            document.getElementById("complaintStatusFilter");

        function visibleComplaints() {
            return complaints.filter(canSee);
        }

        // ---------- Render ----------

        function renderRows() {

            const visible = visibleComplaints();

            const query =
                search.value.trim().toLowerCase();

            const status = filter.value;

            const rows = visible.filter(function (item) {

                const haystack = [

                    item.student,
                    item.teacherName,
                    item.teacher,
                    item.subject,
                    item.details,
                    item.description,
                    item.message,
                    item.academicSubject,
                    item.category

                ].join(" ").toLowerCase();

                return (
                    (!query || haystack.includes(query)) &&
                    (!status || item.status === status)
                );

            });

            document.getElementById("complaintPendingCount")
                .textContent = visible.filter(
                    item => item.status === "Pending"
                ).length;

            document.getElementById("complaintResolvedCount")
                .textContent = visible.filter(
                    item => item.status === "Resolved"
                ).length;

            document.getElementById("complaintTotalCount")
                .textContent = visible.length;

            list.innerHTML = rows.length
                ? rows.map(renderCard).join("")
                : `
                    <div class="content-card empty-state">
                        No complaints found for this view.
                    </div>
                `;
        }

        refreshList = function () {
            if (list.isConnected) renderRows();
        };

        // ---------- New Complaint ----------

        document.getElementById("newComplaintBtn")
            .addEventListener("click", function () {

                const teacherAssignments =
                    currentTeacherAssignments();

                if (
                    isTeacher() &&
                    !teacherAssignments.length
                ) {

                    alert(
                        "No class and subject assignment is linked to your account. Please contact the Administrator."
                    );

                    return;
                }

                if (isParent() && !linkedStudent()) {

                    alert(
                        "Your account does not have a linked student. Please contact the Administrator."
                    );

                    return;
                }

                bootstrap.Modal.getOrCreateInstance(
                    document.getElementById("complaintModal")
                ).show();

            });

        search.addEventListener("input", renderRows);

        filter.addEventListener("change", renderRows);

        // ---------- Ask / Reply Submit ----------

        list.addEventListener("submit", function (event) {

            const askForm =
                event.target.closest("[data-ask]");

            const replyForm =
                event.target.closest("[data-reply]");

            const form = askForm || replyForm;

            if (!form) return;

            event.preventDefault();

            const complaintId = Number(
                askForm
                    ? askForm.dataset.ask
                    : replyForm.dataset.reply
            );

            const message =
                form.elements.message.value.trim();

            if (!message) return;

            const result = askForm

                ? window.addComplaintQuestion(
                    complaintId,
                    message
                )

                : window.addComplaintReply(
                    complaintId,
                    message
                );

            if (!result.ok) {

                alert(result.message);

                return;
            }

            renderRows();

        });

        // ---------- Resolve / Delete ----------

        list.addEventListener("click", function (event) {

            const resolveButton =
                event.target.closest("[data-resolve]");

            const deleteButton =
                event.target.closest("[data-delete]");

            if (resolveButton) {

                const result =
                    window.acknowledgeComplaint(
                        Number(resolveButton.dataset.resolve)
                    );

                if (!result.ok) {
                    alert(result.message);
                }

                renderRows();

                return;
            }

            if (deleteButton) {

                if (!isAdministrator()) return;

                const id = Number(deleteButton.dataset.delete);

                if (!confirm(
                    "Permanently delete this complaint and its conversation?"
                )) {
                    return;
                }

                const result = window.deleteComplaint(id);

                if (!result.ok) {
                    alert(result.message);
                }

                renderRows();
            }

        });

        renderRows();

    }

    window.Pages.complaints = {
        html: html,
        init: init
    };

})();