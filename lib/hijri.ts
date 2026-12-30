// Whether to show the Hijri date next to the Gregorian one. Off unless turned on in Settings, and kept
// in the browser like the language. Pages render both; CSS hides .hj unless <html> has data-hijri.
export const HIJRI_KEY = "aqdi-hijri";

export function setHijri(on: boolean) {
  document.documentElement.toggleAttribute("data-hijri", on);
  try {
    if (on) localStorage.setItem(HIJRI_KEY, "1");
    else localStorage.removeItem(HIJRI_KEY);
  } catch {}
}

// Runs in <head> before the first paint, so the Hijri date never pops in late.
export const HIJRI_BOOT = `(function(){try{if(localStorage.getItem("${HIJRI_KEY}")==="1")document.documentElement.setAttribute("data-hijri","")}catch(e){}})()`;
