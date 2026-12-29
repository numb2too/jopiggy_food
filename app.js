const LANGUAGES = [
  { id: "zh-TW", label: "繁體中文" },
  { id: "en", label: "English" },
  { id: "ja", label: "日本語" },
  { id: "ko", label: "한국어" },
];

const state = {
  lang: "zh-TW",
  query: "",
  tag: null,
  showUnavailable: false,
  data: null,
};

const els = {};

function byId(id) {
  return document.getElementById(id);
}

function normalizeText(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function pickTranslation(map, lang) {
  if (!map || typeof map !== "object") return "";
  for (const key of [lang, "en", "zh-TW"]) {
    if (typeof map[key] === "string" && map[key].trim() !== "") {
      return map[key];
    }
  }
  return "";
}

function uiText(key) {
  const entry = state.data && state.data.ui ? state.data.ui[key] : null;
  const value = pickTranslation(entry, state.lang);
  return value || key;
}

function translateMap(map) {
  return pickTranslation(map, state.lang);
}

async function loadJson(relativePath) {
  const response = await fetch(relativePath);
  if (!response.ok) {
    throw new Error(`Failed to load ${relativePath}: ${response.status}`);
  }
  return response.json();
}

async function loadData() {
  const [index, dishes, sizes, tags, ui] = await Promise.all([
    loadJson("./data/index.json"),
    loadJson("./data/dishes.json"),
    loadJson("./data/sizes.json"),
    loadJson("./data/tags.json"),
    loadJson("./data/ui.json"),
  ]);

  if (!Array.isArray(index)) {
    throw new Error("data/index.json must be an array of restaurant IDs");
  }

  const restaurants = await Promise.all(
    index.map((id) => loadJson(`./data/restaurants/${id}.json`))
  );

  return { index, dishes, sizes, tags, ui, restaurants };
}

function buildEntries(data) {
  const entries = [];
  const { dishes, tags, restaurants } = data;

  for (const restaurant of restaurants) {
    for (const item of restaurant.menu || []) {
      const available =
        restaurant.enabled !== false && item.enabled !== false;
      const dish = dishes[item.dish_id];
      if (!dish) continue;

      const itemTags = Array.from(
        new Set([...(dish.tags || []), ...(item.tags || [])])
      );

      const searchParts = [];
      const addMap = (map) => {
        if (!map || typeof map !== "object") return;
        for (const lang of LANGUAGES.map((entry) => entry.id)) {
          if (typeof map[lang] === "string") searchParts.push(map[lang]);
        }
      };

      addMap(dish);
      addMap(item.menu_name);
      for (const alias of dish.aliases || []) searchParts.push(alias);
      for (const tagId of itemTags) {
        const tag = tags[tagId];
        searchParts.push(tagId);
        if (tag) {
          addMap(tag);
          for (const alias of tag.aliases || []) searchParts.push(alias);
        }
      }
      const searchText = normalizeText(searchParts.join(" "));

      for (const priceEntry of item.prices || []) {
        const history = priceEntry.history || [];
        const latest = history[history.length - 1];
        if (!latest) continue;
        entries.push({
          restaurant,
          item,
          dish,
          tags: itemTags,
          priceEntry,
          latest,
          searchText,
          available,
        });
      }
    }
  }

  return entries;
}

function parseIsoDate(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isStale(checkedDate, now = new Date()) {
  const checked = parseIsoDate(checkedDate);
  if (Number.isNaN(checked.getTime())) return false;
  const cutoff = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
  return checked < cutoff;
}

function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function languageLabel(langId) {
  const language = LANGUAGES.find((entry) => entry.id === langId);
  return language ? language.label : langId;
}

function renderStaticText() {
  document.documentElement.lang = state.lang;
  document.title = uiText("site_title");

  els.siteTitle.textContent = uiText("site_title");
  els.dialogTitle.textContent = uiText("search");
  els.searchLabel.textContent = uiText("search");
  els.searchInput.placeholder = uiText("search_placeholder");
  els.searchButton.textContent = uiText("search");
  els.closeSearch.textContent = uiText("close");
  els.tagButtons.setAttribute("aria-label", uiText("tags"));
  els.languageSwitches.forEach((nav) =>
    nav.setAttribute("aria-label", uiText("language"))
  );
  els.showUnavailableLabel.textContent = uiText("show_unavailable");
  els.showUnavailable.checked = state.showUnavailable;
  els.portionNote.textContent = uiText("portion_note");
  els.openSearch.textContent = uiText("search");

  els.orderSlipLabel.textContent = uiText("order_slip");
  els.chopstickLabel.textContent = uiText("chopstick_holder");
  els.chopstickHint.textContent = uiText("random");
  els.teacupLabel.textContent = uiText("teacup");
  els.teacupHint.textContent = `${uiText("language")}: ${languageLabel(state.lang)}`;

  els.languageButtons.forEach((button) => {
    const active = button.dataset.lang === state.lang;
    button.setAttribute("aria-pressed", String(active));
  });
}

function renderLanguageButtons() {
  els.languageButtons = [];
  for (const container of els.languageSwitches) {
    container.replaceChildren();
    for (const language of LANGUAGES) {
      const button = createElement("button", "language-button", language.label);
      button.type = "button";
      button.dataset.lang = language.id;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        state.lang = language.id;
        render();
      });
      els.languageButtons.push(button);
      container.append(button);
    }
  }
}

