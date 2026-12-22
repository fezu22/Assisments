const state = {
  users: [],
  currentUserId: "u-faraz",
  docs: { owned: [], shared: [] },
  activeDocId: null,
  activeDoc: null,
  saveTimer: null,
};

const $ = (sel) => document.querySelector(sel);

function headers(extra = {}) {
  return { "X-User-Id": state.currentUserId, ...extra };
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { ...headers(), ...(opts.headers || {}) },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const body = await res.json();
      msg = body.error || msg;
    } catch (_) {}
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function loadUsers() {
  state.users = await api("/api/users");
  const sel = $("#userSwitch");
  sel.innerHTML = "";
  for (const u of state.users) {
    const opt = document.createElement("option");
    opt.value = u.id;
    opt.textContent = `${u.name} (${u.email})`;
    sel.appendChild(opt);
  }
  sel.value = state.currentUserId;
  sel.onchange = async () => {
    state.currentUserId = sel.value;
    state.activeDocId = null;
    await refreshDocs();
    showEmptyState();
  };
}

async function refreshDocs() {
  state.docs = await api("/api/documents");
  renderDocList($("#ownedList"), state.docs.owned, true);
  renderDocList($("#sharedList"), state.docs.shared, false);
}

function renderDocList(ul, docs, isOwned) {
  ul.innerHTML = "";
  if (docs.length === 0) {
    const li = document.createElement("li");
    li.className = "empty-hint";
    li.textContent = isOwned ? "No documents yet." : "Nothing shared with you yet.";
    ul.appendChild(li);
    return;
  }
  for (const doc of docs) {
    const li = document.createElement("li");
    li.className = doc.id === state.activeDocId ? "active" : "";
    const title = document.createElement("span");
    title.textContent = doc.title;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = isOwned ? "" : doc.permission === "view" ? "view" : "edit";
    li.appendChild(title);
    li.appendChild(meta);
    li.onclick = () => openDoc(doc.id);
    ul.appendChild(li);
  }
}

function showEmptyState() {
  $("#emptyState").hidden = false;
  $("#editorWrap").hidden = true;
}

async function openDoc(id) {
  const doc = await api(`/api/documents/${id}`);
  state.activeDocId = id;
  state.activeDoc = doc;

  $("#emptyState").hidden = true;
  $("#editorWrap").hidden = false;
  $("#titleInput").value = doc.title;
  $("#content").innerHTML = doc.content_html || "";
  $("#roleTag").textContent = doc.role === "owner" ? "Owner" : "Shared";
  $("#saveStatus").textContent = "";

  const editable = doc.role === "owner" || doc.permission !== "view";
  $("#content").contentEditable = editable ? "true" : "false";
  $("#titleInput").disabled = !editable || doc.role !== "owner" ? doc.role !== "owner" : false;
  $("#shareBtn").hidden = doc.role !== "owner";

  renderDocList($("#ownedList"), state.docs.owned, true);
  renderDocList($("#sharedList"), state.docs.shared, false);
}

function scheduleSave() {
  $("#saveStatus").textContent = "Saving…";
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveActiveDoc, 500);
}

async function saveActiveDoc() {
  if (!state.activeDocId) return;
  try {
    const updated = await api(`/api/documents/${state.activeDocId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: $("#titleInput").value || "Untitled document",
        content_html: $("#content").innerHTML,
      }),
    });
    state.activeDoc = { ...state.activeDoc, ...updated };
    $("#saveStatus").textContent = "Saved";
    await refreshDocs();
    renderDocList($("#ownedList"), state.docs.owned, true);
    renderDocList($("#sharedList"), state.docs.shared, false);
  } catch (e) {
    $("#saveStatus").textContent = "Save failed: " + e.message;
  }
}

function wireToolbar() {
  $("#toolbar").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-cmd]");
    if (!btn) return;
    const cmd = btn.dataset.cmd;
    const value = btn.dataset.value;
    $("#content").focus();
    document.execCommand(cmd, false, value || undefined);
    scheduleSave();
  });
}

function wireEditorEvents() {
  $("#content").addEventListener("input", scheduleSave);
  $("#titleInput").addEventListener("input", scheduleSave);
}

async function createDoc() {
  const doc = await api("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Untitled document" }),
  });
  await refreshDocs();
  await openDoc(doc.id);
  $("#titleInput").focus();
  $("#titleInput").select();
}

async function uploadFile(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", {
    method: "POST",
    headers: headers(),
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    alert(body.error || "Upload failed.");
    return;
  }
  const doc = await res.json();
  await refreshDocs();
  await openDoc(doc.id);
}

// ---- share modal ----
function openShareModal() {
  if (!state.activeDoc) return;
  $("#shareDocTitle").textContent = state.activeDoc.title;
  const sel = $("#shareUserSelect");
  sel.innerHTML = "";
  for (const u of state.users) {
    if (u.id === state.currentUserId) continue;
    const opt = document.createElement("option");
    opt.value = u.id;
    opt.textContent = u.name;
    sel.appendChild(opt);
  }
  renderCurrentShares();
  $("#shareModal").hidden = false;
}

function renderCurrentShares() {
  const box = $("#currentShares");
  const shares = state.activeDoc.shares || [];
  if (shares.length === 0) {
    box.innerHTML = "<p>Not shared with anyone yet.</p>";
    return;
  }
  box.innerHTML = "";
  for (const s of shares) {
    const row = document.createElement("div");
    row.className = "share-row";
    row.innerHTML = `<span>${s.name} — ${s.permission}</span>`;
    const removeBtn = document.createElement("button");
    removeBtn.textContent = "Remove";
    removeBtn.onclick = async () => {
      await api(`/api/documents/${state.activeDocId}/share/${s.id}`, { method: "DELETE" });
      state.activeDoc = await api(`/api/documents/${state.activeDocId}`);
      renderCurrentShares();
    };
    row.appendChild(removeBtn);
    box.appendChild(row);
  }
}

function wireShareModal() {
  $("#shareBtn").addEventListener("click", openShareModal);
  $("#shareCloseBtn").addEventListener("click", () => ($("#shareModal").hidden = true));
  $("#shareGrantBtn").addEventListener("click", async () => {
    const userId = $("#shareUserSelect").value;
    const permission = $("#sharePermSelect").value;
    if (!userId) return;
    await api(`/api/documents/${state.activeDocId}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, permission }),
    });
    state.activeDoc = await api(`/api/documents/${state.activeDocId}`);
    renderCurrentShares();
  });
}

async function init() {
  await loadUsers();
  await refreshDocs();
  showEmptyState();

  $("#newDocBtn").addEventListener("click", createDoc);
  $("#uploadInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) uploadFile(file);
    e.target.value = "";
  });

  wireToolbar();
  wireEditorEvents();
  wireShareModal();
}

init();
