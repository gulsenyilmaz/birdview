import type { FC, ReactNode } from "react";

import "./DetailBox.css";

const showTimelinePlayback = false;

interface DetailBoxProps {
  detailMode: boolean;
  setDetailMode: (value: boolean) => void;
  children: ReactNode;
  selectedYear: number;
  isPlaying: boolean;
  onTogglePlayback: () => void;
}

const DetailBox: FC<DetailBoxProps> = ({
  detailMode,
  setDetailMode,
  children,
  selectedYear,
  isPlaying,
  onTogglePlayback,
}) => {
  const playbackLabel = isPlaying ? "Pause timeline" : "Play timeline";

  return (
    <div className="detail-box">
      <div className="year-display">
        <div className="year-display-controls">
          <span className="year-display-value">in {selectedYear}</span>

          {showTimelinePlayback && (
            <button
              type="button"
              className="year-playback-button"
              aria-label={playbackLabel}
              title={playbackLabel}
              onClick={onTogglePlayback}
            >
              <span aria-hidden="true">{isPlaying ? "❚❚" : "▶"}</span>
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        className="detail-close"
        onClick={() => setDetailMode(false)}
      >
        ✕
      </button>

      {detailMode && <div className="detail-content">{children}</div>}
    </div>
  );
};

export default DetailBox;
