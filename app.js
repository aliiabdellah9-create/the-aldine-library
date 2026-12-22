/* ==========================================================================
   The Aldine Library — Interactive Application Logic
   Pure Vanilla JavaScript | LocalStorage Persistence | Accessible Modals
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.LIBRARY_DATA;
  const STORAGE_KEY = "aldine_library_state_v1";

  const defaultState = {
    theme: "light",
    savedIds: ["stone-and-daylight", "the-quiet-room"],
    holds: [],
    rsvps: [],
    reservation: null,
    memberCard: null
  };

  let state = loadState();
  let ui = {
    category: "All",
    format: "all",
    sort: "featured",
    search: "",
    activeSpaceId: "rotunda",
    eventCat: "All",
    activeListTab: "saved",
    activeCitationStyle: "MLA",
    currentBookId: null
  };

  let lastFocusedEl = null;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...defaultState };
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === "dark" ? "dark" : "light",
        savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds : [...defaultState.savedIds],
        holds: Array.isArray(parsed.holds) ? parsed.holds : [],
        rsvps: Array.isArray(parsed.rsvps) ? parsed.rsvps : [],
        reservation: parsed.reservation || null,
        memberCard: parsed.memberCard || null
      };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function qs(sel, root = document) {
    return root.querySelector(sel);
  }

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function getBook(id) {
    return DATA.books.find((b) => b.id === id) || null;
  }

  function getSpace(id) {
    return DATA.spaces.find((s) => s.id === id) || DATA.spaces[0];
  }

  function isHeld(bookId) {
    return state.holds.some((h) => h.bookId === bookId);
  }

  function formatTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatPickupDate() {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  function generateCode(prefix) {
    const num = String(Math.floor(10 + Math.random() * 88));
    return `${prefix}-${num}`;
  }

  function showToast(message) {
    const container = qs("#toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    setTimeout(() => {
      toast.classList.remove("is-visible");
      setTimeout(() => toast.remove(), 350);
    }, 3200);
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(successMsg);
    } catch {
      showToast("Copy unavailable in this browser.");
    }
    ta.remove();
  }

  function buildCitation(book, style) {
    const parts = book.author.replace(/^Dr\.\s+/i, "").trim().split(/\s+/);
    const last = parts.pop() || book.author;
    const first = parts.join(" ");
    const revAuthor = first ? `${last}, ${first}` : last;
    const init = first
      ? first
          .split(/\s+/)
          .map((p) => p[0] + ".")
          .join(" ")
      : "";

    if (style === "APA") {
      return `${last}${init ? ", " + init : ""} (${book.year}). ${book.title}. ${book.publisher}. [${book.callNumber}]`;
    }
    if (style === "Chicago") {
      return `${revAuthor}. ${book.title}. ${book.publisher}, ${book.year}. Call no. ${book.callNumber}.`;
    }
    // MLA default
    return `${revAuthor}. ${book.title}. ${book.publisher}, ${book.year}. The Aldine Library, ${book.callNumber}.`;
  }

  /* ------------------------------------------------------------------------
     Theme & Live Hours
     ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    const btn = qs("#theme-toggle-btn");
    if (btn) {
      const moon = qs(".icon-moon", btn);
      const sun = qs(".icon-sun", btn);
      if (theme === "dark") {
        if (moon) moon.style.display = "none";
        if (sun) sun.style.display = "block";
        btn.setAttribute("aria-label", "Switch to Daylight Parchment theme");
      } else {
        if (moon) moon.style.display = "block";
        if (sun) sun.style.display = "none";
        btn.setAttribute("aria-label", "Switch to Evening Reading Lamp theme");
      }
    }
    saveState();
  }

  function updateOpenStatus() {
    const hour = new Date().getHours();
    const isOpen = hour >= 8 && hour < 21;
    const heroText = qs("#hero-live-status-text");
    const heroWrap = qs("#hero-live-status");
    const footerBadge = qs("#footer-open-badge");
    const footerText = qs("#footer-open-text");

    if (isOpen) {
      if (heroText) heroText.textContent = "Open Now · Until 21:00";
      if (heroWrap) heroWrap.style.color = "var(--status-available)";
      if (footerText) footerText.textContent = "Open Now · Until 21:00";
      if (footerBadge) footerBadge.classList.remove("is-closed");
    } else {
      if (heroText) heroText.textContent = "Closed · Reopens 08:00";
      if (heroWrap) heroWrap.style.color = "var(--status-alert)";
      if (footerText) footerText.textContent = "Closed · Reopens 08:00";
      if (footerBadge) footerBadge.classList.add("is-closed");
    }
  }

  /* ------------------------------------------------------------------------
     Overlay / Modal / Drawer Manager
     ------------------------------------------------------------------------ */
  function openOverlay(overlayId) {
    const el = qs(`#${overlayId}`);
    if (!el) return;
    lastFocusedEl = document.activeElement;
    el.classList.add("is-open");
    el.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    const focusTarget = el.querySelector("input, button:not([data-close-overlay]), select");
    if (focusTarget) setTimeout(() => focusTarget.focus(), 60);
  }

  function closeAllOverlays() {
    qsa(".overlay.is-open").forEach((el) => {
      el.classList.remove("is-open");
      el.setAttribute("aria-hidden", "true");
    });
    const mobileNav = qs("#mobile-nav");
    if (mobileNav && mobileNav.classList.contains("is-open")) {
      mobileNav.classList.remove("is-open");
      mobileNav.setAttribute("aria-hidden", "true");
    }
    document.body.style.overflow = "";
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  /* ------------------------------------------------------------------------
     Book Cover Markup Helper (Tactile Linen Clothbound)
     ------------------------------------------------------------------------ */
  function renderBookCoverHTML(book, isLarge = false) {
    return `
      <div
        class="book-object ${isLarge ? "book-object--large" : ""}"
        style="background-color: ${escapeHtml(book.coverBg)}; color: ${escapeHtml(book.coverInk)};"
      >
        <div class="book-obj-top">
          <span>${escapeHtml(book.spineLabel)}</span>
          <span>${escapeHtml(book.year)}</span>
        </div>
        <div class="book-obj-center">
          <div class="book-obj-title">${escapeHtml(book.title)}</div>
          <div class="book-obj-rule"></div>
          <div class="book-obj-author">${escapeHtml(book.author)}</div>
        </div>
        <div class="book-obj-bottom">The Aldine</div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Header Badges & Member Card Sync
     ------------------------------------------------------------------------ */
  function syncHeaderCount() {
    const total = state.savedIds.length + state.holds.length;
    const badge = qs("#header-list-count");
    if (badge) {
      badge.textContent = String(total);
      badge.setAttribute("data-count", String(total));
    }
    const tabSaved = qs("#tab-saved-count");
    const tabHolds = qs("#tab-holds-count");
    if (tabSaved) tabSaved.textContent = String(state.savedIds.length);
    if (tabHolds) tabHolds.textContent = String(state.holds.length);
  }

  function applyCardAppearance(cardEl, tier) {
    if (!cardEl) return;
    cardEl.classList.remove("tier-scholar", "tier-fellow");
    if (tier === "Visiting Scholar") cardEl.classList.add("tier-scholar");
    if (tier === "Archival Fellow") cardEl.classList.add("tier-fellow");
  }

  function syncMembershipPreview() {
    const cardEl = qs("#preview-reader-card");
    const nameEl = qs("#preview-card-name");
    const tierEl = qs("#preview-card-tier");
    const idEl = qs("#preview-card-id");
    const captionEl = qs("#member-status-caption");
    const btnEl = qs("#open-card-modal-btn");

    if (state.memberCard) {
      if (nameEl) nameEl.textContent = state.memberCard.name;
      if (tierEl) tierEl.textContent = state.memberCard.tier;
      if (idEl) idEl.textContent = state.memberCard.id;
      applyCardAppearance(cardEl, state.memberCard.tier);
      if (captionEl) captionEl.textContent = `Active pass · ${state.memberCard.id}`;
      if (btnEl) btnEl.textContent = "View or Update Pass";
    } else {
      if (nameEl) nameEl.textContent = "Amélie Moreau";
      if (tierEl) tierEl.textContent = "Resident Reader";
      if (idEl) idEl.textContent = "AL-1894-0428";
      applyCardAppearance(cardEl, "Resident Reader");
      if (captionEl) captionEl.textContent = "Resident cards are complimentary";
      if (btnEl) btnEl.textContent = "Issue Your Digital Card";
    }
  }

  /* ------------------------------------------------------------------------
     Catalogue Filtering, Sorting & Rendering
     ------------------------------------------------------------------------ */
  function getFilteredBooks() {
    const query = ui.search.trim().toLowerCase();
    let list = DATA.books.filter((b) => {
      if (ui.category !== "All" && b.category !== ui.category) return false;
      if (ui.format !== "all" && b.format !== ui.format) return false;
      if (query) {
        const hay = `${b.title} ${b.author} ${b.category} ${b.callNumber} ${b.synopsis} ${b.year}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (ui.sort === "year-asc") {
      list.sort((a, b) => a.year - b.year);
    } else if (ui.sort === "year-desc") {
      list.sort((a, b) => b.year - a.year);
    } else if (ui.sort === "title-asc") {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list.sort((a, b) => a.featuredOrder - b.featuredOrder);
    }
    return list;
  }

  function renderCatalogue() {
    const grid = qs("#book-grid");
    const countEl = qs("#catalogue-count");
    const filterBar = qs("#active-filter-bar");
    const filterText = qs("#active-filter-text");
    if (!grid) return;

    const books = getFilteredBooks();
    if (countEl) {
      countEl.textContent = `${books.length} ${books.length === 1 ? "volume" : "volumes"}`;
    }

    if (filterBar && filterText) {
      if (ui.search.trim()) {
        filterBar.classList.add("is-visible");
        filterText.textContent = `Showing results for “${ui.search.trim()}”`;
      } else {
        filterBar.classList.remove("is-visible");
      }
    }

    if (books.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>No volumes match those criteria</h3>
          <p>Try clearing your search terms or switching back to all subject shelves.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="reset-filters-btn">
            Reset Catalogue Filters
          </button>
        </div>
      `;
      const resetBtn = qs("#reset-filters-btn", grid);
      if (resetBtn) resetBtn.addEventListener("click", resetCatalogueFilters);
      return;
    }

    grid.innerHTML = books
      .map((book) => {
        const saved = state.savedIds.includes(book.id);
        const held = isHeld(book.id);
        const statusText = held ? "On Hold · Ready Soon" : book.formatLabel;
        return `
          <article class="book-card" data-book-id="${escapeHtml(book.id)}" tabindex="0" role="button" aria-label="Open dossier for ${escapeHtml(book.title)} by ${escapeHtml(book.author)}">
            <div class="book-cover-stage">
              <button
                type="button"
                class="book-bookmark-btn ${saved ? "is-saved" : ""}"
                data-toggle-save="${escapeHtml(book.id)}"
                aria-label="${saved ? "Remove from reading list" : "Save to reading list"}"
                title="${saved ? "Saved in reading list" : "Save to reading list"}"
              >
                <svg viewBox="0 0 24 24" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4.5L5 21V5a1 1 0 0 1 1-1z" />
                </svg>
              </button>
              ${renderBookCoverHTML(book, false)}
            </div>
            <div class="book-info">
              <div class="book-meta-top">
                <span>${escapeHtml(book.callNumber)}</span>
                <span>${escapeHtml(book.category)}</span>
              </div>
              <h3 class="book-title">${escapeHtml(book.title)}</h3>
              <p class="book-author">${escapeHtml(book.author)} · ${escapeHtml(book.year)}</p>
              <span class="book-status-row" data-status="${escapeHtml(book.format)}">
                <span class="status-dot" aria-hidden="true"></span>
                <span>${escapeHtml(statusText)}</span>
              </span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function resetCatalogueFilters() {
    ui.category = "All";
    ui.format = "all";
    ui.search = "";
    ui.sort = "featured";
    const heroInput = qs("#hero-search-input");
    if (heroInput) heroInput.value = "";
    const sortEl = qs("#catalogue-sort");
    if (sortEl) sortEl.value = "featured";
    syncTabActiveStates();
    renderCatalogue();
  }

  function syncTabActiveStates() {
    qsa("#catalogue-tabs .tab-btn").forEach((btn) => {
      const active = btn.getAttribute("data-category") === ui.category;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    qsa("#format-filters .pill-btn").forEach((btn) => {
      const active = btn.getAttribute("data-format") === ui.format;
      btn.classList.toggle("is-active", active);
    });
  }

  function jumpToCategory(category) {
    ui.category = category;
    ui.format = "all";
    ui.search = "";
    const heroInput = qs("#hero-search-input");
    if (heroInput) heroInput.value = "";
    syncTabActiveStates();
    renderCatalogue();
    const target = qs("#catalogue");
    if (target) target.scrollIntoView({ behavior: "smooth" });
  }

  /* ------------------------------------------------------------------------
     Book Dossier Drawer
     ------------------------------------------------------------------------ */
  function openBookDossier(bookId) {
    const book = getBook(bookId);
    if (!book) return;
    ui.currentBookId = bookId;
    renderBookDossierBody(book);
    openOverlay("book-drawer");
  }

  function renderBookDossierBody(book) {
    const body = qs("#book-drawer-body");
    if (!body) return;
    const saved = state.savedIds.includes(book.id);
    const heldEntry = state.holds.find((h) => h.bookId === book.id);
    const citation = buildCitation(book, ui.activeCitationStyle);

    body.innerHTML = `
      <div class="dossier-hero">
        ${renderBookCoverHTML(book, true)}
        <div class="dossier-heading">
          <span class="eyebrow">${escapeHtml(book.category)}</span>
          <h2 class="dossier-title">${escapeHtml(book.title)}</h2>
          <p class="dossier-author">${escapeHtml(book.author)} · ${escapeHtml(book.year)}</p>
          <span class="book-status-row" data-status="${escapeHtml(book.format)}" style="margin-top: 0.45rem;">
            <span class="status-dot" aria-hidden="true"></span>
            <span>${heldEntry ? `Held for pickup (${escapeHtml(heldEntry.pickupCode)})` : escapeHtml(book.formatLabel)}</span>
          </span>
          <span class="dossier-call">${escapeHtml(book.callNumber)}</span>
        </div>
      </div>

      <div class="dossier-actions">
        <button type="button" class="btn ${heldEntry ? "btn-secondary" : "btn-primary"}" id="dossier-hold-btn">
          ${heldEntry ? "Cancel Hold" : book.format === "reading-room" ? "Request for Desk" : "Place Hold"}
        </button>
        <button type="button" class="btn btn-secondary" id="dossier-save-btn">
          ${saved ? "Saved to List ✓" : "Save to Reading List"}
        </button>
      </div>

      <p class="dossier-synopsis">${escapeHtml(book.synopsis)}</p>

      <div class="marginalia-box">
        <span class="marginalia-label">Librarian's Marginalia</span>
        <p class="marginalia-text">${escapeHtml(book.marginalia)}</p>
      </div>

      <dl class="dossier-ledger">
        <div class="detail-pair">
          <dt>Shelf Location</dt>
          <dd>${escapeHtml(book.shelf)}</dd>
        </div>
        <div class="detail-pair">
          <dt>Edition</dt>
          <dd>${escapeHtml(book.edition)}</dd>
        </div>
        <div class="detail-pair">
          <dt>Publisher</dt>
          <dd>${escapeHtml(book.publisher)}</dd>
        </div>
        <div class="detail-pair">
          <dt>Extent &amp; Language</dt>
          <dd>${escapeHtml(book.pages)} pp · ${escapeHtml(book.language)}</dd>
        </div>
      </dl>

      <div class="citation-box">
        <div class="citation-head">
          <div class="citation-tabs" role="tablist" aria-label="Citation format">
            ${["MLA", "APA", "Chicago"]
              .map(
                (style) => `
                <button
                  type="button"
                  class="cite-tab ${ui.activeCitationStyle === style ? "is-active" : ""}"
                  data-cite-style="${style}"
                  role="tab"
                  aria-selected="${ui.activeCitationStyle === style}"
                >${style}</button>
              `
              )
              .join("")}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="copy-citation-btn">Copy Citation</button>
        </div>
        <p class="citation-text" id="citation-output">${escapeHtml(citation)}</p>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; padding-top:0.5rem; gap:1rem; flex-wrap:wrap;">
        <span class="mono" style="font-size:0.7rem; color:var(--ink-muted);">ISBN / Ref: ${escapeHtml(book.isbn)}</span>
        <button type="button" class="link-editorial" id="dossier-reserve-desk-btn" style="font-size:0.84rem;">
          Reserve a desk to read this volume
        </button>
      </div>
    `;

    qs("#dossier-hold-btn", body).addEventListener("click", () => {
      toggleHold(book.id);
      renderBookDossierBody(book);
    });

    qs("#dossier-save-btn", body).addEventListener("click", () => {
      toggleSave(book.id);
      renderBookDossierBody(book);
    });

    qsa("[data-cite-style]", body).forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.activeCitationStyle = btn.getAttribute("data-cite-style");
        qsa("[data-cite-style]", body).forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });
        qs("#citation-output", body).textContent = buildCitation(book, ui.activeCitationStyle);
      });
    });

    qs("#copy-citation-btn", body).addEventListener("click", () => {
      copyToClipboard(
        buildCitation(book, ui.activeCitationStyle),
        `${ui.activeCitationStyle} citation copied`
      );
    });

    qs("#dossier-reserve-desk-btn", body).addEventListener("click", () => {
      const targetRoom = book.format === "reading-room" ? "archive" : "rotunda";
      closeAllOverlays();
      openReserveModal(targetRoom);
    });
  }

  function toggleSave(bookId) {
    const book = getBook(bookId);
    if (!book) return;
    const idx = state.savedIds.indexOf(bookId);
    if (idx === -1) {
      state.savedIds.unshift(bookId);
      showToast(`Saved “${book.title}” to your Reading List`);
    } else {
      state.savedIds.splice(idx, 1);
      showToast(`Removed “${book.title}” from Reading List`);
    }
    saveState();
    syncHeaderCount();
    renderCatalogue();
    if (qs("#list-drawer").classList.contains("is-open")) {
      renderListDrawer();
    }
  }

  function toggleHold(bookId) {
    const book = getBook(bookId);
    if (!book) return;
    const idx = state.holds.findIndex((h) => h.bookId === bookId);
    if (idx === -1) {
      const code = generateCode("HLD");
      const pickup = formatPickupDate();
      state.holds.unshift({ bookId, pickupDate: pickup, pickupCode: code });
      showToast(
        book.format === "reading-room"
          ? `Requested for Silent Archive (${code})`
          : `Hold placed (${code}) · Ready by ${pickup}`
      );
    } else {
      state.holds.splice(idx, 1);
      showToast(`Cancelled hold for “${book.title}”`);
    }
    saveState();
    syncHeaderCount();
    renderCatalogue();
    if (qs("#list-drawer").classList.contains("is-open")) {
      renderListDrawer();
    }
  }

  /* ------------------------------------------------------------------------
     Personal Shelf Drawer (Reading List & Holds)
     ------------------------------------------------------------------------ */
  function openListDrawer(defaultTab = "saved") {
    ui.activeListTab = defaultTab;
    syncListTabs();
    renderListDrawer();
    openOverlay("list-drawer");
  }

  function syncListTabs() {
    qsa("[data-list-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-list-tab") === ui.activeListTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function renderListDrawer() {
    const body = qs("#list-drawer-body");
    if (!body) return;
    syncHeaderCount();

    if (ui.activeListTab === "saved") {
      const books = state.savedIds.map(getBook).filter(Boolean);
      if (books.length === 0) {
        body.innerHTML = `
          <div class="empty-state" style="border-style:solid; padding:3rem 1.25rem;">
            <h3>Your reading list is empty</h3>
            <p>Bookmark any volume in the catalogue to keep a quiet list for your next visit.</p>
            <button type="button" class="btn btn-secondary btn-sm" data-close-overlay>Browse Catalogue</button>
          </div>
        `;
        return;
      }

      body.innerHTML = `
        <div>
          ${books
            .map(
              (b) => `
              <div class="saved-item">
                <button type="button" class="saved-item-main" data-open-book="${escapeHtml(b.id)}">
                  <span class="saved-item-swatch" style="background-color:${escapeHtml(b.coverBg)};"></span>
                  <span>
                    <span class="saved-item-title">${escapeHtml(b.title)}</span>
                    <span class="saved-item-meta">${escapeHtml(b.author)} · ${escapeHtml(b.callNumber)}</span>
                  </span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" data-remove-saved="${escapeHtml(b.id)}" aria-label="Remove ${escapeHtml(b.title)}">
                  Remove
                </button>
              </div>
            `
            )
            .join("")}
        </div>
        <button type="button" class="btn btn-secondary btn-full" id="copy-reading-list-btn">
          Copy Reading List as Text
        </button>
      `;

      qsa("[data-open-book]", body).forEach((btn) => {
        btn.addEventListener("click", () => {
          closeAllOverlays();
          openBookDossier(btn.getAttribute("data-open-book"));
        });
      });

      qsa("[data-remove-saved]", body).forEach((btn) => {
        btn.addEventListener("click", () => toggleSave(btn.getAttribute("data-remove-saved")));
      });

      qs("#copy-reading-list-btn", body).addEventListener("click", () => {
        const text = books
          .map((b, i) => `${i + 1}. ${b.title} — ${b.author} (${b.year}) [${b.callNumber}]`)
          .join("\n");
        copyToClipboard(`The Aldine Library — Reading List\n\n${text}`, "Reading list copied to clipboard");
      });
    } else {
      if (state.holds.length === 0) {
        body.innerHTML = `
          <div class="empty-state" style="border-style:solid; padding:3rem 1.25rem;">
            <h3>No active holds</h3>
            <p>Select any volume from the catalogue to place a borrow hold or request vault consultation.</p>
            <button type="button" class="btn btn-secondary btn-sm" data-close-overlay>Explore Shelves</button>
          </div>
        `;
        return;
      }

      body.innerHTML = `
        <div>
          ${state.holds
            .map((h) => {
              const b = getBook(h.bookId);
              if (!b) return "";
              return `
                <div class="saved-item">
                  <button type="button" class="saved-item-main" data-open-book="${escapeHtml(b.id)}">
                    <span class="saved-item-swatch" style="background-color:${escapeHtml(b.coverBg)};"></span>
                    <span>
                      <span class="saved-item-title">${escapeHtml(b.title)}</span>
                      <span class="saved-item-meta">${escapeHtml(b.callNumber)} · ${escapeHtml(b.shelf)}</span>
                      <span class="saved-item-note">Code ${escapeHtml(h.pickupCode)} · Ready ${escapeHtml(h.pickupDate)}</span>
                    </span>
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" data-cancel-hold="${escapeHtml(b.id)}">
                    Cancel
                  </button>
                </div>
              `;
            })
            .join("")}
        </div>
        ${
          state.reservation
            ? `
            <div class="marginalia-box" style="margin-top:0.5rem;">
              <span class="marginalia-label">Active Desk Reservation</span>
              <p style="font-size:0.88rem; color:var(--ink-primary);">
                <strong>${escapeHtml(state.reservation.roomName)}</strong> · Desk ${escapeHtml(state.reservation.code)}<br/>
                <span class="mono" style="font-size:0.74rem; color:var(--ink-muted);">${escapeHtml(state.reservation.date)} · ${escapeHtml(state.reservation.slot)}</span>
              </p>
            </div>
          `
            : ""
        }
      `;

      qsa("[data-open-book]", body).forEach((btn) => {
        btn.addEventListener("click", () => {
          closeAllOverlays();
          openBookDossier(btn.getAttribute("data-open-book"));
        });
      });

      qsa("[data-cancel-hold]", body).forEach((btn) => {
        btn.addEventListener("click", () => toggleHold(btn.getAttribute("data-cancel-hold")));
      });
    }
  }

  /* ------------------------------------------------------------------------
     Reading Rooms Switcher
     ------------------------------------------------------------------------ */
  function renderSpaces() {
    const selector = qs("#space-selector");
    if (!selector) return;

    selector.innerHTML = DATA.spaces
      .map((s) => {
        const active = s.id === ui.activeSpaceId;
        const pct = Math.round(((s.totalSeats - s.availableSeats) / s.totalSeats) * 100);
        return `
          <button
            type="button"
            class="space-option ${active ? "is-active" : ""}"
            role="tab"
            aria-selected="${active ? "true" : "false"}"
            data-space-id="${escapeHtml(s.id)}"
          >
            <span class="space-num">${escapeHtml(s.number)}</span>
            <span class="space-name">${escapeHtml(s.name)}</span>
            <span class="space-brief">${escapeHtml(s.brief)}</span>
            <span class="space-occupancy-inline">
              <span class="occupancy-bar" aria-hidden="true">
                <span class="occupancy-fill" style="width:${pct}%;"></span>
              </span>
              <span>${s.availableSeats} of ${s.totalSeats} desks open</span>
            </span>
          </button>
        `;
      })
      .join("");

    qsa("[data-space-id]", selector).forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-space-id");
        if (id === ui.activeSpaceId) return;
        ui.activeSpaceId = id;
        renderSpaces();
        updateSpacePreview(true);
      });
    });

    updateSpacePreview(false);
  }

  function updateSpacePreview() {
    const space = getSpace(ui.activeSpaceId);
    const slides = qsa("[data-space-slide]");
    const strip = qs("#space-spec-strip");
    const note = qs("#space-preview-note");

    slides.forEach((slide) => {
      const isMatch = slide.getAttribute("data-space-slide") === space.id;
      slide.classList.toggle("is-active", isMatch);
    });

    if (strip) {
      strip.innerHTML = `
        <div class="space-spec">
          <dt>Floor</dt>
          <dd>${escapeHtml(space.floor)}</dd>
        </div>
        <div class="space-spec">
          <dt>Lighting</dt>
          <dd>${escapeHtml(space.lighting)}</dd>
        </div>
        <div class="space-spec">
          <dt>Acoustics</dt>
          <dd>${escapeHtml(space.acoustics)}</dd>
        </div>
      `;
    }

    if (note) note.textContent = space.note;
  }

  /* ------------------------------------------------------------------------
     Literary Program Schedule
     ------------------------------------------------------------------------ */
  function renderEvents() {
    const listEl = qs("#program-list");
    if (!listEl) return;

    const filtered = DATA.events.filter((ev) => ui.eventCat === "All" || ev.category === ui.eventCat);
    listEl.innerHTML = filtered
      .map((ev) => {
        const reserved = state.rsvps.includes(ev.id);
        const seats = Math.max(0, ev.seatsLeft - (reserved ? 1 : 0));
        return `
          <article class="program-row">
            <div class="program-date-col">
              <span class="program-day">${escapeHtml(ev.day)}</span>
              <span class="program-time">${escapeHtml(ev.time)}</span>
            </div>
            <div class="program-info">
              <span class="program-tag">${escapeHtml(ev.category)} · ${escapeHtml(ev.room)}</span>
              <h3 class="program-title">${escapeHtml(ev.title)}</h3>
              <p class="program-meta">${escapeHtml(ev.speaker)}</p>
            </div>
            <div class="program-action-col">
              <button
                type="button"
                class="btn ${reserved ? "btn-secondary btn-rsvp is-reserved" : "btn-primary"} btn-sm"
                data-toggle-rsvp="${escapeHtml(ev.id)}"
              >
                ${reserved ? "Seat Reserved ✓" : "RSVP"}
              </button>
              <span class="program-seats">${seats} ${seats === 1 ? "seat" : "seats"} remaining</span>
            </div>
          </article>
        `;
      })
      .join("");

    qsa("[data-toggle-rsvp]", listEl).forEach((btn) => {
      btn.addEventListener("click", () => {
        const evId = btn.getAttribute("data-toggle-rsvp");
        const ev = DATA.events.find((e) => e.id === evId);
        if (!ev) return;
        const idx = state.rsvps.indexOf(evId);
        if (idx === -1) {
          state.rsvps.push(evId);
          showToast(`RSVP confirmed for “${ev.title}” (${ev.day})`);
        } else {
          state.rsvps.splice(idx, 1);
          showToast(`Reservation released for “${ev.title}”`);
        }
        saveState();
        renderEvents();
      });
    });
  }

  /* ------------------------------------------------------------------------
     Reserve a Reading Desk Modal
     ------------------------------------------------------------------------ */
  function openReserveModal(preselectedSpaceId = null) {
    const chosenId = preselectedSpaceId || ui.activeSpaceId || "rotunda";
    const body = qs("#reserve-modal-body");
    if (!body) return;

    let selectedSpaceId = chosenId;
    let selectedSlot = "08:00 – 12:00";
    let selectedPref = "Natural Light";

    body.innerHTML = `
      <form class="form-stack" id="reserve-form">
        <div class="field">
          <label>Select Reading Room</label>
          <div class="choice-grid" id="reserve-room-choices">
            ${DATA.spaces
              .map(
                (s) => `
                <button
                  type="button"
                  class="choice-btn ${s.id === selectedSpaceId ? "is-selected" : ""}"
                  data-pick-room="${escapeHtml(s.id)}"
                >${escapeHtml(s.name.replace(/^The\s+/, ""))}</button>
              `
              )
              .join("")}
          </div>
        </div>

        <div class="form-row">
          <div class="field">
            <label for="reserve-date">Visit Date</label>
            <input id="reserve-date" type="date" value="${formatTodayISO()}" min="${formatTodayISO()}" required />
          </div>
          <div class="field">
            <label for="reserve-pref">Desk Preference</label>
            <select id="reserve-pref">
              <option>Natural Light</option>
              <option>Power Outlet</option>
              <option>Corner Lamp Table</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label>Time Window</label>
          <div class="choice-grid" id="reserve-slot-choices">
            ${["08:00 – 12:00", "12:30 – 16:30", "17:00 – 20:45"]
              .map(
                (slot) => `
                <button
                  type="button"
                  class="choice-btn ${slot === selectedSlot ? "is-selected" : ""}"
                  data-pick-slot="${escapeHtml(slot)}"
                >${escapeHtml(slot)}</button>
              `
              )
              .join("")}
          </div>
        </div>

        <div class="form-row">
          <div class="field">
            <label for="reserve-name">Reader Name</label>
            <input
              id="reserve-name"
              type="text"
              placeholder="e.g. Amélie Moreau"
              value="${escapeHtml(state.memberCard ? state.memberCard.name : "")}"
              required
            />
          </div>
          <div class="field">
            <label for="reserve-email">Email Address</label>
            <input
              id="reserve-email"
              type="email"
              placeholder="you@domain.com"
              value="${escapeHtml(state.memberCard ? state.memberCard.email : "")}"
              required
            />
          </div>
        </div>

        <button type="submit" class="btn btn-primary btn-full" style="margin-top:0.35rem;">
          Confirm Desk Reservation
        </button>
      </form>
    `;

    qsa("[data-pick-room]", body).forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSpaceId = btn.getAttribute("data-pick-room");
        qsa("[data-pick-room]", body).forEach((b) => b.classList.toggle("is-selected", b === btn));
      });
    });

    qsa("[data-pick-slot]", body).forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedSlot = btn.getAttribute("data-pick-slot");
        qsa("[data-pick-slot]", body).forEach((b) => b.classList.toggle("is-selected", b === btn));
      });
    });

    qs("#reserve-pref", body).addEventListener("change", (e) => {
      selectedPref = e.target.value;
    });

    qs("#reserve-form", body).addEventListener("submit", (e) => {
      e.preventDefault();
      const name = qs("#reserve-name", body).value.trim();
      const email = qs("#reserve-email", body).value.trim();
      const date = qs("#reserve-date", body).value;
      if (!name || !email.includes("@")) {
        showToast("Please enter your name and a valid email address.");
        return;
      }
      const space = getSpace(selectedSpaceId);
      const code = generateCode(space.code);
      state.reservation = {
        code,
        roomName: space.name,
        date,
        slot: selectedSlot,
        pref: selectedPref,
        name
      };
      saveState();

      body.innerHTML = `
        <div class="confirmation-pass">
          <span class="eyebrow">Desk Confirmed</span>
          <div class="pass-code-box">${escapeHtml(code)}</div>
          <h3 class="serif" style="font-size:1.55rem; font-weight:400;">${escapeHtml(space.name)}</h3>
          <p style="font-size:0.9rem; color:var(--ink-secondary); max-width:36ch;">
            Reserved for <strong>${escapeHtml(name)}</strong> on <span class="mono">${escapeHtml(date)}</span>
            from <span class="mono">${escapeHtml(selectedSlot)}</span> (${escapeHtml(selectedPref)}).
          </p>
          <p class="mono" style="font-size:0.72rem; color:var(--ink-muted);">
            Present your pass code at the Front Desk upon arrival.
          </p>
          <button type="button" class="btn btn-primary" data-close-overlay style="margin-top:0.5rem;">
            Done
          </button>
        </div>
      `;
      showToast(`Reading desk ${code} reserved in ${space.name}`);
    });

    openOverlay("reserve-modal");
  }

  /* ------------------------------------------------------------------------
     Reader's Card Application Modal (Live Interactive Preview)
     ------------------------------------------------------------------------ */
  function openCardModal() {
    const body = qs("#card-modal-body");
    if (!body) return;

    const currentName = state.memberCard ? state.memberCard.name : "";
    const currentEmail = state.memberCard ? state.memberCard.email : "";
    const currentTier = state.memberCard ? state.memberCard.tier : "Resident Reader";
    const previewId = state.memberCard ? state.memberCard.id : `AL-2026-${String(Math.floor(1000 + Math.random() * 8999))}`;

    body.innerHTML = `
      <div class="form-row" style="align-items:center; gap:1.75rem;">
        <div class="card-stage" style="padding:0;">
          <div class="reader-card" id="modal-live-card" style="width:100%;">
            <div class="reader-card-top">
              <div>
                <span class="reader-card-brand">The Aldine</span>
                <span class="reader-card-sub">Reader's Pass · Est. 1894</span>
              </div>
              <span class="reader-card-tier" id="modal-card-tier">${escapeHtml(currentTier)}</span>
            </div>
            <div class="reader-card-holder">
              <span class="reader-card-label">Cardholder</span>
              <div class="reader-card-name" id="modal-card-name">${escapeHtml(currentName || "Your Name")}</div>
            </div>
            <div class="reader-card-bottom">
              <span>${escapeHtml(previewId)}</span>
              <span>Valid Thru 2029</span>
            </div>
          </div>
        </div>

        <form class="form-stack" id="card-issue-form">
          <div class="field">
            <label for="card-holder-input">Full Name</label>
            <input
              id="card-holder-input"
              type="text"
              placeholder="e.g. Tariq Mansour"
              value="${escapeHtml(currentName)}"
              maxlength="34"
              required
            />
          </div>

          <div class="field">
            <label for="card-email-input">Email Address</label>
            <input
              id="card-email-input"
              type="email"
              placeholder="reader@domain.com"
              value="${escapeHtml(currentEmail)}"
              required
            />
          </div>

          <div class="field">
            <label for="card-tier-select">Membership Tier</label>
            <select id="card-tier-select">
              <option value="Resident Reader" ${currentTier === "Resident Reader" ? "selected" : ""}>Resident Reader (Complimentary)</option>
              <option value="Visiting Scholar" ${currentTier === "Visiting Scholar" ? "selected" : ""}>Visiting Scholar (Extended Archive)</option>
              <option value="Archival Fellow" ${currentTier === "Archival Fellow" ? "selected" : ""}>Archival Fellow (Vault Priority)</option>
            </select>
          </div>

          <button type="submit" class="btn btn-primary btn-full">
            ${state.memberCard ? "Update Reader's Card" : "Issue Digital Card"}
          </button>
        </form>
      </div>
    `;

    const liveCard = qs("#modal-live-card", body);
    const liveName = qs("#modal-card-name", body);
    const liveTier = qs("#modal-card-tier", body);
    const nameInput = qs("#card-holder-input", body);
    const tierSelect = qs("#card-tier-select", body);

    applyCardAppearance(liveCard, currentTier);

    nameInput.addEventListener("input", () => {
      liveName.textContent = nameInput.value.trim() || "Your Name";
    });

    tierSelect.addEventListener("change", () => {
      const val = tierSelect.value;
      liveTier.textContent = val;
      applyCardAppearance(liveCard, val);
    });

    qs("#card-issue-form", body).addEventListener("submit", (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      const email = qs("#card-email-input", body).value.trim();
      const tier = tierSelect.value;
      if (!name || !email.includes("@")) {
        showToast("Please provide your full name and a valid email address.");
        return;
      }
      state.memberCard = { name, email, tier, id: previewId };
      saveState();
      syncMembershipPreview();
      closeAllOverlays();
      showToast(`Reader's Card ${previewId} issued for ${name}`);
    });

    openOverlay("card-modal");
  }

  /* ------------------------------------------------------------------------
     Exhibition Dossier Modal
     ------------------------------------------------------------------------ */
  function openExhibitionModal() {
    const ex = DATA.exhibition;
    const body = qs("#exhibition-modal-body");
    if (!body) return;

    body.innerHTML = `
      <div class="exhibition-plates">
        ${ex.plates
          .map(
            (p) => `
            <figure>
              <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.caption)}" />
              <figcaption>${escapeHtml(p.caption)}</figcaption>
            </figure>
          `
          )
          .join("")}
      </div>
      <p class="dossier-synopsis" style="margin-bottom:1.15rem;">${escapeHtml(ex.summary)}</p>
      <div class="marginalia-box" style="margin-bottom:1.25rem;">
        <span class="marginalia-label">On View Highlights</span>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:0.4rem; font-size:0.88rem; color:var(--ink-primary);">
          ${ex.highlights.map((h) => `<li>— ${escapeHtml(h)}</li>`).join("")}
        </ul>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
        <span class="mono" style="font-size:0.72rem; color:var(--ink-muted);">${escapeHtml(ex.dates)} · ${escapeHtml(ex.gallery)}</span>
        <button type="button" class="btn btn-primary btn-sm" id="exhibit-view-manuscripts">
          Browse Rare Manuscripts
        </button>
      </div>
    `;

    qs("#exhibit-view-manuscripts", body).addEventListener("click", () => {
      closeAllOverlays();
      jumpToCategory("Rare Manuscripts");
    });

    openOverlay("exhibition-modal");
  }

  /* ------------------------------------------------------------------------
     Hero Search & Global Command Search
     ------------------------------------------------------------------------ */
  function bindHeroSearch() {
    const form = qs("#hero-search-form");
    const input = qs("#hero-search-input");
    const box = qs("#hero-suggestions");
    if (!form || !input || !box) return;

    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      if (q.length < 1) {
        box.classList.remove("is-open");
        input.setAttribute("aria-expanded", "false");
        return;
      }
      const matches = DATA.books
        .filter((b) => `${b.title} ${b.author} ${b.category} ${b.callNumber}`.toLowerCase().includes(q))
        .slice(0, 5);

      if (matches.length === 0) {
        box.innerHTML = `<div style="padding:0.9rem 1rem; font-size:0.85rem; color:var(--ink-muted);">No matching volumes. Press Enter to filter catalogue.</div>`;
      } else {
        box.innerHTML = matches
          .map(
            (b) => `
            <button type="button" class="suggestion-item" role="option" data-suggest-id="${escapeHtml(b.id)}">
              <span>
                <span class="suggestion-title">${escapeHtml(b.title)}</span>
                <span class="suggestion-meta">${escapeHtml(b.author)} · ${escapeHtml(b.category)}</span>
              </span>
              <span class="suggestion-call">${escapeHtml(b.callNumber)}</span>
            </button>
          `
          )
          .join("");
      }
      box.classList.add("is-open");
      input.setAttribute("aria-expanded", "true");
    });

    box.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-suggest-id]");
      if (!btn) return;
      box.classList.remove("is-open");
      input.setAttribute("aria-expanded", "false");
      openBookDossier(btn.getAttribute("data-suggest-id"));
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      ui.search = input.value.trim();
      ui.category = "All";
      ui.format = "all";
      box.classList.remove("is-open");
      input.setAttribute("aria-expanded", "false");
      syncTabActiveStates();
      renderCatalogue();
      qs("#catalogue").scrollIntoView({ behavior: "smooth" });
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".hero-search-wrap")) {
        box.classList.remove("is-open");
        input.setAttribute("aria-expanded", "false");
      }
    });
  }

  function renderGlobalSearchResults(query = "") {
    const out = qs("#global-search-results");
    if (!out) return;
    const q = query.trim().toLowerCase();

    const books = DATA.books.filter(
      (b) => !q || `${b.title} ${b.author} ${b.category} ${b.callNumber}`.toLowerCase().includes(q)
    );
    const events = DATA.events.filter(
      (e) => !q || `${e.title} ${e.speaker} ${e.category} ${e.room}`.toLowerCase().includes(q)
    );
    const spaces = DATA.spaces.filter(
      (s) => !q || `${s.name} ${s.brief} ${s.floor}`.toLowerCase().includes(q)
    );

    if (books.length === 0 && events.length === 0 && spaces.length === 0) {
      out.innerHTML = `<div style="padding:2rem 1.4rem; text-align:center; color:var(--ink-muted); font-size:0.9rem;">No volumes, rooms, or salon events match “${escapeHtml(query)}”.</div>`;
      return;
    }

    let html = "";
    if (books.length) {
      html += `<div class="search-group-label">Catalogue Volumes</div>`;
      html += books
        .slice(0, 6)
        .map(
          (b) => `
          <button type="button" class="search-result-row" data-gsearch-book="${escapeHtml(b.id)}">
            <span>
              <span class="suggestion-title">${escapeHtml(b.title)}</span>
              <span class="suggestion-meta">${escapeHtml(b.author)} · ${escapeHtml(b.category)}</span>
            </span>
            <span class="suggestion-call">${escapeHtml(b.callNumber)}</span>
          </button>
        `
        )
        .join("");
    }
    if (spaces.length) {
      html += `<div class="search-group-label">Reading Rooms</div>`;
      html += spaces
        .map(
          (s) => `
          <button type="button" class="search-result-row" data-gsearch-space="${escapeHtml(s.id)}">
            <span>
              <span class="suggestion-title">${escapeHtml(s.name)}</span>
              <span class="suggestion-meta">${escapeHtml(s.floor)}</span>
            </span>
            <span class="suggestion-call">${s.availableSeats} desks open</span>
          </button>
        `
        )
        .join("");
    }
    if (events.length) {
      html += `<div class="search-group-label">Winter Program</div>`;
      html += events
        .slice(0, 4)
        .map(
          (ev) => `
          <button type="button" class="search-result-row" data-gsearch-event="${escapeHtml(ev.id)}">
            <span>
              <span class="suggestion-title">${escapeHtml(ev.title)}</span>
              <span class="suggestion-meta">${escapeHtml(ev.speaker)}</span>
            </span>
            <span class="suggestion-call">${escapeHtml(ev.day)}</span>
          </button>
        `
        )
        .join("");
    }
    out.innerHTML = html;

    qsa("[data-gsearch-book]", out).forEach((btn) => {
      btn.addEventListener("click", () => {
        closeAllOverlays();
        openBookDossier(btn.getAttribute("data-gsearch-book"));
      });
    });

    qsa("[data-gsearch-space]", out).forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.activeSpaceId = btn.getAttribute("data-gsearch-space");
        renderSpaces();
        closeAllOverlays();
        qs("#spaces").scrollIntoView({ behavior: "smooth" });
      });
    });

    qsa("[data-gsearch-event]", out).forEach((btn) => {
      btn.addEventListener("click", () => {
        closeAllOverlays();
        qs("#program").scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  /* ------------------------------------------------------------------------
     Event Binding & Initialization
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Sticky header hairline
    const header = qs("#site-header");
    window.addEventListener(
      "scroll",
      () => {
        if (header) header.classList.toggle("is-scrolled", window.scrollY > 12);
      },
      { passive: true }
    );

    // Theme toggle
    qs("#theme-toggle-btn").addEventListener("click", () => {
      applyTheme(state.theme === "light" ? "dark" : "light");
      showToast(state.theme === "dark" ? "Evening Reading Lamp enabled" : "Daylight Parchment enabled");
    });

    // Mobile nav
    const mobileNav = qs("#mobile-nav");
    qs("#mobile-menu-open").addEventListener("click", () => {
      mobileNav.classList.add("is-open");
      mobileNav.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    });
    qsa("[data-close-mobile]").forEach((el) => {
      el.addEventListener("click", () => {
        mobileNav.classList.remove("is-open");
        mobileNav.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
      });
    });

    // Overlays global close
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-overlay]")) {
        closeAllOverlays();
      }
      const reserveTrigger = e.target.closest("[data-open-reserve]");
      if (reserveTrigger) {
        openReserveModal();
      }
      const jumpTrigger = e.target.closest("[data-jump-category]");
      if (jumpTrigger) {
        e.preventDefault();
        jumpToCategory(jumpTrigger.getAttribute("data-jump-category"));
      }
    });

    // Header actions
    qs("#open-search-btn").addEventListener("click", () => {
      renderGlobalSearchResults("");
      const input = qs("#global-search-input");
      if (input) input.value = "";
      openOverlay("search-modal");
    });

    qs("#global-search-input").addEventListener("input", (e) => {
      renderGlobalSearchResults(e.target.value);
    });

    qs("#open-list-btn").addEventListener("click", () => openListDrawer("saved"));

    qsa("[data-list-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.activeListTab = btn.getAttribute("data-list-tab");
        syncListTabs();
        renderListDrawer();
      });
    });

    // Catalogue controls
    qsa("#catalogue-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.category = btn.getAttribute("data-category");
        syncTabActiveStates();
        renderCatalogue();
      });
    });

    qsa("#format-filters .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.format = btn.getAttribute("data-format");
        syncTabActiveStates();
        renderCatalogue();
      });
    });

    qs("#catalogue-sort").addEventListener("change", (e) => {
      ui.sort = e.target.value;
      renderCatalogue();
    });

    qs("#clear-search-btn").addEventListener("click", () => {
      ui.search = "";
      const heroInput = qs("#hero-search-input");
      if (heroInput) heroInput.value = "";
      renderCatalogue();
    });

    // Book grid click / keyboard delegation
    const grid = qs("#book-grid");
    grid.addEventListener("click", (e) => {
      const saveBtn = e.target.closest("[data-toggle-save]");
      if (saveBtn) {
        e.stopPropagation();
        toggleSave(saveBtn.getAttribute("data-toggle-save"));
        return;
      }
      const card = e.target.closest("[data-book-id]");
      if (card) openBookDossier(card.getAttribute("data-book-id"));
    });

    grid.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const card = e.target.closest("[data-book-id]");
        if (card && e.target === card) {
          e.preventDefault();
          openBookDossier(card.getAttribute("data-book-id"));
        }
      }
    });

    // Exhibition & spaces & card triggers
    qs("#open-exhibition-btn").addEventListener("click", openExhibitionModal);
    qs("#reserve-selected-space-btn").addEventListener("click", () => openReserveModal(ui.activeSpaceId));
    qs("#open-card-modal-btn").addEventListener("click", openCardModal);
    qs("#footer-card-btn").addEventListener("click", openCardModal);
    qs("#mobile-open-card").addEventListener("click", openCardModal);

    // Event filters
    qsa("#event-filters .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.eventCat = btn.getAttribute("data-event-cat");
        qsa("#event-filters .pill-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderEvents();
      });
    });

    // Newsletter subscription
    qs("#newsletter-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = qs("#newsletter-email");
      const val = input.value.trim();
      if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        showToast("Please enter a valid email address.");
        input.focus();
        return;
      }
      input.value = "";
      showToast("Subscribed to The Monthly Dispatch. Welcome.");
    });

    // Keyboard shortcuts: Esc closes overlays, / or Cmd+K opens quick search
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeAllOverlays();
        const box = qs("#hero-suggestions");
        if (box) box.classList.remove("is-open");
        return;
      }
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select";

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        renderGlobalSearchResults("");
        const input = qs("#global-search-input");
        if (input) input.value = "";
        openOverlay("search-modal");
      } else if (e.key === "/" && !isTyping) {
        e.preventDefault();
        renderGlobalSearchResults("");
        const input = qs("#global-search-input");
        if (input) input.value = "";
        openOverlay("search-modal");
      }
    });

    bindHeroSearch();
  }

  function initScrollReveal() {
    const items = qsa(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );
    items.forEach((el) => io.observe(el));
  }

  function initActiveNavSpy() {
    const links = qsa(".primary-nav .nav-link");
    const sections = links
      .map((l) => qs(l.getAttribute("href")))
      .filter(Boolean);

    if (!("IntersectionObserver" in window) || !sections.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = "#" + entry.target.id;
            links.forEach((l) => l.classList.toggle("is-active", l.getAttribute("href") === id));
          }
        });
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );
    sections.forEach((s) => io.observe(s));
  }

  function init() {
    applyTheme(state.theme);
    updateOpenStatus();
    syncHeaderCount();
    syncMembershipPreview();
    renderCatalogue();
    renderSpaces();
    renderEvents();
    bindEvents();
    initScrollReveal();
    initActiveNavSpy();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
