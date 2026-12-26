import Phaser from 'phaser';
import type { StageConfig } from '../types';
import { MAX_SEPARATION } from '../sim/FightSim';

/** Anything the camera keeps in view. */
interface Subject {
  readonly x: number;
  readonly y: number;
}

interface CameraTargets {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/**
 * 1v1 fighting-game camera controller featuring bi-directional horizontal stage scrolling,
 * dynamic separation-driven auto-zoom with comfortable close-quarters breathing room,
 * jump headroom + bottom mobile control clearance, and hand-drawn comic impact shake.
 */
export class DuelCameraController {
  private static readonly STAGE_OUTER_VIEW_PAD = 120;
  private static readonly MIN_DESIRED_WORLD_WIDTH = 560;
  private static readonly HORIZONTAL_BREATHING_ROOM = 340;
  private static readonly MIN_DESIRED_WORLD_HEIGHT = 400;
  private static readonly VERTICAL_BREATHING_ROOM = 120;
  private static readonly DEFAULT_MIN_ZOOM = 0.38;
  private static readonly ABSOLUTE_MIN_ZOOM = 0.25;
  /** Keeps the ground above the thumb sticks when the phone is held upright. */
  private static readonly PORTRAIT_GROUND_PAD = 196;
  private static readonly MAX_ZOOM = 1.28;
  /** How much closer the camera goes while an auto combo plays. */
  private static readonly CLOSE_UP_ZOOM = 1.22;

  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly stageConfig: StageConfig;

  private currentX: number;
  private currentY: number;
  private currentZoom: number;
  private initialized: boolean;
  private shakeIntensity: number;
  private shakeClock: number;
  private isCloseUp = false;

  public constructor(camera: Phaser.Cameras.Scene2D.Camera, stageConfig: StageConfig) {
    this.camera = camera;
    this.stageConfig = stageConfig;
    const viewW = Math.max(1, camera.width);
    const viewH = Math.max(1, camera.height);
    const bottomPadPx = viewH > viewW * 1.05 ? DuelCameraController.PORTRAIT_GROUND_PAD : 56;
    const halfWorldViewH = viewH * 0.5;
    this.currentX = (stageConfig.worldLeft + stageConfig.worldRight) * 0.5;
    this.currentY = stageConfig.groundY + bottomPadPx - halfWorldViewH;
    this.currentZoom = 1.0;
    this.initialized = false;
    this.shakeIntensity = 0;
    this.shakeClock = 0;
  }

  /**
   * Immediately snaps camera position and zoom to frame every fighter without interpolation lag.
   */
  public snapToFighters(subjects: readonly Subject[]): void {
    const targets = this.computeTargets(subjects);
    this.currentX = targets.x;
    this.currentY = targets.y;
    this.currentZoom = targets.zoom;
    this.shakeIntensity = 0;
    this.initialized = true;
    this.applyToCamera(0, 0);
  }

  /**
   * Smoothly updates camera focus, auto-zoom, and decaying impact shake.
   */
  public update(dtSec: number, subjects: readonly Subject[]): void {
    if (!this.initialized) {
      this.snapToFighters(subjects);
      return;
    }

    const targets = this.computeTargets(subjects);
    const posLerp = 1 - Math.exp(-10.5 * dtSec);
    const zoomLerp = 1 - Math.exp(-7.5 * dtSec);

    this.currentZoom = Phaser.Math.Linear(this.currentZoom, targets.zoom, zoomLerp);

    // Clamp target horizontal scroll against current interpolated zoom as well
    const clampedCurrentTargetX = this.clampFocusX(targets.x, this.currentZoom);
    this.currentX = Phaser.Math.Linear(this.currentX, clampedCurrentTargetX, posLerp);
    this.currentY = Phaser.Math.Linear(this.currentY, targets.y, posLerp);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.15) {
      this.shakeClock += dtSec * 58;
      shakeX = Math.sin(this.shakeClock * 2.3) * this.shakeIntensity;
      shakeY = Math.cos(this.shakeClock * 3.1) * this.shakeIntensity * 0.72;
      this.shakeIntensity *= Math.exp(-18 * dtSec);
    } else {
      this.shakeIntensity = 0;
    }

