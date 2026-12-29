#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const restaurantsDir = path.join(root, "data", "restaurants");
const outputFile = path.join(root, "data", "index.json");

const files = fs
  .readdirSync(restaurantsDir)
  .filter((name) => name.endsWith(".json"))
  .sort();

const ids = files.map((name) => path.basename(name, ".json"));

fs.writeFileSync(outputFile, JSON.stringify(ids) + "\n", "utf8");
console.log(`Wrote ${ids.length} restaurant IDs to data/index.json`);
