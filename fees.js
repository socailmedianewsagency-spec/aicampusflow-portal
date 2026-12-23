// Fee Management page module — Step 18
// Role scope + ReminderRules wiring + manual number retry.

(function () {

    window.Pages = window.Pages || {};

    function esc(text) {
        const d = document.createElement("div");
        d.textContent = text == null ? "" : String(text);
        return d.innerHTML;
    }

    // ---------- Monthly Fee ----------

    function monthlyFee(cls) {

        if (cls === "Nursery" || cls === "Prep") {
            return 1500;
        }

        const n = Number(String(cls).split("-")[0]);

        if (n <= 5) return 2000;

        if (n <= 8) return 2500;

        return 3000;
    }

    window.monthlyFee = monthlyFee;

    // The fee allotted to this student. Older records without one
    // keep using the class default above.
    function hasAllottedFee(student) {
        const value = student && student.allottedFee;
        return value != null && value !== "" &&
            Number.isFinite(Number(value)) && Number(value) >= 0;
    }

    function studentFee(student) {
        return hasAllottedFee(student)
            ? Number(student.allottedFee)
            : monthlyFee(student && student.cls);
    }

    window.hasAllottedFee = hasAllottedFee;
    window.studentFee = studentFee;

    function rs(amount) {
        return "Rs. " + Number(amount || 0).toLocaleString("en-PK");
    }

    function nowText() {
        return window.PKTime.format(
            new Date(),
            {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
            },
            "en-PK"
        );
    }

    // ---------- Month-aware due date wording ----------

    // "1 January 2027" — the next fee due date in Pakistan time.
    function nextDueText() {
        return window.PKTime.format(
            window.PKTime.nextDueKey(),
            { day: "numeric", month: "long", year: "numeric" },
            "en-GB"
        );
    }

    // How far the next due date is from today: "kal", "aaj" or "N din baad".
    function dueWhenText() {
        const today = window.PKTime.todayKey();
        const due = window.PKTime.nextDueKey();
        if (due === today) return "aaj";
        if (window.PKTime.addDays(today, 1) === due) return "kal";
        let n = 0;
        let d = today;
        while (d < due && n < 40) { d = window.PKTime.addDays(d, 1); n++; }
        return n + " din baad";
    }

    function validPhone(phone) {
        return Boolean(toWhatsAppPhone(phone));
    }

    // Pakistan mobile ko Wapio/n8n international format mein convert karo.
    function toWhatsAppPhone(phone) {
        const digits = String(phone || "").replace(/\D/g, "");

        if (/^03\d{9}$/.test(digits)) return "92" + digits.slice(1);
        if (/^3\d{9}$/.test(digits)) return "92" + digits;
        if (/^923\d{9}$/.test(digits)) return digits;

        return "";
    }

    // ---------- Role Helpers ----------

    function scope() {
        return window.RoleScope || null;
    }

    function isParent() {
        return !!(
            scope() &&
            scope().isParent()
        );
    }

    function canManage() {
        return !scope() || scope().canManageFees();
    }

    function linkedChild() {
        return scope() && typeof scope().getLinkedStudent === "function"
            ? scope().getLinkedStudent()
            : null;
    }

    function linkedChildName() {
        const child = linkedChild();
        const user = scope() && typeof scope().getUser === "function"
            ? scope().getUser()
            : null;

        return (child && child.name) ||
            (user && user.childName) ||
            "Your Child";
    }

    function visibleStudents(all) {
        return scope()
            ? scope().filterStudents(all)
            : all.slice();
    }

    // ---------- Reminder Rule IDs ----------

    const stepIds = {
        pre: 1,
        due: 2,
        late: 3
    };

    // Fallback rules agar Settings load na hui ho.

    const fallbackSteps = {

        pre: {
            day: "last",
            title: "Pre-due Reminder",
            label: "Mahine ka aakhri din (pre-due)",

            text: s =>
                `Assalam o Alaikum ${s.father}, ${s.name} (Class ${s.cls}) ki agle mahine ki fee ${rs(studentFee(s))} ${dueWhenText()} (${nextDueText()}) due hai. Barah-e-meharbani waqt par ada kar dein. Shukriya.`
        },

        due: {
            day: 1,
            title: "Due Date Reminder",
            label: "1 tareekh (due date)",

            text: s =>
                `Assalam o Alaikum ${s.father}, ${s.name} (Class ${s.cls}) ki fee ${rs(studentFee(s))} ki aaj due date hai. Barah-e-meharbani aaj ada kar dein. Shukriya.`
        },

        late: {
            day: 5,
            title: "Late Follow-up",
            label: "5 tareekh (late)",

            text: s =>
                `Assalam o Alaikum ${s.father}, ${s.name} (Class ${s.cls}) ki fee ${rs(studentFee(s))} abhi tak jama nahi hui aur due date guzar chuki hai. Barah-e-meharbani jald ada karein. Shukriya.`
        },

        manual: {
            day: "",
            title: "Manual Reminder",
            label: "Manual reminder",

            text: s =>
                `Assalam o Alaikum ${s.father}, ${s.name} (Class ${s.cls}) ki fee ${rs(studentFee(s))} abhi tak jama nahi hui. Barah-e-meharbani jald ada kar dein. Shukriya.`
        }

    };

    // ---------- Reminder Logs ----------

    const reminderLog = [];

    const lastReminder = {};

    let logId = 1;

    let lastNotice = "";

    // ---------- Read Settings Rules ----------

    function reminderRule(key) {

        const id = stepIds[key];

        if (
            !id ||
            !Array.isArray(window.ReminderRules)
        ) {
            return null;
        }

        return window.ReminderRules.find(
            r => Number(r.id) === id
        ) || null;
    }

    function stepMeta(key) {

        const base = fallbackSteps[key];

        const rule = reminderRule(key);

        return {

            day: rule ? rule.day : base.day,

            title:
                rule && rule.label
                    ? rule.label
                    : base.title,

            label:
                rule && rule.label
                    ? rule.label
                    : base.label,

            enabled:
                !rule || rule.enabled !== false,

            rule: rule

        };
    }

    // ---------- Reminder Message ----------

    function reminderMessage(student, key) {

        const base =
            fallbackSteps[key] || fallbackSteps.manual;

        const rule =
            key === "manual"
                ? null
                : reminderRule(key);

        if (rule && rule.msg) {

            const replacements = {

                student: student.name || "",

                father: student.father || "",

                amount: studentFee(student)
                    .toLocaleString("en-PK"),

                class: student.cls || "",

                due: nextDueText(),

                month: window.PKTime.monthLabel()

            };

            return String(rule.msg).replace(
                /\{(student|father|amount|class|due|month)\}/gi,

                function (_, token) {

                    return replacements[
                        token.toLowerCase()
                    ] == null
                        ? ""
                        : String(
                            replacements[token.toLowerCase()]
                        );

                }
            );
        }

        return base.text(student);
    }

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

        const scheduleCards = [
            "pre",
            "due",
            "late"
        ].map(function (key) {

            const st = stepMeta(key);

            return `
            <div class="sched-card ${
                st.enabled ? "" : "sched-card-disabled"
            }">

                <div class="sched-day" title="${esc(window.PKTime.monthLabel())}">
                    ${esc(window.PKTime.resolveMonthDay(st.day))}
                    <small>${String(st.day) === "last" ? "aakhri din" : "tareekh"}</small>
                </div>

                <div class="sched-body">

                    <strong>
                        ${esc(st.title)}
                    </strong>

                    <p>
                        ${
                            key === "late"
                                ? "Late follow-up reminder"
                                : key === "pre"
                                    ? "Pre-due reminder"
                                    : "Due-date reminder"
                        }
                    </p>

                    <button
                        type="button"
                        class="outline-btn small-btn"
                        data-step="${key}"
                        aria-label="Send ${esc(st.title)} WhatsApp reminder"
                        title="Send ${esc(st.title)} reminder"
                        ${
                            (!st.enabled || !canManage())
                                ? "disabled"
                                : ""
                        }
                    >
                        <i class="bi bi-play-fill"></i>
                        Send Reminder
                    </button>

                    ${
                        st.rule && st.rule.enabled === false
                            ? `<small class="sub-text">Disabled in Settings</small>`
                            : ""
                    }

                </div>

            </div>
            `;

        }).join("");

        return `

        <div class="att-summary">

            <div class="stat-card">

                <div class="stat-icon green">
                    <i class="bi bi-cash-stack"></i>
                </div>

                <div>
                    <span>Collected</span>
                    <h3 id="feeCollected">Rs. 0</h3>
                    <small class="positive" id="feeRate"></small>
                </div>

            </div>

            <div class="stat-card">

                <div class="stat-icon red">
                    <i class="bi bi-wallet2"></i>
                </div>

                <div>
                    <span>Pending</span>
                    <h3 id="feePending">Rs. 0</h3>
                    <small class="negative" id="feePendingCount"></small>
                </div>

            </div>

            <div class="stat-card">

                <div class="stat-icon blue">
                    <i class="bi bi-receipt"></i>
                </div>

                <div>
                    <span>Total Expected</span>
                    <h3 id="feeTotal">Rs. 0</h3>
                    <small>Agli due date: ${esc(nextDueText())}</small>
                </div>

            </div>

        </div>

        <div class="content-card rate-card">

            <div class="card-heading mb-2">

                <div>
                    <h5>${isParent() ? "Payment Progress" : "Collection Progress"}</h5>
                    <p>${isParent() ? `Fee payment progress for ${esc(linkedChildName())}.` : "Fee collection progress for the visible students."}</p>
                </div>

            </div>

            <div class="progress">
                <div
                    class="progress-bar"
                    id="feeBar"
                    style="width:0%"
                ></div>
            </div>

        </div>

        ${
            !isParent()

                ? `

                <div class="content-card rate-card">

                    <div class="card-heading mb-3">

                        <div>
                            <h5>Auto Reminder Schedule</h5>

                            <p>
                                Schedule, label aur message
                                Settings → Reminder Rules se load hote hain.
                                Button se selected reminder actual WhatsApp request ke taur par send hota hai.
                            </p>
                        </div>

                    </div>

                    <div class="sched-grid">
                        ${scheduleCards}
                    </div>

                </div>

                `

                : `

                <div class="role-scope-note">

                    <i class="bi bi-shield-lock"></i>

                    Parent / Student view:
                    sirf linked child ka fee record.
                    Payment aur reminder actions disabled hain.

                </div>

                `
        }

        ${
            isParent()
                ? ""
                : `
                    <div class="page-toolbar">

                        <div class="search-box">

                            <i class="bi bi-search" aria-hidden="true"></i>

                            <label
                                class="visually-hidden"
                                for="feeSearch"
                            >
                                Search students or parent names
                            </label>

                            <input
                                type="text"
                                id="feeSearch"
                                placeholder="Search student or parent name..."
                                aria-label="Search students or parent names"
                            >

                        </div>

                        <label
                            class="visually-hidden"
                            for="feeFilter"
                        >
                            Filter fee records by payment status
                        </label>

                        <select
                            class="form-select filter-select"
                            id="feeFilter"
                            aria-label="Filter fee records by payment status"
                        >

                            <option value="">All Statuses</option>
                            <option value="Pending">Pending</option>
                            <option value="Paid">Paid</option>

                        </select>

                    </div>
                `
        }

        <div class="content-card table-card">

            <div class="card-heading">

                <div>
                    <h5>${isParent() ? `${esc(linkedChildName())}'s Fee Details` : "Fee Records"}</h5>
                    <p id="feeCount"></p>
                </div>

            </div>

            <div class="table-responsive mobile-card-table fee-card-table">

                <table class="table align-middle data-table">

                    <thead>

                        <tr>
                            <th>Student</th>
                            <th>Class</th>
                            <th>Monthly Fee</th>
                            <th>Due Date</th>
                            <th>Status</th>
                            <th>Last Reminder</th>
                            <th class="text-end">Action</th>
                        </tr>

                    </thead>

                    <tbody id="feeRows"></tbody>

                </table>

            </div>

        </div>

        <div id="feeNotifyPanel"></div>

        <div class="content-card table-card mt-4">

            <div class="card-heading">

                <div>
                    <h5>WhatsApp Reminder Activity</h5>

                    <p>
                        Reminder send hone ka n8n response yahan show hoga.
                        Failed number edit karke Send / Retry karein.
                    </p>
                </div>

            </div>

            <div class="table-responsive mobile-card-table fee-log-card-table">

                <table class="table align-middle data-table">

                    <thead>

                        <tr>
                            <th>Time</th>
                            <th>Parent / Number</th>
                            <th>Student</th>
                            <th>Step</th>
                            <th>Status</th>
                            <th class="text-end">Action</th>
                        </tr>

                    </thead>

                    <tbody id="feeLogRows"></tbody>

                </table>

            </div>

        </div>

        `;
    }

    // ==================================================
    // PAGE LOGIC
    // ==================================================

    function init() {

        const allStudents = window.getStudents();

        const students = visibleStudents(allStudents);

        const searchEl =
            document.getElementById("feeSearch");

        const filterEl =
            document.getElementById("feeFilter");

        const panel =
            document.getElementById("feeNotifyPanel");

        // ---------- Summary ----------

        function updateSummary() {

            let collected = 0;

            let pending = 0;

            let pendingCount = 0;

            students.forEach(function (s) {

                const amount = studentFee(s);

                if (s.fee === "Paid") {

                    collected += amount;

                } else {

                    pending += amount;

                    pendingCount++;
                }

            });

            const total = collected + pending;

            const rate = total
                ? Math.round((collected / total) * 100)
                : 0;

            document.getElementById("feeCollected")
                .textContent = rs(collected);

            document.getElementById("feePending")
                .textContent = rs(pending);

            document.getElementById("feeTotal")
                .textContent = rs(total);

            document.getElementById("feeRate")
                .textContent = rate + "% collected";

            document.getElementById("feePendingCount")
                .textContent = pendingCount + " students pending";

            document.getElementById("feeBar")
                .style.width = rate + "%";
        }

        // ---------- Fee Rows ----------

        function renderRows() {

            const q = searchEl
                ? searchEl.value.toLowerCase().trim()
                : "";

            const status = filterEl
                ? filterEl.value
                : "";

            const list = students.filter(function (s) {

                const matchText =
                    !q ||
                    String(s.name || "").toLowerCase().includes(q) ||
                    String(s.father || "").toLowerCase().includes(q);

                return (
                    matchText &&
                    (!status || s.fee === status)
                );

            });

            document.getElementById("feeCount")
                .textContent =
                    list.length + " of " +
                    students.length +
                    (students.length === 1 ? " student" : " students");

            const tbody =
                document.getElementById("feeRows");

            if (!list.length) {

                tbody.innerHTML = `
                    <tr>
                        <td colspan="7" class="empty-state mobile-card-empty">
                            No fee records linked to this account.
                        </td>
                    </tr>
                `;

            } else {

                tbody.innerHTML = list.map(function (s) {

                    const initials = s.name
                        .split(" ")
                        .map(w => w[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase();

                    const isPaid = s.fee === "Paid";

                    const action = !canManage()

                        ? `
                            <span class="text-muted small">
                                Read only
                            </span>
                        `

                        : (

                            isPaid

                                ? `
                                    <span class="text-muted small">
                                        Received
                                    </span>
                                `

                                : `
                                    <button
                                        type="button"
                                        class="outline-btn small-btn"
                                        data-remind="${s.id}"
                                        aria-label="Send fee reminder for ${esc(s.name)}"
                                        title="Send fee reminder"
                                    >
                                        <i class="bi bi-whatsapp"></i>
                                        Send Reminder
                                    </button>

                                    <button
                                        type="button"
                                        class="primary-btn small-btn"
                                        data-pay="${s.id}"
                                        aria-label="Mark ${esc(s.name)}'s fee as paid"
                                        title="Mark fee as paid"
                                    >
                                        <i class="bi bi-check2"></i>
                                        Mark Paid
                                    </button>
                                `
                        );

                    const last = lastReminder[s.id]

                        ? `
                            <span class="sub-text">
                                ${esc(lastReminder[s.id])}
                            </span>
                        `

                        : `
                            <span class="text-muted small">
                                &mdash;
                            </span>
                        `;

                    return `

                    <tr>

                        <td data-label="Student">

                            <div class="d-flex align-items-center gap-2">

                                <div class="profile-avatar small-avatar">
                                    ${esc(initials)}
                                </div>

                                <strong>${esc(s.name)}</strong>

                            </div>

                        </td>

                        <td data-label="Class">${esc(s.cls)}</td>

                        <td data-label="Monthly Fee">${rs(studentFee(s))}</td>

                        <td data-label="Due Date">1st of month</td>

                        <td data-label="Payment Status">
                            <span class="status-badge ${
                                isPaid ? "paid" : "pending"
                            }">
                                ${esc(s.fee)}
                            </span>
                        </td>

                        <td data-label="Last Reminder">${last}</td>

                        <td class="text-end" data-label="Actions">
                            ${action}
                        </td>

                    </tr>

                    `;

                }).join("");
            }

            updateSummary();
        }

        // ---------- WhatsApp Reminder Activity Log ----------

        function renderLog() {

            const tbody =
                document.getElementById("feeLogRows");

            let logs = reminderLog;

            if (scope()) {

                logs = scope().filterStudentRecords(

                    logs,

                    {
                        studentId: "studentId",
                        studentName: "student",
                        className: "className"
                    }

                );
            }

            if (!logs.length) {

                tbody.innerHTML = `
                    <tr>
                        <td colspan="6" class="empty-state mobile-card-empty">
                            No WhatsApp reminder requests have been sent yet.
                        </td>
                    </tr>
                `;

                return;
            }

            tbody.innerHTML = logs.slice(0, 15)
                .map(function (l) {

                    const accepted = l.status === "accepted_by_n8n";
                    const sending = l.status === "Sending";
                    const ok = accepted;

                    const numberCell = isParent()

                        ? `<span>${esc(l.phone)}</span>`

                        : `

                            <label
                                class="wa-number-label"
                                for="feePhone${l.id}"
                            >
                                WhatsApp number
                            </label>

                            <input
                                type="tel"
                                class="form-control wa-phone-input"
                                id="feePhone${l.id}"
                                data-fee-phone="${l.id}"
                                value="${esc(l.phone)}"
                                placeholder="03XX-XXXXXXX"
                                aria-label="WhatsApp number for ${esc(l.student)}"
                            >

                        `;

                    const retry = canManage()

                        ? `
                            <button
                                type="button"
                                class="outline-btn small-btn"
                                data-retry="${l.id}"
                                aria-label="Retry WhatsApp reminder for ${esc(l.student)}"
                                title="Send or retry WhatsApp reminder"
                            >
                                <i class="bi bi-arrow-repeat"></i>
                                Send / Retry
                            </button>
                        `

                        : `
                            <span class="text-muted small">
                                Read only
                            </span>
                        `;

                    const note = accepted

                        ? `
                            <div class="sub-text">
                                n8n ne request accept kar li. Final WhatsApp delivery Wapio status se verify hogi.
                            </div>
                        `

                        : sending
                            ? `
                                <div class="sub-text">WhatsApp request bheji ja rahi hai...</div>
                            `
                            : `
                                <div class="sub-text">
                                    ${esc(l.deliveryMessage || "Request send nahi hui. Number check karke retry karein.")}
                                </div>
                            `;

                    return `

                    <tr>

                        <td data-label="Time">${esc(l.time)}</td>

                        <td data-label="Parent / Number">
                            ${esc(l.parent)}
                            <div>${numberCell}</div>
                        </td>

                        <td data-label="Student">${esc(l.student)}</td>

                        <td data-label="Reminder Type">${esc(l.step)}</td>

                        <td data-label="Delivery Status">

                            <span class="status-badge ${
                                ok ? "paid" : "pending"
                            }">

                                ${accepted ? "Accepted by n8n" : sending ? "Sending..." : "Failed"}

                            </span>

                            ${note}

                        </td>

                        <td class="text-end" data-label="Actions">
                            ${retry}
                        </td>

                    </tr>

                    `;

                }).join("");
        }

        // ---------- Create Reminder Records ----------

        function sendReminders(list, stepKey) {

            const meta = stepKey === "manual"
                ? fallbackSteps.manual
                : stepMeta(stepKey);

            let failed = 0;

            list.forEach(function (s) {

                const phone = String(s.phone || s.parentPhone || s.parent_phone || "").trim();

                const ok = validPhone(phone);

                if (!ok) failed++;

                const entry = {

                    id: logId++,

                    studentId: s.id,

                    className: s.cls,

                    time: nowText(),

                    parent: s.father || s.parent || "Parent",

                    phone: phone,

                    student: s.name,

                    step: meta.label,

                    stepKey: stepKey,

                    message: reminderMessage(s, stepKey),

                    status: ok ? "Sending" : "Failed",

                    deliveryMessage: ok ? "Request bheji ja rahi hai..." : "Valid Pakistani mobile number required."

                };

                reminderLog.unshift(entry);

                if (ok) {
                    sendFeeReminder(s, stepKey, entry);
                }

                lastReminder[s.id] = meta.label;

            });

            if (reminderLog.length > 60) {
                reminderLog.length = 60;
            }

            return failed;
        }

        // ---------- Real Fee Reminder Dispatch ----------

        function sendFeeReminder(student, stepKey, entry) {

            const parentPhone = toWhatsAppPhone(entry.phone || student.phone || student.parentPhone);

            if (!parentPhone) {
                entry.status = "Failed";
                entry.deliveryMessage = "Valid Pakistani mobile number required.";
                renderLog();
                return;
            }

            if (!window.N8NBridge || typeof window.N8NBridge.send !== "function") {
                entry.status = "Failed";
                entry.deliveryMessage = "n8n bridge is not loaded.";
                renderLog();
                return;
            }

            entry.status = "Sending";
            entry.deliveryMessage = "Request bheji ja rahi hai...";
            renderLog();

            const meta = stepKey === "manual"
                ? fallbackSteps.manual
                : stepMeta(stepKey);

            window.N8NBridge.send({
                event_type: "fee_reminder",
                student_name: student.name,
                parent_phone: parentPhone,
                class_name: String(student.cls || ""),
                subject: "Fee Reminder - " + meta.label,
                amount: studentFee(student),
                details: entry.message
            }).then(function (result) {
                entry.status = result && result.ok
                    ? "accepted_by_n8n"
                    : "Failed";
                entry.deliveryMessage = result && result.message
                    ? result.message
                    : "n8n request failed.";
                entry.time = nowText();
                renderLog();
            }).catch(function (error) {
                entry.status = "Failed";
                entry.deliveryMessage = error.message || "WhatsApp request failed.";
                entry.time = nowText();
                renderLog();
            });
        }

        // ---------- Reminder Dispatch Notice ----------

        function showNotice(
            list,
            stepKey,
            failed,
            withAccountantAlert
        ) {

            const meta = stepKey === "manual"
                ? fallbackSteps.manual
                : stepMeta(stepKey);

            if (!list.length) {

                panel.innerHTML = `
                    <div class="content-card notify-card">

                        <div class="notify-head">
                            <i class="bi bi-check-circle-fill"></i>
                            <strong>
                                Is scope mein koi target student nahi mila.
                            </strong>
                        </div>

                    </div>
                `;

                return;
            }

            const total = list.reduce(
                (sum, s) => sum + studentFee(s),
                0
            );

            const shown = list.slice(0, 3)
                .map(function (s) {

                    return `

                    <div class="notify-item">

                        <div class="notify-icon">
                            <i class="bi bi-whatsapp"></i>
                        </div>

                        <div>

                            <strong>${esc(s.father)}</strong>

                            <small>${esc(s.phone)}</small>

                            <p>
                                ${esc(reminderMessage(s, stepKey))}
                            </p>

                        </div>

                    </div>

                    `;

                }).join("");

            const more = list.length > 3

                ? `
                    <p class="notify-note">
                        ...aur ${list.length - 3}
                        parent(s) ko WhatsApp request bheji jayegi.
                    </p>
                `

                : "";

            const failNote = failed

                ? `
                    <p class="notify-note wa-warning">
                        ${failed} number(s) invalid.
                        Reminder Activity mein number edit karke
                        Send / Retry karein.
                    </p>
                `

                : "";

            const alert = withAccountantAlert

                ? `
                    <div class="accountant-alert">

                        <i class="bi bi-bell-fill"></i>

                        <div>

                            <strong>Accountant Summary</strong>

                            <p>
                                ${list.length} reminder request(s).
                                Total amount in scope: ${rs(total)}.
                            </p>

                        </div>

                    </div>
                `

                : "";

            panel.innerHTML = `

            <div class="content-card notify-card">

                <div class="notify-head">

                    <i class="bi bi-whatsapp"></i>

                    <strong>
                        ${esc(meta.label)}:
                        ${list.length}
                        WhatsApp alert request(s) process ho rahi hain.
                    </strong>

                </div>

                <p class="notify-note">
                    Parent number master Student record se liya gaya hai.
                    n8n request ka response neeche Reminder Activity mein show hoga.
                </p>

                ${shown}

                ${more}

                ${failNote}

                ${alert}

            </div>

            `;

            panel.scrollIntoView({
                behavior: "smooth"
            });
        }

        // ---------- Search / Filter ----------

        if (searchEl) searchEl.addEventListener("input", renderRows);

        if (filterEl) filterEl.addEventListener("change", renderRows);

        // ---------- Scheduled Reminder Buttons ----------

        document.querySelectorAll("[data-step]")
            .forEach(function (btn) {

                btn.addEventListener("click", function () {

                    if (!canManage()) return;

                    const key = btn.dataset.step;

                    const meta = stepMeta(key);

                    if (!meta.enabled) return;

                    // ReminderRules.onlyUnpaid is honoured.
                    // Disabled rules never execute.

                    const onlyUnpaid = meta.rule
                        ? meta.rule.onlyUnpaid !== false
                        : true;

                    const targets = onlyUnpaid

                        ? students.filter(
                            s => s.fee === "Pending"
                        )

                        : students.slice();

                    const failed = sendReminders(
                        targets,
                        key
                    );

                    showNotice(
                        targets,
                        key,
                        failed,
                        true
                    );

                    renderRows();

                    renderLog();

                    if (typeof window.logAudit === "function") {

                        window.logAudit(
                            "Fees",
                            meta.label +
                            "  ka WhatsApp send request run kiya; " +
                            targets.length +
                            " record(s)"
                        );
                    }

                });

            });

        // ---------- Fee Actions ----------

        document.getElementById("feeRows")
            .addEventListener("click", function (e) {

                if (!canManage()) return;

                const payBtn =
                    e.target.closest("[data-pay]");

                const remindBtn =
                    e.target.closest("[data-remind]");

                // Mark paid.

                if (payBtn) {

                    const s = students.find(
                        x =>
                            Number(x.id) ===
                            Number(payBtn.dataset.pay)
                    );

                    if (s && s.fee !== "Paid") {

                        s.fee = "Paid";

                        // Save the status (and send it to the cloud).
                        if (typeof window.saveStudents === "function") {
                            window.saveStudents();
                        }

                        if (typeof window.logAudit === "function") {

                            window.logAudit(
                                "Fees",
                                s.name + " ki fee Paid mark ki"
                            );
                        }

                        renderRows();
                    }
                }

                // Manual reminder.

                else if (remindBtn) {

                    const s = students.find(
                        x =>
                            Number(x.id) ===
                            Number(remindBtn.dataset.remind)
                    );

                    if (s && s.fee === "Pending") {

                        const failed = sendReminders(
                            [s],
                            "manual"
                        );

                        showNotice(
                            [s],
                            "manual",
                            failed,
                            false
                        );

                        renderRows();

                        renderLog();

                        if (typeof window.logAudit === "function") {

                            window.logAudit(
                                "Fees",
                                s.name +
                                " ka manual fee WhatsApp alert request bheji"
                            );
                        }
                    }
                }

            });

        // ---------- Number Validation / Retry ----------

        document.getElementById("feeLogRows")
            .addEventListener("click", function (e) {

                const btn =
                    e.target.closest("[data-retry]");

                if (!btn || !canManage()) return;

                const entry = reminderLog.find(
                    x =>
                        Number(x.id) ===
                        Number(btn.dataset.retry)
                );

                if (!entry) return;

                const input = document.querySelector(
                    `[data-fee-phone="${entry.id}"]`
                );

                entry.phone = input
                    ? input.value.trim()
                    : entry.phone;

                entry.status = validPhone(entry.phone)
                    ? "Sending"
                    : "Failed";

                entry.time = nowText();

                if (entry.status === "Sending") {
                    const student = students.find(item =>
                        Number(item.id) === Number(entry.studentId)
                    );
                    if (student) {
                        sendFeeReminder(student, entry.stepKey || "manual", entry);
                    } else {
                        entry.status = "Failed";
                        entry.deliveryMessage = "Student record is no longer available.";
                    }
                } else {
                    entry.deliveryMessage = "Valid Pakistani mobile number required.";
                    renderLog();
                }

                if (typeof window.logAudit === "function") {

                    window.logAudit(
                        "Fees",
                        "Reminder number " +
                        (
                            entry.status === "Sending"
                                ? "retry"
                                : "failed"
                        ) +
                        " ki — " +
                        entry.student
                    );
                }

                renderLog();

            });

        renderRows();

        renderLog();

        panel.innerHTML = lastNotice;
    }

    // ==================================================
    // STUDENT PROFILE + REPORTS APIs
    // ==================================================

    window.getFeesForStudent = function (studentId) {

        const student =
            typeof window.getStudentById === "function"

                ? window.getStudentById(studentId)

                : (window.getStudents() || []).find(
                    s =>
                        Number(s.id) === Number(studentId)
                );

        if (!student) return null;

        return {

            studentId: student.id,

            studentName: student.name,

            className: student.cls,

            amount: studentFee(student),

            status: student.fee,

            lastReminder:
                lastReminder[student.id] || "",

            reminders: reminderLog.filter(
                x =>
                    Number(x.studentId) ===
                    Number(student.id)
            ).slice()

        };
    };

    window.getFeeRecords = function (studentId) {

        const rows = (
            typeof window.getStudents === "function"
                ? window.getStudents()
                : []
        ).map(s => ({

            studentId: s.id,

            studentName: s.name,

            className: s.cls,

            amount: studentFee(s),

            status: s.fee,

            lastReminder:
                lastReminder[s.id] || ""

        }));

        return studentId == null
            ? rows
            : rows.filter(
                r =>
                    Number(r.studentId) ===
                    Number(studentId)
            );
    };

    window.getFeeReminderLog = function (studentId) {

        const visibleIds = new Set(

            (
                typeof window.getStudents === "function"
                    ? window.getStudents()
                    : []
            ).map(s => Number(s.id))

        );

        const visible = reminderLog.filter(
            x => visibleIds.has(Number(x.studentId))
        );

        return studentId == null
            ? visible
            : visible.filter(
                x =>
                    Number(x.studentId) ===
                    Number(studentId)
            );
    };

    window.Pages.fees = {
        html: html,
        init: init
    };

})();