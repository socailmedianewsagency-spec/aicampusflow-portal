// Daily Homework module — role-scoped and assignment-aware.
// Parent/Student: linked child's class, read-only.
// Teacher: Class Teacher gets all subjects in own class;
// Subject Teacher gets only assigned subject in assigned classes.
// Administrator: manage all homework. Data: edumanage_homework.

(function () {
    "use strict";

    window.Pages = window.Pages || {};

    const KEY = "edumanage_homework";
    const RESULTS_KEY = "edumanage_exam_results";

    const CLASSES = [
        "Nursery", "Prep",
        "1", "2", "3", "4", "5",
        "6", "7", "8", "9", "10",
        "1st Year", "2nd Year"
    ];

    const SUBJECTS = [
        "Urdu",
        "English",
        "Mathematics",
        "Science",
        "Islamiat",
        "Social Studies",
        "Computer",
        "Other"
    ];

    function esc(value) {
        const node = document.createElement("div");
        node.textContent = value == null ? "" : String(value);
        return node.innerHTML;
    }

    // Pakistan mobile ko Wapio/n8n international format mein convert karo.
    function toWhatsAppPhone(phone) {
        const digits = String(phone || "").replace(/\D/g, "");

        if (/^03\d{9}$/.test(digits)) return "92" + digits.slice(1);
        if (/^3\d{9}$/.test(digits)) return "92" + digits;
        if (/^923\d{9}$/.test(digits)) return digits;

        return "";
    }

    function today() {
        const date = new Date();

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function role() {
        return window.RoleScope
            ? window.RoleScope.getRole()
            : (window.AppConfig.role || "");
    }

    function currentUser() {
        return window.RoleScope
            ? window.RoleScope.getUser()
            : null;
    }

    function isParent() {
        return role() === "Parent / Student";
    }

    function isTeacher() {
        return role() === "Teacher";
    }

    function isAdministrator() {
        return ["Administrator", "Owner / Principal"].includes(role());
    }

    function canAssign() {
        return isTeacher() || isAdministrator();
    }

    function normalizeClass(value) {
        return String(value == null ? "" : value)
            .trim()
            .replace(/^(class|grade)\s*/i, "")
            .split(/[-–—]/)[0]
            .trim();
    }

    function classOptionLabel(value) {
        const className = normalizeClass(value);
        return /^(1st Year|2nd Year)$/i.test(className)
            ? className
            : "Class " + className;
    }

    function allowedClasses() {
        if (window.RoleScope) {
            return window.RoleScope.getAllowedClasses();
        }

        return [];
    }

    // ---------- Teacher Assignments ----------

    function teacherAssignments() {

        const user = currentUser();

        if (!user) return [];

        let rows = [];

        try {
            if (
                window.TeacherAssignmentStore &&
                typeof window.TeacherAssignmentStore.list === "function"
            ) {
                rows = window.TeacherAssignmentStore.list();
            } else {
                const raw = localStorage.getItem("edumanage_teacher_assignments");
                rows = raw ? JSON.parse(raw) : [];
            }
        } catch (error) {
            rows = [];
        }

        if (!Array.isArray(rows)) return [];

        return rows.filter(row =>
            Number(row.teacherId) === Number(user.id) ||
            (
                !row.teacherId &&
                String(row.teacherName || "").trim().toLowerCase() ===
                String(user.name || "").trim().toLowerCase()
            )
        );
    }

    function assignmentClasses() {

        return Array.from(
            new Set(

                teacherAssignments()
                    .map(row => normalizeClass(row.className))
                    .filter(Boolean)

            )
        );
    }

    function subjectsForClass(className) {

        if (!isTeacher()) {
            return SUBJECTS.slice();
        }

        if (isClassTeacherInClass(className)) {
            return SUBJECTS.slice();
        }

        return Array.from(
            new Set(
                teacherAssignments()
                    .filter(
                        row =>
                            normalizeClass(row.className) ===
                            normalizeClass(className)
                    )
                    .map(row => row.subject)
                    .filter(Boolean)
            )
        );
    }

    function isClassTeacherInClass(className) {
        return teacherAssignments().some(row =>
            normalizeClass(row.className) === normalizeClass(className) &&
            (
                row.classTeacher === true ||
                String(row.classTeacher || "").trim().toLowerCase() === "yes"
            )
        );
    }

    function canAccessHomeworkRecord(item) {
        if (!isTeacher()) return true;

        if (window.RoleScope &&
            typeof window.RoleScope.canAccessClassSubject === "function") {
            return window.RoleScope.canAccessClassSubject(
                item.cls,
                item.subject,
                item.createdById
            );
        }

        const rows = teacherAssignments().filter(row =>
            normalizeClass(row.className) === normalizeClass(item.cls)
        );

        if (!rows.length) return false;

        if (rows.some(row =>
            row.classTeacher === true ||
            String(row.classTeacher || "").trim().toLowerCase() === "yes"
        )) return true;

        return rows.some(row =>
            String(row.subject || "").trim().toLowerCase() ===
            String(item.subject || "").trim().toLowerCase()
        );
    }

    // ---------- Persistent Homework + Results Data ----------

    let homeworkNeedsDemoSeed = false;
    let resultsNeedDemoSeed = false;

    function readArray(key) {
        try {
            const raw = localStorage.getItem(key);
            if (raw === null) return { exists: false, rows: [] };

            const parsed = JSON.parse(raw);

            return {
                exists: true,
                rows: Array.isArray(parsed) ? parsed : []
            };
        } catch (error) {
            return { exists: false, rows: [] };
        }
    }

    const homeworkLoad = readArray(KEY);
    let items = homeworkLoad.rows.map(function (item) {
        return {
            ...item,
            id: Number(item.id),
            cls: String(item.cls || item.className || ""),
            section: String(item.section || ""),
            subject: String(item.subject || "Other"),
            title: String(item.title || ""),
            details: String(item.details || ""),
            due: String(item.due || ""),
            by: String(item.by || ""),
            created: String(item.created || ""),
            createdById: item.createdById == null ? null : Number(item.createdById)
        };
    });
    homeworkNeedsDemoSeed = !homeworkLoad.exists;

    const resultLoad = readArray(RESULTS_KEY);
    let results = resultLoad.rows.map(normalizeResult);
    resultsNeedDemoSeed = !resultLoad.exists;

    function normalizeResult(item, index) {
        const obtained = Number(item.obtainedMarks) || 0;
        const total = Number(item.totalMarks) || 100;
        const percentage = total > 0
            ? Math.round((obtained / total) * 10000) / 100
            : 0;

        return {
            id: Number(item.id) || index + 1,
            studentId: Number(item.studentId),
            studentName: String(item.studentName || item.student || ""),
            className: String(item.className || item.cls || ""),
            section: String(item.section || ""),
            subject: String(item.subject || ""),
            examName: String(item.examName || item.exam || "Assessment"),
            obtainedMarks: obtained,
            totalMarks: total,
            percentage: item.percentage == null ? percentage : Number(item.percentage),
            grade: String(item.grade || gradeFromPercentage(percentage)),
            date: String(item.date || item.createdAt || today()),
            teacherUserId: item.teacherUserId == null ? null : Number(item.teacherUserId),
            teacherName: String(item.teacherName || item.createdBy || "")
        };
    }

    function gradeFromPercentage(value) {
        if (value >= 90) return "A+";
        if (value >= 80) return "A";
        if (value >= 70) return "B";
        if (value >= 60) return "C";
        if (value >= 50) return "D";
        return "F";
    }

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(items));
            return true;
        } catch (error) {
            return false;
        }
    }

    function saveResults() {
        try {
            localStorage.setItem(RESULTS_KEY, JSON.stringify(results));
            return true;
        } catch (error) {
            return false;
        }
    }

    function nextId() {
        return items.reduce(
            (max, item) => Math.max(max, Number(item.id) || 0),
            0
        ) + 1;
    }

    function nextResultId() {
        return results.reduce(
            (max, item) => Math.max(max, Number(item.id) || 0),
            0
        ) + 1;
    }

    function allMasterStudents() {
        return typeof window.__getAllStudents === "function"
            ? window.__getAllStudents()
            : (
                typeof window.getStudents === "function"
                    ? window.getStudents()
                    : []
            );
    }

    // ---------- Real Homework WhatsApp Notifications ----------

    function notifyHomeworkParents(record) {

        if (!window.N8NBridge || typeof window.N8NBridge.send !== "function") {
            console.error("[Homework WhatsApp] n8n bridge is not loaded.");
            return;
        }

        const targetClass = normalizeClass(record.cls);
        const targetSection = String(record.section || "").trim().toLowerCase();

        const recipients = allMasterStudents().filter(function (student) {
            const sameClass = normalizeClass(student.cls) === targetClass;
            const studentSection = String(student.section || "").trim().toLowerCase();
            const sameSection = !targetSection || !studentSection || targetSection === studentSection;
            return sameClass && sameSection;
        });

        let sentRequests = 0;
        let skippedNumbers = 0;

        recipients.forEach(function (student) {
            const parentPhone = toWhatsAppPhone(student.phone || student.parentPhone || student.parent_phone);

            if (!parentPhone) {
                skippedNumbers++;
                return;
            }

            sentRequests++;

            const classLabel = "Class " + record.cls +
                (record.section ? " - " + record.section : "");

            const details = [
                "New homework has been assigned.",
                "Topic: " + record.title,
                record.details ? "Instructions: " + record.details : "",
                "Subject: " + record.subject,
                "Submission date: " + record.due,
                "School: " + (window.AppConfig.schoolName || "School")
            ].filter(Boolean).join("\n");

            window.N8NBridge.send({
                event_type: "homework_assigned",
                student_name: student.name,
                parent_phone: parentPhone,
                class_name: classLabel,
                subject: record.subject,
                amount: null,
                details: details
            }).then(function (result) {
                console.info("[Homework WhatsApp]", student.name, result);
            }).catch(function (error) {
                console.error("[Homework WhatsApp]", student.name, error);
            });
        });

        console.info(
            "[Homework WhatsApp] Parent alerts started:",
            sentRequests,
            "Skipped invalid/missing numbers:",
            skippedNumbers
        );

        if (!recipients.length) {
            console.warn("[Homework WhatsApp] Is class/section mein koi student recipient nahi mila.");
        }
    }

    function seedDemoHomework() {
        const samples = [
            { cls: "5", subject: "Mathematics", title: "Fractions and Decimals", details: "Complete Exercise 4.2, questions 1–6.", dueOffset: 2 },
            { cls: "5", subject: "English", title: "Reading Comprehension", details: "Read the passage and answer the short questions in your notebook.", dueOffset: 3 },
            { cls: "5", subject: "Science", title: "Parts of a Plant", details: "Draw and label a flowering plant.", dueOffset: 4 },

            { cls: "6", subject: "English", title: "Tenses Practice", details: "Write five sentences each in present and past tense.", dueOffset: 2 },
            { cls: "6", subject: "Urdu", title: "Mazmoon: Mera Watan", details: "Write a short essay in your Urdu notebook.", dueOffset: 3 },
            { cls: "6", subject: "Mathematics", title: "LCM and HCF", details: "Solve questions 2–8 from the class worksheet.", dueOffset: 4 },

            { cls: "7", subject: "Science", title: "Human Digestive System", details: "Draw a labelled diagram and revise the chapter.", dueOffset: 2 },
            { cls: "7", subject: "Mathematics", title: "Algebraic Expressions", details: "Simplify questions 1–10.", dueOffset: 3 },
            { cls: "7", subject: "English", title: "Comprehension Worksheet", details: "Complete the passage-based worksheet.", dueOffset: 5 },

            { cls: "8", subject: "English", title: "Active and Passive Voice", details: "Convert ten sentences into passive voice.", dueOffset: 2 },
            { cls: "8", subject: "Urdu", title: "Khulasa Nigari", details: "Write the summary of the assigned lesson.", dueOffset: 3 },
            { cls: "8", subject: "Mathematics", title: "Linear Equations", details: "Solve Exercise 6.1, questions 1–8.", dueOffset: 4 }
        ];

        const dateOffset = days => {
            const d = new Date();
            d.setDate(d.getDate() + days);
            return [
                d.getFullYear(),
                String(d.getMonth() + 1).padStart(2, "0"),
                String(d.getDate()).padStart(2, "0")
            ].join("-");
        };

        const samplesByClass = new Map();
        allMasterStudents().forEach(student => {
            const key = normalizeClass(student.cls);
            if (!samplesByClass.has(key)) samplesByClass.set(key, []);
        });

        items = samples.map((sample, index) => {
            const clsStudents = allMasterStudents().filter(
                student => normalizeClass(student.cls) === normalizeClass(sample.cls)
            );

            const teacherLabel = {
                "5": "Teacher",
                "6": "Miss Ayesha",
                "7": "Sir Bilal",
                "8": "Miss Sana"
            }[sample.cls] || "School staff";

            return {
                id: index + 1,
                cls: sample.cls,
                section: "A",
                subject: sample.subject,
                title: sample.title,
                details: sample.details,
                due: dateOffset(sample.dueOffset),
                by: teacherLabel,
                createdById: null,
                created: today()
            };
        });

        save();
        homeworkNeedsDemoSeed = false;
    }

    function seedDemoResults() {
        const students = allMasterStudents();
        const subjectsByClass = {
            "5": ["Mathematics", "English", "Science"],
            "6": ["English", "Urdu", "Mathematics"],
            "7": ["Science", "Mathematics", "English"],
            "8": ["English", "Urdu", "Mathematics"]
        };

        const teacherByClass = {
            "5": null,
            "6": null,
            "7": null,
            "8": null
        };

        const teacherBySubject = {
            "5": {},
            "6": { "English": null, "Urdu": null, "Mathematics": null },
            "7": { "Science": null, "Mathematics": null, "English": null },
            "8": { "English": null, "Urdu": null, "Mathematics": null }
        };

        const assignmentRows = window.TeacherAssignmentStore
            ? window.TeacherAssignmentStore.list()
            : [];

        const pickTeacherId = (className, subject) => {
            const relevant = assignmentRows.find(row =>
                normalizeClass(row.className) === normalizeClass(className) &&
                String(row.subject || "").toLowerCase() === String(subject).toLowerCase()
            );
            return relevant ? Number(relevant.teacherId) : null;
        };

        let id = 1;
        const seeded = [];

        students.forEach(student => {
            const cls = normalizeClass(student.cls);
            const subjects = subjectsByClass[cls] || ["English", "Mathematics"];

            subjects.forEach((subject, subjectIndex) => {
                const obtained = 58 + ((Number(student.id) * 7 + subjectIndex * 11) % 39);
                const total = 100;
                const percentage = obtained;

                seeded.push({
                    id: id++,
                    studentId: Number(student.id),
                    studentName: student.name,
                    className: String(student.cls),
                    section: student.section || "A",
                    subject: subject,
                    examName: "Monthly Assessment — December 2026",
                    obtainedMarks: obtained,
                    totalMarks: total,
                    percentage: percentage,
                    grade: gradeFromPercentage(percentage),
                    date: "2026-12-10",
                    teacherUserId: pickTeacherId(cls, subject),
                    teacherName: ""
                });
            });
        });

        results = seeded.map(normalizeResult);
        saveResults();
        resultsNeedDemoSeed = false;
    }

    function ensureAcademicDemoSeeds() {
        if (homeworkNeedsDemoSeed) seedDemoHomework();
        if (resultsNeedDemoSeed) seedDemoResults();
    }

    function canAccessResult(result) {
        if (!window.RoleScope) return true;

        if (isParent()) {
            const student = allMasterStudents().find(
                row => Number(row.id) === Number(result.studentId)
            );
            return !!student &&
                window.RoleScope.filterStudents([student]).length > 0;
        }

        if (isTeacher()) {
            return window.RoleScope.canAccessClassSubject(
                result.className,
                result.subject,
                result.teacherUserId
            );
        }

        return true;
    }

    // Profile / Reports API.
    window.getResultsForStudent = function (studentId) {
        ensureAcademicDemoSeeds();

        const student = allMasterStudents().find(
            row => Number(row.id) === Number(studentId)
        );
        if (!student) return [];

        if (window.RoleScope) {
            if (isParent() && !window.RoleScope.filterStudents([student]).length) {
                return [];
            }
            if (
                isTeacher() &&
                !window.RoleScope.canAccessTeacherClass(student.cls)
            ) {
                return [];
            }
        }

        return results
            .filter(row =>
                Number(row.studentId) === Number(studentId) &&
                canAccessResult(row)
            )
            .map(row => ({ ...row }))
            .sort((a, b) =>
                String(b.date).localeCompare(String(a.date)) ||
                String(a.subject).localeCompare(String(b.subject))
            );
    };

    window.getExamResults = function (studentId) {
        return window.getResultsForStudent(studentId);
    };

    window.getAllExamResults = function () {
        ensureAcademicDemoSeeds();
        return results.filter(canAccessResult).map(row => ({ ...row }));
    };

    window.saveExamResult = function (payload) {
        ensureAcademicDemoSeeds();

        if (!canAssign()) {
            return { ok: false, message: "Your account cannot enter exam marks." };
        }

        const record = normalizeResult({
            ...payload,
            id: payload.id || nextResultId()
        });

        if (
            !record.studentId ||
            !record.className ||
            !record.subject ||
            !record.examName ||
            !Number.isFinite(record.obtainedMarks) ||
            !Number.isFinite(record.totalMarks) ||
            record.totalMarks <= 0 ||
            record.obtainedMarks < 0 ||
            record.obtainedMarks > record.totalMarks
        ) {
            return { ok: false, message: "Please enter valid student, subject and marks." };
        }

        if (isTeacher()) {
            if (!window.RoleScope.canAccessClassSubject(
                record.className,
                record.subject,
                currentUser() && currentUser().id
            )) {
                return { ok: false, message: "This class/subject is not assigned to your account." };
            }
        }

        const student = allMasterStudents().find(
            row => Number(row.id) === Number(record.studentId)
        );

        if (
            !student ||
            normalizeClass(student.cls) !== normalizeClass(record.className)
        ) {
            return { ok: false, message: "Student does not belong to the selected class." };
        }

        const existingIndex = results.findIndex(row =>
            Number(row.studentId) === Number(record.studentId) &&
            normalizeClass(row.className) === normalizeClass(record.className) &&
            String(row.subject).toLowerCase() === String(record.subject).toLowerCase() &&
            String(row.examName).trim().toLowerCase() === String(record.examName).trim().toLowerCase()
        );

        const previous = existingIndex >= 0
            ? results[existingIndex]
            : null;

        record.studentName = student.name;
        record.section = student.section || record.section || "";
        record.teacherUserId = currentUser() ? Number(currentUser().id) : null;
        record.teacherName = currentUser() ? currentUser().name : "School staff";
        record.date = today();
        record.percentage = Math.round((record.obtainedMarks / record.totalMarks) * 10000) / 100;
        record.grade = gradeFromPercentage(record.percentage);

        if (existingIndex >= 0) {
            results[existingIndex] = record;
        } else {
            results.push(record);
        }

        if (!saveResults()) {
            if (existingIndex >= 0) results[existingIndex] = previous;
            else results = results.filter(row => Number(row.id) !== Number(record.id));

            return { ok: false, message: "Marks could not be saved in browser storage." };
        }

        if (typeof window.logAudit === "function") {
            window.logAudit(
                "Exam Results",
                record.studentName + " — " + record.subject +
                " (" + record.obtainedMarks + "/" + record.totalMarks + ")"
            );
        }

        return { ok: true, record: { ...record } };
    };

    // ---------- Permissions ----------

    function canDelete(item) {

        if (isAdministrator()) return true;
        if (!isTeacher()) return false;

        const user = currentUser();
        if (!user) return false;

        const owns =
            Number(item.createdById) === Number(user.id) ||
            (
                item.createdById == null &&
                item.by === user.name
            );

        return owns && canAccessHomeworkRecord(item);
    }

    function filterByRole(list) {

        if (!window.RoleScope) {
            return list.slice();
        }

        if (isTeacher()) {
            return list.filter(canAccessHomeworkRecord);
        }

        return window.RoleScope.filterClassRecords(list, "cls");
    }

    function visibleItems() {
        return filterByRole(items);
    }

    // ==================================================
    // SHARED APIS — STUDENT PROFILE / OTHER MODULES
    // ==================================================

    window.getHomework = function () {
        ensureAcademicDemoSeeds();
        return visibleItems().slice();
    };

    window.getHomeworkForStudent = function (studentId) {

        ensureAcademicDemoSeeds();

        const allStudents =
            typeof window.__getAllStudents === "function"

                ? window.__getAllStudents()

                : (
                    typeof window.getStudents === "function"
                        ? window.getStudents()
                        : []
                );

        const student = allStudents.find(
            row => Number(row.id) === Number(studentId)
        );

        if (!student) return [];

        if (window.RoleScope) {

            if (isTeacher()) {
                if (
                    typeof window.RoleScope.canAccessTeacherClass !== "function" ||
                    !window.RoleScope.canAccessTeacherClass(student.cls)
                ) {
                    return [];
                }
            } else if (!window.RoleScope.filterStudents([student]).length) {
                return [];
            }
        }

        return visibleItems().filter(row => {
            const sameClass =
                normalizeClass(row.cls) === normalizeClass(student.cls);

            const rowSection = String(row.section || "").trim().toLowerCase();
            const studentSection = String(student.section || "").trim().toLowerCase();

            const sameSection =
                !rowSection ||
                !studentSection ||
                rowSection === studentSection;

            return sameClass && sameSection;
        });
    };

    // ==================================================
    // PAGE HTML
    // ==================================================

    function html() {

        const parentClasses = allowedClasses();

        const teacherClasses = isTeacher()
            ? assignmentClasses()
            : [];

        const restricted = isParent() || isTeacher();

        const fixedClass = isParent()
            ? (parentClasses[0] || "")
            : "";

        const availableClasses = restricted

            ? (isParent() ? parentClasses : teacherClasses)

            : CLASSES;

        const options = availableClasses.map(
            cls => `

                <option value="${esc(normalizeClass(cls))}">
                    ${esc(classOptionLabel(cls))}
                </option>

            `
        ).join("");

        return `

            <div class="hw-subtabs" role="tablist" aria-label="Homework and results">

                <button type="button" class="hw-subtab active" id="hwTabHomework"
                    aria-selected="true">
                    <i class="bi bi-journal-text"></i> Assigned Homework
                </button>

                <button type="button" class="hw-subtab" id="hwTabResults"
                    aria-selected="false">
                    <i class="bi bi-award"></i> Results / Marks
                </button>

            </div>

            <section id="hwHomeworkPanel">

            <div class="page-toolbar">

                ${
                    isParent()

                        ? `

                            <span class="hw-class-chip">

                                <i class="bi bi-mortarboard"></i>

                                ${
                                    fixedClass
                                        ? "Class " + esc(fixedClass)
                                        : "No linked class"
                                }

                            </span>

                        `

                        : `

                            <select
                                class="form-select filter-select"
                                id="hwClassFilter"
                            >

                                <option value="">
                                    ${
                                        restricted
                                            ? "All assigned classes"
                                            : "All Classes"
                                    }
                                </option>

                                ${options}

                            </select>

                        `
                }

                <select
                    class="form-select filter-select"
                    id="hwWhen"
                >

                    <option value="active">
                        Current and upcoming
                    </option>

                    <option value="all">
                        All dates
                    </option>

                </select>

                ${
                    canAssign()

                        ? `

                            <button
                                class="primary-btn"
                                id="hwAddBtn"
                            >
                                <i class="bi bi-plus-lg"></i>
                                Assign Homework
                            </button>

                        `

                        : ""
                }

            </div>

            <div class="content-card">

                <div class="card-heading">

                    <div>
                        <h5>Daily Homework</h5>
                        <p id="hwCount"></p>
                    </div>

                </div>

                <div
                    id="hwList"
                    class="hw-list"
                ></div>

            </div>

            </section>

            <section id="hwResultsPanel" hidden>
                ${resultsPanelHTML()}
            </section>

        `;
    }

    function resultsPanelHTML() {
        if (!canAssign()) {
            return `
                <div class="content-card">
                    <div class="card-heading">
                        <div>
                            <h5>Exam Results</h5>
                            <p>Linked student ke subject-wise marks.</p>
                        </div>
                    </div>
                    <div id="resultsParentView"></div>
                </div>
            `;
        }

        const availableClasses = isTeacher() ? assignmentClasses() : CLASSES;
        const classOptions = availableClasses.map(cls => `
            <option value="${esc(normalizeClass(cls))}">
                ${esc(classOptionLabel(cls))}
            </option>
        `).join("");

        return `
            <div class="content-card results-workspace">

                <div class="card-heading">
                    <div>
                        <h5>Results / Marks Entry</h5>
                        <p>Class aur subject select karein, phir students ke marks enter karke save karein.</p>
                    </div>
                    <span class="card-badge">Exam Results</span>
                </div>

                <div class="results-filter-grid">

                    <div>
                        <label class="form-label" for="resultsClass">Class</label>
                        <select class="form-select" id="resultsClass">
                            ${classOptions || `<option value="">No assigned class</option>`}
                        </select>
                    </div>

                    <div>
                        <label class="form-label" for="resultsSubject">Subject</label>
                        <select class="form-select" id="resultsSubject"></select>
                    </div>

                    <div>
                        <label class="form-label" for="resultsExamName">Exam / Assessment</label>
                        <select class="form-select" id="resultsExamName">
                            <option>Monthly Assessment — December 2026</option>
                            <option>Midterm Examination — December 2026</option>
                            <option>Final Examination — December 2026</option>
                            <option>Weekly Test</option>
                        </select>
                    </div>

                    <div>
                        <label class="form-label" for="resultsTotalMarks">Total Marks</label>
                        <input type="number" class="form-control" id="resultsTotalMarks"
                            min="1" max="1000" value="100">
                    </div>

                </div>

                <div class="results-actions">
                    <button type="button" class="primary-btn" id="loadResultsStudents">
                        <i class="bi bi-people"></i> Load Students
                    </button>
                    <span class="sub-text" id="resultsScopeNote"></span>
                </div>

                <div id="resultsEntryFeedback" class="results-feedback" hidden></div>

                <div class="table-responsive mt-3">
                    <table class="table align-middle data-table results-entry-table">
                        <thead>
                            <tr>
                                <th>Student</th>
                                <th>Roll No.</th>
                                <th>Obtained Marks</th>
                                <th>Total</th>
                                <th>Previous Grade</th>
                            </tr>
                        </thead>
                        <tbody id="resultsEntryRows">
                            <tr>
                                <td colspan="5" class="empty-state">
                                    Select class and subject, then click Load Students.
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <button type="button" class="primary-btn mt-3" id="saveResultsMarks">
                    <i class="bi bi-save"></i> Save Marks
                </button>

            </div>

            <div class="content-card mt-3">
                <div class="card-heading">
                    <div>
                        <h5>Saved Results</h5>
                        <p>Selected class/subject ke previously saved records.</p>
                    </div>
                </div>
                <div id="resultsSavedTable"></div>
            </div>
        `;
    }

    // ==================================================
    // RENDER
    // ==================================================

    function render() {

        const container =
            document.getElementById("hwList");

        if (!container) return;

        const classSelect =
            document.getElementById("hwClassFilter");

        const selectedClass = isParent()

            ? (allowedClasses()[0] || "__none__")

            : (classSelect ? classSelect.value : "");

        const when =
            document.getElementById("hwWhen").value;

        const date = today();

        const scoped = visibleItems();

        const rows = scoped.filter(function (item) {

            const classMatch =
                !selectedClass ||
                normalizeClass(item.cls) ===
                    normalizeClass(selectedClass);

            const dateMatch =
                when === "all" ||
                !item.due ||
                item.due >= date;

            return classMatch && dateMatch;

        }).sort(
            (a, b) =>
                String(a.due).localeCompare(String(b.due))
        );

        document.getElementById("hwCount")
            .textContent =
                rows.length + " homework record(s)";

        if (!rows.length) {

            container.innerHTML = `

                <div class="empty-state">
                    No homework records are available
                    for this class and date range.
                </div>

            `;

            return;
        }

        container.innerHTML = rows.map(function (item) {

            const dueTag = item.due < date

                ? `
                    <span class="status-badge pending">
                        Overdue
                    </span>
                `

                : item.due === date

                    ? `
                        <span class="status-badge pending">
                            Due today
                        </span>
                    `

                    : `
                        <span class="status-badge paid">
                            Due ${esc(item.due)}
                        </span>
                    `;

            return `

                <article class="hw-item">

                    <div class="hw-main">

                        <div class="hw-top">

                            <span class="hw-subject">
                                ${esc(item.subject)}
                            </span>

                            <span class="hw-cls">
                                Class ${esc(item.cls)}
                                ${
                                    item.section
                                        ? " - " + esc(item.section)
                                        : ""
                                }
                            </span>

                            ${dueTag}

                        </div>

                        <strong>
                            ${esc(item.title)}
                        </strong>

                        ${
                            item.details
                                ? `<p>${esc(item.details)}</p>`
                                : ""
                        }

                        <small>
                            Assigned by ${esc(item.by || "School staff")}
                            · ${esc(item.created || "")}
                        </small>

                    </div>

                    ${
                        canDelete(item)

                            ? `

                                <button
                                    class="icon-btn"
                                    type="button"
                                    data-hwdel="${item.id}"
                                    title="Delete homework"
                                >
                                    <i class="bi bi-trash"></i>
                                </button>

                            `

                            : ""
                    }

                </article>

            `;

        }).join("");
    }

    // ==================================================
    // ASSIGN HOMEWORK MODAL
    // ==================================================

    function ensureModal() {

        if (document.getElementById("hwModal")) return;

        document.body.insertAdjacentHTML("beforeend", `

            <div
                class="modal fade"
                id="hwModal"
                tabindex="-1"
                aria-hidden="true"
            >

                <div class="modal-dialog modal-dialog-centered modal-lg">

                    <div class="modal-content">

                        <div class="modal-header">

                            <h5 class="modal-title">
                                Assign Homework
                            </h5>

                            <button
                                type="button"
                                class="btn-close"
                                data-bs-dismiss="modal"
                                aria-label="Close"
                            ></button>

                        </div>

                        <form id="hwForm" novalidate>

                            <div class="modal-body">

                                <div class="row g-3">

                                    <div class="col-md-4">

                                        <label class="form-label" for="hwClass">
                                            Class
                                        </label>

                                        <select
                                            class="form-select"
                                            id="hwClass"
                                            required
                                        ></select>

                                    </div>

                                    <div class="col-md-4">

                                        <label class="form-label" for="hwSection">
                                            Section (optional)
                                        </label>

                                        <input
                                            class="form-control"
                                            id="hwSection"
                                            maxlength="5"
                                            placeholder="A"
                                        >

                                    </div>

                                    <div class="col-md-4">

                                        <label class="form-label" for="hwSubject">
                                            Subject
                                        </label>

                                        <select
                                            class="form-select"
                                            id="hwSubject"
                                            required
                                        ></select>

                                    </div>

                                    <div class="col-md-8">

                                        <label class="form-label" for="hwTitle">
                                            Title / Topic
                                        </label>

                                        <input
                                            class="form-control"
                                            id="hwTitle"
                                            maxlength="160"
                                            required
                                        >

                                    </div>

                                    <div class="col-md-4">

                                        <label class="form-label" for="hwDue">
                                            Submission Date
                                        </label>

                                        <input
                                            type="date"
                                            class="form-control"
                                            id="hwDue"
                                            required
                                        >

                                    </div>

                                    <div class="col-12">

                                        <label class="form-label" for="hwDetails">
                                            Instructions
                                        </label>

                                        <textarea
                                            class="form-control"
                                            id="hwDetails"
                                            rows="3"
                                            maxlength="2000"
                                        ></textarea>

                                    </div>

                                    <div class="col-12">

                                        <label class="form-label">
                                            Message Preview
                                        </label>

                                        <pre
                                            class="hw-preview"
                                            id="hwPreview"
                                        ></pre>

                                    </div>

                                </div>

                                <div
                                    class="text-danger small mt-2"
                                    id="hwFormError"
                                    hidden
                                ></div>

                            </div>

                            <div class="modal-footer">

                                <button
                                    type="button"
                                    class="btn btn-light"
                                    data-bs-dismiss="modal"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    class="primary-btn"
                                >
                                    Save Homework
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            </div>

        `);

        const form =
            document.getElementById("hwForm");

        const classSelect =
            document.getElementById("hwClass");

        const subjectSelect =
            document.getElementById("hwSubject");

        const value = id =>
            document.getElementById(id).value.trim();

        // ---------- Populate Allowed Classes ----------

        function populateClasses() {

            const available = isTeacher()
                ? assignmentClasses()
                : CLASSES;

            classSelect.innerHTML = available.length
                ? available.map(cls => `
                    <option value="${esc(normalizeClass(cls))}">
                        ${esc(classOptionLabel(cls))}
                    </option>
                `).join("")
                : `<option value="">No assigned class</option>`;
        }

        // ---------- Populate Allowed Subjects ----------

        function populateSubjects() {

            const available = isTeacher()
                ? subjectsForClass(classSelect.value)
                : SUBJECTS;

            subjectSelect.innerHTML = available.length
                ? available.map(subject => `
                    <option value="${esc(subject)}">
                        ${esc(subject)}
                    </option>
                `).join("")
                : `<option value="">No assigned subject for this class</option>`;

            subjectSelect.disabled = available.length === 0;
        }

        // ---------- Message Preview ----------

        function preview() {

            const section = value("hwSection");

            document.getElementById("hwPreview")
                .textContent =

                    "Homework — Class " +
                    value("hwClass") +

                    (section ? "-" + section : "") +

                    " | " + value("hwSubject") +

                    "\nTopic: " +
                    (value("hwTitle") || "—") +

                    (
                        value("hwDetails")
                            ? "\nInstructions: " + value("hwDetails")
                            : ""
                    ) +

                    "\nSubmission date: " +
                    (value("hwDue") || "—") +

                    "\nIssued by: " +
                    (window.AppConfig.currentUser || "School staff") +

                    "\n" +
                    (window.AppConfig.schoolName || "School");
        }

        classSelect.addEventListener("change", function () {
            populateSubjects();
            preview();
        });

        form.addEventListener("input", preview);

        form.addEventListener("change", preview);

        document.getElementById("hwModal")
            .addEventListener("show.bs.modal", function () {

                form.reset();

                form.classList.remove("was-validated");

                document.getElementById("hwDue").min =
                    today();

                document.getElementById("hwFormError").hidden =
                    true;

                populateClasses();

                populateSubjects();

                preview();

            });

        // ---------- Save Homework ----------

        form.addEventListener("submit", function (event) {

            event.preventDefault();

            if (!canAssign()) return;

            if (
                !form.checkValidity() ||
                value("hwDue") < today()
            ) {

                form.classList.add("was-validated");

                return;
            }

            const cls =
                normalizeClass(value("hwClass"));

            const subject = value("hwSubject");

            const user = currentUser();

            // Teacher must have this exact class + subject assignment.

            if (isTeacher()) {

                const allowed = teacherAssignments().some(row =>
                    normalizeClass(row.className) === cls &&
                    String(row.subject || "").trim().toLowerCase() ===
                        subject.toLowerCase()
                );

                if (!allowed) {

                    const error =
                        document.getElementById("hwFormError");

                    error.textContent =
                        "This class and subject are not assigned to your account.";

                    error.hidden = false;

                    return;
                }
            }

            const record = {

                id: nextId(),

                cls: cls,

                section: value("hwSection"),

                subject: subject,

                title: value("hwTitle"),

                details: value("hwDetails"),

                due: value("hwDue"),

                by: window.AppConfig.currentUser || "School staff",

                createdById:
                    user ? Number(user.id) : null,

                created: today()

            };

            items.push(record);

            if (!save()) {

                items = items.filter(
                    item => item.id !== record.id
                );

                alert(
                    "Homework could not be saved in this browser."
                );

                return;
            }

            if (typeof window.logAudit === "function") {

                window.logAudit(
                    "Homework",
                    "Class " + cls +
                    " — " + subject +
                    " homework assigned: " + record.title
                );
            }

            // Record save hone ke baad selected class/section ke parents ko alert bhejo.
            notifyHomeworkParents(record);

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("hwModal")
            ).hide();

            render();

        });

        window.__populateHomeworkModalClasses =
            populateClasses;
    }

    // ==================================================
    // RESULTS / MARKS UI
    // ==================================================

    function showResultsFeedback(message, type) {
        const box = document.getElementById("resultsEntryFeedback");
        if (!box) return;

        box.textContent = message;
        box.className = "results-feedback " + (type || "success");
        box.hidden = false;
    }

    function selectedResultsClass() {
        const el = document.getElementById("resultsClass");
        return el ? normalizeClass(el.value) : "";
    }

    function selectedResultsSubject() {
        const el = document.getElementById("resultsSubject");
        return el ? el.value : "";
    }

    function updateResultsSubjects() {
        const classSelect = document.getElementById("resultsClass");
        const subjectSelect = document.getElementById("resultsSubject");
        if (!classSelect || !subjectSelect) return;

        const available = isTeacher()
            ? subjectsForClass(classSelect.value)
            : SUBJECTS;

        subjectSelect.innerHTML = available.map(subject => `
            <option value="${esc(subject)}">${esc(subject)}</option>
        `).join("");
    }

    function getResultsForSelection() {
        ensureAcademicDemoSeeds();

        const cls = selectedResultsClass();
        const subject = selectedResultsSubject();
        const exam = document.getElementById("resultsExamName").value;

        return results.filter(row =>
            normalizeClass(row.className) === cls &&
            String(row.subject).toLowerCase() === subject.toLowerCase() &&
            String(row.examName).trim().toLowerCase() === exam.trim().toLowerCase() &&
            canAccessResult(row)
        );
    }

    function loadResultsStudents() {
        ensureAcademicDemoSeeds();

        const cls = selectedResultsClass();
        const subject = selectedResultsSubject();
        const exam = document.getElementById("resultsExamName").value;
        const total = Number(document.getElementById("resultsTotalMarks").value);
        const tbody = document.getElementById("resultsEntryRows");

        if (!cls || !subject || !exam || !Number.isFinite(total) || total <= 0) {
            showResultsFeedback("Class, subject, exam aur valid total marks select karein.", "error");
            return;
        }

        if (
            isTeacher() &&
            !window.RoleScope.canAccessClassSubject(cls, subject, currentUser() && currentUser().id)
        ) {
            showResultsFeedback("This class/subject is not assigned to your account.", "error");
            return;
        }

        const students = allMasterStudents().filter(student =>
            normalizeClass(student.cls) === cls
        );

        if (!students.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No students in this class.</td></tr>`;
            return;
        }

        const oldRecords = getResultsForSelection();

        tbody.innerHTML = students.map(student => {
            const existing = oldRecords.find(
                row => Number(row.studentId) === Number(student.id)
            );

            return `
                <tr data-result-student="${Number(student.id)}">
                    <td>
                        <strong>${esc(student.name)}</strong>
                        <div class="sub-text">Class ${esc(student.cls)}${student.section ? "-" + esc(student.section) : ""}</div>
                    </td>
                    <td>${esc(student.roll || student.rollNo || "—")}</td>
                    <td>
                        <input type="number" class="form-control result-obtained"
                            min="0" max="${total}" step="0.5"
                            value="${existing ? Number(existing.obtainedMarks) : ""}"
                            placeholder="0–${total}">
                    </td>
                    <td class="result-total-cell">${total}</td>
                    <td>
                        ${existing ? `<span class="status-badge">${esc(existing.grade)}</span>` : `<span class="sub-text">New</span>`}
                    </td>
                </tr>
            `;
        }).join("");

        document.querySelectorAll(".result-obtained").forEach(input => {
            input.addEventListener("input", function () {
                this.setCustomValidity("");
                const value = Number(this.value);
                if (this.value !== "" && (value < 0 || value > total)) {
                    this.setCustomValidity("Marks must be between 0 and " + total);
                }
            });
        });

        document.getElementById("resultsScopeNote").textContent =
            students.length + " students loaded · " + subject + " · " + exam;

        renderSavedResults();
        showResultsFeedback("Students loaded. Marks enter karke Save Marks press karein.", "success");
    }

    function renderSavedResults() {
        const container = document.getElementById("resultsSavedTable");
        if (!container) return;

        const rows = getResultsForSelection();

        if (!rows.length) {
            container.innerHTML = `<p class="sub-text mb-0">No saved marks for this selection yet.</p>`;
            return;
        }

        container.innerHTML = `
            <div class="table-responsive">
                <table class="table table-sm align-middle">
                    <thead>
                        <tr>
                            <th>Student</th>
                            <th>Obtained / Total</th>
                            <th>Percentage</th>
                            <th>Grade</th>
                            <th>Date</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                <td>${esc(row.studentName)}</td>
                                <td>${row.obtainedMarks} / ${row.totalMarks}</td>
                                <td>${Number(row.percentage).toFixed(1)}%</td>
                                <td><span class="status-badge">${esc(row.grade)}</span></td>
                                <td>${esc(row.date)}</td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function saveResultsMarks() {
        const tbody = document.getElementById("resultsEntryRows");
        if (!tbody) return;

        const cls = selectedResultsClass();
        const subject = selectedResultsSubject();
        const examName = document.getElementById("resultsExamName").value.trim();
        const totalMarks = Number(document.getElementById("resultsTotalMarks").value);

        if (!cls || !subject || !examName || !Number.isFinite(totalMarks) || totalMarks <= 0) {
            showResultsFeedback("Please check class, subject, exam and total marks.", "error");
            return;
        }

        if (
            isTeacher() &&
            !window.RoleScope.canAccessClassSubject(cls, subject, currentUser() && currentUser().id)
        ) {
            showResultsFeedback("You are not assigned to this class and subject.", "error");
            return;
        }

        const rows = Array.from(
            tbody.querySelectorAll("tr[data-result-student]")
        );

        if (!rows.length) {
            showResultsFeedback("First load students before saving marks.", "error");
            return;
        }

        const pending = [];
        for (const row of rows) {
            const input = row.querySelector(".result-obtained");
            if (!input || input.value.trim() === "") continue;

            const obtained = Number(input.value);
            if (!Number.isFinite(obtained) || obtained < 0 || obtained > totalMarks) {
                showResultsFeedback("Har obtained mark 0 se total marks ke darmiyan hona chahiye.", "error");
                input.focus();
                return;
            }

            pending.push({
                studentId: Number(row.dataset.resultStudent),
                className: cls,
                subject: subject,
                examName: examName,
                obtainedMarks: obtained,
                totalMarks: totalMarks
            });
        }

        if (!pending.length) {
            showResultsFeedback("Kam az kam aik student ke marks enter karein.", "error");
            return;
        }

        let saved = 0;
        for (const record of pending) {
            const response = window.saveExamResult(record);
            if (!response.ok) {
                showResultsFeedback(response.message || "Some marks could not be saved.", "error");
                return;
            }
            saved++;
        }

        showResultsFeedback(saved + " student result(s) successfully saved.", "success");
        loadResultsStudents();
        renderSavedResults();
    }

    function renderParentResults() {
        const target = document.getElementById("resultsParentView");
        if (!target) return;

        const child = window.RoleScope
            ? window.RoleScope.getLinkedStudent()
            : null;

        if (!child) {
            target.innerHTML = `<p class="sub-text">No linked student account found.</p>`;
            return;
        }

        const rows = window.getResultsForStudent(child.id);

        if (!rows.length) {
            target.innerHTML = `<p class="sub-text">No exam results have been recorded yet.</p>`;
            return;
        }

        target.innerHTML = `
            <div class="table-responsive">
                <table class="table align-middle">
                    <thead>
                        <tr>
                            <th>Exam</th>
                            <th>Subject</th>
                            <th>Marks</th>
                            <th>Percentage</th>
                            <th>Grade</th>
                            <th>Date</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                <td>${esc(row.examName)}</td>
                                <td>${esc(row.subject)}</td>
                                <td>${row.obtainedMarks}/${row.totalMarks}</td>
                                <td>${Number(row.percentage).toFixed(1)}%</td>
                                <td><span class="status-badge">${esc(row.grade)}</span></td>
                                <td>${esc(row.date)}</td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
    }

    function initResultsUI() {
        ensureAcademicDemoSeeds();

        const classSelect = document.getElementById("resultsClass");
        if (!canAssign()) {
            renderParentResults();
            return;
        }

        if (!classSelect) return;

        updateResultsSubjects();

        classSelect.addEventListener("change", function () {
            updateResultsSubjects();
            document.getElementById("resultsEntryRows").innerHTML =
                `<tr><td colspan="5" class="empty-state">Select subject, then load students.</td></tr>`;
        });

        document.getElementById("loadResultsStudents")
            .addEventListener("click", loadResultsStudents);

        document.getElementById("saveResultsMarks")
            .addEventListener("click", saveResultsMarks);

        document.getElementById("resultsSubject")
            .addEventListener("change", function () {
                document.getElementById("resultsEntryRows").innerHTML =
                    `<tr><td colspan="5" class="empty-state">Click Load Students to display the class list.</td></tr>`;
            });

        loadResultsStudents();
    }

    // ==================================================
    // PAGE INIT
    // ==================================================

    function init() {

        ensureAcademicDemoSeeds();
        ensureModal();

        const homeworkPanel = document.getElementById("hwHomeworkPanel");
        const resultsPanel = document.getElementById("hwResultsPanel");
        let resultsInitialized = false;
        const homeworkTab = document.getElementById("hwTabHomework");
        const resultsTab = document.getElementById("hwTabResults");

        function showModuleTab(tab) {
            const isResults = tab === "results";
            homeworkPanel.hidden = isResults;
            resultsPanel.hidden = !isResults;
            homeworkTab.classList.toggle("active", !isResults);
            resultsTab.classList.toggle("active", isResults);
            homeworkTab.setAttribute("aria-selected", String(!isResults));
            resultsTab.setAttribute("aria-selected", String(isResults));

            if (isResults && !resultsInitialized) {
                initResultsUI();
                resultsInitialized = true;
            }
        }

        homeworkTab.addEventListener("click", function () {
            showModuleTab("homework");
        });

        resultsTab.addEventListener("click", function () {
            showModuleTab("results");
        });

        const addButton =
            document.getElementById("hwAddBtn");

        if (addButton) {

            addButton.addEventListener("click", function () {

                if (!canAssign()) return;

                if (
                    isTeacher() &&
                    !teacherAssignments().length
                ) {

                    alert(
                        "No teacher class/subject assignment is linked to your account. Please contact the Administrator."
                    );

                    return;
                }

                bootstrap.Modal.getOrCreateInstance(
                    document.getElementById("hwModal")
                ).show();

            });

        }

        const classFilter =
            document.getElementById("hwClassFilter");

        if (classFilter) {
            classFilter.addEventListener("change", render);
        }

        document.getElementById("hwWhen")
            .addEventListener("change", render);

        // ---------- Delete Homework ----------

        document.getElementById("hwList")
            .addEventListener("click", function (event) {

                const button =
                    event.target.closest("[data-hwdel]");

                if (!button) return;

                const item = items.find(
                    row =>
                        Number(row.id) ===
                        Number(button.dataset.hwdel)
                );

                if (!item || !canDelete(item)) return;

                if (!confirm("Delete this homework record?")) {
                    return;
                }

                items = items.filter(
                    row => Number(row.id) !== Number(item.id)
                );

                if (!save()) {

                    alert("The change could not be saved.");

                    return;
                }

                if (typeof window.logAudit === "function") {

                    window.logAudit(
                        "Homework",
                        "Class " + item.cls +
                        " homework deleted: " + item.title
                    );
                }

                render();

            });

        render();

    }

    window.Pages.homework = {
        html: html,
        init: init
    };

})();