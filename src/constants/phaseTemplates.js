/** Project phase templates — names align with Planning → … → Completed */

export const PHASE_TEMPLATES = [
  {
    id: 'standard-delivery',
    name: 'Standard delivery',
    description: 'Planning → Development → Testing → Deployment → Completed',
    phases: [
      { templateKey: 'planning', order: 1, phaseName: 'Planning', phaseStatus: 'Open', phasePriority: 'High' },
      { templateKey: 'development', order: 2, phaseName: 'Development', phaseStatus: 'Open', phasePriority: 'Medium' },
      { templateKey: 'testing', order: 3, phaseName: 'Testing', phaseStatus: 'Open', phasePriority: 'Medium' },
      { templateKey: 'deployment', order: 4, phaseName: 'Deployment', phaseStatus: 'Open', phasePriority: 'High' },
      { templateKey: 'completed', order: 5, phaseName: 'Completed', phaseStatus: 'Open', phasePriority: 'Medium' },
    ],
  },
  {
    id: 'quick-fix',
    name: 'Quick fix',
    description: 'Development → Testing → Deployment',
    phases: [
      { templateKey: 'development', order: 1, phaseName: 'Development', phaseStatus: 'Open', phasePriority: 'High' },
      { templateKey: 'testing', order: 2, phaseName: 'Testing', phaseStatus: 'Open', phasePriority: 'Medium' },
      { templateKey: 'deployment', order: 3, phaseName: 'Deployment', phaseStatus: 'Open', phasePriority: 'High' },
    ],
  },
  {
    id: 'enhancement',
    name: 'Enhancement',
    description: 'Planning → Development → Testing → Deployment',
    phases: [
      { templateKey: 'planning', order: 1, phaseName: 'Planning', phaseStatus: 'Open', phasePriority: 'Medium' },
      { templateKey: 'development', order: 2, phaseName: 'Development', phaseStatus: 'Open', phasePriority: 'Medium' },
      { templateKey: 'testing', order: 3, phaseName: 'Testing', phaseStatus: 'Open', phasePriority: 'Medium' },
      { templateKey: 'deployment', order: 4, phaseName: 'Deployment', phaseStatus: 'Open', phasePriority: 'Medium' },
    ],
  },
];

export function getTemplateById(id) {
  return PHASE_TEMPLATES.find((t) => t.id === id) || PHASE_TEMPLATES[0];
}

export function getTemplateOptions() {
  return PHASE_TEMPLATES.map((t) => ({
    value: t.id,
    label: `${t.name} (${t.phases.length} phases)`,
  }));
}
