import { HandToggle } from "../Transport/HandToggle";
import { useCallback, useEffect, useRef, useState } from "react";
import { currentLang } from "../../i18n";
import { pssTuningText, tuningOf } from "../../utils/tuning";
import { currentBuiltinSong } from "../../songs/builtinSongs";
import { useAppStore } from "../../store/useAppStore";
import {
  applyPssVoice,
  findPssOutput,
  getSharedMidiAccess,
  pssPanelEnabled,
  recommendPss,
  setPssPanelEnabled,
  watchPssMidi,
} from "../../utils/pssRecommendations";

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
    apply: "Appliquer au clavier",
    applyHint:
      "La réception Program Change doit être activée (Pon) : maintenir [SHIFT] et appuyer sur la touche PROGRAM CHANGE, puis [+] (mode d’emploi p. 12). La référence MIDI p. 4 indique que Program Change et Bank Select sont reçus. La p. 2 précise toutefois que la sonorité jouée au clavier est conservée et ne change pas.",
    sent: "Messages envoyés au PSS-A50.",
    noOutput: "Aucun PSS-A50 branché en MIDI.",
    plugged: "Clavier MIDI détecté. Touchez Appliquer au clavier.",
    details: "Détails",
    unsupported: "Ce navigateur ne permet pas le MIDI.",
    error: "Envoi MIDI impossible.",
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
    apply: "Apply to keyboard",
    applyHint:
      "Program Change receive must be on (Pon): hold [SHIFT], press the PROGRAM CHANGE key, then [+] (Owner's Manual p.12). MIDI Reference p.4 lists Program Change and Bank Select as received. Page 2 also says the voice played from the keyboard is maintained and does not change.",
    sent: "Messages sent to the PSS-A50.",
    noOutput: "No PSS-A50 MIDI output found.",
    plugged: "MIDI keyboard detected. Tap Apply to keyboard.",
    details: "Details",
    unsupported: "This browser does not support MIDI.",
    error: "Could not send MIDI.",
  },
};

export function PssRecommendPanel() {
  const doc = useAppStore((s) => s.document);
  const play = useAppStore((s) => s.play);
  const [open, setOpen] = useState(false);
  const [songId, setSongId] = useState<string | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const [applyMsg, setApplyMsg] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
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
    window.addEventListener("ph37b-song", onSong);
    return () => window.removeEventListener("ph37b-song", onSong);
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

  useEffect(() => {
    if (!open) return;
    let stop = () => {};
    let cancelled = false;
    void watchPssMidi(() => {
      void getSharedMidiAccess().then((access) => {
        if (!access || cancelled) return;
        if (findPssOutput(access)) {
          setApplyMsg((msg) => (msg === t.noOutput ? t.plugged : msg));
        }
      });
    }).then((unsub) => {
      if (cancelled) unsub();
      else stop = unsub;
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, t.noOutput, t.plugged]);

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
          width: "min(520px, 100%)",
          maxHeight: "92vh",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          background: "#050505",
          color: "#f4f4f5",
          border: "1px solid rgba(255,212,82,0.45)",
          borderRadius: 14,
          boxShadow: "0 0 28px rgba(255,212,82,0.18)",
          padding: "14px 16px 12px",
        }}
      >
        <div style={{ overflow: "auto", minHeight: 0 }}>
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
            <dt style={{ color: "#d4d4d8" }}>{lang === "fr" ? "Accordage" : "Tuning"}</dt>
            <dd
              data-testid="pss-recommend-tuning"
              data-tuning={tuningOf(doc)}
              style={{ margin: 0, fontWeight: 700, color: "#ffd452" }}
            >
              {pssTuningText(tuningOf(doc), lang)}
            </dd>
            <dt style={{ color: "#d4d4d8" }}>{t.volume}</dt>
            <dd style={{ margin: 0 }}>
              {rec.volume} <span style={{ color: "#a1a1aa" }}>({t.volumeHint})</span>
            </dd>
            <dt style={{ color: "#d4d4d8" }}>{t.arp}</dt>
            <dd style={{ margin: 0 }}>{t.arpHint}</dd>
            <dt style={{ color: "#d4d4d8" }}>{t.motion}</dt>
            <dd style={{ margin: 0 }}>{t.motionHint}</dd>
          </dl>
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
              {lang === "fr" ? "Mains" : "Hands"}
            </div>
            <HandToggle place="recommend" />
          </div>
          <p style={{ margin: "8px 0 6px", fontSize: 12, color: "#a1a1aa" }}>{t.note}</p>
          <button
            type="button"
            data-testid="pss-recommend-details"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
            style={{
              display: "block",
              margin: "0 0 6px",
              padding: "4px 0",
              border: "none",
              background: "transparent",
              color: "#ffd452",
              fontWeight: 700,
              fontFamily: "inherit",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t.details}
          </button>
          {detailsOpen && (
            <p
              data-testid="pss-recommend-pc-note"
              style={{ margin: "0 0 10px", fontSize: 12, color: "#d4d4d8" }}
            >
              {t.applyHint}
            </p>
          )}
          {applyMsg && (
            <p
              role="status"
              data-testid="pss-recommend-apply-status"
              style={{ margin: "0 0 8px", fontSize: 12 }}
            >
              {applyMsg}
            </p>
          )}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            flexWrap: "wrap",
            paddingTop: 8,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            data-testid="pss-recommend-apply"
            onClick={() => {
              void applyPssVoice(rec.voice).then((result) => {
                setApplyMsg(
                  result === "sent"
                    ? t.sent
                    : result === "no-output"
                      ? t.noOutput
                      : result === "unsupported"
                        ? t.unsupported
                        : t.error
                );
              });
            }}
            style={{
              minHeight: 40,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid rgba(255,212,82,0.55)",
              background: "#141414",
              color: "#ffd452",
              fontWeight: 700,
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {t.apply}
          </button>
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
