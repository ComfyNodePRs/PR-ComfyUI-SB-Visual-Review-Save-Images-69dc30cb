import server
from aiohttp import web
import os
import shutil
import glob
import folder_paths
import subprocess
import sys # Added sys for platform check

# --- API ROUTES ---

@server.PromptServer.instance.routes.post("/visual_save/list_dirs")
async def list_dirs(request):
    data = await request.json()
    current_path = data.get("path", ".")
    
    if not current_path or current_path == "ROOT":
        drives = [f"{d}:\\" for d in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" if os.path.exists(f"{d}:")]
        return web.json_response({"dirs": drives, "is_root": True})

    if not os.path.exists(current_path):
        return web.json_response({"error": "Path not found"})

    try:
        items = os.scandir(current_path)
        dirs = [item.name for item in items if item.is_dir()]
        return web.json_response({"dirs": sorted(dirs), "current_path": current_path, "is_root": False})
    except Exception as e:
        return web.json_response({"error": str(e)})

@server.PromptServer.instance.routes.post("/visual_save/create_dir")
async def create_dir(request):
    data = await request.json()
    base_path = data.get("path")
    new_name = data.get("name")
    
    try:
        new_path = os.path.join(base_path, new_name)
        os.makedirs(new_path, exist_ok=True)
        return web.json_response({"success": True, "new_path": new_path})
    except Exception as e:
        return web.json_response({"error": str(e)})

@server.PromptServer.instance.routes.post("/visual_save/save_graded")
async def save_graded(request):
    data = await request.json()
    
    # 1. Setup Paths (THE FIX IS HERE)
    # Use output directory + our specific subfolder
    output_dir = folder_paths.get_output_directory()
    temp_subfolder = "visual_review_temp"
    temp_filename = data.get("temp_filename")
    
    src_path = os.path.join(output_dir, temp_subfolder, temp_filename)
    
    if not os.path.exists(src_path):
        # Fallback debug: print where we looked
        print(f"[VisualSave] Error: Could not find {src_path}")
        return web.json_response({"success": False, "error": f"Source image not found at {src_path}"})

    dest_folder = data.get("dest_folder")
    if not os.path.exists(dest_folder):
        return web.json_response({"success": False, "error": "Destination folder does not exist"})

    # 2. Get Data
    template = data.get("prefix", "Image_{index}") 
    grade = int(data.get("grade", 1))
    char = data.get("char", "a")
    ext = data.get("ext", "png")

    # 3. Process Tags
    filename_base = template.replace("{star_chars}", char * grade)
    filename_base = filename_base.replace("{star_number}", str(grade))

    # 4. Index Logic & Safety
    if "{index}" not in filename_base:
        filename_base += "_{index}"

    # 5. Find the next Index
    parts = filename_base.split("{index}")
    prefix_part = parts[0]
    suffix_part = parts[1] if len(parts) > 1 else ""

    search_pattern = os.path.join(dest_folder, f"{prefix_part}*{suffix_part}.{ext}")
    existing_files = glob.glob(search_pattern)
    
    max_index = 0
    
    for f in existing_files:
        try:
            basename = os.path.basename(f)
            name_no_ext = os.path.splitext(basename)[0]
            
            if name_no_ext.startswith(prefix_part) and name_no_ext.endswith(suffix_part):
                remainder = name_no_ext[len(prefix_part):]
                if suffix_part:
                    remainder = remainder[:-len(suffix_part)]
                
                if remainder.isdigit():
                    idx = int(remainder)
                    if idx > max_index: max_index = idx
        except:
            continue
            
    next_index = max_index + 1
    
    # 6. Finalize Name
    final_name_base = filename_base.replace("{index}", str(next_index).zfill(4)) # Added padding for nicer sorting
    final_filename = f"{final_name_base}.{ext}"
    final_path = os.path.join(dest_folder, final_filename)
    
    # 7. Save
    try:
        shutil.copy(src_path, final_path)
        return web.json_response({"success": True, "filename": final_filename})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)})

@server.PromptServer.instance.routes.post("/visual_save/delete_temp")
async def delete_temp(request):
    data = await request.json()
    
    # FIX: Point to correct output subfolder
    output_dir = folder_paths.get_output_directory()
    temp_subfolder = "visual_review_temp"
    temp_filename = data.get("temp_filename")
    
    target_path = os.path.join(output_dir, temp_subfolder, temp_filename)
    
    try:
        if os.path.exists(target_path):
            os.remove(target_path)
            return web.json_response({"success": True})
        else:
            return web.json_response({"success": False, "error": "File already gone"})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)})

