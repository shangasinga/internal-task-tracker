import React, { useState, useEffect } from 'react'
import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../../../../firebaseConfig'
import { fetchOrgSettings } from '../../../lib/firestore/api'
import { reconcileAppMetricsFromCollections } from '../../../lib/firestore/metrics'
import PageHeader from '../../../components/shared/PageHeader'
import UserManagement from '../components/UserManagement'
import RequestCategoriesPanel from '../components/RequestCategoriesPanel'
import { usePermissions } from '../../../hooks/usePermissions'
import { useAuth } from '../../../hooks/AuthContext'

function Settings() {
  const { currentUser } = useAuth()
  const { canConfigureSystem, loading: permLoading } = usePermissions()
  const [activeSection, setActiveSection] = useState('organization')
  const [orgForm, setOrgForm] = useState({
    organizationName: 'BMS Tech Tracker',
    emailDomain: '@sunking.com',
    timezone: 'Africa/Nairobi',
    currency: 'USD',
    defaultSlaDays: 14,
    sessionTimeoutHours: 1,
    requirePreEnrollment: true,
    conversionCriteria: {
      minSystems: 3,
      minDepartments: 3,
      minCountries: 3,
      minEstimatedHours: 40,
      autoConvertTypes: ['System New Improvement', 'Full Process Automation'],
      minDependencies: 2,
    },
  })
  const [orgSaving, setOrgSaving] = useState(false)
  const [orgSaved, setOrgSaved] = useState(false)
  const [reconciling, setReconciling] = useState(false)

  useEffect(() => {
    fetchOrgSettings().then((data) => {
      if (!data) return
      setOrgForm((prev) => ({
        ...prev,
        organizationName: data.organizationName || prev.organizationName,
        emailDomain: data.emailDomain || prev.emailDomain,
        timezone: data.timezone || prev.timezone,
        currency: data.currency || prev.currency,
        defaultSlaDays: data.defaultSlaDays || prev.defaultSlaDays,
        sessionTimeoutHours:
          data.sessionTimeoutConfigured === true && [1, 8, 24].includes(Number(data.sessionTimeoutHours))
            ? Number(data.sessionTimeoutHours)
            : 1,
        requirePreEnrollment: data.requirePreEnrollment !== false,
        conversionCriteria: {
          ...prev.conversionCriteria,
          ...(data.conversionCriteria || {}),
        },
      }))
    })
  }, [])

  const saveOrgSettings = async (extra = {}) => {
    setOrgSaving(true)
    try {
      await setDoc(
        doc(db, 'org', 'settings'),
        {
          ...orgForm,
          ...extra,
          updatedBy: currentUser?.email || currentUser?.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      setOrgSaved(true)
      setTimeout(() => setOrgSaved(false), 2000)
    } finally {
      setOrgSaving(false)
    }
  }

  const handleReconcileMetrics = async () => {
    setReconciling(true)
    try {
      await reconcileAppMetricsFromCollections()
    } finally {
      setReconciling(false)
    }
  }

  const sections = [
    { id: 'organization', label: 'Organization' },
    { id: 'categories', label: 'Request categories' },
    { id: 'conversion', label: 'Conversion criteria' },
    { id: 'users', label: 'User management' },
    { id: 'security', label: 'Security' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'integrations', label: 'Integrations' },
    { id: 'audit', label: 'Audit & logs' },
  ]

  const setCriteria = (key, value) =>
    setOrgForm((p) => ({
      ...p,
      conversionCriteria: { ...p.conversionCriteria, [key]: value },
    }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Organization, roles, security, and conversion rules for BMS Tracker."
      />

      <div className="grid grid-cols-1 md:grid-cols-[240px,minmax(0,1fr)] gap-6">
        <nav className="card p-3 space-y-1 h-fit sticky top-4">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => setActiveSection(section.id)}
              className={`settings-nav-item ${
                activeSection === section.id
                  ? 'settings-nav-item-active'
                  : 'settings-nav-item-inactive'
              }`}
            >
              {section.label}
            </button>
          ))}
        </nav>

        <div className="card p-6 space-y-4">
          {activeSection === 'organization' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Organization profile</h3>
              <p className="text-sm text-slate-500 -mt-2">Core identity used across the workspace.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="form-label" htmlFor="orgName">Organization name</label>
                  <input
                    id="orgName"
                    type="text"
                    className="form-input"
                    value={orgForm.organizationName}
                    onChange={(e) => setOrgForm((p) => ({ ...p, organizationName: e.target.value }))}
                    disabled={!canConfigureSystem && !permLoading}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="orgDomain">Primary email domain</label>
                  <input
                    id="orgDomain"
                    type="text"
                    className="form-input"
                    value={orgForm.emailDomain}
                    onChange={(e) => setOrgForm((p) => ({ ...p, emailDomain: e.target.value }))}
                    disabled={!canConfigureSystem && !permLoading}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="orgTimezone">Default timezone</label>
                  <select
                    id="orgTimezone"
                    className="form-input"
                    value={orgForm.timezone}
                    onChange={(e) => setOrgForm((p) => ({ ...p, timezone: e.target.value }))}
                  >
                    <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="orgCurrency">Default currency</label>
                  <select
                    id="orgCurrency"
                    className="form-input"
                    value={orgForm.currency}
                    onChange={(e) => setOrgForm((p) => ({ ...p, currency: e.target.value }))}
                  >
                    <option value="USD">USD</option>
                    <option value="KES">KES</option>
                    <option value="NGN">NGN</option>
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="defaultSla">Default SLA (days)</label>
                  <input
                    id="defaultSla"
                    type="number"
                    min={1}
                    max={90}
                    className="form-input"
                    value={orgForm.defaultSlaDays}
                    onChange={(e) =>
                      setOrgForm((p) => ({ ...p, defaultSlaDays: Number(e.target.value) || 14 }))
                    }
                  />
                </div>
              </div>
              {canConfigureSystem && (
                <div className="flex items-center justify-end gap-3 mt-2">
                  {orgSaved && <span className="text-sm text-emerald-600 font-medium">Saved</span>}
                  <button type="button" onClick={saveOrgSettings} disabled={orgSaving} className="btn-primary">
                    {orgSaving ? 'Saving…' : 'Save organization'}
                  </button>
                </div>
              )}
            </>
          )}

          {activeSection === 'categories' && <RequestCategoriesPanel />}

          {activeSection === 'conversion' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Task → project conversion</h3>
              <p className="text-sm text-slate-500 -mt-2">
                Spec criteria from the product README. Tasks that meet any threshold show a conversion suggestion.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="form-label">Min systems involved</label>
                  <input
                    type="number"
                    min={1}
                    className="form-input"
                    value={orgForm.conversionCriteria.minSystems}
                    onChange={(e) => setCriteria('minSystems', Number(e.target.value) || 1)}
                    disabled={!canConfigureSystem}
                  />
                </div>
                <div>
                  <label className="form-label">Min countries</label>
                  <input
                    type="number"
                    min={1}
                    className="form-input"
                    value={orgForm.conversionCriteria.minCountries}
                    onChange={(e) => setCriteria('minCountries', Number(e.target.value) || 1)}
                    disabled={!canConfigureSystem}
                  />
                </div>
                <div>
                  <label className="form-label">Min estimated hours</label>
                  <input
                    type="number"
                    min={1}
                    className="form-input"
                    value={orgForm.conversionCriteria.minEstimatedHours}
                    onChange={(e) => setCriteria('minEstimatedHours', Number(e.target.value) || 1)}
                    disabled={!canConfigureSystem}
                  />
                </div>
                <div>
                  <label className="form-label">Min departments (threshold)</label>
                  <input
                    type="number"
                    min={1}
                    className="form-input"
                    value={orgForm.conversionCriteria.minDepartments}
                    onChange={(e) => setCriteria('minDepartments', Number(e.target.value) || 1)}
                    disabled={!canConfigureSystem}
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Auto-convert types: {(orgForm.conversionCriteria.autoConvertTypes || []).join(' · ') || '—'}
              </p>
              {canConfigureSystem && (
                <div className="flex justify-end pt-2">
                  {orgSaved && <span className="text-sm text-emerald-600 font-medium mr-3 self-center">Saved</span>}
                  <button type="button" onClick={saveOrgSettings} disabled={orgSaving} className="btn-primary">
                    {orgSaving ? 'Saving…' : 'Save criteria'}
                  </button>
                </div>
              )}
            </>
          )}

          {activeSection === 'users' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">People & access</h3>
              <p className="text-sm text-slate-500 -mt-2 mb-2">
                Invite teammates, manage roles, deactivate accounts, and review the permission matrix.
              </p>
              <UserManagement />
            </>
          )}

          {activeSection === 'security' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Security & access</h3>
              <p className="text-sm text-slate-500 -mt-2 mb-4">
                Signed-in people stay signed in across a refresh, and are signed out after {orgForm.sessionTimeoutHours} hour{orgForm.sessionTimeoutHours === 1 ? '' : 's'} without activity.
              </p>
              <div className="space-y-5">
                <div>
                  <label className="form-label">Session timeout</label>
                  <select
                    className="form-input max-w-xs"
                    value={orgForm.sessionTimeoutHours}
                    onChange={(e) =>
                      setOrgForm((p) => ({ ...p, sessionTimeoutHours: Number(e.target.value) }))
                    }
                    disabled={!canConfigureSystem}
                  >
                    <option value={1}>1 hour</option>
                    <option value={8}>8 hours</option>
                    <option value={24}>24 hours</option>
                  </select>
                  <p className="text-xs text-slate-400 mt-1.5">
                    Idle sign-out stays at 1 hour until this choice is saved.
                  </p>
                </div>
                <div>
                  <label className="form-label">Allowed email domain</label>
                  <input
                    type="text"
                    className="form-input max-w-md"
                    value={orgForm.emailDomain}
                    onChange={(e) => setOrgForm((p) => ({ ...p, emailDomain: e.target.value }))}
                    disabled={!canConfigureSystem}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="form-label">Invite-only sign-in</label>
                  <label className="flex items-center gap-3 mt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-amber-600"
                      checked={orgForm.requirePreEnrollment}
                      onChange={(e) =>
                        setOrgForm((p) => ({ ...p, requirePreEnrollment: e.target.checked }))
                      }
                      disabled={!canConfigureSystem}
                    />
                    <span className="text-sm text-slate-700">
                      Require admin invite before first login (recommended)
                    </span>
                  </label>
                </div>
              </div>
              {canConfigureSystem && (
                <div className="flex justify-end mt-4">
                  <button
                    type="button"
                    onClick={() => saveOrgSettings({ sessionTimeoutConfigured: true })}
                    disabled={orgSaving}
                    className="btn-primary"
                  >
                    {orgSaving ? 'Saving…' : 'Save security settings'}
                  </button>
                </div>
              )}
            </>
          )}

          {activeSection === 'notifications' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Notifications</h3>
              <p className="text-sm text-slate-500 -mt-2 mb-4">
                Preferences for email and in-app alerts (in-app bell coming next).
              </p>
              <div className="space-y-1 divide-y divide-slate-100">
                {[
                  'New task assigned to me',
                  'Project status changed',
                  'Due in 24 hours reminder',
                  'Upcoming SLA breach reminders',
                ].map((label) => (
                  <label
                    key={label}
                    className="flex items-center justify-between py-3.5 text-sm text-slate-700 cursor-pointer"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      defaultChecked
                    />
                  </label>
                ))}
              </div>
            </>
          )}

          {activeSection === 'integrations' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Integrations</h3>
              <p className="text-sm text-slate-500 -mt-2 mb-4">External tools and automation hooks.</p>
              <div className="space-y-3">
                {[
                  { name: 'Google Forms / Zapier', desc: 'Incoming task intake pipeline', status: 'Active' },
                  { name: 'Email (SMTP)', desc: 'Outbound notifications', status: 'Planned' },
                  { name: 'Slack / Teams', desc: 'Webhook alerts', status: 'Planned' },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between p-4 rounded-xl border border-slate-200/80 bg-slate-50/40"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                        item.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeSection === 'audit' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Audit & data health</h3>
              <p className="text-sm text-slate-500 -mt-2 mb-4">
                Reconcile dashboard metrics from live Firestore data if counters look out of sync.
              </p>
              <button
                type="button"
                onClick={handleReconcileMetrics}
                disabled={reconciling || !canConfigureSystem}
                className="btn-secondary"
              >
                {reconciling ? 'Reconciling…' : 'Reconcile app metrics'}
              </button>
              <ul className="mt-5 text-sm text-slate-600 space-y-2">
                <li className="flex gap-2"><span className="text-amber-600">•</span> User invite and activation events</li>
                <li className="flex gap-2"><span className="text-amber-600">•</span> Role and permission changes</li>
                <li className="flex gap-2"><span className="text-amber-600">•</span> Project create / archive events</li>
                <li className="flex gap-2"><span className="text-amber-600">•</span> Full activityLogs via Cloud Functions (planned)</li>
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default Settings
