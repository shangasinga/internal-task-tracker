// ============================================================
// src/utils/validateForm.js
// Generic form validation — replaces ~300 lines of repetitive
// setTimeout patterns across all create/edit forms
// ============================================================

/**
 * Validates form data against a set of field rules.
 *
 * @param {Object} formData - The form state object
 * @param {Array} rules - Array of { field, label, type?, maxLength?, custom? }
 *   - type: 'string' (default) | 'array' | 'date'
 *   - maxLength: optional max character count
 *   - custom: optional (value, formData) => string|null (return error message or null)
 * @returns {{ isValid: boolean, errors: Object<string, string> }}
 *
 * Usage:
 *   const { isValid, errors } = validateForm(formData, [
 *     { field: 'projectName', label: 'Project Name', maxLength: 60 },
 *     { field: 'projectLeads', label: 'Project Lead(s)', type: 'array' },
 *     { field: 'projectDueDate', label: 'Due Date', type: 'date', custom: (val) =>
 *       new Date(val) < new Date().setHours(0,0,0,0) ? 'Due date must be today or later' : null
 *     },
 *   ]);
 */
export function validateForm(formData, rules) {
  const errors = {};

  for (const rule of rules) {
    const value = formData[rule.field];
    const fieldType = rule.type || "string";

    // Required check
    if (fieldType === "array") {
      if (!Array.isArray(value) || value.length === 0) {
        errors[rule.field] = `${rule.label} is required`;
        continue;
      }
    } else if (fieldType === "string" || fieldType === "date") {
      if (!value || (typeof value === "string" && !value.trim())) {
        errors[rule.field] = `${rule.label} is required`;
        continue;
      }
    }

    // Max length check
    if (rule.maxLength && typeof value === "string" && value.length > rule.maxLength) {
      errors[rule.field] = `${rule.label} cannot exceed ${rule.maxLength} characters`;
      continue;
    }

    // Custom validation
    if (rule.custom && value) {
      const customError = rule.custom(value, formData);
      if (customError) {
        errors[rule.field] = customError;
        continue;
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Date validation helpers
 */
export function dueDateNotInPast(value) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(value);
  return due < today ? "Due date must be today or later" : null;
}

export function startDateBeforeDueDate(startDate, formData) {
  if (!formData.projectDueDate || !startDate) return null;
  const start = new Date(startDate);
  const due = new Date(formData.projectDueDate);
  return start > due ? "Start date cannot be after the due date" : null;
}
