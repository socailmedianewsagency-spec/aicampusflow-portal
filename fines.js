
// AI Campus Flow — Fines & Challans module.
// Teacher: issue fines for students in assigned classes.
// Accountant: mark challans Paid.
// Administrator and Owner / Principal: issue, edit, collect and delete challans.
// Parent / Student: view challans for the linked child only.
// WhatsApp notification is triggered only after a NEW challan is saved.

(function () {
    "use strict";

    window.Pages = window.Pages || {};

    const STORAGE_KEY = "edumanage_fines";
    const REASONS = [
        "Late arrival",
        "Uniform violation",
        "Property damage",
        "Misbehaviour",
        "Library book lost",
        "Other"
    ];

    let items = loadItems();
    let editingId = null;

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
        if (window.RoleScope && typeof window.RoleScope.getRole === "function") {
            return window.RoleScope.getRole();
        }
        return window.AppConfig ? window.AppConfig.role || "" : "";
    }

    function currentUser() {
        if (window.RoleScope && typeof window.RoleScope.getUser === "function") {
            return window.RoleScope.getUser();
        }
        return window.AppConfig && window.AppConfig.currentUserData
            ? window.AppConfig.currentUserData
            : null;
    }

    function isParent() {
        return role() === "Parent / Student";
    }

    function isTeacher() {
        return role() === "Teacher";
    }

    function isAdministratorOrPrincipal() {
        return ["Administrator", "Owner / Principal"].includes(role());
    }

    function canIssue() {
        return isTeacher() || isAdministratorOrPrincipal();
    }

    function canCollect() {
        return role() === "Accountant" || isAdministratorOrPrincipal();
    }

    function canDelete() {
        return isAdministratorOrPrincipal();
    }

    function canEdit() {
        return isAdministratorOrPrincipal();
    }

    function normalizeClass(value) {
        return String(value == null ? "" : value)
            .trim()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    function allStudents() {
        if (typeof window.__getAllStudents === "function") {
            const rows = window.__getAllStudents();
            return Array.isArray(rows) ? rows : [];
        }
        if (typeof window.getStudents === "function") {
            const rows = window.getStudents();
            return Array.isArray(rows) ? rows : [];
        }
        return [];
    }

    function permittedStudents() {
        const rows = allStudents();
        if (window.RoleScope && typeof window.RoleScope.filterStudents === "function") {
            return window.RoleScope.filterStudents(rows);
        }
        // Fail closed for scoped roles when the scope helper is unavailable.
        if (isParent() || isTeacher()) return [];
        return rows.slice();
    }

    function studentById(id) {
        return allStudents().find(student => Number(student.id) === Number(id)) || null;
    }

    function linkedStudent() {
        if (window.RoleScope && typeof window.RoleScope.getLinkedStudent === "function") {
            return window.RoleScope.getLinkedStudent();
        }
        return null;
    }

    // Shared helper for other page modules.
    window.getLinkedStudent = function () {
        return linkedStudent();
    };

    function normalizeRecord(record) {
        const studentId = record.studentId == null || record.studentId === ""
            ? null
            : Number(record.studentId);
        const statusText = String(record.status || "Pending").toLowerCase();
        let status = "Pending";
        if (statusText.includes("paid") || statusText.includes("complete")) status = "Paid";
        else if (statusText.includes("draft")) status = "Draft";

        return {
            ...record,
            id: Number(record.id) || 0,
            studentId,
            name: String(record.name || record.studentName || ""),
            cls: String(record.cls || record.className || record.class || ""),
            amount: Number(record.amount) || 0,
            reason: String(record.reason || "Other"),
            date: String(record.date || record.createdAt || today()).slice(0, 10),
            status
        };
    }

    function loadItems() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.map(normalizeRecord) : [];
        } catch (error) {
            console.error("[Fines] Could not read saved challans:", error);
            return [];
        }
    }

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
            return true;
        } catch (error) {
            console.error("[Fines] Could not save challans:", error);
            return false;
        }
    }

    function nextId() {
        return items.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;
    }

    function challanNo(record) {
        return "CH-" + String(record.id).padStart(4, "0");
    }

    function money(amount) {
        return "Rs. " + Number(amount || 0).toLocaleString("en-PK", {
            maximumFractionDigits: 0
        });
    }

    function audit(action) {
        if (typeof window.logAudit === "function") {
            window.logAudit("Fines", action);
        }
    }

    function visibleItems() {
        if (isParent()) {
            const child = linkedStudent();
            if (!child) return [];

            return items.filter(record => {
                if (record.studentId != null) {
                    return Number(record.studentId) === Number(child.id);
                }
                return String(record.name || "").trim().toLowerCase() ===
                    String(child.name || "").trim().toLowerCase();
            });
        }

        if (isTeacher()) {
            if (!window.RoleScope || typeof window.RoleScope.filterStudentRecords !== "function") {
                return [];
            }
            return window.RoleScope.filterStudentRecords(items, {
                studentId: "studentId",
                studentName: "name",
                className: "cls"
            });
        }

        return items.slice();
    }

    // Public read APIs return copies scoped to the signed-in role.
    window.getFines = function () {
        return visibleItems().map(record => ({ ...record }));
    };

    window.getFinesForStudent = function (studentId) {
        return visibleItems()
            .filter(record => Number(record.studentId) === Number(studentId))
            .map(record => ({ ...record }));
    };

    function messageText(record) {
        return [
            "Assalam o Alaikum.",
            record.name + " (Class " + record.cls + ") par " + money(record.amount) + " ka fine issue hua hai.",
            "Wajah: " + record.reason,
            "Challan: " + challanNo(record),
            "Barah-e-meharbani school ke fee counter par jama karwa dein.",
            "- " + ((window.AppConfig && window.AppConfig.schoolName) || "School")
        ].join("\n");
    }

    function toWhatsAppPhone(phone) {
        let digits = String(phone || "").replace(/\D/g, "");
        if (digits.startsWith("00")) digits = digits.slice(2);
        if (/^03\d{9}$/.test(digits)) return "92" + digits.slice(1);
        if (/^3\d{9}$/.test(digits)) return "92" + digits;
        if (/^923\d{9}$/.test(digits)) return digits;
        return "";
    }

    function notifyFineIssued(record) {
        const student = studentById(record.studentId);
        const phone = toWhatsAppPhone(
            student && (
                student.phone ||
                student.parentPhone ||
                student.parent_phone ||
                student.guardianPhone ||
                student.fatherPhone
            )
        );

        if (!phone) {
            console.warn("[Fine WhatsApp] No valid parent contact number for", record.name);
            return;
        }

        if (!window.N8NBridge || typeof window.N8NBridge.send !== "function") {
            console.warn("[Fine WhatsApp] N8NBridge is not available; challan was saved but no WhatsApp alert was sent.");
            return;
        }

        try {
            Promise.resolve(window.N8NBridge.send({
                event_type: "fine_issued",
                student_name: record.name,
                parent_phone: phone,
                class_name: String(record.cls || ""),
                subject: record.reason || "Fine Issued",
                amount: Number(record.amount) || 0,
                details: messageText(record)
            })).then(function (result) {
                console.info("[Fine WhatsApp] Notification request completed:", result);
            }).catch(function (error) {
                console.error("[Fine WhatsApp] Notification request failed:", error);
            });
        } catch (error) {
            console.error("[Fine WhatsApp] Could not start notification request:", error);
        }
    }

    function html() {
        const noLinkedChild = isParent() && !linkedStudent();
        const readOnly = !canIssue() && !canCollect() && !canDelete();

        return `
            <div class="page-toolbar">
                <div class="search-box">
                    <i class="bi bi-search" aria-hidden="true"></i>
                    <input type="text" id="fnSearch" placeholder="Search student, reason or challan number..." aria-label="Search challans">
                </div>

                <select class="form-select filter-select" id="fnStatus" aria-label="Filter by payment status">
                    <option value="">All statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Paid">Paid</option>
                    <option value="Draft">Draft</option>
                </select>

                ${canIssue() ? `
                    <button type="button" class="primary-btn" id="fnAddBtn">
                        <i class="bi bi-plus-lg" aria-hidden="true"></i> Issue Fine
                    </button>
                ` : ""}
            </div>

            ${isParent() ? `
                <div class="role-scope-note mb-3">
                    <i class="bi bi-shield-lock" aria-hidden="true"></i>
                    ${noLinkedChild
                        ? "No student is linked to this account. Contact the Administrator."
                        : "Showing challans for your linked child only. This view is read-only."}
                </div>
            ` : ""}

            <div class="content-card table-card">
                <div class="card-heading">
                    <div>
                        <h5>Fines &amp; Challans</h5>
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

            ${readOnly && !isParent() ? `
                <p class="sub-text mt-2">This account has view-only access to fine records.</p>
            ` : ""}
        `;
    }

    function render() {
        const body = document.getElementById("fnRows");
        const searchInput = document.getElementById("fnSearch");
        const statusInput = document.getElementById("fnStatus");
        const count = document.getElementById("fnCount");
        if (!body || !searchInput || !statusInput || !count) return;

        const query = searchInput.value.trim().toLowerCase();
        const selectedStatus = statusInput.value;
        const rows = visibleItems().filter(record => {
            const searchText = [
                record.name,
                record.reason,
                record.cls,
                challanNo(record)
            ].join(" ").toLowerCase();
            return (!query || searchText.includes(query)) &&
                (!selectedStatus || record.status === selectedStatus);
        });

        const pendingTotal = rows
            .filter(record => record.status === "Pending")
            .reduce((sum, record) => sum + (Number(record.amount) || 0), 0);

        count.textContent = rows.length + " challan(s) · Pending total " + money(pendingTotal);

        if (!rows.length) {
            body.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-state">No fine or challan records are available in this view.</td>
                </tr>
            `;
            return;
        }

        body.innerHTML = rows.slice()
            .sort((a, b) => Number(b.id) - Number(a.id))
            .map(record => {
                const actions = [];

                if (!isParent()) {
                    actions.push(`
                        <button type="button" class="icon-btn" data-fn-preview="${Number(record.id)}" title="View message" aria-label="View message">
                            <i class="bi bi-chat-left-text" aria-hidden="true"></i>
                        </button>
                    `);
                }

                if (canEdit() && record.status === "Pending") {
                    actions.push(`
                        <button type="button" class="icon-btn" data-fn-edit="${Number(record.id)}" title="Edit challan" aria-label="Edit challan">
                            <i class="bi bi-pencil-square" aria-hidden="true"></i>
                        </button>
                    `);
                }

                if (canCollect() && record.status === "Pending") {
                    actions.push(`
                        <button type="button" class="icon-btn" data-fn-paid="${Number(record.id)}" title="Mark Paid" aria-label="Mark Paid">
                            <i class="bi bi-check-circle" aria-hidden="true"></i>
                        </button>
                    `);
                }

                if (canDelete()) {
                    actions.push(`
                        <button type="button" class="icon-btn" data-fn-delete="${Number(record.id)}" title="Delete challan" aria-label="Delete challan">
                            <i class="bi bi-trash" aria-hidden="true"></i>
                        </button>
                    `);
                }

                const badgeClass = record.status === "Paid" ? "paid" :
                    record.status === "Draft" ? "pending" : "pending";

                return `
                    <tr>
                        <td>${esc(challanNo(record))}</td>
                        <td>
                            <strong>${esc(record.name)}</strong><br>
                            <small>Class ${esc(record.cls)}</small>
                        </td>
                        <td>${esc(record.reason)}</td>
                        <td>${money(record.amount)}</td>
                        <td>${esc(record.date || "—")}</td>
                        <td><span class="status-badge ${badgeClass}">${esc(record.status)}</span></td>
                        <td class="text-end text-nowrap">
                            ${actions.join("") || '<span class="text-muted small">Read only</span>'}
                        </td>
                    </tr>
                `;
            }).join("");
    }

    function ensureModals() {
        if (document.getElementById("fnModal")) return;

        document.body.insertAdjacentHTML("beforeend", `
            <div class="modal fade" id="fnModal" tabindex="-1" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title" id="fnModalTitle">Issue Fine / Challan</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <form id="fnForm" novalidate>
                            <div class="modal-body">
                                <div class="row g-3">
                                    <div class="col-12">
                                        <label class="form-label" for="fnStudent">Student</label>
                                        <select class="form-select" id="fnStudent" required></select>
                                    </div>
                                    <div class="col-md-8">
                                        <label class="form-label" for="fnReason">Reason</label>
                                        <select class="form-select" id="fnReason">
                                            ${REASONS.map(reason => `<option value="${esc(reason)}">${esc(reason)}</option>`).join("")}
                                        </select>
                                    </div>
                                    <div class="col-md-4">
                                        <label class="form-label" for="fnAmount">Amount (Rs.)</label>
                                        <input type="number" min="1" step="1" class="form-control" id="fnAmount" required>
                                    </div>
                                    <div class="col-12">
                                        <label class="form-label" for="fnPreview">Message Preview</label>
                                        <pre class="hw-preview" id="fnPreview"></pre>
                                        <p class="form-text mb-0">WhatsApp notification is triggered only when a new challan is issued, not when an existing challan is edited.</p>
                                    </div>
                                </div>
                                <div class="text-danger small mt-2" id="fnError" role="alert" hidden></div>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
                                <button type="submit" class="primary-btn" id="fnSubmitBtn">Issue Challan</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>

            <div class="modal fade" id="fnPreviewModal" tabindex="-1" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Challan Message</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body">
                            <div id="fnPreviewContact" class="sub-text mb-2"></div>
                            <pre class="hw-preview" id="fnPreviewMessage"></pre>
                            <p class="form-text mb-0">This is a message preview. It is not sent from this preview window.</p>
                        </div>
                    </div>
                </div>
            </div>
        `);

        const modal = document.getElementById("fnModal");
        const form = document.getElementById("fnForm");
        const studentSelect = document.getElementById("fnStudent");
        const reasonSelect = document.getElementById("fnReason");
        const amountInput = document.getElementById("fnAmount");
        const errorBox = document.getElementById("fnError");
        const title = document.getElementById("fnModalTitle");
        const submitButton = document.getElementById("fnSubmitBtn");

        function fillStudentOptions() {
            const list = permittedStudents();
            studentSelect.innerHTML = list.map(student => `
                <option value="${Number(student.id)}">${esc(student.name)} (Class ${esc(student.cls)})</option>
            `).join("");

            if (!list.length) {
                studentSelect.innerHTML = '<option value="">No student in your permitted scope</option>';
            }
        }

        function currentDraft() {
            const student = studentById(Number(studentSelect.value));
            if (!student) return null;
            const allowedStudent = permittedStudents().some(item =>
                Number(item.id) === Number(student.id)
            );
            if (!allowedStudent) return null;

            return {
                studentId: Number(student.id),
                name: String(student.name || ""),
                cls: String(student.cls || student.className || ""),
                reason: reasonSelect.value,
                amount: Number(amountInput.value) || 0
            };
        }

        function updatePreview() {
            const draft = currentDraft();
            const preview = document.getElementById("fnPreview");
            if (!preview) return;
            preview.textContent = draft
                ? messageText({ ...draft, id: editingId || 0 })
                : "Select a student to prepare a message.";
        }

        form.addEventListener("input", updatePreview);
        form.addEventListener("change", updatePreview);

        modal.addEventListener("show.bs.modal", function () {
            form.reset();
            form.classList.remove("was-validated");
            errorBox.hidden = true;
            fillStudentOptions();

            const record = editingId == null
                ? null
                : visibleItems().find(item => Number(item.id) === Number(editingId));

            if (record && canEdit() && record.status === "Pending") {
                title.textContent = "Edit Challan " + challanNo(record);
                submitButton.textContent = "Save Changes";
                studentSelect.value = String(record.studentId);
                reasonSelect.value = record.reason;
                amountInput.value = String(record.amount);
            } else {
                editingId = null;
                title.textContent = "Issue Fine / Challan";
                submitButton.textContent = "Issue Challan";
            }

            updatePreview();
        });

        modal.addEventListener("hidden.bs.modal", function () {
            editingId = null;
        });

        form.addEventListener("submit", function (event) {
            event.preventDefault();
            errorBox.hidden = true;

            const isEditing = editingId != null;
            if (isEditing ? !canEdit() : !canIssue()) return;

            if (!form.checkValidity()) {
                form.classList.add("was-validated");
                return;
            }

            const draft = currentDraft();
            const amount = Number(amountInput.value);
            if (!draft || !Number.isFinite(amount) || amount <= 0) {
                errorBox.textContent = "Select a valid student and enter an amount greater than zero.";
                errorBox.hidden = false;
                return;
            }

            if (isEditing) {
                const record = visibleItems().find(item => Number(item.id) === Number(editingId));
                if (!record || !canEdit() || record.status !== "Pending") {
                    errorBox.textContent = "This challan is no longer available for editing.";
                    errorBox.hidden = false;
                    return;
                }

                const previous = { ...record };
                Object.assign(record, draft, {
                    updatedAt: new Date().toISOString(),
                    updatedBy: (window.AppConfig && window.AppConfig.currentUser) || role()
                });

                if (!save()) {
                    Object.assign(record, previous);
                    errorBox.textContent = "The challan changes could not be saved in this browser.";
                    errorBox.hidden = false;
                    return;
                }

                audit(challanNo(record) + " edited by " + role());
                editingId = null;
                bootstrap.Modal.getOrCreateInstance(modal).hide();
                render();
                return;
            }

            const user = currentUser();
            const record = {
                id: nextId(),
                ...draft,
                date: today(),
                status: "Pending",
                by: (window.AppConfig && window.AppConfig.currentUser) || "School staff",
                createdById: user ? Number(user.id) : null,
                createdAt: new Date().toISOString()
            };

            items.push(record);
            if (!save()) {
                items = items.filter(item => Number(item.id) !== Number(record.id));
                errorBox.textContent = "The challan could not be saved in this browser.";
                errorBox.hidden = false;
                return;
            }

            audit(
                challanNo(record) + ": " + record.name + " — " +
                money(record.amount) + " fine issued (" + record.reason + ")"
            );

            // Only the creation branch calls the WhatsApp notification bridge.
            notifyFineIssued(record);
            bootstrap.Modal.getOrCreateInstance(modal).hide();
            render();
        });
    }

    function openIssueModal() {
        editingId = null;
        const modal = document.getElementById("fnModal");
        if (modal) bootstrap.Modal.getOrCreateInstance(modal).show();
    }

    function openEditModal(record) {
        if (!canEdit() || !record || record.status !== "Pending") return;
        editingId = Number(record.id);
        const modal = document.getElementById("fnModal");
        if (modal) bootstrap.Modal.getOrCreateInstance(modal).show();
    }

    function init() {
        ensureModals();

        const addButton = document.getElementById("fnAddBtn");
        if (addButton) {
            addButton.addEventListener("click", function () {
                if (!canIssue()) return;
                if (!permittedStudents().length) {
                    alert("No student is available in your permitted classes.");
                    return;
                }
                openIssueModal();
            });
        }

        const search = document.getElementById("fnSearch");
        const status = document.getElementById("fnStatus");
        if (search) search.addEventListener("input", render);
        if (status) status.addEventListener("change", render);

        const body = document.getElementById("fnRows");
        if (body) {
            body.addEventListener("click", function (event) {
                const target = event.target && event.target.closest
                    ? event.target.closest("button[data-fn-preview], button[data-fn-edit], button[data-fn-paid], button[data-fn-delete]")
                    : null;
                if (!target) return;

                const id = Number(
                    target.dataset.fnPreview ||
                    target.dataset.fnEdit ||
                    target.dataset.fnPaid ||
                    target.dataset.fnDelete
                );

                // Always resolve the record through the current role's visible scope.
                const record = visibleItems().find(item => Number(item.id) === id);
                if (!record) return;

                if (target.dataset.fnPreview) {
                    if (isParent()) return;
                    const student = studentById(record.studentId);
                    const phone = student && (
                        student.phone || student.parentPhone || student.parent_phone || student.guardianPhone
                    );
                    const contact = document.getElementById("fnPreviewContact");
                    const message = document.getElementById("fnPreviewMessage");
                    if (contact) contact.textContent = "Parent contact: " + (phone || "Not provided");
                    if (message) message.textContent = messageText(record);
                    bootstrap.Modal.getOrCreateInstance(document.getElementById("fnPreviewModal")).show();
                    return;
                }

                if (target.dataset.fnEdit) {
                    openEditModal(record);
                    return;
                }

                if (target.dataset.fnPaid) {
                    if (!canCollect() || record.status !== "Pending") return;
                    const previous = { ...record };
                    record.status = "Paid";
                    record.paidOn = today();
                    record.paidBy = (window.AppConfig && window.AppConfig.currentUser) || role();

                    if (!save()) {
                        Object.assign(record, previous);
                        alert("The payment status could not be saved.");
                        return;
                    }

                    audit(challanNo(record) + " marked Paid by " + role());
                    render();
                    return;
                }

                if (target.dataset.fnDelete) {
                    if (!canDelete()) return;
                    if (!confirm("Delete challan " + challanNo(record) + "? This action cannot be undone.")) return;

                    const previousItems = items;
                    items = items.filter(item => Number(item.id) !== id);
                    if (!save()) {
                        items = previousItems;
                        alert("The challan could not be deleted from browser storage.");
                        return;
                    }

                    audit(challanNo(record) + " deleted by " + role());
                    render();
                }
            });
        }

        render();
    }

    window.Pages.fines = {
        html,
        init
    };

})();
