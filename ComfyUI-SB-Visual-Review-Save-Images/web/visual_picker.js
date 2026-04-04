import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

// Feature flag — set to false before git release if session library isn't ready
const ENABLE_SESSION_LIBRARY = true;

// ========================================================
// 1. HELPER: CUSTOM INPUT PROMPT (Replaces native prompt)
// ========================================================
function createCustomPrompt(title, onConfirm) {
  const overlay = document.createElement("div");
  Object.assign(overlay.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: "100%",
    backgroundColor: "rgba(0,0,0,0.7)",
    zIndex: "20000",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
  });

  const box = document.createElement("div");
  Object.assign(box.style, {
    backgroundColor: "#222",
    border: "1px solid #555",
    padding: "20px",
    borderRadius: "8px",
    minWidth: "300px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    boxShadow: "0 0 10px rgba(0,0,0,0.5)",
  });

  const label = document.createElement("div");
  label.innerText = title;
  label.style.color = "#ddd";
  label.style.fontWeight = "bold";

  const input = document.createElement("input");
  Object.assign(input.style, {
    padding: "8px",
    color: "#fff",
    backgroundColor: "#333",
    border: "1px solid #444",
    borderRadius: "4px",
    width: "100%",
    boxSizing: "border-box",
  });

  // ----------------------------------------------------
  // THE FIX: Stop ComfyUI from stealing keystrokes
  // ----------------------------------------------------
  input.addEventListener("keydown", (e) => {
    e.stopPropagation(); // Stop the event from bubbling to ComfyUI
    if (e.key === "Enter") okBtn.click();
    if (e.key === "Escape") close();
  });

  // Block other events just in case
  input.addEventListener("keypress", (e) => e.stopPropagation());
  input.addEventListener("keyup", (e) => e.stopPropagation());
  // ----------------------------------------------------

  const btnContainer = document.createElement("div");
  btnContainer.style.display = "flex";
  btnContainer.style.justifyContent = "flex-end";
  btnContainer.style.gap = "8px";

  const okBtn = document.createElement("button");
  okBtn.innerText = "Create";
  Object.assign(okBtn.style, {
    padding: "6px 15px",
    cursor: "pointer",
    backgroundColor: "#2a6a2a",
    color: "white",
    border: "none",
    borderRadius: "4px",
  });

  const cancelBtn = document.createElement("button");
  cancelBtn.innerText = "Cancel";
  Object.assign(cancelBtn.style, {
    padding: "6px 10px",
    cursor: "pointer",
    backgroundColor: "#444",
    color: "white",
    border: "none",
    borderRadius: "4px",
  });

  const close = () => {
    if (document.body.contains(overlay)) document.body.removeChild(overlay);
  };

  okBtn.onclick = () => {
    if (input.value.trim()) {
      onConfirm(input.value.trim());
      close();
    }
  };

  cancelBtn.onclick = close;

  btnContainer.append(okBtn, cancelBtn);
  box.append(label, input, btnContainer);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  setTimeout(() => input.focus(), 50);
}

// ========================================================
// 1. POPUP BROWSER (The "Browse Root" Window)
// ========================================================
function createFolderPicker(initialPath, onSelect) {
  // 1. Create Overlay
  const overlay = document.createElement("div");
  Object.assign(overlay.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: "100%",
    backgroundColor: "rgba(0,0,0,0.8)",
    zIndex: "10000",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
  });

  // 2. Create Modal
  const modal = document.createElement("div");
  Object.assign(modal.style, {
    width: "600px",
    height: "500px",
    backgroundColor: "#222",
    border: "1px solid #444",
    display: "flex",
    flexDirection: "column",
    padding: "10px",
    color: "#ddd",
    borderRadius: "8px",
  });

  // 3. Header
  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.marginBottom = "10px";

  const pathInput = document.createElement("input");
  Object.assign(pathInput.style, {
    flex: "1",
    padding: "5px",
    backgroundColor: "#333",
    border: "1px solid #555",
    color: "#fff",
    fontFamily: "monospace",
  });
  pathInput.readOnly = true;

  const upBtn = document.createElement("button");
  upBtn.innerText = "⬆ Up Level";
  upBtn.style.marginLeft = "5px";
  upBtn.style.cursor = "pointer";

  header.append(pathInput, upBtn);

  // 4. List Container
  const listContainer = document.createElement("div");
  Object.assign(listContainer.style, {
    flex: "1",
    overflowY: "auto",
    border: "1px solid #333",
    marginBottom: "10px",
    padding: "5px",
    backgroundColor: "#111",
  });

  // 5. Footer
  const footer = document.createElement("div");
  footer.style.display = "flex";
  footer.style.justifyContent = "flex-end";

  const selectBtn = document.createElement("button");
  selectBtn.innerText = "✅ Set as ROOT";
  Object.assign(selectBtn.style, {
    backgroundColor: "#2a2a6a",
    color: "white",
    padding: "8px 15px",
    cursor: "pointer",
    border: "none",
    borderRadius: "4px",
  });

  const cancelBtn = document.createElement("button");
  cancelBtn.innerText = "Cancel";
  Object.assign(cancelBtn.style, {
    marginLeft: "10px",
    padding: "8px 15px",
    cursor: "pointer",
    backgroundColor: "#444",
    color: "white",
    border: "none",
    borderRadius: "4px",
  });

  footer.append(selectBtn, cancelBtn);
  modal.append(header, listContainer, footer);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // 6. Navigation Logic
  let currentPath =
    initialPath && initialPath.length > 2 ? initialPath : "ROOT";

  async function loadDir(path) {
    try {
      const resp = await fetch("/visual_save/list_dirs", {
        method: "POST",
        body: JSON.stringify({ path: path }),
      });
      const data = await resp.json();

      if (data.error) {
        listContainer.innerHTML = `<div style="color:red; padding:10px">Error: ${data.error}</div>`;
        return;
      }

      currentPath = path;
      pathInput.value = data.is_root ? "ROOT" : data.current_path;
      listContainer.innerHTML = "";

      data.dirs.forEach((dir) => {
        const el = document.createElement("div");
        el.innerText = "📁 " + dir;
        el.style.padding = "6px";
        el.style.cursor = "pointer";
        el.style.borderBottom = "1px solid #222";

        el.onmouseover = () => (el.style.backgroundColor = "#333");
        el.onmouseout = () => (el.style.backgroundColor = "transparent");

        el.onclick = () => {
          let nextPath = data.is_root
            ? dir
            : (currentPath + "\\" + dir).replace("\\\\", "\\");
          if (data.is_root && dir.includes(":")) nextPath = dir;
          loadDir(nextPath);
        };
        listContainer.appendChild(el);
      });
    } catch (e) {
      listContainer.innerText = "Connection Error";
    }
  }

  upBtn.onclick = () => {
    if (currentPath === "ROOT") return;
    const parts = currentPath.split("\\");
    parts.pop();
    let parent = parts.join("\\");
    if (parent.length === 2 && parent.endsWith(":")) parent += "\\";
    loadDir(parent || "ROOT");
  };

  selectBtn.onclick = () => {
    onSelect(currentPath);
    document.body.removeChild(overlay);
  };

  cancelBtn.onclick = () => document.body.removeChild(overlay);

  loadDir(currentPath);
}

