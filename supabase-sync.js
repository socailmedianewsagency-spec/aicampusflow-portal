/* ==========================================================
   AI CAMPUS FLOW — SUPABASE CLOUD LAYER
   window.AICF

   Turns on only when config.js has a Supabase URL and anon key.
   Without them the app keeps working in local demo mode.

   How it works
   - Sign-in / sign-up / sign-out use Supabase Auth. No password is
     ever stored in the browser by this app.
   - The modules keep reading and writing localStorage as before.
     That storage is now a CACHE of the school's Supabase data:
       * after sign-in the school's data is pulled into it;
       * every change a module saves is diffed and sent to Supabase
         (only the rows that changed);
       * changes made on other phones / PCs arrive through Supabase
         Realtime (plus a 60-second check) and the page refreshes
         itself when nobody is typing.
   - Row Level Security on the server decides what each user may
     read and write; the cache only ever holds rows they may see.
   ========================================================== */
(function (window) {
    "use strict";

    const CFG = window.AICF_CONFIG || {};

    const AICF = window.AICF = {
        enabled: false,
        config: CFG,
        ready: Promise.resolve({ user: null })
    };

    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) return;

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
        console.error("[AICF] Supabase library did not load; running in local mode.");
        return;
    }

    AICF.enabled = true;

    const client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            storageKey: "aicf-auth"
        }
    });

    AICF.client = client;

    const ATTENDANCE_DAYS = Math.max(14, Number(CFG.attendanceDays) || 62);
    const EMAIL_DOMAIN = String(CFG.userEmailDomain || "users.aicampusflow.com").toLowerCase();
    const META_KEY = "aicf_cloud_meta";
    const SCHOOL_CODE_KEY = "aicf_school_code";

    // ---------------- what is synced where ----------------

    const ARRAY_KEYS = {
        edumanage_students_master:     { table: "students" },
        edumanage_teachers_v1:         { table: "teachers" },
        edumanage_teacher_assignments: { table: "teacher_assignments" },
        edumanage_fee_records:         { table: "fees" },
        edumanage_fines:               { table: "fines" },
        edumanage_complaints:          { table: "complaints" },
        edumanage_homework:            { table: "homework" },
        edumanage_exam_results:        { table: "exam_results" },
        edumanage_inquiries:           { table: "inquiries", prefix: "inbox:" },
        edumanage_admissions:          { table: "inquiries", prefix: "adm:" }
    };

    const ATTENDANCE_KEYS = {
        edumanage_attendance_history:         "student",
        edumanage_teacher_attendance_history: "teacher"
    };

    // localStorage key → school_settings.key (JSON values)
    const SETTING_KEYS = {
        edumanage_reminder_rules:   "reminder_rules",
        edumanage_student_transport: "student_transport",
        edumanage_school_info:      "school_info",
        edumanage_whatsapp_config:  "whatsapp_options"
    };

    const USERS_KEY = "edumanage_users";
    const AUDIT_KEY = "aicampusflow_audit_log";
    const PACKAGE_KEY = "edumanage_package";   // read-only: schools.plan

    const PUSH_KEYS = new Set([]
        .concat(Object.keys(ARRAY_KEYS))
        .concat(Object.keys(ATTENDANCE_KEYS))
        .concat(Object.keys(SETTING_KEYS))
        .concat([AUDIT_KEY]));

    const CACHE_KEYS = Array.from(PUSH_KEYS).concat([
        USERS_KEY, PACKAGE_KEY,
        "edumanage_attendance_seeded", "edumanage_session", "edumanage_whatsapp_delivery_log"
    ]);

    AICF.cacheKeys = CACHE_KEYS.slice();

    // ---------------- small helpers ----------------

    function stable(value) {
        if (value === null || typeof value !== "object") return JSON.stringify(value);
        if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
        return "{" + Object.keys(value).sort()
            .filter(k => value[k] !== undefined)
            .map(k => JSON.stringify(k) + ":" + stable(value[k])).join(",") + "}";
    }

    function parse(raw, fallback) {
        try {
            const v = JSON.parse(raw);
            return v == null ? fallback : v;
        } catch (e) {
            return fallback;
        }
    }

    const ls = window.localStorage;
    const rawSet = Storage.prototype.setItem;
    const rawRemove = Storage.prototype.removeItem;

    function readKey(key, fallback) {
        return parse(ls.getItem(key), fallback);
    }

    function writeRaw(key, value) {
        rawSet.call(ls, key, typeof value === "string" ? value : JSON.stringify(value));
    }

    function todayPK() {
        return window.PKTime ? window.PKTime.todayKey()
            : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
    }

    function daysAgo(n) {
        const d = new Date(todayPK() + "T12:00:00Z");
        d.setUTCDate(d.getUTCDate() - n);
        return d.toISOString().slice(0, 10);
    }

    function slugFromHost() {
        const host = String(window.location.hostname || "").toLowerCase();
        const base = String(CFG.appDomain || "aicampusflow.com").toLowerCase();
        if (host.endsWith("." + base)) {
            const sub = host.slice(0, -(base.length + 1));
            if (sub && sub !== "www" && sub !== "app" && /^[a-z0-9-]+$/.test(sub)) return sub;
        }
        return "";
    }

    AICF.schoolCodeFromHost = slugFromHost;

    AICF.rememberedSchoolCode = function () {
        return slugFromHost() || String(ls.getItem(SCHOOL_CODE_KEY) || "");
    };

    function toast(message, kind) {
        try {
            let box = document.getElementById("aicfToast");
            if (!box) {
                box = document.createElement("div");
                box.id = "aicfToast";
                box.className = "aicf-toast";
                box.setAttribute("role", "status");
                document.body.appendChild(box);
            }
            box.textContent = message;
            box.dataset.kind = kind || "info";
            box.hidden = false;
            clearTimeout(box._t);
            box._t = setTimeout(() => { box.hidden = true; }, kind === "error" ? 7000 : 3500);
        } catch (e) {}
    }

    AICF.toast = toast;

    // ---------------- profile ↔ app user ----------------

    function mapProfile(p) {
        return {
            id: Number(p.local_id),
            uuid: p.id,
            name: p.full_name || p.username,
            username: p.username,
            phone: p.phone || "",
            role: p.role,
            childId: p.child_local_id != null && p.child_local_id !== "" ? Number(p.child_local_id) : null,
            childName: p.child_name || "",
            childClass: p.child_class || "",
            teacherRecordId: p.teacher_record_id || null,
            assignedClasses: [],
            cloud: true
        };
    }

    const PROFILE_COLUMNS = "id, local_id, role, full_name, username, phone, child_local_id, child_name, child_class, teacher_record_id, school_id";

    // ---------------- state ----------------

    const state = {
        session: null,
        profile: null,
        school: null,
        active: false,          // pushing local changes is on
        applying: false,
        lastApp: {},            // key → value the app last had (parsed)
        pending: new Set(),
        flushTimer: null,
        reloadWanted: false,
        channel: null
    };

    AICF.state = state;

    function readMeta() {
        return parse(ls.getItem(META_KEY), null);
    }

    function writeMeta() {
        writeRaw(META_KEY, {
            userId: state.session && state.session.user.id,
            schoolId: state.school && state.school.id,
            profile: state.profile,
            school: state.school,
            pulledAt: new Date().toISOString()
        });
    }

    function clearCache() {
        CACHE_KEYS.concat([META_KEY]).forEach(k => {
            try { rawRemove.call(ls, k); } catch (e) {}
        });
    }

    AICF.clearCache = clearCache;

    // ---------------- intercept module writes ----------------

    Storage.prototype.setItem = function (key, value) {
        rawSet.call(this, key, value);
        if (this === ls && state.active && !state.applying && PUSH_KEYS.has(key)) {
            state.pending.add(key);
            clearTimeout(state.flushTimer);
            state.flushTimer = setTimeout(flushAll, 350);
        }
    };

    // ---------------- reading from Supabase ----------------

    async function fetchAll(table, columns, build) {
        const out = [];
        const size = 1000;
        for (let from = 0; ; from += size) {
            let q = client.from(table).select(columns).range(from, from + size - 1);
            if (build) q = build(q);
            const { data, error } = await q;
            if (error) throw error;
            out.push.apply(out, data || []);
            if (!data || data.length < size) break;
        }
        return out;
    }

    function orderLike(current, rows) {
        // Keep the order the app already shows; new rows go first.
        const pos = new Map();
        (Array.isArray(current) ? current : []).forEach((r, i) => {
            if (r && r.id != null) pos.set(String(r.id), i);
        });
        const known = [], fresh = [];
        rows.forEach(r => (pos.has(String(r.id)) ? known : fresh).push(r));
        known.sort((a, b) => pos.get(String(a.id)) - pos.get(String(b.id)));
        fresh.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
        return fresh.concat(known);
    }

    const TABLE_KEYS = {};
    Object.keys(ARRAY_KEYS).forEach(k => {
        (TABLE_KEYS[ARRAY_KEYS[k].table] = TABLE_KEYS[ARRAY_KEYS[k].table] || []).push(k);
    });
    TABLE_KEYS.attendance_records = Object.keys(ATTENDANCE_KEYS);
    TABLE_KEYS.school_settings = Object.keys(SETTING_KEYS);
    TABLE_KEYS.profiles = [USERS_KEY];
    TABLE_KEYS.schools = [PACKAGE_KEY];
    TABLE_KEYS.audit_logs = [AUDIT_KEY];

    // Build the cache values for some tables. Returns { key: value }.
    async function pullTables(tables) {
        const sid = state.school.id;
        const values = {};
        const want = t => tables.includes(t);

        const arrayTables = Array.from(new Set(Object.values(ARRAY_KEYS).map(c => c.table))).filter(want);
        await Promise.all(arrayTables.map(async table => {
            const rows = await fetchAll(table, "local_id, data", q => q.eq("school_id", sid));
            TABLE_KEYS[table].forEach(key => {
                const prefix = ARRAY_KEYS[key].prefix || "";
                const list = rows
                    .filter(r => prefix ? r.local_id.indexOf(prefix) === 0 : r.local_id.indexOf(":") < 0)
                    .map(r => r.data);
                values[key] = orderLike(readKey(key, []), list);
            });
        }));

        if (want("attendance_records")) {
            const since = daysAgo(ATTENDANCE_DAYS);
            const rows = await fetchAll("attendance_records", "data",
                q => q.eq("school_id", sid).gte("att_date", since));
            const student = {}, teacher = {};
            rows.forEach(({ data: d }) => {
                if (!d || !d.date) return;
                if (d.kind === "teacher") {
                    (teacher[d.date] = teacher[d.date] || {})[String(d.id)] =
                        { status: d.status, checkIn: d.checkIn || "-" };
                } else {
                    (student[d.date] = student[d.date] || {})[String(d.id)] = d.status;
                }
            });
            values.edumanage_attendance_history = student;
            values.edumanage_teacher_attendance_history = teacher;
        }

        if (want("school_settings")) {
            const rows = await fetchAll("school_settings", "key, value", q => q.eq("school_id", sid));
            const byKey = {};
            rows.forEach(r => { byKey[r.key] = r.value; });
            Object.keys(SETTING_KEYS).forEach(k => {
                if (byKey[SETTING_KEYS[k]] !== undefined) values[k] = byKey[SETTING_KEYS[k]];
            });
        }

        if (want("profiles")) {
            const rows = await fetchAll("profiles", PROFILE_COLUMNS, q => q.eq("school_id", sid));
            // assignedClasses is worked out in the browser from teacher
            // assignments: keep what the app already calculated.
            const known = {};
            (readKey(USERS_KEY, []) || []).forEach(u => { if (u) known[u.id] = u.assignedClasses; });
            values[USERS_KEY] = rows.map(mapProfile).map(u => {
                if (Array.isArray(known[u.id])) u.assignedClasses = known[u.id];
                return u;
            }).sort((a, b) => a.id - b.id);
        }

        if (want("schools")) {
            const { data, error } = await client.from("schools").select("id, name, slug, plan").eq("id", sid).maybeSingle();
            if (error) throw error;
            if (data) {
                state.school = data;
                values[PACKAGE_KEY] = data.plan === "basic" ? "basic" : "premium";
            }
        }

        if (want("audit_logs") && ["Owner / Principal", "Administrator"].includes(state.profile.role)) {
            const { data, error } = await client.from("audit_logs")
                .select("created_at, actor_name, module, action, data")
                .eq("school_id", sid).order("created_at", { ascending: false }).limit(300);
            if (!error) {
                values[AUDIT_KEY] = (data || []).map(r => ({
                    time: (r.data && r.data.time) || r.created_at, user: r.actor_name, module: r.module, action: r.action
                }));
            }
        }

        return values;
    }

    const ALL_TABLES = ["students", "teachers", "teacher_assignments", "fees", "fines", "complaints",
        "homework", "exam_results", "inquiries", "attendance_records", "school_settings",
        "profiles", "schools", "audit_logs"];

    function sameValue(key, a, b) {
        if (ARRAY_KEYS[key]) {
            const m = list => {
                const out = {};
                (Array.isArray(list) ? list : []).forEach(r => { if (r) out[String(r.id)] = r; });
                return stable(out);
            };
            return m(a) === m(b);
        }
        if (key === PACKAGE_KEY) return String(a || "") === String(b || "");
        if (key === USERS_KEY) {
            const strip = list => (Array.isArray(list) ? list : []).map(u => {
                const c = Object.assign({}, u);
                delete c.assignedClasses;
                return c;
            });
            return stable(strip(a)) === stable(strip(b));
        }
        return stable(a) === stable(b);
    }

    // Write pulled values into the cache. Returns true if anything changed.
    function applyValues(values) {
        let changed = false;
        state.applying = true;
        try {
            Object.keys(values).forEach(key => {
                const current = key === PACKAGE_KEY ? ls.getItem(key) : readKey(key, null);
                if (current !== null && sameValue(key, current, values[key])) return;
                if (key === PACKAGE_KEY) rawSet.call(ls, key, values[key]);
                else writeRaw(key, values[key]);
                // The activity log is display-only: new entries show on the
                // next visit and never force a page refresh.
                if (key !== AUDIT_KEY) changed = true;
            });
        } finally {
            state.applying = false;
        }
        if (values[USERS_KEY] && window.UserStore && typeof window.UserStore._replaceFromCloud === "function") {
            window.UserStore._replaceFromCloud(values[USERS_KEY]);
        }
        applySchoolConfig();
        return changed;
    }

    function applySchoolConfig() {
        window.AppConfig = window.AppConfig || {};
        const info = readKey("edumanage_school_info", {}) || {};
        if (state.school) {
            window.AppConfig.schoolName = info.schoolName || state.school.name;
            window.AppConfig.schoolSlug = state.school.slug;
            window.AppConfig.schoolId = state.school.id;
        }
        if (info.phone != null) window.AppConfig.phone = info.phone;
        if (info.address != null) window.AppConfig.address = info.address;
        const pkg = ls.getItem(PACKAGE_KEY);
        if (pkg) window.AppConfig.package = pkg === "basic" ? "basic" : "premium";
    }

    // ---------------- pushing local changes ----------------

    function arrayMap(list, prefix) {
        const m = new Map();
        (Array.isArray(list) ? list : []).forEach(r => {
            if (r && r.id != null && r.id !== "") m.set((prefix || "") + String(r.id), r);
        });
        return m;
    }

    function attendanceMap(kind, value) {
        const m = new Map();
        Object.keys(value || {}).forEach(date => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
            const day = value[date] || {};
            Object.keys(day).forEach(id => {
                const v = day[id];
                const rec = kind === "teacher"
                    ? { kind, date, id: String(id), status: v && v.status, checkIn: (v && v.checkIn) || "-" }
                    : { kind, date, id: String(id), status: v };
                if (["Present", "Absent", "Leave"].includes(rec.status)) {
                    m.set(kind + ":" + date + ":" + id, rec);
                }
            });
        });
        return m;
    }

    function diff(prevMap, curMap) {
        const upserts = [];
        const deletes = [];
        curMap.forEach((rec, id) => {
            if (!prevMap.has(id) || stable(prevMap.get(id)) !== stable(rec)) upserts.push([id, rec]);
        });
        prevMap.forEach((_, id) => { if (!curMap.has(id)) deletes.push(id); });
        return { upserts, deletes };
    }

    async function pushRows(table, upserts, deletes) {
        const sid = state.school.id;
        for (let i = 0; i < upserts.length; i += 400) {
            const rows = upserts.slice(i, i + 400).map(([id, rec]) => ({ school_id: sid, local_id: id, data: rec }));
            const { error } = await client.from(table).upsert(rows, { onConflict: "school_id,local_id" });
            if (error) throw error;
        }
        for (let i = 0; i < deletes.length; i += 200) {
            const { error } = await client.from(table).delete()
                .eq("school_id", sid).in("local_id", deletes.slice(i, i + 200));
            if (error) throw error;
        }
    }

    // Insert brand-new rows; returns the ids that already existed on the
    // server with different content (an id clash with another device).
    async function insertNew(table, rows) {
        const sid = state.school.id;
        const clashes = [];
        for (let i = 0; i < rows.length; i += 400) {
            const chunk = rows.slice(i, i + 400);
            const { data, error } = await client.from(table)
                .upsert(chunk.map(([id, rec]) => ({ school_id: sid, local_id: id, data: rec })),
                    { onConflict: "school_id,local_id", ignoreDuplicates: true })
                .select("local_id");
            if (error) throw error;
            const inserted = new Set((data || []).map(r => r.local_id));
            const missing = chunk.filter(([id]) => !inserted.has(id));
            if (!missing.length) continue;
            // Same content already there (e.g. a retried save) is fine.
            const { data: existing, error: e2 } = await client.from(table)
                .select("local_id, data").eq("school_id", sid).in("local_id", missing.map(([id]) => id));
            if (e2) throw e2;
            const server = {};
            (existing || []).forEach(r => { server[r.local_id] = r.data; });
            missing.forEach(([id, rec]) => {
                if (!(id in server) || stable(server[id]) !== stable(rec)) clashes.push(id);
            });
        }
        return clashes;
    }

    // Give clashing new records a free id, save them locally and reload
    // so every module uses the new id.
    async function rekey(key, prefix, table, clashIds) {
        const sid = state.school.id;
        const rows = await fetchAll(table, "local_id", q => q.eq("school_id", sid));
        const used = new Set(rows.map(r => r.local_id));
        const list = readKey(key, []);
        let max = 0;
        rows.concat(list.map(r => ({ local_id: (prefix || "") + r.id }))).forEach(r => {
            const n = Number(String(r.local_id).slice((prefix || "").length));
            if (isFinite(n) && n > max && n < 1e15) max = n;
        });
        list.forEach(rec => {
            const id = (prefix || "") + String(rec.id);
            if (!clashIds.includes(id)) return;
            let next = max + 1;
            while (used.has((prefix || "") + next)) next++;
            max = next;
            used.add((prefix || "") + next);
            rec.id = typeof rec.id === "number" ? next : String(next);
        });
        state.applying = true;
        try { writeRaw(key, list); } finally { state.applying = false; }
        state.pending.add(key);
        requestReload();
    }

    async function flushKey(key) {
        const cur = readKey(key, null);
        const prev = state.lastApp[key];
        const sid = state.school.id;

        if (ARRAY_KEYS[key]) {
            const { table, prefix } = ARRAY_KEYS[key];
            const prevMap = arrayMap(prev, prefix);
            const d = diff(prevMap, arrayMap(cur, prefix));
            // Rows this device never had are inserted without overwriting:
            // another device may have used the same id meanwhile.
            const fresh = d.upserts.filter(([id]) => !prevMap.has(id));
            const changed = d.upserts.filter(([id]) => prevMap.has(id));
            const clashes = await insertNew(table, fresh);
            await pushRows(table, changed, d.deletes);
            if (clashes.length) {
                await rekey(key, prefix, table, clashes);
                return; // lastApp stays: the re-keyed rows go out as new next time
            }
        } else if (ATTENDANCE_KEYS[key]) {
            const kind = ATTENDANCE_KEYS[key];
            const d = diff(attendanceMap(kind, prev), attendanceMap(kind, cur));
            await pushRows("attendance_records", d.upserts, d.deletes);
        } else if (SETTING_KEYS[key]) {
            if (stable(prev) !== stable(cur)) {
                const { error } = await client.from("school_settings").upsert(
                    { school_id: sid, key: SETTING_KEYS[key], value: cur == null ? null : cur },
                    { onConflict: "school_id,key" });
                if (error) throw error;
            }
        } else if (key === AUDIT_KEY) {
            const seen = new Set((Array.isArray(prev) ? prev : []).map(stable));
            const fresh = (Array.isArray(cur) ? cur : []).filter(e => e && !seen.has(stable(e)));
            if (fresh.length) {
                const rows = fresh.slice(0, 50).map(e => ({
                    school_id: sid,
                    actor_name: String(e.user || (state.profile && state.profile.full_name) || ""),
                    module: String(e.module || ""),
                    action: String(e.action || "").slice(0, 500),
                    data: { time: e.time || new Date().toISOString() }
                }));
                const { error } = await client.from("audit_logs").insert(rows);
                if (error) throw error;
            }
        }

        state.lastApp[key] = cur;
    }

    let flushing = false;
    let retryDelay = 2000;

    async function flushAll() {
        if (flushing || !state.active) {
            if (state.pending.size) setTimeout(flushAll, 500);
            return;
        }
        flushing = true;
        const keys = Array.from(state.pending);
        state.pending.clear();
        setSyncStatus("saving");
        let failed = null;
        for (const key of keys) {
            try {
                await flushKey(key);
            } catch (error) {
                failed = error;
                console.error("[AICF] save failed for", key, error);
                const denied = error && (error.code === "42501" || /row-level security|permission denied/i.test(error.message || ""));
                if (denied) {
                    toast("You are not allowed to change this record. Restoring the saved data…", "error");
                    state.lastApp[key] = readKey(key, null);
                    refreshTables(tablesForKey(key), true);
                } else {
                    state.pending.add(key);
                }
            }
        }
        flushing = false;
        if (failed && state.pending.size) {
            setSyncStatus("offline");
            toast("Saved on this device. Will upload when the connection is back.", "error");
            setTimeout(flushAll, retryDelay);
            retryDelay = Math.min(retryDelay * 2, 60000);
        } else {
            retryDelay = 2000;
            if (state.pending.size) setTimeout(flushAll, 300);   // e.g. re-keyed rows
            else setSyncStatus("saved");
        }
    }

    // Wait until everything saved so far is in Supabase.
    AICF.flush = async function () {
        clearTimeout(state.flushTimer);
        for (let i = 0; i < 80 && (flushing || state.pending.size); i++) {
            if (!flushing) await flushAll();
            else await new Promise(r => setTimeout(r, 150));
        }
        return state.pending.size === 0;
    };

    function tablesForKey(key) {
        return Object.keys(TABLE_KEYS).filter(t => TABLE_KEYS[t].includes(key));
    }

    // ---------------- live updates from other devices ----------------

    const refreshTimers = {};

    function refreshTables(tables, force) {
        tables.forEach(t => {
            clearTimeout(refreshTimers[t]);
            refreshTimers[t] = setTimeout(async () => {
                try {
                    // Never overwrite edits that are still being uploaded.
                    if (state.pending.size || flushing) return refreshTables([t], force);
                    const values = await pullTables([t]);
                    // lastApp is NOT moved forward here: until the page
                    // reloads, the modules still hold the old data, and a
                    // row that only exists remotely must never look
                    // "deleted" to the diff.
                    const changed = applyValues(values);
                    if (changed || force) requestReload();
                } catch (error) {
                    console.warn("[AICF] refresh failed", t, error);
                }
            }, 700);
        });
    }

    function subscribe() {
        if (state.channel) return;
        const sid = state.school.id;
        const tables = ["students", "teachers", "teacher_assignments", "attendance_records", "fees", "fines",
            "complaints", "homework", "exam_results", "inquiries", "school_settings", "profiles"];
        let ch = client.channel("school-" + sid);
        tables.forEach(table => {
            ch = ch.on("postgres_changes",
                { event: "*", schema: "public", table: table, filter: "school_id=eq." + sid },
                () => refreshTables([table]));
        });
        ch.subscribe();
        state.channel = ch;

        // Safety net: deletes are not always delivered, phones sleep.
        setInterval(() => { if (!document.hidden) refreshTables(ALL_TABLES); }, 60000);
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) refreshTables(ALL_TABLES);
        });
        window.addEventListener("online", () => { flushAll(); refreshTables(ALL_TABLES); });
    }

    // Reload so every module re-reads the cache, but never while
    // someone is typing or has a form open.
    function busy() {
        const el = document.activeElement;
        return !!(
            document.querySelector(".modal.show, .offcanvas.show") ||
            (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== "checkbox" && el.type !== "radio")
        );
    }

    function requestReload() {
        if (state.reloadWanted) return;
        state.reloadWanted = true;
        const tryReload = () => {
            if (state.pending.size || flushing || busy()) return setTimeout(tryReload, 1500);
            try {
                const n = Number(sessionStorage.getItem("aicf_reloads") || 0);
                const at = Number(sessionStorage.getItem("aicf_reload_at") || 0);
                if (Date.now() - at < 20000 && n >= 2) {
                    state.reloadWanted = false;
                    return; // avoid loops; next change will try again
                }
                sessionStorage.setItem("aicf_reloads", String(Date.now() - at < 20000 ? n + 1 : 1));
                sessionStorage.setItem("aicf_reload_at", String(Date.now()));
            } catch (e) {}
            window.location.reload();
        };
        setTimeout(tryReload, 300);
    }

    AICF.requestReload = requestReload;

    // ---------------- sync status dot in the top bar ----------------

    function setSyncStatus(s) {
        AICF.syncStatus = s;
        const el = document.getElementById("aicfSync");
        if (!el) return;
        el.dataset.state = s;
        el.title = s === "saving" ? "Saving to cloud…" : s === "offline" ? "Offline — changes will upload later" : "All changes saved to cloud";
    }

    function addSyncDot() {
        if (document.getElementById("aicfSync")) return;
        const right = document.querySelector(".topbar-right");
        if (!right) return;
        const dot = document.createElement("span");
        dot.id = "aicfSync";
        dot.className = "aicf-sync";
        dot.setAttribute("role", "status");
        dot.innerHTML = '<i class="bi bi-cloud-check" aria-hidden="true"></i><span class="visually-hidden">Cloud sync</span>';
        right.insertBefore(dot, right.firstChild);
        setSyncStatus(AICF.syncStatus || "saved");
    }

    // ---------------- auth ----------------

    function loginEmail(username, schoolCode) {
        const u = String(username || "").trim().toLowerCase();
        if (u.indexOf("@") > 0) return u;
        const code = String(schoolCode || "").trim().toLowerCase();
        return u + "@" + code + "." + EMAIL_DOMAIN;
    }

    AICF.loginEmail = loginEmail;

    async function loadProfile(userId) {
        const { data, error } = await client.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
        if (error) throw error;
        return data;
    }

    async function loadSchool(id) {
        const { data, error } = await client.from("schools").select("id, name, slug, plan").eq("id", id).maybeSingle();
        if (error) throw error;
        return data;
    }

    async function finishPendingSchool(user) {
        const m = (user && user.user_metadata) || {};
        if (!m.pending_school_name || !m.pending_school_slug) return null;
        const { error } = await client.rpc("create_school", {
            p_name: m.pending_school_name,
            p_slug: m.pending_school_slug,
            p_full_name: m.full_name || "Principal"
        });
        if (error) throw error;
        await client.auth.updateUser({ data: { pending_school_name: null, pending_school_slug: null } });
        return loadProfile(user.id);
    }

    // Pull everything for this user and fill the cache.
    async function fullPull() {
        clearCache();
        state.lastApp = {};
        const values = await pullTables(ALL_TABLES);
        // Every synced key exists afterwards, so modules never seed demo data.
        Object.keys(ARRAY_KEYS).forEach(k => { if (!(k in values)) values[k] = []; });
        Object.keys(ATTENDANCE_KEYS).forEach(k => { if (!(k in values)) values[k] = {}; });
        if (!(AUDIT_KEY in values)) values[AUDIT_KEY] = [];
        applyValues(values);
        writeRaw("edumanage_attendance_seeded", "1");
        writeMeta();
    }

    function errorText(error) {
        const msg = String((error && (error.message || error.error_description)) || error || "");
        if (/invalid login credentials/i.test(msg)) return "The username, school code or password is incorrect.";
        if (/email not confirmed/i.test(msg)) return "Confirm your email first (check your inbox), then sign in.";
        if (/already registered|already exists/i.test(msg)) return "An account with this email already exists. Sign in instead.";
        if (/duplicate key.*slug|schools_slug_key/i.test(msg)) return "This school code is already taken. Choose another.";
        if (/failed to fetch|network/i.test(msg)) return "No internet connection to the school server. Try again.";
        return msg || "Something went wrong. Please try again.";
    }

    AICF.errorText = errorText;

    AICF.signIn = async function (username, password, schoolCode) {
        try {
            const email = loginEmail(username, schoolCode);
            if (email.indexOf("@.") >= 0) return { ok: false, message: "Enter your school code." };
            const { data, error } = await client.auth.signInWithPassword({ email, password });
            if (error) return { ok: false, message: errorText(error) };

            let profile = await loadProfile(data.user.id);
            if (!profile) profile = await finishPendingSchool(data.user);
            if (!profile) {
                await client.auth.signOut();
                return { ok: false, message: "This login has no school yet. Choose \"Create a school account\" and use this same email and password." };
            }

            state.session = data.session;
            state.profile = profile;
            state.school = await loadSchool(profile.school_id);
            if (state.school && !username.includes("@")) {
                try { rawSet.call(ls, SCHOOL_CODE_KEY, state.school.slug); } catch (e) {}
            }
            await fullPull();
            return { ok: true, user: mapProfile(profile) };
        } catch (error) {
            return { ok: false, message: errorText(error) };
        }
    };

    // The owner's email already has an account: with the right password,
    // finish the school if that account has none yet; never report success
    // for a school that was not created.
    async function createForExistingAccount(o, slug) {
        const taken = "This email already has an account, so the new school was not created. ";
        const { data, error } = await client.auth.signInWithPassword({
            email: String(o.email || "").trim().toLowerCase(),
            password: o.password
        });
        if (error) {
            if (/email not confirmed/i.test(String(error.message || ""))) return { ok: false, message: errorText(error) };
            return { ok: false, message: taken + "Use a different email, or enter that account's existing password." };
        }
        try {
            let profile = await loadProfile(data.user.id);
            if (profile) {
                const school = await loadSchool(profile.school_id);
                await client.auth.signOut({ scope: "local" });
                return { ok: false, message: taken + "It belongs to " + (school ? school.name + " (" + school.slug + ")" : "another school") + ". Each school needs its own email." };
            }
            const { error: failed } = await client.rpc("create_school", { p_name: o.schoolName, p_slug: slug, p_full_name: o.fullName });
            if (failed) throw failed;
            await client.auth.updateUser({ data: { pending_school_name: null, pending_school_slug: null } });
            profile = await loadProfile(data.user.id);
            state.session = data.session;
            state.profile = profile;
            state.school = await loadSchool(profile.school_id);
            try { rawSet.call(ls, SCHOOL_CODE_KEY, state.school.slug); } catch (e) {}
            await fullPull();
            return { ok: true, user: mapProfile(profile) };
        } catch (e) {
            await client.auth.signOut({ scope: "local" });
            return { ok: false, message: errorText(e) };
        }
    }

    // New school: owner signs up with a real email and creates the school.
    AICF.signUpSchool = async function (o) {
        try {
            const slug = String(o.schoolCode || "").trim().toLowerCase();
            const { data: taken } = await client.rpc("school_public", { p_slug: slug });
            if (Array.isArray(taken) && taken.length) return { ok: false, message: "This school code is already taken. Choose another." };

            const { data, error } = await client.auth.signUp({
                email: String(o.email || "").trim().toLowerCase(),
                password: o.password,
                options: {
                    data: {
                        full_name: o.fullName,
                        pending_school_name: o.schoolName,
                        pending_school_slug: slug
                    },
                    emailRedirectTo: window.location.origin + window.location.pathname
                }
            });
            // The email already has an account. Supabase says so with an error,
            // or (when email confirmation is on) only with an empty identities
            // list. Either way no new account and no new password were made.
            const exists = error
                ? /already registered|already exists/i.test(String(error.message || ""))
                : !data.session && data.user && Array.isArray(data.user.identities) && !data.user.identities.length;
            if (error && !exists) return { ok: false, message: errorText(error) };
            if (exists) return await createForExistingAccount(o, slug);

            if (!data.session) {
                // A repeat sign-up before confirming keeps the FIRST password.
                const u = data.user || {};
                const gap = new Date(u.confirmation_sent_at || 0) - new Date(u.created_at || 0);
                if (u.created_at && gap > 30000) {
                    return { ok: false, message: "This email already signed up but is not confirmed yet. Open the confirmation email, then sign in with the password you chose the first time." };
                }
                return { ok: true, needsConfirm: true };
            }

            const profile = await finishPendingSchool(data.user);
            if (!profile) return { ok: false, message: "The account was made but the school was not. Try again with the same email and password." };
            state.session = data.session;
            state.profile = profile;
            state.school = await loadSchool(profile.school_id);
            try { rawSet.call(ls, SCHOOL_CODE_KEY, state.school.slug); } catch (e) {}
            await fullPull();
            return { ok: true, user: mapProfile(profile) };
        } catch (error) {
            return { ok: false, message: errorText(error) };
        }
    };

    AICF.schoolPublic = async function (slug) {
        try {
            const { data } = await client.rpc("school_public", { p_slug: String(slug || "") });
            return Array.isArray(data) && data[0] ? data[0] : null;
        } catch (e) {
            return null;
        }
    };

    AICF.signOut = async function () {
        try { await flushAll(); } catch (e) {}
        try { await client.auth.signOut(); } catch (e) {}
        state.active = false;
        clearCache();
    };

    // Edge Function call with the signed-in user's token.
    AICF.invoke = async function (name, body) {
        const { data, error } = await client.functions.invoke(name, { body: body });
        if (error) {
            let message = error.message;
            try {
                const ctx = error.context && await error.context.json();
                if (ctx && ctx.error) message = ctx.error;
            } catch (e) {}
            throw new Error(message || "The server could not complete this request.");
        }
        if (data && data.error) throw new Error(data.error);
        return data;
    };

    // Re-read the user list after accounts change.
    AICF.refreshProfiles = async function () {
        const values = await pullTables(["profiles"]);
        applyValues(values);
        return values[USERS_KEY];
    };

    AICF.currentUser = function () {
        return state.profile ? mapProfile(state.profile) : null;
    };

    // ---------------- boot ----------------

    AICF.ready = (async function () {
        const { data } = await client.auth.getSession();
        const session = data && data.session;
        const meta = readMeta();

        if (!session) {
            if (meta) clearCache();   // someone signed out elsewhere / expired
            return { user: null };
        }

        state.session = session;

        // Cache belongs to another account (shared PC): start clean.
        if (!meta || meta.userId !== session.user.id || !meta.profile) {
            try {
                let profile = await loadProfile(session.user.id);
                if (!profile) profile = await finishPendingSchool(session.user);
                if (!profile) return { user: null, message: "This login is not linked to any school yet." };
                state.profile = profile;
                state.school = await loadSchool(profile.school_id);
                await fullPull();
                window.location.reload();
                return new Promise(() => {}); // page is reloading
            } catch (error) {
                return { user: null, message: errorText(error) };
            }
        }

        // Normal start: work from the cache at once, refresh in background.
        state.profile = meta.profile;
        state.school = meta.school;
        applySchoolConfig();

        return { user: mapProfile(meta.profile) };
    })();

    // Called by auth.js once the user is inside the app.
    AICF.start = function () {
        if (state.active || !state.school) return;
        // What the modules currently hold is the baseline for diffs.
        PUSH_KEYS.forEach(k => { state.lastApp[k] = readKey(k, null); });
        state.active = true;
        addSyncDot();
        subscribe();

        // Background refresh: profile (role changes) + all data.
        (async () => {
            try {
                const profile = await loadProfile(state.session.user.id);
                if (!profile) {
                    toast("Your login was removed by the school.", "error");
                    await AICF.signOut();
                    window.location.reload();
                    return;
                }
                const roleChanged = profile.role !== state.profile.role ||
                    String(profile.child_local_id) !== String(state.profile.child_local_id);
                state.profile = profile;
                writeMeta();
                refreshTables(ALL_TABLES, roleChanged);
            } catch (error) {
                setSyncStatus("offline");
            }
        })();

        // Keep the session's school in sync if the user signs out elsewhere.
        client.auth.onAuthStateChange((event) => {
            if (event === "SIGNED_OUT") {
                state.active = false;
                clearCache();
                window.location.reload();
            }
        });

        window.addEventListener("beforeunload", function (e) {
            if (state.pending.size || flushing) {
                flushAll();
                e.preventDefault();
                e.returnValue = "";
            }
        });
    };

})(window);
