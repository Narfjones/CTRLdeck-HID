import React, { useEffect, useRef, useState } from "react";
import { Headphones, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import type { DiscordStatus, NowPlayingInfo } from "../types";

interface NowPlayingTickerProps {
  nowPlaying: NowPlayingInfo;
  discord: DiscordStatus;
  onTransport: (action: "prev" | "play_pause" | "next") => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const NowPlayingTicker: React.FC<NowPlayingTickerProps> = ({
  nowPlaying,
  discord,
  onTransport,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const [shouldScroll, setShouldScroll] = useState(false);

  const trackLine = nowPlaying.active
    ? nowPlaying.artist && nowPlaying.title
      ? `${nowPlaying.artist} — ${nowPlaying.title}`
      : nowPlaying.title || nowPlaying.artist
    : "";

  useEffect(() => {
    const checkOverflow = () => {
      const vp = viewportRef.current;
      const textEl = measureRef.current;
      if (!vp || !textEl) {
        setShouldScroll(false);
        return;
      }
      setShouldScroll(textEl.scrollWidth > vp.clientWidth + 4);
    };
    checkOverflow();
    const ro = new ResizeObserver(checkOverflow);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [trackLine]);

  const discordLocation = (() => {
    if (!discord.running) return "Discord · Offline";
    if (!discord.in_voice) return "Discord · Idle";
    if (discord.server_name && discord.channel_name) {
      return `${discord.server_name} / ${discord.channel_name}`;
    }
    if (discord.channel_name) return discord.channel_name;
    return "Voice Connected";
  })();

  const hasDuration = nowPlaying.active && nowPlaying.duration_ms > 0;

  return (
    <footer className="ticker-bar" aria-label="Now Playing and Discord Status">
      {/* Left: Winamp Transport + Scrolling LCD Now Playing Ticker */}
      <div className="ticker-media">
        <div className="ticker-controls" role="group" aria-label="Media controls">
          <button
            type="button"
            className="ticker-btn"
            onClick={() => onTransport("prev")}
            title="Previous track"
            aria-label="Previous track"
          >
            <SkipBack size={11} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`ticker-btn ${nowPlaying.playing ? "active" : ""}`}
            onClick={() => onTransport("play_pause")}
            title={nowPlaying.playing ? "Pause" : "Play"}
            aria-label={nowPlaying.playing ? "Pause" : "Play"}
          >
            {nowPlaying.playing ? (
              <Pause size={11} fill="currentColor" />
            ) : (
              <Play size={11} fill="currentColor" />
            )}
          </button>
          <button
            type="button"
            className="ticker-btn"
            onClick={() => onTransport("next")}
            title="Next track"
            aria-label="Next track"
          >
            <SkipForward size={11} fill="currentColor" />
          </button>
        </div>

        <div className="ticker-lcd">
          <span
            className={`ticker-play-pip ${
              nowPlaying.playing ? "playing" : nowPlaying.active ? "paused" : ""
            }`}
            aria-hidden="true"
          />

          <div
            ref={viewportRef}
            className="ticker-marquee-viewport"
            title={trackLine || "No media playing"}
          >
            <span
              ref={measureRef}
              className="ticker-measure"
              aria-hidden="true"
            >
              {trackLine}
            </span>

            {!nowPlaying.active ? (
              <span className="ticker-idle">NO MEDIA PLAYING</span>
            ) : shouldScroll ? (
              <div className="ticker-marquee-track">
                <span className="ticker-text">{trackLine}</span>
                <span className="ticker-sep" aria-hidden="true">
                  •••
                </span>
                <span className="ticker-text" aria-hidden="true">
                  {trackLine}
                </span>
                <span className="ticker-sep" aria-hidden="true">
                  •••
                </span>
              </div>
            ) : (
              <span className="ticker-text">{trackLine}</span>
            )}
          </div>

          {nowPlaying.active && nowPlaying.source_app && (
            <span className="ticker-source">{nowPlaying.source_app}</span>
          )}
          {hasDuration && (
            <span className="ticker-time">
              {formatTime(nowPlaying.position_ms)}/
              {formatTime(nowPlaying.duration_ms)}
            </span>
          )}
        </div>
      </div>

      {/* Right: Discord Server / Voice Channel + Screen Share Radio Lamp */}
      <div className="ticker-discord">
        <div
          className={`discord-lcd ${discord.in_voice ? "in-voice" : ""}`}
          title={discordLocation}
        >
          <Headphones size={12} className="discord-icon" />
          <span className="discord-channel">{discordLocation}</span>
        </div>

        <div
          className={`share-radio ${discord.screen_sharing ? "live" : ""}`}
          role="status"
          aria-label={
            discord.screen_sharing
              ? "Discord screen share is live"
              : "Not sharing screen"
          }
          title={
            discord.screen_sharing
              ? "Screen sharing active in Discord"
              : "Not sharing screen"
          }
        >
          <span className="share-radio-ring" aria-hidden="true">
            <span className="share-radio-dot" />
          </span>
          <span className="share-radio-label">
            {discord.screen_sharing ? "SHARING" : "SHARE"}
          </span>
        </div>
      </div>
    </footer>
  );
};
