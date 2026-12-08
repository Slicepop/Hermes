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
let activeTicketNotificationBatches = 0;
const ALERT_SOUND_DATABASE = "hermesNotificationSettings";
const ALERT_SOUND_STORE = "settings";
const ALERT_SOUND_KEY = "customAlertSound";
const DEFAULT_ALERT_SOUND = "fearstofathom.mp3";

function openAlertSoundDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(ALERT_SOUND_DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(ALERT_SOUND_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getCustomAlertSound() {
  const database = await openAlertSoundDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ALERT_SOUND_STORE, "readonly");
    const request = transaction
      .objectStore(ALERT_SOUND_STORE)
      .get(ALERT_SOUND_KEY);
    request.onsuccess = () => {
      const sound = request.result;
      resolve(sound?.name?.toLowerCase().endsWith(".mp3") ? sound : null);
    };
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

async function saveCustomAlertSound(sound) {
  const database = await openAlertSoundDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ALERT_SOUND_STORE, "readwrite");
    transaction.objectStore(ALERT_SOUND_STORE).put(sound, ALERT_SOUND_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

async function clearCustomAlertSound() {
  const database = await openAlertSoundDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ALERT_SOUND_STORE, "readwrite");
    transaction.objectStore(ALERT_SOUND_STORE).delete(ALERT_SOUND_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

let customAlertSoundUrl = null;

function setAlertSound(sound) {
  if (!alertAudio) {
    alertAudio = new Audio(chrome.runtime.getURL(DEFAULT_ALERT_SOUND));
  }
  if (customAlertSoundUrl) URL.revokeObjectURL(customAlertSoundUrl);
  customAlertSoundUrl = sound ? URL.createObjectURL(sound) : null;
  alertAudio.src =
    customAlertSoundUrl || chrome.runtime.getURL(DEFAULT_ALERT_SOUND);
  alertAudio.load();
}

async function loadAlertSound() {
  try {
    setAlertSound(await getCustomAlertSound());
  } catch (error) {
    console.error("Could not load the saved notification sound:", error);
    setAlertSound(null);
  }
}

async function openAlertSoundSettings() {
  let savedSound;
  try {
    savedSound = await getCustomAlertSound();
  } catch (error) {
    console.error("Could not read the saved notification sound:", error);
    await Swal.fire({
      icon: "error",
      title: "Could not load sound settings",
      text: "Please reload the support page and try again.",
    });
    return;
  }

  let previewUrl = null;
  const result = await Swal.fire({
    color: "#fff",
    title: "Notification sound",
    background: "#282a2b",
    confirmButtonColor: "#07ada1",
    cancelButtonColor: "#4b5052",
    denyButtonColor: "#4b5052",
    reverseButtons: true,
    theme: "auto",
    padding: "0 0 2.5rem",
    html: `
      <p>${savedSound ? "A custom MP3 sound is currently selected." : "The default Hermes sound is currently selected."}</p>
      <label for="hermesAlertSoundFile">Choose an MP3 audio file</label>
      <input id="hermesAlertSoundFile" type="file" accept=".mp3,audio/mpeg" class="swal2-file">
      <audio id="hermesAlertSoundPreview" controls></audio>
    `,
    showCancelButton: true,
    showDenyButton: Boolean(savedSound),
    confirmButtonText: "Save sound",
    denyButtonText: "Use default",
    cancelButtonText: "Cancel",
    focusConfirm: false,
    didOpen: () => {
      const preview = document.querySelector("#hermesAlertSoundPreview");
      const description = document.querySelector(".swal2-html-container p");
      const label = document.querySelector(
        'label[for="hermesAlertSoundFile"]',
      );
      const fileInput = document.querySelector("#hermesAlertSoundFile");
      description.style.color = "#d6d6d6";
      description.style.margin = "0 0 1rem";
      label.style.color = "#fff";
      label.style.display = "block";
      label.style.fontWeight = "600";
      label.style.textAlign = "left";
      fileInput.style.backgroundColor = "#343839";
      fileInput.style.border = "1px solid #4ddfd4";
      fileInput.style.borderRadius = "6px";
      fileInput.style.color = "#fff";
      fileInput.style.marginTop = "0.5rem";
      fileInput.style.padding = "0.5rem";
      fileInput.style.width = "100%";
      preview.style.borderRadius = "8px";
      preview.style.marginTop = "1rem";
      preview.style.width = "100%";
      if (savedSound) {
        previewUrl = URL.createObjectURL(savedSound);
        preview.src = previewUrl;
      }

      document
        .querySelector("#hermesAlertSoundFile")
        .addEventListener("change", (event) => {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          previewUrl = null;
          const file = event.target.files?.[0];
          if (file) {
            previewUrl = URL.createObjectURL(file);
            preview.src = previewUrl;
          } else {
            preview.removeAttribute("src");
          }
        });
    },
    willClose: () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    preConfirm: async () => {
      const file = document.querySelector("#hermesAlertSoundFile").files?.[0];
      if (!file || !file.name.toLowerCase().endsWith(".mp3")) {
        Swal.showValidationMessage("Choose a valid MP3 file to save.");
        return false;
      }
      if (file.size === 0) {
        Swal.showValidationMessage("The selected MP3 file is empty.");
        return false;
      }
      try {
        await saveCustomAlertSound(file);
        setAlertSound(file);
        return true;
      } catch (error) {
        console.error("Could not save the selected notification sound:", error);
        Swal.showValidationMessage(
          "The sound could not be saved. Check available browser storage and try again.",
        );
        return false;
      }
    },
  });

  if (result.isDenied) {
    try {
      await clearCustomAlertSound();
      setAlertSound(null);
    } catch (error) {
      console.error("Could not clear the saved notification sound:", error);
      await Swal.fire({
        icon: "error",
        title: "Could not reset the sound",
        text: "Please try again.",
      });
    }
  }
}

document.addEventListener(
  "click",
  (event) => {
    const button = document.querySelector("#openalertDisplay1002356");
    if (!(event.target instanceof Node) || !button?.contains(event.target)) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    openAlertSoundSettings().catch((error) => {
      console.error("Could not open notification sound settings:", error);
    });
  },
  true,
);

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

function reportTicketAlert(active) {
  chrome.runtime
    .sendMessage({ event: "ticketAlert", active })
    .catch((error) => {
      console.error("Failed to update the ticket alert indicator:", error);
    });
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
function sendNotif(message, index, onDismissed) {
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
        console.warn("Received a ticket notification with an invalid ID.");
      } else {
        window.open(
          `https://support.wmed.edu/LiveTime/WebObjects/LiveTime.woa/wa/LookupRequest?sourceId=New&requestId=${id}`,
        );
      }
    }
    const refreshIcon = document.querySelector(
      "#requestfiltercard > div.card-body.pt-0 > zsd-requestfilter > div.main-filter-wrapper > div.tabheader > span.reseticon",
    );
    if (refreshIcon) refreshIcon.click();
    if (index < lastIndex) {
      sendNotif(message, index + 1, onDismissed);
    } else {
      notificationModalOpen = false;
      if (monitoringState) {
        startTrackingTitleBlink();
      } else {
        document.title = "Service Manager";
      }
      onDismissed();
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
  setAlertSound(null);
  establishConnection(loadAlertSound());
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

async function establishConnection(alertSoundReady = Promise.resolve()) {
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
    await alertSoundReady;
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
        if (
          !Array.isArray(message.notification) ||
          !message.notification.length
        ) {
          console.error("Received a ticket notification without any tickets.");
          return;
        }
        for (const notif of message.notification) {
          console.log(notif);
        }
        activeTicketNotificationBatches++;
        reportTicketAlert(true);
        sendNotif(message.notification, 0, () => {
          activeTicketNotificationBatches--;
          if (activeTicketNotificationBatches === 0) {
            reportTicketAlert(false);
          }
        });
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
  reportTicketAlert(false);
  if (!websocket) return;
  try {
    websocket.onclose = function () {};
    // close with code and reason where supported
    websocket.close(1000, "Browser shutting down");
  } catch (e) {
    console.warn("Error closing websocket on unload:", e);
  }
});
