const UI_STORAGE_KEY = "wows-clan-wars-ui-v1";
const DATA_STORAGE_PREFIX = "wows-clan-wars-data-v3";
const TABLE_NAME = "wows_room_data";

const players = [
  "Dudulix",
  "Zack",
  "Taureau",
  "Canard",
  "Jim",
  "Hubert",
  "Brakasai",
  "Freud",
  "Saffakir",
  "Le Sequane",
  "Suppo",
  "1Zou1",
  "Glauynder",
];

const shipGroups = [
  {
    key: "dd",
    label: "DD",
    ships: [
      "Gearing",
      "Somers",
      "Hayate",
      "Hoffmann",
      "Grozovoi",
      "Daring",
      "Z-52",
      "Marceau",
      "Cassard",
      "Yueyang",
      "Lushun",
      "Gdansk",
      "Smaland",
      "Tromp",
      "Vampire 2",
      "Pampa",
    ],
  },
  {
    key: "cruiser",
    label: "Croiseurs",
    ships: [
      "Des Moines",
      "Salem",
      "Hawaii",
      "Nevsky",
      "Petro ou Ptr",
      "Moskva",
      "Castilla",
      "Prinz Adalbert",
      "Bremen",
      "Minotaur",
      "Marseille",
      "Napoli",
      "Svea",
      "Gouden",
      "Utrecht",
      "Prins van",
      "Brisbane",
      "Pioneer",
      "San Martin",
    ],
  },
  {
    key: "bb",
    label: "BB",
    ships: [
      "Montana",
      "Rhode Island",
      "Kremlin",
      "Sibir",
      "Ohio",
      "Thor",
      "Libertad",
      "Vermont",
    ],
  },
];

const statusOptions = [
  { value: "", label: "-", shortLabel: "-", className: "empty" },
  { value: "mastered", label: "Maitrise", shortLabel: "A", className: "mastered" },
  { value: "average", label: "Moyen", shortLabel: "B", className: "average" },
  { value: "never_played", label: "Jamais joue", shortLabel: "C", className: "never_played" },
  { value: "missing_ship", label: "Pas le navire", shortLabel: "D", className: "missing_ship" },
];

const tableHead = document.getElementById("table-head");
const tableBody = document.getElementById("table-body");
const summaryText = document.getElementById("summary-text");
const liveDot = document.getElementById("live-dot");
const playerFocusSelect = document.getElementById("player-focus");
const playerFilterInput = document.getElementById("player-filter");
const shipFilterInput = document.getElementById("ship-filter");
const classFilterSelect = document.getElementById("class-filter");
const statusFilterSelect = document.getElementById("status-filter");
const clearFiltersButton = document.getElementById("clear-filters-button");
const shareLinkInput = document.getElementById("share-link");
const copyLinkButton = document.getElementById("copy-link-button");

const flatShips = shipGroups.flatMap((group) =>
  group.ships.map((ship) => ({
    groupKey: group.key,
    groupLabel: group.label,
    name: ship,
    id: `${group.key}:${ship}`,
  })),
);

const appConfig = window.WOWS_CONFIG || {};
const roomId = getRoomId();
const dataStorageKey = `${DATA_STORAGE_PREFIX}:${roomId}`;
const supabaseClient = createSupabaseClient();

let availability = {};
let saveTimer = null;
let isSaving = false;
let supabaseReady = Boolean(supabaseClient);

buildPlayerFocus();
buildClassFilter();
restoreUiPrefs();
applyPlayerFromUrl();
initShareLink();

playerFocusSelect.addEventListener("change", handlePlayerFocusChange);
playerFilterInput.addEventListener("input", applyFilters);
shipFilterInput.addEventListener("input", applyFilters);
classFilterSelect.addEventListener("change", applyFilters);
statusFilterSelect.addEventListener("change", applyFilters);
clearFiltersButton.addEventListener("click", clearFilters);
copyLinkButton.addEventListener("click", copyShareLink);
window.addEventListener("beforeunload", flushPendingSave);

main();

async function main() {
  setLiveStatus("connecting");
  availability = await loadSavedData();
  renderTable();
  applyFilters();
  updateSummary();
  setLiveStatus(supabaseReady ? "connected" : "error");
}

