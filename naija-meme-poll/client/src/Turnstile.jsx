import { useEffect, useRef } from "react";

const SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITEKEY || "1x00000000000000000000AA";

let scriptPromise;

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

// onToken(token) is called when the check passes, onToken("") when it expires.
// Change resetKey to get a fresh check (a token only works once).
export default function Turnstile({ onToken, resetKey }) {
  const box = useRef(null);
  const widget = useRef(null);

  useEffect(() => {
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled || !box.current) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: SITE_KEY,
          callback: (token) => onToken(token),
          "expired-callback": () => onToken(""),
          "error-callback": () => onToken(""),
        });
      })
      .catch(() => onToken(""));

    return () => {
      cancelled = true;
      if (widget.current != null && window.turnstile) {
        window.turnstile.remove(widget.current);
        widget.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resetKey && widget.current != null && window.turnstile) {
      window.turnstile.reset(widget.current);
    }
  }, [resetKey]);

  return <div ref={box} className="turnstile" />;
}