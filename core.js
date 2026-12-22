/* ==========================================================
   AI CAMPUS FLOW — CORE HELPERS
   Loaded before every other module.

   1. window.PKTime   — every "today", month and date label in
                        Pakistan time (Asia/Karachi), whatever
                        the device clock or time zone says.
   2. window.AttendanceStore — day-by-day attendance history for
                        students and teachers, keyed by the
                        Pakistan date (YYYY-MM-DD).
   ========================================================== */
(function (window) {
    "use strict";

    const TZ = "Asia/Karachi";
    const MONTHS = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];

    // ---------------- 1. Pakistan time ----------------

    function parts(date) {
        const out = {};
        new Intl.DateTimeFormat("en-CA", {
            timeZone: TZ,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23"
        }).formatToParts(date || new Date()).forEach(function (p) {
            if (p.type !== "literal") out[p.type] = p.value;
        });
        return {
            year: Number(out.year),
            month: Number(out.month),      // 1-12
            day: Number(out.day),
            hour: Number(out.hour),
            minute: Number(out.minute),
            second: Number(out.second)
        };
    }

    function pad(n) {
        return String(n).padStart(2, "0");
    }

    function keyOf(y, m, d) {
        return y + "-" + pad(m) + "-" + pad(d);
    }

    // "YYYY-MM-DD" for the Pakistan calendar day of `date` (default: now).
    function todayKey(date) {
        const p = parts(date);
        return keyOf(p.year, p.month, p.day);
    }

    function isKey(key) {
        return /^\d{4}-\d{2}-\d{2}$/.test(String(key || ""));
    }

    // Parse "YYYY-MM-DD" into numbers without any time-zone shift.
    function splitKey(key) {
        const m = String(key || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return null;
        return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
    }

    // Noon UTC on that calendar day: formatting it in Asia/Karachi
    // (UTC+5) always lands on the same day.
    function keyToDate(key) {
        const s = splitKey(key) || parts();
        return new Date(Date.UTC(s.year, s.month - 1, s.day, 12));
    }

    function addDays(key, days) {
        const d = keyToDate(key);
        d.setUTCDate(d.getUTCDate() + Number(days || 0));
        return keyOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }

    function daysInMonth(year, month) {
        // month is 1-12. Day 0 of next month = last day of this month.
        return new Date(Date.UTC(year, month, 0)).getUTCDate();
    }

    function monthKey(date) {
        const p = parts(date);
        return p.year + "-" + pad(p.month);
    }

    function monthLabel(dateOrKey) {
        let y, m;
        if (typeof dateOrKey === "string" && /^\d{4}-\d{2}/.test(dateOrKey)) {
            y = Number(dateOrKey.slice(0, 4));
            m = Number(dateOrKey.slice(5, 7));
        } else {
            const p = parts(dateOrKey);
            y = p.year;
            m = p.month;
        }
        return MONTHS[m - 1] + " " + y;
    }

    // Format a Date / ISO string / "YYYY-MM-DD" in Pakistan time.
    function format(value, options, locale) {
        let date;
        if (value instanceof Date) date = value;
        else if (isKey(value)) date = keyToDate(value);
        else if (value != null && value !== "") date = new Date(value);
        else date = new Date();
        if (Number.isNaN(date.getTime())) return "";
        return new Intl.DateTimeFormat(locale || "en-GB",
            Object.assign({ timeZone: TZ }, options || {
                day: "numeric", month: "short", year: "numeric"
            })).format(date);
    }

    // A monthly rule day ("last" or 1-31) as the real day number of
    // the current Pakistan month: "last" -> 28/29/30/31, and 31 in a
    // 30-day month (or 29-31 in February) falls back to the last day.
    function resolveMonthDay(day, date) {
        const p = parts(date);
        const last = daysInMonth(p.year, p.month);
        if (String(day).toLowerCase() === "last") return last;
        const n = Math.round(Number(day));
        if (!n || n < 1) return 1;
        return Math.min(n, last);
    }

    // The next fee due date (1st of next month, or today if today is the 1st).
    function nextDueKey(date) {
        const p = parts(date);
        if (p.day === 1) return keyOf(p.year, p.month, 1);
        return p.month === 12 ? keyOf(p.year + 1, 1, 1) : keyOf(p.year, p.month + 1, 1);
    }

    function timeText(date) {
        return format(date || new Date(), { hour: "2-digit", minute: "2-digit", hour12: true }, "en-US");
    }

    window.PKTime = Object.freeze({
        TZ: TZ,
        MONTHS: MONTHS.slice(),
        parts: parts,
        todayKey: todayKey,
        isKey: isKey,
        splitKey: splitKey,
        keyToDate: keyToDate,
        addDays: addDays,
        daysInMonth: daysInMonth,
        monthKey: monthKey,
        monthLabel: monthLabel,
        format: format,
        timeText: timeText,
        lastDayOfMonth: function (date) {
            const p = parts(date);
            return daysInMonth(p.year, p.month);
        },
        resolveMonthDay: resolveMonthDay,
        nextDueKey: nextDueKey
    });

    // ---------------- 2. Attendance history ----------------
    //
    // Students: localStorage["edumanage_attendance_history"]
    //   { "2026-12-22": { "1": "Present", "4": "Absent", ... }, ... }
    // Teachers: localStorage["edumanage_teacher_attendance_history"]
    //   { "2026-12-22": { "1": { status: "Present", checkIn: "07:50 AM" } } }
    //
    // Older builds kept one status per student under
    // "edumanage_attendance_records"; it is converted once.

    const STUDENT_KEY = "edumanage_attendance_history";
    const LEGACY_STUDENT_KEY = "edumanage_attendance_records";
    const TEACHER_KEY = "edumanage_teacher_attendance_history";
    const MAX_DAYS = 800; // ~2 school years kept in the browser

    function read(key) {
        try {
            const v = JSON.parse(window.localStorage.getItem(key) || "{}");
            return v && typeof v === "object" && !Array.isArray(v) ? v : {};
        } catch (e) {
            return {};
        }
    }

    function write(key, value) {
        try {
            const days = Object.keys(value).filter(isKey).sort();
            if (days.length > MAX_DAYS) {
                days.slice(0, days.length - MAX_DAYS).forEach(function (d) { delete value[d]; });
            }
            window.localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) {
            return false;
        }
    }

    function migrateLegacyStudents() {
        let legacy;
        try {
            legacy = JSON.parse(window.localStorage.getItem(LEGACY_STUDENT_KEY) || "null");
        } catch (e) {
            legacy = null;
        }
        if (!legacy || typeof legacy !== "object") return;

        const history = read(STUDENT_KEY);
        Object.keys(legacy).forEach(function (id) {
            const row = legacy[id];
            const status = typeof row === "string" ? row : (row && row.status);
            if (!status) return;
            // Old dates were UTC; re-read them as Pakistan dates where possible.
            let day = row && row.date ? String(row.date).slice(0, 10) : todayKey();
            if (!isKey(day)) day = todayKey();
            history[day] = history[day] || {};
            if (!history[day][id]) history[day][id] = status;
        });
        write(STUDENT_KEY, history);
        try { window.localStorage.removeItem(LEGACY_STUDENT_KEY); } catch (e) {}
    }

    migrateLegacyStudents();

    function normalizeStatus(s) {
        const v = String(s || "").trim().toLowerCase();
        if (v === "present" || v === "p") return "Present";
        if (v === "absent" || v === "a") return "Absent";
        if (v === "leave" || v === "on leave" || v === "l") return "Leave";
        return "";
    }

    const students = {
        // { studentId: status } for one day (copy).
        getDay: function (day) {
            const d = read(STUDENT_KEY)[day || todayKey()];
            return Object.assign({}, d || {});
        },
        // Replace one day's statuses.
        setDay: function (day, map) {
            const all = read(STUDENT_KEY);
            const clean = {};
            Object.keys(map || {}).forEach(function (id) {
                const s = normalizeStatus(map[id]);
                if (s) clean[id] = s;
            });
            all[day || todayKey()] = clean;
            return write(STUDENT_KEY, all);
        },
        hasDay: function (day) {
            const d = read(STUDENT_KEY)[day || todayKey()];
            return !!(d && Object.keys(d).length);
        },
        status: function (studentId, day) {
            const d = read(STUDENT_KEY)[day || todayKey()] || {};
            return d[String(studentId)] || "Not marked";
        },
        // [{ date, status }] newest first, optionally within [from, to].
        history: function (studentId, from, to) {
            const all = read(STUDENT_KEY);
            return Object.keys(all).filter(isKey).sort().reverse()
                .filter(function (d) {
                    return (!from || d >= from) && (!to || d <= to) &&
                        all[d] && all[d][String(studentId)];
                })
                .map(function (d) { return { date: d, status: all[d][String(studentId)] }; });
        },
        // Counts for a month "YYYY-MM" (default: current Pakistan month).
        monthSummary: function (studentId, month) {
            const m = month || monthKey();
            const out = { month: m, present: 0, absent: 0, leave: 0, days: 0 };
            students.history(studentId, m + "-01", m + "-31").forEach(function (r) {
                out.days++;
                if (r.status === "Present") out.present++;
                else if (r.status === "Absent") out.absent++;
                else if (r.status === "Leave") out.leave++;
            });
            out.percentage = out.days ? Math.round(out.present / out.days * 100) : 0;
            return out;
        },
        days: function () {
            return Object.keys(read(STUDENT_KEY)).filter(isKey).sort();
        }
    };

    const teachers = {
        getDay: function (day) {
            return Object.assign({}, read(TEACHER_KEY)[day || todayKey()] || {});
        },
        mark: function (teacherId, status, checkIn, day) {
            const all = read(TEACHER_KEY);
            const d = day || todayKey();
            all[d] = all[d] || {};
            all[d][String(teacherId)] = {
                status: normalizeStatus(status) || "Present",
                checkIn: checkIn || "-"
            };
            return write(TEACHER_KEY, all);
        },
        hasAnyDay: function () {
            return Object.keys(read(TEACHER_KEY)).length > 0;
        },
        history: function (teacherId, from, to) {
            const all = read(TEACHER_KEY);
            return Object.keys(all).filter(isKey).sort().reverse()
                .filter(function (d) {
                    return (!from || d >= from) && (!to || d <= to) &&
                        all[d] && all[d][String(teacherId)];
                })
                .map(function (d) {
                    return Object.assign({ date: d }, all[d][String(teacherId)]);
                });
        }
    };

    window.AttendanceStore = Object.freeze({
        students: students,
        teachers: teachers,
        normalizeStatus: normalizeStatus
    });

})(window);
