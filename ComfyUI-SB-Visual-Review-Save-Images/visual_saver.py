import torch
import os
import folder_paths
import json
import shutil
import random
from PIL import Image
import numpy as np

# Feature flag — set to False before git release if session library isn't ready
ENABLE_SESSION_LIBRARY = True

class VisualSaveNode:
    def __init__(self):
        self.output_dir = folder_paths.get_output_directory()
        self.type = "output"
        self.prefix_append = ""

    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "images": ("IMAGE",),
                "root_path": ("STRING", {"default": "C:\\AI_Outputs", "multiline": False}),
                "selected_folder": ("STRING", {"default": "", "multiline": False}),
                "filename_prefix": ("STRING", {"default": "Image_{index}", "multiline": False}),
                
                # --- RESTORED WIDGETS ---
                "star_char": ("STRING", {"default": "*", "multiline": False}),
                "star_number": ("INT", {"default": 3, "min": 1, "max": 10}),
                "file_format": (["png", "jpg", "webp"],),
                # ------------------------
            },
            "optional": {
                "output_indices": ("STRING", {"default": "", "forceInput": False}),
                "session_filenames": ("STRING", {"default": "", "forceInput": False}),
            },
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    # NEW: Return Types
    RETURN_TYPES = ("IMAGE", "INT", "INT")
    RETURN_NAMES = ("filtered_images", "width", "height")
    # OUTPUT_IS_LIST for the IMAGE slot means ComfyUI iterates over the
    # returned list and calls each downstream node once per element.
    # This way every consumer receives a single (1, H, W, C) tensor
    # regardless of how many images are selected, which avoids crashes
    # in nodes (e.g. WAS image_width_height) that can't handle N>1 batches.
    OUTPUT_IS_LIST = (True, False, False)
    FUNCTION = "run"
    OUTPUT_NODE = True
    CATEGORY = "VisualReview"

    def run(self, images, root_path, selected_folder, filename_prefix, star_char, star_number, file_format, output_indices="", session_filenames="", prompt=None, extra_pnginfo=None):
        
        # 1. Save Temps for Preview
        # ---------------------------------------------------------------------
        temp_subfolder = "visual_review_temp"
        full_output_folder = os.path.join(self.output_dir, temp_subfolder)
        
        if not os.path.exists(full_output_folder):
            os.makedirs(full_output_folder)

        web_gallery = []
        for i, image in enumerate(images):
            i_np = 255. * image.cpu().numpy()
            img = Image.fromarray(np.clip(i_np, 0, 255).astype(np.uint8))
            
            # Random filename to prevent browser caching
            filename = f"temp_{random.randint(100000, 999999)}_{i}.png"
            img.save(os.path.join(full_output_folder, filename))
            
            web_gallery.append({
                "filename": filename,
                "subfolder": temp_subfolder,
                "type": "output",
                "index": i
            })

        # 2. Output Filtering Logic
        # Priority: session_filenames (library) > output_indices > dummy black
        # ---------------------------------------------------------------------
        filtered_batch = None

        # 2a. Session Library output (highest priority when enabled)
        if ENABLE_SESSION_LIBRARY and session_filenames and session_filenames.strip():
            fnames = [f.strip() for f in session_filenames.split("|") if f.strip()]
            session_dir = os.path.join(self.output_dir, "visual_review_session")
            ref_size = None
            tensors = []
            for fname in fnames:
                fpath = os.path.join(session_dir, fname)
                if os.path.exists(fpath):
                    try:
                        img = Image.open(fpath).convert("RGB")
                        if ref_size is None:
                            ref_size = (img.width, img.height)  # (W, H)
                        else:
                            img = img.resize(ref_size, Image.LANCZOS)
                        arr = np.array(img).astype(np.float32) / 255.0
                        tensors.append(torch.from_numpy(arr))
                    except Exception as e:
                        print(f"VisualSaveNode: Session image load error {fname}: {e}")
            if tensors:
                filtered_batch = torch.stack(tensors)
                print(f"VisualSaveNode: Outputting {len(tensors)} session library images.")

        # 2b. Fall back to output_indices selection from current batch
        if filtered_batch is None:
            valid_indices = []
            if output_indices and output_indices.strip():
                try:
                    indices = [int(x.strip()) for x in output_indices.split(",") if x.strip().isdigit()]
                    valid_indices = [i for i in indices if 0 <= i < len(images)]
                except Exception as e:
                    print(f"VisualSaveNode Error parsing indices: {e}")
            if valid_indices:
                print(f"VisualSaveNode: Outputting {len(valid_indices)} selected images.")
                filtered_batch = images[valid_indices]

        # 2c. Nothing selected — send dummy black image to avoid blocking downstream
        if filtered_batch is None:
            print("VisualSaveNode: No selection. Sending dummy blank image.")
            filtered_batch = torch.zeros((1, 64, 64, 3), dtype=torch.float32, device="cpu")

        out_h = int(filtered_batch.shape[1])
        out_w = int(filtered_batch.shape[2])
        # Split into a list of individual (1, H, W, C) tensors.
        # With OUTPUT_IS_LIST=True on slot 0, ComfyUI will run the downstream
        # subgraph once per element, so WAS / USDU / any other node always
        # receives a single-image tensor regardless of how many were selected.
        image_list = [filtered_batch[i : i + 1] for i in range(filtered_batch.shape[0])]
        return {
            "ui": {"custom_gallery": web_gallery},
            "result": (image_list, out_w, out_h)
        }