// ========================================================
// 2. MAIN EXTENSION LOGIC
// ========================================================
app.registerExtension({
  name: "ComfyUI.VisualReview",

  // Restore gallery when the user switches workflows.
  // ComfyUI calls this after loadGraphData → afterLoadNewGraph →
  // changeTracker.restore() → app.nodeOutputs = savedOutputs.
  // Standard preview nodes work because they use Vue reactive components that
  // read app.nodeOutputs reactively.  Our DOM widget uses a plain closure
  // variable, so we must manually re-trigger onExecuted here.
  onNodeOutputsUpdated(nodeOutputs) {
    if (!app.graph?.nodes) return;
    for (const node of app.graph.nodes) {
      if (node.type !== "VisualSaveNode") continue;
      const output = nodeOutputs[String(node.id)];
      if (output?.custom_gallery && node.onExecuted) {
        node.onExecuted(output);
      }
    }
  },

  async beforeRegisterNodeDef(nodeType, nodeData, app) {
    if (nodeData.name === "VisualSaveNode") {
      // Remove output_indices and session_filenames from nodeData BEFORE ComfyUI
      // registers the node. This prevents them from ever being rendered as native
      // visible widgets. We manually add them as hidden widgets in onNodeCreated.
      if (nodeData.input?.optional?.output_indices) {
        delete nodeData.input.optional.output_indices;
      }
      if (
        ENABLE_SESSION_LIBRARY &&
        nodeData.input?.optional?.session_filenames
      ) {
        delete nodeData.input.optional.session_filenames;
      }

      const onNodeCreated = nodeType.prototype.onNodeCreated;
      nodeType.prototype.onNodeCreated = function () {
        if (onNodeCreated) onNodeCreated.apply(this, arguments);

        // *** FIX: Capture 'this' as 'node' to ensure scope safety ***
        var node = this;

        node.setSize([420, 950]);

        // ========================================================
        // 3. UI ELEMENT DECLARATION (Create Top-Level Elements)
        // ========================================================
        const container = document.createElement("div");
        const gallery = document.createElement("div");
        const rootUL = document.createElement("ul");
        const viewToggle = document.createElement("button");
        const controls = document.createElement("div");
        const gradeSlider = document.createElement("input");
        const saveBtn = document.createElement("button");
        const copyBtn = document.createElement("button");
        const discardBtn = document.createElement("button");
        const batchBtn = document.createElement("button");

        // ========================================================
        // 4. STATE & HELPERS
        // ========================================================
        let currentImages = [];
        let selectedImgIndex = -1;
        let isGridView = true;
        let activeFolderElement = null;

        // Track indices selected for output (legacy, used when ENABLE_SESSION_LIBRARY is false)
        let outputSet = new Set();

        // Session Library state
        let sessionItems = []; // [{filename: "session_xxx.png"}, ...]
        let sessionSet = new Set(); // filenames currently selected for output
        let renderSessionLibrary = () => {}; // assigned below if ENABLE_SESSION_LIBRARY
        let loadSessionFromServer = () => {}; // assigned below if ENABLE_SESSION_LIBRARY

        // NEW: Helper to update the hidden widget
        const updateOutputWidget = () => {
          // Find the widget named "output_indices"
          let w = node.widgets
            ? node.widgets.find((x) => x.name === "output_indices")
            : null;

          // If it exists, update its value
          if (w) {
            // Convert Set to comma-string "0,2,5"
            const arr = Array.from(outputSet).sort((a, b) => a - b);
            w.value = arr.join(",");
            console.log("[VisualPicker] Updated Output Selection:", w.value);
          }
        };

        // Sync session_filenames widget (pipe-separated selected session filenames)
        const updateSessionWidget = () => {
          if (!ENABLE_SESSION_LIBRARY) return;
          const w = node.widgets
            ? node.widgets.find((x) => x.name === "session_filenames")
            : null;
          if (w) w.value = Array.from(sessionSet).join("|");
        };

        // *** FIX: Helper functions use 'node.widgets' ***
        const getRoot = () => {
          if (!node.widgets) return "C:\\";
          const w = node.widgets.find((w) => w.name === "root_path");
          return w ? w.value : "C:\\";
        };

        const getSelectedSub = () => {
          if (!node.widgets) return "";
          const w = node.widgets.find((w) => w.name === "selected_folder");
          return w ? w.value : "";
        };

        const setFolder = (val) => {
          if (!node.widgets) return;
          const w = node.widgets.find((w) => w.name === "selected_folder");
          if (w) {
            w.value = val;
            if (w.callback) w.callback(val);
          }
        };

        // ========================================================
        // 5. LOGIC FUNCTIONS
        // ========================================================

        // --- Recursive Tree Item Builder ---
        function createFolderItem(name, relPath, fullPath) {
          const li = document.createElement("li");
          li.style.whiteSpace = "nowrap";

          const row = document.createElement("div");
          row.style.cursor = "pointer";
          row.style.padding = "2px";
          row.style.display = "flex";
          row.style.alignItems = "center";

          const expander = document.createElement("span");
          expander.innerText = "▶";
          expander.style.fontSize = "10px";
          expander.style.width = "15px";
          expander.style.display = "inline-block";
          expander.style.color = "#666";

          const text = document.createElement("span");
          text.innerText = "📁 " + name;

          row.appendChild(expander);
          row.appendChild(text);
          li.appendChild(row);

          const childUL = document.createElement("ul");
          childUL.style.paddingLeft = "15px";
          childUL.style.margin = "0";
          childUL.style.listStyle = "none";
          childUL.style.display = "none";

          li.appendChild(childUL);

          row.onclick = async (e) => {
            e.stopPropagation();
            // Highlight Logic
            if (activeFolderElement)
              activeFolderElement.style.backgroundColor = "transparent";
            activeFolderElement = row;
            row.style.backgroundColor = "#2a4a80";
            setFolder(relPath);

            // Expand/Collapse Logic
            if (childUL.style.display === "none") {
              childUL.style.display = "block";
              expander.innerText = "▼";

              // Load children if empty
              if (childUL.children.length === 0) {
                childUL.innerHTML =
                  "<small style='color:#666'>Loading...</small>";
                try {
                  const resp = await fetch("/visual_save/list_dirs", {
                    method: "POST",
                    body: JSON.stringify({ path: fullPath }),
                  });
                  const data = await resp.json();
                  childUL.innerHTML = "";

                  if (data.dirs && data.dirs.length > 0) {
                    data.dirs.forEach((subDir) => {
                      childUL.appendChild(
                        createFolderItem(
                          subDir,
                          relPath ? relPath + "\\" + subDir : subDir,
                          fullPath + "\\" + subDir,
                        ),
                      );
                    });
                  } else {
                    childUL.innerHTML =
                      "<small style='color:#444; margin-left:15px'>(empty)</small>";
                  }
                } catch (e) {
                  childUL.innerText = "Error";
                }
              }
            } else {
              // Collapse
              childUL.style.display = "none";
              expander.innerText = "▶";
            }
          };
          return li;
        }

        // --- Refresh Tree ---
        const refreshRootTree = async () => {
          const root = getRoot();
          rootUL.innerHTML = "Loading Root...";
          try {
            const resp = await fetch("/visual_save/list_dirs", {
              method: "POST",
              body: JSON.stringify({ path: root }),
            });
            const data = await resp.json();
            rootUL.innerHTML = "";

            const rootLi = document.createElement("li");
            const rootRow = document.createElement("div");
            rootRow.innerHTML = "📂 <b>. (Root Folder)</b>";
            rootRow.style.cursor = "pointer";
            rootRow.style.padding = "2px";

            rootRow.onclick = () => {
              if (activeFolderElement)
                activeFolderElement.style.backgroundColor = "transparent";
              activeFolderElement = rootRow;
              rootRow.style.backgroundColor = "#2a4a80";
              setFolder("");
            };

            rootLi.appendChild(rootRow);
            rootUL.appendChild(rootLi);

            if (data.dirs) {
              data.dirs.forEach((dir) => {
                rootUL.appendChild(
                  createFolderItem(
                    dir,
                    dir,
                    root + (root.endsWith("\\") ? "" : "\\") + dir,
                  ),
                );
              });
            }
          } catch (e) {
            rootUL.innerText = "Error loading root";
          }
        };

        // --- Render Gallery Images ---
        function renderGallery() {
          gallery.innerHTML = "";

          // Empty State
          if (currentImages.length === 0) {
            controls.style.opacity = "0.5";
            controls.style.pointerEvents = "none";
            gallery.innerHTML =
              "<div style='display:flex; justify-content:center; align-items:center; height:100%; color:#555'>Waiting for images...<br>(Run Queue)</div>";
            return;
          }

          // Enable Controls
          if (selectedImgIndex !== -1) {
            controls.style.opacity = "1.0";
            controls.style.pointerEvents = "auto";

            const imgData = currentImages[selectedImgIndex];
            if (ENABLE_SESSION_LIBRARY) {
              if (imgData && imgData.sessionFilename) {
                batchBtn.innerText = "\ud83d\udccc Unpin";
                batchBtn.style.backgroundColor = "#774411";
              } else {
                batchBtn.innerText = "\ud83d\udccc Pin to Library";
                batchBtn.style.backgroundColor = "#335511";
              }
            } else {
              if (outputSet.has(selectedImgIndex)) {
                batchBtn.innerText = "\u26d4 REMOVE OUTPUT";
                batchBtn.style.backgroundColor = "#aa2255";
              } else {
                batchBtn.innerText = "\ud83d\ude80 ADD TO OUTPUT";
                batchBtn.style.backgroundColor = "#5522aa";
              }
            }
          }

          // *** GRID VIEW ***
          if (isGridView) {
            viewToggle.innerText = "Switch to Slide View";
            gallery.style.display = "grid";
            gallery.style.gridTemplateColumns =
              "repeat(auto-fill, minmax(120px, 1fr))";
            gallery.style.gridAutoRows = "min-content";
            gallery.style.gap = "4px";
            gallery.style.overflowY = "auto";
            gallery.style.padding = "4px";
            gallery.style.alignContent = "start";
            gallery.style.backgroundColor = "#111";

            currentImages.forEach((imgData, idx) => {
              const img = document.createElement("img");
              img.src = api.apiURL(
                `/view?filename=${imgData.filename}&type=${imgData.type}&subfolder=${imgData.subfolder}`,
              );
              Object.assign(img.style, {
                width: "100%",
                height: "auto",
                cursor: "pointer",
                border: "3px solid transparent",
                display: "block",
              });

              // 1. Blue/Cyan for Current Selection (Reviewing)
              if (idx === selectedImgIndex) img.style.borderColor = "cyan";

              // 2. Green for Saved to Disk
              if (imgData.isSaved) {
                img.style.borderColor = "#00ff00";
                img.style.filter = "brightness(0.7)";
              }

              // 3. Gold border for pinned-to-session / Purple for legacy output queue
              if (ENABLE_SESSION_LIBRARY) {
                if (imgData.sessionFilename) {
                  img.style.borderColor = "#ddaa00"; // Gold = pinned
                  img.style.boxShadow = "0 0 8px #ddaa00";
                }
              } else {
                if (outputSet.has(idx)) {
                  img.style.borderColor = "#9900ff"; // Purple
                  img.style.boxShadow = "0 0 8px #9900ff";
                }
              }

              img.onclick = () => {
                selectedImgIndex = idx;
                renderGallery();
              };
              gallery.appendChild(img);
            });

            // *** SLIDE VIEW ***
          } else {
            viewToggle.innerText = "Switch to Grid View";
            gallery.style.display = "flex";
            gallery.style.justifyContent = "center";
            gallery.style.alignItems = "center";
            gallery.style.overflow = "hidden";
            gallery.style.backgroundColor = "#000";

            if (selectedImgIndex === -1) selectedImgIndex = 0;

            const imgData = currentImages[selectedImgIndex];
            const img = document.createElement("img");
            img.src = api.apiURL(
              `/view?filename=${imgData.filename}&type=${imgData.type}&subfolder=${imgData.subfolder}`,
            );

            Object.assign(img.style, {
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
              border: imgData.isSaved
                ? "4px solid #00ff00"
                : "4px solid transparent",
            });
            gallery.appendChild(img);

            // Prev Button
            const prevBtn = document.createElement("button");
            prevBtn.innerText = "❮";
            Object.assign(prevBtn.style, {
              position: "absolute",
              left: "5px",
              top: "50%",
              transform: "translateY(-50%)",
              backgroundColor: "rgba(0,0,0,0.5)",
              color: "white",
              border: "none",
              fontSize: "24px",
              cursor: "pointer",
              padding: "10px",
            });
            prevBtn.onclick = () => {
              selectedImgIndex =
                (selectedImgIndex - 1 + currentImages.length) %
                currentImages.length;
              renderGallery();
            };

            // Next Button
            const nextBtn = document.createElement("button");
            nextBtn.innerText = "❯";
            Object.assign(nextBtn.style, {
              position: "absolute",
              right: "5px",
              top: "50%",
              transform: "translateY(-50%)",
              backgroundColor: "rgba(0,0,0,0.5)",
              color: "white",
              border: "none",
              fontSize: "24px",
              cursor: "pointer",
              padding: "10px",
            });
            nextBtn.onclick = () => {
              selectedImgIndex = (selectedImgIndex + 1) % currentImages.length;
              renderGallery();
            };

            // Counter
            const counter = document.createElement("div");
            counter.innerText = `${selectedImgIndex + 1} / ${currentImages.length}`;
            Object.assign(counter.style, {
              position: "absolute",
              bottom: "5px",
              left: "50%",
              transform: "translateX(-50%)",
              color: "white",
              backgroundColor: "rgba(0,0,0,0.5)",
              padding: "2px 8px",
              borderRadius: "4px",
              fontSize: "10px",
            });

            gallery.appendChild(prevBtn);
            gallery.appendChild(nextBtn);
            gallery.appendChild(counter);

            // Keyboard Support
            if (!gallery.hasAttribute("tabindex")) {
              gallery.setAttribute("tabindex", "0");
              gallery.onkeydown = (e) => {
                if (e.key === "ArrowLeft") prevBtn.click();
                if (e.key === "ArrowRight") nextBtn.click();
              };
            }
            gallery.focus();
          }
        }

        // --- Assign Toggle Logic ---
        viewToggle.onclick = () => {
          isGridView = !isGridView;
          if (
            !isGridView &&
            selectedImgIndex === -1 &&
            currentImages.length > 0
          )
            selectedImgIndex = 0;
          renderGallery();
        };

        // --- Execution Listener ---
        const onExecuted = node.onExecuted;
        node.onExecuted = function (message) {
          if (onExecuted) onExecuted.apply(this, arguments);
          if (message && message.custom_gallery) {
            currentImages = message.custom_gallery;
            selectedImgIndex = currentImages.length > 0 ? 0 : -1;
            // Keep selection alive — clamp any out-of-range indices to new batch size
            const newCount = currentImages.length;
            for (const idx of [...outputSet]) {
              if (idx >= newCount) outputSet.delete(idx);
            }
            // Don't clear outputSet — the selection remains intentional until the user
            // explicitly resets it.  The widget value stays correct as-is.
            renderGallery();
          }
        };

        // ========================================================
        // 6. BUILD UI (Styling & Appending)
        // ========================================================

        // Main Container
        Object.assign(container.style, {
          width: "100%",
          height: "100%",
          backgroundColor: "#000",
          display: "flex",
          flexDirection: "column",
          padding: "6px",
          color: "#bbb",
          fontFamily: "sans-serif",
          boxSizing: "border-box",
          overflow: "hidden",
        });

        // ── PARAMS PANEL ─────────────────────────────────────────
        // Custom HTML that replicates all native INPUT_TYPES widgets.
        // The native backing widgets are permanently hidden (zero-height)
        // after addDOMWidget so only this panel shows.
        // ─────────────────────────────────────────────────────────
        let paramsExpanded = true;
        const paramsPanel = document.createElement("div");
        paramsPanel.style.cssText =
          "border:1px solid #333; border-radius:4px; margin-bottom:6px; overflow:hidden; flex-shrink:0;";

        const paramsPanelHeader = document.createElement("div");
        paramsPanelHeader.style.cssText =
          "display:flex; justify-content:space-between; align-items:center; padding:5px 8px; background:#1a1a1a; cursor:pointer; user-select:none; font-size:11px; color:#888; font-weight:bold;";
        paramsPanelHeader.innerHTML =
          '<span>\u25bc Parameters</span><span style="font-size:9px;color:#555">click to collapse</span>';

        const paramsBody = document.createElement("div");
        paramsBody.style.cssText =
          "padding:6px 8px; display:flex; flex-direction:column; gap:5px; background:#0a0a0a;";

        const makeParamRow = (label, ...els) => {
          const row = document.createElement("div");
          row.style.cssText = "display:flex; align-items:center; gap:5px;";
          const lbl = document.createElement("span");
          lbl.innerText = label;
          lbl.style.cssText =
            "color:#666; width:90px; flex-shrink:0; font-size:10px;";
          row.appendChild(lbl);
          els.forEach((el) => row.appendChild(el));
          return row;
        };

        const makeParamInput = (defaultVal, onUpdate) => {
          const inp = document.createElement("input");
          inp.type = "text";
          inp.value = defaultVal;
          inp.style.cssText =
            "flex:1; min-width:0; padding:3px 5px; background:#1e1e1e; border:1px solid #444; color:#ccc; border-radius:3px; font-size:11px;";
          ["keydown", "keypress", "keyup"].forEach((ev) =>
            inp.addEventListener(ev, (e) => e.stopPropagation()),
          );
          inp.oninput = onUpdate;
          return inp;
        };

        // Root Path input
        const rootPathInput = makeParamInput("C:\\AI_Outputs", () => {
          const w = node.widgets
            ? node.widgets.find((w) => w.name === "root_path")
            : null;
          if (w) w.value = rootPathInput.value;
        });
        const browseRootBtn = document.createElement("button");
        browseRootBtn.innerText = "\ud83d\udcc1";
        browseRootBtn.title = "Browse for root folder";
        browseRootBtn.style.cssText =
          "flex-shrink:0; padding:3px 7px; cursor:pointer; background:#2a2a6a; color:white; border:none; border-radius:3px; font-size:11px;";
        browseRootBtn.onclick = () => {
          const w = node.widgets
            ? node.widgets.find((w) => w.name === "root_path")
            : null;
          createFolderPicker(w ? w.value : "C:\\", (path) => {
            if (w) w.value = path;
            rootPathInput.value = path;
            refreshRootTree();
          });
        };
        const refreshTreeBtn = document.createElement("button");
        refreshTreeBtn.innerText = "\u21ba";
        refreshTreeBtn.title = "Refresh folder tree";
        refreshTreeBtn.style.cssText =
          "flex-shrink:0; padding:3px 6px; cursor:pointer; background:#222; color:#aaa; border:1px solid #444; border-radius:3px; font-size:12px;";
        refreshTreeBtn.onclick = () => refreshRootTree();

        // Output Folder display (read-only, set by tree view)
        const folderDisplay = document.createElement("input");
        folderDisplay.type = "text";
        folderDisplay.readOnly = true;
        folderDisplay.placeholder = "(root)";
        folderDisplay.style.cssText =
          "flex:1; min-width:0; padding:3px 5px; background:#111; border:1px solid #333; color:#888; border-radius:3px; font-size:11px; cursor:default;";

        // Filename Prefix
        const prefixInput = makeParamInput("Image_{index}", () => {
          const w = node.widgets
            ? node.widgets.find((w) => w.name === "filename_prefix")
            : null;
          if (w) w.value = prefixInput.value;
        });

        // Star Char
        const starCharInput = makeParamInput("*", () => {
          const w = node.widgets
            ? node.widgets.find((w) => w.name === "star_char")
            : null;
          if (w) w.value = starCharInput.value;
        });
        starCharInput.style.flex = "0 0 40px";
        starCharInput.style.width = "40px";
        starCharInput.maxLength = 2;

        // Star Number
        const starNumInput = document.createElement("input");
        starNumInput.type = "number";
        starNumInput.min = "1";
        starNumInput.max = "10";
        starNumInput.value = "3";
        starNumInput.style.cssText =
          "width:50px; flex:0 0 50px; padding:3px 5px; background:#1e1e1e; border:1px solid #444; color:#ccc; border-radius:3px; font-size:11px;";
        ["keydown", "keypress", "keyup"].forEach((ev) =>
          starNumInput.addEventListener(ev, (e) => e.stopPropagation()),
        );
        starNumInput.oninput = () => {
          const w = node.widgets
            ? node.widgets.find((w) => w.name === "star_number")
            : null;
          if (w) w.value = parseInt(starNumInput.value) || 3;
        };

        // File Format
        const formatSelect = document.createElement("select");
        ["png", "jpg", "webp"].forEach((opt) => {
          const o = document.createElement("option");
          o.value = opt;
          o.text = opt;
          formatSelect.appendChild(o);
        });
        formatSelect.style.cssText =
          "padding:3px 5px; background:#1e1e1e; border:1px solid #444; color:#ccc; border-radius:3px; font-size:11px; cursor:pointer;";
        formatSelect.onchange = () => {
          const w = node.widgets
            ? node.widgets.find((w) => w.name === "file_format")
            : null;
          if (w) w.value = formatSelect.value;
        };

        // Collapse toggle
        paramsPanelHeader.onclick = () => {
          paramsExpanded = !paramsExpanded;
          paramsBody.style.display = paramsExpanded ? "flex" : "none";
          paramsPanelHeader.querySelector("span").textContent = paramsExpanded
            ? "\u25bc Parameters"
            : "\u25b6 Parameters";
          paramsPanelHeader.querySelectorAll("span")[1].textContent =
            paramsExpanded ? "click to collapse" : "click to expand";
        };

        // Sync helper: native widget values → HTML inputs (used on workflow load)
        const syncParamsFromWidgets = () => {
          const get = (name) =>
            node.widgets ? node.widgets.find((w) => w.name === name) : null;
          const rw = get("root_path"),
            fw = get("filename_prefix"),
            cw = get("star_char"),
            nw = get("star_number"),
            fmw = get("file_format"),
            sw = get("selected_folder");
          if (rw) rootPathInput.value = rw.value;
          if (fw) prefixInput.value = fw.value;
          if (cw) starCharInput.value = cw.value;
          if (nw) starNumInput.value = nw.value;
          if (fmw) formatSelect.value = fmw.value;
          if (sw) folderDisplay.value = sw.value || "";
        };
        setTimeout(syncParamsFromWidgets, 150);

        // Patch selected_folder widget callback so folderDisplay stays in sync when tree is clicked
        setTimeout(() => {
          const sw = node.widgets
            ? node.widgets.find((w) => w.name === "selected_folder")
            : null;
          if (sw) {
            const _origCb = sw.callback;
            sw.callback = (val) => {
              folderDisplay.value = val || "";
              if (_origCb) _origCb.call(sw, val);
            };
          }
        }, 200);

        // onConfigure: re-sync when workflow is loaded from file
        const onConfigure = node.onConfigure;
        node.onConfigure = function (info) {
          if (onConfigure) onConfigure.apply(this, arguments);
          setTimeout(syncParamsFromWidgets, 80);
        };

        // Build rows
        paramsBody.appendChild(
          makeParamRow(
            "Root Path:",
            rootPathInput,
            browseRootBtn,
            refreshTreeBtn,
          ),
        );
        paramsBody.appendChild(makeParamRow("Output Folder:", folderDisplay));
        paramsBody.appendChild(makeParamRow("Filename Prefix:", prefixInput));
        paramsBody.appendChild(
          makeParamRow("Star Char / #:", starCharInput, starNumInput),
        );
        paramsBody.appendChild(makeParamRow("File Format:", formatSelect));
        paramsPanel.appendChild(paramsPanelHeader);
        paramsPanel.appendChild(paramsBody);
        container.appendChild(paramsPanel);

        // Header
        const galleryOpts = document.createElement("div");
        Object.assign(galleryOpts.style, {
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "5px",
          alignItems: "center",
        });
        galleryOpts.innerHTML = "<b>Review Gallery:</b>";

        viewToggle.style.fontSize = "10px";
        viewToggle.style.cursor = "pointer";
        galleryOpts.appendChild(viewToggle);
        container.appendChild(galleryOpts);

        // Gallery Viewport
        Object.assign(gallery.style, {
          flex: "1",
          minHeight: "200px",
          border: "1px solid #444",
          marginBottom: "8px",
          backgroundColor: "#111",
          position: "relative",
          overflow: "hidden",
        });
        container.appendChild(gallery);

        // Controls Area
        Object.assign(controls.style, {
          border: "1px solid #444",
          padding: "8px",
          marginBottom: "8px",
          backgroundColor: "#151515",
          opacity: "0.5",
          pointerEvents: "none",
          borderRadius: "4px",
        });

        const gradeRow = document.createElement("div");
        gradeRow.style.display = "flex";
        gradeRow.style.alignItems = "center";
        gradeRow.style.marginBottom = "8px";

        const gradeLabel = document.createElement("span");
        gradeLabel.innerText = "Grade: 1";
        gradeLabel.style.width = "70px";
        gradeLabel.style.fontWeight = "bold";

        gradeSlider.type = "range";
        gradeSlider.min = "1";
        gradeSlider.max = "10";
        gradeSlider.value = "1";
        gradeSlider.style.flex = "1";
        gradeSlider.style.cursor = "pointer";
        gradeSlider.oninput = () =>
          (gradeLabel.innerText = "Grade: " + gradeSlider.value);

        gradeRow.append(gradeLabel, gradeSlider);

        // --- BUTTON ROW (Updated with Output Button) ---
        const btnRow = document.createElement("div");
        btnRow.style.display = "flex";
        btnRow.style.gap = "5px";
        btnRow.style.flexWrap = "wrap"; // Allow wrapping for small screens

        // 1. Save (Existing)
        saveBtn.innerText = "💾 SAVE SELECTED";
        Object.assign(saveBtn.style, {
          flex: "2",
          backgroundColor: "#2a6a2a",
          color: "white",
          border: "none",
          padding: "10px",
          cursor: "pointer",
          fontWeight: "bold",
          borderRadius: "4px",
        });

        // 2. Pin to Library / Add to Output Button
        batchBtn.innerText = ENABLE_SESSION_LIBRARY
          ? "📌 Pin to Library"
          : "🚀 ADD TO OUTPUT";
        Object.assign(batchBtn.style, {
          flex: "1",
          backgroundColor: ENABLE_SESSION_LIBRARY ? "#335511" : "#5522aa",
          color: "white",
          border: "none",
          padding: "10px",
          cursor: "pointer",
          fontWeight: "bold",
          borderRadius: "4px",
          fontSize: "10px",
        });

        batchBtn.onclick = async () => {
          if (selectedImgIndex === -1) return;
          const imgData = currentImages[selectedImgIndex];

          if (ENABLE_SESSION_LIBRARY) {
            // Pin / Unpin from session library
            if (imgData.sessionFilename) {
              // Unpin
              try {
                await fetch("/visual_save/remove_from_session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    session_filename: imgData.sessionFilename,
                  }),
                });
                sessionItems = sessionItems.filter(
                  (item) => item.filename !== imgData.sessionFilename,
                );
                sessionSet.delete(imgData.sessionFilename);
                updateSessionWidget();
                imgData.sessionFilename = null;
              } catch (e) {
                console.error("[VisualPicker] Unpin error:", e);
              }
            } else {
              // Pin
              try {
                const resp = await fetch("/visual_save/pin_to_session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    temp_filename: imgData.filename,
                    node_id: node.id,
                  }),
                });
                const res = await resp.json();
                if (res.success) {
                  imgData.sessionFilename = res.session_filename;
                  sessionItems.push({ filename: res.session_filename });
                }
              } catch (e) {
                console.error("[VisualPicker] Pin error:", e);
              }
            }
            renderSessionLibrary();
          } else {
            // Legacy: toggle output index selection
            if (outputSet.has(selectedImgIndex)) {
              outputSet.delete(selectedImgIndex);
            } else {
              outputSet.add(selectedImgIndex);
            }
            updateOutputWidget();
          }
          renderGallery();
        };

        // 3. Copy (Existing)
        copyBtn.innerText = "📋";
        copyBtn.title = "Copy to Clipboard";
        Object.assign(copyBtn.style, {
          flex: "0.5",
          backgroundColor: "#2a4a6a",
          color: "white",
          border: "none",
          padding: "10px",
          cursor: "pointer",
          fontWeight: "bold",
          borderRadius: "4px",
        });

        // 4. Discard (Existing)
        discardBtn.innerText = "🗑️";
        discardBtn.title = "Discard Image";
        Object.assign(discardBtn.style, {
          flex: "0.5",
          backgroundColor: "#6a2a2a",
          color: "white",
          border: "none",
          padding: "10px",
          cursor: "pointer",
          fontWeight: "bold",
          borderRadius: "4px",
        });

        // 5. Clear Output Selection button (hidden when session library is active)
        const clearSelBtn = document.createElement("button");
        clearSelBtn.innerText = "✖ SEL";
        clearSelBtn.title = "Clear all output selections";
        Object.assign(clearSelBtn.style, {
          flex: "0.5",
          backgroundColor: "#443322",
          color: "#ffaa66",
          border: "1px solid #664422",
          padding: "10px",
          cursor: "pointer",
          fontWeight: "bold",
          borderRadius: "4px",
          fontSize: "10px",
          display: ENABLE_SESSION_LIBRARY ? "none" : "",
        });
        clearSelBtn.onclick = () => {
          outputSet.clear();
          updateOutputWidget();
          renderGallery();
        };

        // Append all 5 buttons
        btnRow.append(saveBtn, batchBtn, clearSelBtn, copyBtn, discardBtn);
        controls.append(gradeRow, btnRow);
        container.appendChild(controls);

        // Tree View
        const treeContainer = document.createElement("div");
        Object.assign(treeContainer.style, {
          height: "200px",
          transition: "height 0.3s ease",
          borderTop: "1px solid #444",
          overflowY: "hidden",
          backgroundColor: "#050505",
          fontSize: "12px",
          fontFamily: "monospace",
          display: "flex",
          flexDirection: "column",
        });

        const treeToolbar = document.createElement("div");
        Object.assign(treeToolbar.style, {
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "5px",
          paddingBottom: "5px",
          borderBottom: "1px solid #333",
          alignItems: "center",
          minHeight: "20px",
        });

        const leftGroup = document.createElement("div");
        const toggleBtn = document.createElement("span");
        toggleBtn.innerText = "▼";
        toggleBtn.style.cursor = "pointer";
        toggleBtn.style.marginRight = "8px";
        toggleBtn.style.color = "#888";

        const label = document.createElement("span");
        label.innerText = "Dest:";
        label.style.color = "#888";

        toggleBtn.onclick = () => {
          if (treeContainer.style.height === "30px") {
            treeContainer.style.height = "200px";
            toggleBtn.innerText = "▼";
            treeScrollArea.style.display = "block";
          } else {
            treeScrollArea.style.display = "none";
            treeContainer.style.height = "30px";
            toggleBtn.innerText = "▶";
          }
        };
        leftGroup.append(toggleBtn, label);

        const btnGroup = document.createElement("div");
        btnGroup.style.display = "flex";
        btnGroup.style.gap = "4px";

        const newRootBtn = document.createElement("button");
        newRootBtn.innerText = "+";
        newRootBtn.title = "New folder in ROOT";
        Object.assign(newRootBtn.style, {
          cursor: "pointer",
          padding: "2px 6px",
        });

        const newSubBtn = document.createElement("button");
        newSubBtn.innerText = "+In";
        newSubBtn.title = "New folder INSIDE selected";
        Object.assign(newSubBtn.style, {
          cursor: "pointer",
          padding: "2px 6px",
        });

        const openExpBtn = document.createElement("button");
        openExpBtn.innerText = "↗️";
        openExpBtn.title = "Open in Windows Explorer";
        Object.assign(openExpBtn.style, {
          cursor: "pointer",
          padding: "2px 6px",
          backgroundColor: "#446",
          color: "white",
          border: "none",
        });

        // 1. New Root Folder Handler
        newRootBtn.onclick = () => {
          createCustomPrompt("New Folder Name (in Root):", async (name) => {
            try {
              const root = getRoot();
              await fetch("/visual_save/create_dir", {
                method: "POST",
                body: JSON.stringify({ path: root, name: name }),
              });
              refreshRootTree();
            } catch (e) {
              alert("Error: " + e);
            }
          });
        };

        // 2. New Sub-Folder Handler
        newSubBtn.onclick = () => {
          const sub = getSelectedSub();
          if (!sub) return alert("Select a parent folder first!");

          createCustomPrompt(`New Folder Inside ${sub}:`, async (name) => {
            try {
              const root = getRoot();
              // Construct path carefully to avoid double slashes
              const parentPath =
                root +
                (root.endsWith("\\") || root.endsWith("/") ? "" : "\\") +
                sub;

              await fetch("/visual_save/create_dir", {
                method: "POST",
                body: JSON.stringify({ path: parentPath, name: name }),
              });
              refreshRootTree();
              alert("Created & Refreshed.");
            } catch (e) {
              alert("Error: " + e);
            }
          });
        };

        openExpBtn.onclick = async () => {
          console.log("[VisualPicker] Explorer Clicked");
          const root = getRoot();
          const sub = getSelectedSub();
          const target = sub
            ? root +
              (root.endsWith("\\") || root.endsWith("/") ? "" : "\\") +
              sub
            : root;

          console.log("[VisualPicker] Opening:", target);
          await fetch("/visual_save/open_explorer", {
            method: "POST",
            body: JSON.stringify({ path: target }),
          });
        };

        btnGroup.append(newRootBtn, newSubBtn, openExpBtn);
        treeToolbar.append(leftGroup, btnGroup);
        // Fix: toolbar is a sticky header; only the scroll area scrolls
        Object.assign(treeToolbar.style, { flexShrink: "0" });
        treeContainer.appendChild(treeToolbar);

        const treeScrollArea = document.createElement("div");
        Object.assign(treeScrollArea.style, {
          flex: "1",
          overflowY: "auto",
          minHeight: "0",
          padding: "0 4px 4px 4px",
        });

        Object.assign(rootUL.style, {
          padding: "0",
          margin: "0",
          listStyle: "none",
        });
        treeScrollArea.appendChild(rootUL);
        treeContainer.appendChild(treeScrollArea);
        container.appendChild(treeContainer);

        // Help Text
        const helpContainer = document.createElement("div");
        Object.assign(helpContainer.style, {
          marginTop: "8px",
          borderTop: "1px solid #333",
          paddingTop: "5px",
        });

        const helpHeader = document.createElement("div");
        Object.assign(helpHeader.style, {
          cursor: "pointer",
          fontSize: "11px",
          color: "#888",
          fontWeight: "bold",
          userSelect: "none",
        });
        helpHeader.innerHTML = "▶ Filename Format Help";

        const helpBody = document.createElement("div");
        Object.assign(helpBody.style, {
          display: "none",
          marginTop: "5px",
          fontSize: "10px",
          color: "#777",
          lineHeight: "1.3",
        });
        helpBody.innerHTML = `
                    <b>Tags:</b><br>
                    • <b>{index}</b> (required)<br>
                    • <b>{star_chars}</b> ("aaa")<br>
                    • <b>{star_number}</b> ("3")<br>
                    <i>Template Ex: "Ship_{star_chars}-{index}"</i>
                `;

        helpHeader.onclick = () => {
          if (helpBody.style.display === "none") {
            helpBody.style.display = "block";
            helpHeader.innerHTML = "▼ Filename Format Help";
          } else {
            helpBody.style.display = "none";
            helpHeader.innerHTML = "▶ Filename Format Help";
          }
        };
        helpContainer.append(helpHeader, helpBody);
        container.appendChild(helpContainer);

        // ========================================================
        // 7. SESSION LIBRARY
        // ========================================================
        if (ENABLE_SESSION_LIBRARY) {
          let sessionExpanded = true;

          const sessionSection = document.createElement("div");
          Object.assign(sessionSection.style, {
            marginTop: "8px",
            borderTop: "1px solid #444",
            flexShrink: "0",
          });

          // Header row
          const sessionHeaderRow = document.createElement("div");
          Object.assign(sessionHeaderRow.style, {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "5px 4px",
            cursor: "pointer",
            userSelect: "none",
          });

          const sessionHeaderTitle = document.createElement("span");
          sessionHeaderTitle.style.cssText =
            "font-size:11px; color:#88aaff; font-weight:bold;";
          sessionHeaderTitle.textContent =
            "\u25bc \ud83d\udcda Session Library (0 selected / 0 pinned)";

          const sessionCollapseHint = document.createElement("span");
          sessionCollapseHint.style.cssText = "font-size:9px; color:#555;";
          sessionCollapseHint.textContent = "click to collapse";

          sessionHeaderRow.appendChild(sessionHeaderTitle);
          sessionHeaderRow.appendChild(sessionCollapseHint);

          // Body (collapses)
          const sessionBody = document.createElement("div");
          sessionBody.style.cssText =
            "display:flex; flex-direction:column; gap:4px;";

          // Toolbar
          const sessionToolbar = document.createElement("div");
          Object.assign(sessionToolbar.style, {
            display: "flex",
            gap: "4px",
            padding: "3px 2px",
            flexWrap: "wrap",
          });

          const makeSessionBtn = (label, title, bg, fn) => {
            const b = document.createElement("button");
            b.textContent = label;
            b.title = title;
            b.style.cssText = `cursor:pointer; padding:3px 8px; background:${bg}; color:#ddd; border:1px solid #444; border-radius:3px; font-size:10px;`;
            b.onclick = fn;
            return b;
          };

          const selAllBtn = makeSessionBtn(
            "\u2611 Select All",
            "Select all session images for output",
            "#1a3a1a",
            () => {
              sessionItems.forEach((item) => sessionSet.add(item.filename));
              updateSessionWidget();
              renderSessionLibrary();
            },
          );

          const deselAllBtn = makeSessionBtn(
            "\u2610 Deselect All",
            "Deselect all",
            "#2a2a2a",
            () => {
              sessionSet.clear();
              updateSessionWidget();
              renderSessionLibrary();
            },
          );

          const clearLibBtn = makeSessionBtn(
            "\ud83d\uddd1 Clear Library",
            "Remove all pinned images from session library",
            "#3a1010",
            async () => {
              if (
                !confirm(
                  `Remove all ${sessionItems.length} pinned images from the session library?`,
                )
              )
                return;
              const toRemove = [...sessionItems];
              for (const item of toRemove) {
                try {
                  await fetch("/visual_save/remove_from_session", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      session_filename: item.filename,
                    }),
                  });
                } catch (e) {
                  /* ignore individual errors */
                }
              }
              sessionItems = [];
              sessionSet.clear();
              for (const ci of currentImages) ci.sessionFilename = null;
              updateSessionWidget();
              renderSessionLibrary();
              renderGallery();
            },
          );

          sessionToolbar.append(selAllBtn, deselAllBtn, clearLibBtn);
          sessionBody.appendChild(sessionToolbar);

          // Grid
          const sessionGrid = document.createElement("div");
          Object.assign(sessionGrid.style, {
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
            gap: "4px",
            maxHeight: "220px",
            overflowY: "auto",
            backgroundColor: "#0a0a0a",
            padding: "4px",
            border: "1px solid #222",
            borderRadius: "3px",
          });

          const sessionEmpty = document.createElement("div");
          sessionEmpty.style.cssText =
            "color:#444; font-size:10px; padding:8px; grid-column:1/-1; text-align:center;";
          sessionEmpty.textContent =
            "No images pinned yet \u2014 review your gallery and click \ud83d\udccc Pin to Library.";
          sessionGrid.appendChild(sessionEmpty);

          sessionBody.appendChild(sessionGrid);
          sessionSection.appendChild(sessionHeaderRow);
          sessionSection.appendChild(sessionBody);
          container.appendChild(sessionSection);

          // Collapse toggle
          sessionHeaderRow.onclick = () => {
            sessionExpanded = !sessionExpanded;
            sessionBody.style.display = sessionExpanded ? "flex" : "none";
            sessionCollapseHint.textContent = sessionExpanded
              ? "click to collapse"
              : "click to expand";
            updateSessionHeader();
          };

          const updateSessionHeader = () => {
            sessionHeaderTitle.textContent =
              (sessionExpanded ? "\u25bc " : "\u25b6 ") +
              `\ud83d\udcda Session Library (${sessionSet.size} selected / ${sessionItems.length} pinned)`;
          };

          // Render session thumbnails
          renderSessionLibrary = () => {
            sessionGrid.innerHTML = "";

            if (sessionItems.length === 0) {
              sessionGrid.appendChild(sessionEmpty);
              updateSessionHeader();
              return;
            }

            sessionItems.forEach((item) => {
              const cell = document.createElement("div");
              cell.style.cssText =
                "position:relative; overflow:hidden; border-radius:2px;";

              const isSelected = sessionSet.has(item.filename);
              cell.style.outline = isSelected
                ? "3px solid #00ff88"
                : "3px solid transparent";

              const img = document.createElement("img");
              img.src = api.apiURL(
                `/view?filename=${item.filename}&type=output&subfolder=visual_review_session`,
              );
              Object.assign(img.style, {
                width: "100%",
                height: "auto",
                display: "block",
              });

              // Hover overlay
              const overlay = document.createElement("div");
              overlay.style.cssText =
                "position:absolute; top:0; left:0; right:0; bottom:0; " +
                "background:rgba(0,0,0,0.7); display:flex; justify-content:center; " +
                "align-items:center; gap:4px; opacity:0; transition:opacity 0.15s; padding:4px;";

              const makeOvBtn = (label, title, bgColor, fn) => {
                const b = document.createElement("button");
                b.textContent = label;
                b.title = title;
                b.style.cssText = `cursor:pointer; padding:5px; background:${bgColor}; color:white; border:none; border-radius:3px; font-size:14px; line-height:1;`;
                b.onclick = (e) => {
                  e.stopPropagation();
                  fn();
                };
                return b;
              };

              // Select / Deselect toggle
              const selOvBtn = makeOvBtn(
                isSelected ? "\u2705" : "\u2610",
                isSelected
                  ? "Deselect (remove from output)"
                  : "Select for output",
                "#1a4a2a",
                () => {
                  if (sessionSet.has(item.filename))
                    sessionSet.delete(item.filename);
                  else sessionSet.add(item.filename);
                  updateSessionWidget();
                  updateSessionHeader();
                  renderSessionLibrary();
                },
              );

              // Copy to clipboard
              const copyOvBtn = makeOvBtn(
                "\ud83d\udccb",
                "Copy to clipboard",
                "#2a2a4a",
                async () => {
                  const src = api.apiURL(
                    `/view?filename=${item.filename}&type=output&subfolder=visual_review_session`,
                  );
                  try {
                    const response = await fetch(src);
                    const blob = await response.blob();
                    await navigator.clipboard.write([
                      new ClipboardItem({ [blob.type]: blob }),
                    ]);
                    copyOvBtn.textContent = "\u2705";
                    setTimeout(
                      () => (copyOvBtn.textContent = "\ud83d\udccb"),
                      1000,
                    );
                  } catch (e) {
                    alert("Clipboard error");
                  }
                },
              );

              // Remove from library
              const removeOvBtn = makeOvBtn(
                "\u2716",
                "Remove from session library",
                "#4a1a1a",
                async () => {
                  try {
                    await fetch("/visual_save/remove_from_session", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        session_filename: item.filename,
                      }),
                    });
                  } catch (e) {
                    console.error(
                      "[VisualPicker] Remove from session error:",
                      e,
                    );
                  }
                  sessionItems = sessionItems.filter(
                    (x) => x.filename !== item.filename,
                  );
                  sessionSet.delete(item.filename);
                  for (const ci of currentImages) {
                    if (ci.sessionFilename === item.filename)
                      ci.sessionFilename = null;
                  }
                  updateSessionWidget();
                  renderSessionLibrary();
                  renderGallery();
                },
              );

              overlay.append(selOvBtn, copyOvBtn, removeOvBtn);
              cell.appendChild(img);
              cell.appendChild(overlay);

              cell.addEventListener(
                "mouseenter",
                () => (overlay.style.opacity = "1"),
              );
              cell.addEventListener(
                "mouseleave",
                () => (overlay.style.opacity = "0"),
              );

              sessionGrid.appendChild(cell);
            });

            updateSessionHeader();
          };

          // Load session library from server on startup
          loadSessionFromServer = async () => {
            try {
              const resp = await fetch(
                "/visual_save/list_session?node_id=" +
                  encodeURIComponent(node.id),
              );
              const data = await resp.json();
              if (data.items) {
                sessionItems = data.items.map((fn) => ({ filename: fn }));
              }
              renderSessionLibrary();
            } catch (e) {
              console.error("[VisualPicker] Error loading session library:", e);
            }
          };
        } // end if (ENABLE_SESSION_LIBRARY)

        // ========================================================
        // 8. FINAL BUTTON HANDLERS
        // ========================================================

        saveBtn.onclick = async () => {
          if (selectedImgIndex === -1) return;
          const imgData = currentImages[selectedImgIndex];
          // FIX: Use 'node.widgets'
          const rootW = node.widgets.find((w) => w.name === "root_path");
          const folderW = node.widgets.find(
            (w) => w.name === "selected_folder",
          );
          const prefixW = node.widgets.find(
            (w) => w.name === "filename_prefix",
          );
          const charW = node.widgets.find((w) => w.name === "star_char");
          const fmtW = node.widgets.find((w) => w.name === "file_format");

          const root = rootW ? rootW.value : "";
          const sub = folderW ? folderW.value : "";
          const dest =
            root +
            (root.endsWith("\\") || root.endsWith("/") ? "" : "\\") +
            sub;

          saveBtn.innerText = "...";
          try {
            const resp = await fetch("/visual_save/save_graded", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                temp_filename: imgData.filename,
                dest_folder: dest,
                prefix: prefixW ? prefixW.value : "Image_{index}",
                grade: parseInt(gradeSlider.value),
                char: charW ? charW.value : "a",
                ext: fmtW ? fmtW.value.toLowerCase() : "png",
              }),
            });
            const res = await resp.json();

            if (res.success) {
              currentImages[selectedImgIndex].isSaved = true;
              renderGallery();
            } else {
              alert("Error: " + res.error);
            }
          } catch (e) {
            alert("Network Error");
          }
          saveBtn.innerText = "💾 SAVE SELECTED";
        };

        copyBtn.onclick = async () => {
          if (selectedImgIndex === -1) return;
          const imgData = currentImages[selectedImgIndex];
          const src = api.apiURL(
            `/view?filename=${imgData.filename}&type=${imgData.type}&subfolder=${imgData.subfolder}`,
          );
          try {
            const response = await fetch(src);
            const blob = await response.blob();
            await navigator.clipboard.write([
              new ClipboardItem({ [blob.type]: blob }),
            ]);

            const oldText = copyBtn.innerText;
            copyBtn.innerText = "✅";
            setTimeout(() => (copyBtn.innerText = oldText), 1000);
          } catch (e) {
            alert("Clipboard error");
          }
        };

        discardBtn.onclick = async () => {
          if (selectedImgIndex === -1) return;
          if (!confirm("Permanently delete?")) return;
          try {
            const resp = await fetch("/visual_save/delete_temp", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                temp_filename: currentImages[selectedImgIndex].filename,
              }),
            });
            if (await resp.json().then((r) => r.success)) {
              currentImages.splice(selectedImgIndex, 1);
              selectedImgIndex = Math.min(
                selectedImgIndex,
                currentImages.length - 1,
              );
              if (currentImages.length === 0) selectedImgIndex = -1;
              renderGallery();
            }
          } catch (e) {}
        };

        // ========================================================
        // Fix 1: Middle-mouse canvas pan pass-through.
        //
        // Problem 1 — scope: container listeners only fire while the cursor is
        // inside the container div. During a fast drag the cursor drifts onto
        // the canvas element outside the node, breaking the pan.
        // Fix: grab mousemove/mouseup on *window* (capture phase) for the
        // duration of the drag, remove them as soon as the button is released.
        //
        // Problem 2 — event type: modern LiteGraph / ComfyUI frontend uses
        // PointerEvents (pointerdown/pointermove/pointerup) for canvas input,
        // not mouse events. Forwarding only MouseEvents is ignored.
        // Fix: forward both MouseEvent *and* PointerEvent to the canvas.
        // ========================================================
        let _mmPanActive = false;

        const _fwdToCanvas = (type, e, buttons) => {
          const _cv = app.canvas.canvas;
          if (!_cv) return;
          const init = {
            button: 1,
            buttons: buttons,
            clientX: e.clientX,
            clientY: e.clientY,
            movementX: e.movementX ?? 0,
            movementY: e.movementY ?? 0,
            bubbles: true,
            cancelable: true,
            view: window,
          };
          _cv.dispatchEvent(new MouseEvent(type, init));
          // Also forward as PointerEvent so LiteGraph's pointer handlers fire
          try {
            _cv.dispatchEvent(
              new PointerEvent(type.replace("mouse", "pointer"), {
                ...init,
                pointerId: 1,
                pointerType: "mouse",
                isPrimary: true,
              }),
            );
          } catch (_) {
            /* PointerEvent not available — ignore */
          }
        };

        const _onWindowMove = (e) => {
          if (!_mmPanActive) return;
          _fwdToCanvas("mousemove", e, 4);
        };
        const _onWindowUp = (e) => {
          if (e.button !== 1) return;
          _mmPanActive = false;
          _fwdToCanvas("mouseup", e, 0);
          window.removeEventListener("mousemove", _onWindowMove, true);
          window.removeEventListener("mouseup", _onWindowUp, true);
        };

        // Intercept middle-mousedown on the container in capture phase so it
        // fires before any child element (scroll areas, buttons, overlays).
        container.addEventListener(
          "mousedown",
          (e) => {
            if (e.button !== 1) return;
            _mmPanActive = true;
            _fwdToCanvas("mousedown", e, 4);
            e.preventDefault();
            e.stopPropagation();
            // Grab future moves/releases at window level so pan keeps working
            // even when the cursor exits the container during the drag.
            window.addEventListener("mousemove", _onWindowMove, true);
            window.addEventListener("mouseup", _onWindowUp, true);
          },
          true, // capture phase — fires before children
        );

        // ========================================================
        // Fix 1b: Left-button drag on empty container area pans the canvas.
        //
        // Forwarding as button=1 (middle mouse) is intentional: LiteGraph
        // unconditionally pans on middle-mouse regardless of what's under the
        // cursor. Forwarding as button=0 at node coordinates would cause
        // LiteGraph to try moving the node instead of panning.
        //
        // We only intercept when the drag starts on a non-interactive element
        // (i.e. the container background / structural divs, not buttons,
        // inputs, images, gallery cells, etc.).
        //
        // A 4-pixel movement threshold prevents treating ordinary clicks on
        // background areas as pan intents.
        // ========================================================
        const _lbIsInteractive = (el) =>
          !!el.closest(
            'button, input, select, textarea, img, a, label, [role="button"], [tabindex]',
          );

        let _lbPanActive = false;
        let _lbPendingDown = null; // snapshot of the mousedown event

        const _lbOnWindowMove = (e) => {
          if (_lbPendingDown) {
            // Activate once the cursor moves ≥ 4px — distinguishes drag from click
            const dx = e.clientX - _lbPendingDown.clientX;
            const dy = e.clientY - _lbPendingDown.clientY;
            if (Math.abs(dx) >= 4 || Math.abs(dy) >= 4) {
              _lbPanActive = true;
              // Forward synthetic middle-mousedown at where the drag started
              _fwdToCanvas("mousedown", _lbPendingDown, 4);
              _lbPendingDown = null;
            }
          }
          if (_lbPanActive) _fwdToCanvas("mousemove", e, 4);
        };
        const _lbOnWindowUp = (e) => {
          if (e.button !== 0) return;
          if (_lbPanActive) _fwdToCanvas("mouseup", e, 0);
          _lbPanActive = false;
          _lbPendingDown = null;
          window.removeEventListener("mousemove", _lbOnWindowMove, true);
          window.removeEventListener("mouseup", _lbOnWindowUp, true);
        };

        container.addEventListener(
          "mousedown",
          (e) => {
            if (e.button !== 0) return;
            if (_lbIsInteractive(e.target)) return;
            _lbPendingDown = e;
            // Grab future events at window level immediately
            window.addEventListener("mousemove", _lbOnWindowMove, true);
            window.addEventListener("mouseup", _lbOnWindowUp, true);
            // Note: no stopPropagation/preventDefault here — normal click still works
          },
          true, // capture phase
        );

        // ========================================================
        // Fix 2: Forward wheel events to the ComfyUI canvas for zoom.
        // The container div intercepts wheel events for scrolling,
        // preventing LiteGraph from receiving them for canvas zoom.
        // Fix: always dispatch a synthetic WheelEvent directly to the
        // canvas element, then stopPropagation so the bubble path
        // doesn't also reach the canvas (which would double-zoom).
        // We do NOT preventDefault so gallery scrolling still works.
        // ========================================================
        container.addEventListener(
          "wheel",
          (e) => {
            // If the folder tree is expanded AND the wheel is inside it,
            // let the browser scroll the list normally — do not forward to canvas.
            // When the tree is collapsed (display:none), allow zoom to pass through.
            if (
              treeScrollArea &&
              treeScrollArea.style.display !== "none" &&
              treeScrollArea.contains(e.target)
            )
              return;

            const _cv = app.canvas.canvas;
            if (_cv) {
              _cv.dispatchEvent(
                new WheelEvent("wheel", {
                  deltaX: e.deltaX,
                  deltaY: e.deltaY,
                  deltaZ: e.deltaZ,
                  deltaMode: e.deltaMode,
                  clientX: e.clientX,
                  clientY: e.clientY,
                  ctrlKey: e.ctrlKey,
                  altKey: e.altKey,
                  shiftKey: e.shiftKey,
                  metaKey: e.metaKey,
                  bubbles: true,
                  cancelable: true,
                  view: window,
                }),
              );
            }
            e.stopPropagation(); // prevent canvas from ALSO receiving via bubble (double-zoom)
            // Note: no preventDefault() — still allows container to scroll if applicable
          },
          { passive: true },
        );

        node.addDOMWidget("review_station", "review", container, {
          serialize: false,
        });

        // Manually add output_indices as a hidden-but-serialized widget.
        // Since we deleted it from nodeData above, ComfyUI never auto-created it.
        // We add it here so it IS in node.widgets and WILL be serialized to the
        // workflow JSON and passed to Python's run() as the optional param.
        const _oidx = node.addWidget("text", "output_indices", "", () => {});
        _oidx.hidden = true;
        _oidx.serialize = true;
        _oidx.computeSize = () => [0, -4];

        // Also add session_filenames as a hidden-but-serialized widget.
        if (ENABLE_SESSION_LIBRARY) {
          const _sfn = node.addWidget(
            "text",
            "session_filenames",
            "",
            () => {},
          );
          _sfn.hidden = true;
          _sfn.serialize = true;
          _sfn.computeSize = () => [0, -4];
        }

        // Permanently hide all other native backing widgets.
        // Use BOTH w.hidden and w.type because LiteGraph checks w.hidden for
        // draw suppression and w.type for size computation.
        if (node.widgets) {
          node.widgets.forEach((w) => {
            if (w.element) return; // skip our DOM widget
            if (w.name === "output_indices") return; // already handled above
            if (w.name === "session_filenames") return; // already handled above
            if (w._vsAlwaysHidden) return; // already done
            w._vsAlwaysHidden = true;
            w.hidden = true;
            w.type = "hidden";
            w.computeSize = () => [0, -4];
          });
        }
        // Set an explicit size — never use computeSize() after hiding all widgets
        // because it will compute a near-zero height with nothing to measure.
        node.setSize([420, 950]);
        node.setDirtyCanvas(true, true);

        setTimeout(refreshRootTree, 500);
        if (ENABLE_SESSION_LIBRARY) setTimeout(loadSessionFromServer, 600);
      };
    }
  },
});
