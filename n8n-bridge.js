
/*
==================================================
AICAMPUSFLOW - N8N WHATSAPP BRIDGE
==================================================

Purpose:
Connect school portal with n8n webhook.

Supported Events:
1. absent_student
2. fee_reminder
3. homework_assigned
4. fine_issued
5. complaint_update

Usage:
window.N8NBridge.send({
    event_type: "fee_reminder",
    student_name: "Ahmed",
    parent_phone: "923001234567",
    class_name: "Class 5",
    subject: "Fee",
    amount: 1500,
    details: "Monthly fee reminder"
});

==================================================
*/

(function (window, document) {

    "use strict";

    // ---------------------------------------------
    // CONFIGURATION
    // ---------------------------------------------

    const EVENT_TYPES = [
        "absent_student",
        "fee_reminder",
        "homework_assigned",
        "fine_issued",
        "complaint_update"
    ];

    function getConfig() {

        return (
            window.AppConfig &&
            window.AppConfig.n8n
        ) || {};

    }

    function isConfigured() {

        const config = getConfig();

        return Boolean(
            config.enabled &&
            config.webhookUrl
        );

    }

    // ---------------------------------------------
    // STATUS NOTIFICATION
    // ---------------------------------------------

    function showToast(type, title, message) {

        let container = document.getElementById(
            "n8nBridgeNotifications"
        );

        if (!container) {

            container = document.createElement("div");

            container.id = "n8nBridgeNotifications";

            container.style.position = "fixed";
            container.style.bottom = "20px";
            container.style.right = "20px";
            container.style.zIndex = "99999";
            container.style.width = "min(360px, calc(100vw - 40px))";

            document.body.appendChild(container);

        }

        const toast = document.createElement("div");

        const classes = {
            success: "alert-success",
            error: "alert-danger",
            warning: "alert-warning"
        };

        toast.className =
            "alert " +
            (classes[type] || "alert-info") +
            " shadow-sm mb-2";

        toast.setAttribute("role", "status");

        const heading = document.createElement("strong");

        heading.textContent = title;

        const description = document.createElement("div");

        description.textContent = message;

        description.className = "small mt-1";

        toast.appendChild(heading);
        toast.appendChild(description);

        container.appendChild(toast);

        window.setTimeout(function () {

            toast.remove();

            if (!container.children.length) {
                container.remove();
            }

        }, 6000);

    }

    // ---------------------------------------------
    // EVENT STATUS DISPATCH
    // ---------------------------------------------

    function emitStatus(result) {

        try {

            window.dispatchEvent(
                new CustomEvent("n8n:delivery-status", {
                    detail: result
                })
            );

        } catch (error) {

            console.warn(
                "Could not dispatch n8n status event:",
                error
            );

        }

    }

    // ---------------------------------------------
    // PAYLOAD FORMATTER
    // ---------------------------------------------

    function preparePayload(input) {

        const eventType = String(
            input.event_type || ""
        ).trim().toLowerCase();

        if (!EVENT_TYPES.includes(eventType)) {

            throw new Error(
                "Invalid WhatsApp event type: " + eventType
            );

        }

        const phone = String(
            input.parent_phone || ""
        ).trim();

        if (!phone) {

            throw new Error(
                "Parent phone number missing."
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

            amount:
                input.amount == null
                    ? ""
                    : input.amount,

            details: details

        };

    }

    // ---------------------------------------------
    // MAIN WHATSAPP SENDER
    // ---------------------------------------------

    async function send(input) {

        const config = getConfig();

        let payload = null;

        try {

            // 1. Check configuration

            if (!config.enabled) {

                throw new Error(
                    "WhatsApp integration is disabled."
                );

            }

            if (!config.webhookUrl) {

                throw new Error(
                    "n8n Webhook URL configure nahi kiya gaya."
                );

            }

            // 2. Validate webhook URL

            let webhookUrl;

            try {

                webhookUrl = new URL(config.webhookUrl);

            } catch (error) {

                throw new Error(
                    "Invalid n8n Webhook URL."
                );

            }

            if (
                webhookUrl.protocol !== "https:" &&
                webhookUrl.hostname !== "localhost"
            ) {

                throw new Error(
                    "Production webhook ke liye HTTPS zaroori hai."
                );

            }

            // 3. Prepare payload

            payload = preparePayload(input || {});

            // 4. Setup timeout

            const controller = new AbortController();

            const timeoutMs = Math.min(
                Math.max(Number(config.timeoutMs) || 20000, 3000),
                60000
            );

            const timeoutId = window.setTimeout(
                function () {
                    controller.abort();
                },
                timeoutMs
            );

            let response;

            let responseData = null;

            try {

                // 5. Send real POST request

                response = await fetch(
                    webhookUrl.toString(),
                    {

                        method: "POST",

                        mode: "cors",

                        credentials: "omit",

                        cache: "no-store",

                        headers: {

                            "Content-Type": "application/json",

                            "Accept": "application/json"

                        },

                        body: JSON.stringify(payload),

                        signal: controller.signal

                    }
                );

                // 6. Read n8n response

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

            // 7. Check HTTP response and workflow result

            const responseStatus =
                responseData &&
                typeof responseData === "object"
                    ? String(responseData.status || "").toLowerCase()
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

                const errorMessage =
                    responseData &&
                    responseData.message
                        ? responseData.message
                        : "n8n request failed. HTTP " +
                          response.status;

                throw new Error(errorMessage);

            }

            // 8. Success result

            const result = {

                ok: true,

                status: "accepted_by_n8n",

                event_type: payload.event_type,

                httpStatus: response.status,

                message: "n8n ne request accept kar li.",

                response: responseData

            };

            showToast(
                "success",
                "WhatsApp Request Accepted",
                payload.student_name +
                " - " +
                payload.event_type +
                " - n8n response received."
            );

            emitStatus(result);

            console.log(
                "[N8N Bridge] Success:",
                result
            );

            return result;

        } catch (error) {

            // -------------------------------------
            // ERROR HANDLING
            // -------------------------------------

            const message =
                error.name === "AbortError"
                    ? "Request timeout. n8n server ne waqt par response nahi diya."
                    : error.message ||
                      "WhatsApp request failed.";

            const result = {

                ok: false,

                status: "failed",

                event_type:
                    payload
                        ? payload.event_type
                        : (input && input.event_type) || "",

                message: message

            };

            showToast(
                "error",
                "WhatsApp Request Failed",
                message
            );

            emitStatus(result);

            console.error(
                "[N8N Bridge] Error:",
                result
            );

            return result;

        }

    }

    // ---------------------------------------------
    // PUBLIC API
    // ---------------------------------------------

    window.N8NBridge = {

        send: send,

        isConfigured: isConfigured,

        allowedEventTypes: EVENT_TYPES.slice()

    };

    console.log(
        "[N8N Bridge] Initialized successfully."
    );

})(window, document);
