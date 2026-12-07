let interval;
let element;
let incidentCount = -1; // Initialize to -1 to ensure first fetch sets it
let lastKnownActionDate = null;
let alertAudio;
let intervalSelection;

let monitoring = false;
let monitoringState = false;
let authToken = null;
let reconnectAttempts = 0;
let reconnectTimeout = null;
let connectionInProgress = false;
let trackingTitleInterval = null;
let trackingTitleResetTimeout = null;
let trackingTitleIsEye = true;
let notificationModalOpen = false;

function setTrackingTitle() {
  document.title = `${trackingTitleIsEye ? "👁️" : "—"} Service Manager`;
}

function startTrackingTitleBlink() {
  if (notificationModalOpen) return;
  if (trackingTitleInterval) clearInterval(trackingTitleInterval);
  if (trackingTitleResetTimeout) clearTimeout(trackingTitleResetTimeout);
  trackingTitleResetTimeout = null;
  trackingTitleIsEye = true;
  setTrackingTitle();
  trackingTitleInterval = setInterval(() => {
    trackingTitleIsEye = false;
    setTrackingTitle();
    if (trackingTitleResetTimeout) clearTimeout(trackingTitleResetTimeout);
    trackingTitleResetTimeout = setTimeout(() => {
      trackingTitleIsEye = true;
      setTrackingTitle();
      trackingTitleResetTimeout = null;
    }, 500);
  }, 120000);
}

function pauseTrackingTitleBlink() {
  if (trackingTitleInterval) {
    clearInterval(trackingTitleInterval);
    trackingTitleInterval = null;
  }
  if (trackingTitleResetTimeout) {
    clearTimeout(trackingTitleResetTimeout);
    trackingTitleResetTimeout = null;
  }
  trackingTitleIsEye = true;
}

function stopTrackingTitleBlink() {
  pauseTrackingTitleBlink();
  document.title = notificationModalOpen
    ? "📣 Service Manager"
    : "Service Manager";
}

// const wsURI = "wss://dev.slicepop.dev";
const wsURI = "wss://hephaestus.slicepop.dev";
function unlockAudio() {
  if (!alertAudio) return;

  alertAudio
    .play()
    .then(() => {
      alertAudio.pause();
      alertAudio.currentTime = 0;
      console.log("Audio unlocked");
      document.removeEventListener("click", unlockAudio);
    })
    .catch((err) => {
      console.warn(err);
    });
}

document.addEventListener("click", unlockAudio);

(async () => {
  try {
    const response = await chrome.runtime.sendMessage({ event: "pageLoad" });
    console.log(response);
    monitoring = response.monitoring;
    monitoringState = monitoring == "true";
    if (monitoringState) startMonitoring();
  } catch (error) {
    console.error("Failed to get monitoring state:", error);
  }
})();
fetch("https://support.wmed.edu/LiveTime/images/incident.jpg", {
  headers: {
    "sec-ch-ua": '"Brave";v="149", "Chromium";v="149", "Not)A;Brand";v="24"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": '"Windows"',
  },
  referrer: "https://support.wmed.edu/LiveTime/WebObjects/LiveTime.woa",
  body: null,
  method: "GET",
  mode: "cors",
});
async function getAuthToken() {
  const response = await fetch(
    `https://support.wmed.edu/LiveTime/services/v1/user/requests/121103/basic`,
    {
      headers: {
        "zsd-source": "LT",
      },
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch websocket auth token: ${response.status}`);
  }
  const data = await response.json();
  if (typeof data.subject !== "string" || !data.subject) {
    throw new Error("LiveTime returned an empty websocket auth token.");
  }
  authToken = data.subject;
  return authToken;
}
function sendNotif(message, index) {
  const lastIndex = message.length - 1;
  if (alertAudio) {
    alertAudio.play().catch((err) => console.warn("Audio play blocked:", err));
  }
  console.log(index, "index");
  notificationModalOpen = true;
  pauseTrackingTitleBlink();
  document.title = "📣 Service Manager";
  Swal.fire({
    color: "#fff",
    title: `A ticket just landed!`,
    icon: "warning",
    iconColor: "#4ddfd4",
    background: "#282a2b",
    text: `Subject - ${message[index].title}`,
    confirmButtonText: "Take me there!",
    confirmButtonColor: "#07ada1",
    showCancelButton: true,
    cancelButtonText: "Close",
    reverseButtons: true,
    theme: "auto",
    padding: "0 0 2.5rem",
  }).then((result) => {
    if (result.isConfirmed) {
      const id = Number(message[index].id);

      if (!Number.isInteger(id)) {
        notificationModalOpen = false;
        if (monitoringState) {
          startTrackingTitleBlink();
        } else {
          document.title = "Service Manager";
        }
        return;
      }

      window.open(
        `https://support.wmed.edu/LiveTime/WebObjects/LiveTime.woa/wa/LookupRequest?sourceId=New&requestId=${id}`,
      );
    }
    const refreshIcon = document.querySelector(
      "#requestfiltercard > div.card-body.pt-0 > zsd-requestfilter > div.main-filter-wrapper > div.tabheader > span.reseticon",
    );
    if (refreshIcon) refreshIcon.click();
    if (index < lastIndex) {
      sendNotif(message, ++index);
    } else {
      notificationModalOpen = false;
      if (monitoringState) {
        startTrackingTitleBlink();
      } else {
        document.title = "Service Manager";
      }
    }
  });
}
function startMonitoring() {
  if (
    monitoringState &&
    (connectionInProgress ||
      reconnectTimeout ||
      websocket?.readyState === WebSocket.OPEN ||
      websocket?.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  monitoringState = true;
  reportConnectionStatus("connecting");
  establishConnection();
  if (!alertAudio) {
    alertAudio = new Audio(chrome.runtime.getURL("fearstofathom.mp3"));
  }
}

function reportConnectionStatus(status) {
  chrome.runtime
    .sendMessage({ event: "connectionStatus", status })
    .catch((error) => {
      console.error("Failed to report websocket connection status:", error);
    });
}

function scheduleReconnect() {
  if (!monitoringState || reconnectTimeout) return;
  const delay = Math.min(1000 * 2 ** reconnectAttempts, 30000);
  reconnectAttempts++;
  console.log(`Reconnecting in ${delay}ms...`);
  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null;
    establishConnection();
  }, delay);
}

