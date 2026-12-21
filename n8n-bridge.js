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
    const FAILURE_MESSAGE =
        "Message could not be processed. Please verify the contact number and retry.";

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

    function getConfig() {
        const appConfig = window.AppConfig || {};
        const saved = readJSON(CONFIG_STORAGE_KEY, {});
        const config = Object.assign({}, appConfig.n8n || {}, saved || {});

        return {
            enabled: config.enabled !== false,
            webhookUrl: String(config.webhookUrl || "").trim(),
            secret: String(config.secret || ""),
            timeoutMs: Math.min(
                Math.max(Number(config.timeoutMs) || 20000, 3000),
                60000
            )
        };
    }

    function setConfig(nextConfig) {
        const current = getConfig();
        const next = Object.assign({}, current, nextConfig || {});

        next.enabled = Boolean(next.enabled);
        next.webhookUrl = String(next.webhookUrl || "").trim();
        next.secret = String(next.secret || "");
        next.timeoutMs = Math.min(
            Math.max(Number(next.timeoutMs) || 20000, 3000),
            60000
        );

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

    function isConfigured() {
        const config = getConfig();
        return Boolean(config.enabled && config.webhookUrl);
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

    function showToast(success) {
        const message = success
            ? SUCCESS_MESSAGE
            : FAILURE_MESSAGE;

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
        }, 6000);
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

        const phone = String(
            input.parent_phone || ""
        ).trim();

        if (!phone) {
            throw new Error("Missing recipient contact number.");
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
            if (!config.enabled || !config.webhookUrl) {
                throw new Error(
                    "Notification service is not configured."
                );
            }

            let serviceUrl;

            try {
                serviceUrl = new URL(config.webhookUrl);
            } catch (error) {
                throw new Error(
                    "Invalid service connection URL."
                );
            }

            if (
                serviceUrl.protocol !== "https:" &&
                serviceUrl.hostname !== "localhost"
            ) {
                throw new Error(
                    "The service connection must use HTTPS."
                );
            }

            payload = preparePayload(input);

            const controller = new AbortController();

            const timeoutId = window.setTimeout(
                function () {
                    controller.abort();
                },
                config.timeoutMs
            );

            let response;
            let responseData = null;

            try {
                const headers = {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                };

                if (config.secret) {
                    headers.Authorization =
                        "Bearer " + config.secret;
                }

                response = await fetch(
                    serviceUrl.toString(),
                    {
                        method: "POST",
                        mode: "cors",
                        credentials: "omit",
                        cache: "no-store",
                        headers: headers,
                        body: JSON.stringify(payload),
                        signal: controller.signal
                    }
                );

                const responseText = await response.text();

                try {
                    responseData = responseText
                        ? JSON.parse(responseText)
                        : null;
                } catch (error) {
                    responseData = {
                        message: responseText
                    };
                }

            } finally {
                window.clearTimeout(timeoutId);
            }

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

            showToast(true);

        } catch (error) {

            result = {
                ok: false,
                status: "failed",

                event_type: payload
                    ? payload.event_type
                    : String(input.event_type || ""),

                message: FAILURE_MESSAGE,

                diagnostic: error && error.message
                    ? String(error.message)
                    : "Unknown delivery error."
            };

            showToast(false);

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
        SUCCESS_MESSAGE: SUCCESS_MESSAGE,
        FAILURE_MESSAGE: FAILURE_MESSAGE
    };

    // Backward-compatible alias for earlier settings builds.
    window.N8nBridge = window.N8NBridge;

    console.info("[WhatsApp delivery] Bridge initialized.");

})(window, document);