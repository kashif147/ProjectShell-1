import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Kit classes use the `tw-` prefix (tailwind.config.js). Custom theme names are registered so
// `cn()` knows which classes conflict (e.g. tw-shadow-pop vs tw-shadow-[...]).
const twMerge = extendTailwindMerge({
  prefix: "tw-",
  extend: {
    classGroups: {
      shadow: [{ shadow: ["card", "overlay", "pop", "tile", "tile-hover", "selected"] }],
      rounded: [{ rounded: ["control", "menu", "card"] }],
      "font-size": [{ text: ["ps-xs", "ps-sm", "ps-base", "ps-md", "ps-lg", "ps-xl", "ps-2xl"] }],
      h: [{ h: ["topbar", "control", "control-sm", "control-lg", "row"] }],
      "min-h": [{ "min-h": ["control", "row"] }],
      w: [{ w: ["nav", "rail", "drawer-s", "drawer-m", "drawer-l", "modal-s", "modal-m", "modal-l"] }],
      "bg-image": [{ bg: ["shell-top", "shell-nav", "launcher"] }],
    },
  },
});

/** Join class names and let later Tailwind classes override earlier conflicting ones (shadcn/ui `cn`). */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
