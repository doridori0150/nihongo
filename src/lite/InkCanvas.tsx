import { useCallback, useEffect, useRef } from 'react';
import {
  CANVAS_H,
  CANVAS_W,
  NOTE_COLORS,
  NOTE_WIDTHS,
  type GuideStyle,
  type InkStroke,
} from './noteStore';

export type InkTool = 'pen' | 'eraser';

function strokeWidth(widthIndex: number, pressure: number): number {
  const base = NOTE_WIDTHS[widthIndex]?.size ?? NOTE_WIDTHS[1].size;
  const factor = 0.65 + (Math.max(1, Math.min(9, pressure)) / 9) * 0.7;
  return base * factor;
}

function strokeColor(colorIndex: number): string {
  return NOTE_COLORS[colorIndex]?.hex ?? NOTE_COLORS[0].hex;
}

function drawGuide(ctx: CanvasRenderingContext2D, guide: GuideStyle) {
  if (guide === 'blank') return;
  ctx.save();
  if (guide === 'lines') {
    ctx.strokeStyle = 'rgba(130, 152, 180, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([]);
    for (const y of [106, 214]) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(CANVAS_W - 20, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(130, 152, 180, 0.16)';
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(20, 160);
    ctx.lineTo(CANVAS_W - 20, 160);
    ctx.stroke();
  } else if (guide === 'grid') {
    const box = 240;
    const gap = 24;
    const count = 3;
    const totalW = count * box + (count - 1) * gap;
    const startX = (CANVAS_W - totalW) / 2;
    const startY = (CANVAS_H - box) / 2;
    for (let i = 0; i < count; i++) {
      const x = startX + i * (box + gap);
      ctx.strokeStyle = 'rgba(130, 152, 180, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([]);
      ctx.strokeRect(x, startY, box, box);

      ctx.strokeStyle = 'rgba(130, 152, 180, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(x + box / 2, startY);
      ctx.lineTo(x + box / 2, startY + box);
      ctx.moveTo(x, startY + box / 2);
      ctx.lineTo(x + box, startY + box / 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStrokeOnCanvas(ctx: CanvasRenderingContext2D, stroke: InkStroke) {
  const pts = stroke.p;
  if (pts.length < 3) return;
  const color = strokeColor(stroke.c);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  if (pts.length === 3) {
    const r = strokeWidth(stroke.w, pts[2]) * 0.55;
    ctx.beginPath();
    ctx.arc(pts[0], pts[1], r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  let prevMidX = pts[0];
  let prevMidY = pts[1];
  for (let i = 3; i < pts.length; i += 3) {
    const prevX = pts[i - 3];
    const prevY = pts[i - 2];
    const x = pts[i];
    const y = pts[i + 1];
    const p = pts[i + 2];
    const midX = (prevX + x) / 2;
    const midY = (prevY + y) / 2;
    ctx.lineWidth = strokeWidth(stroke.w, p);
    ctx.beginPath();
    ctx.moveTo(prevMidX, prevMidY);
    ctx.quadraticCurveTo(prevX, prevY, midX, midY);
    ctx.stroke();
    prevMidX = midX;
    prevMidY = midY;
  }

  const last = pts.length - 3;
  ctx.lineWidth = strokeWidth(stroke.w, pts[last + 2]);
  ctx.beginPath();
  ctx.moveTo(prevMidX, prevMidY);
  ctx.lineTo(pts[last], pts[last + 1]);
  ctx.stroke();
  ctx.restore();
}

function distSqToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return (px - projX) ** 2 + (py - projY) ** 2;
}

function hitsStroke(stroke: InkStroke, x: number, y: number, radius: number): boolean {
  const r2 = radius * radius;
  const pts = stroke.p;
  if (pts.length < 3) return false;
  if (pts.length === 3) {
    return (x - pts[0]) ** 2 + (y - pts[1]) ** 2 <= r2;
  }
  for (let i = 3; i < pts.length; i += 3) {
    if (distSqToSegment(x, y, pts[i - 3], pts[i - 2], pts[i], pts[i + 1]) <= r2) {
      return true;
    }
  }
  return false;
}

export function InkCanvas({
  strokes,
  onChange,
  tool,
  colorIndex,
  widthIndex,
  guide,
  penOnly,
  onPenDetected,
  placeholder,
  ariaLabel,
}: {
  strokes: InkStroke[];
  onChange: (next: InkStroke[]) => void;
  tool: InkTool;
  colorIndex: number;
  widthIndex: number;
  guide: GuideStyle;
  penOnly: boolean;
  onPenDetected?: () => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const activePointerId = useRef<number | null>(null);
  const erasingRef = useRef(false);
  const strokesRef = useRef(strokes);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(targetW / CANVAS_W, 0, 0, targetH / CANVAS_H, 0, 0);
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    drawGuide(ctx, guide);
    for (const s of strokesRef.current) drawStrokeOnCanvas(ctx, s);
    if (activeStrokeRef.current) drawStrokeOnCanvas(ctx, activeStrokeRef.current);
  }, [guide]);

  useEffect(() => {
    strokesRef.current = strokes;
    redraw();
  }, [strokes, guide, redraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [redraw]);

  function toLogical(clientX: number, clientY: number, pressure: number, pointerType: string) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(CANVAS_W, Math.round(((clientX - rect.left) / rect.width) * CANVAS_W)));
    const y = Math.max(0, Math.min(CANVAS_H, Math.round(((clientY - rect.top) / rect.height) * CANVAS_H)));
    const p =
      pointerType === 'pen' && pressure > 0
        ? Math.max(1, Math.min(9, Math.round(pressure * 9)))
        : 5;
    return [x, y, p] as const;
  }

  function eraseAt(x: number, y: number) {
    const current = strokesRef.current;
    const filtered = current.filter(s => !hitsStroke(s, x, y, 22));
    if (filtered.length !== current.length) {
      strokesRef.current = filtered;
      onChange(filtered);
    }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === 'pen') onPenDetected?.();
    if (penOnly && event.pointerType === 'touch') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (activePointerId.current !== null) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointerId.current = event.pointerId;

    const [x, y, p] = toLogical(event.clientX, event.clientY, event.pressure, event.pointerType);
    if (tool === 'eraser') {
      erasingRef.current = true;
      eraseAt(x, y);
      return;
    }

    activeStrokeRef.current = { c: colorIndex, w: widthIndex, p: [x, y, p] };
    redraw();
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (activePointerId.current !== event.pointerId) return;
    event.preventDefault();

    const native = event.nativeEvent;
    const samples =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native];
    const events = samples.length ? samples : [native];

    if (erasingRef.current) {
      for (const sample of events) {
        const [x, y] = toLogical(sample.clientX, sample.clientY, sample.pressure, sample.pointerType);
        eraseAt(x, y);
      }
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    let added = false;
    for (const sample of events) {
      const [x, y, p] = toLogical(sample.clientX, sample.clientY, sample.pressure, sample.pointerType);
      const len = active.p.length;
      const lastX = active.p[len - 3];
      const lastY = active.p[len - 2];
      if ((x - lastX) ** 2 + (y - lastY) ** 2 >= 9) {
        active.p.push(x, y, p);
        added = true;
      }
    }
    if (added) redraw();
  }

  function finishPointer(event: React.PointerEvent<HTMLCanvasElement>) {
    if (activePointerId.current !== event.pointerId) return;
    activePointerId.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (erasingRef.current) {
      erasingRef.current = false;
      return;
    }
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.p.length >= 3) {
      const next = [...strokesRef.current, finished];
      strokesRef.current = next;
      onChange(next);
    }
  }

  return (
    <div className="ink-box" data-tool={tool}>
      <canvas
        ref={canvasRef}
        className="ink-canvas"
        aria-label={ariaLabel ?? '필기 칸'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
      />
      {strokes.length === 0 && placeholder && (
        <span className="ink-placeholder" aria-hidden="true">
          {placeholder}
        </span>
      )}
    </div>
  );
}

function strokeToSvgPath(pts: number[]): string {
  if (pts.length < 6) return '';
  let d = `M ${pts[0]} ${pts[1]}`;
  let prevMidX = pts[0];
  let prevMidY = pts[1];
  for (let i = 3; i < pts.length; i += 3) {
    const prevX = pts[i - 3];
    const prevY = pts[i - 2];
    const x = pts[i];
    const y = pts[i + 1];
    const midX = (prevX + x) / 2;
    const midY = (prevY + y) / 2;
    if (i === 3) {
      d += ` L ${midX} ${midY}`;
    } else {
      d += ` Q ${prevX} ${prevY} ${midX} ${midY}`;
    }
    prevMidX = midX;
    prevMidY = midY;
  }
  const last = pts.length - 3;
  if (prevMidX !== pts[last] || prevMidY !== pts[last + 1]) {
    d += ` L ${pts[last]} ${pts[last + 1]}`;
  }
  return d;
}

/** 저장된 벡터 필기를 카드 목록·퀴즈 화면에서 선명하게 보여 주는 가벼운 SVG 뷰어 */
export function InkPreview({ strokes, className = '' }: { strokes: InkStroke[]; className?: string }) {
  if (!strokes.length) return null;
  return (
    <svg
      className={`ink-preview ${className}`.trim()}
      viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="손글씨 필기"
    >
      {strokes.map((stroke, idx) => {
        const color = strokeColor(stroke.c);
        const avgP =
          stroke.p.length >= 3
            ? stroke.p.reduce((acc, val, i) => (i % 3 === 2 ? acc + val : acc), 0) / (stroke.p.length / 3)
            : 5;
        const width = strokeWidth(stroke.w, avgP);
        if (stroke.p.length === 3) {
          return <circle key={idx} cx={stroke.p[0]} cy={stroke.p[1]} r={width * 0.55} fill={color} />;
        }
        return (
          <path
            key={idx}
            d={strokeToSvgPath(stroke.p)}
            fill="none"
            stroke={color}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}
