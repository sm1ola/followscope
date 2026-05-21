const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const uploadIcon = document.getElementById("uploadIcon");
const dropTitle = document.getElementById("dropTitle");
const errorBox = document.getElementById("errorBox");
const results = document.getElementById("results");
const checker = document.getElementById("checker");
const fileNameEl = document.getElementById("fileName");
const followersCount = document.getElementById("followersCount");
const followingCount = document.getElementById("followingCount");
const notBackCount = document.getElementById("notBackCount");
const mutualsCount = document.getElementById("mutualsCount");
const usersEl = document.getElementById("users");
const searchInput = document.getElementById("searchInput");
const listTitle = document.getElementById("listTitle");
const listDescription = document.getElementById("listDescription");
const exportBtn = document.getElementById("exportBtn");
const newFileBtn = document.getElementById("newFileBtn");
const backHomeBtn = document.getElementById("backHomeBtn");
const tabButtons = document.querySelectorAll(".tab");

const brandBtn = document.getElementById("brandBtn");
const navStartBtn = document.getElementById("navStartBtn");
const uploadExportBtn = document.getElementById("uploadExportBtn");
const viewGuideBtn = document.getElementById("viewGuideBtn");

let followers = new Set();
let following = new Set();
let lists = {};
let activeTab = "notFollowingBack";
let debugFiles = [];

const tabInfo = {
  notFollowingBack: {
    title: "Don’t follow you back",
    description: "People you follow who don’t follow you back.",
    file: "not_following_back.txt"
  },
  youDontFollowBack: {
    title: "You don’t follow back",
    description: "People who follow you, but you don’t follow back.",
    file: "you_dont_follow_back.txt"
  },
  mutuals: {
    title: "Mutuals",
    description: "People where both of you follow each other.",
    file: "mutuals.txt"
  }
};

function scrollToElement(id) {
  const element = document.getElementById(id);

  if (element) {
    element.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

function normalizeUsername(value) {
  return String(value || "").trim().replace(/^@/, "").toLowerCase();
}

function isValidInstagramUsername(username) {
  return /^[a-zA-Z0-9._]{1,30}$/.test(username) && username !== "_u";
}

function extractInstagramUsernameFromUrl(value) {
  if (typeof value !== "string") return "";

  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);

    if (!parts.length) return "";

    if (parts[0] === "_u") {
      return parts[1] ? normalizeUsername(parts[1]) : "";
    }

    return normalizeUsername(parts[0]);
  } catch {
    const match = value.match(/instagram\.com\/(?:_u\/)?([^/?#]+)/i);
    return match && match[1] ? normalizeUsername(match[1]) : "";
  }
}

function extractUsernamesDeep(input) {
  const usernames = new Set();

  function addUsername(value) {
    const clean = normalizeUsername(value);

    if (isValidInstagramUsername(clean)) {
      usernames.add(clean);
    }
  }

  function walk(value) {
    if (!value) return;

    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }

    if (typeof value === "object") {
      if (Array.isArray(value.string_list_data)) {
        value.string_list_data.forEach((item) => {
          if (!item || typeof item !== "object") return;

          if (typeof item.value === "string") {
            addUsername(item.value);
          }

          if (typeof item.href === "string") {
            const fromUrl = extractInstagramUsernameFromUrl(item.href);
            if (fromUrl) addUsername(fromUrl);
          }
        });
      }

      if (typeof value.title === "string") {
        addUsername(value.title);
      }

      Object.values(value).forEach(walk);
    }
  }

  walk(input);
  return usernames;
}

async function analyzeFile(file) {
  setError("");
  setLoading(true);

  followers = new Set();
  following = new Set();
  debugFiles = [];

  try {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      throw new Error("Please upload the Instagram data export ZIP file.");
    }

    const zip = await JSZip.loadAsync(file);

    const jsonFiles = Object.values(zip.files).filter((entry) => {
      return !entry.dir && entry.name.toLowerCase().endsWith(".json");
    });

    if (!jsonFiles.length) {
      throw new Error("No JSON files found. Export your Instagram data as JSON, not HTML.");
    }

    for (const entry of jsonFiles) {
      const lower = entry.name.toLowerCase();
      const fileNameOnly = lower.split("/").pop() || lower;

      const isFollowerFile = /^followers(_\d+)?\.json$/.test(fileNameOnly);
      const isFollowingFile = fileNameOnly === "following.json";

      if (!isFollowerFile && !isFollowingFile) continue;

      const raw = await entry.async("string");

      let parsed;

      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }

      const usernames = extractUsernamesDeep(parsed);

      debugFiles.push(`${fileNameOnly}: ${usernames.size}`);

      usernames.forEach((username) => {
        if (!username) return;

        if (isFollowerFile) followers.add(username);
        if (isFollowingFile) following.add(username);
      });
    }

    if (!followers.size && !following.size) {
      throw new Error("Couldn’t find followers/following data. Make sure the ZIP includes Followers and Following in JSON format.");
    }

    if (!followers.size || !following.size) {
      throw new Error(`Found ${followers.size} followers and ${following.size} following. The export needs both lists. Make sure date range is All time.`);
    }

    fileNameEl.textContent = `${file.name} • found: ${debugFiles.join(" | ")}`;

    buildLists();
    updateStats();
    showResults();
    renderList();
  } catch (error) {
    setError(error.message || "Something went wrong while reading the ZIP.");
  } finally {
    setLoading(false);
  }
}

