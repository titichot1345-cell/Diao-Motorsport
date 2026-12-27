export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
}

export interface FrameActions {
  reset: boolean;
  cycleCamera: boolean;
  toggleGarage: boolean;
  cycleErs: boolean;
  toggleHeadlights: boolean;
}

export function emptyDriveInput(): DriveInput {
  return { throttle: 0, brake: 0, steer: 0, handbrake: false };
}
