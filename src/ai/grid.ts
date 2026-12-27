/**
 * Starting grid poses behind the start line. Spacing is **estimated**.
 */

import type { TrackLayout } from "../track/types";
import { queryTrack } from "../track/query";
import { poseAtStation } from "../track/circuit";

export interface GridPose {
  xM: number;
  yM: number;
  headingRad: number;
  sM: number;
}

export function gridPose(track: TrackLayout, slot: number): GridPose {
  if (track.closed === false) {
    // Open stages start just after the beginning of the road in a staggered file.
    const sM = Math.min(track.lengthM * 0.1, 8 + slot * 8);
    const pose = poseAtStation(track, sM, slot % 2 === 0 ? 0.6 : -0.6);
    return { xM: pose.position.x, yM: pose.position.y, headingRad: pose.headingRad, sM };
  }
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? 1 : -1;
  const backM = 12 + row * 9;
  const sM = ((track.lengthM - backM) % track.lengthM + track.lengthM) % track.lengthM;
  let sample = track.samples[0];
  let best = Infinity;
  for (const entry of track.samples) {
    const ds = Math.min(Math.abs(entry.s - sM), track.lengthM - Math.abs(entry.s - sM));
    if (ds < best) {
      best = ds;
      sample = entry;
    }
  }
  const lateral = side * 2.4;
  const xM = sample.position.x + sample.normal.x * lateral;
  const yM = sample.position.y + sample.normal.y * lateral;
  const query = queryTrack(track, { x: xM, y: yM });
  return {
    xM,
    yM,
    headingRad: query.headingRad,
    sM: query.s,
  };
}
