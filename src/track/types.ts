import type { Vec2 } from "../core/math";

export type SurfaceKind = "asphalt" | "kerb" | "grass" | "barrier";

export interface TrackSample {
  s: number;
  position: Vec2;
  tangent: Vec2;
  normal: Vec2;
  curvature: number;
  kerb: boolean;
}

export interface TrackQuery {
  s: number;
  lateralM: number;
  surface: SurfaceKind;
  onRoad: boolean;
  headingRad: number;
  nearest: Vec2;
  tangent: Vec2;
  normal: Vec2;
}

export interface Checkpoint {
  id: number;
  name: string;
  s: number;
  position: Vec2;
  tangent: Vec2;
  normal: Vec2;
}

export interface TrackLayout {
  name: string;
  provenance: "synthetic-estimated";
  accurate: false;
  lengthM: number;
  roadHalfWidthM: number;
  kerbWidthM: number;
  runoffWidthM: number;
  barrierOffsetM: number;
  samples: TrackSample[];
  checkpoints: Checkpoint[];
  startPose: { position: Vec2; headingRad: number };
}