function createSupabaseClient() {
  const url = appConfig.supabaseUrl || "";
  const key = appConfig.supabaseAnonKey || "";

  if (!url || !key || url.includes("VOTRE-PROJET") || key.includes("VOTRE-CLE")) {
    console.error("Configure config.js avec ton URL et ta cle Supabase.");
    return null;
  }

  if (!window.supabase?.createClient) {
    console.error("Bibliotheque Supabase non chargee.");
    return null;
  }

  return window.supabase.createClient(url, key);
}

function getRoomId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room") || appConfig.defaultRoomId || "clan-wars-saison-34";
}

function initShareLink() {
  const url = new URL(window.location.href);
  url.searchParams.delete("player");
  shareLinkInput.value = url.toString();
}

async function copyShareLink() {
  try {
    await navigator.clipboard.writeText(shareLinkInput.value);
  } catch {
    shareLinkInput.select();
    document.execCommand("copy");
  }
}

function restoreUiPrefs() {
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY);
    if (!raw) {
      return;
    }

    const uiPrefs = JSON.parse(raw);
    if (typeof uiPrefs.playerFocus === "string") {
      playerFocusSelect.value = uiPrefs.playerFocus;
    }
  } catch (error) {
    console.error(error);
  }
}

function saveUiPrefs() {
  localStorage.setItem(
    UI_STORAGE_KEY,
    JSON.stringify({
      playerFocus: playerFocusSelect.value,
    }),
  );
}

function setLiveStatus(state) {
  liveDot.className = `live-dot ${state}`;
}

function loadLocalData() {
  try {
    const raw = localStorage.getItem(dataStorageKey);
    if (!raw) {
      return { data: {}, updatedAt: "" };
    }

    const parsed = JSON.parse(raw);
    return {
      data: parsed.data && typeof parsed.data === "object" ? parsed.data : {},
      updatedAt: parsed.updatedAt || "",
    };
  } catch {
    return { data: {}, updatedAt: "" };
  }
}

function saveLocalData(updatedAt = new Date().toISOString()) {
  localStorage.setItem(
    dataStorageKey,
    JSON.stringify({
      data: availability,
      updatedAt,
    }),
  );
}

function countFilledCells(data = availability) {
  let count = 0;
  Object.values(data).forEach((ships) => {
    count += Object.keys(ships).length;
  });
  return count;
}

async function loadFromSupabase() {
  if (!supabaseClient) {
    return { data: {}, updatedAt: "" };
  }

  const { data, error } = await supabaseClient
    .from(TABLE_NAME)
    .select("data, updated_at")
    .eq("room_id", roomId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return { data: {}, updatedAt: "" };
  }

  return {
    data: data.data && typeof data.data === "object" ? data.data : {},
    updatedAt: data.updated_at || "",
  };
}

async function saveToSupabase(data) {
  if (!supabaseClient) {
    return false;
  }

  const updatedAt = new Date().toISOString();
  const { error } = await supabaseClient.from(TABLE_NAME).upsert(
    {
      room_id: roomId,
      data,
      updated_at: updatedAt,
    },
    { onConflict: "room_id" },
  );

  if (error) {
    throw error;
  }

  saveLocalData(updatedAt);
  return true;
}

async function loadSavedData() {
  const local = loadLocalData();
  let remote = { data: {}, updatedAt: "" };

  if (supabaseClient) {
    try {
      remote = await loadFromSupabase();
      supabaseReady = true;
    } catch (error) {
      console.error(error);
      supabaseReady = false;
    }
  }

  const remoteCount = countFilledCells(remote.data);
  const localCount = countFilledCells(local.data);

  let chosen = remote.data;

  if (localCount > remoteCount) {
    chosen = local.data;
    if (supabaseClient) {
      try {
        await saveToSupabase(chosen);
        supabaseReady = true;
      } catch (error) {
        console.error(error);
        supabaseReady = false;
      }
    }
  }

  availability = cloneData(chosen);
  saveLocalData(remote.updatedAt || local.updatedAt || new Date().toISOString());
  return availability;
}

function cloneData(data) {
  return JSON.parse(JSON.stringify(data || {}));
}

async function saveToServer(data) {
  if (!supabaseClient || isSaving) {
    return false;
  }

  isSaving = true;

  try {
    await saveToSupabase(data);
    supabaseReady = true;
    setLiveStatus("connected");
    return true;
  } catch (error) {
    console.error(error);
    supabaseReady = false;
    setLiveStatus("error");
    return false;
  } finally {
    isSaving = false;
  }
}

