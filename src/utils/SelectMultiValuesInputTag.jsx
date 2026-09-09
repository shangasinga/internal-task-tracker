import React, { useRef, useState, useEffect } from "react";

export default function SelectMultiValuesInputTag({ items = [], placeholder = "Select...", onChange, maxSelected, selectAllOnFilter = true }) {
  const [selected, setSelected] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [query, setQuery] = useState("");
  const wrapperRef = useRef(null);
  const listRef = useRef(null);

  // Derived list after applying search filter
  const filteredItems = items.filter((it) => it.label.toLowerCase().includes(query.trim().toLowerCase()));

  const isSelected = (value) => selected.includes(value);

  // Toggle single item
  const toggleItem = (value) => {
    setSelected((prev) => {
      const exists = prev.includes(value);
      let next;
      if (exists) next = prev.filter((v) => v !== value);
      else {
        if (typeof maxSelected === "number" && prev.length >= maxSelected) return prev;
        next = [...prev, value];
      }
      onChange && onChange(next);
      return next;
    });
  };

  // Remove a specific value
  const removeValue = (value) => {
    setSelected((prev) => {
      const next = prev.filter((v) => v !== value);
      onChange && onChange(next);
      return next;
    });
  };

  // Select all (applies to filtered list if selectAllOnFilter true)
  const selectAll = () => {
    setSelected((prev) => {
      const base = selectAllOnFilter ? filteredItems.map((i) => i.value) : items.map((i) => i.value);
      // Respect maxSelected
      let next = Array.from(new Set([...prev, ...base]));
      if (typeof maxSelected === "number" && next.length > maxSelected) {
        // try to keep existing then fill until limit
        const keep = prev.slice(0, maxSelected);
        next = Array.from(new Set([...keep, ...base])).slice(0, maxSelected);
      }
      onChange && onChange(next);
      return next;
    });
  };

  // Deselect all visible (filtered) or all
  const deselectAll = () => {
    setSelected((prev) => {
      const baseVals = selectAllOnFilter ? filteredItems.map((i) => i.value) : items.map((i) => i.value);
      const next = prev.filter((v) => !baseVals.includes(v));
      onChange && onChange(next);
      return next;
    });
  };

  const clearAll = (e) => {
    e?.stopPropagation();
    setSelected([]);
    onChange && onChange([]);
  };

  // Click outside closes dropdown
  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard nav
  useEffect(() => {
    function handleKey(e) {
      if (!isOpen) {
        if (e.key === "ArrowDown" || e.key === "Enter") {
          setIsOpen(true);
          setHighlighted(0);
        }
        if (e.key === "Backspace" && selected.length) {
          setSelected((prev) => {
            const next = prev.slice(0, prev.length - 1);
            onChange && onChange(next);
            return next;
          });
        }
        return;
      }

      if (e.key === "Escape") setIsOpen(false);
      else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlighted((hi) => Math.min(hi + 1, filteredItems.length - 1));
        scrollToHighlighted();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlighted((hi) => Math.max(hi - 1, 0));
        scrollToHighlighted();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const item = filteredItems[highlighted];
        if (item) toggleItem(item.value);
      }
    }

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, highlighted, filteredItems, selected]);

  const scrollToHighlighted = () => {
    const list = listRef.current;
    if (!list) return;
    const el = list.children[highlighted];
    if (el) {
      const elTop = el.offsetTop;
      const elBottom = elTop + el.offsetHeight;
      if (elTop < list.scrollTop) list.scrollTop = elTop;
      else if (elBottom > list.scrollTop + list.clientHeight) list.scrollTop = elBottom - list.clientHeight;
    }
  };

  // Helper to determine if all filtered are selected
  const allFilteredSelected = filteredItems.length > 0 && filteredItems.every((it) => selected.includes(it.value));

  return (
    <div className="w-full relative" ref={wrapperRef}>
      <div
        className="rounded p-2 border flex items-center justify-between cursor-pointer min-h-[44px]"
        tabIndex={0}
        role="button"
        onClick={() => setIsOpen((p) => !p)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setIsOpen((p) => !p);
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="flex-1 flex items-center gap-2 flex-wrap">
          {selected.length ? (
            selected.map((val) => {
              const item = items.find((it) => it.value === val) || { label: val };
              return (
                <span key={val} className="bg-blue-100 text-blue-700 px-2 py-1 rounded-full text-sm flex items-center gap-2">
                  <span>{item.label}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeValue(val);
                    }}
                    className="ml-1 text-blue-500 hover:text-blue-700"
                  >
                    &times;
                  </button>
                </span>
              );
            })
          ) : (
            <span className="text-gray-400">{placeholder}</span>
          )}
        </div>

        <div className="ml-2 flex items-center gap-2">
          {selected.length > 0 && (
            <button type="button" onClick={clearAll} className="text-sm text-gray-500 hover:text-gray-700" aria-label="Clear all selected">
              Clear
            </button>
          )}
          <span className="ml-2">&#9662;</span>
        </div>
      </div>

      {isOpen && (
        <div className="border rounded mt-1 absolute w-full bg-white z-10 max-h-60 overflow-hidden shadow-md">
          {/* Search + select all header */}
          <div className="p-2 border-b flex items-center gap-2">
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlighted(0);
              }}
              placeholder="Search..."
              className="flex-1 px-2 py-1 border rounded text-sm"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => (allFilteredSelected ? deselectAll() : selectAll())}
                className="text-sm text-gray-600 hover:text-gray-800"
              >
                {allFilteredSelected ? "Deselect" : "Select all"}
              </button>
            </div>
          </div>

          <ul ref={listRef} role="listbox" aria-multiselectable={true} className="max-h-44 overflow-y-auto">
            {filteredItems.length === 0 && <li className="px-2 py-2 text-sm text-gray-500">No options</li>}

            {filteredItems.map((item, idx) => {
              const selectedCls = isSelected(item.value) ? "bg-blue-50" : "";
              const highlightedCls = idx === highlighted ? "bg-gray-100" : "";
              return (
                <li
                  key={item.value}
                  role="option"
                  aria-selected={isSelected(item.value)}
                  className={`cursor-pointer hover:bg-gray-100 text-sm px-2 py-2 flex justify-between items-center ${selectedCls} ${highlightedCls}`}
                  onClick={() => toggleItem(item.value)}
                  onMouseEnter={() => setHighlighted(idx)}
                >
                  <div className="flex items-center gap-2">
                    <input type="checkbox" readOnly tabIndex={-1} checked={isSelected(item.value)} className="form-checkbox" />
                    <span>{item.label}</span>
                  </div>
                  {isSelected(item.value) && <span className="text-xs text-gray-500">Selected</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
