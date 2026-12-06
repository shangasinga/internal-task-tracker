# Repository review — part 3: frontend features and UX

Static code review of `src/features`, `src/components`, `src/layout`, December 2026. Not tested in a browser.

## Well built
- **Request list:** status, priority, month and view filters; 25 per page with a total; skeleton while loading; empty state with "Clear filters"; CSV export; search kept in the URL (`?q=`), so notification links open the right request.
- **Side panel instead of page changes:** overview, workflow, notes, messages and activity tabs; Escape and overlay close it; one error boundary per panel so a broken request cannot take down the list.
- **Workflow guard rails:** a reason is required for On Hold, Deferred, Solved and reopening; Solved requires implementation documentation; bulk actions exclude Solved for the same reason.
- **Bulk actions:** assign, status and category on a selection, with a per-request result (updated / skipped / failed).
- **My Work:** counts for my requests, overdue and paused; urgency groups (overdue, this week, later, paused, solved).
- **Requester status page:** private link copied from the panel; separate states for loading, invalid link and temporary error.
- **Similar solved requests** in the panel, with links to the documentation that solved them.
- **Accessibility basics:** labelled search and checkboxes, `aria-pressed` on filter buttons, `role="alert"` on errors, `role="dialog"` on the panel.
- **Layout:** desktop sidebar, mobile drawer and bottom navigation, ⌘K search, idle-session timeout, account-disabled page.
- **User management:** invite, role change, deactivate with a reason and confirmation, revoke invite, audit log.

## Can break or mislead
| # | Sev | Issue | Where |
|---|---|---|---|
| 1 | High | **Saving the workflow resets the SLA.** Every save on a Scoping/WIP request sets `slaDueAt = now + days`. Changing only the priority makes an overdue request on time again, and overdue reports become unreliable. Paused time is not taken into account. | `src/utils/requestUtils.js` `slaFieldsFromDays`, `src/lib/taskService.js` |
| 2 | High | **Solved and closed requests show "Overdue".** The list and detail compare status to `'Done'`, but status now displays as `'Solved'`. On Hold and Deferred also show Overdue though their clock is paused. | `requestsList.jsx:384`, `RequestDetail.jsx:35` |
| 3 | Med | **My Work urgency groups only cover the current page.** Pages are 25 rows sorted by date submitted and include solved requests, so an overdue request on page 3 never reaches the top. | `src/features/dashboard/MyWork.jsx` |
| 4 | Med | **Panel shows stale data after saving.** Status badge, Overdue and "current status" come from the row captured when the panel opened; reopening detection can be wrong until the panel is reopened. | `TaskSidePanel.jsx`, `requestsList.jsx` |
| 5 | Med | **Unsaved edits are lost silently.** Escape, the overlay or switching rows closes the panel with no warning. | `requestsList.jsx`, `SidePanel.jsx` |
| 6 | Med | **"Estimated days" is required for every save,** including Solved, On Hold and Deferred, where it means nothing. | `TaskSidePanel.jsx` `handleStatusSave` |
| 7 | Low | **CSV export:** failures only reach the console; cells starting with `=`, `+`, `-` or `@` are not escaped (spreadsheet formula injection); export reads up to 80 pages one after another. | `requestsList.jsx` |
| 8 | Low | **Status filter counts are global** (from `metrics/app`) and ignore the view, priority, month and search filters next to them. | `StatusFilterCards.jsx` |

## UX and productivity improvements
- **Make My Work a true to-do list:** active statuses only, ordered by due date (the index already exists), with solved work moved to a separate tab.
- **Put all filters in the URL** (view, status, priority, month, sort) and the open request (`?open=REQ-…`), so links can be shared and Back works.
- **Keyboard:** rows open only by mouse; make rows focusable with Enter to open; move focus into the panel and back when it closes.
- **Smaller first load:** one 1.1 MB JavaScript file (298 KB gzip). Lazy-load routes, especially the public status page and Settings, so requesters on mobile load a fraction of it.
- **Filter bar on narrow screens:** status, priority and date controls sit on one non-wrapping row.
- **Consistent wording:** "Requests" page, "All tasks" tab, "Task queue" heading, "Search tasks…" in the header.
- **Bulk selection is per page;** add "select all N matching" for larger clean-ups, with progress while it runs.
- **Settings:** no screen for the fallback triage owner or routing rules, which intake reads (see part 1).
- **Quieter list subtitle:** "Welcome back, Name" on a working list adds noise.

## Fixed (commit 7f2d9e6)
- #1 Due date moves only when the estimated days change, or when a running request has none (option a).
- #2 Overdue only for Scoping/WIP past due; due dates read `slaDueAt` first, like reminders and counts.
- #3 My Work: Active tab reads the whole active queue (cap 300) ordered by urgency and due date; Solved tab is paged.
- #4 Side panel reloads the request after each save.
- #6 Days required only for Scoping and WIP.
