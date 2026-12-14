// In-App AI Assistant (Step 17, Premium) - Students aur Teachers ke liye.
// Jawab ka order: 1) window.AppConfig.aiWebhook (n8n) agar set ho, 2) app ke apne data se chhote jawab
// (homework, fines), 3) warna saaf message ke abhi AI backend connected nahi.
// n8n webhook ko POST jata hai: { question, role, user }; jawab mein { reply: "..." } chahiye.

(function () {
    window.Pages = window.Pages || {};
    let chat = [];

    function esc(t) { const d = document.createElement("div"); d.textContent = t; return d.innerHTML; }
    function today() { return new Date().toLocaleDateString("en-CA"); }
    function role() { return window.AppConfig.role || ""; }

    function localAnswer(q) {
        const t = q.toLowerCase();
        const child = window.getLinkedStudent ? window.getLinkedStudent() : null;
        if (/homework|ہوم/.test(t)) {
            let hw = [];
            try { hw = JSON.parse(localStorage.getItem("edumanage_homework")) || []; } catch (e) { }
            hw = hw.filter(h => h.due >= today() && (role() !== "Parent / Student" || (child && h.cls === child.cls)));
            if (role() === "Parent / Student" && !child) return "Aap ke account se bacha link nahi hai, is liye homework nahi dikha sakta.";
            return hw.length ? "Aane wala homework:\n" + hw.map(h => "- Class " + h.cls + " " + h.subject + ": " + h.title + " (due " + h.due + ")").join("\n")
                : "Abhi koi active homework nahi hai.";
        }
        if (/fine|challan|jurmana/.test(t)) {
            const all = window.getFines ? window.getFines() : [];
            const mine = role() === "Parent / Student" ? (child ? all.filter(f => f.studentId === child.id) : null) : all;
            if (!mine) return "Aap ke account se bacha link nahi hai, is liye fines nahi dikha sakta.";
            const p = mine.filter(f => f.status === "Pending");
            return p.length ? p.length + " fines pending hain, kul Rs. " + p.reduce((s, f) => s + f.amount, 0) + "." : "Koi fine pending nahi.";
        }
        return null;
    }

    async function answer(q) {
        const hook = window.AppConfig.aiWebhook;
        if (hook) {
            try {
                const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ question: q, role: role(), user: window.AppConfig.currentUser }) });
                const j = await r.json();
                if (j && j.reply) return String(j.reply);
            } catch (e) { return "AI service se rabta nahi ho saka. Thori der baad dobara koshish karein."; }
        }
        return localAnswer(q) || "Is sawal ka jawab dene ke liye AI backend abhi connect nahi hai. Homework aur fines ke baare mein pooch sakte hain.";
    }

    const CHIPS = { "Teacher": ["Aaj ka homework kya hai?", "Fines kitne pending hain?"],
        "Parent / Student": ["Aaj ka homework kya hai?", "Kya koi fine pending hai?"] };

    function html() {
        if (window.AppConfig.package === "basic") return window.proLockCard("AI Assistant");
        const chips = (CHIPS[role()] || ["Aaj ka homework kya hai?", "Fines kitne pending hain?"])
            .map(c => `<button type="button" class="ai-chip">${esc(c)}</button>`).join("");
        return `
        <div class="content-card ai-card">
            <div class="card-heading"><div><h5>AI Assistant</h5><p>Apna sawal likhein</p></div></div>
            <div class="ai-log" id="aiLog"></div>
            <div class="ai-chips">${chips}</div>
            <form id="aiForm" class="ai-form" autocomplete="off">
                <input type="text" class="form-control" id="aiInput" placeholder="Sawal likhein..." required>
                <button type="submit" class="primary-btn" id="aiSend"><i class="bi bi-send"></i></button>
            </form>
        </div>`;
    }

    function draw() {
        const log = document.getElementById("aiLog");
        if (!log) return;
        log.innerHTML = chat.length ? chat.map(m => `<div class="ai-msg ai-${m.who}">${esc(m.text)}</div>`).join("")
            : `<div class="empty-state">Koi sawal poochein.</div>`;
        log.scrollTop = log.scrollHeight;
    }

    async function ask(q) {
        chat.push({ who: "me", text: q });
        chat.push({ who: "bot", text: "..." });
        draw();
        const a = await answer(q);
        chat[chat.length - 1].text = a;
        draw();
    }

    function init() {
        if (window.AppConfig.package === "basic") return;
        draw();
        document.getElementById("aiForm").addEventListener("submit", function (e) {
            e.preventDefault();
            const i = document.getElementById("aiInput"), q = i.value.trim();
            if (!q) return;
            i.value = "";
            ask(q);
        });
        document.querySelector(".ai-chips").addEventListener("click", function (e) {
            const c = e.target.closest(".ai-chip");
            if (c) ask(c.textContent);
        });
    }

    window.Pages["ai-assistant"] = { html: html, init: init };
})();