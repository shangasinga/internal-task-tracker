import React from 'react';

function SkeletonTable({ rows = 3, cols = 4 }) {
  const rowArray = Array.from({ length: rows });
  const colArray = Array.from({ length: cols });

  return (
    <div className="animate-pulse space-y-2">
      {rowArray.map((_, rowIndex) => (
        <div key={rowIndex} className="flex gap-3">
          {colArray.map((__, colIndex) => (
            <div
              key={colIndex}
              className="h-3 bg-gray-200 rounded flex-1"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export default SkeletonTable;

