"use client";

import posthog from "posthog-js";
import { useEffect } from "react";

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (!POSTHOG_KEY) {
      return;
    }
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      persistence: "memory",
      person_profiles: "identified_only",
      capture_pageview: true,
      autocapture: false,
      disable_session_recording: true,
      ip: false,
    });
  }, []);

  return <>{children}</>;
}

export function trackEvent(eventName: string, properties?: Record<string, unknown>): void {
  if (!POSTHOG_KEY) {
    return;
  }
  try {
    posthog.capture(eventName, properties);
  } catch {
    // Analytics must never interrupt user flow
  }
}
