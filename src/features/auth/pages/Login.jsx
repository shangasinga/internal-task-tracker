import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import React, { useEffect, useState } from 'react'
import { auth, db } from '../../../../firebaseConfig'
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { checkUserAccess } from '../../../lib/userService'
import { fetchOrgSettings } from '../../../lib/firestore/api'
import { useNavigate } from 'react-router-dom'
import {
  EnvelopeIcon,
  LockClosedIcon,
  ShieldCheckIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
} from '@heroicons/react/24/outline'
import { normalizeRole, ROLES } from '../../../constants/roles'
import { useAuth } from '../../../hooks/AuthContext'
import ButtonSpinner from '../../../components/shared/ButtonSpinner'

/** Keep in step with isAuthenticated() in firestore.rules. */
const ALLOWED_EMAIL_DOMAINS = ['sunking.com', 'greenlightplanet.com']

function withTimeout(promise, ms, code = 'FIRESTORE_TIMEOUT') {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(code)), ms)
    }),
  ])
}

function Login() {
  const [error, setError] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isSuccess, setIsSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()
  const { currentUser, userProfile, isActive } = useAuth()

  useEffect(() => {
    if (isLoading || isSuccess) return
    if (currentUser && userProfile && isActive !== false) {
      navigate('/dashboard', { replace: true })
    }
  }, [currentUser, userProfile, isActive, isLoading, isSuccess, navigate])

  const isValidEmail = (value) => {
    const normalized = (value || '').toLowerCase().trim()
    if (!ALLOWED_EMAIL_DOMAINS.some((domain) => normalized.endsWith(`@${domain}`))) {
      setError(true)
      setErrorMessage('Only @sunking.com and @greenlightplanet.com email addresses are allowed.')
      return false
    }
    return true
  }

  const finishLogin = async (user, userEmail) => {
    const normalizedEmail = (userEmail || user.email || '').toLowerCase().trim()
    if (!isValidEmail(normalizedEmail)) {
      await signOut(auth)
      return
    }
    await upsertUserProfile(user, normalizedEmail)
    setIsSuccess(true)
    setTimeout(() => navigate('/dashboard'), 900)
  }

  const upsertUserProfile = async (signedInUser, userEmail) => {
    try {
      const emailRef = doc(db, 'users', userEmail)
      const uidRef = doc(db, 'users', signedInUser.uid)
      const emailSnapshot = await withTimeout(getDoc(emailRef), 12000)
      const uidSnapshot = await withTimeout(getDoc(uidRef), 12000)
      const preEnrolledUserDocRef = doc(db, 'preEnrolledUsers', userEmail)
      const preEnrolledUserSnapshot = await withTimeout(getDoc(preEnrolledUserDocRef), 12000)
      const pre = preEnrolledUserSnapshot.exists() ? preEnrolledUserSnapshot.data() : null
      const userSnapshot = emailSnapshot.exists() ? emailSnapshot : uidSnapshot
      const userRef = emailSnapshot.exists() || !uidSnapshot.exists() ? emailRef : uidRef

      if (!userSnapshot.exists() && !pre) {
        let requireInvite = true
        try {
          const org = await withTimeout(fetchOrgSettings(), 12000)
          requireInvite = org?.requirePreEnrollment !== false
        } catch {
          requireInvite = true
        }
        if (requireInvite) {
          throw new Error('NOT_INVITED')
        }
      }

      const batch = writeBatch(db)

      if (!userSnapshot.exists()) {
        batch.set(userRef, {
          uid: signedInUser.uid,
          email: userEmail,
          displayName: pre?.displayName || signedInUser.displayName || '',
          photoURL: signedInUser.photoURL || pre?.photoURL || '',
          role: normalizeRole(pre?.role || ROLES.VIEWER),
          department: pre?.department || '',
          countries: pre?.countries || [],
          isActive: true,
          status: 'active',
          invitedBy: pre?.invitedBy || '',
          createAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          lastLogin: serverTimestamp(),
        })
      } else {
        const existing = userSnapshot.data()
        if (existing.isActive === false || existing.status === 'deactivated' || existing.status === 'disabled') {
          throw new Error('DEACTIVATED')
        }
        batch.update(userRef, {
          displayName: signedInUser.displayName || existing?.displayName || '',
          photoURL: signedInUser.photoURL || existing?.photoURL || '',
          lastLogin: serverTimestamp(),
        })
      }

      if (preEnrolledUserSnapshot.exists()) {
        batch.delete(preEnrolledUserDocRef)
      }
      await withTimeout(batch.commit(), 12000)

      const access = await withTimeout(checkUserAccess(signedInUser.uid, userEmail), 12000)
      if (!access.allowed) {
        if (access.reason === 'deactivated') throw new Error('DEACTIVATED')
        throw new Error('NO_ACCESS')
      }
    } catch (err) {
      if (err?.message === 'FIRESTORE_TIMEOUT' || err?.code === 'unavailable') {
        throw new Error('FIRESTORE_TIMEOUT')
      }
      throw err
    }
  }

  const handleAuthError = async (err) => {
    console.error('Login error:', err)
    if (err?.message === 'DEACTIVATED') {
      await signOut(auth)
      setError(true)
      setErrorMessage('Your account has been deactivated. Contact your administrator.')
      return
    }
    if (err?.message === 'NOT_INVITED') {
      await signOut(auth)
      setError(true)
      setErrorMessage('You need an invite before signing in. Ask an admin to add you in Settings → Users.')
      return
    }
    if (err?.message === 'FIRESTORE_TIMEOUT') {
      setError(true)
      setErrorMessage(
        'Cannot reach Firestore (timed out). Check VPN/firewall/ad-blockers, then refresh. If using a corporate network, try mobile hotspot.'
      )
      return
    }
    if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/popup-closed-by-user') {
      setError(true)
      setErrorMessage('Google popup was blocked or closed. Allow popups for this site, or use “Continue with Google (redirect)”.')
      return
    }
    if (err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' || err?.code === 'auth/user-not-found') {
      setError(true)
      setErrorMessage('Invalid credentials or account not found.')
      return
    }
    setError(true)
    setErrorMessage(err?.message || 'Sign in failed. Please try again.')
  }

  // Complete Google redirect flow (fallback when popup is blocked by COOP)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const result = await getRedirectResult(auth)
        if (!result?.user || cancelled) return
        setIsLoading(true)
        await finishLogin(result.user, result.user.email)
      } catch (err) {
        if (!cancelled) await handleAuthError(err)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const signInWithGoogle = async () => {
    try {
      setIsLoading(true)
      setError(false)
      const provider = new GoogleAuthProvider()
      const result = await signInWithPopup(auth, provider)
      if (!result?.user) {
        setError(true)
        setErrorMessage("Couldn't connect to your account. Please try again.")
        return
      }
      await finishLogin(result.user, result.user.email)
    } catch (err) {
      // Popup often fails with COOP — fall back to full-page redirect
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/cancelled-popup-request' ||
        String(err?.message || '').toLowerCase().includes('cross-origin-opener-policy')
      ) {
        try {
          await signInWithRedirect(auth, new GoogleAuthProvider())
          return
        } catch (redirectErr) {
          await handleAuthError(redirectErr)
          return
        }
      }
      await handleAuthError(err)
    } finally {
      setIsLoading(false)
    }
  }

  const signInWithGoogleRedirect = async () => {
    try {
      setIsLoading(true)
      setError(false)
      await signInWithRedirect(auth, new GoogleAuthProvider())
    } catch (err) {
      await handleAuthError(err)
      setIsLoading(false)
    }
  }

  const signInWithEmailPass = async (e) => {
    e.preventDefault()
    try {
      setError(false)
      setErrorMessage('')
      if (!email || !password) {
        setError(true)
        setErrorMessage('Email and password are required.')
        return
      }
      if (!isValidEmail(email)) return
      setIsLoading(true)
      const credential = await signInWithEmailAndPassword(auth, email.toLowerCase().trim(), password)
      if (!credential.user) {
        setError(true)
        setErrorMessage("Couldn't connect to your account. Please try again.")
        return
      }
      await finishLogin(credential.user, email.toLowerCase().trim())
    } catch (err) {
      await handleAuthError(err)
    } finally {
      setIsLoading(false)
    }
  }

  const highlights = [
    {
      icon: ClipboardDocumentListIcon,
      title: 'Task intake to delivery',
      description: 'Triage requests, convert to projects, and track phases end to end.',
    },
    {
      icon: ChartBarIcon,
      title: 'Live portfolio visibility',
      description: 'Workload, deadlines, and team performance in one workspace.',
    },
    {
      icon: ShieldCheckIcon,
      title: 'Role-based security',
      description: 'Scoped access for admins, leads, contributors, and viewers.',
    },
  ]

  return (
    <div className="login-shell">
      <section className="login-hero hidden lg:flex flex-col justify-between p-12 xl:p-16 relative z-0">
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <span className="app-mark h-12 w-12 rounded-2xl text-xl" aria-hidden="true">B</span>
            <div>
              <p className="text-xl font-bold tracking-tight text-slate-950">BMS Tracker</p>
              <p className="text-sm text-slate-800 font-medium">SunKing Business systems</p>
            </div>
          </div>
          <h1 className="mt-10 text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight max-w-lg text-slate-950">
            Deliver work with clarity across every team.
          </h1>
          <p className="mt-5 text-base text-slate-800 leading-relaxed max-w-md">
            From intake tasks to project phases — plan, assign, and close the loop with a single source of truth.
          </p>
        </div>
        <img
          src="/sk_new.jpg"
          alt="Sun King"
          className="relative z-10 w-full max-w-xl self-start object-contain"
        />
        <div className="relative z-10 space-y-5">
          {highlights.map((highlight) => {
            const Icon = highlight.icon;
            return (
              <div key={highlight.title} className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/10 border border-black/15">
                  <Icon className="h-5 w-5 text-slate-950" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-950">{highlight.title}</p>
                  <p className="text-sm text-slate-800 mt-0.5 leading-snug">{highlight.description}</p>
                </div>
              </div>
            );
          })}
          <p className="pt-8 text-xs text-slate-700">
            © {new Date().getFullYear()} SunKing · BMS Technologies · Internal use only
          </p>
        </div>
      </section>

      <section className="login-panel">
        <div className="lg:hidden -mx-6 sm:-mx-10 -mt-12 mb-8 bg-[#fbdf00]">
          <img src="/sk_new.jpg" alt="Sun King" className="w-full h-auto" />
        </div>
        <div className="lg:hidden flex items-center gap-3 mb-10">
          <span className="app-mark h-10 w-10 text-lg" aria-hidden="true">B</span>
          <div>
            <p className="font-bold text-slate-900">BMS Tracker</p>
            <p className="text-xs text-amber-700 font-medium">SunKing Business systems</p>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto animate-fade-up">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700">Welcome back</p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Sign in to your workspace
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Use your SunKing Google account or work email.
          </p>

          {isSuccess && (
            <div role="status" className="alert-success mt-6">
              Signed in — opening dashboard…
            </div>
          )}
          {error && (
            <div role="alert" className="alert-error mt-6">
              {errorMessage}
            </div>
          )}

          <form className="mt-8 space-y-5" onSubmit={signInWithEmailPass}>
            <button
              type="button"
              disabled={isLoading}
              onClick={signInWithGoogle}
              className="w-full btn-secondary py-3.5"
            >
              {isLoading ? <ButtonSpinner className="h-5 w-5" /> : (
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              )}
              {isLoading ? 'Signing in…' : 'Continue with Google'}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={signInWithGoogleRedirect}
              className="w-full text-xs font-semibold text-slate-500 hover:text-amber-700 py-1"
            >
              Popup blocked? Continue with Google (redirect)
            </button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-400 font-medium tracking-wide uppercase">
                  or email
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="email" className="form-label">Work email</label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <EnvelopeIcon className="h-[1.125rem] w-[1.125rem] text-slate-400" aria-hidden="true" />
                </span>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sunking.com"
                  className="form-input !pl-11"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="form-label">Password</label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <LockClosedIcon className="h-[1.125rem] w-[1.125rem] text-slate-400" aria-hidden="true" />
                </span>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="form-input !pl-11"
                />
              </div>
            </div>

            <button type="submit" disabled={isLoading} aria-busy={isLoading} className="w-full btn-primary py-3.5">
              {isLoading && <ButtonSpinner />}
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-10 text-xs text-slate-400 text-center leading-relaxed">
            Authorized SunKing personnel only. Contact your administrator for access.
          </p>
        </div>
      </section>
    </div>
  )
}

export default Login
