// Only read the source when a script is selected. Keep the four menus lightweight.
function scriptTransaction(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("ricochet-arena-scripts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("scripts");
    open.onerror = open.onblocked = () => reject(new Error(T("loadFailed")));
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("scripts", mode);
        tx.onabort = () => reject(tx.error);
        const result = operation(tx.objectStore("scripts"));
        tx.oncomplete = () => resolve(result.result);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
const scriptNames = () => scriptTransaction("readonly", store => store.getAllKeys());
async function readScript(name) {
  const code = await scriptTransaction("readonly", store => store.get(name));
  if (typeof code !== "string") throw Error(T("loadFailed"));
  return code;
}
function storeScript(name, code) {
  // Resolve collisions inside one write transaction, including concurrent imports.
  return scriptTransaction("readwrite", store => {
    const ext = name.match(/\.(js|txt)$/i)?.[0] || "";
    const stem = name.slice(0, name.length - ext.length);
    const saved = { result: name };
    let version = 1;
    function tryName() {
      const lookup = store.get(saved.result);
      lookup.onsuccess = () => {
        if (lookup.result === undefined) store.add(code, saved.result);
        else if (lookup.result !== code && lookup.result.replace(/\r\n?/g, "\n") !== code.replace(/\r\n?/g, "\n")) {
          saved.result = stem + " (" + ++version + ")" + ext;
          tryName();
        }
      };
    }
    tryName();
    return saved;
  });
}

let menuRevision = 0;
async function refreshSavedMenus() {
  const rev = ++menuRevision;
  const names = await scriptNames().catch(() => null);
  if (rev !== menuRevision) return;
  for (const i of order) {
    const menu = $("saved" + i);
    menu.disabled = !names?.length;
    menu.setAttribute("aria-label", posAt(i) + " · " + T("savedScripts"));
    menu.replaceChildren(new Option(T(!names ? "loadFailed" : names.length ? "savedScripts" : "noScripts"), ""));
    for (const name of names || []) menu.add(new Option(name, name));
  }
}

function initLibrary() {
  const dialog = $("library"), list = $("libraryList"), name = $("scriptName"), code = $("scriptCode");
  const remove = $("deleteScript"), save = $("saveScript"), status = $("libraryStatus");
  let selected = "", original = "";
  function message(text, error = false) {
    status.dataset.error = String(error);
    status.textContent = text;
  }
  function display(key, text) {
    selected = list.value = name.value = key;
    code.value = text;
    original = code.value;
    remove.hidden = !key;
    message(T("localOnly"));
  }
  function canLeave() {
    return (name.value === selected && code.value === original) || confirm(T("askDiscard"));
  }
  async function update(action, errorKey) {
    const controls = [list, name, code, save, remove, $("closeLibrary")];
    controls.forEach(el => el.disabled = true);
    try {
      await action();
    } catch {
      list.value = selected;
      message(T(errorKey), true);
    } finally {
      controls.forEach(el => el.disabled = false);
    }
  }

  $("libraryBtn").insertAdjacentHTML("afterbegin", icon("folder"));
  $("closeLibrary").innerHTML = icon("x");
  $("libraryBtn").onclick = async () => {
    if (running || dialog.open) return;
    list.replaceChildren(new Option(T("newScript"), ""));
    display("", "");
    dialog.showModal();
    await update(async () => {
      for (const key of await scriptNames()) list.add(new Option(key, key));
    }, "loadFailed");
    name.focus();
  };
  $("closeLibrary").onclick = () => { if (canLeave()) dialog.close(); };
  dialog.oncancel = e => { if (save.disabled || !canLeave()) e.preventDefault(); };
  list.onchange = () => {
    const key = list.value;
    if (!canLeave()) { list.value = selected; return; }
    update(async () => display(key, key ? await readScript(key) : ""), "loadFailed");
  };
  name.oninput = code.oninput = () => message(T("localOnly"));
  save.onclick = () => {
    const key = name.value.trim(), text = code.value;
    if (!key) { message(T("needName"), true); return name.focus(); }
    if (!text.trim()) { message(T("errEmpty"), true); return code.focus(); }
    update(async () => {
      const saved = await storeScript(key, text);
      if (!Array.from(list.options).some(o => o.value === saved)) list.add(new Option(saved, saved));
      display(saved, text);
      message(T("scriptSaved", saved));
    }, "saveFailed");
  };
  remove.onclick = () => {
    const key = selected;
    if (!key || !canLeave() || !confirm(T("askDelete", key))) return;
    update(async () => {
      await scriptTransaction("readwrite", store => store.delete(key));
      list.remove(list.selectedIndex);
      display("", "");
      message(T("scriptDeleted", key));
    }, "saveFailed");
  };
}
