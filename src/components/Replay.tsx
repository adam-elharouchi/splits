import { useEffect, useMemo, useRef, useState } from "react";
import { replayTimeline } from "../lib/replay";
import type { PosterProps } from "../lib/types";
import { ReplaySheet } from "../posters/ReplaySheet";

const SPEEDS = [15, 30, 60] as const; // seconds for the whole run

type Props = { poster: PosterProps };

/** The run, replayed: play/pause, scrub and length controls around a live replay sheet. */
export function Replay({ poster }: Props) {
  const reduceMotion = useMemo(
    () =>
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const hasTime = useMemo(
    () => replayTimeline(poster.points, poster.stats).hasTime,
    [poster.points, poster.stats],
  );
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(30);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (now: number) => {
      const dt = last.current === null ? 0 : (now - last.current) / 1000;
      last.current = now;
      setProgress((p) => Math.min(1, p + dt / speed));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [playing, speed]);

  const finished = progress >= 1;
  const isPlaying = playing && !finished;
  const toggle = () => {
    if (finished) setProgress(0);
    setPlaying(!isPlaying);
  };

  return (
    <div className="replay">
      <div className="replay__sheet">
        <ReplaySheet poster={poster} progress={progress} />
      </div>
      <div className="replay__controls">
        <button type="button" className="btn btn--primary" onClick={toggle}>
          {isPlaying ? "Pause" : finished ? "Replay again" : "Play replay"}
        </button>
        <label className="replay__scrub">
          <span className="label">Position</span>
          <input
            className="range"
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(e) => {
              setPlaying(false);
              setProgress(Number(e.target.value) / 1000);
            }}
          />
        </label>
        <fieldset className="field">
          <legend className="label">Length</legend>
          <div className="segmented segmented--3">
            {SPEEDS.map((s) => (
              <label
                key={s}
                className={["segmented__option", s === speed ? "is-active" : ""].join(" ")}
              >
                <input
                  type="radio"
                  name="replay-speed"
                  checked={s === speed}
                  onChange={() => setSpeed(s)}
                />
                <span className="segmented__note">{`${s} s`}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {reduceMotion && (
        <p className="status">Reduced motion is on — drag Position to step through the run.</p>
      )}
      {!hasTime && <p className="status">No timestamps — replay follows distance.</p>}
    </div>
  );
}
