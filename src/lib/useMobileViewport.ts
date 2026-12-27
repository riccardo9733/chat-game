"use client";

import { useEffect, useState, type CSSProperties } from "react";

/**
 * Sincronizza l'altezza e l'offset verticale del contenitore principale
 * con window.visualViewport quando si apre o chiude la tastiera mobile.
 */
export function useMobileViewport(): CSSProperties | undefined {
  const [viewportStyle, setViewportStyle] = useState<CSSProperties | undefined>(
    undefined
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;

    const updateViewport = () => {
      setViewportStyle({
        height: `${vv.height}px`,
        top: `${vv.offsetTop}px`,
      });
    };

    updateViewport();
    vv.addEventListener("resize", updateViewport);
    vv.addEventListener("scroll", updateViewport);
    return () => {
      vv.removeEventListener("resize", updateViewport);
      vv.removeEventListener("scroll", updateViewport);
    };
  }, []);

  return viewportStyle;
}
