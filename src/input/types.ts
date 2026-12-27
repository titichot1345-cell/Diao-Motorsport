export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
  drs: boolean;
}

export interface FrameActions {
  reset: boolean;
  cycleCamera: boolean;
  toggleGarage: boolean;
  cycleErs: boolean;
  toggleHeadlights: boolean;
  cycleMfd: boolean;
  pause: boolean;
  mfdAdjust: -1 | 0 | 1;
  togglePitLimiter: boolean;
  toggleRacingLine: boolean;
  toggleAbs: boolean;
  toggleTc: boolean;
  toggleEsp: boolean;
  toggleSteerAssist: boolean;
  toggleBrakeAssist: boolean;
  toggleGearbox: boolean;
}

export function emptyDriveInput(): DriveInput {
  return { throttle: 0, brake: 0, steer: 0, handbrake: false, shiftUp: false, shiftDown: false, drs: false };
}

export function emptyFrameActions(): FrameActions {
  return {
    reset: false,
    cycleCamera: false,
    toggleGarage: false,
    cycleErs: false,
    toggleHeadlights: false,
    cycleMfd: false,
    pause: false,
    mfdAdjust: 0,
    togglePitLimiter: false,
    toggleRacingLine: false,
    toggleAbs: false,
    toggleTc: false,
    toggleEsp: false,
    toggleSteerAssist: false,
    toggleBrakeAssist: false,
    toggleGearbox: false,
  };
}