    this.applyToCamera(shakeX, shakeY);
  }

  /**
   * Adds a snappy comic-book camera jolt on heavy hits or knockouts.
   */
  public addShake(intensity: number): void {
    if (intensity <= 0) {
      return;
    }
    this.shakeIntensity = Math.min(18, Math.max(this.shakeIntensity + intensity * 0.35, intensity));
  }

  /** Moves in on the fight for as long as this stays on. */
  public setCloseUp(isCloseUp: boolean): void {
    this.isCloseUp = isCloseUp;
  }

  public getCurrentZoom(): number {
    return this.currentZoom;
  }

  private computeTargets(subjects: readonly Subject[]): CameraTargets {
    const viewW = Math.max(1, this.camera.width);
    const viewH = Math.max(1, this.camera.height);

    const xs = subjects.map((subject) => subject.x);
    const leftX = Math.min(...xs);
    const rightX = Math.max(...xs);
    const dx = rightX - leftX;
    const highestY = Math.min(...subjects.map((subject) => subject.y)) - 150;

    const desiredWorldWidth = Math.max(
      DuelCameraController.MIN_DESIRED_WORLD_WIDTH,
      dx + DuelCameraController.HORIZONTAL_BREATHING_ROOM,
    );
    const desiredWorldHeight = Math.max(
      DuelCameraController.MIN_DESIRED_WORLD_HEIGHT,
      this.stageConfig.groundY - highestY + DuelCameraController.VERTICAL_BREATHING_ROOM,
    );

    const rawZoom = Math.min(viewW / desiredWorldWidth, viewH / desiredWorldHeight);

    // Allow narrow portrait phones to zoom out smoothly at max tether separation while keeping [0.38, 1.28] on landscape/desktop
    const maxTetherSpan =
      MAX_SEPARATION + DuelCameraController.HORIZONTAL_BREATHING_ROOM;
    const minZoomForViewport = Math.max(
      DuelCameraController.ABSOLUTE_MIN_ZOOM,
      Math.min(DuelCameraController.DEFAULT_MIN_ZOOM, viewW / maxTetherSpan),
    );
    const closeUp = this.isCloseUp ? DuelCameraController.CLOSE_UP_ZOOM : 1;
    const targetZoom =
      Phaser.Math.Clamp(rawZoom, minZoomForViewport, DuelCameraController.MAX_ZOOM) * closeUp;

    const midX = (leftX + rightX) * 0.5;
    const targetX = this.clampFocusX(midX, targetZoom);

    // Anchor groundY low near the bottom of the viewport at every zoom level to maximize upper sky space
    const halfWorldViewH = (viewH / Math.max(0.1, targetZoom)) * 0.5;
    const bottomPadPx = viewH > viewW * 1.05 ? DuelCameraController.PORTRAIT_GROUND_PAD : 56;
    const desiredBottomWorldY = this.stageConfig.groundY + bottomPadPx / Math.max(0.1, targetZoom);
    let targetY = desiredBottomWorldY - halfWorldViewH;

    if (highestY - 36 < targetY - halfWorldViewH) {
      targetY = highestY - 36 + halfWorldViewH;
    }

    return {
      x: targetX,
      y: targetY,
      zoom: targetZoom,
    };
  }

  private clampFocusX(desiredX: number, zoom: number): number {
    const viewW = Math.max(1, this.camera.width);
    const halfWorldViewW = (viewW / Math.max(0.1, zoom)) * 0.5;

    const minFocusX =
      this.stageConfig.worldLeft - DuelCameraController.STAGE_OUTER_VIEW_PAD + halfWorldViewW;
    const maxFocusX =
      this.stageConfig.worldRight + DuelCameraController.STAGE_OUTER_VIEW_PAD - halfWorldViewW;

    if (minFocusX <= maxFocusX) {
      return Phaser.Math.Clamp(desiredX, minFocusX, maxFocusX);
    }
    return (this.stageConfig.worldLeft + this.stageConfig.worldRight) * 0.5;
  }

  private applyToCamera(shakeX: number, shakeY: number): void {
    this.camera.setZoom(this.currentZoom);
    this.camera.centerOn(this.currentX + shakeX, this.currentY + shakeY);
  }
}
