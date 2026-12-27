import type { TrackLayout } from "../track/types";

export function drawTrackMinimap(canvas: HTMLCanvasElement, track: TrackLayout): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#241910";
  ctx.fillRect(0, 0, width, height);

  const pad = 10;
  const spanX = Math.max(1, track.bounds.maxX - track.bounds.minX);
  const spanY = Math.max(1, track.bounds.maxY - track.bounds.minY);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const ox = (width - spanX * scale) / 2;
  const oy = (height - spanY * scale) / 2;

  const project = (x: number, y: number) => ({
    x: ox + (x - track.bounds.minX) * scale,
    y: height - (oy + (y - track.bounds.minY) * scale),
  });

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#d9c4a0";
  ctx.lineWidth = Math.max(3, track.roadHalfWidthM * scale * 1.6);
  ctx.beginPath();
  track.samples.forEach((sample, index) => {
    const p = project(sample.position.x, sample.position.y);
    if (index === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  const first = project(track.samples[0].position.x, track.samples[0].position.y);
  if (track.closed !== false) ctx.lineTo(first.x, first.y);
  ctx.stroke();

  ctx.strokeStyle = "#e07a3d";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  track.samples.forEach((sample, index) => {
    const p = project(sample.position.x, sample.position.y);
    if (index === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  if (track.closed !== false) ctx.lineTo(first.x, first.y);
  ctx.stroke();

  const start = project(track.checkpoints[0].position.x, track.checkpoints[0].position.y);
  ctx.fillStyle = "#f4ead7";
  ctx.beginPath();
  ctx.arc(start.x, start.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}
