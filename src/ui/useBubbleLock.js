import React from "react";

// antd's useBubbleLock (antd/es/checkbox/useBubbleLock.js), used by its Checkbox and Radio: a click on
// the option's label is followed by the browser's own click on the input; antd stops that second
// click from bubbling, so a clickable ancestor (menu item, card, table row) sees one click, as it
// did with antd. The input's own onClick still runs for it.
const raf = (cb) =>
  typeof window !== "undefined" && window.requestAnimationFrame ? window.requestAnimationFrame(cb) : setTimeout(cb, 16);
const caf = (id) =>
  typeof window !== "undefined" && window.cancelAnimationFrame ? window.cancelAnimationFrame(id) : clearTimeout(id);

export default function useBubbleLock(onInputClickProp) {
  const lock = React.useRef(null);
  const clear = () => {
    if (lock.current !== null) caf(lock.current);
    lock.current = null;
  };
  const onLabelClick = () => {
    clear();
    lock.current = raf(() => {
      lock.current = null;
    });
  };
  const onInputClick = (e) => {
    if (lock.current !== null) {
      e.stopPropagation();
      clear();
    }
    if (onInputClickProp) onInputClickProp(e);
  };
  return [onLabelClick, onInputClick];
}
