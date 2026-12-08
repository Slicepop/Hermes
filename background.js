const SERVICE_MANAGER_URL =
  "https://support.wmed.edu/LiveTime/WebObjects/LiveTime.woa";
const TICKET_ALERT_ICON = "Hermeslogo2-on-strong-glow-yellow.png";

function canMonitorTab(tab) {
  return (
    tab.url?.startsWith("https://support.wmed.edu/LiveTime/WebObjects/") &&
    !tab.url.includes("/wa/LookupRequest?")
  );
}

async function updateActionIndicator(isMonitoring, connectionStatus) {
  const isConnected = isMonitoring && connectionStatus === "connected";
  const { ticketAlert } = await chrome.storage.session.get("ticketAlert");
  await chrome.action.setIcon({
    path: ticketAlert
      ? TICKET_ALERT_ICON
      : isConnected
        ? "Hermeslogo2-on-strong-glow-navy.png"
        : "Hermeslogo2.png",
  });
  await chrome.action.setTitle({
    title: !isMonitoring
      ? "Hermes queue monitoring is off"
      : isConnected
        ? "Hermes queue monitoring is on and connected"
        : "Hermes queue monitoring is on but connecting to the notification service",
  });
}

async function openQueueAndStartMonitoring() {
  const tab = await chrome.tabs.create({ url: "about:blank", active: true });
  if (typeof tab.id !== "number") {
    throw new Error("Could not create a tab for the Service Manager queue.");
  }

  await chrome.storage.local.set({
    monitoring: "true",
    tabId: tab.id,
  });
  await chrome.storage.session.set({
    connectionStatus: "connecting",
    ticketAlert: false,
  });
  await updateActionIndicator(true, "connecting");

  try {
    await chrome.tabs.update(tab.id, { url: SERVICE_MANAGER_URL });
  } catch (error) {
    await chrome.storage.local.set({ monitoring: "false" });
    await chrome.storage.session.set({ connectionStatus: "disconnected" });
    await updateActionIndicator(false, "disconnected");
    try {
      await chrome.tabs.remove(tab.id);
    } catch (removeError) {
      console.warn(
        "Could not close the unused Service Manager tab:",
        removeError,
      );
    }
    throw new Error("Could not open the Service Manager queue tab.", {
      cause: error,
    });
  }
}

async function toggleMonitoring(tab) {
  if (typeof tab.id !== "number") {
    throw new Error("No active browser tab was found.");
  }

  const { monitoring, tabId } = await chrome.storage.local.get([
    "monitoring",
    "tabId",
  ]);
  const isMonitoringCurrentTab = monitoring === "true" && tabId === tab.id;

  if (monitoring === "true" && typeof tabId === "number" && tabId !== tab.id) {
    try {
      const trackedTab = await chrome.tabs.get(tabId);
      await chrome.tabs.update(trackedTab.id, { active: true });
      await chrome.windows.update(trackedTab.windowId, { focused: true });
      return;
    } catch (error) {
      console.warn("Could not focus the tab currently being monitored:", error);
    }
  }

  if (monitoring !== "true" && !canMonitorTab(tab)) {
    await openQueueAndStartMonitoring();
    return;
  }

  if (!isMonitoringCurrentTab && !canMonitorTab(tab)) {
    await chrome.action.setTitle({
      title: "Open the Service Manager queue page to toggle ticket monitoring",
    });
    return;
  }

  if (monitoring === "true" && typeof tabId === "number" && tabId !== tab.id) {
    try {
      await chrome.tabs.sendMessage(tabId, { action: "stopMonitoring" });
    } catch (error) {
      console.warn("Could not stop monitoring in the previous tab:", error);
    }
  }

  const nextMonitoring = !isMonitoringCurrentTab;
  await chrome.storage.local.set({
    monitoring: String(nextMonitoring),
    tabId: tab.id,
  });
  const connectionStatus = nextMonitoring ? "connecting" : "disconnected";
  await chrome.storage.session.set({ connectionStatus, ticketAlert: false });
  await updateActionIndicator(nextMonitoring, connectionStatus);

  try {
    await chrome.tabs.sendMessage(tab.id, {
      action: nextMonitoring ? "startMonitoring" : "stopMonitoring",
    });
  } catch (error) {
    if (nextMonitoring) {
      await chrome.storage.local.set({ monitoring: "false" });
    }
    await chrome.storage.session.set({ connectionStatus: "disconnected" });
    await updateActionIndicator(false, "disconnected");
    throw new Error(
      `Unable to ${nextMonitoring ? "start" : "stop"} monitoring in the active tab: ${error.message}`,
      { cause: error },
    );
  }
}

