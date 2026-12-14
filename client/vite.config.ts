import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";

// The original import flattens multiple packs. A .bin with the right name
// but a different length cannot safely back the advertised accessors.
function badModels() {
  const root = path.resolve(__dirname, "public/assets/local");
  if (!fs.existsSync(root)) return [];
  const broken = fs.readdirSync(root).filter(file => {
    if (!file.endsWith(".gltf")) return false;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(root,file),"utf8"));
      return [...(data.buffers ?? []), ...(data.images ?? [])].some(resource => {
        if (!resource.uri || resource.uri.startsWith("data:")) return false;
        const name = path.resolve(root,decodeURIComponent(resource.uri));
        if (!name.startsWith(root+path.sep)) return true;
        const size = fs.statSync(name).size;
        return !size || (resource.byteLength != null && resource.byteLength !== size);
      });
    } catch { return true; }
  });
  console.info("Procedural replacements for incomplete glTFs:",broken.length);
  return broken.map(file=>"/assets/local/"+file);
}

export default defineConfig({
  define: { __BROKEN_MODELS__: JSON.stringify(badModels()) },
  plugins: [react()],
  resolve: {
    alias: {
      "@victorian/shared": path.resolve(__dirname, "../shared/src/index.ts"),
    },
  },
  server: {
    port: 5174,
    proxy: {
      "/api": "http://127.0.0.1:8788",
      "/socket.io": {
        target: "http://127.0.0.1:8788",
        ws: true,
      },
    },
  },
});
