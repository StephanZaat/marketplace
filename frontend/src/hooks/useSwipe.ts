import { TouchEvent, useRef } from "react";

const MIN_DISTANCE = 50;

/** Touch handlers for swiping sideways. `onSwipe` gets 1 for the next item and -1 for the previous. */
export function useSwipe(onSwipe: (step: 1 | -1) => void) {
  const startX = useRef<number | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => { startX.current = e.touches[0].clientX; },
    onTouchEnd: (e: TouchEvent) => {
      if (startX.current === null) return;
      const distance = e.changedTouches[0].clientX - startX.current;
      startX.current = null;
      if (Math.abs(distance) >= MIN_DISTANCE) onSwipe(distance < 0 ? 1 : -1);
    },
  };
}