function scheduleSave() {
  saveLocalData();

  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    saveTimer = null;
    await saveToServer(availability);
  }, 400);
}

function flushPendingSave() {
  saveLocalData();
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
}

function buildPlayerFocus() {
  players.forEach((player) => {
    const option = document.createElement("option");
    option.value = player;
    option.textContent = player;
    playerFocusSelect.appendChild(option);
  });
}

function buildClassFilter() {
  shipGroups.forEach((group) => {
    const option = document.createElement("option");
    option.value = group.key;
    option.textContent = group.label;
    classFilterSelect.appendChild(option);
  });
}

function applyPlayerFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const player = params.get("player");

  if (player && players.includes(player)) {
    playerFocusSelect.value = player;
    playerFilterInput.value = player;
  }
}

function renderTable() {
  tableHead.innerHTML = "";
  tableBody.innerHTML = "";

  const groupRow = document.createElement("tr");
  const shipRow = document.createElement("tr");

  const corner = document.createElement("th");
  corner.className = "corner";
  corner.rowSpan = 2;
  corner.textContent = "Joueur";
  groupRow.appendChild(corner);

  shipGroups.forEach((group) => {
    const groupCell = document.createElement("th");
    groupCell.className = "group";
    groupCell.colSpan = group.ships.length;
    groupCell.dataset.groupKey = group.key;
    groupCell.textContent = group.label;
    groupRow.appendChild(groupCell);

    group.ships.forEach((ship) => {
      const shipCell = document.createElement("th");
      shipCell.className = `ship-name ${group.key}`;
      shipCell.dataset.shipId = `${group.key}:${ship}`;
      shipCell.dataset.shipName = ship.toLowerCase();
      shipCell.dataset.groupKey = group.key;
      shipCell.textContent = ship;
      shipRow.appendChild(shipCell);
    });
  });

  tableHead.appendChild(groupRow);
  tableHead.appendChild(shipRow);

  players.forEach((player) => {
    const row = document.createElement("tr");
    row.dataset.playerName = player.toLowerCase();

    const playerCell = document.createElement("td");
    playerCell.className = "player-name";
    playerCell.textContent = player;
    row.appendChild(playerCell);

    flatShips.forEach((ship) => {
      const status = getStatus(player, ship.id);
      const cell = document.createElement("td");
      cell.className = `status-cell ${status || "empty"}`;
      cell.dataset.shipId = ship.id;
      cell.dataset.groupKey = ship.groupKey;
      cell.dataset.playerName = player.toLowerCase();
      cell.dataset.status = status || "empty";

      const select = document.createElement("select");
      select.className = `status-select ${status || "empty"}`;
      select.dataset.player = player;
      select.dataset.shipId = ship.id;
      select.setAttribute("aria-label", `${player} - ${ship.name}`);

      statusOptions.forEach((optionData) => {
        const option = document.createElement("option");
        option.value = optionData.value;
        option.textContent = optionData.label;
        option.selected = optionData.value === status;
        select.appendChild(option);
      });

      select.addEventListener("change", handleStatusChange);
      cell.appendChild(select);
      row.appendChild(cell);
    });

    tableBody.appendChild(row);
  });
}

function getStatus(player, shipId) {
  return availability[player]?.[shipId] || "";
}

function handleStatusChange(event) {
  const select = event.target;
  const player = select.dataset.player;
  const shipId = select.dataset.shipId;
  const value = select.value;

  setAvailabilityValue(player, shipId, value);
  updateCellState(select, value);
  applyFilters();
  updateSummary();
  scheduleSave();
}

function setAvailabilityValue(player, shipId, value) {
  if (!availability[player]) {
    availability[player] = {};
  }

  if (value) {
    availability[player][shipId] = value;
  } else if (availability[player]) {
    delete availability[player][shipId];
  }

  if (availability[player] && Object.keys(availability[player]).length === 0) {
    delete availability[player];
  }
}

function updateCellState(select, status) {
  const cell = select.closest("td");
  const className = status || "empty";
  cell.className = `status-cell ${className}`;
  cell.dataset.status = className;
  select.className = `status-select ${className}`;
}

