// PRO lock (Step 17): Basic package mein Premium sidebar items hide nahi hote, "PRO 🔒" badge dikhate hain
// aur click par "Upgrade to Premium Package" popup khulta hai. Premium mein normal page khulta hai.
// Sidebar link par data-premium="lock" lagta hai. Shared: showProModal(), proLockCard(title), applyPackageLocks()

(function () {
    function isBasic() { return window.AppConfig && window.AppConfig.package === "basic"; }
    function esc(t) { const d = document.createElement("div"); d.textContent = t; return d.innerHTML; }

    function ensureModal() {
        if (document.getElementById("proModal")) return;
        document.body.insertAdjacentHTML("beforeend", `
        <div class="modal fade" id="proModal" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered"><div class="modal-content">
                <div class="modal-header"><h5 class="modal-title">Upgrade to Premium Package</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
                <div class="modal-body">
                    <p><strong id="proFeature"></strong> Premium Package mein shamil hai.</p>
                    <ul class="pro-list">
                        <li>WhatsApp, Facebook aur Instagram inquiries ka ek inbox</li>
                        <li>Admissions ki daily summary</li>
                        <li>Students aur Teachers ke liye In-App AI Assistant</li>
                        <li>Books ka AI Agent Access</li>
                    </ul>
                    <p class="sub-text mb-0" id="proHint"></p>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-light" data-bs-dismiss="modal">Baad mein</button>
                    <button type="button" class="primary-btn" id="proGoSettings" hidden>Package Settings kholein</button>
                </div>
            </div></div>
        </div>`);
        document.getElementById("proGoSettings").addEventListener("click", function () {
            bootstrap.Modal.getOrCreateInstance(document.getElementById("proModal")).hide();
            const s = document.querySelector('[data-page="settings"]');
            if (s) s.click();
        });
    }

    window.showProModal = function (feature) {
        ensureModal();
        const admin = ["Administrator", "Owner / Principal"].includes(window.AppConfig.role);
        document.getElementById("proFeature").textContent = feature || "Yeh feature";
        document.getElementById("proGoSettings").hidden = !admin;
        document.getElementById("proHint").textContent = admin
            ? "Package badalne ke liye Settings > Package kholein."
            : "Upgrade ke liye apne Administrator se rabta karein.";
        bootstrap.Modal.getOrCreateInstance(document.getElementById("proModal")).show();
    };

    window.proLockCard = function (title) {
        return `<div class="content-card pro-lock-card">
            <i class="bi bi-lock-fill"></i><h5>${esc(title)}</h5>
            <p>Yeh Premium Package ka hissa hai.</p>
            <button class="primary-btn" data-pro-open="${esc(title)}">Upgrade to Premium Package</button></div>`;
    };

    window.applyPackageLocks = function () {
        document.querySelectorAll('[data-premium="lock"]').forEach(function (el) {
            el.classList.toggle("pro-locked", isBasic());
            const b = el.querySelector(".pro-badge");
            if (b) b.hidden = !isBasic();
        });
    };

    document.addEventListener("click", function (e) {
        const open = e.target.closest("[data-pro-open]");
        if (open) { window.showProModal(open.dataset.proOpen); return; }
        const link = e.target.closest('[data-premium="lock"]');
        if (link && isBasic()) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const label = link.querySelector("span");
            window.showProModal(label ? label.textContent.trim() : "");
        }
    }, true);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", window.applyPackageLocks);
    } else {
        window.applyPackageLocks();
    }
})();