/*
 * AI Campus Flow — WhatsApp Notification Bridge
 * Sends approved portal notification events to the configured automation service.
 * Technical integration details remain internal to the application.
 */

(function (window, document) {
    "use strict";

    const CONFIG_STORAGE_KEY = "edumanage_whatsapp_config";
    const LOG_STORAGE_KEY = "edumanage_whatsapp_delivery_log";

    const SUCCESS_MESSAGE = "WhatsApp alert sent successfully.";
    const FAILURE_MESSAGE = "WhatsApp alert was not sent.";

    // Pakistani mobile numbers to WhatsApp format: 0304..., 304...,
    // +92 304..., 0092 304... and 92 0304... all become 92304...
    function normalizePhone(value) {
        const digits = String(value || "")
            .replace(/\D/g, "")
            .replace(/^00/, "")
            .replace(/^92/, "")
            .replace(/^0/, "");
        return /^3\d{9}$/.test(digits) ? "92" + digits : "";
    }

    // The real reason, so a server problem is never shown as a wrong number.
    function failureText(error) {
        const reason = String((error && error.message) || "Unknown error.");
        if (/non-2xx/i.test(reason)) {
            return FAILURE_MESSAGE + " The school server refused the request. Sign out, sign in again and retry.";
        }
        if (/failed to send a request|failed to fetch/i.test(reason)) {
            return FAILURE_MESSAGE + " The school server could not be reached. Check the internet connection.";
        }
        return FAILURE_MESSAGE + " " + reason;
    }

    const EVENT_TYPES = Object.freeze([
        "absent_student",
        "fee_reminder",
        "homework_assigned",
        "fine_issued",
        "complaint_update",
        "test_message"
    ]);

    const EVENTS = Object.freeze({
        ABSENT: "absent_student",
        FEE: "fee_reminder",
        HOMEWORK: "homework_assigned",
        FINE: "fine_issued",
        COMPLAINT: "complaint_update",
        TEST: "test_message"
    });

    function readJSON(key, fallback) {
        try {
            const raw = window.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (error) {
            return fallback;
        }
    }

    // Only harmless options are kept in the browser (on/off, timeout).
    // The n8n address and its secret live in Supabase Edge Function
    // secrets; alerts go through the "school-events" function.
    function getConfig() {
        const saved = readJSON(CONFIG_STORAGE_KEY, {}) || {};
        const app = (window.AppConfig && window.AppConfig.n8n) || {};
        const config = Object.assign({}, app, saved);

        return {
            enabled: config.enabled !== false,
            timeoutMs: Math.min(
                Math.max(Number(config.timeoutMs) || 20000, 3000),
                60000
            )
        };
    }

    // Remove a webhook URL / secret that older versions saved here.
    (function scrubOldSecrets() {
        const saved = readJSON(CONFIG_STORAGE_KEY, null);
        if (saved && (saved.secret || saved.webhookUrl)) {
            try {
                window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({
                    enabled: saved.enabled !== false,
                    timeoutMs: saved.timeoutMs || 20000
                }));
            } catch (error) {}
        }
    })();

    function setConfig(nextConfig) {
        const current = getConfig();
        const next = {
            enabled: Boolean(Object.assign({}, current, nextConfig || {}).enabled),
            timeoutMs: Math.min(
                Math.max(Number((nextConfig || {}).timeoutMs || current.timeoutMs) || 20000, 3000),
                60000
            )
        };

        try {
            window.localStorage.setItem(
                CONFIG_STORAGE_KEY,
                JSON.stringify(next)
            );

            window.AppConfig = window.AppConfig || {};
            window.AppConfig.n8n = next;

            return true;
        } catch (error) {
            return false;
        }
    }

    function cloudReady() {
        return !!(window.AICF && window.AICF.enabled && typeof window.AICF.invoke === "function");
    }

    function isConfigured() {
        return Boolean(getConfig().enabled && cloudReady());
    }

    function getLog() {
        const rows = readJSON(LOG_STORAGE_KEY, []);
        return Array.isArray(rows) ? rows : [];
    }

    function saveLog(rows) {
        try {
            window.localStorage.setItem(
                LOG_STORAGE_KEY,
                JSON.stringify(rows.slice(0, 100))
            );
            return true;
        } catch (error) {
            return false;
        }
    }

    function addLog(entry) {
        const rows = getLog();
        rows.unshift(entry);
        saveLog(rows);
    }

    function clearLog() {
        try {
            window.localStorage.removeItem(LOG_STORAGE_KEY);
            return true;
        } catch (error) {
            return false;
        }
    }

    function showToast(success, message) {

        let container = document.getElementById(
            "whatsappNotifications"
        );

        if (!container) {
            container = document.createElement("div");
            container.id = "whatsappNotifications";
            container.style.position = "fixed";
            container.style.bottom = "20px";
            container.style.right = "20px";
            container.style.zIndex = "99999";
            container.style.width = "min(360px, calc(100vw - 40px))";

            document.body.appendChild(container);
        }

        const toast = document.createElement("div");

        toast.className =
            "alert " +
            (success ? "alert-success" : "alert-danger") +
            " shadow-sm mb-2";

        toast.setAttribute("role", "status");
        toast.textContent = message;

        container.appendChild(toast);

        window.setTimeout(function () {
            toast.remove();

            if (!container.children.length) {
                container.remove();
            }
        }, success ? 6000 : 12000);
    }

    function emitStatus(result) {
        try {
            // Keep the existing internal event contract for other modules.
            window.dispatchEvent(
                new CustomEvent("n8n:delivery-status", {
                    detail: result
                })
            );
        } catch (error) {
            // Event listeners are optional; the send result is returned directly.
        }
    }

    function normalizeSendArguments(first, second) {
        if (typeof first === "string") {
            return Object.assign(
                {},
                second || {},
                { event_type: first }
            );
        }

        return first || {};
    }

    function preparePayload(input) {
        const eventType = String(
            input.event_type || ""
        ).trim().toLowerCase();

        if (!EVENT_TYPES.includes(eventType)) {
            throw new Error("Unsupported notification type.");
        }

        const phone = normalizePhone(input.parent_phone);

        if (!phone) {
            throw new Error(
                "The parent's number is missing or not a valid Pakistani mobile number (03XX-XXXXXXX)."
            );
        }

        let details = input.details;

        if (details == null) {
            details = "";
        } else if (typeof details !== "string") {
            details = JSON.stringify(details);
        }

        return {
            event_type: eventType,

            student_name: String(
                input.student_name || ""
            ).trim(),

            parent_phone: phone,

            class_name: String(
                input.class_name || ""
            ).trim(),

            subject: String(
                input.subject || ""
            ).trim(),

            amount: input.amount == null
                ? ""
                : input.amount,

            details: details
        };
    }

    async function send(first, second) {
        const input = normalizeSendArguments(first, second);
        const config = getConfig();

        let payload = null;
        let result;

        try {
            if (!config.enabled) {
                throw new Error("WhatsApp alerts are switched off in Settings.");
            }

            if (!cloudReady()) {
                throw new Error(
                    "WhatsApp alerts need the school server (connect Supabase in config.js)."
                );
            }

            payload = preparePayload(input);

            let responseData = null;

            // Signed-in call to the Edge Function, which checks the user and
            // forwards to n8n with the server-side secret.
            const timeout = new Promise((_, reject) => window.setTimeout(
                () => reject(new Error("The notification service timed out.")),
                config.timeoutMs
            ));

            responseData = await Promise.race([
                window.AICF.invoke("school-events", payload),
                timeout
            ]);

            const response = {
                ok: !!(responseData && responseData.ok),
                status: (responseData && responseData.httpStatus) || 200
            };

            const responseStatus =
                responseData &&
                typeof responseData === "object"
                    ? String(
                        responseData.status || ""
                    ).toLowerCase()
                    : "";

            const workflowRejected =
                responseData &&
                typeof responseData === "object" &&
                (
                    responseData.success === false ||
                    responseData.ok === false ||
                    responseStatus === "error" ||
                    responseStatus === "failed"
                );

            if (!response.ok || workflowRejected) {
                throw new Error(
                    "The notification service returned an unsuccessful response."
                );
            }

            result = {
                ok: true,

                // Preserve the existing internal status value.
                status: "accepted_by_n8n",

                event_type: payload.event_type,
                httpStatus: response.status,
                message: SUCCESS_MESSAGE,
                response: responseData
            };

            showToast(true, SUCCESS_MESSAGE);

        } catch (error) {

            result = {
                ok: false,
                status: "failed",

                event_type: payload
                    ? payload.event_type
                    : String(input.event_type || ""),

                message: failureText(error),

                diagnostic: error && error.message
                    ? String(error.message)
                    : "Unknown delivery error."
            };

            showToast(false, result.message);

            // Technical diagnostics remain in the browser console only.
            console.error(
                "[WhatsApp delivery]",
                result.diagnostic
            );
        }

        addLog({
            id: "wa-" +
                Date.now() +
                "-" +
                Math.random().toString(36).slice(2, 8),

            time: new Date().toISOString(),

            status: result.ok
                ? "sent"
                : "failed",

            message: result.message,

            payload: payload || {
                event_type: String(input.event_type || ""),
                student_name: String(input.student_name || ""),
                parent_phone: String(input.parent_phone || "")
            },

            diagnostic: result.diagnostic || ""
        });

        emitStatus(result);

        return result;
    }

    async function retry(logId) {
        const row = getLog().find(
            item => String(item.id) === String(logId)
        );

        if (!row || !row.payload) {
            return {
                ok: false,
                status: "failed",
                message: FAILURE_MESSAGE
            };
        }

        return send(row.payload);
    }

    window.N8NBridge = {
        send: send,
        isConfigured: isConfigured,
        allowedEventTypes: EVENT_TYPES.slice(),
        EVENTS: EVENTS,
        getConfig: getConfig,
        setConfig: setConfig,
        getLog: getLog,
        retry: retry,
        clearLog: clearLog,
        normalizePhone: normalizePhone,
        SUCCESS_MESSAGE: SUCCESS_MESSAGE,
        FAILURE_MESSAGE: FAILURE_MESSAGE
    };

    // Backward-compatible alias for earlier settings builds.
    window.N8nBridge = window.N8NBridge;

    console.info("[WhatsApp delivery] Bridge initialized.");

})(window, document);