/**
 * Quaternius CC0 packs converted OBJ→GLB (no Blender) for Escape maps.
 * Furniture Pack March 2019 + Modular Dungeon May 2019 props (not modular floor/wall tiles).
 */
export const QUATERNIUS_PACK = "quaternius";

/** Role → public URLs under /models/quaternius/ */
export const QUATERNIUS_BY_ROLE: Record<string, string[]> = {
  desk: [
    "/models/quaternius/furniture/Desk.glb",
    "/models/quaternius/furniture/Table.glb",
    "/models/quaternius/furniture/Table2.glb",
    "/models/quaternius/dungeon/Table_Big.glb",
    "/models/quaternius/dungeon/Table_Small.glb",
  ],
  chair: [
    "/models/quaternius/furniture/Chair.glb",
    "/models/quaternius/furniture/OfficeChair.glb",
    "/models/quaternius/furniture/Stool.glb",
    "/models/quaternius/dungeon/Chair.glb",
  ],
  settee: [
    "/models/quaternius/furniture/Sofa.glb",
    "/models/quaternius/furniture/Sofa2.glb",
    "/models/quaternius/furniture/Sofa3.glb",
    "/models/quaternius/furniture/Sofa_individual.glb",
    "/models/quaternius/furniture/BedTwin.glb",
    "/models/quaternius/furniture/BedDouble.glb",
  ],
  bookshelf: [
    "/models/quaternius/furniture/Bookcase.glb",
    "/models/quaternius/furniture/Bookcase_Books.glb",
  ],
  cabinet: [
    "/models/quaternius/furniture/Closet.glb",
    "/models/quaternius/furniture/ShortCloset.glb",
    "/models/quaternius/furniture/NightStand.glb",
  ],
  door: [
    "/models/quaternius/furniture/Door1.glb",
    "/models/quaternius/furniture/Door2.glb",
    "/models/quaternius/furniture/Door3.glb",
    "/models/quaternius/dungeon/Arch_Door.glb",
  ],
  chest: [
    "/models/quaternius/dungeon/Chest.glb",
    "/models/quaternius/dungeon/Chest_Gold.glb",
  ],
  parcel: [
    "/models/quaternius/dungeon/Crate.glb",
    "/models/quaternius/dungeon/Barrel.glb",
    "/models/quaternius/dungeon/Barrel2.glb",
    "/models/quaternius/dungeon/Bag_Standing.glb",
    "/models/quaternius/dungeon/Bag_Coins.glb",
  ],
  coal_bucket: ["/models/quaternius/dungeon/Bucket.glb"],
  lamp: ["/models/quaternius/dungeon/Torch.glb"],
  fireplace: ["/models/quaternius/dungeon/Woodfire.glb"],
  pedestal: [
    "/models/quaternius/dungeon/Pedestal.glb",
    "/models/quaternius/dungeon/Pedestal2.glb",
    "/models/quaternius/dungeon/Vase.glb",
  ],
  column: [
    "/models/quaternius/dungeon/Column.glb",
    "/models/quaternius/dungeon/Column2.glb",
  ],
  grave: [
    "/models/quaternius/dungeon/Skull.glb",
    "/models/quaternius/dungeon/Spikes.glb",
  ],
  portrait: [
    "/models/quaternius/dungeon/Banner.glb",
    "/models/quaternius/dungeon/Banner_wall.glb",
    "/models/quaternius/dungeon/Sword_WallMount.glb",
  ],
  fence: [
    "/models/quaternius/dungeon/Arch.glb",
    "/models/quaternius/dungeon/Decorative_Wall.glb",
  ],
  crypt: [
    "/models/quaternius/dungeon/Cobweb.glb",
    "/models/quaternius/dungeon/Cobweb2.glb",
    "/models/quaternius/dungeon/Statue_Horse.glb",
    "/models/quaternius/dungeon/Trapdoor.glb",
    "/models/quaternius/dungeon/Coin_Pile.glb",
  ],
};

export const QUATERNIUS_BY_PACK: Record<string, Record<string, string[]>> = {
  [QUATERNIUS_PACK]: QUATERNIUS_BY_ROLE,
};
