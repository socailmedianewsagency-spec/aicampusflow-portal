// Books & Syllabus page module (VERSION 2)
// script.js is page ko window.Pages.books se load karta hai
//
// White Paper 3.4: Books / Syllabus aur Shop Vendors (jahan se kitabein milti hain).
//   Tab 1: Books & Syllabus  (book, syllabus file, kin vendors ke paas milti hai)
//   Tab 2: Shop Vendors      (vendor ka naam, phone, address, kaun si kitabein)
//
// AI Agent Access (switch, panel, card) sirf Premium package mein dikhta hai.
// Package abhi window.AppConfig.package se aata hai (default: premium).
// Settings page banne par wahan se "basic" / "premium" badla ja sakega.
//
// Demo: file upload mein sirf file ka naam aur size yaad rakha jata hai.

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

    const classes = [
        "Nursery", "Prep",
        "1", "2", "3", "4", "5",
        "6", "7", "8", "9", "10",
        "1st Year", "2nd Year"
    ];

    // Demo vendors
    const vendors = [
        { id: 1, name: "Al-Noor Book Depot", phone: "0300-1112200", address: "Main Bazaar" },
        { id: 2, name: "Ilm Corner Stationers", phone: "0301-2223300", address: "Model Town Market" },
        { id: 3, name: "Kitab Ghar", phone: "0302-3334400", address: "Station Road" }
    ];

    // Demo books. vendors = un vendors ki ids jahan yeh kitab milti hai
    const books = [
        { id: 1, cls: "5", subject: "English", title: "English Textbook - Class 5", file: { name: "english_syllabus_c5.pdf", size: 482000 }, ai: true, vendors: [1, 2] },
        { id: 2, cls: "5", subject: "Mathematics", title: "Mathematics - Class 5", file: { name: "math_syllabus_c5.pdf", size: 615000 }, ai: true, vendors: [1] },
        { id: 3, cls: "5", subject: "Urdu", title: "Urdu Kitab - Class 5", file: null, ai: false, vendors: [] },
        { id: 4, cls: "6", subject: "Science", title: "General Science - Class 6", file: { name: "science_syllabus_c6.pdf", size: 903000 }, ai: true, vendors: [2, 3] },
        { id: 5, cls: "6", subject: "Islamiat", title: "Islamiat - Class 6", file: null, ai: false, vendors: [] },
        { id: 6, cls: "7", subject: "Mathematics", title: "Mathematics - Class 7", file: { name: "math_syllabus_c7.pdf", size: 701000 }, ai: false, vendors: [3] }
    ];

    let nextBookId = 7;
    let nextVendorId = 4;
    let activeTab = "books";
    let editingBookId = null;
    let renderRef = null;      // abhi khuli hui page ka render function
    let lastNotice = "";
    let pendingUploadId = null;

    function formatSize(bytes) {
        if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB";
        return Math.max(1, Math.round(bytes / 1024)) + " KB";
    }

    function cloudBooksEnabled() {
        return !!(window.AICF && window.AICF.enabled);
    }

    function bookFromCloud(row) {
        let metadata = {};
        let notesText = row.syllabus_notes || "";
        try {
            const parsed = JSON.parse(row.syllabus_notes || "null");
            if (parsed && parsed.source === "aicf-books") {
                metadata = parsed;
                notesText = parsed.notes || "";
            }
        } catch (error) {}

        const fileUrl = row.file_url || "";
        const urlName = fileUrl ? fileUrl.split("/").pop() : "";
        return {
            id: row.id,
            cls: row.class_name || "",
            subject: row.subject || "",
            title: row.title || "",
            author: row.author || "",
            notes: notesText,
            fileUrl: fileUrl,
            file: metadata.file || (urlName ? { name: urlName, size: null } : null),
            ai: !!metadata.ai,
            vendors: Array.isArray(metadata.vendors) ? metadata.vendors : []
        };
    }

    function bookCloudValues(book) {
        return {
            id: book.id,
            cls: book.cls,
            subject: book.subject,
            title: book.title,
            author: book.author,
            fileUrl: book.fileUrl,
            syllabusNotes: JSON.stringify({
                source: "aicf-books",
                file: book.file || null,
                vendors: Array.isArray(book.vendors) ? book.vendors : [],
                ai: !!book.ai,
                notes: book.notes || ""
            })
        };
    }

    function showBookError(action, error) {
        console.error("[Books] " + action + " failed:", error);
        lastNotice = noticeHTML(action + " failed.", esc(error && error.message ? error.message : "Please try again."));
        if (renderRef) renderRef();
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

    function vendorName(id) {
        const v = vendors.find(x => x.id === id);
        return v ? v.name : "";
    }

    // Vendor checkboxes bharo (book modal ke andar)
    function fillVendorChecks(selected) {
        const box = document.getElementById("bVendorChecks");
        if (!vendors.length) {
            box.innerHTML = `<span class="text-muted small">Pehle Shop Vendors tab mein vendor add karo.</span>`;
            return;
        }
        box.innerHTML = vendors.map(function (v) {
            const checked = selected.indexOf(v.id) !== -1 ? "checked" : "";
            return `
            <div class="form-check">
                <input class="form-check-input" type="checkbox" value="${v.id}" id="vc${v.id}" ${checked}>
                <label class="form-check-label small" for="vc${v.id}">${esc(v.name)} <span class="text-muted">(${esc(v.address)})</span></label>
            </div>`;
        }).join("");
    }

    // ---------- Modals (sirf ek dafa body mein) ----------
    function ensureModals() {
        if (!document.getElementById("bookModal")) {
            const classOptions = classes.map(c =>
                `<option value="${esc(c)}">${c === "1st Year" || c === "2nd Year" ? esc(c) : "Class " + esc(c)}</option>`
            ).join("");

            document.body.insertAdjacentHTML("beforeend", `
            <div class="modal fade" id="bookModal" tabindex="-1" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title" id="bookModalTitle">Add Book</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" title="Close"></button>
                        </div>
                        <form id="bookForm" novalidate>
                            <div class="modal-body">
                                <div class="row g-3">
                                    <div class="col-md-4">
                                        <label class="form-label" for="bClass">Class</label>
                                        <select class="form-select" id="bClass">${classOptions}</select>
                                    </div>
                                    <div class="col-md-8">
                                        <label class="form-label" for="bSubject">Subject</label>
                                        <input type="text" class="form-control" id="bSubject" required>
                                    </div>
                                    <div class="col-12">
                                        <label class="form-label" for="bTitle">Book Title</label>
                                        <input type="text" class="form-control" id="bTitle" required>
                                    </div>
                                    <div class="col-12">
                                        <label class="form-label" for="bFile">Syllabus File (optional)</label>
                                        <input type="file" class="form-control" id="bFile" accept=".pdf,.doc,.docx">
                                    </div>
                                    <div class="col-12">
                                        <div class="form-label" id="bVendorChecksLabel">Available at these shop vendors</div>
                                        <div id="bVendorChecks" class="vendor-checks" role="group" aria-labelledby="bVendorChecksLabel"></div>
                                    </div>
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
                                <button type="submit" class="primary-btn">Save Book</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>`);

            const form = document.getElementById("bookForm");

            form.addEventListener("submit", async function (e) {
                e.preventDefault();
                if (!form.checkValidity()) {
                    form.classList.add("was-validated");
                    return;
                }

                const picked = document.getElementById("bFile").files[0];
                const vendorIds = Array.from(document.querySelectorAll("#bVendorChecks input:checked"))
                    .map(x => Number(x.value));

                const data = {
                    cls: document.getElementById("bClass").value,
                    subject: document.getElementById("bSubject").value.trim(),
                    title: document.getElementById("bTitle").value.trim(),
                    vendors: vendorIds
                };

                try {
                    if (editingBookId !== null) {
                        const b = books.find(x => String(x.id) === String(editingBookId));
                        if (b) {
                            const updated = Object.assign({}, b, data);
                            if (picked) {
                                updated.file = { name: picked.name, size: picked.size };
                                updated.fileUrl = "";
                            }
                            if (cloudBooksEnabled()) {
                                Object.assign(updated, bookFromCloud(await window.AICF.books.save(bookCloudValues(updated))));
                            }
                            Object.assign(b, updated);
                            lastNotice = noticeHTML("Book update ho gayi.", esc(b.title) + " ki tafseel save ho gayi.");
                        }
                    } else {
                        const added = Object.assign({
                            id: cloudBooksEnabled() ? null : nextBookId++,
                            file: picked ? { name: picked.name, size: picked.size } : null,
                            ai: false
                        }, data);
                        if (cloudBooksEnabled()) {
                            Object.assign(added, bookFromCloud(await window.AICF.books.save(bookCloudValues(added))));
                        }
                        books.unshift(added);
                        lastNotice = noticeHTML("Book add ho gayi.",
                            isPremium() ? "AI Agent access abhi band hai. Table mein switch on karo." : "Book list mein shamil ho gayi.");
                    }
                } catch (error) {
                    showBookError("Book save", error);
                    return;
                }

                editingBookId = null;
                form.reset();
                form.classList.remove("was-validated");
                bootstrap.Modal.getOrCreateInstance(document.getElementById("bookModal")).hide();
                if (renderRef) renderRef();
            });
        }

        if (!document.getElementById("vendorModal")) {
            document.body.insertAdjacentHTML("beforeend", `
            <div class="modal fade" id="vendorModal" tabindex="-1" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Add Shop Vendor</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" title="Close"></button>
                        </div>
                        <form id="vendorForm" novalidate>
                            <div class="modal-body">
                                <div class="row g-3">
                                    <div class="col-12">
                                        <label class="form-label" for="vName">Shop Name</label>
                                        <input type="text" class="form-control" id="vName" required>
                                    </div>
                                    <div class="col-md-5">
                                        <label class="form-label" for="vPhone">Phone</label>
                                        <input type="text" class="form-control" id="vPhone" placeholder="03XX-XXXXXXX" required>
                                    </div>
                                    <div class="col-md-7">
                                        <label class="form-label" for="vAddress">Address</label>
                                        <input type="text" class="form-control" id="vAddress" required>
                                    </div>
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
                                <button type="submit" class="primary-btn">Save Vendor</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>`);

            const vform = document.getElementById("vendorForm");

            vform.addEventListener("submit", function (e) {
                e.preventDefault();
                if (!vform.checkValidity()) {
                    vform.classList.add("was-validated");
                    return;
                }

                const v = {
                    id: nextVendorId++,
                    name: document.getElementById("vName").value.trim(),
                    phone: document.getElementById("vPhone").value.trim(),
                    address: document.getElementById("vAddress").value.trim()
                };
                vendors.push(v);

                lastNotice = noticeHTML("Vendor add ho gaya.", esc(v.name) + " list mein shamil hai. Books tab mein kitab edit karke isay link karo.");

                vform.reset();
                vform.classList.remove("was-validated");
                bootstrap.Modal.getOrCreateInstance(document.getElementById("vendorModal")).hide();
                if (renderRef) renderRef();
            });
        }
    }

    function openBookModal(book) {
        const form = document.getElementById("bookForm");
        form.reset();
        form.classList.remove("was-validated");

        if (book) {
            editingBookId = book.id;
            document.getElementById("bookModalTitle").textContent = "Edit Book";
            document.getElementById("bClass").value = book.cls;
            document.getElementById("bSubject").value = book.subject;
            document.getElementById("bTitle").value = book.title;
            fillVendorChecks(book.vendors);
        } else {
            editingBookId = null;
            document.getElementById("bookModalTitle").textContent = "Add Book";
            fillVendorChecks([]);
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById("bookModal")).show();
    }

    // ---------- Page HTML ----------
    function html() {
        const premium = isPremium();
        const classFilter = classes.map(c =>
            `<option value="${esc(c)}">${c === "1st Year" || c === "2nd Year" ? esc(c) : "Class " + esc(c)}</option>`
        ).join("");

        const aiCard = premium ? `
            <div class="stat-card">
                <div class="stat-icon orange"><i class="bi bi-robot"></i></div>
                <div><span>AI Agent Access</span><h3 id="bkAi">0</h3><small>Books enabled</small></div>
            </div>` : "";

        const aiHead = premium ? `<th>AI Agent Access</th>` : "";

        const aiPanel = premium ? `
        <div class="content-card ai-panel">
            <div class="card-heading">
                <div>
                    <h5>AI Agent Knowledge Base</h5>
                    <p>Yeh woh books hain jin se AI Agent jawab de sakega</p>
                </div>
                <span class="card-badge">Premium</span>
            </div>
            <div id="aiChips"></div>
        </div>` : "";

        return `
        <div class="att-summary adm-summary">
            <div class="stat-card">
                <div class="stat-icon blue"><i class="bi bi-book-half"></i></div>
                <div><span>Total Books</span><h3 id="bkTotal">0</h3></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon green"><i class="bi bi-file-earmark-check-fill"></i></div>
                <div><span>Syllabus Uploaded</span><h3 id="bkUploaded">0</h3><small id="bkMissing"></small></div>
            </div>
            <div class="stat-card">
                <div class="stat-icon red"><i class="bi bi-shop"></i></div>
                <div><span>Shop Vendors</span><h3 id="vnTotal">0</h3></div>
            </div>
            ${aiCard}
        </div>

        <div class="tab-bar">
            <button type="button" class="tab-btn ${activeTab === "books" ? "active" : ""}" data-tab="books">
                <i class="bi bi-book-half" aria-hidden="true"></i> Books &amp; Syllabus
            </button>
            <button type="button" class="tab-btn ${activeTab === "vendors" ? "active" : ""}" data-tab="vendors">
                <i class="bi bi-shop" aria-hidden="true"></i> Shop Vendors
            </button>
        </div>

        <div id="tabBooks" ${activeTab === "books" ? "" : "hidden"}>
            <div class="page-toolbar">
                <div class="search-box">
                    <i class="bi bi-search" aria-hidden="true"></i>
                    <label class="visually-hidden" for="bkSearch">Search books by subject or title</label>
                    <input type="text" id="bkSearch" placeholder="Search subject or book title..." aria-label="Search books by subject or title">
                </div>
                <label class="visually-hidden" for="bkClass">Filter books by class</label>
                <select class="form-select filter-select" id="bkClass" aria-label="Filter books by class">
                    <option value="">All Classes</option>
                    ${classFilter}
                </select>
                <button type="button" class="primary-btn" id="addBookBtn">
                    <i class="bi bi-plus-lg" aria-hidden="true"></i> Add Book
                </button>
            </div>

            <div class="content-card table-card">
                <div class="card-heading">
                    <div>
                        <h5>Books &amp; Syllabus</h5>
                        <p id="bkCount"></p>
                    </div>
                </div>
                <div class="table-responsive">
                    <table class="table align-middle data-table">
                        <thead>
                            <tr>
                                <th>Book</th>
                                <th>Class</th>
                                <th>Syllabus File</th>
                                <th>Available At</th>
                                ${aiHead}
                                <th class="text-end">Action</th>
                            </tr>
                        </thead>
                        <tbody id="bkRows"></tbody>
                    </table>
                </div>
            </div>

            <div id="bkNoticePanel"></div>
            ${aiPanel}
        </div>

        <div id="tabVendors" ${activeTab === "vendors" ? "" : "hidden"}>
            <div class="page-toolbar">
                <div class="search-box">
                    <i class="bi bi-search" aria-hidden="true"></i>
                    <label class="visually-hidden" for="vnSearch">Search vendors by name or address</label>
                    <input type="text" id="vnSearch" placeholder="Search shop or address..." aria-label="Search vendors by name or address">
                </div>
                <button type="button" class="primary-btn" id="addVendorBtn">
                    <i class="bi bi-plus-lg" aria-hidden="true"></i> Add Vendor
                </button>
            </div>

            <div class="content-card table-card">
                <div class="card-heading">
                    <div>
                        <h5>Shop Vendors</h5>
                        <p id="vnCount">Jahan se students ki kitabein mil sakti hain</p>
                    </div>
                </div>
                <div class="table-responsive">
                    <table class="table align-middle data-table">
                        <thead>
                            <tr>
                                <th>Shop</th>
                                <th>Phone</th>
                                <th>Kitabein Available</th>
                                <th class="text-end">Action</th>
                            </tr>
                        </thead>
                        <tbody id="vnRows"></tbody>
                    </table>
                </div>
            </div>

            <div id="vnNoticePanel"></div>
        </div>

        <input type="file" id="bkHiddenFile" accept=".pdf,.doc,.docx" aria-label="Choose a syllabus file" hidden>`;
    }

    // ---------- Page logic ----------
    function init() {
        ensureModals();

        const premium = isPremium();
        if (cloudBooksEnabled()) books.splice(0, books.length);

        const searchEl = document.getElementById("bkSearch");
        const classEl = document.getElementById("bkClass");
        const vnSearchEl = document.getElementById("vnSearch");
        const hiddenFile = document.getElementById("bkHiddenFile");

        function updateCounts() {
            const uploaded = books.filter(b => b.file).length;
            document.getElementById("bkTotal").textContent = books.length;
            document.getElementById("bkUploaded").textContent = uploaded;
            document.getElementById("bkMissing").textContent = (books.length - uploaded) + " ka syllabus baqi";
            document.getElementById("vnTotal").textContent = vendors.length;
            const aiEl = document.getElementById("bkAi");
            if (aiEl) aiEl.textContent = books.filter(b => b.ai).length;
        }

        function renderAiChips() {
            const box = document.getElementById("aiChips");
            if (!box) return;

            const cls = classEl.value;
            const enabled = books.filter(b => b.ai && (!cls || b.cls === cls));

            if (!enabled.length) {
                box.innerHTML = `<p class="empty-state">Abhi kisi book ka AI access on nahi hai.</p>`;
                return;
            }
            box.innerHTML = enabled.map(function (b) {
                return `<span class="ai-chip"><i class="bi bi-check-circle-fill" aria-hidden="true"></i> ${esc(b.title)}</span>`;
            }).join("");
        }

        function renderBooks() {
            const q = searchEl.value.toLowerCase().trim();
            const cls = classEl.value;

            const list = books.filter(function (b) {
                const text = (b.subject + " " + b.title).toLowerCase();
                return (!q || text.includes(q)) && (!cls || b.cls === cls);
            });

            document.getElementById("bkCount").textContent = list.length + " of " + books.length + " books";

            const tbody = document.getElementById("bkRows");
            const cols = premium ? 6 : 5;

            if (!list.length) {
                tbody.innerHTML = `<tr><td colspan="${cols}" class="empty-state">No books found.</td></tr>`;
            } else {
                tbody.innerHTML = list.map(function (b) {
                    const fileCell = b.file
                        ? `<span class="file-pill"><i class="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i> ${esc(b.file.name)} ${b.file.size == null ? "" : `<small>(${formatSize(b.file.size)})</small>`}</span>`
                        : `<span class="text-muted small">Upload nahi hua</span>`;

                    const vendorCell = b.vendors.length
                        ? b.vendors.map(id => `<span class="vendor-chip"><i class="bi bi-shop" aria-hidden="true"></i> ${esc(vendorName(id))}</span>`).join("")
                        : `<span class="text-muted small">Vendor link nahi</span>`;

                    let aiCell = "";
                    if (premium) {
                        // AI access sirf tab on ho sakta hai jab syllabus upload ho
                        aiCell = b.file
                            ? `<td><div class="form-check form-switch">
                                   <input class="form-check-input" type="checkbox" data-ai="${b.id}" aria-label="Enable AI access for ${esc(b.title)}" title="Enable AI access" ${b.ai ? "checked" : ""}>
                               </div></td>`
                            : `<td><span class="text-muted small" title="Pehle syllabus upload karo"><i class="bi bi-lock-fill" aria-hidden="true"></i> Pehle upload karo</span></td>`;
                    }

                    return `
                    <tr>
                        <td>
                            <strong>${esc(b.title)}</strong>
                            <div class="sub-text">${esc(b.subject)}</div>
                        </td>
                        <td>${esc(b.cls)}</td>
                        <td>${fileCell}</td>
                        <td class="wrap-cell">${vendorCell}</td>
                        ${aiCell}
                        <td class="text-end">
                            <button type="button" class="outline-btn small-btn" data-upload="${b.id}" aria-label="${b.file ? "Replace" : "Upload"} syllabus for ${esc(b.title)}" title="${b.file ? "Replace syllabus file" : "Upload syllabus file"}">
                                <i class="bi bi-upload" aria-hidden="true"></i> ${b.file ? "Replace" : "Upload"}
                            </button>
                            <button type="button" class="icon-btn" data-edit="${b.id}" title="Edit ${esc(b.title)}" aria-label="Edit ${esc(b.title)}"><i class="bi bi-pencil" aria-hidden="true"></i></button>
                            <button type="button" class="icon-btn" data-delete="${b.id}" title="Delete ${esc(b.title)}" aria-label="Delete ${esc(b.title)}"><i class="bi bi-trash" aria-hidden="true"></i></button>
                        </td>
                    </tr>`;
                }).join("");
            }

            document.getElementById("bkNoticePanel").innerHTML = activeTab === "books" ? lastNotice : "";
            renderAiChips();
        }

        function renderVendors() {
            const q = vnSearchEl.value.toLowerCase().trim();

            const list = vendors.filter(function (v) {
                return !q || (v.name + " " + v.address).toLowerCase().includes(q);
            });

            document.getElementById("vnCount").textContent = list.length + " of " + vendors.length + " vendors";

            const tbody = document.getElementById("vnRows");

            if (!list.length) {
                tbody.innerHTML = `<tr><td colspan="4" class="empty-state">No vendors found.</td></tr>`;
            } else {
                tbody.innerHTML = list.map(function (v) {
                    const linked = books.filter(b => b.vendors.indexOf(v.id) !== -1);
                    const chips = linked.slice(0, 3).map(function (b) {
                        return `<span class="vendor-chip">Class ${esc(b.cls)} ${esc(b.subject)}</span>`;
                    }).join("");
                    const more = linked.length > 3 ? `<span class="sub-text">+${linked.length - 3} aur</span>` : "";
                    const booksCell = linked.length
                        ? chips + more
                        : `<span class="text-muted small">Abhi koi book link nahi</span>`;

                    return `
                    <tr>
                        <td>
                            <strong>${esc(v.name)}</strong>
                            <div class="sub-text"><i class="bi bi-geo-alt" aria-hidden="true"></i> ${esc(v.address)}</div>
                        </td>
                        <td><a class="tel-link" href="tel:${esc(v.phone)}">${esc(v.phone)}</a></td>
                        <td class="wrap-cell">${booksCell}</td>
                        <td class="text-end">
                            <button type="button" class="icon-btn" data-vdelete="${v.id}" title="Delete ${esc(v.name)}" aria-label="Delete vendor ${esc(v.name)}"><i class="bi bi-trash" aria-hidden="true"></i></button>
                        </td>
                    </tr>`;
                }).join("");
            }

            document.getElementById("vnNoticePanel").innerHTML = activeTab === "vendors" ? lastNotice : "";
        }

        function renderAll() {
            updateCounts();
            renderBooks();
            renderVendors();
        }

        renderRef = renderAll;

        // ---------- Tabs ----------
        document.querySelectorAll(".tab-btn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeTab = btn.dataset.tab;
                lastNotice = "";
                document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b === btn));
                document.getElementById("tabBooks").hidden = activeTab !== "books";
                document.getElementById("tabVendors").hidden = activeTab !== "vendors";
                renderAll();
            });
        });

        // ---------- Books events ----------
        searchEl.addEventListener("input", renderBooks);
        classEl.addEventListener("change", renderBooks);

        document.getElementById("addBookBtn").addEventListener("click", function () {
            openBookModal(null);
        });

        hiddenFile.addEventListener("change", async function () {
            const picked = hiddenFile.files[0];
            if (!picked || pendingUploadId === null) return;

            const b = books.find(x => String(x.id) === String(pendingUploadId));
            if (b) {
                const updated = Object.assign({}, b, {
                    file: { name: picked.name, size: picked.size },
                    fileUrl: ""
                });
                try {
                    if (cloudBooksEnabled()) {
                        Object.assign(updated, bookFromCloud(await window.AICF.books.save(bookCloudValues(updated))));
                    }
                } catch (error) {
                    hiddenFile.value = "";
                    pendingUploadId = null;
                    showBookError("Syllabus save", error);
                    return;
                }
                Object.assign(b, updated);
                lastNotice = noticeHTML(
                    "Syllabus upload ho gaya.",
                    esc(picked.name) + " save ho gayi." + (premium ? " Ab AI Agent access ka switch on kar sakte ho." : "") +
                    (cloudBooksEnabled() ? "" : " (Demo: asli file storage agle phase mein.)")
                );
            }
            hiddenFile.value = "";
            pendingUploadId = null;
            renderAll();
        });

        const bkRows = document.getElementById("bkRows");

        bkRows.addEventListener("click", function (e) {
            const uploadBtn = e.target.closest("[data-upload]");
            const editBtn = e.target.closest("[data-edit]");
            const deleteBtn = e.target.closest("[data-delete]");

            if (uploadBtn) {
                pendingUploadId = uploadBtn.dataset.upload;
                hiddenFile.click();
            }

            if (editBtn) {
                const b = books.find(x => String(x.id) === editBtn.dataset.edit);
                if (b) openBookModal(b);
            }

            if (deleteBtn) {
                if (confirm("Is book ko delete karna hai?")) {
                    const id = deleteBtn.dataset.delete;
                    const remove = async function () {
                        try {
                            if (cloudBooksEnabled()) await window.AICF.books.delete(id);
                            const index = books.findIndex(x => String(x.id) === id);
                            if (index !== -1) books.splice(index, 1);
                            renderAll();
                        } catch (error) {
                            showBookError("Book delete", error);
                        }
                    };
                    remove();
                }
            }
        });

        // AI Agent access switch (sirf Premium)
        bkRows.addEventListener("change", function (e) {
            const sw = e.target.closest("[data-ai]");
            if (!sw) return;
            const b = books.find(x => String(x.id) === sw.dataset.ai);
            if (!b) return;
            const prior = b.ai;
            b.ai = sw.checked;

            const updateAccess = async function () {
                try {
                    if (cloudBooksEnabled()) {
                        Object.assign(b, bookFromCloud(await window.AICF.books.save(bookCloudValues(b))));
                    }
                    lastNotice = noticeHTML(
                        b.ai ? "AI Agent access on ho gaya." : "AI Agent access band ho gaya.",
                        b.ai
                            ? esc(b.title) + " ab AI Agent ke knowledge base mein shamil hai. (Demo: asli AI connection agle phase mein.)"
                            : esc(b.title) + " AI Agent ke knowledge base se hata di gayi."
                    );
                    renderAll();
                } catch (error) {
                    b.ai = prior;
                    showBookError("AI access save", error);
                }
            };
            updateAccess();
        });

        // ---------- Vendors events ----------
        vnSearchEl.addEventListener("input", renderVendors);

        document.getElementById("addVendorBtn").addEventListener("click", function () {
            const vform = document.getElementById("vendorForm");
            vform.reset();
            vform.classList.remove("was-validated");
            bootstrap.Modal.getOrCreateInstance(document.getElementById("vendorModal")).show();
        });

        document.getElementById("vnRows").addEventListener("click", function (e) {
            const del = e.target.closest("[data-vdelete]");
            if (!del) return;

            const id = Number(del.dataset.vdelete);
            if (confirm("Is vendor ko delete karna hai? Books se bhi link hat jayega.")) {
                const index = vendors.findIndex(x => x.id === id);
                if (index !== -1) vendors.splice(index, 1);
                books.forEach(function (b) {
                    b.vendors = b.vendors.filter(v => v !== id);
                });
                renderAll();
                if (cloudBooksEnabled()) {
                    window.AICF.ready.then(async function () {
                        try {
                            const rows = await window.AICF.books.list();
                            books.splice(0, books.length, ...rows.map(bookFromCloud));
                            lastNotice = "";
                            renderAll();
                        } catch (error) {
                            books.splice(0, books.length);
                            showBookError("Books load", error);
                        }
                    });
                }
            }
        });

        renderAll();
    }

    window.Pages.books = { html: html, init: init };

})();