async function establishConnection() {
  if (
    !monitoringState ||
    connectionInProgress ||
    websocket?.readyState === WebSocket.OPEN ||
    websocket?.readyState === WebSocket.CONNECTING
  ) {
    return;
  }

  connectionInProgress = true;
  try {
    const token = authToken || (await getAuthToken());
    if (!monitoringState) return;

    const socket = new WebSocket(wsURI);
    websocket = socket;
    socket.onopen = () => {
      if (websocket !== socket || !monitoringState) {
        socket.close(1000, "Monitoring is no longer active");
        return;
      }

      try {
        socket.send(JSON.stringify({ type: "AUTH", token }));
      } catch (error) {
        console.error("Failed to authenticate websocket connection:", error);
        socket.close();
        return;
      }
      reconnectAttempts = 0;
      reportConnectionStatus("connected");
      startTrackingTitleBlink();
    };
    console.log("Establishing websocket connection");
    socket.onmessage = (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch (error) {
        console.error("Received an invalid websocket message:", error);
        return;
      }
      if (message?.type == "status") {
        console.log(message.status);
        return;
      } else if (message?.type == "notification") {
        for (const notif of message.notification) {
          console.log(notif);
        }
        sendNotif(message.notification, 0);
        return;
      }
    };
    socket.onerror = (event) => {
      console.warn("Websocket connection error:", event);
    };
    socket.onclose = (event) => {
      if (websocket !== socket) return;
      websocket = null;
      console.log("Connection closed:", event);
      stopTrackingTitleBlink();
      if (monitoringState) {
        reportConnectionStatus("connecting");
        scheduleReconnect();
      } else {
        reportConnectionStatus("disconnected");
      }
    };
  } catch (error) {
    console.error("Could not establish websocket connection:", error);
    reportConnectionStatus("connecting");
    scheduleReconnect();
  } finally {
    connectionInProgress = false;
  }
}
let websocket = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "startMonitoring") {
    startMonitoring();
  } else if (request.action === "stopMonitoring") {
    monitoringState = false;
    reconnectAttempts = 0;
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout);
      reconnectTimeout = null;
    }
    const socket = websocket;
    websocket = null;
    if (socket) socket.close(1000, "User turned monitoring off");
    reportConnectionStatus("disconnected");
    stopTrackingTitleBlink();
  }
});

window.addEventListener("beforeunload", () => {
  if (!websocket) return;
  try {
    websocket.onclose = function () {};
    // close with code and reason where supported
    websocket.close(1000, "Browser shutting down");
  } catch (e) {
    console.warn("Error closing websocket on unload:", e);
  }
});
