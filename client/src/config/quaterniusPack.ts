/** Register Quaternius CC0 GLBs (OBJ→GLB, no Blender) into the client asset registry. */
import { QUATERNIUS_BY_ROLE, QUATERNIUS_PACK } from "@victorian/shared";
import { registerAsset, setPreferImportedMeshes } from "./assetRegistry";

for (const [role, urls] of Object.entries(QUATERNIUS_BY_ROLE)) {
  urls.forEach((url) => {
    const name = url.split("/").pop()?.replace(/\.glb$/i, "") || role;
    registerAsset({
      id: `quat_${role}_${name}`,
      role,
      source: "local",
      url,
      label: name.replace(/_/g, " "),
      licence: "quaternius_cc0",
      pack: QUATERNIUS_PACK,
    });
  });
}

setPreferImportedMeshes(true);
