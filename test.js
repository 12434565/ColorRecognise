const assert = require("assert");
require("./color-names.js");
const core = require("./content.js");

assert.strictEqual(core.rgbToHex({ r: 255, g: 0, b: 16 }), "#FF0010");
assert.deepStrictEqual(core.rgbToHsl({ r: 255, g: 0, b: 0 }), { h: 0, s: 100, l: 50 });
assert.strictEqual(core.classifyColor({ r: 0, g: 0, b: 0, a: 255 }), "黑色");
assert.strictEqual(core.classifyColor({ r: 255, g: 255, b: 255, a: 255 }), "白色");
assert.strictEqual(core.classifyColor({ r: 30, g: 120, b: 220, a: 255 }), "蓝色");
assert.strictEqual(core.classifyColor({ r: 31, g: 41, b: 55, a: 255 }), "近黑色（偏蓝灰）");
assert.strictEqual(core.classifyColor({ r: 248, g: 250, b: 252, a: 255 }), "近白色（偏蓝）");
assert.strictEqual(core.nearestCssColor({ r: 31, g: 41, b: 55 }).name, "darkslategray");

console.log("color utils ok");
