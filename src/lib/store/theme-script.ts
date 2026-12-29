export const THEME_KEY = "briefready.theme";

/** Runs before the first paint so a dark theme does not flash white. Without a saved choice the theme follows the computer. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
