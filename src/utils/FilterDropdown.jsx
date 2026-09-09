import React from 'react'
import { useState, useEffect, useRef } from 'react';
import { FunnelIcon, ArrowDownIcon  } from '@heroicons/react/16/solid';


function FilterDropdown({ options, onSelect }) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef();

    useEffect(() => {
        function handleClickOutside(e) {
            if(containerRef.current && !containerRef.current.contains(e.target)){
                setIsOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])
    
  return (
    <div className='relative inline-block text-left' ref={containerRef}>
        <button
            onClick={() => {setIsOpen(o => !o)}}
            className='px-3 py-2 rounded-md shadow-sm bg-white hover:bg-indigo-50 border border-indigo-300 flex gap-2 items-center'
        >
            <FunnelIcon className="h-5 w-5 text-sm font-medium text-indigo-600 hover:text-indigo-500" />
            <ArrowDownIcon className="h-4 w-4 ml-1 text-sm font-medium text-indigo-600 hover:text-indigo-500" />
         </button>
         {isOpen && (
            <div className='origin-top-right absolute right-0 mt-2 w-40 rounded-md shadow-lg bg-white ring-1 ring-indigo-600 ring-opacity-5 z-10'>
                <ul className='py-1'>
                    {options.map(opt => (
                        <li key={opt.value}>
                            <button 
                                onClick={() => {
                                    onSelect(opt.value)
                                    setIsOpen(false)
                                }}
                             className='w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50'>
                                {opt.label}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
         )}
    </div>
  )
}

export default FilterDropdown