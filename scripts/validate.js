#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "data");
const restaurantsDir = path.join(dataDir, "restaurants");
const errors = [];

function report(file, message) {
  errors.push(`${file}: ${message}`);
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readJson(relativeFile) {
  const fullPath = path.join(root, relativeFile);
  let text;
  try {
    text = fs.readFileSync(fullPath, "utf8");
  } catch (error) {
    report(relativeFile, `cannot read file (${error.code || error.message})`);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    report(relativeFile, `invalid JSON (${error.message})`);
    return null;
  }
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateTranslationMap(file, label, value) {
  if (!isObject(value)) {
    report(file, `${label} must be an object`);
    return;
  }
  for (const language of ["zh-TW", "en", "ja", "ko"]) {
    if (typeof value[language] !== "string" || value[language].trim() === "") {
      report(file, `${label}.${language} must be a non-empty string`);
    }
  }
}

const dishes = readJson("data/dishes.json");
const sizes = readJson("data/sizes.json");
const tags = readJson("data/tags.json");
const ui = readJson("data/ui.json");

if (dishes !== null && !isObject(dishes)) {
  report("data/dishes.json", "root must be an object");
}
if (sizes !== null && !isObject(sizes)) {
  report("data/sizes.json", "root must be an object");
}
if (tags !== null && !isObject(tags)) {
  report("data/tags.json", "root must be an object");
}

const dishMap = isObject(dishes) ? dishes : {};
const sizeMap = isObject(sizes) ? sizes : {};
const tagMap = isObject(tags) ? tags : {};

for (const [id, dish] of Object.entries(dishMap)) {
  if (!isObject(dish)) {
    report("data/dishes.json", `${id} must be an object`);
    continue;
  }
  validateTranslationMap("data/dishes.json", `${id}`, dish);
  if (!Array.isArray(dish.tags)) {
    report("data/dishes.json", `${id}.tags must be an array`);
  } else {
    for (const tag of dish.tags) {
      if (!Object.prototype.hasOwnProperty.call(tagMap, tag)) {
        report("data/dishes.json", `${id} uses unknown tag "${tag}"`);
      }
    }
  }
  if (dish.aliases !== undefined && !Array.isArray(dish.aliases)) {
    report("data/dishes.json", `${id}.aliases must be an array`);
  }
}

for (const [id, size] of Object.entries(sizeMap)) {
  validateTranslationMap("data/sizes.json", id, size);
}

for (const [id, tag] of Object.entries(tagMap)) {
  validateTranslationMap("data/tags.json", id, tag);
  if (tag.aliases !== undefined && !Array.isArray(tag.aliases)) {
    report("data/tags.json", `${id}.aliases must be an array`);
  }
}

if (ui !== null && !isObject(ui)) {
  report("data/ui.json", "root must be an object");
}

let restaurantFiles = [];
try {
  restaurantFiles = fs
    .readdirSync(restaurantsDir)
    .filter((name) => name.endsWith(".json"))
    .sort();
} catch (error) {
  report("data/restaurants", `cannot read directory (${error.code || error.message})`);
}

const seenIds = new Set();

for (const fileName of restaurantFiles) {
  const relativeFile = `data/restaurants/${fileName}`;
  const expectedId = path.basename(fileName, ".json");
  const restaurant = readJson(relativeFile);
  if (restaurant === null) continue;

  if (!isObject(restaurant)) {
    report(relativeFile, "root must be an object");
    continue;
  }

  if (typeof restaurant.id !== "string" || restaurant.id.trim() === "") {
    report(relativeFile, "id must be a non-empty string");
  } else {
    if (restaurant.id !== expectedId) {
      report(
        relativeFile,
        `id "${restaurant.id}" does not match file name "${expectedId}"`
      );
    }
    if (seenIds.has(restaurant.id)) {
      report(relativeFile, `duplicate restaurant id "${restaurant.id}"`);
    }
    seenIds.add(restaurant.id);
  }

  if (typeof restaurant.enabled !== "boolean") {
    report(relativeFile, "enabled must be a boolean");
  }
  if (!isObject(restaurant.name)) {
    report(relativeFile, "name must be an object");
  }
  if (typeof restaurant.maps_url !== "string" || restaurant.maps_url.trim() === "") {
    report(relativeFile, "maps_url must be a non-empty string");
  }
  if (!Array.isArray(restaurant.menu)) {
    report(relativeFile, "menu must be an array");
    continue;
  }

  restaurant.menu.forEach((item, index) => {
    const label = `menu[${index}]`;
    if (!isObject(item)) {
      report(relativeFile, `${label} must be an object`);
      return;
    }
    if (typeof item.dish_id !== "string" || !dishMap[item.dish_id]) {
      report(relativeFile, `${label} uses unknown dish_id "${item.dish_id}"`);
    }
    if (item.enabled !== undefined && typeof item.enabled !== "boolean") {
      report(relativeFile, `${label}.enabled must be a boolean`);
    }
    if (item.menu_name !== undefined) {
      validateTranslationMap(relativeFile, `${label}.menu_name`, item.menu_name);
    }
    if (item.note !== undefined && !isObject(item.note)) {
      report(relativeFile, `${label}.note must be an object`);
    }
    if (item.tags !== undefined) {
      if (!Array.isArray(item.tags)) {
        report(relativeFile, `${label}.tags must be an array`);
      } else {
        for (const tag of item.tags) {
          if (!Object.prototype.hasOwnProperty.call(tagMap, tag)) {
            report(relativeFile, `${label} uses unknown tag "${tag}"`);
          }
        }
      }
    }
    if (!Array.isArray(item.prices) || item.prices.length === 0) {
      report(relativeFile, `${label}.prices must be a non-empty array`);
      return;
    }

    const seenSizes = new Set();
    item.prices.forEach((priceEntry, priceIndex) => {
      const priceLabel = `${label}.prices[${priceIndex}]`;
      if (!isObject(priceEntry)) {
        report(relativeFile, `${priceLabel} must be an object`);
        return;
      }
      if (typeof priceEntry.size !== "string" || !sizeMap[priceEntry.size]) {
        report(relativeFile, `${priceLabel} uses unknown size "${priceEntry.size}"`);
      } else {
        if (seenSizes.has(priceEntry.size)) {
          report(relativeFile, `${priceLabel} repeats size "${priceEntry.size}"`);
        }
        seenSizes.add(priceEntry.size);
      }
      if (!Array.isArray(priceEntry.history) || priceEntry.history.length === 0) {
        report(relativeFile, `${priceLabel}.history must be a non-empty array`);
        return;
      }

      let previousDate = null;
      priceEntry.history.forEach((entry, historyIndex) => {
        const historyLabel = `${priceLabel}.history[${historyIndex}]`;
        if (!isObject(entry)) {
          report(relativeFile, `${historyLabel} must be an object`);
          return;
        }
        if (
          typeof entry.price !== "number" ||
          !Number.isFinite(entry.price) ||
          entry.price <= 0
        ) {
          report(
            relativeFile,
            `${historyLabel}.price must be a positive number in NT$`
          );
        }
        if (!isValidDate(entry.date)) {
          report(relativeFile, `${historyLabel}.date "${entry.date}" is not a valid YYYY-MM-DD date`);
        } else {
          if (previousDate !== null && entry.date <= previousDate) {
            report(
              relativeFile,
              `${historyLabel}.date "${entry.date}" must be after "${previousDate}"`
            );
          }
          previousDate = entry.date;
        }
        if (!isValidDate(entry.checked_date)) {
          report(
            relativeFile,
            `${historyLabel}.checked_date "${entry.checked_date}" is not a valid YYYY-MM-DD date`
          );
        } else if (isValidDate(entry.date) && entry.checked_date < entry.date) {
          report(
            relativeFile,
            `${historyLabel}.checked_date "${entry.checked_date}" is before date "${entry.date}"`
          );
        }
      });
    });
  });
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(error);
  }
  console.error(`Validation failed with ${errors.length} error(s).`);
  process.exit(1);
}

console.log("Validation passed.");
