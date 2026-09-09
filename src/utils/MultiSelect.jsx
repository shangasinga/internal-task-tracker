import { useState } from "react";

export default function MultiSelect ({ items, placeholder, value, onChange }){
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    
    const filteredItems = items.filter(item =>
      item.label.toLowerCase().includes(searchTerm.toLowerCase())
    );
    
    const selectedItems = items.filter(item => value.includes(item.value));
    
    const handleSelect = (item) => {
      if (value.includes(item.value)) {
        onChange(value.filter(v => v !== item.value));
      } else {
        onChange([...value, item.value]);
      }
    };
    
    const removeItem = (itemValue, e) => {
      e.stopPropagation();
      onChange(value.filter(v => v !== itemValue));
    };
    
    return (
      <div className="relative">
        <div 
          className="px-4 py-2 border border-gray-300 w-full rounded-md shadow-sm bg-white text-left cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 min-h-[42px]"
          onClick={() => setIsOpen(!isOpen)}
        >
          {selectedItems.length === 0 ? (
            <span className="text-gray-400">{placeholder}</span>
          ) : (
            <div className="flex flex-wrap gap-2">
              {selectedItems.map(item => (
                <span 
                  key={item.value} 
                  className="inline-flex items-center px-2 py-1 rounded-md text-sm font-medium bg-indigo-100 text-indigo-700"
                >
                  {item.label}
                  <button 
                    type="button"
                    className="ml-1.5 rounded-full flex-shrink-0 text-indigo-500 hover:bg-indigo-200 hover:text-indigo-900 focus:outline-none"
                    onClick={(e) => removeItem(item.value, e)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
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
                    value.includes(item.value) ? 'bg-indigo-100 text-indigo-700' : ''
                  }`}
                  onClick={() => handleSelect(item)}
                >
                  <input
                    type="checkbox"
                    className="mr-2"
                    checked={value.includes(item.value)}
                    readOnly
                  />
                  {item.label}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  };