function renderTagButtons() {
  const { tags } = state.data;
  els.tagButtons.replaceChildren();

  const allButton = createElement("button", "tag-button", uiText("all_tags"));
  allButton.type = "button";
  allButton.setAttribute("aria-pressed", String(state.tag === null));
  allButton.addEventListener("click", () => {
    state.tag = null;
    render();
  });
  els.tagButtons.append(allButton);

  for (const [tagId, tag] of Object.entries(tags)) {
    const button = createElement(
      "button",
      "tag-button",
      translateMap(tag) || tagId
    );
    button.type = "button";
    button.setAttribute("aria-pressed", String(state.tag === tagId));
    button.addEventListener("click", () => {
      state.tag = state.tag === tagId ? null : tagId;
      render();
    });
    els.tagButtons.append(button);
  }
}

function renderResult(entry) {
  const { restaurant, item, dish, priceEntry, latest } = entry;
  const li = createElement("li", "result");
  const card = createElement("article", "result-card");

  const head = createElement("div", "result-head");
  const menuName = translateMap(item.menu_name);
  const dishName = translateMap(dish);
  const title = createElement("h2", "result-title", menuName || dishName);
  const price = createElement("span", "price", `NT$ ${latest.price}`);
  head.append(title, price);
  card.append(head);

  if (menuName) {
    card.append(createElement("p", "base-dish", dishName));
  }

  if (!entry.available) {
    li.classList.add("is-unavailable");
  }

  const meta = createElement("p", "result-meta");
  const restaurantName = translateMap(restaurant.name);
  meta.append(
    createElement("span", "restaurant-name", restaurantName),
    createElement(
      "span",
      "size-label",
      `${uiText("size")}: ${translateMap(state.data.sizes[priceEntry.size]) || priceEntry.size}`
    ),
    createElement(
      "span",
      "checked-date",
      `${uiText("checked")}: ${latest.checked_date}`
    )
  );
  if (!entry.available) {
    meta.append(
      createElement("span", "unavailable-badge", uiText("unavailable"))
    );
  }
  card.append(meta);

  const note = translateMap(item.note);
  if (note) {
    card.append(createElement("p", "note", note));
  }

  const history = priceEntry.history || [];
  if (history.length > 0) {
    const details = createElement("details", "price-history");
    details.append(
      createElement("summary", "price-history-summary", uiText("history"))
    );
    const historyList = createElement("ul", "price-history-list");
    for (const entry of history) {
      const itemLine = createElement(
        "li",
        "price-history-item",
        `${entry.date} — NT$ ${entry.price} · ${uiText("checked")}: ${entry.checked_date}`
      );
      historyList.append(itemLine);
    }
    details.append(historyList);
    card.append(details);
  }

  const actions = createElement("div", "result-actions");
  if (typeof restaurant.maps_url === "string" && /^https?:\/\//.test(restaurant.maps_url)) {
    const mapsLink = createElement("a", "maps-link", uiText("maps"));
    mapsLink.href = restaurant.maps_url;
    mapsLink.target = "_blank";
    mapsLink.rel = "noopener noreferrer";
    mapsLink.setAttribute(
      "aria-label",
      `${uiText("maps")} - ${restaurantName}`
    );
    actions.append(mapsLink);
  }
  if (isStale(latest.checked_date)) {
    actions.append(
      createElement("span", "stale-badge", uiText("stale"))
    );
  }
  if (actions.childNodes.length > 0) {
    card.append(actions);
  }

  li.append(card);
  return li;
}