function buildLists() {
  const notFollowingBack = [...following].filter((name) => !followers.has(name)).sort();
  const youDontFollowBack = [...followers].filter((name) => !following.has(name)).sort();
  const mutuals = [...followers].filter((name) => following.has(name)).sort();

  lists = {
    notFollowingBack,
    youDontFollowBack,
    mutuals
  };
}

function updateStats() {
  followersCount.textContent = followers.size;
  followingCount.textContent = following.size;
  notBackCount.textContent = lists.notFollowingBack.length;
  mutualsCount.textContent = lists.mutuals.length;
}

function renderList() {
  const search = searchInput.value.toLowerCase().replace(/^@/, "").trim();
  const data = (lists[activeTab] || []).filter((username) => username.includes(search));
  const info = tabInfo[activeTab];

  listTitle.textContent = info.title;
  listDescription.textContent = info.description;
  usersEl.innerHTML = "";

  if (!data.length) {
    usersEl.innerHTML = '<div class="empty">No usernames found here.</div>';
    return;
  }

  const fragment = document.createDocumentFragment();

  data.forEach((username) => {
    const link = document.createElement("a");
    link.className = "user";
    link.href = `https://instagram.com/${username}`;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = `@${username}`;
    fragment.appendChild(link);
  });

  usersEl.appendChild(fragment);
}

function downloadTextFile(filename, lines) {
  const blob = new Blob([lines.join("\n")], {
    type: "text/plain;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = filename;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  URL.revokeObjectURL(url);
}

function setLoading(isLoading) {
  if (isLoading) {
    uploadIcon.textContent = "□";
    dropTitle.textContent = "Reading your ZIP...";
  } else {
    uploadIcon.textContent = "↑";
    dropTitle.textContent = "Drop your Instagram ZIP here";
  }
}

function setError(message) {
  if (!message) {
    errorBox.style.display = "none";
    errorBox.textContent = "";
    return;
  }

  errorBox.style.display = "block";
  errorBox.textContent = message;
  errorBox.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
}

function showResults() {
  checker.style.display = "none";
  errorBox.style.display = "none";
  results.style.display = "block";

  results.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function resetApp() {
  followers = new Set();
  following = new Set();
  lists = {};
  activeTab = "notFollowingBack";

  fileInput.value = "";
  searchInput.value = "";

  results.style.display = "none";
  checker.style.display = "block";

  setError("");

  tabButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === activeTab);
  });

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropZone.classList.add("dragging");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragging");
});

dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropZone.classList.remove("dragging");

  const file = event.dataTransfer.files[0];

  if (file) {
    analyzeFile(file);
  }
});

fileInput.addEventListener("change", (event) => {
  const file = event.target.files[0];

  if (file) {
    analyzeFile(file);
  }
});

searchInput.addEventListener("input", renderList);

exportBtn.addEventListener("click", () => {
  const info = tabInfo[activeTab];
  const lines = (lists[activeTab] || []).map((username) => `@${username}`);
  downloadTextFile(info.file, lines);
});

newFileBtn.addEventListener("click", resetApp);
backHomeBtn.addEventListener("click", resetApp);

tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeTab = button.dataset.tab;
    searchInput.value = "";

    tabButtons.forEach((btn) => btn.classList.remove("active"));
    button.classList.add("active");

    renderList();
  });
});

brandBtn.addEventListener("click", (event) => {
  event.preventDefault();
  resetApp();
});

navStartBtn.addEventListener("click", () => {
  scrollToElement("checker");
});

uploadExportBtn.addEventListener("click", () => {
  scrollToElement("checker");
});

viewGuideBtn.addEventListener("click", () => {
  scrollToElement("guideSection");
});