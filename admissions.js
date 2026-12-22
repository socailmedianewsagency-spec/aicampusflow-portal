// Admissions page module (VERSION 2)
// script.js is page ko window.Pages.admissions se load karta hai
//
// Abdullah Sir ke rules:
//   - Sab sources ki inquiries (Website, WhatsApp, Facebook, Instagram)
//   - Administration ko message se pehle teen cheezein lazmi: parent ka naam,
//     student ka naam, aur kis class mein admission lena hai
//   - Jab tak yeh teen cheezein mukammal na hon, lead "Info baqi" rehti hai
//     aur Administration ki summary mein shamil nahi hoti
//   - WhatsApp par sirf leads / inquiries ka zikar jata hai (summary),
//     poori tafseel web app mein hoti hai
//
// Status: New -> Contacted -> Visit Scheduled -> Admitted
// "Admitted" hone par "Add to Students" se student, Students page mein chala jata hai.

(function () {

    window.Pages = window.Pages || {};

    function esc(text) {
        const d = document.createElement("div");
        d.textContent = text;
        return d.innerHTML;
    }

    const classes = ["Nursery", "Prep", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
    const statuses = ["New", "Contacted", "Visit Scheduled", "Admitted"];
    const sources = ["Website", "WhatsApp", "Facebook", "Instagram"];
    const botSources = ["WhatsApp", "Facebook", "Instagram"];   // inka chatbot jawab deta hai

    const sourceIcons = {
        Website: "bi-globe",
        WhatsApp: "bi-whatsapp",
        Facebook: "bi-facebook",
        Instagram: "bi-instagram"
    };

    // Demo data. Module level hai, is liye page badalne par bhi yaad rehta hai.
    // child ya cls khali ho to lead "Info baqi" hai.
    // Inquiry dates are stored as Pakistan dates ("YYYY-MM-DD") and
    // shown as Today / Yesterday / "N days ago" when the page renders.
    function dayAgo(n) {
        return window.PKTime.addDays(window.PKTime.todayKey(), -n);
    }

    function dateLabel(i) {
        if (!i.dateKey) return i.date || "";
        const today = window.PKTime.todayKey();
        if (i.dateKey === today) return "Today";
        if (i.dateKey === window.PKTime.addDays(today, -1)) return "Yesterday";
        for (let n = 2; n <= 6; n++) {
            if (i.dateKey === window.PKTime.addDays(today, -n)) return n + " days ago";
        }
        return window.PKTime.format(i.dateKey, { day: "numeric", month: "short", year: "numeric" });
    }

    const demoInquiries = [
        { id: 1, child: "Zara Malik", parent: "Malik Imran", phone: "0300-1112233", cls: "3", source: "Website", status: "New", dateKey: dayAgo(0), added: false },
        { id: 2, child: "Bilal Ahmed", parent: "Ahmed Saleem", phone: "0301-2223344", cls: "6", source: "WhatsApp", status: "Contacted", dateKey: dayAgo(0), added: false },
        { id: 3, child: "Hira Fatima", parent: "Fayyaz Hussain", phone: "0302-3334455", cls: "Prep", source: "Facebook", status: "Visit Scheduled", dateKey: dayAgo(1), added: false },
        { id: 4, child: "Saad Rehman", parent: "Rehman Ali", phone: "0303-4445566", cls: "9", source: "Instagram", status: "New", dateKey: dayAgo(1), added: false },
        { id: 5, child: "Iqra Bibi", parent: "Muhammad Aslam", phone: "0304-5556677", cls: "1", source: "WhatsApp", status: "Admitted", dateKey: dayAgo(3), added: false },
        { id: 6, child: "", parent: "Shafiq Ahmed", phone: "0305-6667788", cls: "", source: "WhatsApp", status: "New", dateKey: dayAgo(0), added: false },
        { id: 7, child: "Areeba Nadeem", parent: "Nadia Bibi", phone: "0306-7778899", cls: "", source: "Instagram", status: "New", dateKey: dayAgo(0), added: false }
    ];
    // Admission inquiries are saved (and synced to Supabase in cloud mode).
    const ADMISSIONS_KEY = "edumanage_admissions";

    const inquiries = (function () {
        try {
            const saved = JSON.parse(localStorage.getItem(ADMISSIONS_KEY) || "null");
            if (Array.isArray(saved)) return saved;
        } catch (error) {}
        if (window.AICF && window.AICF.enabled) return [];
        return demoInquiries;
    })();

    function saveInquiries() {
        try {
            localStorage.setItem(ADMISSIONS_KEY, JSON.stringify(inquiries));
        } catch (error) {}
    }

    let nextId = inquiries.reduce((max, i) => Math.max(max, Number(i.id) || 0), 0) + 1;
    let editingId = null;   // modal edit mode mein kis inquiry ko badal rahe hain
    let renderRef = null;   // abhi khuli hui page ka render function
    let lastNotice = "";    // WhatsApp preview ka HTML

    // Dashboard / Reports baad mein live data ke liye use karenge
    window.getInquiries = function () {
        inquiries.forEach(i => { i.date = dateLabel(i); });
        return inquiries;
    };

    function isComplete(i) {
        return Boolean(i.child && i.parent && i.cls);
    }

    function missingFields(i) {
        const m = [];
        if (!i.child) m.push("bachay ka naam");
        if (!i.cls) m.push("class");
        return m;
    }

    function isBot(i) {
        return botSources.indexOf(i.source) !== -1;
    }

    function isToday(i) {
        return i.dateKey
            ? i.dateKey === window.PKTime.todayKey()
            : (i.date === "Today" || i.date === "Just now");
    }

    function noticeHTML(title, note, message) {
        return `
        <div class="content-card notify-card">
            <div class="notify-head">
                <i class="bi bi-check-circle-fill"></i>
                <strong>${esc(title)}</strong>
            </div>
            <p class="notify-note">${note} (Demo preview: asli WhatsApp agle phase mein n8n se connect hogi.)</p>
            <div class="notify-item">
                <div class="notify-icon"><i class="bi bi-whatsapp"></i></div>
                <div><p>${message}</p></div>
            </div>
        </div>`;
    }

    // ---------- Add / Edit Inquiry modal (sirf ek dafa body mein) ----------
    function ensureModal() {
        if (document.getElementById("inquiryModal")) return;

        const classOptions = `<option value="">Select class</option>` +
            classes.map(c => `<option value="${c}">${c}</option>`).join("");
        const sourceOptions = sources.map(s => `<option>${s}</option>`).join("");

        document.body.insertAdjacentHTML("beforeend", `
        <div class="modal fade" id="inquiryModal" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title" id="inquiryModalTitle">New Admission Inquiry</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <form id="inquiryForm" novalidate>
                        <div class="modal-body">
                            <div class="alert alert-light border small py-2">
                                Administration ko lead bhejne se pehle <strong>parent ka naam, student ka naam aur class</strong> lazmi hain.
                            </div>
                            <div class="row g-3">
                                <div class="col-md-6">
                                    <label class="form-label">Parent Name</label>
                                    <input type="text" class="form-control" id="iParent" required>
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label">Student Name</label>
                                    <input type="text" class="form-control" id="iChild" required>
                                </div>
                                <div class="col-md-5">
                                    <label class="form-label">Parent WhatsApp / Phone</label>
                                    <input type="text" class="form-control" id="iPhone" placeholder="03XX-XXXXXXX" required>
                                </div>
                                <div class="col-md-4">
                                    <label class="form-label">Admission Class</label>
                                    <select class="form-select" id="iClass" required>${classOptions}</select>
                                </div>
                                <div class="col-md-3">
                                    <label class="form-label">Source</label>
                                    <select class="form-select" id="iSource">${sourceOptions}</select>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
                            <button type="submit" class="primary-btn">Save Inquiry</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>`);

        const form = document.getElementById("inquiryForm");

        form.addEventListener("submit", function (e) {
            e.preventDefault();
            if (!form.checkValidity()) {
                form.classList.add("was-validated");
                return;
            }

            const data = {
                parent: document.getElementById("iParent").value.trim(),
                child: document.getElementById("iChild").value.trim(),
                phone: document.getElementById("iPhone").value.trim(),
                cls: document.getElementById("iClass").value,
                source: document.getElementById("iSource").value
            };

            if (editingId !== null) {
                // Edit mode
                const i = inquiries.find(x => x.id === editingId);
                if (i) {
                    const wasIncomplete = !isComplete(i);
                    Object.assign(i, data);
                    saveInquiries();
                    lastNotice = wasIncomplete && isComplete(i)
                        ? noticeHTML(
                            "Info mukammal ho gayi.",
                            "Ab yeh lead Administration ki daily leads summary mein shamil hai.",
                            `Lead tayyar: Parent ${esc(i.parent)}, Student ${esc(i.child)}, Class ${esc(i.cls)} (${esc(i.source)}).`
                        )
                        : "";
                }
            } else {
                const i = Object.assign({ id: nextId++, status: "New", dateKey: window.PKTime.todayKey(), added: false }, data);
                inquiries.unshift(i);
                saveInquiries();
                lastNotice = noticeHTML(
                    "Inquiry register ho gayi.",
                    isBot(i)
                        ? "Chatbot parent ko auto-reply dega, aur lead Administration ki summary mein shamil hogi."
                        : "Parent ko auto-reply jayega.",
                    `Assalam o Alaikum ${esc(i.parent)}, ${esc(i.child)} ke liye Class ${esc(i.cls)} mein admission ki dilchaspi ka shukriya. Hamari team jald aap se rabta karegi.`
                );
            }

            editingId = null;
            form.reset();
            form.classList.remove("was-validated");
            bootstrap.Modal.getOrCreateInstance(document.getElementById("inquiryModal")).hide();
            if (renderRef) renderRef();
        });
    }

    function openModal(inquiry) {
        const form = document.getElementById("inquiryForm");
        form.reset();
        form.classList.remove("was-validated");

        if (inquiry) {
            editingId = inquiry.id;
            document.getElementById("inquiryModalTitle").textContent = "Edit Inquiry";
            document.getElementById("iParent").value = inquiry.parent;
            document.getElementById("iChild").value = inquiry.child;
            document.getElementById("iPhone").value = inquiry.phone;
            document.getElementById("iClass").value = inquiry.cls;
            document.getElementById("iSource").value = inquiry.source;
        } else {
            editingId = null;
            document.getElementById("inquiryModalTitle").textContent = "New Admission Inquiry";
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById("inquiryModal")).show();
    }

    // ---------- Page HTML ----------
    function html() {
        const sourceFilter = sources.map(s => `<option>${s}</option>`).join("");
        const statusFilter = statuses.map(s => `<option>${s}</option>`).join("");

        return `
        <div class="att-summary adm-summary">
            <div class="stat-card">
                <div class="stat-icon blue"><i class="bi bi-inbox-fill"></i></div>
                <div><span>Total Inquiries</span><h3 id="admTotal">0</h3></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon red"><i class="bi bi-bell-fill"></i></div>
                <div><span>New</span><h3 id="admNew">0</h3><small>Rabta karna baqi</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon orange"><i class="bi bi-telephone-fill"></i></div>
                <div><span>In Progress</span><h3 id="admProgress">0</h3><small>Contacted / Visit</small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon green"><i class="bi bi-person-check-fill"></i></div>
                <div><span>Admitted</span><h3 id="admAdmitted">0</h3></div>
            </div>
        </div>

        <div class="content-card leads-card">
            <div class="card-heading mb-3">
                <div>
                    <h5>Daily Leads Summary</h5>
                    <p>Aaj ki mukammal leads (parent, student aur class teeno ke saath)</p>
                </div>
                <button class="primary-btn" id="sendLeadsBtn"><i class="bi bi-whatsapp"></i> Send to Administration &amp; Principal</button>
            </div>
            <div id="leadChips"></div>
        </div>

        <div id="admWarn"></div>

        <div class="page-toolbar">
            <div class="search-box">
                <i class="bi bi-search"></i>
                <input type="text" id="admSearch" placeholder="Search student ya parent ka naam...">
            </div>
            <select class="form-select filter-select" id="admSource">
                <option value="">All Sources</option>
                ${sourceFilter}
            </select>
            <select class="form-select filter-select" id="admStatus">
                <option value="">All Status</option>
                ${statusFilter}
            </select>
            <button class="primary-btn" id="addInquiryBtn">
                <i class="bi bi-plus-lg"></i> New Inquiry
            </button>
        </div>

        <div class="content-card table-card">
            <div class="card-heading">
                <div>
                    <h5>Admission Inquiries</h5>
                    <p id="admCount"></p>
                </div>
            </div>
            <div class="table-responsive">
                <table class="table align-middle data-table">
                    <thead>
                        <tr>
                            <th>Student / Parent</th>
                            <th>Class</th>
                            <th>Source</th>
                            <th>Status</th>
                            <th class="text-end">Action</th>
                        </tr>
                    </thead>
                    <tbody id="admRows"></tbody>
                </table>
            </div>
        </div>

        <div id="admNoticePanel"></div>`;
    }

    // ---------- Page logic ----------
    function init() {
        ensureModal();

        const searchEl = document.getElementById("admSearch");
        const sourceEl = document.getElementById("admSource");
        const statusEl = document.getElementById("admStatus");
        const panel = document.getElementById("admNoticePanel");

        function updateCounts() {
            document.getElementById("admTotal").textContent = inquiries.length;
            document.getElementById("admNew").textContent = inquiries.filter(i => i.status === "New").length;
            document.getElementById("admProgress").textContent =
                inquiries.filter(i => i.status === "Contacted" || i.status === "Visit Scheduled").length;
            document.getElementById("admAdmitted").textContent = inquiries.filter(i => i.status === "Admitted").length;
        }

        // Aaj ki mukammal leads ke chips aur incomplete warning
        function renderLeads() {
            const todayLeads = inquiries.filter(i => isToday(i) && isComplete(i));
            const chips = document.getElementById("leadChips");

            const bySource = sources.map(function (s) {
                const n = todayLeads.filter(i => i.source === s).length;
                return `<span class="lead-chip src-${s.toLowerCase()}"><i class="bi ${sourceIcons[s]}"></i> ${s}: <strong>${n}</strong></span>`;
            }).join("");

            chips.innerHTML = `
                <span class="lead-total">Aaj ki leads: <strong>${todayLeads.length}</strong></span>
                ${bySource}`;

            const incomplete = inquiries.filter(i => !isComplete(i));
            document.getElementById("admWarn").innerHTML = incomplete.length
                ? `<div class="warn-banner"><i class="bi bi-exclamation-triangle-fill"></i>
                    <div><strong>${incomplete.length} inquiries mein info baqi hai.</strong>
                    Jab tak parent ka naam, student ka naam aur class mukammal na hon, Administration ko message nahi jayega.</div></div>`
                : "";
        }

        function actionButtons(i) {
            const editBtn = `<button class="icon-btn edit-btn" data-edit="${i.id}" title="Edit"><i class="bi bi-pencil"></i></button>`;

            if (i.status === "Admitted") {
                return (i.added
                    ? `<span class="text-muted small">Students mein add ho chuka</span>`
                    : `<button class="primary-btn small-btn" data-enroll="${i.id}"><i class="bi bi-person-plus"></i> Add to Students</button>`);
            }

            const replyLabel = isComplete(i) ? "Reply" : "Bot: Info Poochho";
            return `<button class="outline-btn small-btn" data-reply="${i.id}"><i class="bi bi-whatsapp"></i> ${replyLabel}</button>${editBtn}`;
        }

        function renderRows() {
            const q = searchEl.value.toLowerCase().trim();
            const src = sourceEl.value;
            const st = statusEl.value;

            const list = inquiries.filter(function (i) {
                const text = (i.child + " " + i.parent).toLowerCase();
                return (!q || text.includes(q)) && (!src || i.source === src) && (!st || i.status === st);
            });

            document.getElementById("admCount").textContent = list.length + " of " + inquiries.length + " inquiries";

            const tbody = document.getElementById("admRows");

            if (!list.length) {
                tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No inquiries found.</td></tr>`;
            } else {
                tbody.innerHTML = list.map(function (i) {
                    const options = statuses.map(function (s) {
                        return `<option ${s === i.status ? "selected" : ""}>${s}</option>`;
                    }).join("");

                    const childCell = i.child
                        ? `<strong>${esc(i.child)}</strong>`
                        : `<span class="info-missing">Student ka naam baqi</span>`;
                    const classCell = i.cls
                        ? esc(i.cls)
                        : `<span class="info-missing">Baqi</span>`;
                    const botTag = isBot(i) ? `<div class="sub-text bot-tag"><i class="bi bi-robot"></i> Chatbot ne handle kiya</div>` : "";
                    const incompleteTag = isComplete(i) ? "" : `<div class="sub-text info-missing">Info baqi: ${missingFields(i).join(", ")}</div>`;

                    return `
                    <tr>
                        <td>
                            ${childCell}
                            <div class="sub-text">${esc(i.parent)} &bull; ${esc(i.phone)} &bull; ${esc(dateLabel(i))}</div>
                            ${incompleteTag}
                        </td>
                        <td>${classCell}</td>
                        <td>
                            <span class="src-badge src-${i.source.toLowerCase()}"><i class="bi ${sourceIcons[i.source]}"></i> ${i.source}</span>
                            ${botTag}
                        </td>
                        <td>
                            <select class="form-select status-select" data-status-id="${i.id}">${options}</select>
                        </td>
                        <td class="text-end">${actionButtons(i)}</td>
                    </tr>`;
                }).join("");
            }

            updateCounts();
            renderLeads();
            panel.innerHTML = lastNotice;
        }

        renderRef = renderRows;

        searchEl.addEventListener("input", renderRows);
        sourceEl.addEventListener("change", renderRows);
        statusEl.addEventListener("change", renderRows);

        document.getElementById("addInquiryBtn").addEventListener("click", function () {
            openModal(null);
        });

        // Daily summary: WhatsApp par sirf leads ka zikar
        document.getElementById("sendLeadsBtn").addEventListener("click", function () {
            const todayLeads = inquiries.filter(i => isToday(i) && isComplete(i));
            const date = window.PKTime.format(new Date(), { day: "numeric", month: "short", year: "numeric" }, "en-PK");

            if (!todayLeads.length) {
                lastNotice = noticeHTML("Aaj koi mukammal lead nahi.", "Administration ko message nahi jayega.", "Aaj ki koi mukammal admission lead abhi tak nahi aayi.");
                renderRows();
                panel.scrollIntoView({ behavior: "smooth" });
                return;
            }

            const lines = todayLeads.slice(0, 5).map(function (i, n) {
                return (n + 1) + ") " + esc(i.parent) + " | " + esc(i.child) + " | Class " + esc(i.cls) + " (" + esc(i.source) + ")";
            }).join("<br>");
            const more = todayLeads.length > 5 ? "<br>...aur " + (todayLeads.length - 5) + " leads" : "";

            lastNotice = noticeHTML(
                "Daily leads summary bheji jayegi.",
                "Administration aur Principal dono ko. Sirf mukammal leads shamil hain; baqi tafseel web app mein.",
                `<strong>Admission Leads - ${date}</strong><br>Aaj ${todayLeads.length} admission leads mili hain:<br>${lines}${more}<br>Poori tafseel web app mein dekhein.`
            );
            renderRows();
            panel.scrollIntoView({ behavior: "smooth" });
        });

        const tbody = document.getElementById("admRows");

        // Status badalna
        tbody.addEventListener("change", function (e) {
            const sel = e.target.closest("[data-status-id]");
            if (!sel) return;
            const i = inquiries.find(x => x.id === Number(sel.dataset.statusId));
            if (!i) return;

            // Info mukammal na ho to sirf New / Contacted allowed hain
            if (!isComplete(i) && sel.value !== "New" && sel.value !== "Contacted") {
                lastNotice = noticeHTML(
                    "Pehle info mukammal karo.",
                    "Parent ka naam, student ka naam aur class ke baghair is lead ko aage nahi barha sakte.",
                    `Baqi info: ${esc(missingFields(i).join(", "))}. Edit button se mukammal karo.`
                );
                renderRows();
                return;
            }

            i.status = sel.value;
            saveInquiries();

            if (i.status === "Visit Scheduled") {
                lastNotice = noticeHTML(
                    "Visit schedule ho gayi.",
                    "Parent ko visit ki tasdeeq jayegi.",
                    `Assalam o Alaikum ${esc(i.parent)}, ${esc(i.child)} ke admission ke silsile mein aap ki school visit schedule kar di gayi hai. Hum aap ke muntazir hain.`
                );
            } else if (i.status === "Admitted") {
                lastNotice = noticeHTML(
                    "Admission confirm ho gaya.",
                    'Ab "Add to Students" se student record bana sakte ho.',
                    `Mubarak ho ${esc(i.parent)}! ${esc(i.child)} ka Class ${esc(i.cls)} mein admission confirm ho gaya hai.`
                );
            } else {
                lastNotice = "";
            }
            renderRows();
        });

        tbody.addEventListener("click", function (e) {
            const replyBtn = e.target.closest("[data-reply]");
            const enrollBtn = e.target.closest("[data-enroll]");
            const editBtn = e.target.closest("[data-edit]");

            if (editBtn) {
                const i = inquiries.find(x => x.id === Number(editBtn.dataset.edit));
                if (i) openModal(i);
                return;
            }

            if (replyBtn) {
                const i = inquiries.find(x => x.id === Number(replyBtn.dataset.reply));
                if (!i) return;

                if (isComplete(i)) {
                    lastNotice = noticeHTML(
                        isBot(i) ? "Chatbot ka jawab bheja jayega." : "Reply bheja jayega.",
                        esc(i.phone) + " par.",
                        `Assalam o Alaikum ${esc(i.parent)}, ${esc(i.child)} ke Class ${esc(i.cls)} mein admission ki inquiry ka shukriya. Fee aur admission process ki tafseel hum aap ko bhej rahe hain.`
                    );
                } else {
                    // Bot pehle baqi info poochta hai, phir Administration ko lead jati hai
                    lastNotice = noticeHTML(
                        "Chatbot baqi info poochega.",
                        "Info mukammal hone tak Administration ko message nahi jayega. " + esc(i.phone) + " par.",
                        `Assalam o Alaikum ${esc(i.parent)}, admission mein dilchaspi ka shukriya. Barah-e-meharbani ${esc(missingFields(i).join(" aur "))} bata dein taake hum aap ko mukammal maloomat de saken.`
                    );
                }
                renderRows();
                panel.scrollIntoView({ behavior: "smooth" });
            }

            if (enrollBtn) {
                const i = inquiries.find(x => x.id === Number(enrollBtn.dataset.enroll));
                if (!i || i.added || !isComplete(i)) return;

                // Students page ki list mein naya student daalo (aur save karo).
                // Pehle yeh sirf ek copy mein jata tha, is liye save nahi hota tha.
                const students = window.getStudents();
                window.addStudentRecord({
                    name: i.child,
                    father: i.parent,
                    cls: i.cls,
                    roll: i.cls + String(100 + students.length),
                    phone: i.phone,
                    fee: "Pending"
                });
                i.added = true;
                saveInquiries();

                lastNotice = noticeHTML(
                    "Student add ho gaya.",
                    "Students page mein record ban gaya (fee status: Pending).",
                    `${esc(i.child)} ab Class ${esc(i.cls)} ke Students records mein shamil hai.`
                );
                renderRows();
                panel.scrollIntoView({ behavior: "smooth" });
            }
        });

        renderRows();
    }

    window.Pages.admissions = { html: html, init: init };

})();