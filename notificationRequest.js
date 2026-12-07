const requestId = new URLSearchParams(window.location.search).get("requestId");
const VISIBILITY_SELECTOR = "div.selection-wrapper.d-flex > div:nth-child(2)";
const STATUS_CHANGE_LABEL = "change the status of this request";
let observer;
let statusBeforePrivateNote = null;

function isPublicNote() {
  return document
    .querySelector(VISIBILITY_SELECTOR)
    ?.classList.contains("visibilitySelection") ?? false;
}

function getStatusChangeCheckbox() {
  return Array.from(document.querySelectorAll('input[type="checkbox"]')).find(
    (input) => {
      const labels = input.labels
        ? Array.from(input.labels)
        : [input.closest("label")].filter(Boolean);
      const labelText = labels
        .map((label) => label.textContent)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      return labelText === STATUS_CHANGE_LABEL;
    },
  );
}

function syncPrivateNoteStatus() {
  const statusCheckbox = getStatusChangeCheckbox();
  if (!statusCheckbox) return;

  if (!isPublicNote()) {
    statusBeforePrivateNote ??= statusCheckbox.checked;
    if (statusCheckbox.checked) statusCheckbox.click();
    return;
  }

  if (statusBeforePrivateNote !== null) {
    if (statusCheckbox.checked !== statusBeforePrivateNote) {
      statusCheckbox.click();
    }
    statusBeforePrivateNote = null;
  }
}

function fetchUserInfo() {
  return fetch("https://support.wmed.edu/LiveTime/services/v1/me", {
    headers: {
      accept: "application/json, text/plain, */*",
      "zsd-source": "LT",
    },
    referrerPolicy: "strict-origin-when-cross-origin",
    method: "GET",
    mode: "cors",
    credentials: "include",
  }).then((response) => {
    if (!response.ok) {
      throw new Error(`Failed fetching user info: ${response.status}`);
    }
    return response.json();
  });
}

async function notifyCustomer() {
  if (!requestId) {
    throw new Error("Cannot notify without a request ID.");
  }

  if (!isPublicNote()) return;

  let clientId = sessionStorage.getItem("clientId");
  let clientEmail = sessionStorage.getItem("clientEmail");
  if (!clientId || !clientEmail) {
    const userInfo = await fetchUserInfo();
    if (!userInfo.clientId || !userInfo.email) {
      throw new Error(
        "Service Desk returned incomplete technician information.",
      );
    }
    clientId = userInfo.clientId;
    clientEmail = userInfo.email;
    sessionStorage.setItem("clientId", clientId);
    sessionStorage.setItem("clientEmail", clientEmail);
  }

  const basicResponse = await fetch(
    `https://support.wmed.edu/LiveTime/services/v1/user/requests/${requestId}/basic`,
    {
      headers: {
        accept: "application/json, text/plain, */*",
        "zsd-source": "LT",
      },
    },
  );
  if (!basicResponse.ok) {
    throw new Error(`Failed fetching request details: ${basicResponse.status}`);
  }
  const ticket = await basicResponse.json();

  const response = await fetch(
    "https://hephaestus.slicepop.dev/api/notifyUser",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientID: clientId,
        techEmail: clientEmail,
        requestID: requestId,
        subject: ticket.subject,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to notify customer: ${response.status}`);
  }
}

function addNotificationOption() {
  if (!requestId) return;

  syncPrivateNoteStatus();

  const groupOptions = document.querySelector(
    "div.col-xl-4.col-lg-4.col-md-12.col-sm-12.col-12.group-options-wrapper",
  );
  if (!groupOptions) return;

  let notificationInput = document.querySelector("#teamsMessage");
  if (!notificationInput) {
    const container = document.createElement("div");
    container.id = "TeamsMessageDiv";
    container.className = "form-check fom-check-style pt-1";
    container.setAttribute("_ngcontent-ng-c535380690", "");
    notificationInput = document.createElement("input");
    notificationInput.type = "checkbox";
    notificationInput.id = "teamsMessage";
    notificationInput.className = "form-check-input";
    notificationInput.checked = true;

    const label = document.createElement("label");
    label.htmlFor = "teamsMessage";
    label.setAttribute("_ngcontent-ng-c535380690", "");

    label.textContent = "Notify Customer via Teams Message";
    container.append(notificationInput, label);
    groupOptions.append(container);
  }

  const notificationContainer = document.querySelector("#TeamsMessageDiv");
  if (notificationContainer) {
    notificationContainer.hidden = !isPublicNote();
  }

  const addNoteButton = document.querySelector("#createquickrequest");
  if (!addNoteButton || addNoteButton.dataset.teamsNotificationBound) return;

  addNoteButton.dataset.teamsNotificationBound = "true";
  addNoteButton.addEventListener("click", () => {
    if (!document.querySelector("#teamsMessage")?.checked) return;
    notifyCustomer().catch((error) => {
      console.error("Failed to send Teams notification:", error);
    });
  });
}

function observeRequestForm() {
  addNotificationOption();
  observer ??= new MutationObserver((mutations) => {
    if (
      mutations.some(
        (mutation) =>
          mutation.type === "childList" ||
          (mutation.type === "attributes" &&
            mutation.target.matches(VISIBILITY_SELECTOR)),
      )
    ) {
      addNotificationOption();
    }
  });
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
    childList: true,
    subtree: true,
  });
}

observeRequestForm();
