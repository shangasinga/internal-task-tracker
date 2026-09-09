import React, { useState } from 'react';

export default function SingleSelect ({ items, placeholder, value, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
  const filteredItems = items.filter(item =>
    item.label.toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  const selectedItem = items.find(item => item.value === value.value);
  
  const handleSelect = (item) => {
    onChange(item);
    setIsOpen(false);
    setSearchTerm('');
  };
  
  return (
    <div className="relative">
      <div 
        className="px-4 py-2 border border-gray-300 w-full rounded-md shadow-sm bg-white text-left cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
        onClick={() => setIsOpen(!isOpen)}
      >
        {selectedItem ? selectedItem.label : placeholder}
      </div>
      
      {isOpen && (
        <div className="absolute z-10 mt-1 w-full bg-white shadow-lg max-h-60 rounded-md py-1 text-base ring-1 ring-black ring-opacity-5 overflow-auto focus:outline-none sm:text-sm">
          <div className="px-3 py-2">
            <input
              type="text"
              className="block w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          
          {filteredItems.length === 0 ? (
            <div className="px-3 py-2 text-gray-500">No options found</div>
          ) : (
            filteredItems.map((item) => (
              <div
                key={item.value}
                className={`px-3 py-2 cursor-pointer hover:bg-indigo-100 ${
                  value === item.value ? 'bg-indigo-100 text-indigo-700' : ''
                }`}
                onClick={() => handleSelect(item)}
              >
                {item.label}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};