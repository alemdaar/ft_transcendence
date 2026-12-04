import { useEffect, useState } from "react";

const storageKey = "studypeer-theme";

export default function useTheme() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem(storageKey, darkMode ? "dark" : "light");
    } catch {
      return;
    }
  }, [darkMode]);

  return [darkMode, setDarkMode];
}
