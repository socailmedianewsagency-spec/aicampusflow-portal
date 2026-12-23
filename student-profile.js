// Student Profile module — Report Card PDF update
// Uses role-scoped student data and shared module APIs.

(function () {
    "use strict";

    const TRANSPORT_KEY = "edumanage_student_transport";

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

    function isParent() {
        return role() === "Parent / Student";
    }

    function allStudents() {
        try {
            return typeof window.getStudents === "function"
                ? window.getStudents()
                : [];
        } catch (error) {
            return [];
        }
    }

    function nameOf(student) {
        return String(student.name || student.studentName || "");
    }

    function classOf(student) {
        return String(
            student.cls !== undefined
                ? student.cls
                : (student.class !== undefined
                    ? student.class
                    : (student.className || "-"))
        );
    }

    function rollOf(student) {
        return student.roll || student.rollNo || student.id || "-";
    }

    function parentNameOf(student) {
        return student.parent || student.parentName ||
            student.father || student.fatherName || "-";
    }

    function phoneKey(student) {
        return ["phone", "parentPhone", "contact", "parentContact"]
            .find(key => student[key] !== undefined) || "phone";
    }

    function phoneOf(student) {
        return String(student[phoneKey(student)] || "");
    }

    function validPhone(phone) {
        return /^03\d{2}-?\d{7}$/.test(String(phone || "").trim());
    }

    function money(amount) {
        return "Rs. " + Math.round(Number(amount) || 0)
            .toLocaleString("en-PK");
    }

    function initials(name) {
        return String(name).split(/\s+/).filter(Boolean)
            .slice(0, 2).map(word => word[0].toUpperCase()).join("");
    }

    function hasAccess(student) {
        if (!student) return false;
        if (!window.RoleScope) return true;
        return window.RoleScope.filterStudents([student]).length > 0;
    }

    function feeStatus(student) {
        const fee = student.fee;
        const value = String(
            fee && typeof fee === "object" ? fee.status || "" : fee || ""
        ).toLowerCase();

        return value.includes("paid") &&
            !value.includes("unpaid") &&
            !value.includes("not")
            ? "Paid"
            : "Pending";
    }

    function feeAmount(student) {
        return typeof window.studentFee === "function"
            ? window.studentFee(student)
            : 0;
    }

    function canSetFee() {
        return typeof window.setAllottedFee === "function" &&
            (!window.RoleScope || window.RoleScope.canManageFees());
    }

    function getAttendance(student) {
        if (typeof window.getAttendanceForStudent === "function") {
            const record = window.getAttendanceForStudent(student.id);
            if (record) return record;
        }

        if (typeof window.getAttendanceStatus === "function") {
            const status = window.getAttendanceStatus(student.id);
            if (status) {
                return {
                    status: status,
                    date: window.PKTime.todayKey()
                };
            }
        }

        return null;
    }

    function readTransportStore() {
        try {
            return JSON.parse(localStorage.getItem(TRANSPORT_KEY) || "{}") || {};
        } catch (error) {
            return {};
        }
    }

    function loadTransport(student) {
        const saved = readTransportStore()[String(student.id)];
        if (saved) {
            student.driverPhone = saved.driverPhone || "";
            student.busNumberPlate = saved.busNumberPlate || "";
        }
    }

    function saveTransport(student) {
        const store = readTransportStore();

        store[String(student.id)] = {
            driverPhone: String(student.driverPhone || ""),
            busNumberPlate: String(student.busNumberPlate || "")
        };

        try {
            localStorage.setItem(TRANSPORT_KEY, JSON.stringify(store));
            return true;
        } catch (error) {
            return false;
        }
    }

    function getFines(student) {
        if (typeof window.getFinesForStudent === "function") {
            const rows = window.getFinesForStudent(student.id);
            if (Array.isArray(rows)) return rows;
        }

        if (typeof window.getFines === "function") {
            return window.getFines().filter(function (fine) {
                return Number(fine.studentId) === Number(student.id);
            });
        }

        return [];
    }

    function getComplaints(student) {
        if (typeof window.getComplaintsForStudent === "function") {
            return window.getComplaintsForStudent(student.id) || [];
        }

        if (typeof window.getComplaints === "function") {
            return window.getComplaints(student.id) || [];
        }

        return [];
    }

    function getHomework(student) {
        if (typeof window.getHomeworkForStudent === "function") {
            const rows = window.getHomeworkForStudent(student.id);
            return Array.isArray(rows) ? rows : [];
        }

        return [];
    }

    function getExamResults(student) {
        if (typeof window.getResultsForStudent === "function") {
            const rows = window.getResultsForStudent(student.id);
            return Array.isArray(rows) ? rows : [];
        }

        return [];
    }

    function classDisplay(student) {
        const cls = classOf(student);
        const sectionName = String(student.section || "").trim();
        return sectionName ? cls + "-" + sectionName : cls;
    }

    function section(title, icon, content) {
        return `
            <section class="sp-section">
                <h6><i class="bi ${icon}"></i> ${esc(title)}</h6>
                ${content}
            </section>`;
    }

    function kv(label, value) {
        return `
            <div class="sp-kv">
                <span>${esc(label)}</span>
                <strong>${value}</strong>
            </div>`;
    }

    let alertState = null;

    function ensurePanel() {
        if (document.getElementById("spPanel")) return;

        document.body.insertAdjacentHTML("beforeend", `
            <div class="offcanvas offcanvas-end sp-panel"
                 tabindex="-1" id="spPanel">
                <div class="offcanvas-header">
                    <h5 class="offcanvas-title">Student Profile</h5>
                    <button type="button" class="btn-close"
                            data-bs-dismiss="offcanvas"
                            aria-label="Close"></button>
                </div>
                <div class="offcanvas-body" id="spBody"></div>
            </div>`);
    }

    function renderFineRows(fines) {
        if (!fines.length) {
            return `<p class="sub-text mb-0">No fine or challan records.</p>`;
        }

        return `
            <div class="table-responsive">
                <table class="table table-sm sp-table">
                    <thead>
                        <tr>
                            <th>Challan</th>
                            <th>Reason</th>
                            <th>Amount</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${fines.map(function (fine) {
                            return `
                                <tr>
                                    <td>${esc(fine.challan || fine.challanNo || fine.id || "-")}</td>
                                    <td>
                                        ${esc(fine.reason || fine.title || "-")}
                                        ${fine.note ? `<div class="sub-text" style="white-space:pre-line;overflow-wrap:anywhere">${esc(fine.note)}</div>` : ""}
                                    </td>
                                    <td>${money(fine.amount)}</td>
                                    <td>
                                        <span class="status-badge ${fine.status === "Paid" ? "paid" : "pending"}">${esc(fine.status || "-")}</span>
                                        <div class="sub-text">${esc(fine.approvalText || "")}</div>
                                        ${fine.canApprove
                                            ? `<button type="button" class="primary-btn small-btn mt-1" data-profile-approve="${Number(fine.id)}">Approve</button>`
                                            : ""}
                                    </td>
                                </tr>`;
                        }).join("")}
                    </tbody>
                </table>
            </div>`;
    }

    function renderHomeworkRows(homework) {
        if (!homework.length) {
            return `<p class="sub-text mb-0">No assigned homework for this student's class.</p>`;
        }

        return `
            <div class="sp-record-list">
                ${homework
                    .slice()
                    .sort((a, b) => String(a.due || "").localeCompare(String(b.due || "")))
                    .map(function (item) {
                        return `
                            <article class="sp-academic-item">
                                <div class="sp-academic-item-head">
                                    <strong>${esc(item.title || "Homework")}</strong>
                                    <span class="sp-chip sp-blue">${esc(item.subject || "General")}</span>
                                </div>
                                <div class="sp-academic-meta">
                                    Class ${esc(item.cls || item.className || classDisplay({ cls: item.className || item.cls }))}${item.section ? "-" + esc(item.section) : ""}
                                    · Due: ${esc(item.due || "Not specified")}
                                </div>
                                ${item.details ? `<p>${esc(item.details)}</p>` : ""}
                                <small>Assigned by ${esc(item.by || "School staff")}</small>
                            </article>
                        `;
                    }).join("")}
            </div>
        `;
    }

    // ---------- Report Card PDF ----------

    function reportCardDocument(student, results) {
        const schoolName = String(
            (window.AppConfig && window.AppConfig.schoolName) || "AI Campus Flow"
        );

        const rows = (Array.isArray(results) ? results : []).map(result => {
            const obtained = Number(result.obtainedMarks) || 0;
            const total = Number(result.totalMarks) || 0;

            const percentage = result.percentage == null
                ? (total > 0 ? (obtained / total) * 100 : 0)
                : Number(result.percentage) || 0;

            return `
                <tr>
                    <td>${esc(result.examName || "Assessment")}</td>
                    <td>${esc(result.subject || "-")}</td>
                    <td>${obtained}</td>
                    <td>${total}</td>
                    <td>${percentage.toFixed(1)}%</td>
                    <td>${esc(result.grade || "-")}</td>
                </tr>`;
        }).join("");

        const studentName = nameOf(student);
        const studentClass = classDisplay(student);
        const roll = rollOf(student);

        const generated = window.PKTime.format(new Date(), {
            day: "2-digit",
            month: "long",
            year: "numeric"
        });

        return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(studentName)} - Report Card</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:32px;color:#17233c;background:#fff;font-family:Arial,Helvetica,sans-serif;font-size:12px}
.sheet{max-width:900px;margin:0 auto;border:1px solid #d9e0eb;padding:34px}
.header{text-align:center;border-bottom:3px solid #3157d5;padding-bottom:18px;margin-bottom:24px}
.header h1{margin:0 0 6px;font-size:25px;color:#1d3678}
.header p{margin:0;color:#64748b;font-size:13px}
.report-title{text-align:center;margin:20px 0;font-size:19px;letter-spacing:1px;text-transform:uppercase}
.student-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:18px 0 24px}
.field{padding:10px 12px;border:1px solid #dfe5ee;border-radius:5px}
.field span{display:block;color:#64748b;font-size:10px;text-transform:uppercase;margin-bottom:5px}
.field strong{font-size:13px}
.results{width:100%;border-collapse:collapse;margin-top:12px}
.results th,.results td{padding:11px 9px;border:1px solid #cfd7e3;text-align:left}
.results th{background:#edf2ff;color:#203b83;font-size:10px;text-transform:uppercase}
.results td{text-align:left}
.empty{text-align:center;padding:22px;color:#64748b;border:1px solid #dfe5ee}
.footer{display:grid;grid-template-columns:1fr 1fr;gap:50px;margin-top:75px}
.signature{padding-top:9px;border-top:1px solid #334155;text-align:center;font-size:11px}
.generated{text-align:right;color:#64748b;font-size:10px;margin-top:28px}
@page{size:A4;margin:14mm}
@media print{
    body{padding:0}
    .sheet{max-width:none;border:0;padding:0;min-height:265mm}
    .no-print{display:none!important}
}
@media(max-width:600px){
    body{padding:10px}
    .sheet{padding:16px}
    .student-grid{grid-template-columns:1fr}
    .footer{gap:30px}
}
</style>
</head>
<body>
<main class="sheet">
<header class="header">
    <h1>${esc(schoolName)}</h1>
    <p>School &amp; College Management Portal</p>
</header>
<h2 class="report-title">Student Report Card</h2>
<section class="student-grid">
    <div class="field"><span>Student Name</span><strong>${esc(studentName)}</strong></div>
    <div class="field"><span>Class / Section</span><strong>${esc(studentClass)}</strong></div>
    <div class="field"><span>Roll Number</span><strong>${esc(roll)}</strong></div>
    <div class="field"><span>Report Date</span><strong>${esc(generated)}</strong></div>
</section>
<h3>Examination Results</h3>
${rows
    ? `<table class="results">
        <thead>
            <tr>
                <th>Examination</th>
                <th>Subject</th>
                <th>Obtained</th>
                <th>Total</th>
                <th>Percentage</th>
                <th>Grade</th>
            </tr>
        </thead>
        <tbody>${rows}</tbody>
    </table>`
    : `<div class="empty">No examination results have been recorded for this student.</div>`
}
<section class="footer">
    <div class="signature">Class Teacher Signature</div>
    <div class="signature">Principal / Head Signature</div>
</section>
<div class="generated">Generated on ${esc(generated)}</div>
</main>
<script>
window.addEventListener("load",function(){
    window.setTimeout(function(){
        window.focus();
        window.print();
    },250);
});
<\/script>
</body>
</html>`;
    }

    function downloadReportCard(student, results) {
        const reportWindow = window.open("", "_blank");

        if (!reportWindow) {
            alert("The report card window was blocked. Allow pop-ups for this site and try again.");
            return;
        }

        reportWindow.opener = null;
        reportWindow.document.open();
        reportWindow.document.write(
            reportCardDocument(student, results)
        );
        reportWindow.document.close();
    }

    function renderExamResults(results, student) {
        const reportButton = `
            <div class="sp-report-actions">
                <button
                    type="button"
                    class="primary-btn small-btn"
                    id="spDownloadReportCard"
                    aria-label="Download report card as PDF"
                    title="Download report card as PDF"
                >
                    <i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>
                    Download Report Card (PDF)
                </button>
            </div>`;

        if (!results.length) {
            return reportButton +
                `<p class="sub-text mb-0">No exam results have been recorded yet.</p>`;
        }

        return reportButton + `
            <div class="table-responsive">
                <table class="table table-sm align-middle sp-table">
                    <thead>
                        <tr>
                            <th>Exam</th>
                            <th>Subject</th>
                            <th>Marks</th>
                            <th>%</th>
                            <th>Grade</th>
                            <th>Date</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${results.map(function (result) {
                            const gradeClass =
                                result.grade === "F" ? "sp-orange" : "sp-green";

                            return `
                                <tr>
                                    <td>${esc(result.examName || "Assessment")}</td>
                                    <td>${esc(result.subject || "-")}</td>
                                    <td><strong>${esc(result.obtainedMarks)}/${esc(result.totalMarks)}</strong></td>
                                    <td>${Number(result.percentage || 0).toFixed(1)}%</td>
                                    <td><span class="sp-chip ${gradeClass}">${esc(result.grade || "-")}</span></td>
                                    <td>${esc(result.date || "-")}</td>
                                </tr>
                            `;
                        }).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function renderComplaintThreads(complaints) {
        if (!complaints.length) {
            return `<p class="sub-text mb-0">No complaint records.</p>`;
        }

        return complaints.map(function (complaint) {
            const thread = Array.isArray(complaint.thread)
                ? complaint.thread
                : [];

            const messages = thread.map(function (item) {
                return `
                    <div class="sp-thread-message">
                        <div class="sp-thread-meta">
                            <strong>${esc(item.authorName || item.role || "User")}</strong>
                            <span>${esc(item.createdAtText || item.createdAt || "")}</span>
                        </div>
                        <p>${esc(item.text || "")}</p>
                    </div>`;
            }).join("");

            const linked = window.RoleScope
                ? window.RoleScope.getLinkedStudent()
                : null;

            const canAsk = isParent() &&
                linked &&
                Number(linked.id) === Number(complaint.studentId);

            const user = window.RoleScope
                ? window.RoleScope.getUser()
                : null;

            const canReply = role() === "Teacher" &&
                user &&
                (
                    Number(complaint.teacherUserId) === Number(user.id) ||
                    (
                        complaint.teacherName &&
                        complaint.teacherName === user.name
                    )
                );

            const canResolve = complaint.status !== "Resolved" &&
                (canAsk || canReply ||
                    role() === "Administrator" ||
                    role() === "Owner / Principal");

            return `
                <article class="sp-complaint-card">

                    <div class="sp-complaint-head">
                        <div>
                            <strong>${esc(complaint.subject || "Complaint")}</strong>
                            <small>${esc(complaint.date || "")}</small>
                        </div>

                        <span class="status-badge ${
                            complaint.status === "Resolved" ? "paid" : "pending"
                        }">
                            ${esc(complaint.status || "Pending")}
                        </span>
                    </div>

                    <div class="sp-thread">
                        ${messages || `<p class="sub-text">No messages in this conversation yet.</p>`}
                    </div>

                    ${
                        canAsk
                            ? `
                                <form class="sp-thread-form" data-profile-ask="${complaint.id}">
                                    <label class="form-label">Ask a question</label>
                                    <textarea class="form-control" name="message"
                                              rows="2" maxlength="1000" required
                                              placeholder="Write your question..."></textarea>
                                    <button class="outline-btn small-btn mt-2" type="submit">
                                        <i class="bi bi-chat-dots"></i> Ask Question
                                    </button>
                                </form>`
                            : ""
                    }

                    ${
                        canReply
                            ? `
                                <form class="sp-thread-form" data-profile-reply="${complaint.id}">
                                    <label class="form-label">Teacher reply</label>
                                    <textarea class="form-control" name="message"
                                              rows="2" maxlength="1000" required
                                              placeholder="Write your reply..."></textarea>
                                    <button class="outline-btn small-btn mt-2" type="submit">
                                        <i class="bi bi-reply"></i> Reply
                                    </button>
                                </form>`
                            : ""
                    }

                    ${
                        canResolve
                            ? `
                                <button type="button"
                                        class="primary-btn small-btn mt-2"
                                        data-profile-resolve="${complaint.id}">
                                    <i class="bi bi-check2-circle"></i>
                                    Acknowledge / Resolve
                                </button>`
                            : ""
                    }

                </article>`;
        }).join("");
    }

    // ---------- Profile Rendering ----------

    function render(student) {
        const body = document.getElementById("spBody");
        if (!body) return;

        loadTransport(student);

        const name = nameOf(student);
        const canEdit = !isParent();

        const parentPhone = phoneOf(student);
        const phoneValid = validPhone(parentPhone);

        const driverPhone = String(student.driverPhone || "");
        const busPlate = String(student.busNumberPlate || "");

        const attendance = getAttendance(student);

        const statusLabel = attendance
            ? String(attendance.status || "Recorded")
            : "No attendance record";

        const statusDate = attendance && attendance.date
            ? attendance.date
            : "Not available";

        const monthAttendance =
            typeof window.getAttendanceMonthSummary === "function"
                ? window.getAttendanceMonthSummary(student.id)
                : null;

        const fee = feeStatus(student);
        const feeValue = feeAmount(student);
        const fines = getFines(student);
        const complaints = getComplaints(student);
        const homework = getHomework(student);
        const examResults = getExamResults(student);

        const alertStatus = alertState &&
            Number(alertState.studentId) === Number(student.id)
            ? alertState.status
            : (phoneValid ? "ready" : "failed");

        let alertHTML = "";

        if (alertStatus === "failed") {
            alertHTML = `
                <div class="sp-alert sp-alert-fail">
                    <i class="bi bi-exclamation-circle-fill"></i>
                    Parent contact number is missing or invalid.
                </div>`;
        } else if (alertStatus === "ready") {
            alertHTML = `
                <div class="sp-alert sp-alert-ok">
                    <i class="bi bi-check-circle-fill"></i>
                    Parent contact number is valid.
                </div>`;
        }

        body.innerHTML = `
            <div class="sp-head">
                <div class="sp-avatar">${esc(initials(name))}</div>
                <div>
                    <h5>${esc(name)}</h5>
                    <span class="sub-text">
                        Class ${esc(classDisplay(student))} |
                        Roll ${esc(rollOf(student))}
                    </span>
                </div>
            </div>

            ${section("Basic Information", "bi-person", `
                <div class="sp-kvs">
                    ${kv("Class", esc(classDisplay(student)))}
                    ${kv("Roll / ID", esc(rollOf(student)))}
                    ${kv("Parent", esc(parentNameOf(student)))}
                </div>
            `)}

            ${section("Parent Contact", "bi-whatsapp", `
                <div class="sp-contact">
                    <div id="spPhoneView">
                        <strong>${parentPhone ? esc(parentPhone) : "Not provided"}</strong>

                        ${
                            canEdit
                                ? `<button type="button" class="small-btn" id="spEditPhone">
                                       <i class="bi bi-pencil"></i> Edit Number
                                   </button>`
                                : ""
                        }
                    </div>

                    ${
                        canEdit
                            ? `
                                <div id="spPhoneEdit" hidden>
                                    <input type="tel" class="form-control form-control-sm"
                                           id="spPhoneInput" value="${esc(parentPhone)}"
                                           placeholder="03XX-XXXXXXX">
                                    <button type="button" class="small-btn mt-2" id="spSavePhone">
                                        <i class="bi bi-check-lg"></i> Save Number
                                    </button>
                                </div>`
                            : ""
                    }
                </div>

                ${alertHTML}

                ${
                    canEdit
                        ? `<button type="button" class="outline-btn mt-2" id="spRetryPhone">
                               <i class="bi bi-arrow-repeat"></i> Validate Contact
                           </button>`
                        : ""
                }
            `)}

            ${section("Transport & Emergency Contact", "bi-bus-front", `
                ${
                    canEdit
                        ? `
                            <div class="sp-transport-edit">

                                <label class="form-label" for="spDriverPhone">
                                    Driver Phone Number
                                </label>

                                <input type="tel" class="form-control"
                                       id="spDriverPhone"
                                       value="${esc(driverPhone)}"
                                       placeholder="03XX-XXXXXXX">

                                <label class="form-label mt-2" for="spBusPlate">
                                    Bus Number Plate
                                </label>

                                <input type="text" class="form-control"
                                       id="spBusPlate"
                                       value="${esc(busPlate)}"
                                       maxlength="30"
                                       placeholder="e.g. RYK-1234">

                                <button type="button"
                                        class="primary-btn small-btn mt-3"
                                        id="spSaveTransport">
                                    <i class="bi bi-save"></i>
                                    Save Transport Details
                                </button>

                            </div>`
                        : `
                            <div class="sp-kvs">
                                ${kv("Driver Phone", esc(driverPhone || "Not provided"))}
                                ${kv("Bus Number Plate", esc(busPlate || "Not provided"))}
                            </div>`
                }
            `)}

            ${section("Attendance", "bi-calendar-check", `
                <div class="sp-kvs">
                    ${kv("Today's status", esc(statusLabel))}
                    ${kv("Date", esc(window.PKTime.isKey(statusDate)
                        ? window.PKTime.format(statusDate, { day: "numeric", month: "short", year: "numeric" })
                        : statusDate))}
                    ${monthAttendance
                        ? kv("This month (" + esc(window.PKTime.monthLabel()) + ")",
                            esc(monthAttendance.present + " present · " +
                                monthAttendance.absent + " absent · " +
                                monthAttendance.leave + " leave"))
                        : ""}
                    ${monthAttendance && monthAttendance.days
                        ? kv("Monthly attendance", esc(monthAttendance.percentage + "% of " + monthAttendance.days + " marked days"))
                        : ""}
                </div>

                <p class="sub-text mt-2 mb-0">
                    Attendance is saved day by day (Pakistan time).
                </p>
            `)}

            ${section("Assigned Homework", "bi-journal-text",
                renderHomeworkRows(homework))}

            ${section("Exam Results", "bi-award",
                renderExamResults(examResults, student))}

            ${section("Fee Status", "bi-cash-coin", `
                <div class="sp-kvs">
                    ${kv("Allotted Fee (monthly)", money(feeValue) +
                        (!window.hasAllottedFee || window.hasAllottedFee(student)
                            ? ""
                            : ` <span class="sub-text">(class default)</span>`))}
                    ${kv("Status", `<span class="sp-chip ${
                        fee === "Paid" ? "sp-green" : "sp-orange"
                    }">${esc(fee)}</span>`)}
                </div>

                ${
                    canSetFee()
                        ? `
                            <button type="button" class="small-btn mt-2" id="spEditFee">
                                <i class="bi bi-pencil"></i> Edit Allotted Fee
                            </button>

                            <div id="spFeeEdit" class="mt-2" hidden>
                                <label class="form-label" for="spFeeInput">
                                    Allotted Fee (Rs. / month)
                                </label>
                                <input type="number" class="form-control form-control-sm"
                                       id="spFeeInput" min="0" step="any" inputmode="numeric"
                                       value="${esc(feeValue)}">
                                <small class="field-error" id="spFeeError" hidden></small>
                                <button type="button" class="small-btn mt-2" id="spSaveFee">
                                    <i class="bi bi-check-lg"></i> Save Fee
                                </button>
                            </div>`
                        : ""
                }
            `)}

            ${section("Fines & Challans", "bi-receipt", renderFineRows(fines))}

            ${section("Complaint Conversations", "bi-chat-left-text",
                renderComplaintThreads(complaints))}
        `;

        // ---------- Report Card PDF ----------

        const reportButton =
            document.getElementById("spDownloadReportCard");

        if (reportButton) {
            reportButton.addEventListener("click", function () {
                downloadReportCard(student, examResults);
            });
        }

        // ---------- Parent Phone Edit ----------

        const editPhone = document.getElementById("spEditPhone");

        if (editPhone) {
            editPhone.addEventListener("click", function () {
                document.getElementById("spPhoneView").hidden = true;
                document.getElementById("spPhoneEdit").hidden = false;
                document.getElementById("spPhoneInput").focus();
            });
        }

        const savePhone = document.getElementById("spSavePhone");

        if (savePhone) {
            savePhone.addEventListener("click", function () {
                const value =
                    document.getElementById("spPhoneInput").value.trim();

                student[phoneKey(student)] = value;
                alertState = null;

                if (typeof window.logAudit === "function") {
                    window.logAudit(
                        "Students",
                        "Updated the parent contact number for " + name
                    );
                }

                render(student);
            });
        }

        // ---------- Allotted Fee Edit ----------

        const editFee = document.getElementById("spEditFee");

        if (editFee) {
            editFee.addEventListener("click", function () {
                editFee.hidden = true;
                document.getElementById("spFeeEdit").hidden = false;
                document.getElementById("spFeeInput").focus();
            });

            document.getElementById("spSaveFee").addEventListener("click", function () {
                const value = document.getElementById("spFeeInput").value;

                if (!window.setAllottedFee(student.id, value)) {
                    const error = document.getElementById("spFeeError");
                    error.textContent = "Enter a fee of 0 or more.";
                    error.hidden = false;
                    return;
                }

                render(student);
            });
        }

        // ---------- Validate Parent Contact ----------

        const retryPhone = document.getElementById("spRetryPhone");

        if (retryPhone) {
            retryPhone.addEventListener("click", function () {
                alertState = {
                    studentId: student.id,
                    status: validPhone(phoneOf(student)) ? "ready" : "failed"
                };

                render(student);
            });
        }

        // ---------- Save Driver / Bus Details ----------

        const saveTransportButton =
            document.getElementById("spSaveTransport");

        if (saveTransportButton) {
            saveTransportButton.addEventListener("click", function () {
                const newDriverPhone =
                    document.getElementById("spDriverPhone").value.trim();

                const newBusPlate =
                    document.getElementById("spBusPlate").value.trim();

                const changed =
                    newDriverPhone !== String(student.driverPhone || "") ||
                    newBusPlate !== String(student.busNumberPlate || "");

                student.driverPhone = newDriverPhone;
                student.busNumberPlate = newBusPlate;

                if (!saveTransport(student)) {
                    alert("Transport details could not be saved in this browser.");
                    return;
                }

                if (changed && typeof window.logAudit === "function") {
                    window.logAudit(
                        "Student Profile",
                        "Updated driver phone and bus number plate details for " + name
                    );
                }

                render(student);
            });
        }

        // ---------- Parent: Approve Challan ----------

        body.querySelectorAll("[data-profile-approve]").forEach(function (button) {
            button.addEventListener("click", function () {
                button.disabled = true;
                window.approveChallan(button.dataset.profileApprove).then(function (result) {
                    if (result.ok) {
                        render(student);
                        return;
                    }
                    button.disabled = false;
                    alert(result.message);
                });
            });
        });

        // ---------- Parent Ask Question ----------

        body.querySelectorAll("[data-profile-ask]").forEach(function (form) {
            form.addEventListener("submit", function (event) {
                event.preventDefault();

                const complaintId = Number(form.dataset.profileAsk);
                const message = form.elements.message.value.trim();

                if (!message ||
                    typeof window.addComplaintQuestion !== "function") {
                    return;
                }

                const result =
                    window.addComplaintQuestion(complaintId, message);

                if (result && result.ok) {
                    render(student);
                } else {
                    alert((result && result.message) ||
                        "Question could not be saved.");
                }
            });
        });

        // ---------- Teacher Reply ----------

        body.querySelectorAll("[data-profile-reply]").forEach(function (form) {
            form.addEventListener("submit", function (event) {
                event.preventDefault();

                const complaintId = Number(form.dataset.profileReply);
                const message = form.elements.message.value.trim();

                if (!message ||
                    typeof window.addComplaintReply !== "function") {
                    return;
                }

                const result =
                    window.addComplaintReply(complaintId, message);

                if (result && result.ok) {
                    render(student);
                } else {
                    alert((result && result.message) ||
                        "Reply could not be saved.");
                }
            });
        });

        // ---------- Acknowledge / Resolve ----------

        body.querySelectorAll("[data-profile-resolve]").forEach(function (button) {
            button.addEventListener("click", function () {
                const complaintId =
                    Number(button.dataset.profileResolve);

                if (typeof window.acknowledgeComplaint !== "function") {
                    return;
                }

                const result =
                    window.acknowledgeComplaint(complaintId);

                if (result && result.ok) {
                    render(student);
                } else {
                    alert((result && result.message) ||
                        "Complaint could not be resolved.");
                }
            });
        });
    }

    // ---------- Open Student Profile ----------

    function openProfile(ref) {
        ensurePanel();

        const list = allStudents();

        const student = list.find(s =>
            s.id !== undefined && Number(s.id) === Number(ref)
        ) || list.find(s => nameOf(s) === String(ref));

        if (!student || !hasAccess(student)) return;

        alertState = null;
        render(student);

        bootstrap.Offcanvas.getOrCreateInstance(
            document.getElementById("spPanel")
        ).show();
    }

    window.openStudentProfile = openProfile;

    // ---------- Student Table Row Detection ----------

    function isStudentsPage() {
        const active = document.querySelector(
            ".sidebar [data-page].active, #sidebar [data-page].active"
        );

        return !!active && active.dataset.page === "students";
    }

    function studentForRow(row, list) {
        const rowText = row.textContent || "";
        let best = null;

        list.forEach(function (student) {
            const name = nameOf(student);

            if (
                name &&
                rowText.includes(name) &&
                (!best || name.length > nameOf(best).length)
            ) {
                best = student;
            }
        });

        return best;
    }

    function markRows() {
        if (!isStudentsPage()) return;

        const list = allStudents();

        document.querySelectorAll("#pageContent table tbody tr")
            .forEach(function (row) {
                const student = studentForRow(row, list);

                if (student && hasAccess(student)) {
                    row.classList.add("sp-row");
                    row.dataset.spId = String(student.id);
                    row.title = "Open student profile";
                }
            });
    }

    // ---------- Start ----------

    function start() {
        const content = document.getElementById("pageContent");

        if (content && typeof MutationObserver !== "undefined") {
            new MutationObserver(markRows).observe(content, {
                childList: true,
                subtree: true
            });
        }

        document.addEventListener("click", function (event) {
            const row = event.target.closest("tr.sp-row");

            if (!row) return;

            // Interactive controls must not open the profile panel.
            if (event.target.closest(
                "button, a, input, select, label, .icon-btn"
            )) {
                return;
            }

            openProfile(Number(row.dataset.spId));
        });

        markRows();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }

})();