function applyFilters() {
  const playerFilter = playerFilterInput.value.trim().toLowerCase();
  const shipFilter = shipFilterInput.value.trim().toLowerCase();
  const classFilter = classFilterSelect.value;
  const statusFilter = statusFilterSelect.value;
  const playerFocus = playerFocusSelect.value.toLowerCase();

  const rows = Array.from(tableBody.querySelectorAll("tr"));
  const shipHeaders = Array.from(document.querySelectorAll("th.ship-name"));
  const groupHeaders = Array.from(document.querySelectorAll("th.group"));

  const visibleShipIds = new Set();

  shipHeaders.forEach((header) => {
    const matchesShip = header.dataset.shipName.includes(shipFilter);
    const matchesClass = classFilter === "all" || header.dataset.groupKey === classFilter;
    const visible = matchesShip && matchesClass;
    header.classList.toggle("col-hidden", !visible);

    if (visible) {
      visibleShipIds.add(header.dataset.shipId);
    }
  });

  groupHeaders.forEach((groupHeader) => {
    const visibleCount = shipHeaders.filter(
      (header) =>
        header.dataset.groupKey === groupHeader.dataset.groupKey &&
        !header.classList.contains("col-hidden"),
    ).length;

    groupHeader.colSpan = Math.max(visibleCount, 1);
    groupHeader.classList.toggle("col-hidden", visibleCount === 0);
  });

  rows.forEach((row) => {
    const matchesPlayer =
      row.dataset.playerName.includes(playerFilter) &&
      (playerFocus === "all" || row.dataset.playerName === playerFocus.toLowerCase());
    const cells = Array.from(row.querySelectorAll("td.status-cell"));

    let rowHasVisibleMatch = false;

    cells.forEach((cell) => {
      const shipVisible = visibleShipIds.has(cell.dataset.shipId);
      const statusMatches =
        statusFilter === "all" ||
        (statusFilter === "empty" && cell.dataset.status === "empty") ||
        cell.dataset.status === statusFilter;

      const visible = shipVisible && statusMatches;
      cell.classList.toggle("col-hidden", !visible);

      if (visible) {
        rowHasVisibleMatch = true;
      }
    });

    row.classList.toggle("row-hidden", !(matchesPlayer && rowHasVisibleMatch));
    row.classList.toggle("focused-row", playerFocus !== "all" && row.dataset.playerName === playerFocus);
  });

  updateSummary();
}

function updateSummary() {
  const visibleRows = Array.from(tableBody.querySelectorAll("tr:not(.row-hidden)"));
  const counts = {
    mastered: 0,
    average: 0,
    never_played: 0,
    missing_ship: 0,
    empty: 0,
  };

  visibleRows.forEach((row) => {
    const visibleCells = Array.from(row.querySelectorAll("td.status-cell:not(.col-hidden)"));
    visibleCells.forEach((cell) => {
      const value = cell.dataset.status || "empty";
      counts[value] += 1;
    });
  });

  summaryText.textContent =
    `${visibleRows.length} joueur(s) visible(s), ` +
    `${counts.mastered + counts.average + counts.never_played + counts.missing_ship + counts.empty} case(s) visible(s), ` +
    `${counts.mastered} maitrises, ${counts.average} moyens, ` +
    `${counts.never_played} jamais joues, ${counts.missing_ship} sans navire, ` +
    `${counts.empty} non renseignes.`;
}

function handlePlayerFocusChange() {
  const selectedPlayer = playerFocusSelect.value;

  if (selectedPlayer === "all") {
    playerFilterInput.value = "";
    updateUrlPlayer(null);
  } else {
    playerFilterInput.value = selectedPlayer;
    updateUrlPlayer(selectedPlayer);
  }

  saveUiPrefs();
  applyFilters();
}

function updateUrlPlayer(player) {
  const url = new URL(window.location.href);

  if (player) {
    url.searchParams.set("player", player);
  } else {
    url.searchParams.delete("player");
  }

  window.history.replaceState({}, "", url);
  initShareLink();
}

function clearFilters() {
  playerFocusSelect.value = "all";
  playerFilterInput.value = "";
  shipFilterInput.value = "";
  classFilterSelect.value = "all";
  statusFilterSelect.value = "all";
  updateUrlPlayer(null);
  saveUiPrefs();
  applyFilters();
}
