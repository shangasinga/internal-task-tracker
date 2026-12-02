import React, { useEffect, useState } from 'react'
import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import {
  ArrowPathIcon,
  BuildingOffice2Icon,
  ChartBarSquareIcon,
  CheckCircleIcon,
  LockClosedIcon,
  PuzzlePieceIcon,
  ScaleIcon,
  TagIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'
import { db } from '../../../../firebaseConfig'
import { fetchOrgSettings } from '../../../lib/firestore/api'
import { recomputeMetricsNow } from '../../../lib/firestore/metrics'
import { SESSION_TIMEOUT_CHOICES } from '../../../lib/sessionIdle'
import PageHeader from '../../../components/shared/PageHeader'
import UserManagement from '../components/UserManagement'
import RequestCategoriesPanel from '../components/RequestCategoriesPanel'
import { usePermissions } from '../../../hooks/usePermissions'
import { useAuth } from '../../../hooks/AuthContext'
import ButtonSpinner from '../../../components/shared/ButtonSpinner'

const SECTIONS = [
  { id: 'workspace', label: 'Workspace', hint: 'How the tracker runs', icon: BuildingOffice2Icon },
  { id: 'categories', label: 'Request categories', hint: 'Names and tags', icon: TagIcon },
  { id: 'conversion', label: 'Conversion criteria', hint: 'When to suggest a project', icon: ScaleIcon },
  { id: 'users', label: 'People & access', hint: 'Members, invites, roles', icon: UsersIcon },
  { id: 'security', label: 'Security', hint: 'Sign-in and idle timeout', icon: LockClosedIcon },
  { id: 'integrations', label: 'Integrations', hint: 'Connected services', icon: PuzzlePieceIcon },
  { id: 'data', label: 'Data health', hint: 'Dashboard counts', icon: ChartBarSquareIcon },
]

const DEFAULT_CRITERIA = {
  minSystems: 3,
  minDepartments: 3,
  minCountries: 3,
  minEstimatedHours: 40,
}

const CRITERIA_FIELDS = [
  { key: 'minSystems', label: 'Systems involved', unit: 'systems' },
  { key: 'minDepartments', label: 'Departments', unit: 'departments' },
  { key: 'minCountries', label: 'Countries', unit: 'countries' },
  { key: 'minEstimatedHours', label: 'Estimated effort', unit: 'hours' },
]

const WORKSPACE_FACTS = [
  { label: 'Sign-in', value: 'SunKing Google accounts and @sunking.com email only' },
  { label: 'Reminders and digests', value: 'Run on Africa/Nairobi time' },
  { label: 'SLA reminders', value: 'Checked every 15 minutes' },
  { label: 'Deferral reviews', value: 'Daily at 08:00' },
  { label: 'Weekly digest', value: 'Mondays at 09:00' },
  { label: 'Dashboard recount', value: 'Daily at 21:00' },
]

const INTEGRATIONS = [
  { name: 'Google Form intake', desc: 'New submissions arrive through Apps Script and become requests with a ticket number.' },
  { name: 'Zapier notifications', desc: 'Confirmation, status-change, SLA reminder, deferral review, and weekly digest emails.' },
  { name: 'Cloudinary attachments', desc: 'Files on requests are uploaded and removed through signed server calls.' },
]

function SectionHeader({ title, description }) {
  return (
    <header className="border-b border-slate-100 pb-4">
      <h2 className="text-lg font-bold text-slate-900 tracking-tight">{title}</h2>
      {description && <p className="text-sm text-slate-500 mt-1 max-w-2xl">{description}</p>}
    </header>
  )
}

function SaveBar({ onSave, saving, status, label, disabled }) {
  return (
    <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 border-t border-slate-100 pt-4">
      {status?.type === 'saved' && (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
          <CheckCircleIcon className="h-4 w-4" /> Saved
        </span>
      )}
      {status?.type === 'error' && (
        <span role="alert" className="text-sm text-red-600">{status.message}</span>
      )}
      <button type="button" onClick={onSave} disabled={saving || disabled} aria-busy={saving} className="btn-primary">
        {saving && <ButtonSpinner />}
        {saving ? 'Saving…' : label}
      </button>
    </div>
  )
}

function Settings() {
  const { currentUser } = useAuth()
  const { canConfigureSystem } = usePermissions()
  const [activeSection, setActiveSection] = useState('workspace')
  const [criteria, setCriteria] = useState(DEFAULT_CRITERIA)
  const [autoConvertTypes, setAutoConvertTypes] = useState([])
  const [security, setSecurity] = useState({ sessionTimeoutHours: 1, requirePreEnrollment: true })
  const [saving, setSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState(null)
  const [recount, setRecount] = useState({ running: false, message: '', error: '' })

  useEffect(() => {
    let mounted = true
    fetchOrgSettings()
      .then((data) => {
        if (!mounted || !data) return
        setCriteria((prev) => {
          const next = { ...prev }
          CRITERIA_FIELDS.forEach(({ key }) => {
            const value = Number(data.conversionCriteria?.[key])
            if (Number.isFinite(value) && value > 0) next[key] = value
          })
          return next
        })
        setAutoConvertTypes(
          Array.isArray(data.conversionCriteria?.autoConvertTypes) ? data.conversionCriteria.autoConvertTypes : []
        )
        setSecurity({
          sessionTimeoutHours:
            data.sessionTimeoutConfigured === true && SESSION_TIMEOUT_CHOICES.includes(Number(data.sessionTimeoutHours))
              ? Number(data.sessionTimeoutHours)
              : 1,
          requirePreEnrollment: data.requirePreEnrollment !== false,
        })
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    setSaveStatus(null)
  }, [activeSection])

  const save = async (fields) => {
    setSaving(true)
    setSaveStatus(null)
    try {
      await setDoc(
        doc(db, 'org', 'settings'),
        { ...fields, updatedBy: currentUser?.email || currentUser?.uid || '', updatedAt: serverTimestamp() },
        { merge: true }
      )
      setSaveStatus({ type: 'saved' })
      setTimeout(() => setSaveStatus((s) => (s?.type === 'saved' ? null : s)), 2500)
    } catch (err) {
      setSaveStatus({ type: 'error', message: err?.message || 'Settings could not be saved.' })
    } finally {
      setSaving(false)
    }
  }

  const saveCriteria = () =>
    save({
      conversionCriteria: {
        minSystems: criteria.minSystems,
        minDepartments: criteria.minDepartments,
        minCountries: criteria.minCountries,
        minEstimatedHours: criteria.minEstimatedHours,
      },
    })

  const saveSecurity = () =>
    save({
      sessionTimeoutHours: security.sessionTimeoutHours,
      sessionTimeoutConfigured: true,
      requirePreEnrollment: security.requirePreEnrollment,
    })

  const runRecount = async () => {
    setRecount({ running: true, message: '', error: '' })
    try {
      const token = await currentUser.getIdToken()
      const result = await recomputeMetricsNow(token)
      setRecount({
        running: false,
        message: `Recounted ${result.total} requests (${result.overdue} overdue). The dashboard shows the new numbers on its next load.`,
        error: '',
      })
    } catch (err) {
      setRecount({ running: false, message: '', error: err.message })
    }
  }

  const section = SECTIONS.find((s) => s.id === activeSection) || SECTIONS[0]

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Categories, people, security, and the rules BMS Tracker runs on." />

      <div className="grid grid-cols-1 lg:grid-cols-[260px,minmax(0,1fr)] gap-6 items-start">
        <nav aria-label="Settings sections" className="card p-2 lg:sticky lg:top-4">
          <ul className="flex lg:flex-col gap-1 overflow-x-auto">
            {SECTIONS.map((item) => {
              const Icon = item.icon
              const active = item.id === activeSection
              return (
                <li key={item.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`settings-nav-item flex w-full items-center gap-3 text-left ${
                      active ? 'settings-nav-item-active' : 'settings-nav-item-inactive'
                    }`}
                  >
                    <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-amber-700' : 'text-slate-400'}`} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold whitespace-nowrap">{item.label}</span>
                      <span className="hidden lg:block text-xs font-normal text-slate-500 truncate">{item.hint}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <section aria-label={section.label} className="card p-6 space-y-6 min-w-0">
          {activeSection === 'workspace' && (
            <>
              <SectionHeader
                title="Workspace"
                description="Fixed behaviour of this tracker. These values are set in the backend and shown here for reference."
              />
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WORKSPACE_FACTS.map((fact) => (
                  <div key={fact.label} className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{fact.label}</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {activeSection === 'categories' && <RequestCategoriesPanel />}

          {activeSection === 'conversion' && (
            <>
              <SectionHeader
                title="Task to project conversion"
                description="A request that reaches any of these thresholds shows a suggestion to promote it to a project."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {CRITERIA_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="form-label" htmlFor={field.key}>{field.label}</label>
                    <div className="relative">
                      <input
                        id={field.key}
                        type="number"
                        min={1}
                        className="form-input pr-24"
                        value={criteria[field.key]}
                        onChange={(e) =>
                          setCriteria((p) => ({ ...p, [field.key]: Math.max(1, Number(e.target.value) || 1) }))
                        }
                        disabled={!canConfigureSystem}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">
                        or more {field.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {autoConvertTypes.length > 0 && (
                <div>
                  <p className="form-label">Always suggested for</p>
                  <div className="flex flex-wrap gap-2">
                    {autoConvertTypes.map((type) => (
                      <span key={type} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {type}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {canConfigureSystem && (
                <SaveBar onSave={saveCriteria} saving={saving} status={saveStatus} label="Save criteria" />
              )}
            </>
          )}

          {activeSection === 'users' && (
            <>
              <SectionHeader
                title="People & access"
                description="Invite teammates, change roles, deactivate accounts, and review what each role can do."
              />
              <UserManagement />
            </>
          )}

          {activeSection === 'security' && (
            <>
              <SectionHeader
                title="Security"
                description={`People stay signed in across a page reload and are signed out after ${security.sessionTimeoutHours} hour${
                  security.sessionTimeoutHours === 1 ? '' : 's'
                } without activity.`}
              />
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <label htmlFor="sessionTimeout" className="text-sm font-semibold text-slate-900">Idle sign-out</label>
                    <p className="text-xs text-slate-500 mt-0.5">Stays at 1 hour until this choice is saved.</p>
                  </div>
                  <select
                    id="sessionTimeout"
                    className="form-input sm:w-44"
                    value={security.sessionTimeoutHours}
                    onChange={(e) => setSecurity((p) => ({ ...p, sessionTimeoutHours: Number(e.target.value) }))}
                    disabled={!canConfigureSystem}
                  >
                    {SESSION_TIMEOUT_CHOICES.map((hours) => (
                      <option key={hours} value={hours}>{hours} hour{hours === 1 ? '' : 's'}</option>
                    ))}
                  </select>
                </div>
                <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 cursor-pointer">
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">Invite-only sign-in</span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Only people an administrator has invited can sign in for the first time. Recommended.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    checked={security.requirePreEnrollment}
                    onChange={(e) => setSecurity((p) => ({ ...p, requirePreEnrollment: e.target.checked }))}
                    disabled={!canConfigureSystem}
                  />
                </label>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <p className="text-sm font-semibold text-slate-900">Allowed email domain</p>
                  <p className="text-xs text-slate-500 mt-0.5">@sunking.com, enforced at sign-in.</p>
                </div>
              </div>
              {canConfigureSystem && (
                <SaveBar onSave={saveSecurity} saving={saving} status={saveStatus} label="Save security settings" />
              )}
            </>
          )}

          {activeSection === 'integrations' && (
            <>
              <SectionHeader title="Integrations" description="Services this tracker is connected to. Keys and webhook addresses stay on the server." />
              <ul className="space-y-3">
                {INTEGRATIONS.map((item) => (
                  <li key={item.name} className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                      Connected
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {activeSection === 'data' && (
            <>
              <SectionHeader
                title="Data health"
                description="Dashboard counts update as requests change and are fully recounted every night. Run a recount now if a number looks wrong."
              />
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-200 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Recount totals and rebuild search</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Runs the nightly job now: dashboard and category totals, plus the list filters and search words on every request.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={runRecount}
                  disabled={recount.running || !canConfigureSystem}
                  className="btn-secondary gap-2 shrink-0"
                >
                  <ArrowPathIcon className={`h-4 w-4 ${recount.running ? 'animate-spin' : ''}`} />
                  {recount.running ? 'Recounting…' : 'Recount now'}
                </button>
              </div>
              {recount.message && <p role="status" className="alert-success">{recount.message}</p>}
              {recount.error && <p role="alert" className="alert-error">{recount.error}</p>}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

export default Settings
