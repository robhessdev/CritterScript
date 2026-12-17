// =========================================================
//  CODE EDITOR — only in the ONLINE version of the game.
//
//  On your own computer you change your files in VS Code.
//  Online there's no file to open, so this little editor shows
//  the same files right in the game. Your changes are kept in
//  this browser only (localStorage), and the game runs them
//  instead of the originals. "Reset" brings the originals back.
// =========================================================

const Editor = (() => {
  const $ = id => document.getElementById(id);
  const online = location.protocol !== "file:";
  const FILES = [
    { path: "my-embersnoot.js",         label: "my-embersnoot.js · your pet" },
    { path: "practice/bug-hunt.js",     label: "practice/bug-hunt.js" },
    { path: "practice/my-functions.js", label: "practice/my-functions.js" },
    { path: "my-quests.js",             label: "my-quests.js · your quests" },
    { path: "my-lore.js",               label: "my-lore.js · lore" },
  ];
  const KEY = path => "snoot-code:" + path;
  const originals = new Map();
  const draftKey = "critter-unsaved-code-v1";
  const drafts = new Map();
  let current = FILES[0].path, ready = false, generation = 0, loaded = false;
  try {
    const values = JSON.parse(sessionStorage.getItem(draftKey) || "{}");
    for (const f of FILES) if (typeof values?.[f.path] === "string") drafts.set(f.path, values[f.path]);
  } catch {}
  const persistDrafts = () => {
    try { sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(drafts))); return true; }
    catch { return false; }
  };
  const mine = path => { try { return localStorage.getItem(KEY(path)); } catch { return null; } };
  const isEdited = path => mine(path) != null;

  async function original(path) {
    if (!originals.has(path)) {
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) throw new Error("Original file unavailable");
      originals.set(path, await response.text());
    }
    return originals.get(path);
  }

  function resetChoice(show) {
    $("ed-reset-choice").hidden = !show;
    $("ed-reset").setAttribute("aria-expanded", String(show));
    if (show) $("ed-reset-cancel").focus();
  }

  function init() {
    if (!online || ready) return;
    ready = true;
    const sel = $("ed-file");
    for (const f of FILES) {
      const option = document.createElement("option");
      option.value = f.path;
      option.textContent = f.label;
      sel.append(option);
    }
    sel.addEventListener("change", () => load(sel.value));
    $("ed-close").addEventListener("click", close);
    $("ed-save").addEventListener("click", saveAndRun);
    $("ed-undo").addEventListener("click", () => {
      if (!loaded) return;
      drafts.delete(current);
      persistDrafts();
      load(current);
    });
    $("ed-reset").addEventListener("click", () => resetChoice(true));
    $("ed-reset-cancel").addEventListener("click", () => { resetChoice(false); $("ed-reset").focus(); });
    $("ed-reset-confirm").addEventListener("click", restoreOriginal);
    const ta = $("ed-text");
    ta.addEventListener("input", () => {
      if (!loaded) return;
      if (ta.value === ta.dataset.loaded) drafts.delete(current);
      else drafts.set(current, ta.value);
      const saved = persistDrafts();
      gutter();
      status(saved);
    });
    ta.addEventListener("scroll", () => { $("ed-gutter").scrollTop = ta.scrollTop; });
    ta.addEventListener("keydown", e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveAndRun(); }
    });
    $("editor").addEventListener("cancel", () => resetChoice(false));
  }

  function available(yes) {
    loaded = yes;
    $("ed-text").disabled = !yes;
    $("ed-save").disabled = !yes;
    $("ed-undo").disabled = !yes;
    $("ed-reset").disabled = !yes;
  }

  async function load(path, find) {
    if (!FILES.some(f => f.path === path)) return;
    const ticket = ++generation;
    current = path;
    $("ed-file").value = path;
    resetChoice(false);
    const ta = $("ed-text");
    available(false);
    ta.value = "";
    gutter();
    $("ed-status").textContent = "Loading file…";
    try {
      const baseline = mine(path) ?? await original(path);
      // A slower response must never overwrite the newly selected file.
      if (ticket !== generation) return;
      ta.dataset.loaded = baseline;
      ta.value = drafts.get(path) ?? baseline;
      available(true);
      gutter(); status();
      ta.scrollTop = 0;
      $("ed-gutter").scrollTop = 0;
      const at = find ? ta.value.indexOf(find) : -1;
      if (at >= 0 && $("editor").open) {
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(at, at + find.length);
        const line = ta.value.slice(0, at).split("\n").length;
        ta.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(ta).lineHeight));
        $("ed-gutter").scrollTop = ta.scrollTop;
      }
    } catch {
      if (ticket === generation) $("ed-status").textContent = "Couldn’t load this file. Close and reopen the editor to try again. Nothing was overwritten.";
    }
  }

  function gutter() {
    const n = $("ed-text").value.split("\n").length;
    $("ed-gutter").textContent = Array.from({ length: n }, (_, i) => i + 1).join("\n");
  }

  function status(saved = true) {
    const ta = $("ed-text");
    $("ed-status").textContent = ta.value !== ta.dataset.loaded
      ? saved ? "Draft kept in this tab. Press Save & run to apply." : "Draft is in memory only. Keep this page open until you save."
      : isEdited(current) ? "Your running version, saved in this browser." : "The original file.";
    $("ed-reset").hidden = !isEdited(current);
  }

  function canReload() {
    if (persistDrafts() || ![...drafts.keys()].some(p => p !== current)) return true;
    $("ed-status").textContent = "Another file has an unsaved draft and browser storage is unavailable. Save a copy of it before reloading.";
    return false;
  }

  function saveAndRun() {
    if (!loaded || !canReload()) return;
    try { localStorage.setItem(KEY(current), $("ed-text").value); }
    catch { $("ed-status").textContent = "Couldn’t save. Browser storage is blocked or full; your draft is still here."; return; }
    drafts.delete(current);
    persistDrafts();
    location.reload();
  }

  function restoreOriginal() {
    if (!loaded || !isEdited(current) || !canReload()) return;
    try { localStorage.removeItem(KEY(current)); }
    catch { $("ed-status").textContent = "Couldn’t restore the original. Your version was not removed."; return; }
    drafts.delete(current);
    persistDrafts();
    location.reload();
  }

  function open(path = FILES[0].path, find) {
    if (!online) return;
    init();
    Panels.open($("editor"), { first: "#ed-close" });
    load(path, find);
    window.dispatchEvent(new CustomEvent("snoot-editor-open"));
  }
  function close() { resetChoice(false); Panels.close($("editor")); }

  const editedFiles = () => FILES.map(f => f.path).filter(isEdited);

  return { online, open, close, init, editedFiles };
})();
