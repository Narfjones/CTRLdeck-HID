import React from "react";
import { RefreshCw, Volume2, VolumeX } from "lucide-react";
import type { AudioSessionInfo, AudioTarget, Profile } from "../types";

interface AudioMixerViewProps {
  profile: Profile;
  sliderCount: number;
  sessions: AudioSessionInfo[];
  onRefresh: () => void;
  onAssignToSlider: (sliderIndex: number, target: AudioTarget) => void;
}

function findAssignedSlider(
  profile: Profile,
  sliderCount: number,
  proc: string
): number | null {
  for (let i = 0; i < sliderCount; i++) {
    const ch = profile.sliders[i];
    if (!ch) continue;
    for (const t of ch.targets) {
      if (proc === "__master__" && t.kind === "master") return i;
      if (proc === "__system__" && t.kind === "system_sounds") return i;
      if (t.kind === "app" && t.process_name.toLowerCase() === proc.toLowerCase()) {
        return i;
      }
    }
  }
  return null;
}

export const AudioMixerView: React.FC<AudioMixerViewProps> = ({
  profile,
  sliderCount,
  sessions,
  onRefresh,
  onAssignToSlider,
}) => {
  const buildTarget = (s: AudioSessionInfo): AudioTarget => {
    if (s.process_name === "__master__") return { kind: "master" };
    if (s.process_name === "__system__") return { kind: "system_sounds" };
    return {
      kind: "app",
      process_name: s.process_name,
      display_name: s.display_name,
    };
  };

  return (
    <div className="page-scroll">
      <div className="stage-header">
        <div className="stage-title-group">
          <h2>Active Audio Sessions</h2>
          <p>
            Pre-cached WASAPI sessions updated off the hot path — click any
            channel button to route an application directly to a hardware fader.
          </p>
        </div>
        <button type="button" className="btn" onClick={onRefresh}>
          <RefreshCw size={13} /> Rescan Sessions
        </button>
      </div>

      <div className="sessions-table">
        {sessions.map((s) => {
          const owner = findAssignedSlider(profile, sliderCount, s.process_name);
          const volPct = Math.round(s.volume * 100);
          const peakPct = Math.round(s.peak * 100);
          return (
            <div key={s.process_name} className="session-card">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {s.muted ? (
                  <VolumeX size={16} color="var(--danger)" />
                ) : (
                  <Volume2
                    size={16}
                    color={s.active ? "var(--accent)" : "var(--text-muted)"}
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 13,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {s.display_name}
                  </div>
                  <div
                    className="mono"
                    style={{ fontSize: 10, color: "var(--text-muted)" }}
                  >
                    {s.process_name}
                    {s.pid ? ` · PID ${s.pid}` : ""}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div className="meter-bar-h">
                  <div
                    className="meter-bar-h-fill"
                    style={{ width: `${peakPct}%` }}
                  />
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 10,
                    color: "var(--text-muted)",
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>{s.active ? "AUDIO ACTIVE" : "IDLE"}</span>
                  <span>PEAK {peakPct}%</span>
                </div>
              </div>

              <div
                className="mono"
                style={{
                  textAlign: "right",
                  fontSize: 15,
                  fontWeight: 700,
                  color: s.muted ? "var(--danger)" : "var(--text-primary)",
                }}
              >
                {s.muted ? "MUTED" : `${volPct}%`}
              </div>

              <div className="segmented">
                {Array.from({ length: sliderCount }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={owner === idx ? "active" : ""}
                    onClick={() => onAssignToSlider(idx, buildTarget(s))}
                    title={`Route ${s.display_name} to Slider ${idx + 1}`}
                  >
                    CH{idx + 1}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
