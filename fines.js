// Fines & Challans module — role-scoped and access-controlled.
// Teacher: issue fines only for assigned classes.
// Accountant: mark challans Paid.
// Administrator: issue, collect and delete.
// Parent: view fines for the one linked child only.

(function () {
    "use strict";

    window.Pages = window.Pages || {};

    const KEY = "edumanage_fines";

    const REASONS = [

        "Late arrival",
        "Uniform violation",
        "Property damage",
        "Misbehaviour",
        "Library book lost",
        "Other"

    ];

    function esc(value) {
        const node = document.createElement("div");
        node.textContent = value == null ? "" : String(value);
        return node.innerHTML;
    }

    function today() {

        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function role() {
        return window.RoleScope
            ? window.RoleScope.getRole()
            : (window.AppConfig.role || "");
    }

    function currentUser() {
        return window.RoleScope
            ? window.RoleScope.getUser()
            : null;
    }

    function isParent() {
        return role() === "Parent / Student";
    }

    function isTeacher() {
        return role() === "Teacher";
    }

    function isAdministrator() {
        return role() === "Administrator";
    }

    function canIssue() {
        return isTeacher() || isAdministrator();
    }

    function canCollect() {
        return (
            role() === "Accountant" ||
            isAdministrator()
        );
    }

    function canDelete() {
        return isAdministrator();
    }

    function normalizeClass(value) {

        return String(value == null ? "" : value)
            .trim()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    // ---------- Student Data ----------

    function allStudents() {

        if (typeof window.__getAllStudents === "function") {
            return window.__getAllStudents();
        }

        return typeof window.getStudents === "function"
            ? window.getStudents()
            : [];
    }

    function permittedStudents() {

        const rows = allStudents();

        return window.RoleScope
            ? window.RoleScope.filterStudents(rows)
            : rows.slice();
    }

    function studentById(id) {

        return allStudents().find(
            student =>
                Number(student.id) === Number(id)
        ) || null;
    }

    function linkedStudent() {

        return window.RoleScope
            ? window.RoleScope.getLinkedStudent()
            : null;
    }

    // Other modules can request the currently linked child.

    window.getLinkedStudent = function () {
        return linkedStudent();
    };

    // ==================================================
    // PERSISTED DATA
    // ==================================================

    let items = (function () {

        try {

            const raw = localStorage.getItem(KEY);

            const parsed = raw ? JSON.parse(raw) : [];

            return Array.isArray(parsed)

                ? parsed.map(function (record) {

                    return {

                        ...record,

                        id: Number(record.id),

                        studentId:
                            record.studentId == null
                                ? null
                                : Number(record.studentId),

                        name: String(
                            record.name ||
                            record.studentName ||
                            ""
                        ),

                        cls: String(
                            record.cls ||
                            record.className ||
                            ""
                        ),

                        amount: Number(record.amount) || 0,

                        reason: String(
                            record.reason || "Other"
                        ),

                        status:
                            record.status === "Paid"
                                ? "Paid"
                                : "Pending"

                    };

                })

                : [];

        } catch (error) {

            return [];
        }

    })();

    function save() {

        try {

            localStorage.setItem(
                KEY,
                JSON.stringify(items)
            );

            return true;

        } catch (error) {

            return false;
        }
    }

    function nextId() {

        return items.reduce(
            (max, row) =>
                Math.max(max, Number(row.id) || 0),
            0
        ) + 1;
    }

    function challanNo(record) {

        return "CH-" +
            String(record.id).padStart(4, "0");
    }

    function money(amount) {

        return "Rs. " +
            Number(amount || 0).toLocaleString("en-PK");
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
            window.logAudit("Fines", action);
        }
    }

    // ==================================================
    // ROLE-BASED DATA FILTERING
    // ==================================================

    function visibleItems() {

        // Parent: ID-based filtering only.
        // Class-wide fallback is deliberately not allowed.

        if (isParent()) {

            const child = linkedStudent();

            if (!child) return [];

            return items.filter(function (record) {

                if (record.studentId != null) {

                    return (
                        Number(record.studentId) ===
                        Number(child.id)
                    );
                }

                // Legacy record without ID:
                // only exact linked child's name may match.

                return (
                    String(record.name || "")
                        .trim()
                        .toLowerCase() ===

                    String(child.name || "")
                        .trim()
                        .toLowerCase()
                );

            });
        }

        // Teacher: assigned classes only.

        if (isTeacher() && window.RoleScope) {

            return window.RoleScope.filterStudentRecords(
                items,
                {
                    studentId: "studentId",
                    studentName: "name",
                    className: "cls"
                }
            );

        }

        // Administrator, Accountant and Principal.

        return items.slice();
    }

    // ==================================================
    // SHARED APIS — STUDENT PROFILE
    // ==================================================

    window.getFines = function () {
        return visibleItems().slice();
    };

    window.getFinesForStudent = function (studentId) {

        return visibleItems().filter(
            record =>
                Number(record.studentId) ===
                Number(studentId)
        );
    };

    // ==================================================
    // MESSAGE PREVIEW
    // ==================================================

    function messageText(record) {

        return [

            "Assalam o Alaikum.",

            record.name +
                " (Class " +
                record.cls +
                ") par " +
                money(record.amount) +
                " ka fine issue hua hai.",

            "Wajah: " + record.reason,

            "Challan: " + challanNo(record),

            "Barah-e-meharbani school ke fee counter par jama karwa dein.",

            "- " + (window.AppConfig.schoolName || "School")

        ].join("\n");
    }

    // ---------- Real WhatsApp Fine Notification ----------

    function notifyFineIssued(record) {

        const student = studentById(record.studentId);
        const parentPhone = toWhatsAppPhone(
            student && (student.phone || student.parentPhone || student.parent_phone)
        );

        if (!window.N8NBridge || typeof window.N8NBridge.send !== "function") {
            console.error("[Fine WhatsApp] n8n bridge is not loaded.");
            return;
        }

        window.N8NBridge.send({
            event_type: "fine_issued",
            student_name: record.name,
            parent_phone: parentPhone,
            class_name: String(record.cls || ""),
            subject: record.reason || "Fine Issued",
            amount: Number(record.amount) || 0,
            details: messageText(record)
        }).then(function (result) {
            console.info("[Fine WhatsApp]", record.name, result);
        }).catch(function (error) {
            console.error("[Fine WhatsApp]", record.name, error);
        });
    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

        const noLinkedChild =
            isParent() && !linkedStudent();

        const readOnly =
            !canIssue() &&
            !canCollect() &&
            !canDelete();

        return `

            <div class="page-toolbar">

                <div class="search-box">

                    <i class="bi bi-search"></i>

                    <input
                        type="text"
                        id="fnSearch"
                        placeholder="Search student or challan number..."
                    >

                </div>

                <select
                    class="form-select filter-select"
                    id="fnStatus"
                >

                    <option value="">
                        All statuses
                    </option>

                    <option value="Pending">
                        Pending
                    </option>

                    <option value="Paid">
                        Paid
                    </option>

                </select>

                ${
                    canIssue()

                        ? `

                            <button
                                class="primary-btn"
                                id="fnAddBtn"
                            >
                                <i class="bi bi-plus-lg"></i>
                                Issue Fine
                            </button>

                        `

                        : ""
                }

            </div>

            ${
                isParent()

                    ? `

                        <div class="role-scope-note mb-3">

                            <i class="bi bi-shield-lock"></i>

                            ${
                                noLinkedChild

                                    ? "No student is linked to this account. Contact the Administrator."

                                    : "Showing challans for your linked child only. This view is read-only."
                            }

                        </div>

                    `

                    : ""
            }

            <div class="content-card table-card">

                <div class="card-heading">

                    <div>
                        <h5>Fines & Challans</h5>
                        <p id="fnCount"></p>
                    </div>

                </div>

                <div class="table-responsive">

                    <table class="table align-middle data-table">

                        <thead>

                            <tr>

                                <th>Challan</th>

                                <th>Student</th>

                                <th>Reason</th>

                                <th>Amount</th>

                                <th>Date</th>

                                <th>Status</th>

                                <th class="text-end">Actions</th>

                            </tr>

                        </thead>

                        <tbody id="fnRows"></tbody>

                    </table>

                </div>

            </div>

            ${
                readOnly && !isParent()
                    ? `
                        <p class="sub-text mt-2">
                            This account has view-only access to fine records.
                        </p>
                    `
                    : ""
            }

        `;
    }

    // ==================================================
    // RENDER
    // ==================================================

    function render() {

        const body =
            document.getElementById("fnRows");

        if (!body) return;

        const query = document.getElementById("fnSearch")
            .value.trim().toLowerCase();

        const selectedStatus =
            document.getElementById("fnStatus").value;

        const rows = visibleItems().filter(function (record) {

            const matchText =

                !query ||

                String(record.name || "")
                    .toLowerCase()
                    .includes(query) ||

                challanNo(record)
                    .toLowerCase()
                    .includes(query);

            return (
                matchText &&
                (
                    !selectedStatus ||
                    record.status === selectedStatus
                )
            );

        });

        const pendingTotal = rows

            .filter(record => record.status === "Pending")

            .reduce(
                (sum, record) =>
                    sum + (Number(record.amount) || 0),
                0
            );

        document.getElementById("fnCount").textContent =

            rows.length +
            " challan(s) · Pending total " +
            money(pendingTotal);

        if (!rows.length) {

            body.innerHTML = `

                <tr>

                    <td
                        colspan="7"
                        class="empty-state"
                    >
                        No fine or challan records are
                        available in this view.
                    </td>

                </tr>

            `;

            return;
        }

        body.innerHTML = rows.slice()

            .sort(
                (a, b) =>
                    Number(b.id) - Number(a.id)
            )

            .map(function (record) {

                const actions = [];

                // Parent has no action buttons.

                if (!isParent()) {

                    actions.push(`

                        <button
                            type="button"
                            class="icon-btn"
                            data-fn-preview="${record.id}"
                            title="View message"
                        >
                            <i class="bi bi-chat-left-text"></i>
                        </button>

                    `);

                }

                // Accountant / Administrator: Mark Paid.

                if (
                    canCollect() &&
                    record.status === "Pending"
                ) {

                    actions.push(`

                        <button
                            type="button"
                            class="icon-btn"
                            data-fn-paid="${record.id}"
                            title="Mark Paid"
                        >
                            <i class="bi bi-check-circle"></i>
                        </button>

                    `);

                }

                // Only Administrator can delete.

                if (canDelete()) {

                    actions.push(`

                        <button
                            type="button"
                            class="icon-btn"
                            data-fn-delete="${record.id}"
                            title="Delete challan"
                        >
                            <i class="bi bi-trash"></i>
                        </button>

                    `);

                }

                return `

                    <tr>

                        <td>
                            ${esc(challanNo(record))}
                        </td>

                        <td>

                            <strong>
                                ${esc(record.name)}
                            </strong>

                            <br>

                            <small>
                                Class ${esc(record.cls)}
                            </small>

                        </td>

                        <td>
                            ${esc(record.reason)}
                        </td>

                        <td>
                            ${money(record.amount)}
                        </td>

                        <td>
                            ${esc(record.date || "—")}
                        </td>

                        <td>

                            <span class="status-badge ${
                                record.status === "Paid"
                                    ? "paid"
                                    : "pending"
                            }">

                                ${esc(record.status)}

                            </span>

                        </td>

                        <td class="text-end text-nowrap">

                            ${
                                actions.join("") ||
                                `<span class="text-muted small">Read only</span>`
                            }

                        </td>

                    </tr>

                `;

            }).join("");
    }

    // ==================================================
    // MODAL SETUP
    // ==================================================

    function ensureModals() {

        if (document.getElementById("fnModal")) {
            return;
        }

        document.body.insertAdjacentHTML("beforeend", `

            <div
                class="modal fade"
                id="fnModal"
                tabindex="-1"
                aria-hidden="true"
            >

                <div class="modal-dialog modal-dialog-centered">

                    <div class="modal-content">

                        <div class="modal-header">

                            <h5 class="modal-title">
                                Issue Fine / Challan
                            </h5>

                            <button
                                type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Close"
                            ></button>

                        </div>

                        <form id="fnForm" novalidate>

                            <div class="modal-body">

                                <div class="row g-3">

                                    <div class="col-12">

                                        <label class="form-label" for="fnStudent">
                                            Student
                                        </label>

                                        <select
                                            class="form-select"
                                            id="fnStudent"
                                            required
                                        ></select>

                                    </div>

                                    <div class="col-md-8">

                                        <label class="form-label" for="fnReason">
                                            Reason
                                        </label>

                                        <select
                                            class="form-select"
                                            id="fnReason"
                                        >

                                            ${REASONS.map(reason => `

                                                <option value="${esc(reason)}">
                                                    ${esc(reason)}
                                                </option>

                                            `).join("")}

                                        </select>

                                    </div>

                                    <div class="col-md-4">

                                        <label class="form-label" for="fnAmount">
                                            Amount (Rs.)
                                        </label>

                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            class="form-control"
                                            id="fnAmount"
                                            required
                                        >

                                    </div>

                                    <div class="col-12">

                                        <label class="form-label">
                                            Message Preview
                                        </label>

                                        <pre
                                            class="hw-preview"
                                            id="fnPreview"
                                        ></pre>

                                    </div>

                                </div>

                                <div
                                    class="text-danger small mt-2"
                                    id="fnError"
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
                                    Issue Challan
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            </div>

            <div
                class="modal fade"
                id="fnPreviewModal"
                tabindex="-1"
                aria-hidden="true"
            >

                <div class="modal-dialog modal-dialog-centered">

                    <div class="modal-content">

                        <div class="modal-header">

                            <h5 class="modal-title">
                                Challan Message
                            </h5>

                            <button
                                type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Close"
                            ></button>

                        </div>

                        <div class="modal-body">

                            <div
                                id="fnPreviewContact"
                                class="sub-text mb-2"
                            ></div>

                            <pre
                                class="hw-preview"
                                id="fnPreviewMessage"
                            ></pre>

                            <p class="form-text mb-0">
                                Review the contact and message before
                                sharing through your approved communication channel.
                            </p>

                        </div>

                    </div>

                </div>

            </div>

        `);

        const form =
            document.getElementById("fnForm");

        const studentSelect =
            document.getElementById("fnStudent");

        // ---------- Fill Allowed Students ----------

        function fillStudentOptions() {

            const list = permittedStudents();

            studentSelect.innerHTML = list.map(student => `

                <option value="${Number(student.id)}">

                    ${esc(student.name)}
                    (Class ${esc(student.cls)})

                </option>

            `).join("");

            if (!list.length) {

                studentSelect.innerHTML = `

                    <option value="">
                        No student in your assigned scope
                    </option>

                `;
            }

        }

        // ---------- Draft ----------

        function currentDraft() {

            const student = studentById(
                Number(studentSelect.value)
            );

            if (!student) return null;

            const allowed = permittedStudents().some(
                item =>
                    Number(item.id) === Number(student.id)
            );

            if (!allowed) return null;

            return {

                studentId: Number(student.id),

                name: student.name,

                cls: String(student.cls),

                reason:
                    document.getElementById("fnReason").value,

                amount:
                    Number(document.getElementById("fnAmount").value) || 0

            };
        }

        // ---------- Update Preview ----------

        function updatePreview() {

            const draft = currentDraft();

            document.getElementById("fnPreview")
                .textContent = draft

                    ? messageText({
                        ...draft,
                        id: 0
                    })

                    : "Select a student to prepare a message.";
        }

        form.addEventListener("input", updatePreview);

        form.addEventListener("change", updatePreview);

        document.getElementById("fnModal")
            .addEventListener("show.bs.modal", function () {

                form.reset();

                form.classList.remove("was-validated");

                document.getElementById("fnError").hidden = true;

                fillStudentOptions();

                updatePreview();

            });

        // ---------- Issue Fine ----------

        form.addEventListener("submit", function (event) {

            event.preventDefault();

            if (!canIssue()) return;

            if (!form.checkValidity()) {

                form.classList.add("was-validated");

                return;
            }

            const draft = currentDraft();

            const amount = Number(
                document.getElementById("fnAmount").value
            );

            if (
                !draft ||
                !Number.isFinite(amount) ||
                amount <= 0
            ) {

                document.getElementById("fnError").textContent =
                    "Select a valid student and amount.";

                document.getElementById("fnError").hidden = false;

                return;
            }

            const user = currentUser();

            const record = {

                id: nextId(),

                ...draft,

                date: today(),

                status: "Pending",

                by: window.AppConfig.currentUser || "School staff",

                createdById:
                    user ? Number(user.id) : null

            };

            items.push(record);

            if (!save()) {

                items = items.filter(
                    item =>
                        Number(item.id) !== Number(record.id)
                );

                alert(
                    "Challan could not be saved in this browser."
                );

                return;
            }

            audit(
                challanNo(record) +
                ": " +
                record.name +
                " — " +
                money(record.amount) +
                " fine issued (" +
                record.reason +
                ")"
            );

            // Challan successfully save hone ke baad parent ko real WhatsApp alert.
            notifyFineIssued(record);

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("fnModal")
            ).hide();

            render();

        });

    }

    // ==================================================
    // PAGE INITIALIZATION
    // ==================================================

    function init() {

        ensureModals();

        const addButton =
            document.getElementById("fnAddBtn");

        if (addButton) {

            addButton.addEventListener("click", function () {

                if (!canIssue()) return;

                const list = permittedStudents();

                if (!list.length) {

                    alert(
                        "No student is available in your assigned classes."
                    );

                    return;
                }

                bootstrap.Modal.getOrCreateInstance(
                    document.getElementById("fnModal")
                ).show();

            });

        }

        document.getElementById("fnSearch")
            .addEventListener("input", render);

        document.getElementById("fnStatus")
            .addEventListener("change", render);

        const body =
            document.getElementById("fnRows");

        body.addEventListener("click", function (event) {

            const previewButton =
                event.target.closest("[data-fn-preview]");

            const paidButton =
                event.target.closest("[data-fn-paid]");

            const deleteButton =
                event.target.closest("[data-fn-delete]");

            const button =
                previewButton ||
                paidButton ||
                deleteButton;

            if (!button) return;

            const id = Number(

                button.dataset.fnPreview ||

                button.dataset.fnPaid ||

                button.dataset.fnDelete

            );

            // Always find record inside current role scope.

            const record = visibleItems().find(
                item => Number(item.id) === id
            );

            if (!record) return;

            // ---------- Message Preview ----------

            if (previewButton) {

                if (isParent()) return;

                const student =
                    studentById(record.studentId);

                document.getElementById("fnPreviewContact")
                    .textContent =
                        "Parent contact: " +
                        (
                            student
                                ? (student.phone || "Not provided")
                                : "Not available"
                        );

                document.getElementById("fnPreviewMessage")
                    .textContent = messageText(record);

                bootstrap.Modal.getOrCreateInstance(
                    document.getElementById("fnPreviewModal")
                ).show();

                return;
            }

            // ---------- Mark Paid ----------

            if (paidButton) {

                if (
                    !canCollect() ||
                    record.status !== "Pending"
                ) {
                    return;
                }

                record.status = "Paid";

                record.paidOn = today();

                if (!save()) {

                    alert(
                        "The payment status could not be saved."
                    );

                    return;
                }

                audit(
                    challanNo(record) + " marked Paid"
                );

                render();

                return;
            }

            // ---------- Delete Challan ----------

            if (deleteButton) {

                if (!canDelete()) return;

                if (!confirm(
                    "Delete challan " + challanNo(record) + "?"
                )) {
                    return;
                }

                items = items.filter(
                    item => Number(item.id) !== id
                );

                if (!save()) {

                    alert(
                        "The challan could not be deleted from storage."
                    );

                    return;
                }

                audit(
                    challanNo(record) +
                    " deleted by Administrator"
                );

                render();

            }

        });

        render();

    }

    window.Pages.fines = {
        html: html,
        init: init
    };

})();