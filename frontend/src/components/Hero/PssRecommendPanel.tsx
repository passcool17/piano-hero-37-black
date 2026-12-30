import { useCallback, useEffect, useRef, useState } from "react";
import { currentLang } from "../../i18n";
import { currentBuiltinSong } from "../../songs/builtinSongs";
import { useAppStore } from "../../store/useAppStore";
import { pssPanelEnabled, recommendPss, setPssPanelEnabled } from "../../utils/pssRecommendations";

const T = {
  fr: {
    title: "Réglages conseillés PSS-A50",
    voice: "Sonorité",
    button: "Bouton",
    octave: "Octave",
    volume: "Volume",
    volumeHint: "défaut 13, plage 00–15",
    arp: "Arpège",
    arpHint: "éteint (AoF) — bouton [ARPEGGIO]",
    motion: "Motion Effect",
    motionHint: "éteint : ne pas maintenir [MOTION EFFECT]",
    ok: "OK",
    hide: "Ne plus afficher",
    note: "Le décompte commence après OK.",
  },
  en: {
    title: "Recommended PSS-A50 settings",
    voice: "Voice",
    button: "Button",
    octave: "Octave",
    volume: "Volume",
    volumeHint: "default 13, range 00–15",
    arp: "Arpeggio",
    arpHint: "off (AoF) — [ARPEGGIO] button",
    motion: "Motion Effect",
    motionHint: "off: do not hold [MOTION EFFECT]",
    ok: "OK",
    hide: "Don't show again",
    note: "The countdown starts after OK.",
  },
};

export function PssRecommendPanel() {
  const doc = useAppStore((s) => s.document);
  const play = useAppStore((s) => s.play);
  const [open, setOpen] = useState(false);
  const [songId, setSongId] = useState<string | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const lang = currentLang() === "fr" ? "fr" : "en";
  const t = T[lang];

  useEffect(() => {
    const onSong = () => {
      const id = currentBuiltinSong()?.id ?? null;
      setSongId(id);
      const show = pssPanelEnabled();
      setOpen(show);
      (window as unknown as { __pssPanelOpen?: boolean }).__pssPanelOpen = show;
    };
    window.addEventListener("piano-hero-song", onSong);
    return () => window.removeEventListener("piano-hero-song", onSong);
  }, []);

  useEffect(() => {
    (window as unknown as { __pssPanelOpen?: boolean }).__pssPanelOpen = open;
    if (open) {
      const focusOk = () => okRef.current?.focus();
      focusOk();
      requestAnimationFrame(focusOk);
      window.setTimeout(focusOk, 50);
    }
  }, [open]);

  const closeAndStart = useCallback(
    (hide: boolean) => {
      if (hide) setPssPanelEnabled(false);
      setOpen(false);
      (window as unknown as { __pssPanelOpen?: boolean }).__pssPanelOpen = false;
      play();
    },
    [play]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAndStart(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeAndStart]);

  if (!open || !doc) return null;
  const rec = recommendPss(songId);
  const voiceNo = String(rec.voice.no).padStart(3, "0");

  return (
    <div
      data-testid="pss-recommend"
      data-voice={String(rec.voice.no)}
      data-voice-name={rec.voice.name}
      data-song={songId ?? ""}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pss-recommend-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2400,
        background: "rgba(0,0,0,0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
      }}
    >
      <div
        style={{
          width: "min(420px, 100%)",
          maxHeight: "92vh",
          overflow: "auto",
          background: "#050505",
          color: "#f4f4f5",
          border: "1px solid rgba(255,212,82,0.45)",
          borderRadius: 14,
          boxShadow: "0 0 28px rgba(255,212,82,0.18)",
          padding: "14px 16px 12px",
        }}
      >
        <h2 id="pss-recommend-title" style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 800 }}>
          {t.title}
        </h2>
        <dl
          style={{
            margin: 0,
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            gap: "6px 12px",
            fontSize: 14,
          }}
        >
          <dt style={{ color: "#d4d4d8" }}>{t.voice}</dt>
          <dd style={{ margin: 0, fontWeight: 700 }}>
            {voiceNo} · {rec.voice.name}
          </dd>
          <dt style={{ color: "#d4d4d8" }}>{t.button}</dt>
          <dd style={{ margin: 0 }}>[{rec.voice.button}]</dd>
          <dt style={{ color: "#d4d4d8" }}>{t.octave}</dt>
          <dd style={{ margin: 0 }}>{rec.octave}</dd>
          <dt style={{ color: "#d4d4d8" }}>{t.volume}</dt>
          <dd style={{ margin: 0 }}>
            {rec.volume} <span style={{ color: "#a1a1aa" }}>({t.volumeHint})</span>
          </dd>
          <dt style={{ color: "#d4d4d8" }}>{t.arp}</dt>
          <dd style={{ margin: 0 }}>{t.arpHint}</dd>
          <dt style={{ color: "#d4d4d8" }}>{t.motion}</dt>
          <dd style={{ margin: 0 }}>{t.motionHint}</dd>
        </dl>
        <p style={{ margin: "8px 0 10px", fontSize: 12, color: "#a1a1aa" }}>{t.note}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            data-testid="pss-recommend-hide"
            onClick={() => closeAndStart(true)}
            style={{
              minHeight: 40,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.22)",
              background: "#141414",
              color: "#f4f4f5",
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {t.hide}
          </button>
          <button
            ref={okRef}
            type="button"
            data-testid="pss-recommend-ok"
            onClick={() => closeAndStart(false)}
            style={{
              minHeight: 40,
              padding: "0 16px",
              borderRadius: 8,
              border: "none",
              background: "#ffd452",
              color: "#111",
              fontWeight: 800,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {t.ok}
          </button>
        </div>
      </div>
    </div>
  );
}
