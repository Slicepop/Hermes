# Chrome Web Store Submission Checklist

## 1. Current code readiness

### Confirm before packaging

- [x] Publishing is authorized by WMed and the Hephaestus service owner.
- [x] The package is intended for the WMed/authorized organization audience.
- [ ] Replace or remove the fixed LiveTime request ID `121103` in `ticketMonitor.js` if it is test or environment-specific data. It is currently used to retrieve `data.subject`, which is then sent as the WebSocket auth token.
- [ ] Verify the Hephaestus API and WebSocket endpoints in the production environment and confirm their privacy and retention practices.
- [ ] Verify that every technician and customer notification is expected and has authorization under WMed policy.
- [ ] Remove or minimize console logging of notification payloads and ticket data before production release.
- [ ] Test package behavior in a clean Chrome profile.
- [ ] Test private-note behavior, public-note behavior, opt-out checkbox behavior, reconnect behavior, and tab close/navigation behavior.
- [ ] Confirm the LiveTime login/session remains intact for all API requests.
- [ ] Confirm the MP3 audio asset is licensed for distribution.
- [ ] Confirm redistribution rights for the bundled SweetAlert2 library and retain its license notice if required by the upstream license.
- [ ] Add a public support URL and a privacy policy URL to the store listing.

### Manifest review

- [ ] Manifest is at the package root.
- [ ] Manifest version is valid and increases on every update.
- [ ] Manifest description is 132 characters or fewer.
- [ ] Store icon is exactly 128x128 px. `images/icon128.png` is available, but the manifest currently uses `Hermeslogo2.png`.
- [ ] Manifest icons cover 16, 48, and 128 px sizes where practical.
- [ ] Host permissions include only required hosts.
- [ ] The remote code declaration is **No**; do not add remotely hosted JavaScript. The included SweetAlert2 and MP3 are packaged locally.

## 2. Required dashboard fields

### Single purpose

Use:

> Monitor the authorized WMed LiveTime service-request queue and show incoming ticket alerts; optionally send an opt-in Microsoft Teams notification for a public LiveTime request.

Keep the listing focused on this single purpose. Do not describe unrelated browsing or general automation.

### Permission justifications

**Storage**

> Saves whether queue monitoring is enabled and identifies the browser tab currently monitored so the extension state and toolbar indicator persist.

**Host permission: `https://support.wmed.edu/*`**

> Required to run the queue and notification content scripts on authorized WMed LiveTime pages and to use LiveTime APIs for ticket subjects, queue alerts, technician information, and ticket navigation.

**Host permission: `https://hephaestus.slicepop.dev/*`**

> Required to send the opt-in customer Teams notification and maintain the queue notification WebSocket connection.

If Chrome does not list the host permissions in the package's permission justification UI, provide equivalent explanations in the review notes and avoid over-claiming.

### Data usage disclosures

Select only the categories supported by the final review:

- **Website content:** LiveTime request subjects and ticket-related data.
- **Personal communications:** LiveTime technician email used for notification payloads.
- **User activity:** the active/monitored LiveTime tab state, not unrelated browsing activity.

The Chrome dashboard may use category labels that differ from these names. Use the LiveTime and notification data sent by the code as the source of truth and do not certify collections that the code does not perform.

Certify:

- [ ] I disclose the collection and use of user data in the policy.
- [ ] My use of user data complies with Chrome Web Store User Data Policy, including Limited Use.
- [ ] The extension does not use or transfer collected data for personalized advertising.
- [ ] The extension does not use or transfer collected data for credit, lending, or unrelated purposes.
- [ ] The extension only shares data for the disclosed feature, legal compliance, or security purposes.

The affirmative Limited Use statement is included in `PRIVACY.md` and `privacy-policy.html`.

## 3. Store listing

### Manifest/listing copy

**Short description (draft)**

> Monitor the LiveTime service queue and notify customers in Teams.

**Detailed description (draft)**

> Hermes gives authorized WMed Service Desk staff live alerting for incoming LiveTime service requests. It can highlight new tickets, display the ticket subject and ID, open the associated ticket, and offer an opt-in Teams notification for public request updates.
>
> Hermes requires access to authorized WMed LiveTime pages and the WMed Hermes notification service. Monitoring is controlled from the extension toolbar.

**Category**

> Productivity, or the nearest official category available for internal workplace tools.

**Language**

> English (United States)

### Required assets

- [ ] 128x128 px store icon.
- [ ] At least one 1280x800 or 640x400 px screenshot.
- [ ] Recommended 440x280 px small promo tile.
- [ ] Recommended 1400x560 px marquee promo tile.
- [ ] Optional short YouTube product demo.
- [ ] Do not include private ticket IDs, customer names, emails, ticket subjects, or credentials in screenshots or promo copy.

### Links

- [ ] Privacy policy URL: public HTTPS page.
- [ ] Homepage/support URL: `https://support.wmed.edu/` or an authorized internal/public support page.
- [ ] Official URL, if the publisher owns and verifies the organization domain.
- [ ] Support email or support hub for rejected submissions and user reports.

## 4. Privacy and security review

- [ ] Publish `privacy-policy.html` on a public HTTPS host.
- [ ] Ensure the store privacy URL, dashboard disclosures, and code behavior remain identical.
- [ ] Verify the Hephaestus API owner has data-processing terms, access controls, retention, and incident procedures.
- [ ] Review whether the Hephaestus API needs to receive the technician email.
- [ ] If the extension is used across WMed departments, confirm distribution is limited to the intended organizational audience.
- [ ] Confirm customer notification consent or WMed policy requirements are satisfied.
- [ ] Confirm no analytics, advertising, telemetry, or hidden third-party tracking is added.

## 5. Package

Create a release ZIP containing only extension runtime files, with `manifest.json` and all referenced files directly in the archive root. Do not include the privacy or submission Markdown/HTML files, source-control files, or the containing project folder.

Use PowerShell from the project folder:

```powershell
$releaseFiles = @(
  'manifest.json',
  'background.js',
  'ticketMonitor.js',
  'ticketMonitor.css',
  'notificationRequest.js',
  'sweetalert2.all.min.js',
  'fearstofathom.mp3',
  'Hermeslogo2.png',
  'Hermeslogo2-on-strong-glow-navy.png',
  'images'
)
Compress-Archive -Path $releaseFiles -DestinationPath .\Hermes-store.zip -Force
```

Then inspect or load the ZIP/unpacked directory in Chrome:

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Choose Load unpacked.
4. Test as an authorized user.

Before upload, remove local-only development artifacts and verify the archive does not contain source maps, secrets, credentials, `.git` files, or environment files.
