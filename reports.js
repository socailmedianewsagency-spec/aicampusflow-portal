// Reports / Daily Report page module (VERSION 2 - Step 11)
// script.js is page ko window.Pages.reports se load karta hai
//
// White Paper 3.6 + Abdullah Sir ke faislay:
//   - Report CONCISE hai: ek chhoti daily summary (attendance, fee, complaints, fines)
//   - Owner ko report DASHBOARD par hi jayegi (WhatsApp par nahi)
//   - Purana "Send to Principal" WhatsApp button HATA diya gaya
//   - WhatsApp par sirf leads / inquiries ka zikar jata hai (Premium, sirf preview)
//   - Charts ab optional hain (neeche "Extra Charts" button ke peeche)
//
// "Publish to Owner Dashboard" report ko window.OwnerReport mein rakhta hai.
// Step 19 (Dashboard live data) isi window.OwnerReport ko parhega.
//
// Demo: sab data browser memory mein hai. Asli sending / storage baad mein.

(function () {

    window.Pages = window.Pages || {};

    function esc(text) {
        const d = document.createElement("div");
        d.textContent = text;
        return d.innerHTML;
    }

    function isPremium() {
        return !(window.AppConfig && window.AppConfig.package === "basic");
    }

    function money(n) {
        return "Rs. " + Math.round(n).toLocaleString("en-US");
    }

    // =====================================================
    // ADAPTERS - Yahan se dusri files ka data aata hai.
    // Agar tumhari kisi file mein naam alag hai, to sirf yeh
    // chhote functions badalne hain, baqi page nahi.
    // Jo data nahi milta wahan demo fallback use hota hai
    // aur page par "Demo data" tag dikhta hai.
    // =====================================================

    function getStudentsSafe() {
        try { return (window.getStudents && window.getStudents()) || []; }
        catch (e) { return []; }
    }

    // Student ka fee status: "paid" hai ya nahi
    function isPaid(s) {
        const f = s.fee;
        const t = String((f && typeof f === "object") ? (f.status || "") : (f || "")).toLowerCase();
        return t.indexOf("paid") !== -1 && t.indexOf("unpaid") === -1 && t.indexOf("not") === -1;
    }

    // Student ki monthly fee (window.monthlyFee number, object ya function ho sakta hai)
    function feeAmountOf(s) {
        try {
            const m = window.monthlyFee;
            const cls = s.cls !== undefined ? s.cls : (s.class !== undefined ? s.class : s.className);
            let v;
            if (typeof m === "function") v = m(s);
            else if (m && typeof m === "object") v = m[cls];
            else v = m;
            v = Number(v);
            if (v > 0) return v;
        } catch (e) { /* neeche fallback */ }
        return 2000;
    }

    function getComplaintsSafe() {
        try { return (window.getComplaints && window.getComplaints()) || []; }
        catch (e) { return []; }
    }

    function isResolved(c) {
        return String(c.status || "").toLowerCase().indexOf("resolved") !== -1;
    }

    // Aaj ki attendance: {present, absent, leave, demo}
    function getAttendanceToday(totalStudents) {
        try {
            if (window.getAttendanceToday) {
                const a = window.getAttendanceToday();
                if (a && typeof a.present === "number") {
                    return { present: a.present, absent: a.absent || 0, leave: a.leave || 0, demo: false };
                }
            }
        } catch (e) { /* neeche fallback */ }
        const absent = Math.round(totalStudents * 0.04);
        const leave = Math.round(totalStudents * 0.01);
        return { present: totalStudents - absent - leave, absent: absent, leave: leave, demo: true };
    }

    // Fines (Step 9): {pendingCount, pendingAmount, draftCount, demo}
    function getFinesSummary() {
        try {
            if (window.getFines) {
                const list = window.getFines() || [];
                let pc = 0, pa = 0, dc = 0;
                list.forEach(function (f) {
                    const t = String(f.status || "").toLowerCase();
                    if (t.indexOf("draft") !== -1) dc++;
                    else if (t.indexOf("pending") !== -1) { pc++; pa += Number(f.amount) || 0; }
                });
                return { pendingCount: pc, pendingAmount: pa, draftCount: dc, demo: false };
            }
        } catch (e) { /* neeche fallback */ }
        return { pendingCount: 3, pendingAmount: 1500, draftCount: 1, demo: true };
    }

    // Aaj ki admission leads (WhatsApp summary ke liye)
    function getLeadsToday() {
        try {
            if (window.getInquiries) {
                const list = window.getInquiries() || [];
                return { count: list.length, demo: false };
            }
        } catch (e) { /* neeche fallback */ }
        return { count: 10, demo: true };
    }

    // ---------- Report data ek jagah jama ----------
    function buildReport() {
        const students = getStudentsSafe();
        const total = students.length;

        const att = getAttendanceToday(total);
        const attPct = total ? Math.round((att.present / total) * 100) : 0;

        let collected = 0, pending = 0, paidCount = 0;
        students.forEach(function (s) {
            const amt = feeAmountOf(s);
            if (isPaid(s)) { collected += amt; paidCount++; }
            else pending += amt;
        });

        const complaints = getComplaintsSafe();
        const open = complaints.filter(c => !isResolved(c)).length;
        const resolved = complaints.length - open;

        const fines = getFinesSummary();

        return {
            date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
            totalStudents: total,
            att: att,
            attPct: attPct,
            feeCollected: collected,
            feePending: pending,
            paidCount: paidCount,
            unpaidCount: total - paidCount,
            complaintsOpen: open,
            complaintsResolved: resolved,
            fines: fines
        };
    }

    // ---------- State ----------
    let published = null;       // window.OwnerReport ka last publish time text
    let charts = [];
    let chartsOpen = false;

    function demoTag(isDemo) {
        return isDemo ? ` <span class="dr-demo-tag">Demo data</span>` : "";
    }

    function noticeHTML(title, note) {
        return `
        <div class="content-card notify-card">
            <div class="notify-head">
                <i class="bi bi-check-circle-fill"></i>
                <strong>${esc(title)}</strong>
            </div>
            <p class="notify-note">${note}</p>
        </div>`;
    }

    // ---------- Page HTML ----------
    function html() {
        const premiumCard = isPremium() ? `
        <div class="content-card" id="drLeadsCard">
            <div class="card-heading">
                <div>
                    <h5>Daily Leads Summary (WhatsApp)</h5>
                    <p>WhatsApp par sirf leads / inquiries ka zikar jata hai</p>
                </div>
                <span class="card-badge">Premium</span>
            </div>
            <div id="drLeadsInfo"></div>
            <div class="mt-3 no-print">
                <button class="outline-btn" id="drLeadsBtn"><i class="bi bi-whatsapp"></i> Admin / Principal ko preview dekho</button>
            </div>
            <div id="drLeadsPreview"></div>
        </div>` : "";

        return `
        <div class="content-card dr-head">
            <div>
                <h5>Daily Report</h5>
                <p id="drDate"></p>
            </div>
            <div class="dr-actions no-print">
                <button class="primary-btn" id="drPublishBtn"><i class="bi bi-send-check"></i> Publish to Owner Dashboard</button>
                <button class="outline-btn" id="drPrintBtn"><i class="bi bi-printer"></i> Print / Save PDF</button>
            </div>
        </div>

        <div class="att-summary" id="drCards"></div>

        <div class="content-card table-card">
            <div class="card-heading">
                <div>
                    <h5>Summary</h5>
                    <p>Aaj ki concise report: attendance, fee, complaints, fines</p>
                </div>
            </div>
            <div class="table-responsive">
                <table class="table align-middle data-table">
                    <thead>
                        <tr><th>Section</th><th>Aaj ka number</th><th>Detail</th></tr>
                    </thead>
                    <tbody id="drRows"></tbody>
                </table>
            </div>
        </div>

        <div id="drNotice"></div>
        ${premiumCard}

        <div class="content-card no-print">
            <div class="card-heading">
                <div>
                    <h5>Extra Charts (optional)</h5>
                    <p>White Paper mein charts zaroori nahi, is liye yeh alag rakhe hain</p>
                </div>
                <button class="small-btn" id="drChartsBtn"><i class="bi bi-bar-chart-line"></i> Show Charts</button>
            </div>
            <div id="drChartsBox" hidden>
                <div class="row g-3">
                    <div class="col-md-6"><div class="dr-chart-wrap"><canvas id="drFeeChart"></canvas></div></div>
                    <div class="col-md-6"><div class="dr-chart-wrap"><canvas id="drCompChart"></canvas></div></div>
                </div>
            </div>
        </div>`;
    }

    // ---------- Page logic ----------
    function init() {
        const premium = isPremium();

        // Purane charts saaf (page dobara khulne par)
        charts.forEach(function (c) { try { c.destroy(); } catch (e) { } });
        charts = [];
        chartsOpen = false;

        function renderSummary() {
            const r = buildReport();

            document.getElementById("drDate").textContent = r.date + " | Owner Dashboard ke liye";

            document.getElementById("drCards").innerHTML = `
            <div class="stat-card">
                <div class="stat-icon green"><i class="bi bi-person-check-fill"></i></div>
                <div><span>Attendance</span><h3>${r.attPct}%</h3><small>${r.att.present} present</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon blue"><i class="bi bi-cash-coin"></i></div>
                <div><span>Fee Collected</span><h3>${money(r.feeCollected)}</h3><small>${money(r.feePending)} pending</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon orange"><i class="bi bi-chat-left-text-fill"></i></div>
                <div><span>Open Complaints</span><h3>${r.complaintsOpen}</h3><small>${r.complaintsResolved} resolved</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon red"><i class="bi bi-receipt"></i></div>
                <div><span>Pending Fines</span><h3>${r.fines.pendingCount}</h3><small>${money(r.fines.pendingAmount)}</small></div>
            </div>`;

            document.getElementById("drRows").innerHTML = `
            <tr>
                <td><strong>Attendance</strong>${demoTag(r.att.demo)}</td>
                <td>${r.attPct}% present</td>
                <td class="sub-text">${r.att.present} present, ${r.att.absent} absent, ${r.att.leave} leave (${r.totalStudents} students)</td>
            </tr>
            <tr>
                <td><strong>Fee</strong></td>
                <td>${money(r.feeCollected)} collected</td>
                <td class="sub-text">${r.paidCount} paid, ${r.unpaidCount} baqi. Pending: ${money(r.feePending)}</td>
            </tr>
            <tr>
                <td><strong>Complaints</strong></td>
                <td>${r.complaintsOpen} open</td>
                <td class="sub-text">${r.complaintsResolved} resolved (acknowledge ho chuki)</td>
            </tr>
            <tr>
                <td><strong>Fines</strong>${demoTag(r.fines.demo)}</td>
                <td>${r.fines.pendingCount} pending</td>
                <td class="sub-text">${money(r.fines.pendingAmount)} pending, ${r.fines.draftCount} draft approval ke intezar mein</td>
            </tr>`;

            return r;
        }

        let report = renderSummary();

        // ---------- Publish to Owner Dashboard ----------
        document.getElementById("drPublishBtn").addEventListener("click", function () {
            report = renderSummary();   // taaza numbers
            const stamp = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            window.OwnerReport = Object.assign({ publishedAt: stamp }, report);
            published = stamp;
            window.dispatchEvent(new CustomEvent("ownerreport:published", { detail: window.OwnerReport }));

            document.getElementById("drNotice").innerHTML = noticeHTML(
                "Report Owner Dashboard par publish ho gayi.",
                "Time: " + esc(stamp) + ". Owner yeh report dashboard par dekhega, WhatsApp par nahi jayegi. " +
                "(Demo: asli storage aur Owner login agle phase mein.)"
            );
        });

        if (published) {
            document.getElementById("drNotice").innerHTML = noticeHTML(
                "Aaj ki report pehle publish ho chuki hai.",
                "Last publish: " + esc(published) + ". Numbers badle hon to dobara publish karo."
            );
        }

        // ---------- Print ----------
        document.getElementById("drPrintBtn").addEventListener("click", function () {
            window.print();
        });

        // ---------- Premium: leads WhatsApp preview ----------
        if (premium) {
            const leads = getLeadsToday();
            document.getElementById("drLeadsInfo").innerHTML =
                `<strong>${leads.count}</strong> admission leads${demoTag(leads.demo)}`;

            document.getElementById("drLeadsBtn").addEventListener("click", function () {
                const msg = "Assalam o Alaikum. Aaj " + leads.count + " admission leads aayin. " +
                    "Poori detail Admissions page par dekh sakte hain.";
                document.getElementById("drLeadsPreview").innerHTML = `
                <div class="dr-wa">
                    <span class="dr-demo-tag">Demo preview</span>
                    <div class="dr-wa-to">To: Admin / Principal</div>
                    <p>${esc(msg)}</p>
                </div>
                <p class="sub-text mt-2">Asli WhatsApp sending abhi nahi hoti. Yeh sirf preview hai.</p>`;
            });
        }

        // ---------- Optional charts ----------
        function drawCharts() {
            if (typeof Chart === "undefined") return;
            const r = buildReport();

            charts.push(new Chart(document.getElementById("drFeeChart"), {
                type: "doughnut",
                data: {
                    labels: ["Collected", "Pending"],
                    datasets: [{ data: [r.feeCollected, r.feePending], backgroundColor: ["#22c55e", "#f59e0b"] }]
                },
                options: {
                    maintainAspectRatio: false,
                    plugins: { title: { display: true, text: "Fee Collected vs Pending" } }
                }
            }));

            charts.push(new Chart(document.getElementById("drCompChart"), {
                type: "bar",
                data: {
                    labels: ["Open", "Resolved"],
                    datasets: [{ label: "Complaints", data: [r.complaintsOpen, r.complaintsResolved], backgroundColor: ["#f59e0b", "#22c55e"] }]
                },
                options: {
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false }, title: { display: true, text: "Complaints" } },
                    scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
                }
            }));
        }

        document.getElementById("drChartsBtn").addEventListener("click", function () {
            chartsOpen = !chartsOpen;
            document.getElementById("drChartsBox").hidden = !chartsOpen;
            this.innerHTML = chartsOpen
                ? `<i class="bi bi-eye-slash"></i> Hide Charts`
                : `<i class="bi bi-bar-chart-line"></i> Show Charts`;

            charts.forEach(function (c) { try { c.destroy(); } catch (e) { } });
            charts = [];
            if (chartsOpen) drawCharts();
        });
    }

    window.Pages.reports = { html: html, init: init };

})();