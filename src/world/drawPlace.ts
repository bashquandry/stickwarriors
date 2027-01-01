import type Phaser from 'phaser';
import type { PlaceId } from '../data/places';
import type { StageConfig } from '../types';
import { Pen } from './placePen';
import { drawBathroom, drawBusStop, drawClassroom, drawHallway } from './schoolPlaces';
import { drawCoffeeShop, drawConstruction, drawEmptyLot, drawSidewalk, drawTunnel } from './streetPlaces';
import { drawCarMeet, drawJunkyard, drawRing, drawRooftop, drawWarehouse } from './undergroundPlaces';

const DRAWINGS: Readonly<Record<Exclude<PlaceId, 'court'>, (pen: Pen) => void>> = {
  bathroom: drawBathroom,
  hallway: drawHallway,
  bus_stop: drawBusStop,
  classroom: drawClassroom,
  sidewalk: drawSidewalk,
  empty_lot: drawEmptyLot,
  tunnel: drawTunnel,
  construction: drawConstruction,
  coffee_shop: drawCoffeeShop,
  warehouse: drawWarehouse,
  junkyard: drawJunkyard,
  ring: drawRing,
  car_meet: drawCarMeet,
  rooftop: drawRooftop,
};

/** Draws a place over the plain page. The court is part of the page itself. The scene removes it. */
export function drawPlace(scene: Phaser.Scene, place: PlaceId, stage: StageConfig): void {
  if (place === 'court') {
    return;
  }
  const pen = new Pen(scene, stage);
  DRAWINGS[place](pen);
  pen.fade();
}
