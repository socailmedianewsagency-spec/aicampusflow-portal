
// AI Campus Flow — Role-based navigation and page access.
// Navigation visibility is a UI convenience, not backend security.
// Data-level permissions remain enforced by RoleScope in auth.js.

(function () {
    "use strict";

    const ROLES = {
        "Owner / Principal": {
            pages: "*",
            home: "dashboard",
            note: "Full school-wide access to all modules, records, reports, settings and administration tools."
        },

        "Administrator": {
            pages: "*",
            home: "dashboard",
            note: "Administrative access across school modules. Student, staff, attendance, fee, complaint, fine and system actions are controlled by each module's permissions."
        },

        "Teacher": {
            pages: [
                "attendance",
                "students",
                "books",
                "complaints",
                "fines",
                "homework",
                "ai-assistant"
            ],
            home: "attendance",
            note: "Access is limited to assigned classes and permitted teaching tasks, including attendance, homework, complaints, fines and learning material."
        },

        "Accountant": {
            pages: ["fees", "fines"],
            home: "fees",
            note: "Access to fee records, fee collection and fine/challan payment actions."
        },

        "Parent / Student": {
            pages: [
                "students",
                "attendance",
                "fees",
                "complaints",
                "fines",
                "books",
                "homework",
                "ai-assistant"
            ],
            home: "attendance",
            note: "Read-only access to the linked student's profile, attendance, fees, homework, results, complaints, learning material and challans."
        }
    };

    window.AppConfig = window.AppConfig || {};
    // Until someone signs in, the app runs with the smallest role.
    // (In cloud mode the real role comes from the Supabase profile and
    // every read / write is enforced again by Row Level Security.)
    if (!window.AppConfig.role || !ROLES[window.AppConfig.role]) {
        window.AppConfig.role =
            window.AICF && window.AICF.enabled
                ? "Parent / Student"
                : "Administrator";
    }

    let dismissedForRole = "";

    function esc(value) {
        const node = document.createElement("div");
        node.textContent = value == null ? "" : String(value);
        return node.innerHTML;
    }

    function allowed(role, page) {
        const config = ROLES[role];
        if (!config || !page) return false;
        if (config.pages === "*") return true;
        return Array.isArray(config.pages) && config.pages.includes(String(page));
    }

    window.canAccess = function (pageName) {
        return allowed(window.AppConfig.role, pageName);
    };

    function buildStrip() {
        const content = document.getElementById("pageContent");
        if (!content || !content.parentNode) return;

        let strip = document.getElementById("roleStrip");
        if (!strip) {
            strip = document.createElement("div");
            strip.id = "roleStrip";
            strip.className = "role-strip no-print";
            strip.setAttribute("role", "status");
            strip.setAttribute("aria-live", "polite");
            content.parentNode.insertBefore(strip, content);
        }

        strip.innerHTML = `
            <div class="role-strip-inner">
                <div class="role-strip-message">
                    <i class="bi bi-person-badge" aria-hidden="true"></i>
                    <span class="role-strip-copy">
                        <strong id="roleStripName"></strong>
                        <span id="roleStripNote"></span>
                    </span>
                </div>
                <button type="button" class="role-strip-close" id="roleStripClose"
                    aria-label="Dismiss role information" title="Dismiss">
                    <i class="bi bi-x-lg" aria-hidden="true"></i>
                </button>
            </div>
        `;

        const close = document.getElementById("roleStripClose");
        if (close) {
            close.addEventListener("click", function () {
                dismissedForRole = window.AppConfig.role;
                strip.hidden = true;
            });
        }
    }

    function updateStrip(role) {
        const strip = document.getElementById("roleStrip");
        if (!strip) return;

        const config = ROLES[role];
        const name = document.getElementById("roleStripName");
        const note = document.getElementById("roleStripNote");

        if (name) name.textContent = role + ": ";
        if (note) note.textContent = config.note;
        strip.hidden = dismissedForRole === role;
    }

    function updateProfile(role) {
        const userName = String(
            window.AppConfig.currentUser || role
        );
        const profile = document.querySelector(".school-profile");
        if (!profile) return;

        const nameEl = profile.querySelector("strong");
        const roleEl = profile.querySelector("small");
        const avatarEl = profile.querySelector(".profile-avatar");

        if (nameEl) nameEl.textContent = userName;
        if (roleEl) roleEl.textContent = role;
        if (avatarEl) avatarEl.textContent = userName.slice(0, 2).toUpperCase();
    }

    function applySidebar(role) {
        document.querySelectorAll(".sidebar [data-page], .sidebar-nav [data-page]")
            .forEach(function (link) {
                const hasSidebar = link.closest(".sidebar") || link.closest(".sidebar-nav");
                if (!hasSidebar) return;
                link.classList.toggle("role-hidden", !allowed(role, link.dataset.page));
            });

        const active = document.querySelector(".sidebar [data-page].active, .sidebar-nav [data-page].active");
        if (active && active.classList.contains("role-hidden")) {
            const homeLink = document.querySelector(
                '.sidebar [data-page="' + ROLES[role].home + '"], .sidebar-nav [data-page="' + ROLES[role].home + '"]'
            );
            const firstAllowed = document.querySelector(
                ".sidebar [data-page]:not(.role-hidden), .sidebar-nav [data-page]:not(.role-hidden)"
            );
            const target = homeLink && !homeLink.classList.contains("role-hidden")
                ? homeLink
                : firstAllowed;
            if (target) target.click();
        }
    }

    window.applyRoleAccess = function (requestedRole, goHome) {
        const role = ROLES[requestedRole] ? requestedRole : "Parent / Student";
        window.AppConfig.role = role;

        buildStrip();
        applySidebar(role);
        updateStrip(role);
        updateProfile(role);

        if (typeof window.refreshDashboardGreeting === "function") {
            window.refreshDashboardGreeting();
        }

        if (goHome) {
            const home = document.querySelector(
                '.sidebar [data-page="' + ROLES[role].home + '"], .sidebar-nav [data-page="' + ROLES[role].home + '"]'
            );
            if (home && !home.classList.contains("role-hidden")) home.click();
        }
    };

    // Block clicks on hidden sidebar links, including clicks triggered by scripts.
    document.addEventListener("click", function (event) {
        const link = event.target && event.target.closest
            ? event.target.closest("[data-page]")
            : null;
        if (!link) return;
        if (!link.closest(".sidebar") && !link.closest(".sidebar-nav")) return;

        if (!allowed(window.AppConfig.role, link.dataset.page)) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);

})();
