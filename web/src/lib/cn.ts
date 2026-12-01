import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["xs", "sm", "md", "lg", "xl", "2xl"],
      radius: ["sm", "md", "lg", "xl", "pill"],
      shadow: ["sm", "md", "lg"],
    },
    classGroups: {
      z: [
        {
          z: [
            "above",
            "header",
            "sticky",
            "inline",
            "card",
            "scrim",
            "drawer",
            "tooltip",
            "compose",
            "popup",
            "overlay",
            "menu",
            "skip",
            "modal",
          ],
        },
      ],
    },
  },
  override: {
    conflictingClassGroups: { "font-size": [] },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
