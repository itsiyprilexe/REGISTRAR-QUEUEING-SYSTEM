# Registrar Queueing System

Three separate local web servers share one queue:

- Student kiosk: http://localhost:5180/
- Public display: http://localhost:5181/
- Staff dashboard: http://localhost:5182/

## Setup

1. Install Node.js 20 or newer.
2. Open a terminal in this project folder and run `npm install`.
3. Run `npm run dev`. Leave that terminal open while using the apps.
4. Open the three addresses above in separate browser tabs or windows.
5. Create a ticket in the student app, then print it or choose to continue without printing. Staff cannot call it until the student completes that step. Each staff member opens the staff dashboard in their own tab or browser and selects their counter before calling and completing the next ticket. Each counter can serve a different visitor at the same time. The display updates automatically.

A single Node process starts the three Vite servers and stores the shared queue in `queue-data.json`. Changes appear in the other apps within about one second. The queue file persists after restarting the server. The previous browser-local queue is not automatically imported.

Run `npm run build` to build the frontend pages. The `dist` files alone do not provide the shared queue service; use `npm run dev` to run this local prototype.

By default, the servers listen only on this computer. The staff dashboard has no authentication and is intended for a local prototype. Wait times assume six staffed counters and approximately five minutes per transaction; they are estimates.

## Project files

- `index.html`, `display.html`, `staff.html` — page entry points.
- `src/kiosk.js`, `src/display.js`, `src/staff.js` — the three interfaces.
- `src/store.js` — shared queue client.
- `server.js` — three local servers and shared queue persistence.
- `src/style.css` — interface styling.

## Using other computers on a local network

By default, the system listens only on the host computer. To let staff on a trusted local network connect, stop the server and run in PowerShell:

```powershell
$env:QUEUE_HOST = '0.0.0.0'
npm run dev
```

Find the host computer's local IPv4 address with `ipconfig`. Staff can open `http://HOST_IP:5182/`, the kiosk uses port 5180, and the public display uses port 5181. Replace `HOST_IP` with that address. The host computer must remain on and firewall settings must permit these ports. Each staff member selects their own counter; selecting the same counter on two computers does not reserve it for either person.

The staff dashboard and queue API do not have user accounts or access controls. Only enable network access on a trusted network. HTTP traffic on the network is not encrypted.

Browsers cannot tell this app whether a physical printer succeeded or the print dialog was cancelled. The ticket enters the queue when the print dialog closes, even if printing was cancelled or failed, or when the student chooses to continue without printing.

Served tickets are removed from the active queue. From this version onward, served and absent outcomes are saved as daily transaction records in queue-data.json, and staff can select a report date and download a PDF from the dashboard. Records deleted before reporting was added cannot be recovered. Ticket numbering starts at REQ-001 each day, based on the server computer’s local date. Unserved tickets remain in the queue overnight; issued dates are printed on tickets to distinguish numbers that repeat on different days. Previously served tickets are removed when the server starts.

Visitors marked absent must get a new ticket at the kiosk; their missed number is not returned to the waiting line.

## Student information

Before selecting a service, students enter their student number and email address. These details are saved with active tickets and new completed or absent daily records, and are visible in the staff dashboard and its PDF report. They are excluded from the kiosk and public display queue responses. Older records cannot recover information that was not saved. The local data file contains personal information and needs restricted access and backups appropriate to the institution. The staff service currently has no login or access controls, so use it only on a trusted network until authentication and security protections are added.

The server allows only one active ticket per student number. A student may request another after the existing ticket is served or marked absent. Older tickets without a saved student number cannot be matched automatically.

The kiosk issues at most 250 tickets from midnight to before noon and another 250 from noon to midnight, using the server computer's local time. Ticket numbers remain sequential throughout the day, up to REQ-500; unused morning places do not carry into the afternoon. The daily sequence and limits reset on the next local day. A ticket counts when its number is issued, whether or not it is printed or later marked absent. Older cleared tickets that cannot be assigned to a session count conservatively against the current session during migration.

Students should watch the public display for their queue number.

### Email notifications using Gmail

The Windows queue server can send email updates through a Gmail sending account. Enable two-step verification for the account and create an app password in the Google account settings, if the account permits it. Never share the app password in chat or add it to project files.

Stop the queue server and start the guided setup in PowerShell. It asks for the Gmail address and app password locally, verifies sign-in without sending an email, and starts the server only if verification succeeds:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-with-gmail.ps1
```

After successful setup, the app password is stored encrypted by Windows for the same Windows user on the same computer in `.gmail-credentials.xml`. The file is excluded from Git. Future starts can use `npm run dev` without re-entering the credentials. Saved settings take precedence over any older settings in the terminal. Run the guided setup again to replace the account or app password. Deleting `.gmail-credentials.xml` removes the saved settings. Anyone with access to that Windows account can potentially use these credentials.

The server queues email when a ticket starts waiting, reaches five, four, three, two or one person ahead in the waiting line, is called or recalled, or is marked served or absent. Each reminder includes the queue numbers still waiting ahead and is recorded once per position per ticket. Visitors already called to a counter are not counted as waiting ahead. Configuration does not prove the account can send or that a message was delivered. Errors appear in the server terminal. Messages are best effort, are not saved for retry after a restart, and have no delivery receipts. Always keep the public display in use and test with the actual account before relying on notifications.

## Daily reports

When staff mark a visitor served or absent, the server saves the ticket number, transaction, counter, issue date, timestamps, outcome and server-local report date. The staff dashboard shows the selected day and downloads its records as a PDF. The saved queue-data.json file contains both active tickets and report history; back it up. Reports include records created after this feature was added.

The public display attempts to enable spoken queue numbers and counters automatically when staff call or recall a number. For displays on another computer, browsers may block automatic speech until the display receives a user interaction. A browser with speech synthesis and an English voice is required. The display prefers a recognized male English voice; when unavailable it uses the available voice at a lower pitch. Browser audio policies may require this interaction again after a page reload.

## Automatic voice on the host computer

On Windows, when an installed speech voice is available and the public display is opened on the same computer using localhost, calls and recalls are spoken through that computer’s default speakers by the server. This avoids browser autoplay restrictions. The server prefers an installed male English voice; if none is available it lowers the pitch of the default voice where supported. Restart the server after installing a voice. For a display opened on a different computer, speech runs in that display’s browser and remains subject to browser autoplay restrictions. Set QUEUE_HOST_VOICE=0 before starting the server to use browser speech instead.

If a visitor does not arrive, staff can use Recall queue number to repeat the same call. When another ticket is waiting, Call next asks for confirmation before marking the current visitor absent and moving to the next number. Tickets remain uncallable until the student completes the ticket step.
