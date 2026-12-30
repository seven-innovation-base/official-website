import { useEffect, useRef, useState, type RefObject } from "react";

function clock(time: number) {
  return Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0");
}

export default function SoundPlayer({ stepVolume }: { stepVolume: RefObject<number> }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [error, setError] = useState(false);
  const automatic = useRef(true);

  useEffect(() => {
    const track = audio.current!;
    track.volume = 0.50;
    // Metadata can arrive before React attaches its media event handlers.
    if (Number.isFinite(track.duration)) setDuration(track.duration);
    if (track.error) setError(true);
    // Start on the first tour interaction. A manual pause lasts until the user presses play.
    function start(event: Event) {
      if (!automatic.current || track.error || !track.paused) return;
      if (event instanceof KeyboardEvent) {
        if (!/^Key[WASD]$/.test(event.code)) return;
      } else if (event.target instanceof Element && event.target.closest(".sound-player, a"))
        return;
      automatic.current = false;
      void track.play().catch(() => {
        automatic.current = true;
      });
    }
    window.addEventListener("keydown", start);
    window.addEventListener("pointerup", start);
    return () => {
      window.removeEventListener("keydown", start);
      window.removeEventListener("pointerup", start);
      track.pause();
    };
  }, []);

  function toggle() {
    const track = audio.current!;
    automatic.current = false;
    if (!track.paused) track.pause();
    else {
      if (track.error) track.load();
      void track.play().catch(() => setError(true));
    }
  }

  return (
    <aside className="sound-player" aria-label="场景声音" data-open={open}>
      <audio
        ref={audio}
        loop
        preload="metadata"
        src="/environment/audio/turtle-swim-64k.mp3"
        onPlaying={() => {
          setError(false);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onError={() => {
          setError(true);
          setPlaying(false);
        }}
        onDurationChange={(e) =>
          setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
        }
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      />
      <div className="track">
        <button className="play" aria-label={playing ? "暂停音乐" : "播放音乐"} onClick={toggle}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={playing ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 3 21 12 7 21Z"} />
          </svg>
        </button>
        <button
          className="track-info"
          aria-label={open ? "收起声音设置" : "展开声音设置"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span>
            <strong>Turtle Swim</strong>
            {error ? "音乐不可用 · 点击重试" : "Johannes Bornlöf"}
          </span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d={open ? "m6 15 6-6 6 6" : "M3 7h4m4 0h10M3 17h10m4 0h4"} />
            {!open && (
              <>
                <circle cx="9" cy="7" r="2" />
                <circle cx="15" cy="17" r="2" />
              </>
            )}
          </svg>
        </button>
      </div>
      <div className="sound-mix" hidden={!open}>
        <label>
          {clock(time)}
          <input
            type="range"
            aria-label="播放进度"
            min={0}
            max={duration}
            value={time}
            step="0.1"
            disabled={!duration}
            onChange={(e) => {
              audio.current!.currentTime = e.target.valueAsNumber;
              setTime(e.target.valueAsNumber);
            }}
          />
          {clock(duration)}
        </label>
        <label>
          音乐
          <input
            type="range"
            aria-label="音乐音量"
            defaultValue={50}
            onChange={(e) => {
              audio.current!.volume = e.target.valueAsNumber / 100;
            }}
          />
        </label>
        <label>
          脚步
          <input
            type="range"
            aria-label="脚步声音量"
            defaultValue={15}
            onChange={(e) => {
              stepVolume.current = e.target.valueAsNumber / 100;
            }}
          />
        </label>
      </div>
    </aside>
  );
}
