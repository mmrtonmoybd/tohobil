import { useRef, useState, type ReactNode } from 'react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export type SwipeAction = {
  icon: string;
  label: string;
  tone: 'neutral' | 'danger';
  onPress: () => void;
};

const ACTION_WIDTH = 72;
const LONG_PRESS_MS = 450;

/**
 * A list row that slides left to show its actions, and enters selection on a
 * long press. While selecting, a check mark replaces the swipe.
 */
export function SwipeRow({
  children,
  actions,
  selecting,
  selected,
  onToggleSelect,
}: {
  children: ReactNode;
  actions: SwipeAction[];
  selecting: boolean;
  selected: boolean;
  onToggleSelect: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; offset: number; horizontal: boolean | null } | null>(null);
  const pressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const maxOffset = actions.length * ACTION_WIDTH;

  const cancelPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    start.current = { x: touch.clientX, y: touch.clientY, offset, horizontal: null };
    longPressed.current = false;
    cancelPress();
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true;
      setOffset(0);
      void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
      onToggleSelect();
    }, LONG_PRESS_MS);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const s = start.current;
    if (!s) return;
    const touch = e.touches[0];
    const dx = touch.clientX - s.x;
    const dy = touch.clientY - s.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) cancelPress();
    if (s.horizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.horizontal = Math.abs(dx) > Math.abs(dy);
    if (!s.horizontal || selecting || !maxOffset) return;
    setDragging(true);
    setOffset(Math.min(0, Math.max(-maxOffset - 24, s.offset + dx)));
  };

  const onTouchEnd = () => {
    cancelPress();
    if (dragging) setOffset((current) => (current < -maxOffset / 2 ? -maxOffset : 0));
    setDragging(false);
    start.current = null;
  };

  const onClickCapture = (e: React.MouseEvent) => {
    // A long press already selected the row; an open row closes instead of opening the record.
    if (longPressed.current || offset !== 0) {
      e.stopPropagation();
      e.preventDefault();
      longPressed.current = false;
      setOffset(0);
    }
  };

  return (
    <div className={`swipe-row ${selected ? 'is-selected' : ''}`}>
      {actions.length > 0 && !selecting && (
        <div className="swipe-actions" style={{ width: maxOffset }} aria-hidden={offset === 0}>
          {actions.map((action) => (
            <button
              key={action.icon}
              type="button"
              className={`swipe-action ${action.tone}`}
              tabIndex={offset === 0 ? -1 : 0}
              onClick={() => {
                setOffset(0);
                action.onPress();
              }}
            >
              <span className="material-symbols-rounded">{action.icon}</span>
              <small>{action.label}</small>
            </button>
          ))}
        </div>
      )}
      <div
        className="swipe-content transaction-row"
        style={{ transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 200ms ease-out' }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onClickCapture={onClickCapture}
        onContextMenu={(e) => e.preventDefault()}
      >
        {selecting && (
          <span className={`select-mark ${selected ? 'on' : ''}`} aria-hidden="true">
            <span className="material-symbols-rounded">{selected ? 'check_circle' : 'radio_button_unchecked'}</span>
          </span>
        )}
        {children}
      </div>
    </div>
  );
}
