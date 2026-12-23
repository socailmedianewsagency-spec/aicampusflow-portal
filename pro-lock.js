// Premium package locks and the AI Assistant Coming Soon lock.
// The AI Assistant remains visible in the sidebar but does not open until a future update.

(function () {
    function isBasic() {
        return window.AppConfig && window.AppConfig.package === "basic";
    }

    function esc(t) {
        const d = document.createElement("div");
        d.textContent = t;
        return d.innerHTML;
    }

    const AI_ASSISTANT_MESSAGE =
        "AI Assistant — Coming Soon! This feature will be unlocked in an upcoming update.";

    function getAiAssistantLink() {
        return document.querySelector('.sidebar [data-page="ai-assistant"]');
    }

    function applyAiAssistantComingSoon(link) {
        link = link || getAiAssistantLink();
        if (!link) return;

        link.classList.remove("pro-locked");
        link.setAttribute("title", "AI Assistant — Coming Soon");
        link.setAttribute("aria-label", "AI Assistant — Coming Soon");

        // Replace the old package-specific PRO badge with a neutral Coming Soon tag.
        const oldProBadge = link.querySelector(".pro-badge");
        if (oldProBadge) oldProBadge.hidden = true;

        let badge = link.querySelector("[data-ai-coming-soon-badge]");

        if (!badge) {
            badge = document.createElement("span");
            badge.className = "ai-coming-soon-badge";
            badge.setAttribute("data-ai-coming-soon-badge", "true");
            badge.setAttribute("aria-hidden", "true");
            badge.textContent = "🔒 Soon";

            Object.assign(badge.style, {
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: "0",
                marginLeft: "auto",
                padding: "2px 7px",
                border: "1px solid rgba(148, 163, 184, 0.35)",
                borderRadius: "999px",
                background: "rgba(148, 163, 184, 0.12)",
                color: "inherit",
                fontSize: "10px",
                fontWeight: "600",
                lineHeight: "1.4",
                whiteSpace: "nowrap"
            });

            link.appendChild(badge);
        }
    }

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
            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("proModal")
            ).hide();

            const settingsLink = document.querySelector('[data-page="settings"]');
            if (settingsLink) settingsLink.click();
        });
    }

    window.showProModal = function (feature) {
        ensureModal();

        const admin = ["Administrator", "Owner / Principal"].includes(
            window.AppConfig.role
        );

        document.getElementById("proFeature").textContent =
            feature || "Yeh feature";

        document.getElementById("proGoSettings").hidden = !admin;

        document.getElementById("proHint").textContent = admin
            ? "Package badalne ke liye Settings > Package kholein."
            : "Upgrade ke liye apne Administrator se rabta karein.";

        bootstrap.Modal.getOrCreateInstance(
            document.getElementById("proModal")
        ).show();
    };

    window.proLockCard = function (title) {
        return `<div class="content-card pro-lock-card">
            <i class="bi bi-lock-fill"></i><h5>${esc(title)}</h5>
            <p>Yeh Premium Package ka hissa hai.</p>
            <button class="primary-btn" data-pro-open="${esc(title)}">Upgrade to Premium Package</button></div>`;
    };

    window.applyPackageLocks = function () {
        document.querySelectorAll('[data-premium="lock"]').forEach(function (el) {

            // AI Assistant has its own Coming Soon state, regardless of package.
            if (el.matches('.sidebar [data-page="ai-assistant"]')) return;

            el.classList.toggle("pro-locked", isBasic());

            const badge = el.querySelector(".pro-badge");
            if (badge) badge.hidden = !isBasic();
        });

        applyAiAssistantComingSoon();
    };

    // Capture the click before script.js handles sidebar navigation.
    document.addEventListener("click", function (event) {
        const target = event.target instanceof Element
            ? event.target
            : event.target && event.target.parentElement;

        if (!target) return;

        const aiAssistantLink = target.closest(
            '.sidebar [data-page="ai-assistant"]'
        );

        if (aiAssistantLink) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            applyAiAssistantComingSoon(aiAssistantLink);

            window.alert(AI_ASSISTANT_MESSAGE);
            return;
        }

        const open = target.closest("[data-pro-open]");

        if (open) {
            window.showProModal(open.dataset.proOpen);
            return;
        }

        const premiumLink = target.closest('[data-premium="lock"]');

        if (premiumLink && isBasic()) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            const label = premiumLink.querySelector("span");

            window.showProModal(
                label ? label.textContent.trim() : ""
            );
        }
    }, true);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", window.applyPackageLocks);
    } else {
        window.applyPackageLocks();
    }
})();