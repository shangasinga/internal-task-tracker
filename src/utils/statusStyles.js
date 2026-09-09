export const getPriorityColor = (priority) => {
  const priorityLower = (priority || '').toLowerCase().trim();
  if (priorityLower === 'high' || priorityLower === 'critical') {
    return 'text-red-600 bg-red-100';
  }
  if (priorityLower === 'medium') {
    return 'text-yellow-600 bg-yellow-100';
  }
  return 'text-green-600 bg-green-100';
};

export const getStatusColor = (status) => {
  const statusLower = (status || '').toLowerCase().trim();
  if (statusLower === 'completed' || statusLower === 'complete') {
    return 'text-green-600 bg-green-100';
  }
  if (statusLower === 'in progress' || statusLower === 'in-progress') {
    return 'text-yellow-600 bg-yellow-100';
  }
  if (statusLower === 'deferred' || statusLower === 'on-hold') {
    return 'text-gray-600 bg-gray-100';
  }
  return 'text-blue-600 bg-blue-100';
};