function renderResults() {
  if (!state.data) return;
  const normalizedQuery = normalizeText(state.query);
  const entries = buildEntries(state.data).filter((entry) => {
    if (!entry.available && !state.showUnavailable) return false;
    if (state.tag !== null && !entry.tags.includes(state.tag)) return false;
    if (normalizedQuery && !entry.searchText.includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  entries.sort((a, b) => {
    if (a.available !== b.available) return a.available ? -1 : 1;
    const priceDiff = a.latest.price - b.latest.price;
    if (priceDiff !== 0) return priceDiff;
    const dateDiff = String(b.latest.checked_date).localeCompare(
      String(a.latest.checked_date)
    );
    if (dateDiff !== 0) return dateDiff;
    const restaurantDiff = translateMap(a.restaurant.name).localeCompare(
      translateMap(b.restaurant.name),
      state.lang
    );
    if (restaurantDiff !== 0) return restaurantDiff;
    return translateMap(a.dish).localeCompare(
      translateMap(b.dish),
      state.lang
    );
  });

  els.results.replaceChildren();
  if (entries.length === 0) {
    els.status.textContent = uiText("no_results");
    els.status.classList.remove("error");
    return;
  }

  els.status.textContent = "";
  els.status.classList.remove("error");
  const fragment = document.createDocumentFragment();
  for (const entry of entries) {
    fragment.append(renderResult(entry));
  }
  els.results.append(fragment);
}

function render() {
  if (!state.data) return;
  renderStaticText();
  renderTagButtons();
  renderResults();
}

function openSearchDialog() {
  if (!state.data) return;
  if (!els.searchDialog.open) {
    els.searchDialog.showModal();
  }
  els.searchInput.focus();
}

function cycleLanguage() {
  const currentIndex = LANGUAGES.findIndex(
    (entry) => entry.id === state.lang
  );
  const next = LANGUAGES[(currentIndex + 1) % LANGUAGES.length];
  state.lang = next.id;
  els.srAnnounce.textContent = `${uiText("language")}: ${next.label}`;
  render();
}

function pickRandomDish() {
  if (!state.data) return;
  const entries = buildEntries(state.data).filter((entry) => entry.available);
  if (entries.length === 0) {
    openSearchDialog();
    return;
  }
  const entry = entries[Math.floor(Math.random() * entries.length)];
  const dishName = translateMap(entry.dish) || translateMap(entry.item.menu_name);
  state.tag = null;
  state.query = dishName;
  els.searchInput.value = dishName;
  render();
  openSearchDialog();
}

function renderLoadError(error) {
  console.error(error);
  const message =
    "無法載入資料，請稍後再試 / Could not load data. Please try again.";
  els.loadError.textContent = message;
  els.loadError.hidden = false;
  els.status.textContent = message;
  els.status.classList.add("error");
  els.status.setAttribute("role", "alert");
  els.results.replaceChildren();
  els.searchButton.disabled = true;
  els.searchInput.disabled = true;
  els.openSearch.disabled = true;
  els.orderSlip.disabled = true;
  els.chopstickHolder.disabled = true;
}

async function init() {
  els.siteTitle = byId("site-title");
  els.languageSwitches = [
    byId("language-switch"),
    byId("dialog-language-switch"),
  ];
  els.openSearch = byId("open-search");
  els.orderSlip = byId("order-slip");
  els.orderSlipLabel = byId("order-slip-label");
  els.chopstickHolder = byId("chopstick-holder");
  els.chopstickLabel = byId("chopstick-label");
  els.chopstickHint = byId("chopstick-hint");
  els.teacup = byId("teacup");
  els.teacupLabel = byId("teacup-label");
  els.teacupHint = byId("teacup-hint");
  els.loadError = byId("load-error");
  els.searchDialog = byId("search-dialog");
  els.dialogTitle = byId("dialog-title");
  els.closeSearch = byId("close-search");
  els.searchForm = byId("search-form");
  els.searchLabel = byId("search-label");
  els.searchInput = byId("search-input");
  els.searchButton = byId("search-button");
  els.tagButtons = byId("tag-buttons");
  els.showUnavailable = byId("show-unavailable");
  els.showUnavailableLabel = byId("show-unavailable-label");
  els.portionNote = byId("portion-note");
  els.status = byId("status");
  els.results = byId("results");
  els.srAnnounce = byId("sr-announce");
  els.languageButtons = [];

  renderLanguageButtons();

  els.searchInput.addEventListener("input", (event) => {
    state.query = event.target.value;
    renderResults();
  });
  els.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    state.query = els.searchInput.value;
    renderResults();
  });

  els.openSearch.addEventListener("click", openSearchDialog);
  els.orderSlip.addEventListener("click", openSearchDialog);
  els.closeSearch.addEventListener("click", () => els.searchDialog.close());
  els.searchDialog.addEventListener("click", (event) => {
    if (event.target === els.searchDialog) els.searchDialog.close();
  });
  els.teacup.addEventListener("click", cycleLanguage);
  els.chopstickHolder.addEventListener("click", pickRandomDish);
  els.showUnavailable.addEventListener("change", (event) => {
    state.showUnavailable = event.target.checked;
    renderResults();
  });

  try {
    state.data = await loadData();
    render();
  } catch (error) {
    renderLoadError(error);
  }
}

init();
