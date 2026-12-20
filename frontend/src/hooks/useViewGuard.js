import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

// A completion may update shared data, but only the initiating view may redirect.
export function useViewGuard() {
  const { key } = useLocation();
  const view = useRef(null);
  useLayoutEffect(() => {
    const token = {};
    view.current = token;
    return () => {
      view.current = null;
    };
  }, [key]);
  return () => {
    const token = view.current;
    const href = window.location.href;
    const historyKey = window.history.state?.key;
    return () =>
      token !== null &&
      view.current === token &&
      window.location.href === href &&
      window.history.state?.key === historyKey;
  };
}
