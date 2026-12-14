import type { Camera } from "three";

/** Shared camera/size for HUD overlays that project world → screen (outside Canvas). */
export const viewBridge: {
  camera: Camera | null;
  width: number;
  height: number;
} = {
  camera: null,
  width: 1,
  height: 1,
};
