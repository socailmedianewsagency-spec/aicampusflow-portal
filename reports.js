
// AI Campus Flow — Daily Reports module.
// Reads live records from the existing application APIs.
// Missing sources are shown as unavailable/zero; synthetic demo totals are never added.

(function () {
    "use strict";

    window.Pages = window.Pages || {};

    const TIME_ZONE = "Asia/Karachi";
    let publishedAt = "";
    let charts = [];
    let chartsOpen = false;

    function esc(value) {
        const node = document.createElement("div");
        node.textContent = value == null ? "" : String(value);
        return node.innerHTML;
    }

    function safeArray(reader) {
        try {
            const value = typeof reader === "function" ? reader() : [];
            return Array.isArray(value) ? value : [];
        } catch (error) {
            console.error("[Reports] Data source could not be read:", error);
            return [];
        }
    }

    function money(amount) {
        return "Rs. " + Number(amount || 0).toLocaleString("en-PK", {
            maximumFractionDigits: 0
        });
    }

    function todayKey() {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: TIME_ZONE,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date());
        const part = type => parts.find(item => item.type === type)?.value || "";
        return part("year") + "-" + part("month") + "-" + part("day");
    }

    function todayLabel() {
        return new Intl.DateTimeFormat("en-PK", {
            timeZone: TIME_ZONE,
            day: "numeric",
            month: "long",
            year: "numeric"
        }).format(new Date());
    }

    function currentMonthLabel() {
        return new Intl.DateTimeFormat("en-US", {
            timeZone: TIME_ZONE,
            month: "long",
            year: "numeric"
        }).format(new Date());
    }

    function currentTimeLabel() {
        return new Intl.DateTimeFormat("en-PK", {
            timeZone: TIME_ZONE,
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        }).format(new Date());
    }

    function getStudents() {
        return safeArray(window.getStudents);
    }

    function getAttendanceSummary(students) {
        const hasSource = typeof window.getAttendanceRecords === "function";
        const records = safeArray(window.getAttendanceRecords);
        const dateKey = todayKey();
        const byId = new Map(
            records
                .filter(record => !record.date || String(record.date).slice(0, 10) === dateKey)
                .map(record => [Number(record.studentId), record])
        );

        let present = 0;
        let absent = 0;
        let leave = 0;
        let notMarked = 0;

        students.forEach(student => {
            const record = byId.get(Number(student.id));
            const status = String(record && record.status || "Not marked").trim().toLowerCase();

            if (status === "present" || status === "p") present++;
            else if (status === "absent" || status === "a") absent++;
            else if (status === "leave" || status === "on leave" || status === "l") leave++;
            else notMarked++;
        });

        const total = students.length;
        return {
            available: hasSource,
            total,
            present,
            absent,
            leave,
            notMarked,
            percentage: total ? Math.round((present / total) * 100) : 0
        };
    }

    function getFeeSummary() {
        const hasSource = typeof window.getFeeRecords === "function";
        const rows = safeArray(window.getFeeRecords);
        const targetMonth = currentMonthLabel().toLowerCase();
        const monthRows = rows.filter(record => {
            const month = String(record.month || "").trim().toLowerCase();
            return !month || month === targetMonth;
        });

        let collected = 0;
        let pending = 0;
        let paidCount = 0;
        let pendingCount = 0;

        monthRows.forEach(record => {
            const amount = Number(record.amount) || 0;
            const status = String(record.status || "").toLowerCase();

            if (status === "paid" || status === "complete" || status === "completed") {
                collected += amount;
                paidCount++;
            } else if (status === "pending" || status === "unpaid" || status === "overdue") {
                pending += amount;
                pendingCount++;
            }
        });

        return {
            available: hasSource,
            month: currentMonthLabel(),
            collected,
            pending,
            paidCount,
            pendingCount,
            recordCount: monthRows.length
        };
    }

    function getComplaintSummary() {
        const hasSource = typeof window.getComplaints === "function";
        const rows = safeArray(window.getComplaints);
        const resolved = rows.filter(record => {
            const status = String(record.status || "").toLowerCase();
            return status.includes("resolved") || status.includes("closed");
        }).length;

        return {
            available: hasSource,
            total: rows.length,
            resolved,
            open: rows.length - resolved
        };
    }

    function getFineSummary() {
        const hasSource = typeof window.getFines === "function";
        const rows = safeArray(window.getFines);
        let pendingCount = 0;
        let pendingAmount = 0;
        let paidCount = 0;
        let draftCount = 0;

        rows.forEach(record => {
            const status = String(record.status || "").toLowerCase();
            if (status.includes("draft")) {
                draftCount++;
            } else if (status.includes("pending") || status.includes("unpaid")) {
                pendingCount++;
                pendingAmount += Number(record.amount) || 0;
            } else if (status.includes("paid") || status.includes("complete")) {
                paidCount++;
            }
        });

        return {
            available: hasSource,
            pendingCount,
            pendingAmount,
            paidCount,
            draftCount,
            total: rows.length
        };
    }

    function getInquirySummary() {
        if (typeof window.getInquiries !== "function") {
            return { available: false, count: 0 };
        }
        const rows = safeArray(window.getInquiries);
        return { available: true, count: rows.length };
    }

    function buildReport() {
        const students = getStudents();
        const attendance = getAttendanceSummary(students);
        const fees = getFeeSummary();
        const complaints = getComplaintSummary();
        const fines = getFineSummary();
        const inquiries = getInquirySummary();

        return {
            date: todayLabel(),
            dateKey: todayKey(),
            totalStudents: students.length,
            attendance,
            fees,
            complaints,
            fines,
            inquiries
        };
    }

    function statusTag(isAvailable) {
        return isAvailable
            ? '<span class="dr-source-tag">Live records</span>'
            : '<span class="dr-source-tag dr-source-unavailable">Source unavailable</span>';
    }

    function noticeHTML(title, note) {
        return `
            <div class="content-card notify-card">
                <div class="notify-head">
                    <i class="bi bi-check-circle-fill" aria-hidden="true"></i>
                    <strong>${esc(title)}</strong>
                </div>
                <p class="notify-note">${esc(note)}</p>
            </div>
        `;
    }

    function isPremium() {
        return !(window.AppConfig && window.AppConfig.package === "basic");
    }

    function html() {
        const premium = isPremium();
        const inquiry = getInquirySummary();
        const leadsCard = premium ? `
            <div class="content-card" id="drLeadsCard">
                <div class="card-heading">
                    <div>
                        <h5>Admission Leads Summary</h5>
                        <p>Inquiry summary preview; no WhatsApp message is sent from this page.</p>
                    </div>
                    <span class="card-badge">Premium</span>
                </div>
                <div id="drLeadsInfo">
                    ${inquiry.available
                        ? `<strong>${inquiry.count}</strong> inquiries ${statusTag(true)}`
                        : `<span class="sub-text">Inquiry data source is not connected in this build.</span> ${statusTag(false)}`}
                </div>
                ${inquiry.available ? `
                    <div class="mt-3 no-print">
                        <button type="button" class="outline-btn" id="drLeadsBtn">
                            <i class="bi bi-whatsapp" aria-hidden="true"></i>
                            Preview Message
                        </button>
                    </div>
                    <div id="drLeadsPreview"></div>
                ` : ""}
            </div>
        ` : "";

        return `
            <div class="content-card dr-head">
                <div>
                    <h5>Daily Report</h5>
                    <p id="drDate">${esc(todayLabel())} · Owner Dashboard summary</p>
                </div>
                <div class="dr-actions no-print">
                    <button type="button" class="outline-btn" id="drPrintBtn">
                        <i class="bi bi-printer" aria-hidden="true"></i> Print
                    </button>
                    <button type="button" class="primary-btn" id="drPublishBtn">
                        <i class="bi bi-cloud-arrow-up" aria-hidden="true"></i> Publish to Owner Dashboard
                    </button>
                </div>
            </div>

            <div id="drNotice"></div>

            <div class="stat-grid" id="drCards"></div>

            <div class="content-card table-card">
                <div class="card-heading">
                    <div>
                        <h5>Daily School Summary</h5>
                        <p>Figures are calculated from records available to the signed-in role.</p>
                    </div>
                </div>
                <div class="table-responsive">
                    <table class="table align-middle data-table">
                        <thead>
                            <tr>
                                <th>Area</th>
                                <th>Summary</th>
                                <th>Details</th>
                            </tr>
                        </thead>
                        <tbody id="drRows"></tbody>
                    </table>
                </div>
            </div>

            ${leadsCard}

            <div class="content-card no-print">
                <div class="card-heading">
                    <div>
                        <h5>Extra Charts</h5>
                        <p>Optional visual breakdown of fee and complaint records.</p>
                    </div>
                    <button type="button" class="outline-btn" id="drChartsBtn">
                        <i class="bi bi-bar-chart-line" aria-hidden="true"></i> Show Charts
                    </button>
                </div>
                <div class="dr-chart-grid" id="drChartsBox" hidden>
                    <div class="dr-chart-wrap"><canvas id="drFeeChart"></canvas></div>
                    <div class="dr-chart-wrap"><canvas id="drCompChart"></canvas></div>
                </div>
            </div>
        `;
    }

    function renderSummary() {
        const report = buildReport();
        const cards = document.getElementById("drCards");
        const rows = document.getElementById("drRows");
        if (!cards || !rows) return report;

        const a = report.attendance;
        const f = report.fees;
        const c = report.complaints;
        const n = report.fines;

        cards.innerHTML = `
            <div class="stat-card">
                <div class="stat-icon green"><i class="bi bi-person-check-fill" aria-hidden="true"></i></div>
                <div><span>Attendance</span><h3>${a.percentage}%</h3><small>${a.present} present · ${a.total} students</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon blue"><i class="bi bi-cash-coin" aria-hidden="true"></i></div>
                <div><span>Fee Collected</span><h3>${money(f.collected)}</h3><small>${money(f.pending)} pending · ${esc(f.month)}</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon orange"><i class="bi bi-chat-left-text-fill" aria-hidden="true"></i></div>
                <div><span>Open Complaints</span><h3>${c.open}</h3><small>${c.resolved} resolved</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon red"><i class="bi bi-receipt" aria-hidden="true"></i></div>
                <div><span>Pending Fines</span><h3>${n.pendingCount}</h3><small>${money(n.pendingAmount)} pending amount</small></div>
            </div>
        `;

        rows.innerHTML = `
            <tr>
                <td><strong>Attendance</strong> ${statusTag(a.available)}</td>
                <td>${a.percentage}% present</td>
                <td class="sub-text">${a.present} present, ${a.absent} absent, ${a.leave} on leave, ${a.notMarked} not marked (${a.total} visible students)</td>
            </tr>
            <tr>
                <td><strong>Fees</strong> ${statusTag(f.available)}</td>
                <td>${money(f.collected)} collected</td>
                <td class="sub-text">${f.paidCount} paid, ${f.pendingCount} pending. Outstanding: ${money(f.pending)}. Month: ${esc(f.month)}.</td>
            </tr>
            <tr>
                <td><strong>Complaints</strong> ${statusTag(c.available)}</td>
                <td>${c.open} open</td>
                <td class="sub-text">${c.resolved} resolved out of ${c.total} visible complaint records.</td>
            </tr>
            <tr>
                <td><strong>Fines</strong> ${statusTag(n.available)}</td>
                <td>${n.pendingCount} pending</td>
                <td class="sub-text">${money(n.pendingAmount)} pending, ${n.paidCount} paid, ${n.draftCount} draft out of ${n.total} visible challans.</td>
            </tr>
        `;

        const date = document.getElementById("drDate");
        if (date) date.textContent = report.date + " · Owner Dashboard summary";
        return report;
    }

    function drawCharts() {
        if (typeof Chart === "undefined") return;
        const feeCanvas = document.getElementById("drFeeChart");
        const complaintCanvas = document.getElementById("drCompChart");
        if (!feeCanvas || !complaintCanvas) return;

        const report = buildReport();
        const a = report.fees;
        const c = report.complaints;

        charts.push(new Chart(feeCanvas, {
            type: "doughnut",
            data: {
                labels: ["Collected", "Pending"],
                datasets: [{ data: [a.collected, a.pending] }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { title: { display: true, text: "Fee Collected vs Pending" } }
            }
        }));

        charts.push(new Chart(complaintCanvas, {
            type: "bar",
            data: {
                labels: ["Open", "Resolved"],
                datasets: [{ label: "Complaints", data: [c.open, c.resolved] }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false }, title: { display: true, text: "Complaints" } },
                scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
            }
        }));
    }

    function destroyCharts() {
        charts.forEach(chart => {
            try { chart.destroy(); } catch (error) { /* ignore stale chart instance */ }
        });
        charts = [];
    }

    function init() {
        destroyCharts();
        chartsOpen = false;

        const notice = document.getElementById("drNotice");
        const printButton = document.getElementById("drPrintBtn");
        const publishButton = document.getElementById("drPublishBtn");
        const chartsButton = document.getElementById("drChartsBtn");
        const chartsBox = document.getElementById("drChartsBox");

        renderSummary();

        if (publishedAt && notice) {
            notice.innerHTML = noticeHTML(
                "Report was already published in this session.",
                "Last publish: " + publishedAt + ". Publish again to refresh the figures."
            );
        }

        if (printButton) {
            printButton.addEventListener("click", function () {
                window.print();
            });
        }

        if (publishButton) {
            publishButton.addEventListener("click", function () {
                const report = renderSummary();
                publishedAt = currentTimeLabel();
                window.OwnerReport = Object.assign({ publishedAt }, report);
                window.dispatchEvent(new CustomEvent("ownerreport:published", {
                    detail: window.OwnerReport
                }));

                if (notice) {
                    notice.innerHTML = noticeHTML(
                        "Report published to the Owner Dashboard event.",
                        "Published at " + publishedAt + ". This prototype keeps the published report in browser memory only; permanent shared storage requires the backend phase."
                    );
                }
            });
        }

        const leadsButton = document.getElementById("drLeadsBtn");
        if (leadsButton) {
            leadsButton.addEventListener("click", function () {
                const inquiry = getInquirySummary();
                const message = "Assalam o Alaikum. Aaj " + inquiry.count +
                    " admission inquiries record hui hain. Tafseel Admissions / Inquiries section mein dekhein.";
                const preview = document.getElementById("drLeadsPreview");
                if (!preview) return;

                preview.innerHTML = `
                    <div class="dr-wa">
                        <span class="dr-demo-tag">Preview only · not sent</span>
                        <div class="dr-wa-to">To: School Admin / Principal</div>
                        <p>${esc(message)}</p>
                    </div>
                `;
            });
        }

        if (chartsButton && chartsBox) {
            chartsButton.addEventListener("click", function () {
                chartsOpen = !chartsOpen;
                chartsBox.hidden = !chartsOpen;
                chartsButton.innerHTML = chartsOpen
                    ? '<i class="bi bi-eye-slash" aria-hidden="true"></i> Hide Charts'
                    : '<i class="bi bi-bar-chart-line" aria-hidden="true"></i> Show Charts';

                destroyCharts();
                if (chartsOpen) drawCharts();
            });
        }
    }

    window.Pages.reports = {
        html,
        init
    };

})();