chrome.action.onClicked.addListener((tab) => {
  toggleMonitoring(tab).catch((error) => {
    console.error("Failed to toggle ticket monitoring:", error);
  });
});

chrome.storage.local
  .get("monitoring")
  .then(async ({ monitoring }) => {
    const { connectionStatus } = await chrome.storage.session.get(
      "connectionStatus",
    );
    await updateActionIndicator(monitoring === "true", connectionStatus);
  })
  .catch((error) => {
    console.error("Failed to load ticket monitoring state:", error);
  });

chrome.tabs.onUpdated.addListener((updatedTabId, changeInfo) => {
  if (
    typeof changeInfo.url !== "string" ||
    canMonitorTab({ url: changeInfo.url })
  ) {
    return;
  }

  chrome.storage.local
    .get(["monitoring", "tabId"])
    .then(({ monitoring, tabId }) => {
      if (monitoring !== "true" || tabId !== updatedTabId) return;

      return Promise.all([
        chrome.storage.local.set({ monitoring: "false" }),
        chrome.storage.session.set({
          connectionStatus: "disconnected",
          ticketAlert: false,
        }),
      ]).then(() => updateActionIndicator(false, "disconnected"));
    })
    .catch((error) => {
      console.error(
        "Failed to stop monitoring after the tracked tab navigated away:",
        error,
      );
    });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.event === "connectionStatus") {
    chrome.storage.local
      .get(["monitoring", "tabId"])
      .then(async ({ monitoring, tabId }) => {
        if (monitoring !== "true" || sender.tab?.id !== tabId) {
          sendResponse({ accepted: false });
          return;
        }
        const validStatuses = ["connected", "connecting", "disconnected"];
        if (!validStatuses.includes(request.status)) {
          throw new Error(`Invalid websocket status: ${request.status}`);
        }
        await chrome.storage.session.set({ connectionStatus: request.status });
        await updateActionIndicator(true, request.status);
        sendResponse({ accepted: true });
      })
      .catch((error) => {
        console.error("Failed to update websocket connection status:", error);
        sendResponse({ accepted: false });
      });
    return true;
  }

  if (request.event === "ticketAlert") {
    chrome.storage.local
      .get(["monitoring", "tabId"])
      .then(async ({ monitoring, tabId }) => {
        if (
          typeof request.active !== "boolean" ||
          monitoring !== "true" ||
          sender.tab?.id !== tabId
        ) {
          sendResponse({ accepted: false });
          return;
        }
        await chrome.storage.session.set({ ticketAlert: request.active });
        const { connectionStatus } = await chrome.storage.session.get(
          "connectionStatus",
        );
        await updateActionIndicator(true, connectionStatus);
        sendResponse({ accepted: true });
      })
      .catch((error) => {
        console.error("Failed to update the ticket alert indicator:", error);
        sendResponse({ accepted: false });
      });
    return true;
  }

  if (request.event === "pageLoad") {
    chrome.storage.local.get(["monitoring", "tabId"], (result) => {
      const { monitoring, tabId } = result;
      const isMonitoredTab = sender.tab && sender.tab.id === tabId;

      sendResponse({
        monitoring: isMonitoredTab ? monitoring : "false",
        tabId,
      });
    });

    return true;
  }
});

chrome.tabs.onRemoved.addListener((closedTabId) => {
  chrome.storage.local.get(["monitoring", "tabId"], (result) => {
    const { monitoring, tabId } = result;

    if (monitoring === "true" && tabId === closedTabId) {
      Promise.all([
        chrome.storage.local.set({ monitoring: "false" }),
        chrome.storage.session.set({
          connectionStatus: "disconnected",
          ticketAlert: false,
        }),
      ])
        .then(() => updateActionIndicator(false, "disconnected"))
        .catch((error) => {
          console.error("Failed to clear monitoring for a closed tab:", error);
        });
    }
  });
});
