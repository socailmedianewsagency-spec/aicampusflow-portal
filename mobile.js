/* ==========================================================
   AI CAMPUS FLOW — MOBILE HELPERS
   1. Labels every data table cell (data-label) so phones can
      show table rows as cards (see mobile.css).
   2. Builds a bottom navigation bar from the sidebar links the
      signed-in role can see, plus a "More" button for the drawer.
   Self-contained: reads the DOM only, changes no app data.
   ========================================================== */
(function () {
    "use strict";

    // ---------- 1. Table → card labels ----------

    function headerLabels(table) {
        const head = table.tHead;
        if (!head || !head.rows.length) return null;
        const row = head.rows[head.rows.length - 1];
        const labels = [];
        Array.from(row.cells).forEach(function (cell) {
            const text = cell.textContent.replace(/\s+/g, " ").trim();
            const span = Math.max(1, cell.colSpan || 1);
            for (let i = 0; i < span; i++) labels.push(text);
        });
        return labels;
    }

    function labelTable(table) {
        if (table.closest(".sheet, .no-m-cards")) return;
        const labels = headerLabels(table);
        if (!labels) return;

        Array.from(table.tBodies).forEach(function (body) {
            Array.from(body.rows).forEach(function (row) {
                let col = 0;
                Array.from(row.cells).forEach(function (cell) {
                    if (!cell.hasAttribute("data-label") && !(cell.colSpan > 1)) {
                        cell.setAttribute("data-label", labels[col] || "");
                    }
                    col += Math.max(1, cell.colSpan || 1);
                });
            });
        });

        // Guarded: re-adding a class still fires the MutationObserver.
        if (!table.classList.contains("m-cards")) table.classList.add("m-cards");
        const wrap = table.closest(".table-responsive");
        if (wrap && !wrap.classList.contains("has-m-cards")) wrap.classList.add("has-m-cards");
    }

    function labelAll() {
        document
            .querySelectorAll("table.data-table, .table-responsive > table.table")
            .forEach(labelTable);
    }

    // ---------- 2. Bottom navigation ----------

    const PREFERRED = ["dashboard", "students", "attendance", "fees",
        "homework", "complaints", "teachers", "reports"];

    let nav = null;

    function visibleSidebarLinks() {
        return Array.from(document.querySelectorAll(".sidebar .nav-link[data-page]"))
            .filter(function (link) {
                return !link.classList.contains("role-hidden") &&
                    !link.hidden &&
                    getComputedStyle(link).display !== "none";
            });
    }

    function shortLabel(text) {
        const map = {
            "Fee Management": "Fees",
            "Fines & Challans": "Fines",
            "Books & Syllabus": "Books",
            "Inquiry Inbox": "Inbox",
            "AI Assistant": "AI"
        };
        text = text.replace(/PRO.*$/, "").trim();
        return map[text] || text;
    }

    function buildNav() {
        const links = visibleSidebarLinks();
        const byPage = {};
        links.forEach(function (l) { byPage[l.dataset.page] = l; });

        const picked = [];
        PREFERRED.forEach(function (p) {
            if (byPage[p] && picked.length < 4) picked.push(byPage[p]);
        });
        links.forEach(function (l) {
            if (picked.length < 4 && picked.indexOf(l) === -1 &&
                l.dataset.page !== "settings") picked.push(l);
        });

        const signature = picked.map(function (l) { return l.dataset.page; }).join(",");
        if (nav && nav.dataset.signature === signature) {
            syncActive();
            return;
        }

        if (!nav) {
            nav = document.createElement("nav");
            nav.className = "bottom-nav";
            nav.setAttribute("aria-label", "Quick navigation");
            document.body.appendChild(nav);

            nav.addEventListener("click", function (event) {
                const more = event.target.closest("[data-bn-more]");
                if (more) {
                    event.preventDefault();
                    const toggle = document.getElementById("menuToggle");
                    if (toggle) toggle.click();
                    return;
                }
                const item = event.target.closest("[data-bn-page]");
                if (!item) return;
                // Reuse the sidebar link so the app's own router/permissions run.
                const source = document.querySelector(
                    '.sidebar .nav-link[data-page="' + item.dataset.bnPage + '"]'
                );
                if (source) {
                    event.preventDefault();
                    source.click();
                }
            });
        }

        nav.dataset.signature = signature;
        nav.innerHTML = picked.map(function (l) {
            const icon = l.querySelector("i.bi");
            const label = l.querySelector("span:not(.pro-badge)");
            return '<a href="' + l.getAttribute("href") + '" data-bn-page="' + l.dataset.page + '">' +
                '<i class="' + (icon ? icon.className : "bi bi-circle") + '" aria-hidden="true"></i>' +
                "<span>" + shortLabel(label ? label.textContent : l.dataset.page) + "</span></a>";
        }).join("") +
            '<button type="button" data-bn-more aria-label="Open full menu">' +
            '<i class="bi bi-grid-3x3-gap-fill" aria-hidden="true"></i><span>More</span></button>';

        syncActive();
    }

    function currentPage() {
        const hash = (location.hash || "").replace(/^#\/?/, "").split(/[/?]/)[0];
        if (hash) return hash;
        const active = document.querySelector(".sidebar .nav-link.active[data-page]");
        return active ? active.dataset.page : "dashboard";
    }

    function syncActive() {
        if (!nav) return;
        const page = currentPage();
        let matched = false;
        nav.querySelectorAll("[data-bn-page]").forEach(function (a) {
            const on = a.dataset.bnPage === page;
            if (a.classList.contains("active") !== on) a.classList.toggle("active", on);
            if (on) { a.setAttribute("aria-current", "page"); matched = true; }
            else a.removeAttribute("aria-current");
        });
        const more = nav.querySelector("[data-bn-more]");
        if (more && more.classList.contains("active") === matched) {
            more.classList.toggle("active", !matched);
        }
    }

    // ---------- 3. Drawer polish ----------

    function addDrawerClose() {
        const sidebar = document.getElementById("sidebar");
        if (!sidebar || sidebar.querySelector(".sidebar-close")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sidebar-close";
        btn.setAttribute("aria-label", "Close menu");
        btn.innerHTML = '<i class="bi bi-x-lg" aria-hidden="true"></i>';
        btn.addEventListener("click", function () {
            const backdrop = document.getElementById("sidebarBackdrop");
            if (backdrop && !backdrop.hidden) backdrop.click();
            else sidebar.classList.remove("show");
        });
        const brand = sidebar.querySelector(".brand");
        if (brand) brand.appendChild(btn);
    }

    // ---------- Wiring ----------

    let queued = false;
    function refresh() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () {
            queued = false;
            labelAll();
            buildNav();
        });
    }

    function start() {
        addDrawerClose();
        refresh();
        new MutationObserver(refresh).observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["class", "hidden"]
        });
        window.addEventListener("hashchange", syncActive);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start);
    } else {
        start();
    }
})();
