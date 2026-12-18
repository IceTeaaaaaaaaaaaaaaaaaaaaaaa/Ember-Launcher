// Copies the shared Ember look from Ember Music (styles, themes, backgrounds, shared bits) into the launcher,
// so UI changes made there show up here too. Run: npm run sync-ui [path-to-Ember-Music]
const fs = require("fs");
const path = require("path");
const src = path.resolve(process.argv[2] || path.join(__dirname, "../../Ember-Music"));
const files = ["src/renderer/src/styles/app.css", "src/renderer/src/styles/ember-ui.css", "src/renderer/src/lib/liquid.ts", "src/renderer/src/lib/scenes.ts", "src/renderer/src/lib/theme.ts", "src/renderer/src/components/bits.tsx", "src/renderer/src/components/raindrops.tsx"];
let n = 0;
for (const f of files) {
  const from = path.join(src, f);
  if (!fs.existsSync(from)) {
    console.warn("missing", from);
    continue;
  }
  fs.copyFileSync(from, path.join(__dirname, "..", f));
  n++;
  console.log("synced", f);
}
console.log(`${n} files from ${src}. Run npm run typecheck to see if anything shared changed shape.`);
