// Inquiry Inbox (Step 17, Premium): WhatsApp (General + Admission), Facebook aur Instagram leads.
// Abhi data localStorage "edumanage_inquiries" mein hai. n8n/Supabase connect hone par yahin se feed hoga:
// window.Inquiries.add({channel, type, name, phone, message}) naya lead daal deta hai.

(function () {
    window.Pages = window.Pages || {};
    const KEY = "edumanage_inquiries";
    const CHANNELS = { WhatsApp: "bi-whatsapp", Facebook: "bi-facebook", Instagram: "bi-instagram" };
    const STATUSES = ["New", "Contacted", "Converted", "Closed"];

    function esc(t) { const d = document.createElement("div"); d.textContent = t; return d.innerHTML; }

    let items = (function () {
        try { const r = localStorage.getItem(KEY); if (r) { const a = JSON.parse(r); if (Array.isArray(a)) return a; } } catch (e) { }
        if (window.AICF && window.AICF.enabled) return [];
        const m = 60000, now = Date.now();
        return [
            { id: 1, channel: "WhatsApp", type: "Admission", name: "Bilal Ahmed", phone: "0300-1112233", message: "Class 3 mein admission ke liye fee structure bhej dein.", time: now - 12 * m, status: "New" },
            { id: 2, channel: "Facebook", type: "Admission", name: "Sana Malik", phone: "", message: "Kya Prep class ke liye admissions open hain?", time: now - 50 * m, status: "New" },
            { id: 3, channel: "Instagram", type: "General", name: "hira_k", phone: "", message: "School ka time kya hai?", time: now - 3 * 60 * m, status: "Contacted" },
            { id: 4, channel: "WhatsApp", type: "General", name: "Imran Shah", phone: "0301-4445566", message: "Bachay ki ghair-hazri ki application kahan jama karwani hai?", time: now - 5 * 60 * m, status: "Closed" }
        ];
    })();
    function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { } }

    window.Inquiries = {
        add: function (x) {
            x.id = items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
            x.time = x.time || Date.now(); x.status = x.status || "New";
            items.push(x); save();
        }
    };

    const canEdit = () => ["Administrator", "Owner / Principal"].indexOf(window.AppConfig.role) !== -1;
    function ago(ts) {
        return window.PKTime.format(new Date(ts), { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    }

    function html() {
        if (window.AppConfig.package === "basic") return window.proLockCard("Inquiry Inbox");
        const stats = Object.keys(CHANNELS).map(function (c) {
            const n = items.filter(i => i.channel === c && i.status === "New").length;
            return `<div class="stat-card"><div class="stat-icon blue"><i class="bi ${CHANNELS[c]}"></i></div>
                <div><span>${c}</span><h3>${n}</h3><small>naye inquiries</small></div></div>`;
        }).join("");
        const ch = Object.keys(CHANNELS).map(c => `<option>${c}</option>`).join("");
        const st = STATUSES.map(s => `<option>${s}</option>`).join("");
        return `
        <div class="stats-grid inq-stats">${stats}</div>
        <div class="page-toolbar">
            <div class="search-box"><i class="bi bi-search"></i><input type="text" id="inSearch" placeholder="Naam, phone ya message..."></div>
            <select class="form-select filter-select" id="inChannel"><option value="">Sab channels</option>${ch}</select>
            <select class="form-select filter-select" id="inType"><option value="">General + Admission</option><option>General</option><option>Admission</option></select>
            <select class="form-select filter-select" id="inStatus"><option value="">Sab status</option>${st}</select>
        </div>
        <div class="content-card table-card">
            <div class="card-heading"><div><h5>Inquiry Inbox</h5><p id="inCount"></p></div></div>
            <div class="table-responsive"><table class="table align-middle data-table">
                <thead><tr><th>Channel</th><th>Naam</th><th>Type</th><th>Message</th><th>Waqt</th><th>Status</th></tr></thead>
                <tbody id="inRows"></tbody></table></div>
        </div>`;
    }

    function render() {
        const body = document.getElementById("inRows");
        if (!body) return;
        const q = document.getElementById("inSearch").value.toLowerCase().trim();
        const ch = document.getElementById("inChannel").value, ty = document.getElementById("inType").value,
            st = document.getElementById("inStatus").value;
        const rows = items.filter(i => (!ch || i.channel === ch) && (!ty || i.type === ty) && (!st || i.status === st) &&
            (!q || (i.name + " " + i.phone + " " + i.message).toLowerCase().includes(q)))
            .sort((a, b) => b.time - a.time);
        document.getElementById("inCount").textContent = rows.length + " inquiries";
        body.innerHTML = rows.length ? rows.map(function (i) {
            const status = canEdit()
                ? `<select class="form-select form-select-sm" data-instatus="${i.id}">${STATUSES.map(s => `<option ${s === i.status ? "selected" : ""}>${s}</option>`).join("")}</select>`
                : `<span class="status-badge">${esc(i.status)}</span>`;
            return `<tr>
                <td><span class="inq-ch"><i class="bi ${CHANNELS[i.channel]}"></i> ${esc(i.channel)}</span></td>
                <td><strong>${esc(i.name)}</strong><br><small>${esc(i.phone || "-")}</small></td>
                <td>${esc(i.type)}</td><td class="inq-msg">${esc(i.message)}</td>
                <td>${esc(ago(i.time))}</td><td>${status}</td></tr>`;
        }).join("") : `<tr><td colspan="6" class="empty-state">Koi inquiry nahi.</td></tr>`;
    }

    function init() {
        if (window.AppConfig.package === "basic") return;
        ["inSearch"].forEach(id => document.getElementById(id).addEventListener("input", render));
        ["inChannel", "inType", "inStatus"].forEach(id => document.getElementById(id).addEventListener("change", render));
        document.getElementById("inRows").addEventListener("change", function (e) {
            const sel = e.target.closest("[data-instatus]");
            if (!sel || !canEdit()) return;
            const i = items.find(x => x.id === Number(sel.dataset.instatus));
            if (!i) return;
            const old = i.status; i.status = sel.value; save();
            if (window.logAudit) window.logAudit("Inquiries", i.name + " ka status " + old + " se " + i.status + " kiya");
        });
        render();
    }

    window.Pages.inquiries = { html: html, init: init };
})();