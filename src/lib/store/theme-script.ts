export const THEME_KEY = "briefready.theme";

/** Runs before the first paint so a dark theme does not flash white. Light is the default. It follows the computer only when the user chose that. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
