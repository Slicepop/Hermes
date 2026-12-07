# Hermes Privacy Policy

**Effective date:** November 24, 2026  
**Last updated:** November 24, 2026

Hermes ("the extension") is an internal browser extension for monitoring LiveTime service requests and optionally notifying customers through Microsoft Teams. It is designed for authorized users of the Western Michigan University Homer Stryker M.D. School of Medicine ("WMed") Service Desk.

## Information the extension handles

When you use Hermes, it may handle the following information:

- **LiveTime account and session information:** the LiveTime account information and authenticated browser session used to make requests to `support.wmed.edu`.
- **Service request data:** request IDs, request subjects, ticket titles, and ticket status or visibility information displayed or accessed in LiveTime.
- **Technician information:** a LiveTime client ID and email address used to identify the technician making a notification.
- **Monitoring state:** whether monitoring is enabled and the ID of the browser tab being monitored.
- **Temporary session data:** the technician client ID and email may be stored in browser `sessionStorage` for the duration of the LiveTime browser session.

Hermes stores only the monitoring state and monitored tab ID with `chrome.storage.local`. It does not use local cookies, browser history, or account data outside the LiveTime websites where the extension is active.

## How information is used

Hermes uses this information only to:

- monitor the LiveTime queue;
- display alerts for incoming service requests;
- open the associated LiveTime ticket;
- determine whether a note is public or private;
- send an optional customer Teams notification when the user enables that option;
- maintain and restore the queue-monitoring state.

The ticket subject, request ID, technician client ID, and technician email are sent to the Hephaestus notification service at `hephaestus.slicepop.dev` only when a LiveTime user chooses to send a customer notification.

## Information sharing

Hermes does not sell user data or use it for advertising. Hermes sends the data described above only to the services required to provide its features:

- **WMed LiveTime:** `support.wmed.edu`
- **Hermes notification service:** `hephaestus.slicepop.dev`

No browser browsing history or unrelated website content is collected. Personal data is not shared with advertisers, data brokers, or information resellers.

## Storage and retention

- Monitoring state and tab ID are retained in Chrome local extension storage until changed or the browser profile data is cleared.
- Technician client ID and email are retained in LiveTime page session storage until the session ends or browser session data is cleared.
- Hermes does not maintain a separate extension database for request or user information.
- Service data may continue to be retained by WMed LiveTime and the Hephaestus notification service according to their applicable operational retention practices.

## Security

Hermes uses HTTPS for its network connections and relies on the authenticated LiveTime browser session for access to LiveTime information. No system can guarantee complete security, but the extension does not intentionally collect passwords or payment information.

## Permissions

Hermes requests:

- **Storage:** saves whether ticket monitoring is enabled and identifies the tab being monitored.
- **Host access to LiveTime:** reads and interacts with authorized LiveTime pages and APIs.
- **Host access to the Hephaestus service:** sends an opted-in Teams notification request.

## Children and sensitive information

Hermes is an internal workplace tool and is not directed to children. Users must not enter information into alerts or notifications that is unnecessary for their service-desk work.

## Updates

This policy may be updated when the extension's features or data practices change. The effective date above will be revised, and the latest policy will be made available at the public URL supplied in the Chrome Web Store listing.

## Contact

For privacy questions or data requests, contact the WMed Service Desk or the organization that operates the Hermes extension through the support channels published in the Chrome Web Store listing:

**Support:** https://support.wmed.edu/

## Chrome Limited Use

Use of information received through Google or Chrome APIs is limited to providing or improving the extension's stated user-facing features. Hermes does not use such information for personalized advertising, does not transfer it to advertising platforms or data brokers, and does not use it for credit, lending, or unrelated purposes. Information is transferred or used only as necessary for the extension's features, for legal compliance, or for security purposes.
