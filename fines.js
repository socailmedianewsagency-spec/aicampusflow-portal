
// AI Campus Flow — Fines & Challans module.
// Teacher: issue challans for students in assigned classes.
// One challan can go to a student, chosen students, whole classes or the
// whole school. Every student gets a separate record, so it shows in that
// student's profile and is approved and paid on its own.
// Accountant: mark challans Paid.
// Administrator and Owner / Principal: issue, edit, collect and delete challans.
// Parent / Student: view and approve challans of the linked child only.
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
        "Event / Party",
        "Other"
    ];

    let items = loadItems();
    let editingId = null;

    const PAGE_SIZE = 200;
    let rowLimit = PAGE_SIZE;

    function esc(value) {
        const node = document.createElement("div");
        node.textContent = value == null ? "" : String(value);
        return node.innerHTML;
    }

    function today() {
        return window.PKTime.todayKey();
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
            note: String(record.note || ""),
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

    function cloudMode() {
        return !!(window.AICF && window.AICF.enabled);
    }

    // First free id for `count` new challans. Teachers cannot see other
    // classes' challans, so in cloud mode ids are time-based (as students).
    function nextId(count) {
        const max = items.reduce((top, row) => Math.max(top, Number(row.id) || 0), 0);
        if (!cloudMode()) return max + 1;
        const used = new Set(items.map(row => Number(row.id)));
        let start = Date.now();
        for (let i = 0; i < count; i++) {
            if (used.has(start + i)) {
                start = start + i + 1;
                i = -1;
            }
        }
        return start;
    }

    // Old challans: CH-0001. Time-based ids are shortened: CH-MJ8K2Q4A.
    function challanNo(record) {
        const id = Number(record.id) || 0;
        return "CH-" + (id >= 1e12
            ? id.toString(36).toUpperCase()
            : String(id).padStart(4, "0"));
    }

    function isApproved(record) {
        return record.parentStatus === "Approved";
    }

    function approvalText(record) {
        if (isApproved(record)) return "Approved by parent";
        return record.status === "Pending" ? "Waiting for parent approval" : "";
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
        return visibleItems().map(publicCopy);
    };

    function publicCopy(record) {
        return {
            ...record,
            challan: challanNo(record),
            approvalText: approvalText(record),
            canApprove: canApprove(record)
        };
    }

    // ---------- Parent approval ----------

    function canApprove(record) {
        const child = isParent() ? linkedStudent() : null;
        return !!child &&
            Number(record.studentId) === Number(child.id) &&
            record.status === "Pending" &&
            !isApproved(record);
    }

    // The parent cannot write to the fines table. In cloud mode the
    // approve_challan database function checks the child and records it.
    window.approveChallan = async function (id) {
        const record = visibleItems().find(item => Number(item.id) === Number(id));
        if (!record || !canApprove(record)) {
            return { ok: false, message: "This challan cannot be approved." };
        }

        let approval = {
            parentStatus: "Approved",
            approvedAt: new Date().toISOString(),
            approvedBy: (window.AppConfig && window.AppConfig.currentUser) || "Parent"
        };

        if (!cloudMode()) {
            Object.assign(record, approval);
            save();
        } else {
            try {
                const { data, error } = await window.AICF.client.rpc(
                    "approve_challan", { p_local_id: String(record.id) }
                );
                if (error) throw error;
                approval = {
                    parentStatus: data.parentStatus,
                    approvedAt: data.approvedAt,
                    approvedBy: data.approvedBy
                };
            } catch (error) {
                console.error("[Fines] Approval failed:", error);
                return {
                    ok: false,
                    message: error && error.code === "PGRST202"
                        ? "Approval is not set up on the school server yet. Please contact the school."
                        : "The approval could not be saved: " + ((error && error.message) || "try again.")
                };
            }

            // Already saved on the server: update this device's copy only.
            Object.assign(record, approval);
            const state = window.AICF.state;
            state.applying = true;
            try { save(); } finally { state.applying = false; }
            state.lastApp[STORAGE_KEY] = JSON.parse(JSON.stringify(items));
        }

        render();
        return { ok: true };
    };

    window.getFinesForStudent = function (studentId) {
        return visibleItems()
            .filter(record => Number(record.studentId) === Number(studentId))
            .map(publicCopy);
    };

    function messageText(record) {
        return [
            "Assalam o Alaikum.",
            record.name + " (Class " + record.cls + ") par " + money(record.amount) + " ka challan issue hua hai.",
            "Wajah: " + record.reason,
            record.note ? "Tafseel: " + record.note : "",
            record.id ? "Challan: " + challanNo(record) : "",
            "Parent app mein Fines & Challans khol kar challan approve karein.",
            "Barah-e-meharbani school ke fee counter par jama karwa dein.",
            "- " + ((window.AppConfig && window.AppConfig.schoolName) || "School")
        ].filter(Boolean).join("\n");
    }

    function toWhatsAppPhone(phone) {
        let digits = String(phone || "").replace(/\D/g, "");
        if (digits.startsWith("00")) digits = digits.slice(2);
        if (/^03\d{9}$/.test(digits)) return "92" + digits.slice(1);
        if (/^3\d{9}$/.test(digits)) return "92" + digits;
        if (/^923\d{9}$/.test(digits)) return digits;
        return "";
    }

    function parentPhone(student) {
        return toWhatsAppPhone(
            student && (
                student.phone ||
                student.parentPhone ||
                student.parent_phone ||
                student.guardianPhone ||
                student.fatherPhone
            )
        );
    }

    function eventPayload(record, phone) {
        return {
            event_type: "fine_issued",
            student_name: record.name,
            parent_phone: phone,
            class_name: String(record.cls || ""),
            subject: record.reason || "Fine Issued",
            amount: Number(record.amount) || 0,
            details: messageText(record)
        };
    }

    // ---------- WhatsApp for many challans ----------
    // Sent one by one with a gap. The waiting list is kept for this tab, so
    // it continues if the page refreshes. An id leaves the list before it is
    // sent: a parent never gets the same challan twice.

    const QUEUE_KEY = "aicf_challan_whatsapp";
    const QUEUE_GAP = 1500;
    let queueRunning = false;

    function readQueue() {
        try {
            const queue = JSON.parse(sessionStorage.getItem(QUEUE_KEY) || "null");
            return queue && Array.isArray(queue.ids) ? queue : { ids: [], sent: 0, failed: 0 };
        } catch (error) {
            return { ids: [], sent: 0, failed: 0 };
        }
    }

    function writeQueue(queue) {
        try { sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); } catch (error) {}
    }

    function showQueue() {
        const box = document.getElementById("fnQueue");
        if (!box) return;
        const queue = readQueue();
        const total = queue.ids.length + queue.sent + queue.failed;
        box.hidden = !total;
        box.textContent = queue.ids.length
            ? "WhatsApp: " + queue.sent + " of " + total + " sent. Keep this tab open."
            : "WhatsApp finished: " + queue.sent + " sent" +
                (queue.failed ? ", " + queue.failed + " not sent." : ".");
    }

    async function runQueue() {
        if (queueRunning || !readQueue().ids.length) return;
        queueRunning = true;
        while (readQueue().ids.length && canIssue()) {
            const queue = readQueue();
            const id = queue.ids.shift();
            writeQueue(queue);

            const record = items.find(item => Number(item.id) === Number(id));
            const phone = record && parentPhone(studentById(record.studentId));
            let ok = false;
            try {
                if (phone) {
                    const answer = await window.AICF.invoke("school-events", eventPayload(record, phone));
                    ok = !!answer && answer.ok !== false && answer.success !== false;
                }
            } catch (error) {
                console.error("[Fine WhatsApp]", error);
            }

            const after = readQueue();
            after[ok ? "sent" : "failed"]++;
            writeQueue(after);
            showQueue();
            await new Promise(resolve => setTimeout(resolve, QUEUE_GAP));
        }
        queueRunning = false;
    }

    function queueNotifications(records) {
        if (!window.N8NBridge || !window.N8NBridge.isConfigured()) {
            alert("Challans are saved, but WhatsApp alerts are switched off or not set up.");
            return;
        }
        const queue = readQueue();
        const fresh = queue.ids.length ? queue : { ids: [], sent: 0, failed: 0 };
        fresh.ids = fresh.ids.concat(records.map(record => record.id));
        writeQueue(fresh);
        showQueue();
        // Upload the challans before telling parents about them.
        Promise.resolve(window.AICF.flush()).then(runQueue);
    }

    // Continue after a refresh, once the user is back in the app.
    setTimeout(runQueue, 6000);

    function notifyFineIssued(record) {
        const phone = parentPhone(studentById(record.studentId));

        if (!phone) {
            console.warn("[Fine WhatsApp] No valid parent contact number for", record.name);
            return;
        }

        if (!window.N8NBridge || typeof window.N8NBridge.send !== "function") {
            console.warn("[Fine WhatsApp] N8NBridge is not available; challan was saved but no WhatsApp alert was sent.");
            return;
        }

        try {
            Promise.resolve(window.N8NBridge.send(eventPayload(record, phone))).then(function (result) {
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
                    <option value="waiting">Waiting for approval</option>
                    <option value="approved">Approved by parent</option>
                    <option value="Paid">Paid</option>
                    <option value="Draft">Draft</option>
                </select>

                ${canIssue() ? `
                    <button type="button" class="primary-btn" id="fnAddBtn">
                        <i class="bi bi-plus-lg" aria-hidden="true"></i> Issue Challan
                    </button>
                ` : ""}
            </div>

            ${isParent() ? `
                <div class="role-scope-note mb-3">
                    <i class="bi bi-shield-lock" aria-hidden="true"></i>
                    ${noLinkedChild
                        ? "No student is linked to this account. Contact the Administrator."
                        : "Showing challans for your linked child only. Use Approve to accept a challan."}
                </div>
            ` : ""}

            <div class="role-scope-note mb-3" id="fnQueue" role="status" hidden></div>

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
                record.note,
                record.cls,
                challanNo(record)
            ].join(" ").toLowerCase();
            return (!query || searchText.includes(query)) &&
                (
                    !selectedStatus ||
                    record.status === selectedStatus ||
                    (selectedStatus === "approved" && isApproved(record)) ||
                    (selectedStatus === "waiting" &&
                        record.status === "Pending" && !isApproved(record))
                );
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

        const batchSizes = {};
        items.forEach(record => {
            if (record.batchId && record.status === "Pending") {
                batchSizes[record.batchId] = (batchSizes[record.batchId] || 0) + 1;
            }
        });

        body.innerHTML = rows.slice()
            .sort((a, b) => Number(b.id) - Number(a.id))
            .slice(0, rowLimit)
            .map(record => {
                const actions = [];

                if (canApprove(record)) {
                    actions.push(`
                        <button type="button" class="primary-btn small-btn" data-fn-approve="${Number(record.id)}">
                            <i class="bi bi-check2-circle" aria-hidden="true"></i> Approve
                        </button>
                    `);
                }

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

                    if (record.status === "Pending" && batchSizes[record.batchId] > 1) {
                        actions.push(`
                            <button type="button" class="icon-btn" data-fn-delete-batch="${Number(record.id)}"
                                title="Delete all ${batchSizes[record.batchId]} unpaid challans issued together"
                                aria-label="Delete all ${batchSizes[record.batchId]} unpaid challans issued together">
                                <i class="bi bi-trash3-fill" aria-hidden="true"></i> ${batchSizes[record.batchId]}
                            </button>
                        `);
                    }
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
                        <td>
                            ${esc(record.reason)}
                            ${record.note ? `<div class="sub-text" style="white-space:pre-line;overflow-wrap:anywhere;max-width:280px">${esc(record.note)}</div>` : ""}
                        </td>
                        <td>${money(record.amount)}</td>
                        <td>${esc(record.date || "—")}</td>
                        <td><span class="status-badge ${badgeClass}">${esc(record.status)}</span>
                            <div class="sub-text">${esc(approvalText(record))}</div>
                        </td>
                        <td class="text-end text-nowrap">
                            ${actions.join("") || '<span class="text-muted small">Read only</span>'}
                        </td>
                    </tr>
                `;
            }).join("") + (rows.length > rowLimit ? `
                <tr>
                    <td colspan="7" class="text-center">
                        <button type="button" class="outline-btn small-btn" data-fn-more="1">
                            Show more (${rows.length - rowLimit} left)
                        </button>
                    </td>
                </tr>
            ` : "");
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
                                    <div class="col-12" id="fnTargetWrap">
                                        <label class="form-label" for="fnTarget">Issue To</label>
                                        <select class="form-select" id="fnTarget">
                                            <option value="one">One student</option>
                                            <option value="many">Selected students</option>
                                            <option value="class">Whole class</option>
                                            <option value="school">Whole school</option>
                                        </select>
                                    </div>
                                    <div class="col-12" id="fnStudentWrap">
                                        <label class="form-label" for="fnStudent">Student</label>
                                        <select class="form-select" id="fnStudent" required></select>
                                    </div>
                                    <div class="col-12" id="fnPickWrap" hidden>
                                        <input type="text" class="form-control mb-2" id="fnPickSearch"
                                            placeholder="Search name, class or roll no..." aria-label="Search students">
                                        <div id="fnPickList" class="border rounded p-2" style="max-height:190px;overflow-y:auto"></div>
                                    </div>
                                    <div class="col-12" id="fnCountWrap" hidden>
                                        <div class="role-scope-note mb-0" id="fnTargetCount" role="status"></div>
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
                                        <label class="form-label" for="fnNote" id="fnNoteLabel">Note</label>
                                        <textarea class="form-control" id="fnNote" rows="3" maxlength="500"
                                            placeholder="Write what this challan is for..."></textarea>
                                    </div>
                                    <div class="col-12" id="fnNotifyWrap">
                                        <div class="form-check">
                                            <input type="checkbox" class="form-check-input" id="fnNotify">
                                            <label class="form-check-label" for="fnNotify" id="fnNotifyLabel"></label>
                                        </div>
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
        const targetSelect = document.getElementById("fnTarget");
        const pickSearch = document.getElementById("fnPickSearch");
        const pickList = document.getElementById("fnPickList");
        const noteInput = document.getElementById("fnNote");
        const notifyInput = document.getElementById("fnNotify");

        // Ticked student ids / class names; kept while the search changes.
        let picked = new Set();
        let submitting = false;

        function target() {
            return editingId != null ? "one" : targetSelect.value;
        }

        function studentClass(student) {
            return normalizeClass(student.cls || student.className);
        }

        function targetStudents() {
            const list = permittedStudents();
            if (target() === "school") return isAdministratorOrPrincipal() ? list : [];
            if (target() === "class") return list.filter(student => picked.has(studentClass(student)));
            if (target() === "many") return list.filter(student => picked.has(String(student.id)));
            return list.filter(student => Number(student.id) === Number(studentSelect.value));
        }

        function fillPickList() {
            const query = pickSearch.value.trim().toLowerCase();
            let rows;

            if (target() === "class") {
                const counts = new Map();
                permittedStudents().forEach(student => {
                    const cls = studentClass(student);
                    counts.set(cls, (counts.get(cls) || 0) + 1);
                });
                rows = Array.from(counts.keys())
                    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
                    .map(cls => [cls, "Class " + cls + " (" + counts.get(cls) +
                        (counts.get(cls) === 1 ? " student)" : " students)")]);
            } else {
                rows = permittedStudents()
                    .filter(student => !query || [student.name, student.father, "class " + student.cls, student.roll]
                        .join(" ").toLowerCase().includes(query))
                    .map(student => [String(student.id), student.name + " (Class " + student.cls + ")"]);
            }

            pickList.innerHTML = rows.map(([value, label], index) => `
                <div class="form-check">
                    <input type="checkbox" class="form-check-input" id="fnPick${index}"
                        data-pick="${esc(value).replace(/"/g, "&quot;")}" ${picked.has(value) ? "checked" : ""}>
                    <label class="form-check-label" for="fnPick${index}">${esc(label)}</label>
                </div>
            `).join("") || '<span class="sub-text">No student found.</span>';
        }

        function showTarget() {
            const mode = target();
            const editing = editingId != null;
            document.getElementById("fnTargetWrap").hidden = editing;
            document.getElementById("fnStudentWrap").hidden = mode !== "one";
            studentSelect.disabled = mode !== "one";
            document.getElementById("fnPickWrap").hidden = mode !== "many" && mode !== "class";
            pickSearch.hidden = mode !== "many";
            document.getElementById("fnCountWrap").hidden = mode === "one";
            document.getElementById("fnNotifyWrap").hidden = editing;
            if (mode === "many" || mode === "class") fillPickList();
        }

        function showCounts() {
            const list = targetStudents();
            const amount = Number(amountInput.value) || 0;
            const phones = list.filter(student => parentPhone(student)).length;
            document.getElementById("fnTargetCount").textContent =
                list.length + (list.length === 1 ? " student" : " students") +
                " · Total " + money(list.length * amount);
            document.getElementById("fnNotifyLabel").textContent =
                "Send WhatsApp to parents (" + phones + " of " + list.length + " have a valid number)";
            const needNote = reasonSelect.value === "Other";
            noteInput.required = needNote;
            document.getElementById("fnNoteLabel").textContent = needNote
                ? "Note (required for Other)"
                : "Note (optional)";
        }

        targetSelect.addEventListener("change", function () {
            picked = new Set();
            pickSearch.value = "";
            // Many messages at once is a choice, never automatic.
            notifyInput.checked = target() === "one";
            showTarget();
        });

        pickSearch.addEventListener("input", fillPickList);

        pickList.addEventListener("change", function (event) {
            const value = event.target.dataset.pick;
            if (event.target.checked) picked.add(value);
            else picked.delete(value);
        });

        function fillStudentOptions() {
            const list = permittedStudents();
            studentSelect.innerHTML = list.map(student => `
                <option value="${Number(student.id)}">${esc(student.name)} (Class ${esc(student.cls)})</option>
            `).join("");

            if (!list.length) {
                studentSelect.innerHTML = '<option value="">No student in your permitted scope</option>';
            }
        }

        function draftFor(student) {
            if (!student) return null;

            return {
                studentId: Number(student.id),
                name: String(student.name || ""),
                cls: String(student.cls || student.className || ""),
                reason: reasonSelect.value,
                note: noteInput.value.trim(),
                amount: Number(amountInput.value) || 0
            };
        }

        function updatePreview() {
            showCounts();
            const draft = draftFor(targetStudents()[0]);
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
            submitting = false;
            picked = new Set();
            fillStudentOptions();
            Array.from(targetSelect.options).forEach(option => {
                if (option.value !== "school") return;
                option.hidden = option.disabled = !isAdministratorOrPrincipal();
            });

            const record = editingId == null
                ? null
                : visibleItems().find(item => Number(item.id) === Number(editingId));

            if (record && canEdit() && record.status === "Pending") {
                title.textContent = "Edit Challan " + challanNo(record);
                submitButton.textContent = "Save Changes";
                studentSelect.value = String(record.studentId);
                reasonSelect.value = record.reason;
                noteInput.value = record.note;
                amountInput.value = String(record.amount);
            } else {
                editingId = null;
                title.textContent = "Issue Fine / Challan";
                submitButton.textContent = "Issue Challan";
                notifyInput.checked = true;
            }

            showTarget();
            updatePreview();
        });

        modal.addEventListener("hidden.bs.modal", function () {
            editingId = null;
        });

        form.addEventListener("submit", function (event) {
            event.preventDefault();
            errorBox.hidden = true;

            const isEditing = editingId != null;
            if (submitting) return;
            if (isEditing ? !canEdit() : !canIssue()) return;

            if (!form.checkValidity()) {
                form.classList.add("was-validated");
                return;
            }

            if (noteInput.required && !noteInput.value.trim()) {
                errorBox.textContent = "Write in the note what this challan is for.";
                errorBox.hidden = false;
                noteInput.focus();
                return;
            }

            const chosen = targetStudents();
            const draft = draftFor(chosen[0]);
            const amount = Number(amountInput.value);
            if (!draft || !Number.isFinite(amount) || amount <= 0) {
                errorBox.textContent = "Select at least one student and enter an amount greater than zero.";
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
                // The parent approved the old details, so ask again.
                const changed = ["studentId", "reason", "note", "amount"]
                    .some(key => record[key] !== draft[key]);
                Object.assign(record, draft, changed ? {
                    parentStatus: "",
                    approvedAt: "",
                    approvedBy: ""
                } : {}, {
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

            if (chosen.length > 1 && !confirm(
                "Issue a challan of " + money(amount) + " to " + chosen.length +
                " students?\nTotal: " + money(amount * chosen.length)
            )) return;

            const user = currentUser();
            const firstId = nextId(chosen.length);
            const shared = {
                date: today(),
                status: "Pending",
                by: (window.AppConfig && window.AppConfig.currentUser) || "School staff",
                createdById: user ? Number(user.id) : null,
                createdAt: new Date().toISOString()
            };
            if (chosen.length > 1) shared.batchId = "B" + firstId;

            const records = chosen.map((student, index) => ({
                id: firstId + index,
                ...draftFor(student),
                ...shared
            }));
            const record = records[0];
            const previousItems = items;

            items = items.concat(records);
            if (!save()) {
                items = previousItems;
                errorBox.textContent = "The challan could not be saved in this browser.";
                errorBox.hidden = false;
                return;
            }

            submitting = true;

            audit(records.length > 1
                ? records.length + " challans issued: " + money(record.amount) +
                    " each (" + record.reason + ")"
                : challanNo(record) + ": " + record.name + " — " +
                money(record.amount) + " fine issued (" + record.reason + ")"
            );

            // Only the creation branch calls the WhatsApp notification bridge.
            if (notifyInput.checked) {
                if (records.length > 1) queueNotifications(records);
                else notifyFineIssued(record);
            }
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
        const renderFromTop = function () {
            rowLimit = PAGE_SIZE;
            render();
        };
        if (search) search.addEventListener("input", renderFromTop);
        if (status) status.addEventListener("change", renderFromTop);
        rowLimit = PAGE_SIZE;
        showQueue();

        const body = document.getElementById("fnRows");
        if (body) {
            body.addEventListener("click", function (event) {
                if (event.target.closest("[data-fn-more]")) {
                    rowLimit += PAGE_SIZE;
                    render();
                    return;
                }

                const target = event.target && event.target.closest
                    ? event.target.closest("button[data-fn-preview], button[data-fn-edit], button[data-fn-paid], button[data-fn-delete], button[data-fn-approve], button[data-fn-delete-batch]")
                    : null;
                if (!target) return;

                const id = Number(
                    target.dataset.fnPreview ||
                    target.dataset.fnEdit ||
                    target.dataset.fnPaid ||
                    target.dataset.fnDelete ||
                    target.dataset.fnApprove ||
                    target.dataset.fnDeleteBatch
                );

                // Always resolve the record through the current role's visible scope.
                const record = visibleItems().find(item => Number(item.id) === id);
                if (!record) return;

                if (target.dataset.fnApprove) {
                    target.disabled = true;
                    window.approveChallan(id).then(result => {
                        if (result.ok) return;
                        target.disabled = false;
                        alert(result.message);
                    });
                    return;
                }

                if (target.dataset.fnDeleteBatch) {
                    if (!canDelete() || !record.batchId) return;
                    const inBatch = item =>
                        item.batchId === record.batchId && item.status === "Pending";
                    const total = items.filter(inBatch).length;
                    if (!confirm("Delete all " + total + " unpaid challans issued together for \"" +
                        record.reason + "\"? Paid challans stay. This cannot be undone.")) return;

                    const before = items;
                    items = items.filter(item => !inBatch(item));
                    if (!save()) {
                        items = before;
                        alert("The challans could not be deleted from browser storage.");
                        return;
                    }

                    audit(total + " unpaid challans (" + record.reason + ") deleted by " + role());
                    render();
                    return;
                }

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
