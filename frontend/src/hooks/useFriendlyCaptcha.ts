import { useCallback, useEffect, useRef, useState } from "react";
import { FriendlyCaptchaSDK, WidgetHandle } from "@friendlycaptcha/sdk";

const SITEKEY = import.meta.env.VITE_FRIENDLY_CAPTCHA_SITEKEY ?? "";
const WAIT_MS = 30_000; // it may ask for a click

/**
 * Put `containerRef` on an empty element. `takeResponse` waits until the captcha is
 * solved (`waiting` is true meanwhile) and resets it: every response is accepted only once.
 */
export function useFriendlyCaptcha() {
  const [container, containerRef] = useState<HTMLElement | null>(null);
  const widgetRef = useRef<WidgetHandle | null>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!SITEKEY || !container) return;
    const widget = new FriendlyCaptchaSDK().createWidget({
      element: container, sitekey: SITEKEY, apiEndpoint: "global", startMode: "auto",
    });
    widgetRef.current = widget;
    return () => { widget.destroy(); widgetRef.current = null; };
  }, [container]);

  const takeResponse = useCallback(async (): Promise<string | null> => {
    const widget = widgetRef.current;
    if (!widget) return null; // no captcha in this environment
    let response: string | null;
    if (widget.getState() === "completed") {
      response = widget.getResponse();
    } else {
      setWaiting(true);
      response = await solved(widget);
      setWaiting(false);
    }
    widget.reset();
    return response;
  }, []);

  return { containerRef, takeResponse, waiting };
}

/** The response once the captcha is solved, or null when that takes too long. */
function solved(widget: WidgetHandle): Promise<string | null> {
  return new Promise((resolve) => {
    const done = (response: string | null) => {
      clearTimeout(timer);
      widget.removeEventListener("frc:widget.complete", onComplete);
      resolve(response);
    };
    const onComplete = () => done(widget.getResponse());
    const timer = setTimeout(() => done(null), WAIT_MS);
    widget.addEventListener("frc:widget.complete", onComplete);
    if (["reset", "unactivated", "expired", "error"].includes(widget.getState())) widget.start();
  });
}
