import { LucideProvider } from "lucide-react";
import { useLayoutEffect, type ReactNode } from "react";
import { useDisplaySettings } from "./useTheme";

export interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const { theme, density, readingPane } = useDisplaySettings();

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-density", density);
    root.setAttribute("data-reading-pane", readingPane);
  }, [theme, density, readingPane]);

  return (
    <LucideProvider size={20} strokeWidth={1.75}>
      {children}
    </LucideProvider>
  );
}
