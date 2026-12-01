import { SessionProvider } from "./auth";
import { Shell } from "./shell/Shell";
import { ThemeProvider } from "./theme";

export function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <Shell />
      </SessionProvider>
    </ThemeProvider>
  );
}
