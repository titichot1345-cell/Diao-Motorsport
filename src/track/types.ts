import type { Vec2 } from "../core/math";

export type SurfaceKind = "asphalt" | "kerb" | "grass" | "gravel" | "dirt" | "snow" | "ice" | "concrete" | "barrier";

export type TrackProvenance =
  | "synthetic-estimated"
  | "fictional-design"
  | "estimated-osm-dem"
  | "estimated-original";

export interface TrackSample {
  s: number;
  position: Vec2;
  tangent: Vec2;
  normal: Vec2;
  curvature: number;
  kerb: boolean;
  elevationM: number;
  halfWidthM?: number;
  bankSlope?: number;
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
  elevationM: number;
  bankSlope: number;
  normal3: { x: number; y: number; z: number };
  halfWidthM: number;
}

export interface Checkpoint {
  id: number;
  name: string;
  s: number;
  position: Vec2;
  tangent: Vec2;
  normal: Vec2;
  elevationM: number;
}

export interface TrackBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minElevationM: number;
  maxElevationM: number;
}

export interface TrackLayout {
  id: string;
  name: string;
  country: string;
  provenance: TrackProvenance;
  accurate: false;
  accuracyNote: string;
  source: string;
  license: string;
  attribution: string;
  officialLengthM: number | null;
  generatedLengthM: number;
  lengthM: number;
  widthM: number;
  widthNote: string;
  roadHalfWidthM: number;
  kerbWidthM: number;
  runoffWidthM: number;
  barrierOffsetM: number;
  samples: TrackSample[];
  checkpoints: Checkpoint[];
  startPose: { position: Vec2; headingRad: number; elevationM: number };
  bounds: TrackBounds;
  elevationStatus: string;
  geometryStatus: string;
  visualGlbUrl?: string;
  collisionGlbUrl?: string;
  packCoordinates?: "glb-y-up-x-east-z-south";
  closed?: boolean;
  layoutType?: string;
  defaultSurface?: SurfaceKind;
  /** Mixed rally stages vary gravel/dirt/asphalt/snow along station. Estimated. */
  surfaceProfile?: "uniform" | "mixed";
}
