// Role-wise sidebar — Final access update
//
// Role login se aata hai: auth.js window.applyRoleAccess(role, true) call karta hai.
// Shared: window.AppConfig.role, window.canAccess(pageName)
// Note: yeh sirf navigation control hai. Asli security backend se aayegi.

(function () {

    const ROLES = {
        "Owner / Principal": {
            pages: "*",
            home: "dashboard",
            note: "Full school-wide access: Dashboard, Students, Teachers, Attendance, Homework, Results, Admissions, Fees, Complaints, Fines, Books, Reports, Inquiries, AI Assistant aur Settings."
        },

        "Administrator": {
            pages: "*",
            home: "dashboard",
            note: "Students, Teachers, Attendance, Admissions, Complaints, Books, Settings. Naye users add karna aur role dena."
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
            note: "Apni assigned classes ki attendance, homework, results, class material, complaints aur fines."
        },

        "Accountant": {
            pages: ["fees", "fines"],
            home: "fees",
            note: "Sirf Fees aur Fines & Challans."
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
            note: "Sirf apna profile, bachay ka daily homework, exam results, attendance notices, fee reminders, complaints, learning material, fines aur challans."
        }
    };

    window.AppConfig = window.AppConfig || {};

    if (!window.AppConfig.role) {
        window.AppConfig.role = "Administrator";
    }

    function allowed(role, page) {

        const config = ROLES[role];

        // Unknown role ko access deny.
        if (!config) return false;

        return (
            config.pages === "*" ||
            config.pages.indexOf(page) !== -1
        );
    }

    // Dusre modules ke liye public permission helper.

    window.canAccess = function (page) {
        return allowed(
            window.AppConfig.role,
            page
        );
    };

    function esc(text) {

        const d = document.createElement("div");

        d.textContent = text;

        return d.innerHTML;
    }

    // ---------- Role Info Strip ----------

    function buildStrip() {

        const content =
            document.getElementById("pageContent");

        if (
            content &&
            !document.getElementById("roleStrip")
        ) {

            const strip = document.createElement("div");

            strip.id = "roleStrip";

            strip.className = "role-strip no-print";

            content.parentNode.insertBefore(
                strip,
                content
            );
        }
    }

    // ---------- Sidebar Filter ----------

    function applyRole() {

        const role = window.AppConfig.role;

        if (!ROLES[role]) return;

        document.querySelectorAll("[data-page]")
            .forEach(function (el) {

                // Sirf sidebar links; page ke andar ke buttons nahi.
                if (
                    !el.closest(".sidebar") &&
                    !el.closest(".sidebar-nav")
                ) {
                    return;
                }

                el.classList.toggle(
                    "role-hidden",
                    !allowed(role, el.dataset.page)
                );

            });

        const strip =
            document.getElementById("roleStrip");

        if (strip) {

            strip.innerHTML = `
                <i class="bi bi-person-badge"></i>
                <strong>${esc(role)}:</strong>
                ${esc(ROLES[role].note)}
            `;
        }

        // Agar current page ab allowed nahi, to home page par bhejo.

        const current = document.querySelector(
            ".sidebar [data-page].active"
        );

        if (
            current &&
            current.classList.contains("role-hidden")
        ) {

            const home =
                document.querySelector(
                    `.sidebar [data-page="${ROLES[role].home}"]`
                ) ||
                document.querySelector(
                    ".sidebar [data-page]:not(.role-hidden)"
                );

            if (home) home.click();
        }
    }

    // ---------- Login / Session Role Application ----------

    window.applyRoleAccess = function (role, goHome) {

        // Unknown role = minimum access.
        if (!ROLES[role]) {
            role = "Parent / Student";
        }

        window.AppConfig.role = role;

        buildStrip();

        applyRole();

        // Sidebar ke neeche profile.

        const name =
            window.AppConfig.currentUser || role;

        const box =
            document.querySelector(".school-profile");

        if (box) {

            const nameEl =
                box.querySelector("strong");

            const roleEl =
                box.querySelector("small");

            const avatarEl =
                box.querySelector(".profile-avatar");

            if (nameEl) {
                nameEl.textContent = name;
            }

            if (roleEl) {
                roleEl.textContent = role;
            }

            if (avatarEl) {
                avatarEl.textContent =
                    name.slice(0, 2).toUpperCase();
            }
        }

        // Dashboard greeting ko login user ke mutabiq refresh karo.

        if (
            typeof window.refreshDashboardGreeting === "function"
        ) {
            window.refreshDashboardGreeting();
        }

        if (goHome) {

            const home = document.querySelector(
                `.sidebar [data-page="${ROLES[role].home}"]`
            );

            if (home) home.click();
        }
    };

    // ---------- Guard: Hidden Page Click Block ----------

    document.addEventListener("click", function (e) {

        const link = e.target.closest("[data-page]");

        if (!link) return;

        if (
            !link.closest(".sidebar") &&
            !link.closest(".sidebar-nav")
        ) {
            return;
        }

        if (
            !allowed(
                window.AppConfig.role,
                link.dataset.page
            )
        ) {

            e.preventDefault();

            e.stopImmediatePropagation();
        }

    }, true);

})();