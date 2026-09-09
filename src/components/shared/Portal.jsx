import { useEffect } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders children on document.body so fixed overlays sit above the app shell / topbar.
 */
export default function Portal({ children, lockScroll = true }) {
  useEffect(() => {
    if (!lockScroll) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lockScroll]);

  return createPortal(children, document.body);
}