@server.PromptServer.instance.routes.post("/visual_save/open_explorer")
async def open_explorer(request):
    data = await request.json()
    path = data.get("path")
    
    if not os.path.exists(path):
        return web.json_response({"success": False, "error": "Path does not exist"})

    try:
        if os.name == 'nt':
            os.startfile(path)
        elif sys.platform == 'darwin':
            subprocess.Popen(['open', path])
        else:
            subprocess.Popen(['xdg-open', path])
            
        return web.json_response({"success": True})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)})

# ─── Session Library routes ───────────────────────────────────────────────────
_SESSION_SUBFOLDER = "visual_review_session"

@server.PromptServer.instance.routes.post("/visual_save/pin_to_session")
async def pin_to_session(request):
    data = await request.json()
    temp_filename = data.get("temp_filename", "")
    node_id = str(data.get("node_id", "0"))
    # Sanitise: only allow alphanumeric/dash/underscore in node_id
    if not node_id.replace("-", "").replace("_", "").isalnum():
        return web.json_response({"success": False, "error": "Invalid node_id"})

    output_dir = folder_paths.get_output_directory()
    temp_dir = os.path.join(output_dir, "visual_review_temp")
    session_dir = os.path.join(output_dir, _SESSION_SUBFOLDER)

    src_path = os.path.join(temp_dir, temp_filename)

    # Security: ensure source stays inside temp_dir
    real_src = os.path.realpath(src_path)
    real_temp = os.path.realpath(temp_dir)
    if not real_src.startswith(real_temp + os.sep) and real_src != real_temp:
        return web.json_response({"success": False, "error": "Invalid path"})

    if not os.path.exists(src_path):
        return web.json_response({"success": False, "error": f"Temp file not found: {temp_filename}"})

    try:
        os.makedirs(session_dir, exist_ok=True)
        # Prefix with node id so multiple nodes stay independent
        dest_fn = f"n{node_id}_session_{os.path.basename(temp_filename)}"
        dest_path = os.path.join(session_dir, dest_fn)
        shutil.copy(src_path, dest_path)
        return web.json_response({"success": True, "session_filename": dest_fn})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)})

@server.PromptServer.instance.routes.post("/visual_save/remove_from_session")
async def remove_from_session(request):
    data = await request.json()
    session_filename = data.get("session_filename", "")

    output_dir = folder_paths.get_output_directory()
    session_dir = os.path.join(output_dir, _SESSION_SUBFOLDER)
    target_path = os.path.join(session_dir, session_filename)

    # Security: ensure target stays inside session_dir
    real_target = os.path.realpath(target_path)
    real_session = os.path.realpath(session_dir)
    if not real_target.startswith(real_session + os.sep) and real_target != real_session:
        return web.json_response({"success": False, "error": "Invalid path"})

    try:
        if os.path.exists(target_path):
            os.remove(target_path)
        return web.json_response({"success": True})
    except Exception as e:
        return web.json_response({"success": False, "error": str(e)})

@server.PromptServer.instance.routes.get("/visual_save/list_session")
async def list_session(request):
    node_id = str(request.rel_url.query.get("node_id", ""))
    node_prefix = f"n{node_id}_" if node_id else ""

    output_dir = folder_paths.get_output_directory()
    session_dir = os.path.join(output_dir, _SESSION_SUBFOLDER)

    if not os.path.exists(session_dir):
        return web.json_response({"items": []})

    try:
        files = sorted([
            f for f in os.listdir(session_dir)
            if f.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))
            and (not node_prefix or f.startswith(node_prefix))
        ])
        return web.json_response({"items": files})
    except Exception as e:
        return web.json_response({"error": str(e), "items": []})

# Import matching your filename 'visual_saver.py'
from .visual_saver import VisualSaveNode

NODE_CLASS_MAPPINGS = { "VisualSaveNode": VisualSaveNode }
NODE_DISPLAY_NAME_MAPPINGS = { "VisualSaveNode": "Visual Review & Save" }
WEB_DIRECTORY = "./web"
__all__ = ['NODE_CLASS_MAPPINGS', 'NODE_DISPLAY_NAME_MAPPINGS', 'WEB_DIRECTORY']