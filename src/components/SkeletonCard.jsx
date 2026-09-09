import React from 'react';

function SkeletonCard({ lines = 2 }) {
  return (
    <div className="animate-pulse">
      <div className="h-4 bg-gray-200 rounded w-1/2 mb-3" />
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className="h-3 bg-gray-200 rounded mb-2 last:mb-0 w-full"
        />
      ))}
    </div>
  );
}

export default SkeletonCard;

