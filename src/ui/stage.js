/** Studio lane view. Scrolls original marks from simulated position_m.x. */

export const PX_PER_M = 12;
export const MARK_SPACING_M = 10;

export function laneScrollPx(positionX_m) {
  if (!Number.isFinite(positionX_m)) return 0;
  const span = MARK_SPACING_M * PX_PER_M;
  const raw = positionX_m * PX_PER_M;
  return ((raw % span) + span) % span;
}

export function bindStage(root = document) {
  const marks = root.querySelector('[data-testid="lane-marks"]');
  const token = root.querySelector('[data-testid="clay-token"]');
  const note = root.querySelector('[data-testid="stage-position"]');

  return {
    render(readout) {
      const x = readout && Number.isFinite(readout.position_m?.x) ? readout.position_m.x : null;
      const scroll = x == null ? 0 : laneScrollPx(x);
      if (marks) marks.setAttribute('transform', `translate(${-scroll} 0)`);
      if (token) token.dataset.positionX = x == null ? '' : x.toFixed(2);
      if (note) note.textContent = x == null ? 'ตำแหน่ง —' : `ตำแหน่ง ${x.toFixed(2)} m`;
    },
  };
}
