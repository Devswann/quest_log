"use client";

import { useSyncExternalStore } from "react";

// Keep in step with the "Phone layout" media query in app/globals.css.
// The second half keeps a phone held sideways in the phone layout.
const PHONE_QUERY = "(max-width: 700px), (max-height: 500px) and (pointer: coarse)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// False in the prebuilt page, then correct as soon as the app starts.
export function usePhoneLayout() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}
