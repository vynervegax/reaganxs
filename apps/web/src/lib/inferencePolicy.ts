/** Browser mirror of backend/src/core/policy.ts — kept dependency-free. */
export type Precision = 'int8' | 'fp16' | 'fp32';
export type ExecutionProvider = 'webnn' | 'webgpu' | 'wasm';

export function precisionFor(ep: ExecutionProvider): Precision {
  return ep === 'wasm' ? 'int8' : 'fp16';
}

export function modelFileName(base: string, precision: Precision): string {
  const stem = base.replace(/\.onnx$/i, '');
  if (precision === 'int8') return `${stem}.int8.onnx`;
  if (precision === 'fp16') return `${stem}.fp16.onnx`;
  return `${stem}.onnx`;
}