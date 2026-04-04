import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

// ========================================================
// 1. POPUP BROWSER (The "Browse Root" Window)
// ========================================================
function createFolderPicker(initialPath, onSelect) {
    // 1. Create Overlay
    const overlay = document.createElement("div");
    Object.assign(overlay.style, {
        position: "fixed", top: "0", left: "0", width: "100%", height: "100%",
        backgroundColor: "rgba(0,0,0,0.8)", zIndex: "10000", 
        display: "flex", justifyContent: "center", alignItems: "center"
    });

    // 2. Create Modal
    const modal = document.createElement("div");
    Object.assign(modal.style, {
        width: "600px", height: "500px", backgroundColor: "#222", border: "1px solid #444", 
        display: "flex", flexDirection: "column", padding: "10px", color: "#ddd", borderRadius: "8px"
    });

    // 3. Header
    const header = document.createElement("div");
    header.style.display = "flex"; 
    header.style.marginBottom = "10px";
    
    const pathInput = document.createElement("input");
    Object.assign(pathInput.style, { 
        flex: "1", padding: "5px", backgroundColor: "#333", border: "1px solid #555", 
        color: "#fff", fontFamily: "monospace" 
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
        flex: "1", overflowY: "auto", border: "1px solid #333", marginBottom: "10px", 
        padding: "5px", backgroundColor: "#111" 
    });

    // 5. Footer
    const footer = document.createElement("div");
    footer.style.display = "flex"; 
    footer.style.justifyContent = "flex-end";
    
    const selectBtn = document.createElement("button");
    selectBtn.innerText = "✅ Set as ROOT";
    Object.assign(selectBtn.style, { 
        backgroundColor: "#2a2a6a", color: "white", padding: "8px 15px", 
        cursor: "pointer", border: "none", borderRadius: "4px" 
    });
    
    const cancelBtn = document.createElement("button");
    cancelBtn.innerText = "Cancel";
    Object.assign(cancelBtn.style, { 
        marginLeft: "10px", padding: "8px 15px", cursor: "pointer", 
        backgroundColor: "#444", color: "white", border: "none", borderRadius: "4px" 
    });
    
    footer.append(selectBtn, cancelBtn);
    modal.append(header, listContainer, footer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    // 6. Navigation Logic
    let currentPath = initialPath && initialPath.length > 2 ? initialPath : "ROOT";

    async function loadDir(path) {
        try {
            const resp = await fetch("/visual_save/list_dirs", { 
                method: "POST", 
                body: JSON.stringify({ path: path }) 
            });
            const data = await resp.json();
            
            if (data.error) { 
                listContainer.innerHTML = `<div style="color:red; padding:10px">Error: ${data.error}</div>`; 
                return; 
            }
            
            currentPath = path;
            pathInput.value = data.is_root ? "ROOT" : data.current_path;
            listContainer.innerHTML = "";
            
            data.dirs.forEach(dir => {
                const el = document.createElement("div");
                el.innerText = "📁 " + dir;
                el.style.padding = "6px"; 
                el.style.cursor = "pointer"; 
                el.style.borderBottom = "1px solid #222";
                
                el.onmouseover = () => el.style.backgroundColor = "#333";
                el.onmouseout = () => el.style.backgroundColor = "transparent";
                
                el.onclick = () => {
                    let nextPath = data.is_root ? dir : (currentPath + "\\" + dir).replace("\\\\", "\\");
                    if(data.is_root && dir.includes(":")) nextPath = dir;
                    loadDir(nextPath);
                };
                listContainer.appendChild(el);
            });
        } catch (e) { 
            listContainer.innerText = "Connection Error"; 
        }
    }

    upBtn.onclick = () => {
        if(currentPath === "ROOT") return;
        const parts = currentPath.split("\\"); 
        parts.pop();
        let parent = parts.join("\\");
        if(parent.length === 2 && parent.endsWith(":")) parent += "\\";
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
    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (nodeData.name === "VisualSaveNode") {

            const onNodeCreated = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function () {
                if (onNodeCreated) onNodeCreated.apply(this, arguments);
                
                this.setSize([420, 950]);

                // ------------------------------------------------
                // A. WIDGET: Root Picker
                // ------------------------------------------------
                this.addWidget("button", "📁 Browse Root Folder...", null, () => {
                    const w = this.widgets.find(w => w.name === "root_path");
                    createFolderPicker(w ? w.value : "C:\\", (path) => {
                        if(w) { 
                            w.value = path; 
                            refreshRootTree(); 
                        }
                    });
                });

                // ------------------------------------------------
                // B. DOM CONTAINER
                // ------------------------------------------------
                const container = document.createElement("div");
                Object.assign(container.style, { 
                    width: "100%", height: "100%", backgroundColor: "#000", 
                    display: "flex", flexDirection: "column", padding: "6px", 
                    color: "#bbb", fontFamily: "sans-serif", boxSizing: "border-box",
					pointerEvents: "none"
                });

                // ------------------------------------------------
                // C. GALLERY HEADER
                // ------------------------------------------------
                const galleryOpts = document.createElement("div");
                Object.assign(galleryOpts.style, { 
                    display: "flex", justifyContent: "space-between", 
                    marginBottom: "5px", alignItems: "center",
					pointerEvents: "auto"
                });
                
                galleryOpts.innerHTML = "<b>Review Gallery:</b>";
                
                const viewToggle = document.createElement("button");
                viewToggle.innerText = "Switch to Slide View"; 
                viewToggle.style.fontSize = "10px"; 
                viewToggle.style.cursor = "pointer";
                
                galleryOpts.appendChild(viewToggle);
                container.appendChild(galleryOpts);

                // ------------------------------------------------
                // D. GALLERY VIEWPORT
                // ------------------------------------------------
                const gallery = document.createElement("div");
                Object.assign(gallery.style, { 
                    flex: "1", 
                    minHeight: "200px", 
                    border: "1px solid #444", 
                    marginBottom: "8px", 
                    backgroundColor: "#111",
                    position: "relative",
                    overflow: "hidden",
					pointerEvents: "auto"
                });
                container.appendChild(gallery);

                // ------------------------------------------------
                // E. CONTROLS AREA
                // ------------------------------------------------
                const controls = document.createElement("div");
                Object.assign(controls.style, { 
                    border: "1px solid #444", padding: "8px", marginBottom: "8px", 
                    backgroundColor: "#151515", opacity: "0.5", 
                    pointerEvents: "none", borderRadius: "4px" 
                });

				const helpContainer = document.createElement("div");
                Object.assign(helpContainer.style, { 
                    marginBottom: "8px", borderBottom: "1px solid #333", paddingBottom: "5px",
					pointerEvents: "auto"					
                });

                // 1. The Toggle Header
                const helpHeader = document.createElement("div");
                Object.assign(helpHeader.style, {
                    cursor: "pointer", fontSize: "11px", color: "#888", fontWeight: "bold", userSelect: "none"
                });
                helpHeader.innerHTML = "▶ Filename Format Help"; // Default: Collapsed

                // 2. The Content Body
                const helpBody = document.createElement("div");
                Object.assign(helpBody.style, {
                    display: "none", // Default: Hidden
                    marginTop: "5px", fontSize: "10px", color: "#777", lineHeight: "1.3"
                });
				
                helpBody.innerHTML = `
                    <b>Tags:</b><br>
                    • <b>{index}</b> (required) - Auto number<br>
                    • <b>{star_chars}</b> - Ex: "aaa"<br>
                    • <b>{star_number}</b> - Ex: "3"<br>
                    <i>Template Ex: "Ship_{star_chars}-{index}"</i>
                `;

                // 3. Toggle Logic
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
                controls.appendChild(helpContainer);

                // Row 1: Grade Slider
                const gradeRow = document.createElement("div");
                gradeRow.style.display = "flex"; 
                gradeRow.style.alignItems = "center"; 
                gradeRow.style.marginBottom = "8px";
                
                const gradeLabel = document.createElement("span");
                gradeLabel.innerText = "Grade: 1"; 
                gradeLabel.style.width = "70px"; 
                gradeLabel.style.fontWeight = "bold";
                
                const gradeSlider = document.createElement("input");
                gradeSlider.type = "range"; 
                gradeSlider.min = "1"; gradeSlider.max = "10"; gradeSlider.value = "1"; 
                gradeSlider.style.flex = "1"; 
                gradeSlider.style.cursor = "pointer";
                
                gradeSlider.oninput = () => gradeLabel.innerText = "Grade: " + gradeSlider.value;
                gradeRow.append(gradeLabel, gradeSlider);

                // Row 2: Buttons
                const btnRow = document.createElement("div");
                btnRow.style.display = "flex"; 
                btnRow.style.gap = "5px";
                
                const saveBtn = document.createElement("button");
                saveBtn.innerText = "💾 SAVE SELECTED";
                Object.assign(saveBtn.style, { 
                    flex: "2", backgroundColor: "#2a6a2a", color: "white", 
                    border: "none", padding: "10px", cursor: "pointer", 
                    fontWeight: "bold", borderRadius: "4px" 
                });
                
				const copyBtn = document.createElement("button");
                copyBtn.innerText = "📋";
                copyBtn.title = "Copy to Clipboard";
                Object.assign(copyBtn.style, { 
                    flex: "0.5", backgroundColor: "#2a4a6a", color: "white", 
                    border: "none", padding: "10px", cursor: "pointer", 
                    fontWeight: "bold", borderRadius: "4px" 
                });

                copyBtn.onclick = async () => {
                    if (selectedImgIndex === -1) return;
                    const imgData = currentImages[selectedImgIndex];
                    // Construct URL
                    const src = api.apiURL(`/view?filename=${imgData.filename}&type=${imgData.type}&subfolder=${imgData.subfolder}`);
                    
                    try {
                        // Fetch blob and write to clipboard
                        const response = await fetch(src);
                        const blob = await response.blob();
                        await navigator.clipboard.write([new ClipboardItem({[blob.type]: blob})]);
                        
                        // Visual Feedback
                        const oldText = copyBtn.innerText;
                        copyBtn.innerText = "✅";
                        setTimeout(() => copyBtn.innerText = oldText, 1000);
                    } catch(e) {
                        alert("Clipboard error: " + e);
                    }
                };
				
                const discardBtn = document.createElement("button");
                discardBtn.innerText = "🗑️";
                discardBtn.title = "Discard Image";
                Object.assign(discardBtn.style, { 
                    flex: "0.5", backgroundColor: "#6a2a2a", color: "white", 
                    border: "none", padding: "10px", cursor: "pointer", 
                    fontWeight: "bold", borderRadius: "4px" 
                });
                
                btnRow.append(saveBtn, copyBtn, discardBtn);
                controls.append(gradeRow, btnRow);
                container.appendChild(controls);

                // ------------------------------------------------
                // F. TREE VIEW (Destination)
                // ------------------------------------------------
                const treeContainer = document.createElement("div");
				// Change: Added transition for smooth sliding
				Object.assign(treeContainer.style, { 
					height: "200px", transition: "height 0.3s", borderTop: "1px solid #444", 
					overflowY: "hidden", // Changed to hidden so scrollbar doesn't show when collapsed
					backgroundColor: "#050505", fontSize: "12px", fontFamily: "monospace", 
					padding: "4px", display: "flex", flexDirection: "column",
					pointerEvents: "auto"
				});

				const treeToolbar = document.createElement("div");
				Object.assign(treeToolbar.style, { 
					display: "flex", justifyContent: "space-between", marginBottom: "5px", 
					paddingBottom: "5px", borderBottom: "1px solid #333", alignItems: "center" 
				});

				const toggleBtn = document.createElement("span");
				toggleBtn.innerText = "▼";
				toggleBtn.style.cursor = "pointer";
				toggleBtn.style.marginRight = "8px";
				toggleBtn.style.color = "#888";
				toggleBtn.onclick = () => {
					if (treeContainer.style.height === "200px") {
						treeContainer.style.height = "30px"; // Collapse
						toggleBtn.innerText = "▶";
						rootUL.style.display = "none"; // Hide list to clean up UI
					} else {
						treeContainer.style.height = "200px"; // Expand
						toggleBtn.innerText = "▼";
						setTimeout(() => rootUL.style.display = "block", 100); // Show list
					}
				};
                
                const label = document.createElement("span"); 
				label.innerText = "Dest:"; 
				label.style.color = "#888";

				// Group the Toggle + Label together
				const leftGroup = document.createElement("div");
				leftGroup.append(toggleBtn, label);

				const btnGroup = document.createElement("div"); 
				btnGroup.style.display = "flex"; 
				btnGroup.style.gap = "4px";
                
                const newRootBtn = document.createElement("button"); 
                newRootBtn.innerText = "+"; 
                newRootBtn.title = "New folder in ROOT"; 
                newRootBtn.style.cursor = "pointer"; 
                newRootBtn.style.padding = "2px 6px";
                
                const newSubBtn = document.createElement("button"); 
                newSubBtn.innerText = "+In"; 
                newSubBtn.title = "New folder INSIDE selected"; 
                newSubBtn.style.cursor = "pointer"; 
                newSubBtn.style.padding = "2px 6px";
                
                const openExpBtn = document.createElement("button"); 
                openExpBtn.innerText = "↗️"; 
                openExpBtn.title = "Open in Windows Explorer"; 
                openExpBtn.style.cursor = "pointer"; 
                openExpBtn.style.padding = "2px 6px"; 
                openExpBtn.style.backgroundColor = "#446"; 
                openExpBtn.style.color = "white"; 
                openExpBtn.style.border = "none";
                
                btnGroup.append(newRootBtn, newSubBtn, openExpBtn); 
                treeToolbar.append(leftGroup, btnGroup);
                treeContainer.appendChild(treeToolbar);

                // Root List
                const rootUL = document.createElement("ul"); 
                rootUL.style.padding = "0"; 
                rootUL.style.margin = "0"; 
                rootUL.style.listStyle = "none";
                
                treeContainer.appendChild(rootUL);
                container.appendChild(treeContainer);
                
                this.addDOMWidget("review_station", "review", container, { serialize: false });

                // ========================================================
                // 3. STATE & LOGIC
                // ========================================================
                let currentImages = []; 
                let selectedImgIndex = -1; 
                let isGridView = true;
                let activeFolderElement = null;

                // --- HELPER: GET WIDGET VALUES ---
                const getRoot = () => { 
                    const w = this.widgets.find(w => w.name === "root_path"); 
                    return w ? w.value : "C:\\"; 
                };
                const getSelectedSub = () => { 
                    const w = this.widgets.find(w => w.name === "selected_folder"); 
                    return w ? w.value : ""; 
                };
                const setFolder = (val) => { 
                    const w = this.widgets.find(w => w.name === "selected_folder"); 
                    if(w) { 
                        w.value = val; 
                        if(w.callback) w.callback(val); 
                    }
                };

                // --- RECURSIVE TREE RENDERER ---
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
                        // 1. Highlight
                        if (activeFolderElement) activeFolderElement.style.backgroundColor = "transparent";
                        activeFolderElement = row; 
                        row.style.backgroundColor = "#2a4a80";
                        setFolder(relPath);

                        // 2. Expand/Collapse
                        if (childUL.style.display === "none") {
                            childUL.style.display = "block"; 
                            expander.innerText = "▼";
                            
                            // Load children if not already loaded
                            if (childUL.children.length === 0) {
                                childUL.innerHTML = "<small style='color:#666'>Loading...</small>";
                                try {
                                    const resp = await fetch("/visual_save/list_dirs", { 
                                        method: "POST", 
                                        body: JSON.stringify({ path: fullPath }) 
                                    });
                                    const data = await resp.json(); 
                                    childUL.innerHTML = "";
                                    
                                    if(data.dirs && data.dirs.length > 0) {
                                        data.dirs.forEach(subDir => { 
                                            childUL.appendChild(createFolderItem(
                                                subDir, 
                                                relPath ? (relPath + "\\" + subDir) : subDir, 
                                                fullPath + "\\" + subDir
                                            )); 
                                        });
                                    } else { 
                                        childUL.innerHTML = "<small style='color:#444; margin-left:15px'>(empty)</small>"; 
                                    }
                                } catch(e) { 
                                    childUL.innerText = "Error"; 
                                }
                            }
                        } else { 
                            childUL.style.display = "none"; 
                            expander.innerText = "▶"; 
                        }
                    };
                    return li;
                }

                // --- ROOT TREE REFRESH ---
                const refreshRootTree = async () => {
                    const root = getRoot(); 
                    rootUL.innerHTML = "Loading Root...";
                    try {
                        const resp = await fetch("/visual_save/list_dirs", { 
                            method: "POST", 
                            body: JSON.stringify({ path: root }) 
                        });
                        const data = await resp.json(); 
                        rootUL.innerHTML = "";
                        
                        // Root Item
                        const rootLi = document.createElement("li"); 
                        const rootRow = document.createElement("div");
                        rootRow.innerHTML = "📂 <b>. (Root Folder)</b>"; 
                        rootRow.style.cursor = "pointer"; 
                        rootRow.style.padding = "2px";
                        
                        rootRow.onclick = () => { 
                            if (activeFolderElement) activeFolderElement.style.backgroundColor = "transparent"; 
                            activeFolderElement = rootRow; 
                            rootRow.style.backgroundColor = "#2a4a80"; 
                            setFolder(""); 
                        };
                        
                        rootLi.appendChild(rootRow); 
                        rootUL.appendChild(rootLi);

                        if(data.dirs) { 
                            data.dirs.forEach(dir => { 
                                rootUL.appendChild(createFolderItem(
                                    dir, 
                                    dir, 
                                    root + (root.endsWith("\\") ? "" : "\\") + dir
                                )); 
                            }); 
                        }
                    } catch(e) { 
                        rootUL.innerText = "Error loading root"; 
                    }
                };

                // --- RENDER GALLERY ---
                function renderGallery() {
                    gallery.innerHTML = "";
                    
                    if(currentImages.length === 0) {
                        controls.style.opacity = "0.5"; 
                        controls.style.pointerEvents = "none";
                        gallery.innerHTML = "<div style='display:flex; justify-content:center; align-items:center; height:100%; color:#555'>Waiting for images...<br>(Run Queue)</div>";
                        return;
                    }

                    if(selectedImgIndex !== -1) {
                         controls.style.opacity = "1.0"; 
                         controls.style.pointerEvents = "auto";
                    }

                    // *** MODE 1: GRID VIEW ***
                    if (isGridView) {
                        viewToggle.innerText = "Switch to Slide View";
                        gallery.style.display = "grid";
                        gallery.style.gridTemplateColumns = "repeat(auto-fill, minmax(120px, 1fr))"; 
                        gallery.style.gridAutoRows = "min-content"; 
                        gallery.style.gap = "4px";
                        gallery.style.overflowY = "auto"; 
                        gallery.style.padding = "4px";
                        gallery.style.alignContent = "start";
                        gallery.style.backgroundColor = "#111";

                        currentImages.forEach((imgData, idx) => {
                            const img = document.createElement("img");
                            img.src = api.apiURL(`/view?filename=${imgData.filename}&type=${imgData.type}&subfolder=${imgData.subfolder}`);
                            Object.assign(img.style, {
                                width: "100%", height: "auto", cursor: "pointer", 
                                border: "3px solid transparent", display: "block"
                            });
                            
                            if (idx === selectedImgIndex) img.style.borderColor = "cyan";
                            if (imgData.isSaved) { 
                                img.style.borderColor = "#00ff00"; 
                                img.style.filter = "brightness(0.7)"; 
                            }

                            img.onclick = () => { 
                                selectedImgIndex = idx; 
                                renderGallery(); 
                            };
                            gallery.appendChild(img);
                        });

                    // *** MODE 2: SLIDESHOW VIEW ***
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
                        img.src = api.apiURL(`/view?filename=${imgData.filename}&type=${imgData.type}&subfolder=${imgData.subfolder}`);
                        
                        Object.assign(img.style, {
                            maxWidth: "100%", maxHeight: "100%", objectFit: "contain",
                            border: imgData.isSaved ? "4px solid #00ff00" : "none"
                        });
                        gallery.appendChild(img);

                        // MODIFIED: ROTATING PREV BUTTON
                        const prevBtn = document.createElement("button");
                        prevBtn.innerText = "❮";
                        Object.assign(prevBtn.style, {
                            position: "absolute", left: "5px", top: "50%", transform: "translateY(-50%)",
                            backgroundColor: "rgba(0,0,0,0.5)", color: "white", border: "none", 
                            fontSize: "24px", cursor: "pointer", padding: "10px"
                        });
                        
                        prevBtn.onclick = () => {
                            // Infinite Rotation Logic: (Index - 1 + Length) % Length
                            selectedImgIndex = (selectedImgIndex - 1 + currentImages.length) % currentImages.length;
                            renderGallery();
                        };
                        
                        // MODIFIED: ROTATING NEXT BUTTON
                        const nextBtn = document.createElement("button");
                        nextBtn.innerText = "❯";
                        Object.assign(nextBtn.style, {
                            position: "absolute", right: "5px", top: "50%", transform: "translateY(-50%)",
                            backgroundColor: "rgba(0,0,0,0.5)", color: "white", border: "none", 
                            fontSize: "24px", cursor: "pointer", padding: "10px"
                        });
                        
                        nextBtn.onclick = () => {
                            // Infinite Rotation Logic: (Index + 1) % Length
                            selectedImgIndex = (selectedImgIndex + 1) % currentImages.length;
                            renderGallery();
                        };

                        // Counter
                        const counter = document.createElement("div");
                        counter.innerText = `${selectedImgIndex + 1} / ${currentImages.length}`;
                        Object.assign(counter.style, {
                            position: "absolute", bottom: "5px", left: "50%", transform: "translateX(-50%)",
                            color: "white", backgroundColor: "rgba(0,0,0,0.5)", padding: "2px 8px", 
                            borderRadius: "4px", fontSize: "10px"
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

                viewToggle.onclick = () => { 
                    isGridView = !isGridView; 
                    if (!isGridView && selectedImgIndex === -1 && currentImages.length > 0) selectedImgIndex = 0;
                    renderGallery(); 
                };

                // --- NEW: RESET INDEX ON EXECUTION ---
                const onExecuted = this.onExecuted;
                this.onExecuted = function(message) {
                    if (onExecuted) onExecuted.apply(this, arguments);
                    if (message && message.custom_gallery) { 
                        currentImages = message.custom_gallery; 
                        
                        // FIX: Always reset to the first image when new images arrive
                        selectedImgIndex = 0; 
                        
                        renderGallery(); 
                    }
                };

                // --- BUTTON HANDLERS ---
                saveBtn.onclick = async () => {
                    if (selectedImgIndex === -1) return;
                    
                    const imgData = currentImages[selectedImgIndex];
                    const rootW = this.widgets.find(w => w.name === "root_path");
                    const folderW = this.widgets.find(w => w.name === "selected_folder");
                    const prefixW = this.widgets.find(w => w.name === "filename_prefix");
                    const charW = this.widgets.find(w => w.name === "star_char");
                    const fmtW = this.widgets.find(w => w.name === "file_format");

                    const root = rootW ? rootW.value : "";
                    const sub = folderW ? folderW.value : "";
                    const dest = root + (root.endsWith("\\") || root.endsWith("/") ? "" : "\\") + sub;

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
                                ext: fmtW ? fmtW.value.toLowerCase() : "png"
                            })
                        });
                        const res = await resp.json();
                        
                        if(res.success) {
                            currentImages[selectedImgIndex].isSaved = true;
                            renderGallery();
                        } else {
                            alert("Error: " + res.error);
                        }
                    } catch(e) { alert("Network Error"); }
                    saveBtn.innerText = "💾 SAVE SELECTED";
                };

                discardBtn.onclick = async () => {
                    if (selectedImgIndex === -1) return;
                    if(!confirm("Permanently delete this temp image?")) return;

                    const imgData = currentImages[selectedImgIndex];
                    try {
                        const resp = await fetch("/visual_save/delete_temp", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ temp_filename: imgData.filename })
                        });
                        const res = await resp.json();
                        
                        if(res.success) {
                            currentImages.splice(selectedImgIndex, 1);
                            // Adjust index safely
                            selectedImgIndex = Math.min(selectedImgIndex, currentImages.length - 1);
                            if(currentImages.length === 0) selectedImgIndex = -1;
                            
                            renderGallery();
                        } else {
                            alert("Error: " + res.error);
                        }
                    } catch(e) { alert("Delete failed"); }
                };

                // Toolbar Actions
                newRootBtn.onclick = async () => {
                    const name = prompt("New Folder Name (in Root):");
                    if(name) { 
                        await fetch("/visual_save/create_dir", { 
                            method: "POST", 
                            body: JSON.stringify({ path: getRoot(), name: name }) 
                        }); 
                        refreshRootTree(); 
                    }
                };

                newSubBtn.onclick = async () => {
                    const sub = getSelectedSub();
                    if(!sub) return alert("Select a parent folder first!");
                    
                    const name = prompt(`New Folder Name (Inside ${sub}):`);
                    if(!name) return;

                    const root = getRoot();
                    const parentPath = root + (root.endsWith("\\") ? "" : "\\") + sub;
                    
                    await fetch("/visual_save/create_dir", { 
                        method: "POST", 
                        body: JSON.stringify({ path: parentPath, name: name }) 
                    }); 
                    
                    refreshRootTree(); 
                    alert("Folder created! Tree refreshed.");
                };

                openExpBtn.onclick = async () => {
                    const root = getRoot();
                    const root = getRoot();
                    const sub = getSelectedSub();
                    const target = sub ? (root + (root.endsWith("\\") ? "" : "\\") + sub) : root;
                    
                    await fetch("/visual_save/open_explorer", { 
                        method: "POST", 
                        body: JSON.stringify({ path: target }) 
                    }); 
                };

                // Initial Load
                setTimeout(refreshRootTree, 500);
            };
        }
    }
});