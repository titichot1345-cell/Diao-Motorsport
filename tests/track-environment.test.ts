import { describe, expect, it } from "vitest";
import { loadTrack } from "../src/track/catalog";
import { brakeBoardDistanceErrorM, layoutBrakeBoards } from "../src/track/brakeBoardLayout";
import {
  COUNTERSTEER_PALETTE,
  EDGE_LINE_WIDTH_M,
  GANTRY_CLEARANCE_M,
  asphaltInTargetRange,
  countKerbSegments,
} from "../src/track/environmentSpec";
import { buildTrackMeshes } from "../src/render/trackMesh";
import { buildScenery } from "../src/render/scenery";

describe("1:1 track environment props and kerbs", () => {
  it("keeps Countersteer palette targets and 1:1 edge-line width", () => {
    expect(asphaltInTargetRange()).toBe(true);
    expect(COUNTERSTEER_PALETTE.kerbRed).toBe("#C82828");
    expect(COUNTERSTEER_PALETTE.edgeLine).toBe("#EDEDED");
    expect(EDGE_LINE_WIDTH_M).toBe(0.15);
    expect(GANTRY_CLEARANCE_M).toBeGreaterThanOrEqual(5.5);
  });

  it("places 150/100/50 m brake boards on estimated corners", () => {
    const track = loadTrack("clayridge");
    const boards = layoutBrakeBoards(track);
    expect(boards.length).toBeGreaterThan(0);
    expect(boards.every((board) => [150, 100, 50].includes(board.distanceBeforeTurnInM))).toBe(true);
    expect(Math.max(...boards.map((board) => brakeBoardDistanceErrorM(board, track)))).toBeLessThan(8);
    expect(countKerbSegments(track)).toBeGreaterThan(0);
  });

  it("builds track meshes and scenery groups for a catalog circuit", () => {
    const track = loadTrack("spa");
    const meshes = buildTrackMeshes(track);
    const scenery = buildScenery(track);
    expect(meshes.name).toBe("track_spa");
    expect(meshes.children.length).toBeGreaterThan(4);
    expect(scenery.getObjectByName("start_gantry")).toBeTruthy();
    expect(scenery.getObjectByName("pit_complex")).toBeTruthy();
    expect(scenery.getObjectByName("grandstand")).toBeTruthy();
    expect(scenery.getObjectByName("brake_boards")).toBeTruthy();
    expect(scenery.getObjectByName("treeline")).toBeTruthy();
    expect(Number(scenery.userData.treeInstances)).toBeGreaterThan(10);
  });
});
