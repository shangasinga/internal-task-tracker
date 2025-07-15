// src/components/OrderStatusBadge.jsx
import React from 'react';

const OrderStatusBadge = ({ status }) => {
  const statusConfig = {
    pending: { text: 'Pending', color: 'bg-gray-100 text-gray-800' },
    approved: { text: 'Approved', color: 'bg-blue-100 text-blue-800' },
    processing: { text: 'Processing', color: 'bg-amber-100 text-amber-800' },
    delivered: { text: 'Delivered', color: 'bg-green-100 text-green-800' },
    rejected: { text: 'Rejected', color: 'bg-red-100 text-red-800' },
  };

  const config = statusConfig[status] || statusConfig.pending;

  return (
    <span className={`px-3 py-1 inline-flex text-xs leading-4 font-semibold rounded-full ${config.color}`}>
      {config.text}
    </span>
  );
};

export default OrderStatusBadge;