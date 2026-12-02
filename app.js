(function () {
  "use strict";

  try {
  // Change this front-end password before sharing the admin panel; it is not server-side security.
  const ADMIN_PASSWORD = "admin1234";
  const STORAGE_KEY = "kurdish-library-data-v1";
  const DATABASE_NAME = "YerevanKurdishLibraryDB";
  const DATABASE_STORE = "library";
  const DATABASE_RECORD_KEY = "library-data";
  const MAX_COVER_DATA_URL_LENGTH = 500000;
  const DEFAULT_SITE_TITLE = "کتێبخانەی یەریڤانی دیجیتاڵی کوردی";
  const THEME_KEY = "kurdish-library-theme";
  const MOTION_KEY = "kurdish-library-motion";
  const DEVELOPER_PROFILE_VERSION = 1;
  const ALL_CATEGORIES_ID = "all";
  const CONTACT_ID = "contact";
  const CONTACT_NAME = "پەیوەندی کردن";
  const DEVELOPER_ID = "about-developer";
  const DEVELOPER_NAME = "دەربارەی دیڤێلۆپەر";
  const fallbackCover = "https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=700&q=85";
  const baseData = cloneData(window.LIBRARY_DATA);
  let data = loadData();
  let storageReady = Promise.resolve();
  let activeCategory = null;
  let categorySort = "newest";
  let toastTimer;
  let coverImageProcessing = false;
  let editingCategoryId = null;
  let editingBookId = null;
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let motionPreference = !reducedMotionQuery.matches;

  const $ = (selector) => document.querySelector(selector);
  const nav = $("#category-nav");
  const grid = $("#book-grid");
  const searchInput = $("#search-input");
  const categorySearch = $("#category-search");
  const categoryGrid = $("#category-book-grid");
  const adminModal = $("#admin-modal");
  const categoryForm = $("#category-form");
  const bookForm = $("#book-form");
  const categorySubmitButton = categoryForm.querySelector('button[type="submit"]');
  const bookSubmitButton = bookForm.querySelector('button[type="submit"]');
  const categoryCancelButton = document.createElement("button");
  categoryCancelButton.type = "button";
  categoryCancelButton.className = "text-button edit-cancel-button";
  categoryCancelButton.textContent = "پاشگەزبوونەوە";
  categoryCancelButton.hidden = true;
  categoryForm.insertBefore(categoryCancelButton, $("#category-manage-list"));
  const bookCancelButton = document.createElement("button");
  bookCancelButton.type = "button";
  bookCancelButton.className = "text-button edit-cancel-button";
  bookCancelButton.textContent = "پاشگەزبوونەوە";
  bookCancelButton.hidden = true;
  bookForm.insertBefore(bookCancelButton, $("#book-manage-list"));
  const autoSaveStatus = document.createElement("p");
  autoSaveStatus.className = "autosave-status";
  autoSaveStatus.setAttribute("role", "status");
  autoSaveStatus.setAttribute("aria-live", "polite");
  autoSaveStatus.textContent = "بە شێوەی خۆکار سەیڤ کرا لە براوزەر";
  autoSaveStatus.hidden = true;
  const adminDashboard = $("#admin-dashboard");
  adminDashboard.insertBefore(autoSaveStatus, adminDashboard.querySelector(".admin-footnote"));
  const categoryIcons = {
    advice: "💡", stories: "📖", literature: "✒️", hadith: "☪️",
    companions: "🤝", languages: "🌐", "computer-science": "💻",
    psychology: "🧠", religion: "📿", "mamosta-krikar": "📚",
    "mamosta-makwan": "📚", medicine: "🩺", "medical-dictionary": "🧾",
    diseases: "🩹", "medical-qa": "➕", "kurdistan-politics": "🏛️",
    law: "⚖️", history: "⌛", novels: "📚", career: "🎓"
  };

  function cancelCategoryEdit() {
    editingCategoryId = null;
    categoryForm.reset();
    categorySubmitButton.textContent = "زیادکردنی بەش +";
    categoryCancelButton.hidden = true;
  }

  function cancelBookEdit() {
    editingBookId = null;
    bookForm.reset();
    bookSubmitButton.textContent = "زیادکردنی کتێب +";
    bookCancelButton.hidden = true;
  }

  function createBookId() {
    let id;
    do {
      id = `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    } while (data.books.some((book) => book.id === id));
    return id;
  }

  function cloneData(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function defaultData() {
    const defaults = cloneData(baseData);
    defaults.developerProfileVersion = DEVELOPER_PROFILE_VERSION;
    return defaults;
  }

  function validData(value) {
    return value && Array.isArray(value.categories) && Array.isArray(value.books) &&
      (value.siteTitle === undefined || (typeof value.siteTitle === "string" && value.siteTitle.length <= 80)) &&
      value.categories.every((category) => category && typeof category.id === "string" && typeof category.name === "string") &&
      value.books.every((book) => book && typeof book.id === "string" && typeof book.categoryId === "string" &&
        typeof book.title === "string" && typeof book.description === "string" && typeof book.cover === "string" && typeof book.url === "string") &&
      value.background && typeof value.background === "object" &&
      (value.developer === undefined || validDeveloperData(value.developer));
  }

  function validDeveloperData(value) {
    return value && typeof value === "object" &&
      typeof value.name === "string" && value.name.length <= 120 &&
      typeof value.role === "string" && value.role.length <= 180 &&
      typeof value.bio === "string" && value.bio.length <= 800 &&
      typeof value.email === "string" && value.email.length <= 254 &&
      typeof value.photo === "string" && value.photo.length <= 1500000 &&
      Array.isArray(value.skills) && value.skills.length <= 20 &&
      value.skills.every((skill) => typeof skill === "string" && skill.length <= 80) &&
      Array.isArray(value.socialLinks) && value.socialLinks.length <= 20 &&
      value.socialLinks.every((link) => link && typeof link.label === "string" && link.label.length <= 40 &&
        typeof link.url === "string" && link.url.length <= 500);
  }

  function loadData() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return defaultData();
      const parsed = JSON.parse(saved);
      if (!validData(parsed)) throw new TypeError("Saved library data has an invalid shape.");
      return normalizeStoredData(parsed);
    } catch (error) {
      console.warn("Could not read saved library data; using the bundled defaults.", error);
      return defaultData();
    }
  }

  function normalizeStoredData(parsed) {
    const merged = {
      ...parsed,
      categories: [...parsed.categories],
      developer: { ...cloneData(baseData.developer), ...(parsed.developer || {}) }
    };
    const savedProfileVersion = Number(merged.developerProfileVersion);
    if (!Number.isFinite(savedProfileVersion) || savedProfileVersion < DEVELOPER_PROFILE_VERSION) {
      const savedDeveloper = parsed.developer || {};
      if (!savedDeveloper.email) merged.developer.email = baseData.developer.email;
      if (!savedDeveloper.photo) merged.developer.photo = baseData.developer.photo;
      if (!savedDeveloper.socialLinks || !savedDeveloper.socialLinks.length) {
        merged.developer.socialLinks = cloneData(baseData.developer.socialLinks);
      }
      merged.developerProfileVersion = DEVELOPER_PROFILE_VERSION;
    }
    if (!merged.categories.some((category) => category.id === DEVELOPER_ID)) {
      const developerCategory = baseData.categories.find((category) => category.id === DEVELOPER_ID);
      if (developerCategory) merged.categories.push(cloneData(developerCategory));
    }
    return merged;
  }

  function openLibraryDatabase() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB is unavailable."));
        return;
      }
      const request = window.indexedDB.open(DATABASE_NAME, 1);
      request.addEventListener("upgradeneeded", () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(DATABASE_STORE)) {
          database.createObjectStore(DATABASE_STORE);
        }
      });
      request.addEventListener("success", () => resolve(request.result), { once: true });
      request.addEventListener("error", () => reject(request.error || new Error("Could not open IndexedDB.")), { once: true });
      request.addEventListener("blocked", () => reject(new Error("IndexedDB upgrade was blocked.")), { once: true });
    });
  }

  function readIndexedData(database) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DATABASE_STORE, "readonly");
      const request = transaction.objectStore(DATABASE_STORE).get(DATABASE_RECORD_KEY);
      request.addEventListener("success", () => resolve(request.result));
      request.addEventListener("error", () => reject(request.error || new Error("Could not read IndexedDB data.")));
      transaction.addEventListener("abort", () => reject(transaction.error || new Error("IndexedDB read was aborted.")));
    });
  }

  function writeIndexedData(database, value) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DATABASE_STORE, "readwrite");
      transaction.objectStore(DATABASE_STORE).put(value, DATABASE_RECORD_KEY);
      transaction.addEventListener("complete", () => resolve());
      transaction.addEventListener("error", () => reject(transaction.error || new Error("Could not write IndexedDB data.")));
      transaction.addEventListener("abort", () => reject(transaction.error || new Error("IndexedDB write was aborted.")));
    });
  }

  function isQuotaError(error) {
    return Boolean(error && (error.name === "QuotaExceededError" ||
      error.name === "NS_ERROR_DOM_QUOTA_REACHED" || error.code === 22 || error.code === 1014));
  }

  function showStorageQuotaMessage() {
    showToast("شوێنی پاشەکەوتکردن پڕ بوو. فایلی data.js دابەزێنە (Export) یان وێنەی URL بەکاربهێنە.", true);
  }

  async function initializeStorage() {
    let database;
    try {
      database = await openLibraryDatabase();
      const saved = await readIndexedData(database);
      if (saved !== undefined) {
        if (!validData(saved)) throw new TypeError("IndexedDB library data has an invalid shape.");
        data = normalizeStoredData(saved);
      } else {
        await writeIndexedData(database, cloneData(data));
      }
      database.close();
      database = null;
      renderAll();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (error) {
        console.warn("IndexedDB loaded, but the localStorage fallback could not be synchronized.", error);
        if (isQuotaError(error)) showStorageQuotaMessage();
      }
    } catch (error) {
      if (database) database.close();
      console.warn("IndexedDB is unavailable; using localStorage when possible.", error);
      if (isQuotaError(error)) showStorageQuotaMessage();
    }
  }

  async function persistData() {
    await storageReady;
    const snapshot = cloneData(data);
    let indexedError;
    let localError;
    let database;

    try {
      database = await openLibraryDatabase();
      await writeIndexedData(database, snapshot);
    } catch (error) {
      indexedError = error;
      console.error("Could not save library data in IndexedDB.", error);
    } finally {
      if (database) database.close();
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (error) {
      localError = error;
      console.error("Could not synchronize library data to localStorage.", error);
    }

    if (!indexedError || !localError) {
      autoSaveStatus.hidden = false;
      const warning = indexedError || localError;
      if (warning) {
        const message = isQuotaError(warning)
          ? "یەکێک لە شوێنەکانی پاشەکەوتکردن پڕ بوو؛ داتا لە شوێنی بەردەست پاشەکەوت کرا. فایلی data.js (Export) دابەزێنە یان وێنەی URL بەکاربهێنە."
          : "یەکێک لە شوێنەکانی پاشەکەوتکردن بەردەست نییە؛ داتا لە شوێنی تر پاشەکەوت کرا.";
        setTimeout(() => showToast(message, true), 0);
      }
      return true;
    }

    autoSaveStatus.hidden = true;
    if (isQuotaError(indexedError) || isQuotaError(localError)) showStorageQuotaMessage();
    else showToast("پاشەکەوتکردن سەرکەوتوو نەبوو؛ تکایە فایلی data.js دابەزێنە و دڵنیابە پاشەکەوتکردن لە وێبگەڕەکەت چالاکە.", true);
    return false;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function normalize(value) {
    return String(value).toLocaleLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").trim();
  }

  function showToast(message, isError) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.setAttribute("role", isError ? "alert" : "status");
    toast.setAttribute("aria-live", isError ? "assertive" : "polite");
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
  }

  function applyMotionPreference() {
    const enabled = motionPreference && !reducedMotionQuery.matches;
    const button = $("#motion-toggle");
    document.body.classList.toggle("motion-enabled", enabled);
    if (!enabled) {
      grid.classList.remove("is-entering");
      grid.querySelectorAll(".book-card").forEach(resetCardTilt);
      categoryGrid.classList.remove("is-entering");
      categoryGrid.querySelectorAll(".book-card").forEach(resetCardTilt);
    }
    button.disabled = reducedMotionQuery.matches;
    button.setAttribute("aria-pressed", String(enabled));
    const label = reducedMotionQuery.matches
      ? "جووڵە بەهۆی ڕێکخستنی کەمکردنەوەی جووڵە ناچالاکە"
      : (enabled ? "کوژاندنەوەی جووڵە" : "چالاککردنی جووڵە");
    button.setAttribute("aria-label", label);
    button.title = label;
    $("#motion-icon").textContent = enabled ? "✧" : "◌";
  }

  function resetCardTilt(card) {
    card.style.setProperty("--tilt-x", "0deg");
    card.style.setProperty("--tilt-y", "0deg");
    card.style.setProperty("--lift", "0px");
    card.style.setProperty("--glare-opacity", "0");
  }

  function attachCardTiltListeners() {
    attachCardTiltListenersTo(grid);
  }

  function attachCardTiltListenersTo(container) {
    container.querySelectorAll(".book-card").forEach((card) => {
      card.addEventListener("mousemove", (event) => {
        if (!document.body.classList.contains("motion-enabled")) return;
        const bounds = card.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        card.style.setProperty("--tilt-x", `${(0.5 - y) * 8}deg`);
        card.style.setProperty("--tilt-y", `${(x - 0.5) * 8}deg`);
        card.style.setProperty("--lift", "-5px");
        card.style.setProperty("--glare-x", `${x * 100}%`);
        card.style.setProperty("--glare-y", `${y * 100}%`);
        card.style.setProperty("--glare-opacity", ".75");
      });
      card.addEventListener("mouseleave", () => resetCardTilt(card));
    });
  }

  function categoryName(id) {
    const category = data.categories.find((entry) => entry.id === id);
    return category ? category.name : "";
  }

  function renderNavigation() {
    const categories = data.categories.filter((category) => category.id !== DEVELOPER_ID);
    const entries = [{ id: ALL_CATEGORIES_ID, name: "هەموو کتێبەکان", icon: "▦" }, ...categories.map((category, index) => ({
      id: category.id, name: category.name, index: index + 1
    }))];
    entries.push({ id: CONTACT_ID, name: CONTACT_NAME, index: categories.length + 1 });
    const developerCategory = data.categories.find((category) => category.id === DEVELOPER_ID);
    if (developerCategory) entries.push({ id: developerCategory.id, name: developerCategory.name, icon: "</>" });
    nav.innerHTML = entries.map((entry) =>
      `<a class="category-link${activeCategory === entry.id ? " active" : ""}" href="#category=${encodeURIComponent(entry.id)}" data-category="${escapeHtml(entry.id)}" ${activeCategory === entry.id ? 'aria-current="page"' : ""}>
        ${entry.icon ? `<span class="category-code-icon" aria-hidden="true">${escapeHtml(entry.icon)}</span>` : `<span class="category-number">${String(entry.index).padStart(2, "0")}</span>`}<span>${escapeHtml(entry.name)}</span>
      </a>`
    ).join("");
  }

  function bookCard(book, showCategory) {
    const category = categoryName(book.categoryId);
    const safeCover = book.cover.trim() || fallbackCover;
    return `<article class="book-card">
      <div class="book-cover-wrap">
        <img class="book-cover" src="${escapeHtml(safeCover)}" alt="بەرگی کتێبی ${escapeHtml(book.title)}" loading="lazy" referrerpolicy="no-referrer">
        ${showCategory && category ? `<span class="book-category">${escapeHtml(category)}</span>` : ""}
      </div>
      <div class="book-details">
        <h3 title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h3>
        <p>${escapeHtml(book.description)}</p>
        <a class="read-button" href="${escapeHtml(book.url)}" target="_blank" rel="noopener noreferrer">خوێندنەوە / داگرتن <span aria-hidden="true">↗</span></a>
      </div>
    </article>`;
  }

  function renderBooks() {
    const query = normalize(searchInput.value);
    const searching = query.length > 0;
    const selectedCategory = data.categories.find((category) => category.id === activeCategory);
    const categoryView = activeCategory === ALL_CATEGORIES_ID ||
      Boolean(selectedCategory && activeCategory !== DEVELOPER_ID);
    document.body.classList.toggle("category-view-active", categoryView);
    $("#category-view").hidden = !categoryView;
    if (categoryView) {
      $("#contact-panel").hidden = true;
      $("#developer-panel").hidden = true;
      grid.hidden = true;
      renderCategoryBooks();
      return;
    }

    const contact = activeCategory === CONTACT_ID && !searching;
    const aboutDeveloper = activeCategory === DEVELOPER_ID && !searching;
    $("#contact-panel").hidden = !contact;
    $("#developer-panel").hidden = !aboutDeveloper;
    grid.hidden = contact || aboutDeveloper;
    $("#empty-state").hidden = true;

    if (contact || aboutDeveloper) {
      $("#section-eyebrow").textContent = aboutDeveloper ? "پڕۆفایل و پەیوەندی" : "پەیوەندی";
      $("#section-title").textContent = aboutDeveloper ? DEVELOPER_NAME : CONTACT_NAME;
      $("#result-count").textContent = "";
      if (aboutDeveloper) renderDeveloperProfile();
      return;
    }

    const currentCategory = data.categories.find((category) => category.id === activeCategory);
    let books = data.books.filter((book) => searching || !currentCategory || book.categoryId === activeCategory);
    if (searching) {
      books = books.filter((book) => normalize(`${book.title} ${book.description}`).includes(query));
    }
    $("#section-eyebrow").textContent = searching ? "ئەنجامی گەڕان" : (currentCategory ? currentCategory.name : "کتێبخانە");
    $("#section-title").textContent = searching ? `گەڕان: ${searchInput.value.trim()}` : (currentCategory ? currentCategory.name : "کتێبەکان");
    $("#result-count").textContent = `${books.length} کتێب`;
    grid.innerHTML = books.map((book) => bookCard(book, searching)).join("");
    attachCardTiltListeners();
    grid.classList.remove("is-entering");
    if (document.body.classList.contains("motion-enabled") && books.length) {
      void grid.offsetWidth;
      grid.classList.add("is-entering");
    }
    grid.hidden = books.length === 0;
    $("#empty-state").hidden = books.length !== 0;
    $("#book-count").textContent = new Intl.NumberFormat("ckb").format(data.books.length);
  }

  function renderCategoryBooks() {
    const allBooks = activeCategory === ALL_CATEGORIES_ID;
    const category = data.categories.find((entry) => entry.id === activeCategory);
    const title = allBooks ? "هەموو کتێبەکان" : category.name;
    const matchingCategoryBooks = allBooks
      ? [...data.books]
      : data.books.filter((book) => book.categoryId === activeCategory);
    const query = normalize(categorySearch.value);
    let books = matchingCategoryBooks.filter((book) =>
      !query || normalize(`${book.title} ${book.description}`).includes(query)
    );

    if (categorySort === "alphabetical") {
      books.sort((first, second) => first.title.localeCompare(second.title, "ckb"));
    } else {
      const originalOrder = new Map(data.books.map((book, index) => [book.id, index]));
      books.sort((first, second) => {
        const firstDate = Date.parse(first.createdAt || first.addedAt || "");
        const secondDate = Date.parse(second.createdAt || second.addedAt || "");
        if (Number.isFinite(firstDate) && Number.isFinite(secondDate) && firstDate !== secondDate) {
          return secondDate - firstDate;
        }
        return originalOrder.get(second.id) - originalOrder.get(first.id);
      });
    }

    $("#category-title").textContent = title;
    $("#category-breadcrumb-title").textContent = title;
    $("#category-heading-icon").textContent = allBooks ? "📚" : (category.icon || categoryIcons[category.id] || "📚");
    $("#category-book-count").textContent = new Intl.NumberFormat("ckb").format(matchingCategoryBooks.length);
    $("#category-result-count").textContent = `${new Intl.NumberFormat("ckb").format(books.length)} کتێب`;
    categoryGrid.innerHTML = books.map((book) => bookCard(book, allBooks)).join("");
    attachCardTiltListenersTo(categoryGrid);
    categoryGrid.classList.remove("is-entering");
    if (document.body.classList.contains("motion-enabled") && books.length) {
      void categoryGrid.offsetWidth;
      categoryGrid.classList.add("is-entering");
    }
    categoryGrid.hidden = books.length === 0;
    const emptyState = $("#category-empty-state");
    emptyState.hidden = books.length !== 0;
    $("#category-empty-title").textContent = query
      ? "هیچ کتێبێک بەو گەڕانە نەدۆزرایەوە"
      : "هێشتا هیچ کتێبێک لەم بەشەدا نییە";
    $("#category-empty-message").textContent = query
      ? "وشەیەکی تر تاقی بکەرەوە."
      : "کتێبەکان بە زوویی زیاد دەکرێن.";
  }

  function isEmailAddress(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
  }

  function isDeveloperPhotoSource(value) {
    const source = String(value).trim();
    return !source || isHttpUrl(source) ||
      /^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(source) ||
      /^(?:assets\/|\.{1,2}\/)[\w./%-]+\.(?:jpe?g|png|webp|gif|svg)$/i.test(source);
  }

  function renderDeveloperProfile() {
    const profile = data.developer || baseData.developer;
    $("#developer-name").textContent = profile.name;
    $("#developer-role").textContent = profile.role;
    $("#developer-bio").textContent = profile.bio;
    $("#developer-avatar-fallback").textContent = profile.name.trim().charAt(0) || "ی";
    const photo = $("#developer-photo");
    const hasPhoto = Boolean(profile.photo && isDeveloperPhotoSource(profile.photo));
    photo.hidden = !hasPhoto;
    $("#developer-avatar-fallback").hidden = hasPhoto;
    if (hasPhoto) photo.src = profile.photo;

    $("#developer-skills").innerHTML = profile.skills.map((skill) =>
      `<span class="developer-skill">${escapeHtml(skill)}</span>`
    ).join("");
    const links = profile.socialLinks.filter((link) => link.label.trim() && isHttpUrl(link.url));
    const socialMarkup = links.map((link) => {
      const icon = new URL(link.url).hostname.toLowerCase() === "t.me" ? "✈" : "↗";
      return `<a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"><span class="social-link-icon" aria-hidden="true">${icon}</span>${escapeHtml(link.label)}</a>`;
    });
    if (isEmailAddress(profile.email)) {
      socialMarkup.push(`<a href="mailto:${escapeHtml(profile.email)}"><span class="social-link-icon" aria-hidden="true">✉</span>${escapeHtml(profile.email)}</a>`);
      $("#developer-email-address").textContent = `ئیمەیڵی پەیوەندی: ${profile.email}`;
    } else {
      $("#developer-email-address").textContent = "ئیمەیڵی پەیوەندی لە ڕێکخستنی ئەدمین زیاد بکە.";
    }
    $("#developer-links").innerHTML = socialMarkup.join("");
    updateDeveloperMailto();
  }

  function developerMailtoUrl() {
    const form = $("#developer-email-form");
    const values = new FormData(form);
    const recipient = isEmailAddress(data.developer.email) ? data.developer.email.trim() : "";
    const subject = String(values.get("subject") || "").trim() || "نامە بۆ دیڤێلۆپەری کتێبخانە";
    const body = [
      `ناوی نێردەر: ${String(values.get("senderName") || "").trim()}`,
      `ئیمەیڵی نێردەر: ${String(values.get("_replyto") || "").trim()}`,
      "",
      String(values.get("message") || "").trim()
    ].join("\n");
    return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  function updateDeveloperMailto() {
    const form = $("#developer-email-form");
    if (!form) return;
    $("#developer-mailto").href = developerMailtoUrl();
  }

  function fillDeveloperAdminForm() {
    const form = $("#developer-form");
    const profile = data.developer || baseData.developer;
    form.elements.name.value = profile.name;
    form.elements.role.value = profile.role;
    form.elements.email.value = profile.email;
    form.elements.photo.value = profile.photo;
    form.elements.bio.value = profile.bio;
    form.elements.skills.value = profile.skills.join(", ");
    form.elements.socialLinks.value = profile.socialLinks.map((link) => `${link.label} | ${link.url}`).join("\n");
  }

  function renderAll() {
    applySiteTitle();
    renderNavigation();
    renderBooks();
    renderAdminLists();
    applyBackground();
  }

  function applySiteTitle() {
    const title = typeof data.siteTitle === "string" && data.siteTitle.trim()
      ? data.siteTitle.trim() : DEFAULT_SITE_TITLE;
    document.title = title;
    document.querySelectorAll(".brand strong, .topbar-title strong").forEach((element) => {
      element.textContent = title;
    });
    const titleInput = $("#site-title-input");
    if (titleInput && document.activeElement !== titleInput) titleInput.value = title;
  }

  function applyBackground() {
    const image = typeof data.background.image === "string" && data.background.image
      ? data.background.image : "assets/images/kurdish-pattern.svg";
    const blur = clampNumber(data.background.blur, 0, 12, 0);
    const darkness = clampNumber(data.background.darkness, 0, 70, 25);
    document.documentElement.style.setProperty("--background-blur", `${blur}px`);
    document.documentElement.style.setProperty("--overlay-darkness", `${darkness / 100}`);
    const backdrop = $(".backdrop");
    backdrop.style.backgroundImage = `url("${image.replace(/["\\\n\r]/g, "")}")`;
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }

  function isValidRouteCategory(id) {
    return id === ALL_CATEGORIES_ID || id === CONTACT_ID ||
      data.categories.some((category) => category.id === id);
  }

  function updateCategoryHash(id) {
    const route = id ? `#category=${encodeURIComponent(id)}` : "";
    const nextUrl = `${window.location.pathname}${window.location.search}${route}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== nextUrl) {
      window.history.pushState(null, "", nextUrl);
    }
  }

  function readCategoryFromHash() {
    const hash = window.location.hash;
    if (!hash.startsWith("#category=")) {
      activeCategory = null;
      return;
    }
    const id = new URLSearchParams(hash.slice(1)).get("category");
    activeCategory = isValidRouteCategory(id) ? id : null;
  }

  function selectCategory(id) {
    if (!isValidRouteCategory(id)) return;
    activeCategory = id;
    searchInput.value = "";
    categorySearch.value = "";
    updateCategoryHash(id);
    renderNavigation();
    renderBooks();
    closeDrawer();
    if (id !== CONTACT_ID && id !== DEVELOPER_ID) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function returnHome() {
    activeCategory = null;
    searchInput.value = "";
    categorySearch.value = "";
    updateCategoryHash(null);
    renderNavigation();
    renderBooks();
    closeDrawer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeDrawer() {
    document.body.classList.remove("drawer-open");
    $("#menu-button").setAttribute("aria-expanded", "false");
  }

  function openAdmin() {
    adminModal.hidden = false;
    $("#admin-login").hidden = false;
    $("#admin-dashboard").hidden = true;
    $("#admin-password").value = "";
    $("#login-error").hidden = true;
    $("#admin-password").focus();
  }

  function closeAdmin() {
    adminModal.hidden = true;
  }

  function renderAdminLists() {
    const categorySelect = $("#book-category");
    if (!categorySelect) return;
    const bookCategories = data.categories.filter((category) => category.id !== DEVELOPER_ID);
    categorySelect.innerHTML = bookCategories.map((category) =>
      `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`
    ).join("");
    $("#category-manage-list").innerHTML = bookCategories.map((category) =>
      `<div class="manage-row"><span>${escapeHtml(category.name)}</span><div class="manage-row-actions"><button class="edit-button" type="button" data-edit-category="${escapeHtml(category.id)}">دەستکاری</button><button class="delete-button" type="button" data-delete-category="${escapeHtml(category.id)}">سڕینەوە</button></div></div>`
    ).join("") || '<p class="form-note">هێشتا هیچ بەشێک نییە.</p>';
    $("#book-manage-list").innerHTML = data.books.map((book) =>
      `<div class="manage-row"><span>${escapeHtml(book.title)} · ${escapeHtml(categoryName(book.categoryId) || "بێ‌بەش")}</span><div class="manage-row-actions"><button class="edit-button" type="button" data-edit-book="${escapeHtml(book.id)}">دەستکاری</button><button class="delete-button" type="button" data-delete-book="${escapeHtml(book.id)}">سڕینەوە</button></div></div>`
    ).join("") || '<p class="form-note">هێشتا هیچ کتێبێک نییە.</p>';
    $("#book-form button[type=submit]").disabled = bookCategories.length === 0;
  }

  function switchAdminTab(tabName) {
    document.querySelectorAll(".admin-tab").forEach((tab) => {
      const isActive = tab.dataset.tab === tabName;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    });
    document.querySelectorAll(".admin-pane").forEach((pane) => {
      const isActive = pane.id === `pane-${tabName}`;
      pane.classList.toggle("active", isActive);
      pane.hidden = !isActive;
    });
  }

  nav.addEventListener("click", (event) => {
    const link = event.target.closest("[data-category]");
    if (link) {
      event.preventDefault();
      selectCategory(link.dataset.category);
    }
  });

  $("#category-view").addEventListener("click", (event) => {
    const link = event.target.closest("[data-category]");
    if (link) {
      event.preventDefault();
      selectCategory(link.dataset.category);
    }
  });
  $("#back-home").addEventListener("click", returnHome);
  $(".brand").addEventListener("click", (event) => {
    event.preventDefault();
    returnHome();
  });
  $("#home-breadcrumb").addEventListener("click", (event) => {
    event.preventDefault();
    returnHome();
  });
  window.addEventListener("hashchange", () => {
    readCategoryFromHash();
    searchInput.value = "";
    categorySearch.value = "";
    renderNavigation();
    renderBooks();
    if (activeCategory && activeCategory !== CONTACT_ID && activeCategory !== DEVELOPER_ID) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  searchInput.addEventListener("input", renderBooks);
  categorySearch.addEventListener("input", renderCategoryBooks);
  $("#category-sort").addEventListener("change", (event) => {
    categorySort = event.currentTarget.value;
    renderCategoryBooks();
  });
  document.querySelectorAll(".view-toggle-button").forEach((button) => {
    button.addEventListener("click", () => {
      const isList = button.dataset.view === "list";
      categoryGrid.classList.toggle("is-list", isList);
      document.querySelectorAll(".view-toggle-button").forEach((toggle) => {
        const active = toggle === button;
        toggle.classList.toggle("active", active);
        toggle.setAttribute("aria-pressed", String(active));
      });
    });
  });
  $("#motion-toggle").addEventListener("click", () => {
    motionPreference = !motionPreference;
    applyMotionPreference();
    try {
      localStorage.setItem(MOTION_KEY, motionPreference ? "on" : "off");
    } catch (error) {
      console.warn("Motion preference could not be saved in this browser.", error);
    }
  });
  if (typeof reducedMotionQuery.addEventListener === "function") {
    reducedMotionQuery.addEventListener("change", applyMotionPreference);
  } else {
    reducedMotionQuery.addListener(applyMotionPreference);
  }
  $("#theme-toggle").addEventListener("click", () => {
    const isLight = document.body.classList.toggle("light-mode");
    $("#theme-icon").textContent = isLight ? "☀" : "☾";
    try {
      localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
    } catch (error) {
      console.warn("Theme preference could not be saved in this browser.", error);
    }
  });
  $("#menu-button").addEventListener("click", () => {
    const isOpen = document.body.classList.toggle("drawer-open");
    $("#menu-button").setAttribute("aria-expanded", String(isOpen));
  });
  $("#drawer-scrim").addEventListener("click", closeDrawer);
  $("#admin-trigger").addEventListener("click", openAdmin);
  $("#admin-close").addEventListener("click", closeAdmin);
  adminModal.addEventListener("click", (event) => {
    if (event.target === adminModal) closeAdmin();
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (document.body.classList.contains("category-view-active")) categorySearch.focus();
      else searchInput.focus();
    }
    if (event.key === "Escape") {
      closeAdmin();
      closeDrawer();
    }
  });

  $("#login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if ($("#admin-password").value === ADMIN_PASSWORD) {
      $("#admin-login").hidden = true;
      $("#admin-dashboard").hidden = false;
      renderAdminLists();
      fillDeveloperAdminForm();
      $("#category-form [name=name]").focus();
    } else {
      $("#login-error").hidden = false;
      $("#admin-password").select();
    }
  });
  document.querySelectorAll(".admin-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchAdminTab(tab.dataset.tab));
  });

  $("#site-title-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await storageReady;
    const title = event.currentTarget.elements.title.value.trim();
    if (!title) {
      showToast("ناونیشانێک بنووسە.");
      return;
    }
    data.siteTitle = title;
    const saved = await persistData();
    applySiteTitle();
    if (saved) showToast("ناونیشانی کتێبخانە پاشەکەوت کرا.");
  });

  $("#developer-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await storageReady;
    const form = event.currentTarget;
    const email = form.elements.email.value.trim();
    const photo = form.elements.photo.value.trim();
    const skillList = form.elements.skills.value.split(",").map((skill) => skill.trim()).filter(Boolean);
    const socialLines = form.elements.socialLinks.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const socialLinks = socialLines.map((line) => {
      const separator = line.indexOf("|");
      if (separator < 1) return null;
      return {
        label: line.slice(0, separator).trim(),
        url: line.slice(separator + 1).trim()
      };
    });
    if (!form.elements.name.value.trim() || !form.elements.role.value.trim() || !form.elements.bio.value.trim() || !skillList.length) {
      showToast("ناو، ڕۆڵ، پوختە و لانیکەم یەک شارەزایی پڕبکەرەوە.");
      return;
    }
    if ((email && !isEmailAddress(email)) || !isDeveloperPhotoSource(photo)) {
      showToast("ئیمەیڵ یان وێنەی پرۆفایل بە شێوەیەکی دروست بنووسە.");
      return;
    }
    if (socialLinks.some((link) => !link || !link.label || !isHttpUrl(link.url))) {
      showToast("بەستەری تۆڕە کۆمەڵایەتییەکان بە شێوەی «ناو | https://...» بنووسە.");
      return;
    }

    data.developer = {
      name: form.elements.name.value.trim(),
      role: form.elements.role.value.trim(),
      bio: form.elements.bio.value.trim(),
      email,
      photo,
      skills: [...new Set(skillList)],
      socialLinks
    };
    const saved = await persistData();
    renderDeveloperProfile();
    if (saved) showToast("زانیارییەکانی دیڤێلۆپەر پاشەکەوت کران.");
  });

  $("#category-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await storageReady;
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) return;
    const isEditing = Boolean(editingCategoryId);
    if (editingCategoryId) {
      const category = data.categories.find((entry) => entry.id === editingCategoryId);
      if (!category) {
        cancelCategoryEdit();
        showToast("ئەم بەشە چیتر بەردەست نییە؛ تکایە دووبارە هەڵیبژێرە.");
        return;
      }
      category.name = name;
      cancelCategoryEdit();
    } else {
      const id = `category-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      data.categories.push({ id, name });
      form.reset();
    }
    const saved = await persistData();
    renderAll();
    if (saved) showToast(isEditing ? "زانیاریی بەشەکە نوێکرایەوە." : "بەشەکە زیاد کرا.");
  });
  categoryCancelButton.addEventListener("click", cancelCategoryEdit);

  $("#book-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await storageReady;
    const form = event.currentTarget;
    const isEditing = Boolean(editingBookId);
    if (coverImageProcessing) {
      showToast("تکایە چاوەڕێ بکە تا وێنەی بەرگ ئامادە دەبێت.");
      return;
    }
    if (!data.categories.some((category) => category.id !== DEVELOPER_ID && category.id === form.elements.categoryId.value)) {
      showToast("سەرەتا بەشێک زیاد بکە.");
      return;
    }
    const book = {
      categoryId: form.elements.categoryId.value,
      title: form.elements.title.value.trim(),
      description: form.elements.description.value.trim(),
      cover: form.elements.cover.value.trim(),
      url: form.elements.url.value.trim()
    };
    if (!book.title || !book.description || !book.cover || !isHttpUrl(book.url)) {
      showToast("زانیارییەکان پڕبکەرەوە و بەستەرێکی دروست بنووسە.");
      return;
    }
    let saved;
    if (editingBookId) {
      const index = data.books.findIndex((entry) => entry.id === editingBookId);
      if (index < 0) {
        cancelBookEdit();
        showToast("ئەم کتێبە چیتر بەردەست نییە؛ تکایە دووبارە هەڵیبژێرە.");
        return;
      }
      const originalBook = data.books[index];
      data.books[index] = { ...data.books[index], ...book };
      saved = await persistData();
      if (saved) cancelBookEdit();
      else data.books[index] = originalBook;
    } else {
      const newBook = {
        id: createBookId(),
        ...book
      };
      data.books.push(newBook);
      saved = await persistData();
      if (saved) form.reset();
      else data.books = data.books.filter((entry) => entry.id !== newBook.id);
    }
    renderAll();
    if (saved) showToast(isEditing ? "زانیاریی کتێبەکە نوێکرایەوە." : "کتێبەکە زیاد کرا.");
  });
  bookCancelButton.addEventListener("click", cancelBookEdit);

  $("#book-form [name=coverFile]").addEventListener("change", async (event) => {
    const fileInput = event.currentTarget;
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;

    coverImageProcessing = true;
    const submitButton = $("#book-form button[type=submit]");
    submitButton.disabled = true;
    try {
      const resizedCover = await resizeCoverImage(file);
      if (fileInput.files[0] !== file) return;
      $("#book-form [name=cover]").value = resizedCover;
      showToast("وێنەی بەرگ ئامادە کرا.");
    } catch (error) {
      console.error("Could not prepare the selected book cover image.", error);
      fileInput.value = "";
      showToast(error instanceof RangeError
        ? "قەبارەی وێنەکە زۆرە؛ تکایە وێنەیەکی بچووکتر هەڵبژێرە."
        : "وێنەکە نەخوێندرایەوە؛ تکایە وێنەیەکی تر یان بەستەرێک بەکاربهێنە.");
    } finally {
      coverImageProcessing = false;
      submitButton.disabled = !data.categories.some((category) => category.id !== DEVELOPER_ID);
    }
  });

  function isHttpUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  async function resizeCoverImage(file) {
    if (!file.type.startsWith("image/")) throw new TypeError("Selected file is not an image.");
    if (file.size > 8 * 1024 * 1024) throw new RangeError("Selected image exceeds 8 MB.");

    const loaded = await loadLocalImage(file);
    try {
      if (!loaded.image.naturalWidth || !loaded.image.naturalHeight) {
        throw new Error("Selected image has no readable dimensions.");
      }
      const maxWidth = 280;
      const maxHeight = 900;
      const scale = Math.min(1, maxWidth / loaded.image.naturalWidth, maxHeight / loaded.image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(loaded.image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(loaded.image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable in this browser.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(loaded.image, 0, 0, canvas.width, canvas.height);

      const resized = canvas.toDataURL("image/jpeg", 0.62);
      if (!resized.startsWith("data:image/jpeg;base64,") || resized.length > MAX_COVER_DATA_URL_LENGTH) {
        throw new RangeError("Resized image could not be stored safely.");
      }
      return resized;
    } finally {
      URL.revokeObjectURL(loaded.objectUrl);
    }
  }

  function loadLocalImage(file) {
    return new Promise((resolve, reject) => {
      let objectUrl;
      const image = new Image();
      image.onload = () => resolve({ image, objectUrl });
      image.onerror = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        reject(new Error("Selected image could not be decoded."));
      };
      try {
        objectUrl = URL.createObjectURL(file);
        image.src = objectUrl;
      } catch (error) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    });
  }

  document.addEventListener("click", async (event) => {
    const editBook = event.target.closest("[data-edit-book]");
    const editCategory = event.target.closest("[data-edit-category]");
    const deleteBook = event.target.closest("[data-delete-book]");
    const deleteCategory = event.target.closest("[data-delete-category]");
    await storageReady;
    if (editCategory) {
      const category = data.categories.find((entry) => entry.id === editCategory.dataset.editCategory);
      if (!category) return;
      editingCategoryId = category.id;
      categoryForm.elements.name.value = category.name;
      categorySubmitButton.textContent = "پاشەکەوتکردنی گۆڕانکاری";
      categoryCancelButton.hidden = false;
      categoryForm.elements.name.focus();
      return;
    }
    if (editBook) {
      const book = data.books.find((entry) => entry.id === editBook.dataset.editBook);
      if (!book) return;
      editingBookId = book.id;
      bookForm.elements.categoryId.value = book.categoryId;
      bookForm.elements.title.value = book.title;
      bookForm.elements.cover.value = book.cover;
      bookForm.elements.url.value = book.url;
      bookForm.elements.description.value = book.description;
      bookForm.elements.coverFile.value = "";
      bookSubmitButton.textContent = "پاشەکەوتکردنی گۆڕانکاری";
      bookCancelButton.hidden = false;
      bookForm.elements.title.focus();
      return;
    }
    if (deleteBook) {
      const id = deleteBook.dataset.deleteBook;
      data.books = data.books.filter((book) => book.id !== id);
      if (editingBookId === id) cancelBookEdit();
      const saved = await persistData();
      renderAll();
      if (saved) showToast("کتێبەکە سڕایەوە.");
    }
    if (deleteCategory) {
      const id = deleteCategory.dataset.deleteCategory;
      const category = data.categories.find((entry) => entry.id === id);
      if (!category || id === DEVELOPER_ID) return;
      if (!window.confirm(`بەشی «${category.name}» و هەموو کتێبەکانی بسڕدرێتەوە؟`)) return;
      if (editingCategoryId === id) cancelCategoryEdit();
      if (editingBookId && data.books.some((book) => book.id === editingBookId && book.categoryId === id)) {
        cancelBookEdit();
      }
      data.categories = data.categories.filter((entry) => entry.id !== id);
      data.books = data.books.filter((book) => book.categoryId !== id);
      if (activeCategory === id) {
        activeCategory = null;
        updateCategoryHash(null);
      }
      const saved = await persistData();
      renderAll();
      if (saved) showToast("بەش و کتێبەکانی سڕانەوە.");
    }
  });

  const blurRange = $("#background-blur");
  const darknessRange = $("#background-darkness");
  blurRange.addEventListener("input", () => { $("#blur-output").textContent = `${blurRange.value}px`; });
  darknessRange.addEventListener("input", () => { $("#darkness-output").textContent = `${new Intl.NumberFormat("ckb").format(darknessRange.value)}٪`; });
  $("#background-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await storageReady;
    const form = event.currentTarget;
    const file = form.elements.file.files[0];
    let image = form.elements.image.value.trim() || data.background.image;
    if (file) {
      if (!file.type.startsWith("image/")) {
        showToast("تکایە فایلێکی وێنە هەڵبژێرە.");
        return;
      }
      if (file.size > 4 * 1024 * 1024) {
        showToast("قەبارەی وێنەکە دەبێت کەمتر بێت لە ٤ مێگابایت.");
        return;
      }
      try {
        image = await readFileAsDataUrl(file);
      } catch (error) {
        console.error("Could not read the selected background image.", error);
        showToast("خوێندنەوەی وێنەکە سەرکەوتوو نەبوو.");
        return;
      }
    } else if (image !== "assets/images/kurdish-pattern.svg" && !isHttpUrl(image) && !image.startsWith("data:image/")) {
      showToast("بەستەری وێنەکە دروست نییە.");
      return;
    }
    data.background = {
      image,
      blur: Number(blurRange.value),
      darkness: Number(darknessRange.value)
    };
    const saved = await persistData();
    applyBackground();
    if (saved) showToast("پاشبنەما پاشەکەوت کرا.");
  });

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("The selected file could not be converted to an image."));
      });
      reader.addEventListener("error", () => reject(reader.error || new Error("File reading failed.")));
      reader.readAsDataURL(file);
    });
  }

  $("#export-data").addEventListener("click", () => {
    const contents = `/* Exported from Kurdish Digital Library admin. */\nwindow.LIBRARY_DATA = ${JSON.stringify(data, null, 2)};\n`;
    const blob = new Blob([contents], { type: "text/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "data.js";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("فایلی data.js ئامادەیە بۆ بڵاوکردنەوە.");
  });

  $("#reset-data").addEventListener("click", async () => {
    await storageReady;
    if (!window.confirm("هەموو گۆڕانکارییە ناوخۆییەکان بسڕدرێنەوە و داتای بنەڕەتی بگەڕێتەوە؟")) return;
    data = defaultData();
    activeCategory = null;
    updateCategoryHash(null);
    const saved = await persistData();
    renderAll();
    if (saved) showToast("داتای بنەڕەتی گەڕێندرایەوە.");
  });

  $("#contact-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const subject = encodeURIComponent(`پەیوەندی لە کتێبخانەی کوردی - ${form.elements.name.value.trim()}`);
    const body = encodeURIComponent(`${form.elements.message.value.trim()}\n\nئیمەیڵ: ${form.elements.email.value.trim()}`);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  });

  $("#developer-email-form").addEventListener("input", updateDeveloperMailto);
  $("#developer-email-form").addEventListener("submit", (event) => {
    const recipient = data.developer.email.trim();
    if (isEmailAddress(recipient)) {
      event.currentTarget.action = `https://formsubmit.co/${encodeURIComponent(recipient)}`;
      updateDeveloperMailto();
      return;
    }
    event.preventDefault();
    window.location.href = developerMailtoUrl();
    showToast("ئیمەیڵی دیڤێلۆپەر لە سێتینگی ئەدمین زیاد بکە بۆ ناردنی ڕاستەوخۆ.");
  });
  $("#developer-mailto").addEventListener("click", (event) => {
    event.preventDefault();
    updateDeveloperMailto();
    window.location.href = developerMailtoUrl();
  });

  document.body.classList.add("light-mode");
  $("#theme-icon").textContent = "☀";
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    const isLight = savedTheme !== "dark";
    document.body.classList.toggle("light-mode", isLight);
    $("#theme-icon").textContent = isLight ? "☀" : "☾";
  } catch (error) {
    console.warn("Theme preference is unavailable in this browser.", error);
  }
  try {
    const savedMotion = localStorage.getItem(MOTION_KEY);
    if (savedMotion === "on" || savedMotion === "off") motionPreference = savedMotion === "on";
  } catch (error) {
    console.warn("Motion preference is unavailable in this browser.", error);
  }
  applyMotionPreference();
  blurRange.value = clampNumber(data.background.blur, 0, 12, 0);
  darknessRange.value = clampNumber(data.background.darkness, 0, 70, 25);
  $("#blur-output").textContent = `${blurRange.value}px`;
  $("#darkness-output").textContent = `${new Intl.NumberFormat("ckb").format(darknessRange.value)}٪`;

  storageReady = initializeStorage();
  readCategoryFromHash();
  renderAll();
  updateDeveloperMailto();
  } catch (error) {
    console.error("Kurdish Digital Library initialization failed.", error);
    const library = document.querySelector(".library-section");
    if (library) {
      const message = document.createElement("p");
      message.className = "form-note";
      message.setAttribute("role", "alert");
      message.textContent = "کتێبخانەکە نەیتوانی داتا بار بکات. تکایە پەڕەکە نوێ بکەرەوە؛ داتای بنەڕەتی لە js/data.js بەکاردێت.";
      library.prepend(message);
    }
  }
})();
