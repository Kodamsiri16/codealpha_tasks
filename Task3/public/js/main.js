
/* =====================================================
   FIXTOGETHER - CENTRAL REAL-TIME SYSTEM
   One shared Socket.IO connection for the whole website
===================================================== */

(function () {
    "use strict";

    // Prevent duplicate socket connections
    if (window.fixTogetherSocketInitialized) {
        return;
    }

    window.fixTogetherSocketInitialized = true;

    // Get login token
    function getToken() {
        return localStorage.getItem("token");
    }

    const token = getToken();

    // Do not connect if user is not logged in
    if (!token) {
        window.fixTogetherSocket = null;
        return;
    }

    // Check whether Socket.IO client is loaded
    if (typeof window.io !== "function") {
        console.error(
            "FixTogether: Socket.IO client is not loaded."
        );

        window.fixTogetherSocket = null;
        return;
    }

    // Create one shared connection
    const socket = window.io({
        auth: {
            token: token
        },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000
    });

    window.fixTogetherSocket = socket;

    // Common event dispatcher
    function dispatchEvent(eventName, payload) {
        window.dispatchEvent(
            new CustomEvent("fixtogether:" + eventName, {
                detail: payload || {}
            })
        );
    }

    /* =====================================================
       NOTIFICATION POPUP SYSTEM
    ===================================================== */

    function createNotificationPopup() {

        // Prevent duplicate popup containers
        if (document.getElementById("fixTogetherToastContainer")) {
            return;
        }

        const style = document.createElement("style");

        style.textContent = `
            #fixTogetherToastContainer {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 999999;
                display: flex;
                flex-direction: column;
                gap: 12px;
                width: 340px;
                max-width: calc(100vw - 30px);
            }

            .fixTogetherToast {
                background: #ffffff;
                color: #26352b;
                border-left: 5px solid #4b8b61;
                border-radius: 10px;
                padding: 16px;
                box-shadow: 0 5px 22px rgba(0,0,0,0.18);
                cursor: pointer;
                animation: fixTogetherToastIn 0.3s ease;
                position: relative;
            }

            .fixTogetherToast strong {
                display: block;
                font-size: 15px;
                margin-bottom: 7px;
                padding-right: 20px;
            }

            .fixTogetherToast p {
                margin: 0;
                font-size: 13px;
                line-height: 1.5;
                overflow-wrap: anywhere;
            }

            .fixTogetherToast small {
                display: block;
                margin-top: 9px;
                color: #718078;
                font-size: 11px;
            }

            .fixTogetherToastClose {
                position: absolute;
                top: 9px;
                right: 11px;
                border: none;
                background: transparent;
                color: #777;
                font-size: 20px;
                cursor: pointer;
                padding: 2px 5px;
            }

            .fixTogetherToastClose:hover {
                color: #222;
            }

            @keyframes fixTogetherToastIn {
                from {
                    opacity: 0;
                    transform: translateX(30px);
                }
                to {
                    opacity: 1;
                    transform: translateX(0);
                }
            }

            @keyframes fixTogetherToastOut {
                from {
                    opacity: 1;
                    transform: translateX(0);
                }
                to {
                    opacity: 0;
                    transform: translateX(30px);
                }
            }

            @media (max-width: 480px) {
                #fixTogetherToastContainer {
                    top: 12px;
                    right: 10px;
                    width: calc(100vw - 20px);
                }
            }
        `;

        document.head.appendChild(style);

        const container = document.createElement("div");

        container.id = "fixTogetherToastContainer";

        document.body.appendChild(container);
    }

    function showNotificationPopup(notification) {

        if (!notification || !notification.message) {
            return;
        }

        createNotificationPopup();

        const container = document.getElementById(
            "fixTogetherToastContainer"
        );

        const toast = document.createElement("div");

        toast.className = "fixTogetherToast";
        toast.setAttribute("role", "status");

        const heading = document.createElement("strong");

        heading.textContent =
            notification.type || "New Notification";

        const message = document.createElement("p");

        message.textContent = notification.message;

        const time = document.createElement("small");

        time.textContent = "Click to view notifications";

        const closeButton = document.createElement("button");

        closeButton.className = "fixTogetherToastClose";
        closeButton.type = "button";
        closeButton.textContent = "×";
        closeButton.setAttribute("aria-label", "Close notification");

        let removeTimer;

        function removeToast() {
            clearTimeout(removeTimer);

            if (!toast.isConnected) {
                return;
            }

            toast.style.animation =
                "fixTogetherToastOut 0.25s ease forwards";

            setTimeout(function () {
                toast.remove();
            }, 250);
        }

        closeButton.addEventListener("click", function (event) {
            event.stopPropagation();
            removeToast();
        });

        toast.addEventListener("click", function () {
            window.location.href = "/notifications.html";
        });

        toast.append(
            heading,
            message,
            time,
            closeButton
        );

        container.prepend(toast);

        // Keep maximum 4 popups visible
        while (container.children.length > 4) {
            container.lastElementChild.remove();
        }

        // Automatically remove popup after 6 seconds
        removeTimer = setTimeout(function () {
            removeToast();
        }, 6000);
    }

    // Connection events
    socket.on("connect", function () {
        console.log(
            "FixTogether: Real-time connection established."
        );

        dispatchEvent("connected", {
            socketId: socket.id
        });
    });

    socket.on("disconnect", function (reason) {
        console.log(
            "FixTogether: Real-time connection disconnected.",
            reason
        );

        dispatchEvent("disconnected", {
            reason: reason
        });
    });

    socket.on("connect_error", function (error) {
        console.error(
            "FixTogether: Socket connection error:",
            error.message
        );

        dispatchEvent("connection-error", {
            message: error.message
        });
    });

    // Project changes
    socket.on("project:updated", function (data) {
        dispatchEvent("project-updated", data);
    });

    socket.on("project:removed", function (data) {
        dispatchEvent("project-removed", data);
    });

    // Task changes
    socket.on("task:updated", function (data) {
        dispatchEvent("task-updated", data);
    });

    socket.on("task:created", function (data) {
        dispatchEvent("task-created", data);
    });

    socket.on("task:deleted", function (data) {
        dispatchEvent("task-deleted", data);
    });

    // Comment changes
    socket.on("comment:new", function (data) {
        dispatchEvent("comment-new", data);
    });

    // Notification changes + popup
    socket.on("notification:new", function (data) {

        // Show popup immediately
        showNotificationPopup(data);

        // Notify individual pages to refresh their data
        dispatchEvent("notification-new", data);
    });

    socket.on("notification:read", function (data) {
        dispatchEvent("notification-read", data);
    });

    socket.on("notification:read-all", function (data) {
        dispatchEvent("notification-read-all", data);
    });

    // Activity timeline changes
    socket.on("activity:new", function (data) {
        dispatchEvent("activity-new", data);
    });

    // Profile changes
    socket.on("profile:updated", function (data) {
        dispatchEvent("profile-updated", data);
    });

    // Online team member presence
    socket.on("presence:update", function (data) {
        dispatchEvent("presence-update", data);
    });

    // Deadline changes
    socket.on("deadline:updated", function (data) {
        dispatchEvent("deadline-updated", data);
    });

    // General real-time event
    socket.on("realtime:update", function (data) {
        dispatchEvent("realtime-update", data);
    });

    // Make shared socket available to page scripts
    window.fixTogether = window.fixTogether || {};

    window.fixTogether.socket = socket;

    window.fixTogether.isConnected = function () {
        return socket.connected;
    };

    window.fixTogether.on = function (eventName, callback) {
        if (typeof callback !== "function") {
            return;
        }

        window.addEventListener(
            "fixtogether:" + eventName,
            callback
        );
    };

    window.fixTogether.off = function (eventName, callback) {
        window.removeEventListener(
            "fixtogether:" + eventName,
            callback
        );
    };

    console.log("FixTogether: Central real-time system loaded.");

})();
