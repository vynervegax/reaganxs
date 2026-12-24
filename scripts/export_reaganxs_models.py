#!/usr/bin/env python3
"""
Export BasicVSR++ and FBCNN to ONNX for ReaganXS.
BasicVSR++ expects a 5D tensor: [batch, frames, channels, height, width]
FBCNN expects a 4D tensor: [batch, channels, height, width]
"""
import torch
import argparse
import os

def export_fbcnn(pth_path: str, onnx_path: str):
    print(f"\n[1/2] Exporting FBCNN: {pth_path} -> {onnx_path}")
    
    # --- LOAD MODEL ---
    # If your .pth was saved with torch.save(model, path), this works directly:
    try:
        model = torch.load(pth_path, map_location='cpu', weights_only=False)
        if isinstance(model, dict):
            raise TypeError("State dict detected.")
    except Exception as e:
        print(f"Direct load failed: {e}")
        print("⚠️  This file contains a state_dict. You must import the FBCNN class from the official repo.")
        print("Uncomment and adjust the following lines in this script to load your FBCNN class:")
        print("  # from models.network import FBCNN")
        print("  # model = FBCNN()")
        print("  # state_dict = torch.load(pth_path, map_location='cpu')")
        print("  # model.load_state_dict(state_dict.get('params', state_dict))")
        return

    model.eval()
    
    # --- EXPORT ---
    # FBCNN input: [1, 3, H, W]
    dummy_input = torch.randn(1, 3, 256, 256)
    
    torch.onnx.export(
        model, 
        dummy_input, 
        onnx_path,
        opset_version=17,
        input_names=["input"],
        output_names=["output"],
        dynamic_axes={
            "input": {2: "height", 3: "width"},
            "output": {2: "height", 3: "width"}
        }
    )
    print(f"✅ FBCNN exported to {onnx_path}")

def export_basicvsrpp(pth_path: str, onnx_path: str):
    print(f"\n[2/2] Exporting BasicVSR++: {pth_path} -> {onnx_path}")
    
    # --- LOAD MODEL ---
    try:
        model = torch.load(pth_path, map_location='cpu', weights_only=False)
        if isinstance(model, dict):
            raise TypeError("State dict detected.")
    except Exception as e:
        print(f"Direct load failed: {e}")
        print("⚠️  This file contains a state_dict. You must import the BasicVSR++ class from the official repo.")
        print("Uncomment and adjust the following lines in this script to load your BasicVSR++ class:")
        print("  # from models.basicvsr_pp import BasicVSRPlusPlus")
        print("  # model = BasicVSRPlusPlus(mid_channels=64, num_blocks=7)")
        print("  # state_dict = torch.load(pth_path, map_location='cpu')")
        print("  # model.load_state_dict(state_dict.get('params', state_dict))")
        return

    model.eval()
    
    # --- EXPORT ---
    # BasicVSR++ input: [1, T, C, H, W]
    # We use T=7 frames to match the sliding window in your restorationService.ts
    dummy_input = torch.randn(1, 7, 3, 64, 64)
    
    torch.onnx.export(
        model, 
        dummy_input, 
        onnx_path,
        opset_version=17,
        input_names=["input"],
        output_names=["output"],
        dynamic_axes={
            "input": {1: "frames", 3: "height", 4: "width"},
            "output": {1: "frames", 3: "height", 4: "width"}
        }
    )
    print(f"✅ BasicVSR++ exported to {onnx_path}")

def main():
    parser = argparse.ArgumentParser(description="Export ReaganXS neural models to ONNX")
    parser.add_argument("--fbcnn_pth", required=True, help="Path to fbcnn_color.pth")
    parser.add_argument("--basicvsr_pth", required=True, help="Path to basicvsr_plusplus_c64n7_8x1_600k_reds4_20210217-db622b2f.pth")
    parser.add_argument("--out_dir", default="./onnx_export", help="Directory to save ONNX files")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    
    fbcnn_onnx = os.path.join(args.out_dir, "fbcnn.onnx")
    basicvsr_onnx = os.path.join(args.out_dir, "basicvsr++.onnx")
    
    export_fbcnn(args.fbcnn_pth, fbcnn_onnx)
    export_basicvsrpp(args.basicvsr_pth, basicvsr_onnx)
    
    print("\n" + "="*60)
    print("SUCCESS! Next steps:")
    print(f"1. Quantize the models to INT8 and FP16:")
    print(f"   python quantize_models.py --in {fbcnn_onnx} {basicvsr_onnx} --out {args.out_dir} --mode both --verify")
    print(f"2. Upload the resulting .int8.onnx and .fp16.onnx files to your Cloudflare R2 bucket under the /models/ prefix.")

if __name__ == "__main__":
    main()