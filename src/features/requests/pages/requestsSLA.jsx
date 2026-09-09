import { FunnelIcon } from "@heroicons/react/24/outline";
import { EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import React, { useState, useEffect, useRef } from "react";
import { useAuth } from "../../../hooks/AuthContext";


function RequestsSLA() {
    const { currentUser } = useAuth()
    const menuRef = useRef(null);
    const buttonRef = useRef(null);
    const FILTERS = [
        "All",
        "Pending",
        "In Progress",
        "Complete",
        "Deferred",
        "Converted",
      ];
    const [ open, setOpen ] = useState(false);
    const [ selected, setSelected ] = useState("All");
      // Logging currentUser to check its keys
    console.log("data from requests end", currentUser)
    const data = [
        {
          "row_id": "REQ-001",
          "sla_started_date": "2025-11-01T09:00:00Z",
          "default_sla_days": 3,
          "notification_status": 'Sent',
          "notification_sent_date": "2025-11-05T10:30:00Z",
          "created_at": "2025-10-31T14:22:00Z",
          "action": "User Notified"
        },
        {
          "row_id": "REQ-002",
          "sla_started_date": "2025-10-28T08:45:00Z",
          "default_sla_days": 3,
          "notification_status": 'Pending',
          "notification_sent_date": '-',
          "created_at": "2025-10-27T15:10:00Z",
          "action": "On-Track"
        },
        {
          "row_id": "REQ-003",
          "sla_started_date": "2025-10-25T11:20:00Z",
          "default_sla_days": 5,
          "notification_status": 'Sent',
          "notification_sent_date": "2025-10-29T08:00:00Z",
          "created_at": "2025-10-24T09:15:00Z",
          "action": "User Notified"
        },
        {
          "row_id": "REQ-004",
          "sla_started_date": "2025-11-03T10:00:00Z",
          "default_sla_days": 3,
          "notification_status": 'Pending',
          "notification_sent_date": '-',
          "created_at": "2025-11-02T12:00:00Z",
          "action": "On-Track"
        },
        {
          "row_id": "REQ-005",
          "sla_started_date": "2025-10-20T07:30:00Z",
          "default_sla_days": 3,
          "notification_status": 'Sent',
          "notification_sent_date": "2025-10-30T09:00:00Z",
          "created_at": "2025-10-19T16:45:00Z",
          "action": "User Notified"
        }
      ]
      ;

  useEffect(() => {
    function onDocClick(e) {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    function onEsc(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  function handleSelect(value) {
    setSelected(value);
    setOpen(false);
    // TODO: wire this up to your app (Firestore / Zapier / state)
    console.log("Selected filter:", value);
    // If you want to call parent: props.onFilterChange?.(value);
  }
  return (
    <div className="py-3.5">
      <div className="container mx-auto px-4">
        {/* Header section */}
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-3">
          <div>
            <h1 className="text-lg md:text-2xl text-gray-700 font-bold">
                Assigned Requests — First SLA Notification Reminder
            </h1>
            <p className="text-xs md:text-sm text-gray-500">
              Welcome back, <span className="font-medium">{currentUser?.email.split('@')[0]}</span>. Below is a list of all requests that are yet to be completed, along with an overview of user notifications.
            </p>
          </div>

          {/* Filter button */}
          <div className="relative">
            <button
              ref={buttonRef}
              onClick={() => setOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={open}
              className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-md shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <FunnelIcon
                className="h-5 w-5 text-indigo-500"
                aria-hidden="true"
              />
              <span className="text-xs text-gray-500">({selected})</span>
            </button>

            {/* Dropdown menu */}
            <div
              ref={menuRef}
              className={`absolute right-0 mt-2 w-48 rounded-md bg-white border border-gray-100 shadow-lg z-50 transform transition-all origin-top-right ${
                open
                  ? "opacity-100 scale-100"
                  : "opacity-0 scale-95 pointer-events-none"
              }`}
              role="menu"
              aria-orientation="vertical"
              aria-labelledby="filter-button"
            >
              <ul className="py-1 max-h-60 overflow-auto">
                {FILTERS.map((f) => (
                  <li key={f}>
                    <button
                      onClick={() => handleSelect(f)}
                      className={`w-full text-left px-3 py-2 text-sm ${
                        selected === f
                          ? "font-semibold text-indigo-700 bg-indigo-50"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {f}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Search + info row */}
        <div className="mt-6 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <p className="text-sm text-gray-500">
            Showing results for: <strong>{selected}</strong>
          </p>
          <div className="w-full md:w-64">
            <input
              type="search"
              name="search"
              id="search"
              placeholder="Search exits..."
              className="w-full border border-gray-300 px-3 py-2 rounded-md focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300"
            />
          </div>
        </div>
        {/* Table section */}
        <div className="mt-8 overflow-x-auto bg-white rounded-lg shadow border border-gray-100">
          <table className="min-w-full text-sm text-left text-gray-600">
            <thead className="bg-gray-50 text-gray-700 uppercase text-xs font-semibold">
              <tr>
                <th className="px-4 py-3">Row Id</th>
                <th className="px-4 py-3">SLA Started Date</th>
                <th className="px-4 py-3">Default Sla Days</th>
                <th className="px-4 py-3">Notification Status</th>
                <th className="px-4 py-3">Notification Sent Date</th>
                <th className="px-4 py-3">Created At</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-gray-100 hover:bg-gray-50 transition-colors"
                >
                  <td className="px-4 py-3">{row.row_id}</td>
                  <td className="px-4 py-3">{row.sla_started_date}</td>
                  <td className="px-4 py-3">{row.default_sla_days}</td>
                  <td className="px-4 py-3">{row.notification_status}</td>
                  <td className="px-4 py-3">{row.notification_sent_date}</td>
                  <td className="px-4 py-3">{row.created_at}</td>
                  <td className="px-4 py-3">{row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-gray-50 text-sm text-gray-600">
            <p>Showing 1 to {data.length} of 20 results</p>
            <div className="flex items-center gap-1">
              <button className="px-3 py-1 border rounded-md hover:bg-gray-100">
                Prev
              </button>
              <button className="px-3 py-1 border rounded-md bg-indigo-600 text-white">
                1
              </button>
              <button className="px-3 py-1 border rounded-md hover:bg-gray-100">
                2
              </button>
              <button className="px-3 py-1 border rounded-md hover:bg-gray-100">
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default RequestsSLA