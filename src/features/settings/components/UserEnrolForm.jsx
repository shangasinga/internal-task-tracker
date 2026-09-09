import { useState } from 'react';
import SelectInputWithOneValue from '../../../utils/SelectInputWithOneValue';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { bumpAppMetrics } from '../../../lib/firestore/metrics';

import { ROLE_OPTIONS } from '../../../constants/roles';

const ROLES = ROLE_OPTIONS;

function UserEnrolForm() {
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [formData, setFormData] = useState({ email: '', displayName: '', role: '' });

  const handleRoleChange = (userRole) => {
    setFormData((prev) => ({ ...prev, role: userRole }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleClearForm = () => {
    setFormData({ email: '', displayName: '', role: '' });
    setResetKey((prev) => prev + 1);
    setError('');
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email?.trim()) {
      setError('Email address is required.');
      return;
    }
    if (!formData.role) {
      setError('Please select a role.');
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      const normalizedEmail = formData.email.toLowerCase().trim();
      const batch = writeBatch(db);
      batch.set(doc(db, 'preEnrolledUsers', normalizedEmail), {
        ...formData,
        email: normalizedEmail,
        status: 'pending',
        invitedAt: serverTimestamp(),
      });
      bumpAppMetrics(batch, { 'users.preEnrolled': 1 });
      await batch.commit();
      setIsSuccess(true);
      setTimeout(() => setIsSuccess(false), 2000);
      handleClearForm();
    } catch (err) {
      console.error(err);
      setError('Could not send invite. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <div className="alert-error">{error}</div>}
      {isSuccess && <div className="alert-success">Invite saved. User can sign in with their SunKing account.</div>}

      <form onSubmit={handleFormSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="email" className="form-label">Email address <span className="text-red-500">*</span></label>
            <input
              type="email"
              name="email"
              id="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="name@sunking.com"
              className="form-input"
              required
            />
          </div>
          <div>
            <label htmlFor="role" className="form-label">Role <span className="text-red-500">*</span></label>
            <SelectInputWithOneValue
              key={`role-${resetKey}`}
              items={ROLES}
              placeholder="Select role…"
              onChange={handleRoleChange}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="displayName" className="form-label">Display name</label>
            <input
              type="text"
              name="displayName"
              id="displayName"
              value={formData.displayName}
              onChange={handleInputChange}
              placeholder="Optional — updated on first login if empty"
              className="form-input"
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button type="button" onClick={handleClearForm} className="btn-secondary">Clear</button>
          <button type="submit" disabled={isSubmitting} className="btn-primary">
            {isSubmitting ? 'Sending…' : 'Send invite'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default UserEnrolForm;
