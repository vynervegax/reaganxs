#!/usr/bin/env python3
"""
Produce the two precision variants the runtime selects between.

  int8  → WASM execution provider (SIMD/VNNI). Dynamic or calibrated static QDQ.
  fp16  → WebGPU / WebNN execution providers.

Usage
  python scripts/quantize_models.py --in models/4xBHI_realplksr_dysample_real.onnx --out dist/models
  python scripts/quantize_models.py --in models/*.onnx --out dist/models --mode static --calib frames/
"""

import argparse
import glob
import os
import sys
from pathlib import Path

import numpy as np


def log(msg):
    print(f"[quantize] {msg}", flush=True)


def dynamic_int8(src: Path, dst: Path):
    from onnxruntime.quantization import QuantType, quantize_dynamic

    quantize_dynamic(
        model_input=str(src),
        model_output=str(dst),
        weight_type=QuantType.QInt8,
        per_channel=True,
        reduce_range=False,
        op_types_to_quantize=["Conv", "MatMul", "Gemm", "ConvTranspose"],
    )
    log(f"int8 dynamic → {dst.name}")


class FrameReader:
    """Calibration reader over PNG/JPEG frames, or synthetic tensors."""

    def __init__(self, input_name, shape, folder=None, count=32):
        self.input_name = input_name
        self.shape = shape
        self.files = []
        if folder and Path(folder).is_dir():
            for ext in ("*.png", "*.jpg", "*.jpeg", "*.webp"):
                self.files.extend(sorted(glob.glob(os.path.join(folder, ext))))
        self.count = min(count, len(self.files)) if self.files else count
        self.i = 0

    def get_next(self):
        if self.i >= self.count:
            return None
        _, c, h, w = self.shape
        if self.files:
            from PIL import Image

            img = Image.open(self.files[self.i]).convert("RGB").resize((w, h), Image.LANCZOS)
            arr = np.asarray(img, dtype=np.float32) / 255.0
            tensor = arr.transpose(2, 0, 1)[None, ...]
        else:
            rng = np.random.default_rng(self.i)
            base = rng.random((1, c, h // 4, w // 4), dtype=np.float32)
            tensor = np.repeat(np.repeat(base, 4, axis=2), 4, axis=3)[:, :, :h, :w]
            tensor = np.clip(tensor + rng.normal(0, 0.02, tensor.shape), 0, 1).astype(np.float32)
        self.i += 1
        return {self.input_name: tensor}

    def rewind(self):
        self.i = 0


def static_int8(src: Path, dst: Path, calib: str | None):
    import onnx
    from onnxruntime.quantization import (
        CalibrationMethod, QuantFormat, QuantType, quantize_static,
    )

    model = onnx.load(str(src))
    graph = model.graph
    init = {i.name for i in graph.initializer}
    inp = next(i for i in graph.input if i.name not in init)
    dims = [d.dim_value or 1 for d in inp.type.tensor_type.shape.dim]
    if len(dims) != 4:
        raise RuntimeError(f"{src.name}: expected NCHW input, got {dims}")
    if dims[2] == 0 or dims[3] == 0:
        dims[2], dims[3] = 256, 256
    shape = tuple(dims)
    log(f"{src.name}: calibrating {inp.name} at {shape}")

    reader = FrameReader(inp.name, shape, calib, count=32)
    quantize_static(
        model_input=str(src),
        model_output=str(dst),
        calibration_data_reader=reader,
        quant_format=QuantFormat.QDQ,
        per_channel=True,
        weight_type=QuantType.QInt8,
        activation_type=QuantType.QUInt8,
        calibrate_method=CalibrationMethod.MinMax,
        op_types_to_quantize=["Conv", "MatMul", "Gemm", "ConvTranspose"],
    )
    log(f"int8 static QDQ → {dst.name}")


def to_fp16(src: Path, dst: Path):
    import onnx
    from onnxconverter_common import float16

    model = onnx.load(str(src))
    converted = float16.convert_float_to_float16(
        model, keep_io_types=True, disable_shape_infer=False
    )
    onnx.save(converted, str(dst))
    log(f"fp16 → {dst.name}")


def verify(path: Path):
    import onnxruntime as ort

    so = ort.SessionOptions()
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    sess = ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])
    inp = sess.get_inputs()[0]
    shape = [d if isinstance(d, int) and d > 0 else 64 for d in inp.shape]
    dummy = np.random.rand(*shape).astype(np.float32)
    out = sess.run(None, {inp.name: dummy})[0]
    log(f"verified {path.name}: {shape} → {list(out.shape)}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inputs", nargs="+", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--mode", choices=["dynamic", "static", "both"], default="both")
    ap.add_argument("--calib", default=None, help="folder of representative frames")
    ap.add_argument("--no-fp16", action="store_true")
    ap.add_argument("--verify", action="store_true")
    args = ap.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    paths = []
    for pattern in args.inputs:
        paths.extend(Path(p) for p in glob.glob(pattern))
    if not paths:
        log("no input models matched")
        return 1

    for src in paths:
        stem = src.stem.replace(".int8", "").replace(".fp16", "")
        log(f"── {src.name}")
        if args.mode in ("dynamic", "both"):
            dst = out / f"{stem}.int8.onnx"
            try:
                dynamic_int8(src, dst)
                if args.verify:
                    verify(dst)
            except Exception as e:
                log(f"dynamic failed: {e}")
        if args.mode in ("static", "both"):
            dst = out / f"{stem}.int8.onnx"
            try:
                static_int8(src, dst, args.calib)
                if args.verify:
                    verify(dst)
            except Exception as e:
                log(f"static failed ({e}); dynamic artifact retained")
        if not args.no_fp16:
            dst = out / f"{stem}.fp16.onnx"
            try:
                to_fp16(src, dst)
            except Exception as e:
                log(f"fp16 failed: {e}")
        try:
            import shutil

            shutil.copy2(src, out / f"{stem}.onnx")
        except Exception:
            pass

    log(f"done → {out}")
    log("upload *.int8.onnx and *.fp16.onnx alongside the fp32 originals to R2 /models/")
    return 0


if __name__ == "__main__":
    sys.exit(main())