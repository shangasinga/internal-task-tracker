import React, { useRef, useState, useEffect } from 'react'

function SelectInputWithOneValue({ items, placeholder='Select...', onChange }) {
    
    const [ selected, setSelected ] = useState(null)
    const [ isOpen, setIsOpen ] = useState(false)
    const wrapperRef = useRef(null)

    const handleSelectedValue = (value) => {
        setSelected(value);
        onChange && onChange(value);
        setIsOpen(false)
    }

    useEffect(() => {
        function handleClickOutside (e) {
            if(wrapperRef.current && !wrapperRef.current.contains(e.target)){
                setIsOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    useEffect(() => {
        function handleKey(e) {
            if(e.key === 'Escape') setIsOpen(false)
        }
        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey)
    }, [])

    const handleRemoveSelect = () => {
        setSelected(null)
        onChange && onChange(null)
    }


  return (
    <div className='w-full relative'>
        <div 
           className='rounded p-2 border flex items-center justify-between cursor-pointer' 
           tabIndex={0}
           role='button'
           onClick={() => setIsOpen(prev => !prev)}
           onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ')  setIsOpen(prev => !prev)}}
        >
            {selected ? (
                <div className='flex items-center gap-2'>
                    <span className='bg-green-100 text-green-700 px-2 py-1 rounded-full text-sm'>
                        {selected}
                    </span>
                    <button 
                        type='button'
                        className='text-green-500 hover:text-green-700'
                        onClick={(e) => { e.stopPropagation(); handleRemoveSelect() }}
                    >
                        &times;
                    </button>
                </div>
                ) : (
                <span className='text-gray-400'>{placeholder}</span>
            )}
            <span className='ml-2'>&#9662;</span>
        </div>
        {isOpen && (
            <ul className='border rounded mt-1 absolute w-full bg-white z-10 max-h-40 overflow-y-hidden'>
                {items.map(item => (
                    <li 
                      key={item.value}
                      className='hover:bg-gray-100 text-sm px-2 py-1'
                      onClick={() => handleSelectedValue(item.value)}
                      >
                        {item.label}
                    </li>
                ))}
            </ul>
        )}
    </div>
  )
}

export default SelectInputWithOneValue