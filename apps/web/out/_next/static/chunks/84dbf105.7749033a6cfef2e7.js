"use strict";(self.webpackChunk_N_E=self.webpackChunk_N_E||[]).push([[303],{5361:(e,r,i)=>{i.d(r,{_K:()=>f,qY:()=>N,wV:()=>U});var a,n,s,o,u,l,d,p,c,h,f,m,g,y,_,$,b,v,w,x,k,S,T,I,E,z,C,A,O,R,B,M,D,N,P,U,L,q=Object.defineProperty,W=Object.getOwnPropertyDescriptor,V=Object.getOwnPropertyNames,G=Object.prototype.hasOwnProperty,H=(e=>"u">typeof require?require:"u">typeof Proxy?new Proxy(e,{get:(e,r)=>("u">typeof require?require:e)[r]}):e)(function(e){if("u">typeof require)return require.apply(this,arguments);throw Error('Dynamic require of "'+e+'" is not supported')}),F=(e,r,i)=>()=>{if(i)throw i[0];try{return e&&(r=e(e=0)),r}catch(e){throw i=[e],e}},j=(e,r)=>{for(var i in r)q(e,i,{get:r[i],enumerable:!0})},K=(e,r,i,a)=>{if(r&&"object"==typeof r||"function"==typeof r)for(let n of V(r))G.call(e,n)||n===i||q(e,n,{get:()=>r[n],enumerable:!(a=W(r,n))||a.enumerable});return e},Z=e=>K(q({},"__esModule",{value:!0}),e),Q=F(()=>{a=new Map,n=[],s=new WeakMap,o=(e,r,i)=>{if(r&&"function"==typeof r.init&&"function"==typeof r.createInferenceSessionHandler){let s=a.get(e);if(void 0===s)a.set(e,{backend:r,priority:i});else{if(s.priority>i)return;if(s.priority===i&&s.backend!==r)throw Error(`cannot register backend "${e}" using priority ${i}`)}if(i>=0){let r=n.indexOf(e);-1!==r&&n.splice(r,1);for(let r=0;r<n.length;r++)if(a.get(n[r]).priority<=i){n.splice(r,0,e);return}n.push(e)}return}throw TypeError("not a valid backend")},u=async e=>{let r=a.get(e);if(!r)return"backend not found.";if(r.initialized)return r.backend;if(r.aborted)return r.error;{let i=!!r.initPromise;try{if(!i){let i=r.backend,a=s.get(i);r.initPromise=a?a.then(async()=>i.init(e),async()=>i.init(e)):i.init(e),s.set(i,r.initPromise)}return await r.initPromise,r.initialized=!0,r.backend}catch(e){return i||(r.error=`${e}`,r.aborted=!0),r.error}finally{delete r.initPromise}}},l=async e=>{let r=e.executionProviders||[],i=r.map(e=>"string"==typeof e?e:e.name),a=0===i.length?n:i,s,o=[],l=new Set;for(let e of a){let r=await u(e);"string"==typeof r?o.push({name:e,err:r}):(s||(s=r),s===r&&l.add(e))}if(!s)throw Error(`no available backend found. ERR: ${o.map(e=>`[${e.name}] ${e.err}`).join(", ")}`);for(let{name:e,err:r}of o)i.includes(e)&&console.warn(`removing requested execution provider "${e}" from session options because it is not available: ${r}`);let d=r.filter(e=>l.has("string"==typeof e?e:e.name));return[s,new Proxy(e,{get:(e,r)=>"executionProviders"===r?d:Reflect.get(e,r)})]},d=async()=>{let e=[];for(let r of n){if("function"!=typeof a.get(r).backend.createLoraAdapterHandler)continue;let i=await u(r);if("string"!=typeof i)return i;e.push({name:r,err:i})}let r=0===e.length?"":` ERR: ${e.map(e=>`[${e.name}] ${e.err}`).join(", ")}`;throw Error(`no available backend supports LoRA adapters.${r}`)}}),X=F(()=>{Q()}),Y=F(()=>{p="1.31.1"}),J=F(()=>{Y(),c="warning",Object.defineProperty(h={wasm:{},webgl:{},webgpu:{},versions:{common:p},set logLevel(t){if(void 0!==t){if("string"!=typeof t||-1===["verbose","info","warning","error","fatal"].indexOf(t))throw Error(`Unsupported logging level: ${t}`);c=t}},get logLevel(){return c}},"logLevel",{enumerable:!0})}),ee=F(()=>{J(),f=h}),et=F(()=>{J(),m=(e,r)=>{(typeof h.trace>"u"?h.wasm.trace:h.trace)&&console.timeStamp(`${e}::ORT::${r}`)},g=(e,r)=>{let i=Error().stack?.split(/\r\n|\r|\n/g)||[],a=!1;for(let n=0;n<i.length;n++){if(a&&!i[n].includes("TRACE_FUNC")){let a=`FUNC_${e}::${i[n].trim().split(" ")[1]}`;r&&(a+=`::${r}`),m("CPU",a);return}i[n].includes("TRACE_FUNC")&&(a=!0)}},y=e=>{(typeof h.trace>"u"?h.wasm.trace:h.trace)&&g("BEGIN",e)},_=e=>{(typeof h.trace>"u"?h.wasm.trace:h.trace)&&g("END",e)},$=e=>{(typeof h.trace>"u"?h.wasm.trace:h.trace)&&console.time(`ORT::${e}`)},b=e=>{(typeof h.trace>"u"?h.wasm.trace:h.trace)&&console.timeEnd(`ORT::${e}`)}}),er=F(()=>{Q(),et(),v=class e{constructor(e,r){this.backend=e,this.handler=r}static async create(r){if(y(),"string"!=typeof r&&!(r instanceof Uint8Array))throw TypeError("Unexpected argument[0]: must be 'path' or 'buffer'.");let i=await d(),a=await i.createLoraAdapterHandler(r);return _(),new e(i,a)}async release(){return this.handler.dispose()}}}),ei=F(()=>{w=(e,r)=>{let i="u">typeof document?document.createElement("canvas"):new OffscreenCanvas(1,1);i.width=e.dims[3],i.height=e.dims[2];let a=i.getContext("2d");if(null!=a){let n,s;r?.tensorLayout!==void 0&&"NHWC"===r.tensorLayout?(n=e.dims[2],s=e.dims[3]):(n=e.dims[3],s=e.dims[2]);let o=r?.format!==void 0?r.format:"RGB",u=r?.norm,l,d;void 0===u||void 0===u.mean?l=[255,255,255,255]:"number"==typeof u.mean?l=[u.mean,u.mean,u.mean,u.mean]:(l=[u.mean[0],u.mean[1],u.mean[2],0],void 0!==u.mean[3]&&(l[3]=u.mean[3])),void 0===u||void 0===u.bias?d=[0,0,0,0]:"number"==typeof u.bias?d=[u.bias,u.bias,u.bias,u.bias]:(d=[u.bias[0],u.bias[1],u.bias[2],0],void 0!==u.bias[3]&&(d[3]=u.bias[3]));let p=s*n,c=0,h=p,f=2*p,m=-1;"RGBA"===o?(c=0,h=p,f=2*p,m=3*p):"RGB"===o?(c=0,h=p,f=2*p):"RBG"===o&&(c=0,f=p,h=2*p);for(let r=0;r<s;r++)for(let i=0;i<n;i++){let n=(e.data[c++]-d[0])*l[0],s=(e.data[h++]-d[1])*l[1],o=(e.data[f++]-d[2])*l[2],u=-1===m?255:(e.data[m++]-d[3])*l[3];a.fillStyle="rgba("+n+","+s+","+o+","+u+")",a.fillRect(i,r,1,1)}if("toDataURL"in i)return i.toDataURL();throw Error("toDataURL is not supported")}throw Error("Can not access image data")},x=(e,r)=>{let i="u">typeof document?document.createElement("canvas").getContext("2d"):new OffscreenCanvas(1,1).getContext("2d"),a;if(null!=i){let n,s,o;r?.tensorLayout!==void 0&&"NHWC"===r.tensorLayout?(n=e.dims[2],s=e.dims[1],o=e.dims[3]):(n=e.dims[3],s=e.dims[2],o=e.dims[1]);let u=void 0!==r&&void 0!==r.format?r.format:"RGB",l=r?.norm,d,p;void 0===l||void 0===l.mean?d=[255,255,255,255]:"number"==typeof l.mean?d=[l.mean,l.mean,l.mean,l.mean]:(d=[l.mean[0],l.mean[1],l.mean[2],255],void 0!==l.mean[3]&&(d[3]=l.mean[3])),void 0===l||void 0===l.bias?p=[0,0,0,0]:"number"==typeof l.bias?p=[l.bias,l.bias,l.bias,l.bias]:(p=[l.bias[0],l.bias[1],l.bias[2],0],void 0!==l.bias[3]&&(p[3]=l.bias[3]));let c=s*n;if(void 0!==r&&(void 0!==r.format&&4===o&&"RGBA"!==r.format||3===o&&"RGB"!==r.format&&"BGR"!==r.format))throw Error("Tensor format doesn't match input tensor dims");let h=0,f=1,m=2,g=3,y=0,_=c,$=2*c,b=-1;"RGBA"===u?(y=0,_=c,$=2*c,b=3*c):"RGB"===u?(y=0,_=c,$=2*c):"RBG"===u&&(y=0,$=c,_=2*c),a=i.createImageData(n,s);for(let r=0;r<s*n;h+=4,f+=4,m+=4,g+=4,r++)a.data[h]=(e.data[y++]-p[0])*d[0],a.data[f]=(e.data[_++]-p[1])*d[1],a.data[m]=(e.data[$++]-p[2])*d[2],a.data[g]=-1===b?255:(e.data[b++]-p[3])*d[3]}else throw Error("Can not access image data");return a}}),ea=F(()=>{eo(),k=(e,r)=>{if(void 0===e)throw Error("Image buffer must be defined");if(void 0===r.height||void 0===r.width)throw Error("Image height and width must be defined");if("NHWC"===r.tensorLayout)throw Error("NHWC Tensor layout is not supported yet");let{height:i,width:a}=r,n=r.norm??{mean:255,bias:0},s,o;s="number"==typeof n.mean?[n.mean,n.mean,n.mean,n.mean]:[n.mean[0],n.mean[1],n.mean[2],n.mean[3]??255],o="number"==typeof n.bias?[n.bias,n.bias,n.bias,n.bias]:[n.bias[0],n.bias[1],n.bias[2],n.bias[3]??0];let u=void 0!==r.format?r.format:"RGBA",l=void 0!==r.tensorFormat&&void 0!==r.tensorFormat?r.tensorFormat:"RGB",d=i*a,p=new Float32Array("RGBA"===l?4*d:3*d),c=4,h=0,f=1,m=2,g=3,y=0,_=d,$=2*d,b=-1;"RGB"===u&&(c=3,h=0,f=1,m=2,g=-1),"RGBA"===l?b=3*d:"RBG"===l?(y=0,$=d,_=2*d):"BGR"===l&&($=0,_=d,y=2*d);for(let r=0;r<d;r++,h+=c,m+=c,f+=c,g+=c)p[y++]=(e[h]+o[0])/s[0],p[_++]=(e[f]+o[1])/s[1],p[$++]=(e[m]+o[2])/s[2],-1!==b&&-1!==g&&(p[b++]=(e[g]+o[3])/s[3]);return"RGBA"===l?new D("float32",p,[1,4,i,a]):new D("float32",p,[1,3,i,a])},S=async(e,r)=>{let i="u">typeof HTMLImageElement&&e instanceof HTMLImageElement,a="u">typeof ImageData&&e instanceof ImageData,n="u">typeof ImageBitmap&&e instanceof ImageBitmap,s="string"==typeof e,o,u=r??{},l=()=>{if("u">typeof document)return document.createElement("canvas");if("u">typeof OffscreenCanvas)return new OffscreenCanvas(1,1);throw Error("Canvas is not supported")},d=e=>"u">typeof HTMLCanvasElement&&e instanceof HTMLCanvasElement||e instanceof OffscreenCanvas?e.getContext("2d"):null;if(i){let i=l();i.width=e.width,i.height=e.height;let a=d(i);if(null!=a){let i=e.height,n=e.width;if(void 0!==r&&void 0!==r.resizedHeight&&void 0!==r.resizedWidth&&(i=r.resizedHeight,n=r.resizedWidth),void 0!==r){if(u=r,void 0!==r.tensorFormat)throw Error("Image input config format must be RGBA for HTMLImageElement");u.tensorFormat="RGBA",u.height=i,u.width=n}else u.tensorFormat="RGBA",u.height=i,u.width=n;a.drawImage(e,0,0),o=a.getImageData(0,0,n,i).data}else throw Error("Can not access image data")}else if(a){let i,a;if(void 0!==r&&void 0!==r.resizedWidth&&void 0!==r.resizedHeight?(i=r.resizedHeight,a=r.resizedWidth):(i=e.height,a=e.width),void 0!==r&&(u=r),u.format="RGBA",u.height=i,u.width=a,void 0!==r){let r=l();r.width=a,r.height=i;let n=d(r);if(null!=n)n.putImageData(e,0,0),o=n.getImageData(0,0,a,i).data;else throw Error("Can not access image data")}else o=e.data}else if(n){if(void 0===r)throw Error("Please provide image config with format for Imagebitmap");let i=l();i.width=e.width,i.height=e.height;let a=d(i);if(null!=a){let r=e.height,i=e.width;return a.drawImage(e,0,0,i,r),o=a.getImageData(0,0,i,r).data,u.height=r,u.width=i,k(o,u)}throw Error("Can not access image data")}else{if(s)return new Promise((r,i)=>{let a=l(),n=d(a);if(!e||!n)return i();let s=new Image;s.crossOrigin="Anonymous",s.src=e,s.onload=()=>{a.width=s.width,a.height=s.height,n.drawImage(s,0,0,a.width,a.height);let e=n.getImageData(0,0,a.width,a.height);u.height=a.height,u.width=a.width,r(k(e.data,u))}});throw Error("Input data provided is not supported - aborted tensor creation")}if(void 0!==o)return k(o,u);throw Error("Input data provided is not supported - aborted tensor creation")},T=(e,r)=>{let{width:i,height:a,download:n,dispose:s}=r;return new D({location:"texture",type:"float32",texture:e,dims:[1,a,i,4],download:n,dispose:s})},I=(e,r)=>{let{dataType:i,dims:a,download:n,dispose:s}=r;return new D({location:"gpu-buffer",type:i??"float32",gpuBuffer:e,dims:a,download:n,dispose:s})},E=(e,r)=>{let{dataType:i,dims:a,download:n,dispose:s}=r;return new D({location:"ml-tensor",type:i??"float32",mlTensor:e,dims:a,download:n,dispose:s})},z=(e,r,i)=>new D({location:"cpu-pinned",type:e,data:r,dims:i??[r.length]})}),en=F(()=>{C=new Map([["float32",Float32Array],["uint8",Uint8Array],["int8",Int8Array],["uint16",Uint16Array],["int16",Int16Array],["int32",Int32Array],["bool",Uint8Array],["float64",Float64Array],["uint32",Uint32Array],["int4",Uint8Array],["uint4",Uint8Array]]),A=new Map([[Float32Array,"float32"],[Uint8Array,"uint8"],[Int8Array,"int8"],[Uint16Array,"uint16"],[Int16Array,"int16"],[Int32Array,"int32"],[Float64Array,"float64"],[Uint32Array,"uint32"]]),O=!1,R=()=>{if(!O){O=!0;let e="u">typeof BigInt64Array&&BigInt64Array.from,r="u">typeof BigUint64Array&&BigUint64Array.from,i=globalThis.Float16Array,a="u">typeof i&&i.from;e&&(C.set("int64",BigInt64Array),A.set(BigInt64Array,"int64")),r&&(C.set("uint64",BigUint64Array),A.set(BigUint64Array,"uint64")),a?(C.set("float16",i),A.set(i,"float16")):C.set("float16",Uint16Array)}}}),es=F(()=>{eo(),B=e=>{let r=1;for(let i=0;i<e.length;i++){let a=e[i];if("number"!=typeof a||!Number.isSafeInteger(a))throw TypeError(`dims[${i}] must be an integer, got: ${a}`);if(a<0)throw RangeError(`dims[${i}] must be a non-negative integer, got: ${a}`);r*=a}return r},M=(e,r)=>{switch(e.location){case"cpu":return new D(e.type,e.data,r);case"cpu-pinned":return new D({location:"cpu-pinned",data:e.data,type:e.type,dims:r});case"texture":return new D({location:"texture",texture:e.texture,type:e.type,dims:r});case"gpu-buffer":return new D({location:"gpu-buffer",gpuBuffer:e.gpuBuffer,type:e.type,dims:r});case"ml-tensor":return new D({location:"ml-tensor",mlTensor:e.mlTensor,type:e.type,dims:r});default:throw Error(`tensorReshape: tensor location ${e.location} is not supported`)}}}),eo=F(()=>{ei(),ea(),en(),es(),D=class{constructor(e,r,i){let a,n;if(R(),"object"==typeof e&&"location"in e)switch(this.dataLocation=e.location,a=e.type,n=e.dims,e.location){case"cpu-pinned":{let r=C.get(a);if(!r)throw TypeError(`unsupported type "${a}" to create tensor from pinned buffer`);if(!(e.data instanceof r))throw TypeError(`buffer should be of type ${r.name}`);this.cpuData=e.data;break}case"texture":if("float32"!==a)throw TypeError(`unsupported type "${a}" to create tensor from texture`);this.gpuTextureData=e.texture,this.downloader=e.download,this.disposer=e.dispose;break;case"gpu-buffer":if("float32"!==a&&"float16"!==a&&"int32"!==a&&"int64"!==a&&"uint32"!==a&&"uint8"!==a&&"bool"!==a&&"uint4"!==a&&"int4"!==a)throw TypeError(`unsupported type "${a}" to create tensor from gpu buffer`);this.gpuBufferData=e.gpuBuffer,this.downloader=e.download,this.disposer=e.dispose;break;case"ml-tensor":if("float32"!==a&&"float16"!==a&&"int32"!==a&&"int64"!==a&&"uint32"!==a&&"uint64"!==a&&"int8"!==a&&"uint8"!==a&&"bool"!==a&&"uint4"!==a&&"int4"!==a)throw TypeError(`unsupported type "${a}" to create tensor from MLTensor`);this.mlTensorData=e.mlTensor,this.downloader=e.download,this.disposer=e.dispose;break;default:throw Error(`Tensor constructor: unsupported location '${this.dataLocation}'`)}else{let s,o;if("string"==typeof e){if(a=e,o=i,"string"===e){if(!Array.isArray(r))throw TypeError("A string tensor's data must be a string array.");s=r}else{let i=C.get(e);if(void 0===i)throw TypeError(`Unsupported tensor type: ${e}.`);if(Array.isArray(r)){if("float16"===e&&i===Uint16Array||"uint4"===e||"int4"===e)throw TypeError(`Creating a ${e} tensor from number array is not supported. Please use ${i.name} as data.`);s="uint64"===e||"int64"===e?i.from(r,BigInt):i.from(r)}else if(r instanceof i)s=r;else if(r instanceof Uint8ClampedArray){if("uint8"===e)s=Uint8Array.from(r);else throw TypeError("A Uint8ClampedArray tensor's data must be type of uint8")}else if("float16"===e&&r instanceof Uint16Array&&i!==Uint16Array)s=new globalThis.Float16Array(r.buffer,r.byteOffset,r.length);else throw TypeError(`A ${a} tensor's data must be type of ${i}`)}}else if(o=r,Array.isArray(e)){if(0===e.length)throw TypeError("Tensor type cannot be inferred from an empty array.");let r=typeof e[0];if("string"===r)a="string",s=e;else if("boolean"===r)a="bool",s=Uint8Array.from(e);else throw TypeError(`Invalid element type of data array: ${r}.`)}else if(e instanceof Uint8ClampedArray)a="uint8",s=Uint8Array.from(e);else{let r=A.get(e.constructor);if(void 0===r)throw TypeError(`Unsupported type for tensor data: ${e.constructor}.`);a=r,s=e}if(void 0===o)o=[s.length];else if(!Array.isArray(o))throw TypeError("A tensor's dims must be a number array");n=o,this.cpuData=s,this.dataLocation="cpu"}let s=B(n);if(this.cpuData&&s!==this.cpuData.length&&!(("uint4"===a||"int4"===a)&&Math.ceil(s/2)===this.cpuData.length))throw Error(`Tensor's size(${s}) does not match data length(${this.cpuData.length}).`);this.type=a,this.dims=n,this.size=s}static async fromImage(e,r){return S(e,r)}static fromTexture(e,r){return T(e,r)}static fromGpuBuffer(e,r){return I(e,r)}static fromMLTensor(e,r){return E(e,r)}static fromPinnedBuffer(e,r,i){return z(e,r,i)}toDataURL(e){return w(this,e)}toImageData(e){return x(this,e)}get data(){if(this.ensureValid(),!this.cpuData)throw Error("The data is not on CPU. Use `getData()` to download GPU data to CPU, or use `texture` or `gpuBuffer` property to access the GPU data directly.");return this.cpuData}get location(){return this.dataLocation}get texture(){if(this.ensureValid(),!this.gpuTextureData)throw Error("The data is not stored as a WebGL texture.");return this.gpuTextureData}get gpuBuffer(){if(this.ensureValid(),!this.gpuBufferData)throw Error("The data is not stored as a WebGPU buffer.");return this.gpuBufferData}get mlTensor(){if(this.ensureValid(),!this.mlTensorData)throw Error("The data is not stored as a WebNN MLTensor.");return this.mlTensorData}async getData(e){switch(this.ensureValid(),this.dataLocation){case"cpu":case"cpu-pinned":return this.data;case"texture":case"gpu-buffer":case"ml-tensor":if(!this.downloader)throw Error("The current tensor is not created with a specified data downloader.");if(this.isDownloading)throw Error("The current tensor is being downloaded.");try{this.isDownloading=!0;let r=await this.downloader();return this.downloader=void 0,this.dataLocation="cpu",this.cpuData=r,e&&this.disposer&&(this.disposer(),this.disposer=void 0),r}finally{this.isDownloading=!1}default:throw Error(`cannot get data from location: ${this.dataLocation}`)}}dispose(){if(this.isDownloading)throw Error("The current tensor is being downloaded.");this.disposer&&(this.disposer(),this.disposer=void 0),this.cpuData=void 0,this.gpuTextureData=void 0,this.gpuBufferData=void 0,this.mlTensorData=void 0,this.downloader=void 0,this.isDownloading=void 0,this.dataLocation="none"}ensureValid(){if("none"===this.dataLocation)throw Error("The tensor is disposed.")}reshape(e){if(this.ensureValid(),this.downloader||this.disposer)throw Error("Cannot reshape a tensor that owns GPU resource.");return M(this,e)}}}),eu=F(()=>{eo(),N=D}),el=F(()=>{Q(),er(),eu(),et(),P=class e{constructor(e,r){this.handler=e,this.backend=r}async run(e,r,i){let a;y(),$("InferenceSession.run");let n={},s={};if("object"!=typeof e||null===e||e instanceof N||Array.isArray(e))throw TypeError("'feeds' must be an object that use input names as keys and OnnxValue as corresponding values.");let o=!0;if("object"==typeof r){if(null===r)throw TypeError("Unexpected argument[1]: cannot be null.");if(r instanceof N)throw TypeError("'fetches' cannot be a Tensor");if(Array.isArray(r)){if(0===r.length)throw TypeError("'fetches' cannot be an empty array.");for(let e of(o=!1,r)){if("string"!=typeof e)throw TypeError("'fetches' must be a string array or an object.");if(-1===this.outputNames.indexOf(e))throw RangeError(`'fetches' contains invalid output name: ${e}.`);n[e]=null}if("object"==typeof i&&null!==i)s=i;else if("u">typeof i)throw TypeError("'options' must be an object.")}else{let e=!1,a=Object.getOwnPropertyNames(r);for(let i of this.outputNames)if(-1!==a.indexOf(i)){let a=r[i];(null===a||a instanceof N)&&(e=!0,o=!1,n[i]=a)}if(e){if("object"==typeof i&&null!==i)s=i;else if("u">typeof i)throw TypeError("'options' must be an object.")}else s=r}}else if("u">typeof r)throw TypeError("Unexpected argument[1]: must be 'fetches' or 'options'.");for(let r of this.inputNames)if(typeof e[r]>"u")throw Error(`input '${r}' is missing in 'feeds'.`);if(o)for(let e of this.outputNames)n[e]=null;if(void 0!==s.activeLoraAdapters){if(!Array.isArray(s.activeLoraAdapters))throw TypeError("'activeLoraAdapters' must be an array.");a=s.activeLoraAdapters.map(e=>{if(!(e instanceof v))throw TypeError("'activeLoraAdapters' must be an array of LoraAdapter objects.");if(e.backend!==this.backend)throw Error("LoRA adapter was created by a different backend than the session.");return e.handler})}let u=await this.handler.run(e,n,s,a),l={};for(let e in u)if(Object.hasOwnProperty.call(u,e)){let r=u[e];r instanceof N?l[e]=r:l[e]=new N(r.type,r.data,r.dims)}return b("InferenceSession.run"),_(),l}async release(){return this.handler.dispose()}static async create(r,i,a,n){y(),$("InferenceSession.create");let s,o={};if("string"==typeof r){if(s=r,"object"==typeof i&&null!==i)o=i;else if("u">typeof i)throw TypeError("'options' must be an object.")}else if(r instanceof Uint8Array){if(s=r,"object"==typeof i&&null!==i)o=i;else if("u">typeof i)throw TypeError("'options' must be an object.")}else if(r instanceof ArrayBuffer||"u">typeof SharedArrayBuffer&&r instanceof SharedArrayBuffer){let e=0,u=r.byteLength;if("object"==typeof i&&null!==i)o=i;else if("number"==typeof i){if(!Number.isSafeInteger(e=i))throw RangeError("'byteOffset' must be an integer.");if(e<0||e>=r.byteLength)throw RangeError(`'byteOffset' is out of range [0, ${r.byteLength}).`);if(u=r.byteLength-e,"number"==typeof a){if(!Number.isSafeInteger(u=a))throw RangeError("'byteLength' must be an integer.");if(u<=0||e+u>r.byteLength)throw RangeError(`'byteLength' is out of range (0, ${r.byteLength-e}].`);if("object"==typeof n&&null!==n)o=n;else if("u">typeof n)throw TypeError("'options' must be an object.")}else if("u">typeof a)throw TypeError("'byteLength' must be a number.")}else if("u">typeof i)throw TypeError("'options' must be an object.");s=new Uint8Array(r,e,u)}else throw TypeError("Unexpected argument[0]: must be 'path' or 'buffer'.");let[u,d]=await l(o),p=await u.createInferenceSessionHandler(s,d);return b("InferenceSession.create"),_(),new e(p,u)}startProfiling(){this.handler.startProfiling()}endProfiling(){this.handler.endProfiling()}get inputNames(){return this.handler.inputNames}get outputNames(){return this.handler.outputNames}get inputMetadata(){return this.handler.inputMetadata}get outputMetadata(){return this.handler.outputMetadata}}}),ed=F(()=>{el(),U=P}),ep=F(()=>{er(),L=v}),ec=F(()=>{}),eh=F(()=>{}),ef=F(()=>{}),em=F(()=>{});j({},{InferenceSession:()=>U,LoraAdapter:()=>L,TRACE:()=>m,TRACE_EVENT_BEGIN:()=>$,TRACE_EVENT_END:()=>b,TRACE_FUNC_BEGIN:()=>y,TRACE_FUNC_END:()=>_,Tensor:()=>N,env:()=>f,registerBackend:()=>o});var eg=F(()=>{X(),ee(),ed(),ep(),eu(),ec(),eh(),et(),ef(),em()}),ey=F(()=>{}),e_={};j(e_,{default:()=>ev});var e$,eb,ev,ew=F(()=>{l4(),o7(),o5(),e$="ort-wasm-proxy-worker",(eb=globalThis.self?.name===e$)&&(self.onmessage=e=>{let{type:r,in:i}=e.data;try{switch(r){case"init-wasm":eF(i.wasm).then(()=>{lm(i).then(()=>{postMessage({type:r})},e=>{postMessage({type:r,err:e})})},e=>{postMessage({type:r,err:e})});break;case"init-ep":{let{epName:e,env:a}=i;lg(a,e).then(()=>{postMessage({type:r})},e=>{postMessage({type:r,err:e})});break}case"copy-from":{let{buffer:e}=i,a=lb(e);postMessage({type:r,out:a});break}case"create":{let{model:e,options:a}=i;lv(e,a).then(e=>{postMessage({type:r,out:e})},e=>{postMessage({type:r,err:e})});break}case"release":lw(i),postMessage({type:r});break;case"run":{let{sessionId:e,inputIndices:a,inputs:n,outputIndices:s,options:o}=i;lz(e,a,n,s,Array(s.length).fill(null),o).then(e=>{e.some(e=>"cpu"!==e[3])?postMessage({type:r,err:"Proxy does not support non-cpu tensor location."}):postMessage({type:r,out:e},lA([...n,...e]))},e=>{postMessage({type:r,err:e})});break}case"end-profiling":lC(i),postMessage({type:r})}}catch(e){postMessage({type:r,err:e})}}),ev=eb?null:e=>new Worker(e??eE,{type:"module",name:e$})}),ex={};async function ek(e={}){var r=!!globalThis.window,a=!!globalThis.WorkerGlobalScope,n=a&&self.name?.startsWith("em-pthread");e.mountExternalData=(r,i)=>{r.startsWith("./")&&(r=r.substring(2)),(e.jd||(e.jd=new Map)).set(r,i)},e.unmountExternalData=()=>{delete e.jd,delete e.ke,delete e.je,delete e.le},globalThis.SharedArrayBuffer??new WebAssembly.Memory({initial:0,maximum:0,shared:!0}).buffer.constructor;let s=r=>async(...i)=>{try{if(e.hd)throw Error("Session already started");let a=e.hd={Vd:i[0],errors:[]},n=await r(...i);if(e.hd!==a)throw Error("Session mismatch");e.pd?.flush();let s=a.errors;if(0<s.length){let e=await Promise.all(s);if(e=e.filter(e=>e),0<e.length)throw Error(e.join(`
`))}return n}finally{e.hd=null}};e.jsepInit=(r,i)=>{if("webgpu"===r){[e.pd,e.Ld,e.Pd,e.rd,e.Od,e.ic,e.Qd,e.Sd,e.Md,e.Nd,e.Rd]=i;let r=e.pd;e.jsepRegisterBuffer=(e,i,a,n)=>r.registerBuffer(e,i,a,n),e.jsepGetBuffer=e=>r.getBuffer(e),e.jsepCreateDownloader=(e,i,a)=>r.createDownloader(e,i,a),e.jsepOnCreateSession=e=>{r.onCreateSession(e)},e.jsepOnReleaseSession=e=>{r.onReleaseSession(e)},e.jsepOnRunStart=e=>r.onRunStart(e),e.Td=(e,i)=>{r.upload(e,i)}}else if("webnn"===r){let r=i[0];[e.ce,e.Cd,e.webnnEnsureTensor,e.Dd,e.webnnDownloadTensor,e.be,e.webnnEnableTraceEvent]=i.slice(1),e.webnnReleaseTensorId=e.Cd,e.webnnUploadTensor=e.Dd,e.webnnRegisterMLContext=e.be,e.webnnOnRunStart=e=>r.onRunStart(e),e.webnnOnRunEnd=r.onRunEnd.bind(r),e.webnnOnReleaseSession=e=>{r.onReleaseSession(e)},e.webnnCreateMLTensorDownloader=(e,i)=>r.createMLTensorDownloader(e,i),e.webnnRegisterMLTensor=(e,i,a,n)=>r.registerMLTensor(e,i,a,n),e.webnnCreateMLContext=e=>r.createMLContext(e),e.webnnRegisterGraphInput=r.registerGraphInput.bind(r),e.webnnIsGraphInput=r.isGraphInput.bind(r),e.webnnRegisterGraphOutput=r.registerGraphOutput.bind(r),e.webnnIsGraphOutput=r.isGraphOutput.bind(r),e.webnnCreateTemporaryTensor=r.createTemporaryTensor.bind(r),e.webnnIsGraphInputOutputTypeSupported=r.isGraphInputOutputTypeSupported.bind(r)}};let o=()=>{let r=e=>(...r)=>{let i=tz;return r=e(...r),tz!=i?new Promise((e,r)=>{tD={resolve:e,reject:r}}):r};(i=>{for(let a of i)e[a]=r(e[a])})("_OrtAppendExecutionProvider _OrtAppendExecutionProviderV2 _OrtCreateSession _OrtRun _OrtRunWithBinding _OrtBindInput".split(" ")),void 0!==s&&(e._OrtRun=s(e._OrtRun),e._OrtRunWithBinding=s(e._OrtRunWithBinding)),o=void 0};e.asyncInit=()=>{o?.()};var u,l,d=(e,r)=>{throw r},p="";if(r||a){try{p=new URL(".","file:///Users/vyneranakvivianraya/Library/Mobile%20Documents/com%7Eapple%7ECloudDocs/Desktop/Coding/REAGANXS%20CORE/node_modules/.pnpm/onnxruntime-web@1.31.1/node_modules/onnxruntime-web/dist/ort.bundle.min.mjs").href}catch{}a&&(l=e=>{var r=new XMLHttpRequest;return r.open("GET",e,!1),r.responseType="arraybuffer",r.send(null),new Uint8Array(r.response)}),u=async e=>{if(x(e))return new Promise((r,i)=>{var a=new XMLHttpRequest;a.open("GET",e,!0),a.responseType="arraybuffer",a.onload=()=>{200==a.status||0==a.status&&a.response?r(a.response):i(a.status)},a.onerror=i,a.send(null)});var r=await fetch(e,{credentials:"same-origin"});if(r.ok)return r.arrayBuffer();throw Error(r.status+" : "+r.url)}}var c,h,f,m,g,y,_=console.log.bind(console),$=console.error.bind(console),b=_,v=$,w=!1,x=e=>e.startsWith("file://");function k(){eu.buffer!=T.buffer&&P()}if(n){let r=function(i){try{var a,n,s=i.data,o=s.bd;if("load"===o){let i=[];for(let a of(self.onmessage=e=>i.push(e),y=()=>{for(let e of(postMessage({bd:"loaded"}),i))r(e);self.onmessage=r},s.Hd))e[a]&&!e[a].proxy||(e[a]=(...e)=>{postMessage({bd:"callHandler",Fd:a,args:e})},"print"==a&&(b=e[a]),"printErr"==a&&(v=e[a]));eu=s.Zd,P(),h=s.$d,W(),av()}else if("run"===o){a=s.ad,n=(k(),A)[a+52>>>2>>>0],a=(k(),A)[a+56>>>2>>>0],rY(n,n-a),rJ(n),rV(s.ad,0,0,1,0,0),en(),t$(s.ad),S||(rU(),S=!0);try{el(s.Xd,s.nd)}catch(e){if("unwind"!=e)throw e}}else"setimmediate"!==s.target&&("checkMailbox"===o?S&&tb():o&&(v(`worker: received unknown command ${o}`),v(s)))}catch(e){throw rG(),e}};var S=!1;self.onunhandledrejection=e=>{throw e.reason||e},self.onmessage=r}var T,I,E,z,C,A,O,R,B,M,D,N=!1;function P(){var r=eu.buffer;e.HEAP8=T=new Int8Array(r),E=new Int16Array(r),e.HEAPU8=I=new Uint8Array(r),z=new Uint16Array(r),e.HEAP32=C=new Int32Array(r),e.HEAPU32=A=new Uint32Array(r),O=new Float32Array(r),R=new Float64Array(r),B=new BigInt64Array(r),M=new BigUint64Array(r)}function U(){N=!0,n?y():iq.vb()}function L(e){throw v(e="Aborted("+e+")"),w=!0,e=new WebAssembly.RuntimeError(e+". Build with -sASSERTIONS for more info."),g?.(e),e}function q(){return{a:{na:iH,jb:iG,g:ec,G:ef,f:e$,o:eb,h:ev,$:ew,b:ex,S:eS,Ja:eI,n:eE,aa:eR,_a:eB,Fa:eM,Ha:eD,$a:eN,Ya:eP,Ra:eU,Xa:eL,la:eq,Ga:eW,Da:eV,Za:eG,Ea:eH,eb:eF,ga:e0,ya:e1,wa:e9,fa:tt,N:tr,I:ti,xa:ts,_:tf,za:tm,Ua:tg,Ba:tv,Ka:tx,ua:tk,ha:tS,Ta:t$,bb:tT,Q:tU,r:tF,c:e4,kb:tj,y:tK,M:tZ,D:tQ,m:tX,s:tY,lb:tJ,J:t0,R:t1,j:t2,u:t3,q:t4,k:t6,Oa:t8,Pa:re,Qa:rt,Ma:rr,Na:ri,va:rs,gb:ro,db:rl,v:rc,ba:rh,ia:rf,cb:ru,V:rm,ab:rg,Ca:ry,F:rn,U:r_,ma:rx,Aa:rk,ib:rw,hb:rS,Va:rz,Wa:rC,Ia:J,T:rA,La:rO,ka:rR,Sa:rB,ja:rD,nb:a$,oa:af,ob:a_,pa:ah,H:ar,e:iZ,t:ij,w:iF,B:i8,pb:ad,Z:al,x:iJ,qa:ap,X:am,ca:au,qb:ao,ea:iX,O:i5,sb:aa,ra:as,tb:ai,L:ae,Y:ac,d:iK,A:iY,l:iQ,mb:ab,p:i1,z:i2,C:i0,E:i3,K:i7,sa:at,P:ag,da:i9,W:ay,ub:i6,ta:i4,rb:an,i:rN,a:eu,fb:X}}}async function W(){function r(r,i){var a,n,s,o=iq=r.exports;for(let[e,i]of(r={},Object.entries(o)))"function"==typeof i?(o=function(e){var r=(...r)=>{tA.push(e);try{return e(...r)}finally{w||(tA.pop(),tz&&1===tE&&0===tA.length&&(tE=0,Z+=1,tI(iP),"u">typeof Fibers&&Fibers.ne()))}};return tB.set(e,r),r}(i),r[e]=o):r[e]=i;return a=iq=r,n=e=>r=>e(r)>>>0,s=e=>()=>e()>>>0,(a=Object.assign({},a)).wb=n(a.wb),a.ec=s(a.ec),a.gc=n(a.gc),a.uc=n(a.uc),a.vc=s(a.vc),a.zc=n(a.zc),iq=a,er.push(iq.hc),rP=(r=iq).wb,rU=r.xb,e._OrtInit=r.yb,e._OrtGetLastError=r.zb,e._OrtCreateSessionOptions=r.Ab,e._OrtAppendExecutionProvider=r.Bb,e._OrtGetEpDevices=r.Cb,e._OrtEpDevice_EpName=r.Db,e._OrtAppendExecutionProviderV2=r.Eb,e._OrtAddFreeDimensionOverride=r.Fb,e._OrtAddSessionConfigEntry=r.Gb,e._OrtReleaseSessionOptions=r.Hb,e._OrtCreateSession=r.Ib,e._OrtReleaseSession=r.Jb,e._OrtGetInputOutputCount=r.Kb,e._OrtGetInputOutputMetadata=r.Lb,e._OrtFree=r.Mb,e._OrtCreateTensor=r.Nb,e._OrtGetTensorData=r.Ob,e._OrtReleaseTensor=r.Pb,e._OrtCreateLoraAdapter=r.Qb,e._OrtReleaseLoraAdapter=r.Rb,e._OrtCreateRunOptions=r.Sb,e._OrtAddRunConfigEntry=r.Tb,e._OrtRunOptionsAddActiveLoraAdapter=r.Ub,e._OrtReleaseRunOptions=r.Vb,e._OrtCreateBinding=r.Wb,e._OrtBindInput=r.Xb,e._OrtBindOutput=r.Yb,e._OrtClearBoundOutputs=r.Zb,e._OrtReleaseBinding=r._b,e._OrtRunWithBinding=r.$b,e._OrtRun=r.ac,e._OrtEndProfiling=r.bc,e._JsepOutput=r.cc,e._JsepGetNodeName=r.dc,rL=r.ec,rq=e._free=r.fc,rW=e._malloc=r.gc,rV=r.jc,rG=r.kc,rH=r.lc,rF=r.mc,rj=r.nc,rK=r.oc,rZ=r.pc,rQ=r.qc,rX=r.rc,rY=r.sc,rJ=r.tc,r0=r.uc,r1=r.vc,r2=r.wc,r3=r.xc,r4=r.yc,r6=r.zc,r8=r.Ac,r5=r.Bc,r7=r.Cc,r9=r.Dc,ie=r.Ec,it=r.Fc,ir=r.Gc,ii=r.Hc,ia=r.Ic,is=r.Jc,io=r.Kc,iu=r.Lc,il=r.Mc,id=r.Nc,ip=r.Oc,ic=r.Pc,ih=r.Qc,im=r.Rc,ig=r.Sc,iy=r.Tc,i_=r.Uc,i$=r.Vc,ib=r.Wc,iv=r.Xc,iw=r.Yc,ix=r._c,ik=r.$c,iS=r.kd,iT=r.ld,iI=r.qd,iE=r.vd,iz=r.wd,iC=r.xd,iA=r.yd,iO=r.zd,iR=r.Ad,iB=r.Bd,iM=r.Gd,iD=r.Jd,iN=r.fe,iP=r.ge,iU=r.he,iL=r.ie,h=i,iq}var a,s=q();return e.instantiateWasm?new Promise(i=>{e.instantiateWasm(s,(e,a)=>{i(r(e,a))})}):n?r(new WebAssembly.Instance(h,q()),h):(D??=e.locateFile?e.locateFile?e.locateFile("ort-wasm-simd-threaded.jsep.wasm",p):p+"ort-wasm-simd-threaded.jsep.wasm":new i.U(i(1988)).href,r((a=await async function(e){if(!c&&!x(D))try{var r=fetch(D,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(r,e)}catch(e){v(`wasm streaming compile failed: ${e}`),v("falling back to ArrayBuffer instantiation")}return async function(e,r){try{var i=await async function(e){if(!c)try{var r=await u(e);return new Uint8Array(r)}catch{}if(e==D&&c)e=new Uint8Array(c);else{if(!l)throw"both async and sync fetching of the wasm failed";e=l(e)}return e}(e);return await WebAssembly.instantiate(i,r)}catch(e){v(`failed to asynchronously prepare wasm: ${e}`),L(e)}}(D,e)}(s)).instance,a.module))}class V{name="ExitStatus";constructor(e){this.message=`Program terminated with exit(${e})`,this.status=e}}var G=e=>{e.terminate(),e.onmessage=()=>{}},H=[],F=0,j=null,K=e=>{0==ee.length&&(eo(),es(ee[0]));var r=ee.pop();if(!r)return 6;et.push(r),ei[e.ad]=r,r.ad=e.ad;var i={bd:"run",Xd:e.Wd,nd:e.nd,ad:e.ad};return r.postMessage(i,e.ud),0},Z=0,Q=(e,r,...i)=>{var a,n=16*i.length,s=r1(),o=r0(n),u=o>>>3;for(a of i)"bigint"==typeof a?((k(),B)[u++>>>0]=1n,(k(),B)[u++>>>0]=a):((k(),B)[u++>>>0]=0n,(k(),R)[u++>>>0]=a);return e=rH(e,0,n,o,r),rJ(s),e};function X(e){if(n)return Q(0,1,e);if(f=e,!(0<Z)){for(var r of et)G(r);for(r of ee)G(r);ee=[],et=[],ei={},w=!0}d(0,new V(e))}function Y(e){if(n)return Q(1,0,e);J(e)}var J=e=>{if(f=e,n)throw Y(e),"unwind";X(e)},ee=[],et=[],er=[],ei={},ea=e=>{var r=e.ad;delete ei[r],ee.push(e),et.splice(et.indexOf(e),1),e.ad=0,rF(r)};function en(){er.forEach(e=>e())}var es=r=>new Promise(i=>{r.onmessage=a=>{var n=a.data;if(a=n.bd,n.md&&n.md!=rL()){var s=ei[n.md];s?s.postMessage(n,n.ud):v(`Internal error! Worker sent a message "${a}" to target pthread ${n.md}, but that thread no longer exists!`)}else"checkMailbox"===a?tb():"spawnThread"===a?K(n):"cleanupThread"===a?ty(()=>{ea(ei[n.Yd])}):"loaded"===a?(r.loaded=!0,i(r)):"setimmediate"===n.target?r.postMessage(n):"uncaughtException"===a?r.onerror(n.error):"callHandler"===a?e[n.Fd](...n.args):a&&v(`worker sent an unknown command ${a}`)},r.onerror=e=>{throw v(`worker sent an error! ${e.filename}:${e.lineno}: ${e.message}`),e};var a,n=[];for(a of[])e.propertyIsEnumerable(a)&&n.push(a);r.postMessage({bd:"load",Hd:n,Zd:eu,$d:h})});function eo(){var e=new Worker((URL,new i.U(i(4359))),{type:"module",workerData:"em-pthread",name:"em-pthread"});ee.push(e)}var eu,el=(e,r)=>{Z=0,e=r5(e,r),0<Z?f=e:rj(e)},ed=[],ep=0;function ec(e){var r=new ey(e>>>=0);return 0==(k(),T)[r.cd+12>>>0]&&(em(r,!0),ep--),eg(r,!1),ed.push(r),r6(e)}var eh=0,ef=()=>{rQ(0,0);var e=ed.pop();r2(e.od),eh=0};function em(e,r){r=r?1:0,(k(),T)[e.cd+12>>>0]=r}function eg(e,r){r=r?1:0,(k(),T)[e.cd+13>>>0]=r}class ey{constructor(e){this.od=e,this.cd=e-24}}var e_=e=>{var r=eh;if(!r)return rX(0),0;var i=new ey(r);(k(),A)[i.cd+16>>>2>>>0]=r;var a=(k(),A)[i.cd+4>>>2>>>0];if(!a)return rX(0),r;for(var n of e){if(0===n||n===a)break;if(r4(n,a,i.cd+16))return rX(n),r}return rX(a),r};function e$(){return e_([])}function eb(e){return e_([e>>>0])}function ev(e,r,i,a){return e_([e>>>0,r>>>0,i>>>0,a>>>0])}var ew=()=>{var e=ed.pop();e||L("no exception to throw");var r=e.od;throw 0==(k(),T)[e.cd+13>>>0]&&(ed.push(e),eg(e,!0),em(e,!1),ep++),r3(r),eh=r};function ex(e,r,i){var a=new ey(e>>>=0);throw r>>>=0,i>>>=0,(k(),A)[a.cd+16>>>2>>>0]=0,(k(),A)[a.cd+4>>>2>>>0]=r,(k(),A)[a.cd+8>>>2>>>0]=i,r3(e),ep++,eh=e}var eS=()=>ep;function eT(e,r,i,a){return n?Q(2,1,e,r,i,a):eI(e,r,i,a)}function eI(e,r,i,a){if(e>>>=0,r>>>=0,i>>>=0,a>>>=0,!globalThis.SharedArrayBuffer)return 6;var s=[];return n&&0===s.length?eT(e,r,i,a):(e={Wd:i,ad:e,nd:a,ud:s},n?(e.bd="spawnThread",postMessage(e,s),0):K(e))}function eE(e){throw eh||=e>>>0}var ez=globalThis.TextDecoder&&new TextDecoder,eC=(e,r,i,a)=>{if(i=r+i,a)return i;for(;e[r]&&!(r>=i);)++r;return r},eA=(e,r=0,i,a)=>{if(16<(i=eC(e,r>>>=0,i,a))-r&&e.buffer&&ez)return ez.decode(e.buffer instanceof ArrayBuffer?e.subarray(r,i):e.slice(r,i));for(a="";r<i;){var n=e[r++];if(128&n){var s=63&e[r++];if((224&n)==192)a+=String.fromCharCode((31&n)<<6|s);else{var o=63&e[r++];65536>(n=(240&n)==224?(15&n)<<12|s<<6|o:(7&n)<<18|s<<12|o<<6|63&e[r++])?a+=String.fromCharCode(n):(n-=65536,a+=String.fromCharCode(55296|n>>10,56320|1023&n))}}else a+=String.fromCharCode(n)}return a},eO=(e,r,i)=>(e>>>=0)?eA((k(),I),e,r,i):"";function eR(e,r,i){return n?Q(3,1,e,r,i):0}function eB(e,r){if(n)return Q(4,1,e,r)}function eM(e,r){if(n)return Q(5,1,e,r)}function eD(e,r,i){if(n)return Q(6,1,e,r,i)}function eN(e,r,i){return n?Q(7,1,e,r,i):0}function eP(e,r){if(n)return Q(8,1,e,r)}function eU(e,r,i){if(n)return Q(9,1,e,r,i)}function eL(e,r,i,a){if(n)return Q(10,1,e,r,i,a)}function eq(e,r,i,a){if(n)return Q(11,1,e,r,i,a)}function eW(e,r,i,a){if(n)return Q(12,1,e,r,i,a)}function eV(e){if(n)return Q(13,1,e)}function eG(e,r){if(n)return Q(14,1,e,r)}function eH(e,r,i){if(n)return Q(15,1,e,r,i)}var eF=()=>L(""),ej=e=>{e>>>=0;for(var r="";;){var i=(k(),I)[e++>>>0];if(!i)return r;r+=String.fromCharCode(i)}},eK={},eZ={},eQ={},eX=class extends Error{constructor(e){super(e),this.name="BindingError"}};function eY(e,r,i={}){return function(e,r,i={}){var a=r.name;if(!e)throw new eX(`type "${a}" must have a positive integer typeid pointer`);if(eZ.hasOwnProperty(e)){if(i.Id)return;throw new eX(`Cannot register type '${a}' twice`)}eZ[e]=r,delete eQ[e],eK.hasOwnProperty(e)&&(r=eK[e],delete eK[e],r.forEach(e=>e()))}(e,r,i)}var eJ=(e,r,i)=>{switch(r){case 1:return i?e=>(k(),T)[e>>>0]:e=>(k(),I)[e>>>0];case 2:return i?e=>(k(),E)[e>>>1>>>0]:e=>(k(),z)[e>>>1>>>0];case 4:return i?e=>(k(),C)[e>>>2>>>0]:e=>(k(),A)[e>>>2>>>0];case 8:return i?e=>(k(),B)[e>>>3>>>0]:e=>(k(),M)[e>>>3>>>0];default:throw TypeError(`invalid integer width (${r}): ${e}`)}};function e0(e,r,i,a,n){e>>>=0,i>>>=0,r=ej(r>>>0);let s=e=>e;if(a=0n===a){let e=8*i;n=(s=r=>BigInt.asUintN(e,r))(n)}eY(e,{name:r,Zc:s,ed:(e,r)=>("number"==typeof r&&(r=BigInt(r)),r),dd:eJ(r,i,!a),gd:null})}function e1(e,r,i,a){eY(e>>>=0,{name:r=ej(r>>>0),Zc:function(e){return!!e},ed:function(e,r){return r?i:a},dd:function(e){return this.Zc((k(),I)[e>>>0])},gd:null})}var e2=[],e3=[0,1,,1,null,1,!0,1,!1,1];function e4(e){9<(e>>>=0)&&0==--e3[e+1]&&(e3[e]=void 0,e2.push(e))}var e6=e=>{if(!e)throw new eX(`Cannot use deleted val. handle = ${e}`);return e3[e]},e8=e=>{switch(e){case void 0:return 2;case null:return 4;case!0:return 6;case!1:return 8;default:let r=e2.pop()||e3.length;return e3[r]=e,e3[r+1]=1,r}};function e5(e){return this.Zc((k(),A)[e>>>2>>>0])}var e7={name:"emscripten::val",Zc:e=>{var r=e6(e);return e4(e),r},ed:(e,r)=>e8(r),dd:e5,gd:null};function e9(e){return eY(e>>>0,e7)}var te=(e,r)=>{switch(r){case 4:return function(e){return this.Zc((k(),O)[e>>>2>>>0])};case 8:return function(e){return this.Zc((k(),R)[e>>>3>>>0])};default:throw TypeError(`invalid float width (${r}): ${e}`)}};function tt(e,r,i){i>>>=0,eY(e>>>=0,{name:r=ej(r>>>0),Zc:e=>e,ed:(e,r)=>r,dd:te(r,i),gd:null})}function tr(e,r,i,a,n){e>>>=0,i>>>=0,r=ej(r>>>0);let s=e=>e;if(0===a){var o=32-8*i;n=(s=e=>e<<o>>>o)(n)}eY(e,{name:r,Zc:s,ed:(e,r)=>r,dd:eJ(r,i,0!==a),gd:null})}function ti(e,r,i){function a(e){var r=(k(),A)[e>>>2>>>0];return e=(k(),A)[e+4>>>2>>>0],new n((k(),T).buffer,e,r)}var n=[Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array,BigInt64Array,BigUint64Array][r];eY(e>>>=0,{name:i=ej(i>>>0),Zc:a,dd:a},{Id:!0})}var ta=(e,r,i)=>{var a=(k(),I);if(r>>>=0,0<i){var n=r;i=r+i-1;for(var s=0;s<e.length;++s){var o=e.codePointAt(s);if(127>=o){if(r>=i)break;a[r++>>>0]=o}else if(2047>=o){if(r+1>=i)break;a[r++>>>0]=192|o>>6,a[r++>>>0]=128|63&o}else if(65535>=o){if(r+2>=i)break;a[r++>>>0]=224|o>>12,a[r++>>>0]=128|o>>6&63,a[r++>>>0]=128|63&o}else{if(r+3>=i)break;a[r++>>>0]=240|o>>18,a[r++>>>0]=128|o>>12&63,a[r++>>>0]=128|o>>6&63,a[r++>>>0]=128|63&o,s++}}a[r>>>0]=0,e=r-n}else e=0;return e},tn=e=>{for(var r=0,i=0;i<e.length;++i){var a=e.charCodeAt(i);127>=a?r++:2047>=a?r+=2:55296<=a&&57343>=a?(r+=4,++i):r+=3}return r};function ts(e,r){eY(e>>>=0,{name:r=ej(r>>>0),Zc(e){var r=(k(),A)[e>>>2>>>0];return r=eO(e+4,r,!0),rq(e),r},ed(e,r){r instanceof ArrayBuffer&&(r=new Uint8Array(r));var i="string"==typeof r;if(!(i||ArrayBuffer.isView(r)&&1==r.BYTES_PER_ELEMENT))throw new eX("Cannot pass non-string to std::string");var a=i?tn(r):r.length,n=rW(4+a+1),s=n+4;return(k(),A)[n>>>2>>>0]=a,i?ta(r,s,a+1):(k(),I).set(r,s>>>0),null!==e&&e.push(rq,n),n},dd:e5,gd(e){rq(e)}})}var to=globalThis.TextDecoder?new TextDecoder("utf-16le"):void 0,tu=(e,r,i)=>{if(e>>>=1,16<(r=eC((k(),z),e,r/2,i))-e&&to)return to.decode((k(),z).slice(e,r));for(i="";e<r;++e)i+=String.fromCharCode((k(),z)[e>>>0]);return i},tl=(e,r,i)=>{if(2>(i??=0x7fffffff))return 0;var a=r;i=(i-=2)<2*e.length?i/2:e.length;for(var n=0;n<i;++n){var s=e.charCodeAt(n);(k(),E)[r>>>1>>>0]=s,r+=2}return(k(),E)[r>>>1>>>0]=0,r-a},td=e=>2*e.length,tp=(e,r,i)=>{var a="";e>>>=2;for(var n=0;!(n>=r/4);n++){var s=(k(),A)[e+n>>>0];if(!s&&!i)break;a+=String.fromCodePoint(s)}return a},tc=(e,r,i)=>{if(r>>>=0,4>(i??=0x7fffffff))return 0;var a=r;i=a+i-4;for(var n=0;n<e.length;++n){var s=e.codePointAt(n);if(65535<s&&n++,(k(),C)[r>>>2>>>0]=s,(r+=4)+4>i)break}return(k(),C)[r>>>2>>>0]=0,r-a},th=e=>{for(var r=0,i=0;i<e.length;++i)65535<e.codePointAt(i)&&i++,r+=4;return r};function tf(e,r,i){if(e>>>=0,r>>>=0,i=ej(i>>>=0),2===r)var a=tu,n=tl,s=td;else a=tp,n=tc,s=th;eY(e,{name:i,Zc:e=>{var i=(k(),A)[e>>>2>>>0];return i=a(e+4,i*r,!0),rq(e),i},ed:(e,a)=>{if("string"!=typeof a)throw new eX(`Cannot pass non-string to C++ string type ${i}`);var o=s(a),u=rW(4+o+r);return(k(),A)[u>>>2>>>0]=o/r,n(a,u+4,o+r),null!==e&&e.push(rq,u),u},dd:e5,gd(e){rq(e)}})}function tm(e,r){eY(e>>>=0,{Kd:!0,name:r=ej(r>>>0),Zc:()=>{},ed:()=>{}})}function tg(e){rV(e>>>0,!a,1,!r,131072,!1),en()}var ty=e=>{if(!w)try{if(e(),!(0<Z))try{n?rL()&&rj(f):J(f)}catch(e){e instanceof V||"unwind"==e||d(0,e)}}catch(e){e instanceof V||"unwind"==e||d(0,e)}},t_=!Atomics.waitAsync||globalThis.navigator?.userAgent&&91>Number((navigator.userAgent.match(/Chrom(e|ium)\/([0-9]+)\./)||[])[2]);function t$(e){e>>>=0,t_||(Atomics.waitAsync((k(),C),e>>>2,e).value.then(tb),e+=128,Atomics.store((k(),C),e>>>2,1))}var tb=()=>ty(()=>{var e=rL();e&&(t$(e),rZ())});function tv(e,r){(e>>>=0)==r>>>0?setTimeout(tb):n?postMessage({md:e,bd:"checkMailbox"}):(e=ei[e])&&e.postMessage({bd:"checkMailbox"})}var tw=[];function tx(e,r,i,a,n){for(r>>>=0,n>>>=0,tw.length=0,i=n>>>3,a=n+a>>>3;i<a;){var s;s=(k(),B)[i++>>>0]?(k(),B)[i++>>>0]:(k(),R)[i++>>>0],tw.push(s)}return(r?iV[r]:iW[e])(...tw)}var tk=()=>{Z=0};function tS(e){e>>>=0,n?postMessage({bd:"cleanupThread",Yd:e}):ea(ei[e])}function tT(e){}var tI=e=>{try{e()}catch(e){L(e)}},tE=0,tz=null,tC=0,tA=[],tO=new Map,tR=new Map,tB=new Map,tM=0,tD=null,tN=[],tP=e=>(function(e){if(!w){if(0===tE){var r=!1,i=!1;e((e=0)=>{if(!w&&(tC=e,r=!0,i)){tE=2,tI(()=>iU(tz)),"u">typeof MainLoop&&MainLoop.Ed&&MainLoop.resume(),e=!1;try{var a,n=(a=(k(),C)[tz+8>>>2>>>0],a=tR.get(a),a=tB.get(a),--Z,a())}catch(r){n=r,e=!0}var s=!1;if(!tz){var o=tD;o&&(tD=null,(e?o.reject:o.resolve)(n),s=!0)}if(e&&!s)throw n}}),i=!0,r||(tE=1,tz=function(){var e=rW(65548),r=e+12;if((k(),A)[e>>>2>>>0]=r,(k(),A)[e+4>>>2>>>0]=r+65536,r=tA[0],!tO.has(r)){var i=tM++;tO.set(r,i),tR.set(i,r)}return r=tO.get(r),(k(),C)[e+8>>>2>>>0]=r,e}(),"u">typeof MainLoop&&MainLoop.Ed&&MainLoop.pause(),tI(()=>iN(tz)))}else 2===tE?(tE=0,tI(iL),rq(tz),tz=null,tN.forEach(ty)):L(`invalid state: ${tE}`);return tC}})(r=>{e().then(r)});function tU(e){return e>>>=0,tP(async()=>e8(await e6(e)))}var tL=[],tq=e=>{var r=tL.length;return tL.push(e),r},tW=(e,r)=>{for(var i=Array(e),a=0;a<e;++a){var n=a,s=(k(),A)[r+4*a>>>2>>>0],o=eZ[s];if(void 0===o)throw e=`parameter ${a}`,r=ej(s=rP(s)),rq(s),new eX(`${e} has unknown type ${r}`);i[n]=o}return i},tV=(e,r,i)=>{var a=[];return e=e(a,i),a.length&&((k(),A)[r>>>2>>>0]=e8(a)),e},tG={},tH=e=>{var r=tG[e];return void 0===r?ej(e):r};function tF(e,r,i){var[a,...n]=tW(e,r>>>0);r=a.ed.bind(a);var s=n.map(e=>e.dd.bind(e));e--;var o={toValue:e6};switch(e=s.map((e,r)=>{var i=`argFromPtr${r}`;return o[i]=e,`${i}(args${r?"+"+8*r:""})`}),i){case 0:var u="toValue(handle)";break;case 2:u="new (toValue(handle))";break;case 3:u="";break;case 1:o.getStringOrSymbol=tH,u="toValue(handle)[getStringOrSymbol(methodName)]"}return u+=`(${e})`,a.Kd||(o.toReturnWire=r,o.emval_returnValue=tV,u=`return emval_returnValue(toReturnWire, destructorsRef, ${u})`),u=`return function (handle, methodName, destructorsRef, args) {
  ${u}
  }`,tq(Object.defineProperty(i=Function(Object.keys(o),u)(...Object.values(o)),"name",{value:u=`methodCaller<(${n.map(e=>e.name)}) => ${a.name}>`}))}function tj(e,r){return r>>>=0,(e=e6(e>>>0))==e6(r)}function tK(e){return(e>>>=0)?(e=tH(e),e8(globalThis[e])):e8(globalThis)}function tZ(r){return e8(e[r=tH(r>>>0)])}function tQ(e,r){return r>>>=0,e8((e=e6(e>>>0))[r=e6(r)])}function tX(e){9<(e>>>=0)&&(e3[e+1]+=1)}function tY(e,r,i,a,n){return tL[e>>>0](r>>>0,i>>>0,a>>>0,n>>>0)}function tJ(e,r,i,a,n){return tY(e>>>0,r>>>0,i>>>0,a>>>0,n>>>0)}function t0(){return e8([])}function t1(e){e=e6(e>>>0);for(var r=Array(e.length),i=0;i<e.length;i++)r[i]=e[i];return e8(r)}function t2(e){return e8(tH(e>>>0))}function t3(){return e8({})}function t4(e){for(var r=e6(e>>>=0);r.length;){var i=r.pop();r.pop()(i)}e4(e)}function t6(e,r,i){r>>>=0,i>>>=0,e=e6(e>>>0),r=e6(r),i=e6(i),e[r]=i}function t8(e,r){e=-0x20000000000000>e||0x20000000000000<e?NaN:Number(e),r>>>=0,e=new Date(1e3*e),(k(),C)[r>>>2>>>0]=e.getUTCSeconds(),(k(),C)[r+4>>>2>>>0]=e.getUTCMinutes(),(k(),C)[r+8>>>2>>>0]=e.getUTCHours(),(k(),C)[r+12>>>2>>>0]=e.getUTCDate(),(k(),C)[r+16>>>2>>>0]=e.getUTCMonth(),(k(),C)[r+20>>>2>>>0]=e.getUTCFullYear()-1900,(k(),C)[r+24>>>2>>>0]=e.getUTCDay(),e=(e.getTime()-Date.UTC(e.getUTCFullYear(),0,1,0,0,0,0))/864e5|0,(k(),C)[r+28>>>2>>>0]=e}var t5=e=>e%4==0&&(e%100!=0||e%400==0),t7=[0,31,60,91,121,152,182,213,244,274,305,335],t9=[0,31,59,90,120,151,181,212,243,273,304,334];function re(e,r){e=-0x20000000000000>e||0x20000000000000<e?NaN:Number(e),r>>>=0,e=new Date(1e3*e),(k(),C)[r>>>2>>>0]=e.getSeconds(),(k(),C)[r+4>>>2>>>0]=e.getMinutes(),(k(),C)[r+8>>>2>>>0]=e.getHours(),(k(),C)[r+12>>>2>>>0]=e.getDate(),(k(),C)[r+16>>>2>>>0]=e.getMonth(),(k(),C)[r+20>>>2>>>0]=e.getFullYear()-1900,(k(),C)[r+24>>>2>>>0]=e.getDay();var i=(t5(e.getFullYear())?t7:t9)[e.getMonth()]+e.getDate()-1|0;(k(),C)[r+28>>>2>>>0]=i,(k(),C)[r+36>>>2>>>0]=-60*e.getTimezoneOffset(),i=new Date(e.getFullYear(),6,1).getTimezoneOffset();var a=new Date(e.getFullYear(),0,1).getTimezoneOffset();e=0|(i!=a&&e.getTimezoneOffset()==Math.min(a,i)),(k(),C)[r+32>>>2>>>0]=e}function rt(e){e>>>=0;var r=new Date((k(),C)[e+20>>>2>>>0]+1900,(k(),C)[e+16>>>2>>>0],(k(),C)[e+12>>>2>>>0],(k(),C)[e+8>>>2>>>0],(k(),C)[e+4>>>2>>>0],(k(),C)[e>>>2>>>0],0),i=(k(),C)[e+32>>>2>>>0],a=r.getTimezoneOffset(),n=new Date(r.getFullYear(),6,1).getTimezoneOffset(),s=new Date(r.getFullYear(),0,1).getTimezoneOffset(),o=Math.min(s,n);return 0>i?(k(),C)[e+32>>>2>>>0]=+(n!=s&&o==a):0<i!=(o==a)&&(n=Math.max(s,n),r.setTime(r.getTime()+6e4*((0<i?o:n)-a))),(k(),C)[e+24>>>2>>>0]=r.getDay(),i=(t5(r.getFullYear())?t7:t9)[r.getMonth()]+r.getDate()-1|0,(k(),C)[e+28>>>2>>>0]=i,(k(),C)[e>>>2>>>0]=r.getSeconds(),(k(),C)[e+4>>>2>>>0]=r.getMinutes(),(k(),C)[e+8>>>2>>>0]=r.getHours(),(k(),C)[e+12>>>2>>>0]=r.getDate(),(k(),C)[e+16>>>2>>>0]=r.getMonth(),(k(),C)[e+20>>>2>>>0]=r.getYear(),BigInt(isNaN(e=r.getTime())?-1:e/1e3)}function rr(e,r,i,a,s,o,u){return n?Q(16,1,e,r,i,a,s,o,u):-52}function ri(e,r,i,a,s,o){if(n)return Q(17,1,e,r,i,a,s,o)}var ra={},rn=()=>performance.timeOrigin+performance.now();function rs(e,r){if(n)return Q(18,1,e,r);if(ra[e]&&(clearTimeout(ra[e].id),delete ra[e]),!r)return 0;var i=setTimeout(()=>{delete ra[e],ty(()=>rK(e,performance.timeOrigin+performance.now()))},r);return ra[e]={id:i,me:r},0}function ro(e,r,i,a){e>>>=0,r>>>=0,i>>>=0,a>>>=0;var n=new Date().getFullYear(),s=new Date(n,0,1).getTimezoneOffset(),o=Math.max(s,n=new Date(n,6,1).getTimezoneOffset());(k(),A)[e>>>2>>>0]=60*o,(k(),C)[r>>>2>>>0]=+(s!=n),e=(r=e=>{var r=Math.abs(e);return`UTC${0<=e?"-":"+"}${String(Math.floor(r/60)).padStart(2,"0")}${String(r%60).padStart(2,"0")}`})(s),r=r(n),n<s?(ta(e,i,17),ta(r,a,17)):(ta(e,a,17),ta(r,i,17))}var ru=()=>Date.now();function rl(e,r,i){return(i>>>=0,0<=e&&3>=e)?(e=Math.round(1e6*(e=0===e?Date.now():performance.timeOrigin+performance.now())),(k(),B)[i>>>3>>>0]=BigInt(e),0):28}var rd=[],rp=(e,r)=>{rd.length=0;for(var i;i=(k(),I)[e++>>>0];){var a=105!=i;r+=(a&=112!=i)&&r%8?4:0,rd.push(112==i?(k(),A)[r>>>2>>>0]:106==i?(k(),B)[r>>>3>>>0]:105==i?(k(),C)[r>>>2>>>0]:(k(),R)[r>>>3>>>0]),r+=a?8:4}return rd};function rc(e,r,i){return e>>>=0,r=rp(r>>>0,i>>>0),iV[e](...r)}function rh(e,r,i){return e>>>=0,r=rp(r>>>0,i>>>0),iV[e](...r)}var rf=()=>{};function rm(e,r){return v(eO(e>>>0,r>>>0))}var rg=()=>{throw Z+=1,"unwind"};function ry(){return 0xffff0000}var r_=()=>navigator.hardwareConcurrency,r$={},rb=e=>{var r;return(r=/\bwasm-function\[\d+\]:(0x[0-9a-f]+)/.exec(e))?+r[1]:(r=/:(\d+):\d+(?:\)|$)/.exec(e))?0x80000000|+r[1]:0},rv=e=>{for(var r of e)(e=rb(r))&&(r$[e]=r)};function rw(){var e=Error().stack.toString().split(`
`);return"Error"==e[0]&&e.shift(),rv(e),r$.sd=rb(e[3]),r$.Ud=e,r$.sd}function rx(e){if(!(e=r$[e>>>0]))return 0;if(r=/^\s+at .*\.wasm\.(.*) \(.*\)$/.exec(e))e=r[1];else if(r=/^\s+at (.*) \(.*\)$/.exec(e))e=r[1];else{if(!(r=/^(.+?)@/.exec(e)))return 0;e=r[1]}rq(rx.td??0),r=tn(e)+1;var r,i=rW(r);return i&&ta(e,i,r),rx.td=i,rx.td}function rk(e){e>>>=0;var r=(k(),I).length;if(e<=r||0xffff0000<e)return!1;for(var i=1;4>=i;i*=2){var a=r*(1+.2/i);a=Math.min(a,e+0x6000000);e:{a=(Math.min(0xffff0000,65536*Math.ceil(Math.max(e,a)/65536))-eu.buffer.byteLength+65535)/65536|0;try{eu.grow(a),P();var n=1;break e}catch{}n=void 0}if(n)return!0}return!1}function rS(e,r,i){if(e>>>=0,r>>>=0,r$.sd==e)var a=r$.Ud;else"Error"==(a=Error().stack.toString().split(`
`))[0]&&a.shift(),rv(a);for(var n=3;a[n]&&rb(a[n])!=e;)++n;for(e=0;e<i&&a[e+n];++e)(k(),C)[r+4*e>>>2>>>0]=rb(a[e+n]);return e}var rT,rI={},rE=()=>{if(!rT){var e,r={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:"./this.program"};for(e in rI)void 0===rI[e]?delete r[e]:r[e]=rI[e];var i=[];for(e in r)i.push(`${e}=${r[e]}`);rT=i}return rT};function rz(e,r){if(n)return Q(19,1,e,r);e>>>=0,r>>>=0;var i,a=0,s=0;for(i of rE()){var o=r+a;(k(),A)[e+s>>>2>>>0]=o,a+=ta(i,o,1/0)+1,s+=4}return 0}function rC(e,r){if(n)return Q(20,1,e,r);e>>>=0,r>>>=0;var i=rE();for(var a of((k(),A)[e>>>2>>>0]=i.length,e=0,i))e+=tn(a)+1;return(k(),A)[r>>>2>>>0]=e,0}function rA(e){return n?Q(21,1,e):52}function rO(e,r,i,a,s){return n?Q(22,1,e,r,i,a,s):52}function rR(e,r,i,a){return n?Q(23,1,e,r,i,a):52}function rB(e,r,i,a){return n?Q(24,1,e,r,i,a):70}var rM=[null,[],[]];function rD(e,r,i,a){if(n)return Q(25,1,e,r,i,a);r>>>=0,i>>>=0,a>>>=0;for(var s=0,o=0;o<i;o++){var u=(k(),A)[r>>>2>>>0],l=(k(),A)[r+4>>>2>>>0];r+=8;for(var d=0;d<l;d++){var p=(k(),I)[u+d>>>0],c=rM[e];0===p||10===p?((1===e?b:v)(eA(c)),c.length=0):c.push(p)}s+=l}return(k(),A)[a>>>2>>>0]=s,0}function rN(e){return e>>>0}n||function(){for(var r=e.numThreads-1;r--;)eo();H.push(async()=>{var e=async function(){if(!n)return Promise.all(ee.map(es))}();F++,await e,0==--F&&j&&(e=j,j=null,e())})}(),n||(eu=new WebAssembly.Memory({initial:256,maximum:65536,shared:!0}),P()),e.wasmBinary&&(c=e.wasmBinary),e.stackSave=()=>r1(),e.stackRestore=e=>rJ(e),e.stackAlloc=e=>r0(e),e.setValue=function(e,r,i="i8"){switch(i.endsWith("*")&&(i="*"),i){case"i1":case"i8":(k(),T)[e>>>0]=r;break;case"i16":(k(),E)[e>>>1>>>0]=r;break;case"i32":(k(),C)[e>>>2>>>0]=r;break;case"i64":(k(),B)[e>>>3>>>0]=BigInt(r);break;case"float":(k(),O)[e>>>2>>>0]=r;break;case"double":(k(),R)[e>>>3>>>0]=r;break;case"*":(k(),A)[e>>>2>>>0]=r;break;default:L(`invalid type for setValue: ${i}`)}},e.getValue=function(e,r="i8"){switch(r.endsWith("*")&&(r="*"),r){case"i1":case"i8":return(k(),T)[e>>>0];case"i16":return(k(),E)[e>>>1>>>0];case"i32":return(k(),C)[e>>>2>>>0];case"i64":return(k(),B)[e>>>3>>>0];case"float":return(k(),O)[e>>>2>>>0];case"double":return(k(),R)[e>>>3>>>0];case"*":return(k(),A)[e>>>2>>>0];default:L(`invalid type for getValue: ${r}`)}},e.UTF8ToString=eO,e.stringToUTF8=ta,e.lengthBytesUTF8=tn;var rP,rU,rL,rq,rW,rV,rG,rH,rF,rj,rK,rZ,rQ,rX,rY,rJ,r0,r1,r2,r3,r4,r6,r8,r5,r7,r9,ie,it,ir,ii,ia,is,io,iu,il,id,ip,ic,ih,im,ig,iy,i_,i$,ib,iv,iw,ix,ik,iS,iT,iI,iE,iz,iC,iA,iO,iR,iB,iM,iD,iN,iP,iU,iL,iq,iW=[X,Y,eT,eR,eB,eM,eD,eN,eP,eU,eL,eq,eW,eV,eG,eH,rr,ri,rs,rz,rC,rA,rO,rR,rB,rD],iV={1124124:(r,i,a,n,s)=>{if(void 0===e||!e.jd)return 1;if((r=eO(Number(r>>>0))).startsWith("./")&&(r=r.substring(2)),!(r=e.jd.get(r)))return 2;if(i=Number(i>>>0),a=Number(a>>>0),n=Number(n>>>0),i+a>r.byteLength)return 3;try{let o=r.subarray(i,i+a);switch(s){case 0:(k(),I).set(o,n>>>0);break;case 1:e.ae?e.ae(n,o):e.Td(n,o);break;default:return 4}return 0}catch{return 4}},1124948:()=>"u">typeof navigator&&navigator.de?1:0,1125020:(r,i,a)=>{e.Dd(r,(k(),I).subarray(i>>>0,i+a>>>0))},1125084:()=>e.ce(),1125126:r=>{e.Cd(r)},1125163:()=>{e.Md()},1125194:()=>{e.Nd()},1125223:()=>{e.Rd()},1125248:r=>e.Ld(r),1125281:r=>e.Pd(r),1125313:(r,i,a)=>{e.rd(Number(r),Number(i),Number(a),!0)},1125376:(r,i,a)=>{e.rd(Number(r),Number(i),Number(a))},1125433:()=>"u">typeof wasmOffsetConverter,1125490:r=>{e.ic("Abs",r,void 0)},1125541:r=>{e.ic("Neg",r,void 0)},1125592:r=>{e.ic("Floor",r,void 0)},1125645:r=>{e.ic("Ceil",r,void 0)},1125697:r=>{e.ic("Reciprocal",r,void 0)},1125755:r=>{e.ic("Sqrt",r,void 0)},1125807:r=>{e.ic("Exp",r,void 0)},1125858:r=>{e.ic("Erf",r,void 0)},1125909:r=>{e.ic("Sigmoid",r,void 0)},1125964:(r,i,a)=>{e.ic("HardSigmoid",r,{alpha:i,beta:a})},1126043:r=>{e.ic("HardSwish",r,void 0)},1126100:r=>{e.ic("Log",r,void 0)},1126151:r=>{e.ic("Sin",r,void 0)},1126202:r=>{e.ic("Cos",r,void 0)},1126253:r=>{e.ic("Tan",r,void 0)},1126304:r=>{e.ic("Asin",r,void 0)},1126356:r=>{e.ic("Acos",r,void 0)},1126408:r=>{e.ic("Atan",r,void 0)},1126460:r=>{e.ic("Sinh",r,void 0)},1126512:r=>{e.ic("Cosh",r,void 0)},1126564:r=>{e.ic("Asinh",r,void 0)},1126617:r=>{e.ic("Acosh",r,void 0)},1126670:r=>{e.ic("Atanh",r,void 0)},1126723:r=>{e.ic("Tanh",r,void 0)},1126775:r=>{e.ic("Not",r,void 0)},1126826:(r,i,a)=>{e.ic("Clip",r,{min:i,max:a})},1126895:r=>{e.ic("Clip",r,void 0)},1126947:(r,i)=>{e.ic("Elu",r,{alpha:i})},1127005:r=>{e.ic("Gelu",r,void 0)},1127057:r=>{e.ic("Relu",r,void 0)},1127109:(r,i)=>{e.ic("LeakyRelu",r,{alpha:i})},1127173:(r,i)=>{e.ic("ThresholdedRelu",r,{alpha:i})},1127243:(r,i)=>{e.ic("Cast",r,{to:i})},1127301:r=>{e.ic("Add",r,void 0)},1127352:r=>{e.ic("Sub",r,void 0)},1127403:r=>{e.ic("Mul",r,void 0)},1127454:r=>{e.ic("Div",r,void 0)},1127505:r=>{e.ic("Pow",r,void 0)},1127556:r=>{e.ic("Equal",r,void 0)},1127609:r=>{e.ic("Greater",r,void 0)},1127664:r=>{e.ic("GreaterOrEqual",r,void 0)},1127726:r=>{e.ic("Less",r,void 0)},1127778:r=>{e.ic("LessOrEqual",r,void 0)},1127837:(r,i,a,n,s)=>{e.ic("ReduceMean",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1128012:(r,i,a,n,s)=>{e.ic("ReduceMax",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1128186:(r,i,a,n,s)=>{e.ic("ReduceMin",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1128360:(r,i,a,n,s)=>{e.ic("ReduceProd",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1128535:(r,i,a,n,s)=>{e.ic("ReduceSum",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1128709:(r,i,a,n,s)=>{e.ic("ReduceL1",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1128882:(r,i,a,n,s)=>{e.ic("ReduceL2",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1129055:(r,i,a,n,s)=>{e.ic("ReduceLogSum",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1129232:(r,i,a,n,s)=>{e.ic("ReduceSumSquare",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1129412:(r,i,a,n,s)=>{e.ic("ReduceLogSumExp",r,{keepDims:!!i,noopWithEmptyAxes:!!a,axes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1129592:r=>{e.ic("Where",r,void 0)},1129645:(r,i,a)=>{e.ic("Transpose",r,{perm:i?Array.from((k(),C).subarray(Number(i)>>>0,Number(a)>>>0)):[]})},1129769:(r,i,a,n)=>{e.ic("DepthToSpace",r,{blocksize:i,mode:eO(a),format:n?"NHWC":"NCHW"})},1129902:(r,i,a,n)=>{e.ic("DepthToSpace",r,{blocksize:i,mode:eO(a),format:n?"NHWC":"NCHW"})},1130035:(r,i,a,n)=>{e.ic("DFT",r,{axis:i,inverse:a,onesided:n})},1130127:(r,i,a,n,s,o,u,l,d,p,c,h,f,m,g)=>{e.ic("ConvTranspose",r,{format:d?"NHWC":"NCHW",autoPad:i,dilations:[a],group:n,kernelShape:[s],pads:[o,u],strides:[l],wIsConst:()=>!!(k(),T)[p>>>0],outputPadding:c?Array.from((k(),C).subarray(Number(c)>>>0,Number(h)>>>0)):[],outputShape:f?Array.from((k(),C).subarray(Number(f)>>>0,Number(m)>>>0)):[],activation:eO(g)})},1130560:(r,i,a,n,s,o,u,l,d,p,c,h,f,m)=>{e.ic("ConvTranspose",r,{format:l?"NHWC":"NCHW",autoPad:i,dilations:Array.from((k(),C).subarray(Number(a)>>>0,(Number(a)>>>0)+2>>>0)),group:n,kernelShape:Array.from((k(),C).subarray(Number(s)>>>0,(Number(s)>>>0)+2>>>0)),pads:Array.from((k(),C).subarray(Number(o)>>>0,(Number(o)>>>0)+4>>>0)),strides:Array.from((k(),C).subarray(Number(u)>>>0,(Number(u)>>>0)+2>>>0)),wIsConst:()=>!!(k(),T)[d>>>0],outputPadding:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],outputShape:h?Array.from((k(),C).subarray(Number(h)>>>0,Number(f)>>>0)):[],activation:eO(m)})},1131221:(r,i,a,n,s,o,u,l,d,p,c,h,f,m,g)=>{e.ic("ConvTranspose",r,{format:d?"NHWC":"NCHW",autoPad:i,dilations:[a],group:n,kernelShape:[s],pads:[o,u],strides:[l],wIsConst:()=>!!(k(),T)[p>>>0],outputPadding:c?Array.from((k(),C).subarray(Number(c)>>>0,Number(h)>>>0)):[],outputShape:f?Array.from((k(),C).subarray(Number(f)>>>0,Number(m)>>>0)):[],activation:eO(g)})},1131654:(r,i,a,n,s,o,u,l,d,p,c,h,f,m)=>{e.ic("ConvTranspose",r,{format:l?"NHWC":"NCHW",autoPad:i,dilations:Array.from((k(),C).subarray(Number(a)>>>0,(Number(a)>>>0)+2>>>0)),group:n,kernelShape:Array.from((k(),C).subarray(Number(s)>>>0,(Number(s)>>>0)+2>>>0)),pads:Array.from((k(),C).subarray(Number(o)>>>0,(Number(o)>>>0)+4>>>0)),strides:Array.from((k(),C).subarray(Number(u)>>>0,(Number(u)>>>0)+2>>>0)),wIsConst:()=>!!(k(),T)[d>>>0],outputPadding:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],outputShape:h?Array.from((k(),C).subarray(Number(h)>>>0,Number(f)>>>0)):[],activation:eO(m)})},1132315:(r,i)=>{e.ic("GlobalAveragePool",r,{format:i?"NHWC":"NCHW"})},1132406:(r,i,a,n,s,o,u,l,d,p,c,h,f,m)=>{e.ic("AveragePool",r,{format:m?"NHWC":"NCHW",auto_pad:i,ceil_mode:a,count_include_pad:n,storage_order:s,dilations:o?Array.from((k(),C).subarray(Number(o)>>>0,Number(u)>>>0)):[],kernel_shape:l?Array.from((k(),C).subarray(Number(l)>>>0,Number(d)>>>0)):[],pads:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],strides:h?Array.from((k(),C).subarray(Number(h)>>>0,Number(f)>>>0)):[]})},1132885:(r,i)=>{e.ic("GlobalAveragePool",r,{format:i?"NHWC":"NCHW"})},1132976:(r,i,a,n,s,o,u,l,d,p,c,h,f,m)=>{e.ic("AveragePool",r,{format:m?"NHWC":"NCHW",auto_pad:i,ceil_mode:a,count_include_pad:n,storage_order:s,dilations:o?Array.from((k(),C).subarray(Number(o)>>>0,Number(u)>>>0)):[],kernel_shape:l?Array.from((k(),C).subarray(Number(l)>>>0,Number(d)>>>0)):[],pads:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],strides:h?Array.from((k(),C).subarray(Number(h)>>>0,Number(f)>>>0)):[]})},1133455:(r,i)=>{e.ic("GlobalMaxPool",r,{format:i?"NHWC":"NCHW"})},1133542:(r,i,a,n,s,o,u,l,d,p,c,h,f,m)=>{e.ic("MaxPool",r,{format:m?"NHWC":"NCHW",auto_pad:i,ceil_mode:a,count_include_pad:n,storage_order:s,dilations:o?Array.from((k(),C).subarray(Number(o)>>>0,Number(u)>>>0)):[],kernel_shape:l?Array.from((k(),C).subarray(Number(l)>>>0,Number(d)>>>0)):[],pads:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],strides:h?Array.from((k(),C).subarray(Number(h)>>>0,Number(f)>>>0)):[]})},1134017:(r,i)=>{e.ic("GlobalMaxPool",r,{format:i?"NHWC":"NCHW"})},1134104:(r,i,a,n,s,o,u,l,d,p,c,h,f,m)=>{e.ic("MaxPool",r,{format:m?"NHWC":"NCHW",auto_pad:i,ceil_mode:a,count_include_pad:n,storage_order:s,dilations:o?Array.from((k(),C).subarray(Number(o)>>>0,Number(u)>>>0)):[],kernel_shape:l?Array.from((k(),C).subarray(Number(l)>>>0,Number(d)>>>0)):[],pads:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],strides:h?Array.from((k(),C).subarray(Number(h)>>>0,Number(f)>>>0)):[]})},1134579:(r,i,a,n,s)=>{e.ic("Gemm",r,{alpha:i,beta:a,transA:n,transB:s})},1134683:r=>{e.ic("MatMul",r,void 0)},1134737:(r,i,a,n)=>{e.ic("ArgMax",r,{keepDims:!!i,selectLastIndex:!!a,axis:n})},1134845:(r,i,a,n)=>{e.ic("ArgMin",r,{keepDims:!!i,selectLastIndex:!!a,axis:n})},1134953:(r,i)=>{e.ic("Softmax",r,{axis:i})},1135016:(r,i)=>{e.ic("Concat",r,{axis:i})},1135076:(r,i,a,n,s)=>{e.ic("Split",r,{axis:i,numOutputs:a,splitSizes:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1135232:r=>{e.ic("Expand",r,void 0)},1135286:(r,i)=>{e.ic("Gather",r,{axis:Number(i)})},1135357:(r,i)=>{e.ic("GatherElements",r,{axis:Number(i)})},1135436:(r,i)=>{e.ic("GatherND",r,{batch_dims:Number(i)})},1135515:(r,i,a,n,s,o,u,l,d,p,c)=>{e.ic("Resize",r,{antialias:i,axes:a?Array.from((k(),C).subarray(Number(a)>>>0,Number(n)>>>0)):[],coordinateTransformMode:eO(s),cubicCoeffA:o,excludeOutside:u,extrapolationValue:l,keepAspectRatioPolicy:eO(d),mode:eO(p),nearestMode:eO(c)})},1135877:(r,i,a,n,s,o,u)=>{e.ic("Slice",r,{starts:i?Array.from((k(),C).subarray(Number(i)>>>0,Number(a)>>>0)):[],ends:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[],axes:o?Array.from((k(),C).subarray(Number(o)>>>0,Number(u)>>>0)):[]})},1136141:r=>{e.ic("Tile",r,void 0)},1136193:(r,i,a)=>{e.ic("InstanceNormalization",r,{epsilon:i,format:a?"NHWC":"NCHW"})},1136307:(r,i,a)=>{e.ic("InstanceNormalization",r,{epsilon:i,format:a?"NHWC":"NCHW"})},1136421:r=>{e.ic("Range",r,void 0)},1136474:(r,i)=>{e.ic("Einsum",r,{equation:eO(i)})},1136555:(r,i,a,n,s)=>{e.ic("Pad",r,{mode:i,value:a,pads:n?Array.from((k(),C).subarray(Number(n)>>>0,Number(s)>>>0)):[]})},1136698:(r,i,a,n,s,o)=>{e.ic("BatchNormalization",r,{epsilon:i,momentum:a,spatial:!!s,trainingMode:!!n,format:o?"NHWC":"NCHW"})},1136867:(r,i,a,n,s,o)=>{e.ic("BatchNormalization",r,{epsilon:i,momentum:a,spatial:!!s,trainingMode:!!n,format:o?"NHWC":"NCHW"})},1137036:(r,i,a)=>{e.ic("CumSum",r,{exclusive:Number(i),reverse:Number(a)})},1137133:(r,i,a)=>{e.ic("DequantizeLinear",r,{axis:i,blockSize:a})},1137223:(r,i,a,n,s)=>{e.ic("GridSample",r,{align_corners:i,mode:eO(a),padding_mode:eO(n),format:s?"NHWC":"NCHW"})},1137393:(r,i,a,n,s)=>{e.ic("GridSample",r,{align_corners:i,mode:eO(a),padding_mode:eO(n),format:s?"NHWC":"NCHW"})},1137563:(r,i)=>{e.ic("ScatterND",r,{reduction:eO(i)})},1137648:(r,i,a,n,s,o,u,l,d)=>{e.ic("Attention",r,{numHeads:i,isUnidirectional:a,maskFilterValue:n,scale:s,doRotary:o,qkvHiddenSizes:u?Array.from((k(),C).subarray(Number(l)>>>0,Number(l)+u>>>0)):[],pastPresentShareBuffer:!!d})},1137920:r=>{e.ic("BiasAdd",r,void 0)},1137975:r=>{e.ic("BiasSplitGelu",r,void 0)},1138036:r=>{e.ic("FastGelu",r,void 0)},1138092:(r,i,a,n,s,o,u,l,d,p,c,h,f,m,g,y)=>{e.ic("Conv",r,{format:h?"NHWC":"NCHW",auto_pad:i,dilations:a?Array.from((k(),C).subarray(Number(a)>>>0,Number(n)>>>0)):[],group:s,kernel_shape:o?Array.from((k(),C).subarray(Number(o)>>>0,Number(u)>>>0)):[],pads:l?Array.from((k(),C).subarray(Number(l)>>>0,Number(d)>>>0)):[],strides:p?Array.from((k(),C).subarray(Number(p)>>>0,Number(c)>>>0)):[],w_is_const:()=>!!(k(),T)[Number(f)>>>0],activation:eO(m),activation_params:g?Array.from((k(),O).subarray(Number(g)>>>0,Number(y)>>>0)):[]})},1138676:r=>{e.ic("Gelu",r,void 0)},1138728:(r,i,a,n,s,o,u,l,d)=>{e.ic("GroupQueryAttention",r,{numHeads:i,kvNumHeads:a,scale:n,softcap:s,doRotary:o,rotaryInterleaved:u,smoothSoftmax:l,localWindowSize:d})},1138945:(r,i,a,n)=>{e.ic("LayerNormalization",r,{axis:i,epsilon:a,simplified:!!n})},1139056:(r,i,a,n)=>{e.ic("LayerNormalization",r,{axis:i,epsilon:a,simplified:!!n})},1139167:(r,i,a,n,s,o)=>{e.ic("MatMulNBits",r,{k:i,n:a,accuracyLevel:n,bits:s,blockSize:o})},1139294:(r,i,a,n,s,o)=>{e.ic("MultiHeadAttention",r,{numHeads:i,isUnidirectional:a,maskFilterValue:n,scale:s,doRotary:o})},1139453:(r,i)=>{e.ic("QuickGelu",r,{alpha:i})},1139517:(r,i,a,n,s)=>{e.ic("RotaryEmbedding",r,{interleaved:!!i,numHeads:a,rotaryEmbeddingDim:n,scale:s})},1139656:(r,i,a)=>{e.ic("SkipLayerNormalization",r,{epsilon:i,simplified:!!a})},1139758:(r,i,a)=>{e.ic("SkipLayerNormalization",r,{epsilon:i,simplified:!!a})},1139860:(r,i,a,n)=>{e.ic("GatherBlockQuantized",r,{gatherAxis:i,quantizeAxis:a,blockSize:n})},1139981:r=>{e.Qd(r)},1140015:(r,i)=>e.Sd(Number(r),Number(i),e.hd.Vd,e.hd.errors)};function iG(r,i,a){return tP(async()=>{await e.Od(Number(r),Number(i),Number(a))})}function iH(){return"u">typeof wasmOffsetConverter}function iF(e,r,i,a){var n=r1();try{return io(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function ij(e,r,i){var a=r1();try{return ia(e,r,i)}catch(e){if(rJ(a),e!==e+0)throw e;rQ(1,0)}}function iK(e){var r=r1();try{ir(e)}catch(e){if(rJ(r),e!==e+0)throw e;rQ(1,0)}}function iZ(e,r){var i=r1();try{return r5(e,r)}catch(e){if(rJ(i),e!==e+0)throw e;rQ(1,0)}}function iQ(e,r,i){var a=r1();try{r8(e,r,i)}catch(e){if(rJ(a),e!==e+0)throw e;rQ(1,0)}}function iX(e,r,i,a){var n=r1();try{return ic(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function iY(e,r){var i=r1();try{iu(e,r)}catch(e){if(rJ(i),e!==e+0)throw e;rQ(1,0)}}function iJ(e,r,i,a,n,s,o){var u=r1();try{return is(e,r,i,a,n,s,o)}catch(e){if(rJ(u),e!==e+0)throw e;rQ(1,0)}}function i0(e,r,i,a,n,s){var o=r1();try{r7(e,r,i,a,n,s)}catch(e){if(rJ(o),e!==e+0)throw e;rQ(1,0)}}function i1(e,r,i,a){var n=r1();try{ie(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function i2(e,r,i,a,n){var s=r1();try{ii(e,r,i,a,n)}catch(e){if(rJ(s),e!==e+0)throw e;rQ(1,0)}}function i3(e,r,i,a,n,s,o){var u=r1();try{id(e,r,i,a,n,s,o)}catch(e){if(rJ(u),e!==e+0)throw e;rQ(1,0)}}function i4(e,r,i,a,n,s,o){var u=r1();try{ip(e,r,i,a,n,s,o)}catch(e){if(rJ(u),e!==e+0)throw e;rQ(1,0)}}function i6(e,r,i,a,n,s,o,u){var l=r1();try{iy(e,r,i,a,n,s,o,u)}catch(e){if(rJ(l),e!==e+0)throw e;rQ(1,0)}}function i8(e,r,i,a,n){var s=r1();try{return il(e,r,i,a,n)}catch(e){if(rJ(s),e!==e+0)throw e;rQ(1,0)}}function i5(e,r,i){var a=r1();try{return it(e,r,i)}catch(e){if(rJ(a),e!==e+0)throw e;rQ(1,0)}}function i7(e,r,i,a,n,s,o,u){var l=r1();try{i_(e,r,i,a,n,s,o,u)}catch(e){if(rJ(l),e!==e+0)throw e;rQ(1,0)}}function i9(e,r,i,a,n,s,o,u,l,d,p,c){var h=r1();try{ih(e,r,i,a,n,s,o,u,l,d,p,c)}catch(e){if(rJ(h),e!==e+0)throw e;rQ(1,0)}}function ae(e,r,i){var a=r1();try{return i$(e,r,i)}catch(e){if(rJ(a),e!==e+0)throw e;return rQ(1,0),0n}}function at(e,r,i,a,n,s,o,u,l){var d=r1();try{r9(e,r,i,a,n,s,o,u,l)}catch(e){if(rJ(d),e!==e+0)throw e;rQ(1,0)}}function ar(e){var r=r1();try{return ib(e)}catch(e){if(rJ(r),e!==e+0)throw e;rQ(1,0)}}function ai(e,r){var i=r1();try{return iM(e,r)}catch(e){if(rJ(i),e!==e+0)throw e;return rQ(1,0),0n}}function aa(e,r,i,a){var n=r1();try{return iv(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function an(e,r,i,a,n,s,o){var u=r1();try{iD(e,r,i,a,n,s,o)}catch(e){if(rJ(u),e!==e+0)throw e;rQ(1,0)}}function as(e){var r=r1();try{return iw(e)}catch(e){if(rJ(r),e!==e+0)throw e;return rQ(1,0),0n}}function ao(e,r,i,a,n){var s=r1();try{return iE(e,r,i,a,n)}catch(e){if(rJ(s),e!==e+0)throw e;rQ(1,0)}}function au(e,r,i,a,n,s){var o=r1();try{return iz(e,r,i,a,n,s)}catch(e){if(rJ(o),e!==e+0)throw e;rQ(1,0)}}function al(e,r,i,a,n,s){var o=r1();try{return im(e,r,i,a,n,s)}catch(e){if(rJ(o),e!==e+0)throw e;rQ(1,0)}}function ad(e,r,i,a,n,s){var o=r1();try{return iC(e,r,i,a,n,s)}catch(e){if(rJ(o),e!==e+0)throw e;rQ(1,0)}}function ap(e,r,i,a,n,s,o,u){var l=r1();try{return ig(e,r,i,a,n,s,o,u)}catch(e){if(rJ(l),e!==e+0)throw e;rQ(1,0)}}function ac(e,r,i,a,n){var s=r1();try{return iA(e,r,i,a,n)}catch(e){if(rJ(s),e!==e+0)throw e;return rQ(1,0),0n}}function ah(e,r,i,a){var n=r1();try{return iO(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function af(e,r,i,a){var n=r1();try{return iR(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function am(e,r,i,a,n,s,o,u,l,d,p,c){var h=r1();try{return iB(e,r,i,a,n,s,o,u,l,d,p,c)}catch(e){if(rJ(h),e!==e+0)throw e;rQ(1,0)}}function ag(e,r,i,a,n,s,o,u,l,d,p){var c=r1();try{iT(e,r,i,a,n,s,o,u,l,d,p)}catch(e){if(rJ(c),e!==e+0)throw e;rQ(1,0)}}function ay(e,r,i,a,n,s,o,u,l,d,p,c,h,f,m,g){var y=r1();try{iI(e,r,i,a,n,s,o,u,l,d,p,c,h,f,m,g)}catch(e){if(rJ(y),e!==e+0)throw e;rQ(1,0)}}function a_(e,r,i){var a=r1();try{return ix(e,r,i)}catch(e){if(rJ(a),e!==e+0)throw e;rQ(1,0)}}function a$(e,r,i){var a=r1();try{return ik(e,r,i)}catch(e){if(rJ(a),e!==e+0)throw e;rQ(1,0)}}function ab(e,r,i,a){var n=r1();try{iS(e,r,i,a)}catch(e){if(rJ(n),e!==e+0)throw e;rQ(1,0)}}function av(){if(0<F)j=av;else if(n)m?.(e),U();else{for(;0<H.length;)H.shift()(e);0<F?j=av:(e.calledRun=!0,w||(U(),m?.(e)))}}return n||(iq=await W(),av()),e.PTR_SIZE=4,N?e:new Promise((e,r)=>{m=e,g=r})}j(ex,{default:()=>eS});var eS,eT,eI,eE,ez,eC,eA,eO,eR,eB,eM,eD,eN,eP,eU,eL,eq,eW,eV,eG,eH,eF,ej,eK,eZ,eQ,eX,eY,eJ,e0,e1,e2,e3,e4,e6,e8,e5,e7,e9,te,tt,tr,ti,ta,tn,ts,to,tu,tl,td,tp,tc,th,tf,tm,tg,ty,t_,t$,tb,tv,tw,tx,tk,tS,tT,tI,tE,tz,tC,tA,tO,tR,tB,tM,tD,tN,tP,tU,tL,tq,tW,tV,tG,tH,tF,tj,tK,tZ,tQ,tX,tY,tJ,t0,t1,t2,t3,t4,t6,t8,t5,t7,t9,re,rt,rr,ri,ra,rn,rs,ro,ru,rl,rd,rp,rc,rh,rf,rm,rg,ry,r_,r$,rb,rv,rw,rx,rk,rS,rT,rI,rE,rz,rC,rA,rO,rR,rB,rM,rD,rN,rP,rU,rL,rq,rW,rV,rG,rH,rF,rj,rK,rZ,rQ,rX,rY,rJ,r0,r1,r2,r3,r4,r6,r8,r5,r7,r9,ie,it,ir,ii,ia,is,io,iu,il,id,ip,ic,ih,im,ig,iy,i_,i$,ib,iv,iw,ix,ik,iS,iT,iI,iE,iz,iC,iA,iO,iR,iB,iM,iD,iN,iP,iU,iL,iq,iW,iV,iG,iH,iF,ij,iK,iZ,iQ,iX,iY,iJ,i0,i1,i2,i3,i4,i6,i8,i5,i7,i9,ae,at,ar,ai,aa,an,as,ao,au,al,ad,ap,ac,ah,af,am,ag,ay,a_,a$,ab,av,aw,ax,ak,aS,aT,aI,aE,az,aC,aA,aO,aR,aB,aM,aD,aN,aP,aU,aL,aq,aW,aV,aG,aH,aF,aj,aK,aZ,aQ,aX,aY,aJ,a0,a1,a2,a3,a4,a6,a8,a5,a7,a9,ne,nt,nr,ni,na,nn,ns,no,nu,nl,nd,np,nc,nh,nf,nm,ng,ny,n_,n$,nb,nv,nw,nx,nk,nS,nT,nI,nE,nz,nC,nA,nO,nR,nB,nM,nD,nN,nP,nU,nL,nq,nW,nV,nG,nH,nF,nj,nK,nZ,nQ,nX,nY,nJ,n0,n1,n2,n3,n4,n6,n8,n5,n7,n9,se,st,sr,si,sa,sn,ss,so,su,sl,sd,sp,sc,sh,sf,sm,sg,sy,s_,s$,sb,sv,sw,sx,sk,sS,sT,sI,sE,sz,sC,sA,sO,sR,sB,sM,sD,sN,sP,sU,sL,sq,sW,sV,sG,sH,sF,sj,sK,sZ,sQ,sX,sY,sJ,s0,s1,s2,s3,s4,s6,s8,s5,s7,s9,oe,ot,or,oi,oa,on,os,oo,ou,ol,od,op,oc,oh,of,om,og,oy,o_,o$,ob,ov,ow,ox,ok,oS,oT,oI,oE,oz,oC,oA,oO,oR,oB,oM,oD,oN,oP,oU,oL,oq,oW,oV,oG,oH,oF,oj,oK,oZ,oQ,oX,oY,oJ,o0,o1,o2,o3,o4,o6,o8=F(()=>{eS=ek,globalThis.self?.name?.startsWith("em-pthread")&&ek()}),o5=F(()=>{ey(),eT=typeof location>"u"?void 0:location.origin,eI=!0,URL,eE=new URL(new i.U(i(4359)).href,eT).href,ez=()=>{if(eE&&!eE.startsWith("blob:"))return eE.substring(0,eE.lastIndexOf("/")+1)},eC=(e,r)=>{try{let i=r??eE;return(i?new URL(e,i):new URL(e)).origin===eT}catch{return!1}},eA=(e,r)=>{let i=r??eE;try{return(i?new URL(e,i):new URL(e)).href}catch{return}},eO=(e,r)=>`${r??"./"}${e}`,eR=async e=>{let r=await (await fetch(e,{credentials:"same-origin"})).blob();return URL.createObjectURL(r)},eB=async e=>(await import(e)).default,eM=(ew(),Z(e_)).default,eD=async()=>{if(!eE)throw Error("Failed to load proxy worker: cannot determine the script source URL.");if(eC(eE))return[void 0,eM()];let e=await eR(eE);return[e,eM(e)]},eN=(o8(),Z(ex)).default,eP=async(e,r,i,a)=>{let n=eN&&!(e||r);if(n){if(eE)n=eC(eE)||a&&!i;else if(a&&!i)n=!0;else throw Error("cannot determine the script source URL.")}if(n)return[void 0,eN];{let a="ort-wasm-simd-threaded.jsep.mjs",n=e??eA(a,r),s=i&&n&&!eC(n,r),o=s?await eR(n):n??eO(a,r);return[s?o:void 0,await eB(o)]}}}),o7=F(()=>{o5(),eL=!1,eq=!1,eW=!1,eV=()=>{if(typeof SharedArrayBuffer>"u")return!1;try{return"u">typeof MessageChannel&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11]))}catch{return!1}},eG=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,30,1,28,0,65,0,253,15,253,12,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,253,186,1,26,11]))}catch{return!1}},eH=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,19,1,17,0,65,1,253,15,65,2,253,15,65,3,253,15,253,147,2,11]))}catch{return!1}},eF=async e=>{if(eL)return Promise.resolve();if(eq)throw Error("multiple calls to 'initializeWebAssembly()' detected.");if(eW)throw Error("previous call to 'initializeWebAssembly()' failed.");eq=!0;let r=e.initTimeout,i=e.numThreads;if(!1!==e.simd){if("relaxed"===e.simd){if(!eH())throw Error("Relaxed WebAssembly SIMD is not supported in the current environment.")}else if(!eG())throw Error("WebAssembly SIMD is not supported in the current environment.")}let a=eV();i>1&&!a&&("u">typeof self&&!self.crossOriginIsolated&&console.warn("env.wasm.numThreads is set to "+i+", but this will not work unless you enable crossOriginIsolated mode. See https://web.dev/cross-origin-isolation-guide/ for more info."),console.warn("WebAssembly multi-threading is not supported in the current environment. Falling back to single-threading."),e.numThreads=i=1);let n=e.wasmPaths,s="string"==typeof n?n:void 0,o=n?.mjs,u=o?.href??o,l=n?.wasm,d=l?.href??l,p=e.wasmBinary,[c,h]=await eP(u,s,i>1,!!p||!!d),f=!1,m=[];if(r>0&&m.push(new Promise(e=>{setTimeout(()=>{f=!0,e()},r)})),m.push(new Promise((e,r)=>{let a={numThreads:i};if(p)a.wasmBinary=p,a.locateFile=e=>e;else if(d||s)a.locateFile=e=>d??s+e;else if(u&&0!==u.indexOf("blob:"))a.locateFile=e=>new URL(e,u).href;else if(c){let e=ez();e&&(a.locateFile=r=>e+r)}h(a).then(r=>{eq=!1,eL=!0,eU=r,e(),c&&URL.revokeObjectURL(c)},e=>{eq=!1,eW=!0,r(e)})})),await Promise.race(m),f)throw Error(`WebAssembly backend initializing failed due to timeout: ${r}ms`)},ej=()=>{if(eL&&eU)return eU;throw Error("WebAssembly is not initialized yet.")}}),o9=F(()=>{o7(),eK=(e,r)=>{let i=ej(),a=i.lengthBytesUTF8(e)+1,n=i._malloc(a);return i.stringToUTF8(e,n,a),r.push(n),n},eZ=(e,r,i,a)=>{if("object"==typeof e&&null!==e){if(i.has(e))throw Error("Circular reference in options");i.add(e)}Object.entries(e).forEach(([e,n])=>{let s=r?r+e:e;if("object"==typeof n)eZ(n,s+".",i,a);else if("string"==typeof n||"number"==typeof n)a(s,n.toString());else if("boolean"==typeof n)a(s,n?"1":"0");else throw Error(`Can't handle extra config type: ${typeof n}`)})},eQ=e=>{let r=ej(),i=r.stackSave();try{let i=r.PTR_SIZE,a=r.stackAlloc(2*i);r._OrtGetLastError(a,a+i);let n=Number(r.getValue(a,4===i?"i32":"i64")),s=r.getValue(a+i,"*"),o=s?r.UTF8ToString(s):"";throw Error(`${e} ERROR_CODE: ${n}, ERROR_MESSAGE: ${o}`)}finally{r.stackRestore(i)}}}),ue=F(()=>{o7(),o9(),eX=(e,r)=>{let i=ej(),a=0,n=[],s=e||{};try{if(e?.logSeverityLevel===void 0)s.logSeverityLevel=2;else if("number"!=typeof e.logSeverityLevel||!Number.isInteger(e.logSeverityLevel)||e.logSeverityLevel<0||e.logSeverityLevel>4)throw Error(`log severity level is not valid: ${e.logSeverityLevel}`);if(e?.logVerbosityLevel===void 0)s.logVerbosityLevel=0;else if("number"!=typeof e.logVerbosityLevel||!Number.isInteger(e.logVerbosityLevel))throw Error(`log verbosity level is not valid: ${e.logVerbosityLevel}`);e?.terminate===void 0&&(s.terminate=!1);let o=0;for(let u of(e?.tag!==void 0&&(o=eK(e.tag,n)),a=i._OrtCreateRunOptions(s.logSeverityLevel,s.logVerbosityLevel,!!s.terminate,o),0===a&&eQ("Can't create run options."),e?.extra!==void 0&&eZ(e.extra,"",new WeakSet,(e,r)=>{let s=eK(e,n),o=eK(r,n);0!==i._OrtAddRunConfigEntry(a,s,o)&&eQ(`Can't set a run config entry: ${e} - ${r}.`)}),r))0!==i._OrtRunOptionsAddActiveLoraAdapter(a,u)&&eQ("Can't add an active LoRA adapter.");return[a,n]}catch(e){throw 0!==a&&i._OrtReleaseRunOptions(a),n.forEach(e=>i._free(e)),e}}}),ut=F(()=>{o7(),o9(),eY=e=>{switch(e){case"disabled":return 0;case"basic":return 1;case"extended":return 2;case"layout":return 3;case"all":return 99;default:throw Error(`unsupported graph optimization level: ${e}`)}},eJ=e=>{switch(e){case"sequential":return 0;case"parallel":return 1;default:throw Error(`unsupported execution mode: ${e}`)}},e0=e=>{e.extra||(e.extra={}),e.extra.session||(e.extra.session={});let r=e.extra.session;r.use_ort_model_bytes_directly||(r.use_ort_model_bytes_directly="1"),e.executionProviders&&e.executionProviders.some(e=>("string"==typeof e?e:e.name)==="webgpu")&&(e.enableMemPattern=!1)},e1=(e,r,i,a)=>{let n=eK(r,a),s=eK(i,a);0!==ej()._OrtAddSessionConfigEntry(e,n,s)&&eQ(`Can't set a session config entry: ${r} - ${i}.`)},e2=async(e,r,i)=>{for(let a of r.executionProviders){let r,n="string"==typeof a?a:a.name,s=[],o;switch(n){case"webnn":if(n="WEBNN",e1(e,"session.disable_quant_qdq","1",i),e1(e,"session.disable_qdq_constant_folding","1",i),"string"!=typeof a){let r=a?.deviceType;r&&e1(e,"deviceType",r,i)}break;case"webgpu":if(n="JS","string"!=typeof a&&a?.preferredLayout){if("NCHW"!==a.preferredLayout&&"NHWC"!==a.preferredLayout)throw Error(`preferredLayout must be either 'NCHW' or 'NHWC': ${a.preferredLayout}`);e1(e,"preferredLayout",a.preferredLayout,i)}break;case"wasm":case"cpu":continue;default:throw Error(`not supported execution provider: ${n}`)}let u=s.length,l=0,d=0;if(u>0){l=ej()._malloc(u*ej().PTR_SIZE),i.push(l),d=ej()._malloc(u*ej().PTR_SIZE),i.push(d);for(let e=0;e<u;e++)ej().setValue(l+e*ej().PTR_SIZE,s[e][0],"*"),ej().setValue(d+e*ej().PTR_SIZE,s[e][1],"*")}if(void 0!==o){let a=ej()._malloc(ej().PTR_SIZE);i.push(a),ej().setValue(a,o[0],"*"),r=await ej()._OrtAppendExecutionProviderV2(e,a,1,l,d,u)}else{let a=eK(n,i);r=await ej()._OrtAppendExecutionProvider(e,a,l,d,u)}0!==r&&eQ(`Can't append execution provider: ${n}.`)}},e3=async e=>{let r=ej(),i=0,a=[],n=e||{};e0(n);try{let e=eY(n.graphOptimizationLevel??"all"),s=eJ(n.executionMode??"sequential"),o="string"==typeof n.logId?eK(n.logId,a):0,u=n.logSeverityLevel??2;if(!Number.isInteger(u)||u<0||u>4)throw Error(`log severity level is not valid: ${u}`);let l=n.logVerbosityLevel??0;if(!Number.isInteger(l)||l<0||l>4)throw Error(`log verbosity level is not valid: ${l}`);let d="string"==typeof n.optimizedModelFilePath?eK(n.optimizedModelFilePath,a):0;if(i=r._OrtCreateSessionOptions(e,!!n.enableCpuMemArena,!!n.enableMemPattern,s,!!n.enableProfiling,0,o,u,l,d),0===i&&eQ("Can't create session options."),n.executionProviders&&await e2(i,n,a),void 0!==n.enableGraphCapture){if("boolean"!=typeof n.enableGraphCapture)throw Error(`enableGraphCapture must be a boolean value: ${n.enableGraphCapture}`);e1(i,"enableGraphCapture",n.enableGraphCapture.toString(),a)}if(n.freeDimensionOverrides)for(let[e,s]of Object.entries(n.freeDimensionOverrides)){if("string"!=typeof e)throw Error(`free dimension override name must be a string: ${e}`);if("number"!=typeof s||!Number.isInteger(s)||s<0)throw Error(`free dimension override value must be a non-negative integer: ${s}`);let n=eK(e,a);0!==r._OrtAddFreeDimensionOverride(i,n,s)&&eQ(`Can't set a free dimension override: ${e} - ${s}.`)}return void 0!==n.extra&&eZ(n.extra,"",new WeakSet,(e,r)=>{e1(i,e,r,a)}),[i,a]}catch(e){throw 0!==i&&0!==r._OrtReleaseSessionOptions(i)&&eQ("Can't release session options."),a.forEach(e=>r._free(e)),e}}}),ur=F(()=>{e4=e=>{switch(e){case"int8":return 3;case"uint8":return 2;case"bool":return 9;case"int16":return 5;case"uint16":return 4;case"int32":return 6;case"uint32":return 12;case"float16":return 10;case"float32":return 1;case"float64":return 11;case"string":return 8;case"int64":return 7;case"uint64":return 13;case"int4":return 22;case"uint4":return 21;default:throw Error(`unsupported data type: ${e}`)}},e6=e=>{switch(e){case 3:return"int8";case 2:return"uint8";case 9:return"bool";case 5:return"int16";case 4:return"uint16";case 6:return"int32";case 12:return"uint32";case 10:return"float16";case 1:return"float32";case 11:return"float64";case 8:return"string";case 7:return"int64";case 13:return"uint64";case 22:return"int4";case 21:return"uint4";default:throw Error(`unsupported data type: ${e}`)}},e8=(e,r)=>{let i=[-1,4,1,1,2,2,4,8,-1,1,2,8,4,8,-1,-1,-1,-1,-1,-1,-1,.5,.5][e],a="number"==typeof r?r:r.reduce((e,r)=>e*r,1);return i>0?Math.ceil(a*i):void 0},e5=e=>{switch(e){case"float16":return"u">typeof Float16Array?Float16Array:Uint16Array;case"float32":return Float32Array;case"uint8":case"bool":return Uint8Array;case"int8":return Int8Array;case"uint16":return Uint16Array;case"int16":return Int16Array;case"int32":return Int32Array;case"float64":return Float64Array;case"uint32":return Uint32Array;case"int64":return BigInt64Array;case"uint64":return BigUint64Array;default:throw Error(`unsupported type: ${e}`)}},e7=e=>{switch(e){case"verbose":return 0;case"info":return 1;case"warning":return 2;case"error":return 3;case"fatal":return 4;default:throw Error(`unsupported logging level: ${e}`)}},e9=e=>"float32"===e||"float16"===e||"int32"===e||"int64"===e||"uint32"===e||"uint8"===e||"bool"===e||"uint4"===e||"int4"===e,te=e=>"float32"===e||"float16"===e||"int32"===e||"int64"===e||"uint32"===e||"uint64"===e||"int8"===e||"uint8"===e||"bool"===e||"uint4"===e||"int4"===e,tt=e=>{switch(e){case"none":return 0;case"cpu":return 1;case"cpu-pinned":return 2;case"texture":return 3;case"gpu-buffer":return 4;case"ml-tensor":return 5;default:throw Error(`unsupported data location: ${e}`)}}}),ui=F(()=>{ey(),tr=async e=>{if("string"!=typeof e)return e instanceof Blob?new Uint8Array(await e.arrayBuffer()):e instanceof Uint8Array?e:new Uint8Array(e);{let r=await fetch(e);if(!r.ok)throw Error(`failed to load external data file: ${e}`);let i=r.headers.get("Content-Length"),a=i?parseInt(i,10):0;if(a<0x40000000)return new Uint8Array(await r.arrayBuffer());{if(!r.body)throw Error(`failed to load external data file: ${e}, no response body.`);let i=r.body.getReader(),n;try{n=new ArrayBuffer(a)}catch(e){if(e instanceof RangeError){let e=Math.ceil(a/65536);n=new WebAssembly.Memory({initial:e,maximum:e}).buffer}else throw e}let s=0;for(;;){let{done:e,value:r}=await i.read();if(e)break;let a=r.byteLength;new Uint8Array(n,s,a).set(r),s+=a}return new Uint8Array(n,0,a)}}}}),ua=F(()=>{ur(),ti=["V","I","W","E","F"],ta=(e,r)=>{console.log(`[${ti[e]},${new Date().toISOString()}]${r}`)},to=(e,r)=>{tn=e,ts=r},tu=(e,r)=>{let i=e7(e);i>=e7(tn)&&ta(i,"function"==typeof r?r():r)},tl=(...e)=>{ts&&tu(...e)}}),un=F(()=>{td=class{static calcMatMulShape(e,r){return e[1]!==r[0]?void 0:[e[0],r[1]]}},tp=class{static calcShape(e,r,i=!1){let a=e.length,n=r.length;if(0===a)return r;if(0===n)return e;let s=Math.max(e.length,r.length),o=Array(s);if(i){if(a<2||n<2)return;let i=td.calcMatMulShape([e[a-2],e[a-1]],[r[n-2],r[n-1]]);if(void 0===i)return;[o[s-2],o[s-1]]=i}for(let u=i?3:1;u<=s;u++){let i=a-u<0?1:e[a-u],l=n-u<0?1:r[n-u];if(i!==l&&i>1&&l>1)return;let d=Math.max(i,l);if(i&&l)o[s-u]=Math.max(i,l);else{if(d>1)return;o[s-u]=0}}return o}static isValidBroadcast(e,r){let i=e.length,a=r.length;if(i>a)return!1;for(let n=1;n<=i;n++)if(1!==e[i-n]&&e[i-n]!==r[a-n])return!1;return!0}},tc=class e{static size(r){return e.getSizeFromDimensionRange(r,0,r.length)}static convertShape(e,r=4){let i=e.length;if(0===i)return[];let a=Array(i),n=i-1;for(;n>=0;){if(e[n]%r==0){a[n]=e[n]/r;break}if(r%e[n]!=0)throw Error("cannot convert shape");a[n]=1,r/=e[n],n--}for(n--;n>=0;n--)a[n]=e[n];return a}static sizeFromDimension(r,i){if(i<0||i>r.length)throw Error(`invalid dimension of ${i} for sizeFromDimension as Tensor has ${r.length} dimensions.`);return e.getSizeFromDimensionRange(r,i,r.length)}static sizeToDimension(r,i){if(i<0||i>r.length)throw Error(`invalid dimension of ${i} for sizeToDimension as Tensor has ${r.length} dimensions.`);return e.getSizeFromDimensionRange(r,0,i)}static getSizeFromDimensionRange(e,r,i){let a=1;for(let n=r;n<i;n++){if(e[n]<0)throw Error("cannot get valid size from specified dimension range. Most likely the range contains negative values in them.");a*=Number(e[n])}return a}static computeStrides(e){let r=e.length;if(0===r)return[];if(1===r)return[1];let i=Array(r);i[r-1]=1,i[r-2]=e[r-1];for(let a=r-3;a>=0;--a)i[a]=i[a+1]*e[a+1];return i}static normalizeAxis(e,r){if(e<-r&&e>=r)throw Error("unsupported axis for this operation.");return e<0?e+r:e}static normalizeAxes(e,r){return e.map(i=>this.normalizeAxis(i,r??e.length))}static sortBasedOnPerm(e,r){return r?r.map(r=>e[r]):e.slice().reverse()}static padShape(e,r){let i=e.length;return e.map((e,a)=>e+r[a]+r[a+i])}static areEqual(e,r){return e.length===r.length&&e.every((e,i)=>e===r[i])}},th=class e{static adjustPoolAttributes(e,r,i,a,n,s){if(!e&&i.length!==r.length-2)throw Error("length of specified kernel shapes should be 2 less than length of input dimensions");if(e)for(let e=0;e<r.length-2;e++)e>=i.length?i.push(r[e+2]):i[e]=r[e+2];for(let e=0;e<i.length;e++)if(e<a.length){if(a[e]<0)throw Error("strides should be greater than or equal to 1")}else a.push(1);for(let e=0;e<i.length;e++)if(e<n.length){if(n[e]<0)throw Error("dilations should be greater than or equal to 1")}else n.push(1);for(let e=0;e<2*i.length;e++)if(e<s.length){if(s[e]<0)throw Error("pad should be greater than or equal to 1")}else s.push(0);for(let e=0;e<i.length;e++){if(i[e]<=0)throw Error("kernel shapes need to be greater than 0");if(s[e]>=i[e]||s[e+i.length]>=i[e])throw Error("pads should be smaller than kernel")}}static adjustPadsBasedOnAutoPad(r,i,a,n,s,o,u){if(u){if(s.length!==2*(r.length-2))throw Error("length of pads should be twice the length of data dimensions");if(i.length!==r.length-2)throw Error("length of strides should be the length of data dimensions");if(n.length!==r.length-2)throw Error("length of kernel shapes should be the length of data dimensions");for(let l=0;l<r.length-2;l++)e.adjustPadAndReturnShape(r[l+(o?1:2)],i[l],a[l],n[l],s,l,l+r.length-2,u)}}static computePoolOutputShape(r,i,a,n,s,o,u,l=0){if(i.length<=0)throw Error("input shape must be of size greater than 0");let d=[i[0],i[1]];return e.computeShapeHelper(r,i,d,a,n,s,o,u,l),d}static computeConvOutputShape(r,i,a,n,s,o,u){if(r.length<=0||i.length<=0)throw Error("invalid input tensor dims or invalid filter tensor dims");let l=[r[0],i[0]];return e.computeShapeHelper(!1,r,l,a,n,s,o,u),l}static computeShapeHelper(r,i,a,n,s,o,u,l,d=0){if(r)for(let e=0;e<i.length-2;e++)a.push(1);else for(let r=0;r<i.length-2;r++)a.push(e.adjustPadAndReturnShape(i[r+2],n[r],s[r],o[r],u,r,r+i.length-2,l,d))}static computeOutputSize(e,r,i,a,n){let s=Math.floor(e/r)+1;return 1===n&&((s=Math.ceil(e/r)+1)-1)*r>=i+a&&(s-=1),s}static adjustPadAndReturnShape(r,i,a,n,s,o,u,l,d=0){let p=a*(n-1)+1;if(!l||"NOTSET"===l)return e.computeOutputSize(r+s[o]+s[u]-p,i,r,s[o],d);switch(l){case"VALID":return s[o]=0,s[u]=0,e.computeOutputSize(r-p,i,r,0,d);case"SAME_LOWER":case"SAME_UPPER":if(1!==a)throw Error("Dilation not supported for SAME_UPPER or SAME_LOWER");{let a=(Math.floor((r+i-1)/i)-1)*i+n-r;return s[o]=Math.floor("SAME_LOWER"===l?(a+1)/2:a/2),s[u]=a-s[o],e.computeOutputSize(r+s[o]+s[u]-p,i,r,s[o],d)}default:throw Error("Unsupported AutoPad type")}}},tf=class{static getShapeOfGemmResult(e,r,i,a,n){let s,o,u;if(2!==e.length||2!==i.length)throw Error("shape need to be of size 2");r?(s=e[1],o=e[0]):(s=e[0],o=e[1]);let l=-1;if(a?(u=i[0],l=1):(u=i[1],l=0),i[l]!==o)throw Error("dimension mismatch");if(s<=0||u<=0||o<=0)throw Error("invalid shape specified");if(n&&!tp.isValidBroadcast(n,[s,u]))throw Error("gemm: invalid bias shape for broadcast");return[s,u,o]}},tm=-34028234663852886e22,tg=34028234663852886e22}),us=F(()=>{ur(),ty=(e,r)=>new(e5(r))(e)}),uo=F(()=>{ur(),ua(),t_=new Map([["float32",32],["float16",16],["int32",32],["uint32",32],["int64",64],["uint64",64],["int8",8],["uint8",8],["int4",4],["uint4",4]]),t$=(e,r)=>{if("int32"===r)return e;let i=t_.get(r);if(!i)throw Error(`WebNN backend does not support data type: ${r}`);let a=i/8;if(e.byteLength%a!=0)throw Error(`Invalid Uint8Array length - must be a multiple of ${a}.`);let n=e.byteLength/a,s=new(e5(r))(e.buffer,e.byteOffset,n);switch(r){case"int64":case"uint64":{let e=new Int32Array(n);for(let r=0;r<n;r++){let i=s[r];if(i>2147483647n||i<-2147483648n)throw Error("Can not convert int64 data to int32 - value out of range.");e[r]=Number(i)}return new Uint8Array(e.buffer)}case"int8":case"uint8":case"uint32":if("uint32"===r&&s.some(e=>e>0x7fffffff))throw Error("Can not convert uint32 data to int32 - value out of range.");return new Uint8Array(Int32Array.from(s,Number).buffer);default:throw Error(`Unsupported data conversion from ${r} to 'int32'`)}},tb=(e,r)=>{if("int32"===r)return e;if(e.byteLength%4!=0)throw Error("Invalid Uint8Array length - must be a multiple of 4 (int32).");let i=e.byteLength/4,a=new Int32Array(e.buffer,e.byteOffset,i);switch(r){case"int64":return new Uint8Array(BigInt64Array.from(a,BigInt).buffer);case"uint64":if(a.some(e=>e<0))throw Error("Can not convert int32 data to uin64 - negative value found.");return new Uint8Array(BigUint64Array.from(a,BigInt).buffer);case"int8":if(a.some(e=>e<-128||e>127))throw Error("Can not convert int32 data to int8 - value out of range.");return new Uint8Array(Int8Array.from(a,Number).buffer);case"uint8":if(a.some(e=>e<0||e>255))throw Error("Can not convert int32 data to uint8 - value out of range.");return Uint8Array.from(a,Number);case"uint32":if(a.some(e=>e<0))throw Error("Can not convert int32 data to uint32 - negative value found.");return new Uint8Array(Uint32Array.from(a,Number).buffer);default:throw Error(`Unsupported data conversion from 'int32' to ${r}`)}},tv=1,tw=()=>tv++,tx=new Map([["int8","int32"],["uint8","int32"],["uint32","int32"],["int64","int32"]]),tk=(e,r)=>{let i=t_.get(e);if(!i)throw Error(`WebNN backend does not support data type: ${e}`);return r.length>0?Math.ceil(r.reduce((e,r)=>e*r)*i/8):0},tS=class{constructor(e){this.isDataConverted=!1;let{sessionId:r,context:i,tensor:a,dataType:n,shape:s,fallbackDataType:o}=e;this.sessionId=r,this.mlContext=i,this.mlTensor=a,this.dataType=n,this.tensorShape=s,this.fallbackDataType=o}get tensor(){return this.mlTensor}get type(){return this.dataType}get fallbackType(){return this.fallbackDataType}get shape(){return this.tensorShape}get byteLength(){return tk(this.dataType,this.tensorShape)}destroy(){tl("verbose",()=>"[WebNN] TensorWrapper.destroy"),this.mlTensor.destroy()}write(e){this.mlContext.writeTensor(this.mlTensor,e)}async read(e){if(!this.fallbackDataType)return e?this.mlContext.readTensor(this.mlTensor,e):this.mlContext.readTensor(this.mlTensor);{let r=tb(new Uint8Array(await this.mlContext.readTensor(this.mlTensor)),this.dataType);return e?void(e instanceof ArrayBuffer?new Uint8Array(e):new Uint8Array(e.buffer,e.byteOffset,e.byteLength)).set(r):new Uint8Array(r).buffer}}canReuseTensor(e,r,i){return this.mlContext===e&&this.dataType===r&&this.tensorShape.length===i.length&&this.tensorShape.every((e,r)=>e===i[r])}setIsDataConverted(e){this.isDataConverted=e}},tT=class{constructor(e,r){this.tensorManager=e,this.wrapper=r}get tensorWrapper(){return this.wrapper}releaseTensor(){this.tensorWrapper&&(this.tensorManager.releaseTensor(this.tensorWrapper),this.wrapper=void 0)}async ensureTensor(e,r,i,a){let n=this.tensorManager.getMLContext(e),s=this.tensorManager.getMLOpSupportLimits(e),o;if(!s?.input.dataTypes.includes(r)){if(!(o=tx.get(r))||!s?.input.dataTypes.includes(o))throw Error(`WebNN backend does not support data type: ${r}`);tl("verbose",()=>`[WebNN] TensorIdTracker.ensureTensor: fallback dataType from ${r} to ${o}`)}if(this.wrapper){if(this.wrapper.canReuseTensor(n,r,i))return this.wrapper.tensor;if(a){if(this.wrapper.byteLength!==tk(r,i))throw Error("Unable to copy data to tensor with different size.");this.activeUpload=new Uint8Array(await this.wrapper.read())}this.tensorManager.releaseTensor(this.wrapper)}let u=typeof MLTensorUsage>"u"?void 0:MLTensorUsage.READ|MLTensorUsage.WRITE;return this.wrapper=await this.tensorManager.getCachedTensor(e,r,i,u,!0,!0,o),a&&this.activeUpload&&(this.wrapper.write(this.activeUpload),this.activeUpload=void 0),this.wrapper.tensor}upload(e){let r=e;if(this.wrapper){if(this.wrapper.fallbackType){if("int32"===this.wrapper.fallbackType)r=t$(e,this.wrapper.type),this.wrapper.setIsDataConverted(!0);else throw Error(`Unsupported fallback data type: ${this.wrapper.fallbackType}`)}if(e.byteLength===this.wrapper.byteLength){this.wrapper.write(r);return}tl("verbose",()=>"Data size does not match tensor size. Releasing tensor."),this.releaseTensor()}this.activeUpload?this.activeUpload.set(r):this.activeUpload=new Uint8Array(r)}async download(e){if(this.activeUpload){let r=this.wrapper?.isDataConverted?tb(this.activeUpload,this.wrapper?.type):this.activeUpload;return e?void(e instanceof ArrayBuffer?new Uint8Array(e).set(r):new Uint8Array(e.buffer,e.byteOffset,e.byteLength).set(r)):r.buffer}if(!this.wrapper)throw Error("Tensor has not been created.");return e?this.wrapper.read(e):this.wrapper.read()}},tI=class{constructor(e){this.backend=e,this.tensorTrackersById=new Map,this.freeTensors=[],this.externalTensors=new Set}getMLContext(e){let r=this.backend.getMLContext(e);if(!r)throw Error("MLContext not found for session.");return r}getMLOpSupportLimits(e){return this.backend.getMLOpSupportLimits(e)}reserveTensorId(){let e=tw();return this.tensorTrackersById.set(e,new tT(this)),e}releaseTensorId(e){let r=this.tensorTrackersById.get(e);r&&(this.tensorTrackersById.delete(e),r.tensorWrapper&&this.releaseTensor(r.tensorWrapper))}async ensureTensor(e,r,i,a,n){tl("verbose",()=>`[WebNN] TensorManager.ensureTensor {tensorId: ${r}, dataType: ${i}, shape: ${a}, copyOld: ${n}}`);let s=this.tensorTrackersById.get(r);if(!s)throw Error("Tensor not found.");return s.ensureTensor(e,i,a,n)}upload(e,r){let i=this.tensorTrackersById.get(e);if(!i)throw Error("Tensor not found.");i.upload(r)}async download(e,r){tl("verbose",()=>`[WebNN] TensorManager.download {tensorId: ${e}, dstBuffer: ${r?.byteLength}}`);let i=this.tensorTrackersById.get(e);if(!i)throw Error("Tensor not found.");return i.download(r)}releaseTensorsForSession(e){for(let r of this.freeTensors)r.sessionId===e&&r.destroy();this.freeTensors=this.freeTensors.filter(r=>r.sessionId!==e)}registerTensor(e,r,i,a){let n=this.getMLContext(e),s=tw(),o=new tS({sessionId:e,context:n,tensor:r,dataType:i,shape:a});return this.tensorTrackersById.set(s,new tT(this,o)),this.externalTensors.add(o),s}async getCachedTensor(e,r,i,a,n,s,o){let u=this.getMLContext(e);for(let[a,n]of this.freeTensors.entries())if(n.canReuseTensor(u,r,i)){tl("verbose",()=>`[WebNN] Reusing tensor {dataType: ${r}, ${o?`fallbackDataType: ${o},`:""} shape: ${i}`);let n=this.freeTensors.splice(a,1)[0];return n.sessionId=e,n}tl("verbose",()=>`[WebNN] MLContext.createTensor {dataType: ${r}, ${o?`fallbackDataType: ${o},`:""} shape: ${i}}`);let l=await u.createTensor({dataType:o??r,shape:i,dimensions:i,usage:a,writable:n,readable:s});return new tS({sessionId:e,context:u,tensor:l,dataType:r,shape:i,fallbackDataType:o})}releaseTensor(e){this.externalTensors.has(e)&&this.externalTensors.delete(e),this.freeTensors.push(e)}},tE=(...e)=>new tI(...e)}),uu=F(()=>{ur(),o7(),us(),uo(),ua(),tz=new Map([[1,"float32"],[10,"float16"],[6,"int32"],[12,"uint32"],[7,"int64"],[13,"uint64"],[22,"int4"],[21,"uint4"],[3,"int8"],[2,"uint8"],[9,"uint8"]]),tC=(e,r)=>{if(e===r)return!0;if(void 0===e||void 0===r)return!1;let i=Object.keys(e).sort(),a=Object.keys(r).sort();return i.length===a.length&&i.every((i,n)=>i===a[n]&&e[i]===r[i])},tA=class{constructor(e){this.tensorManager=tE(this),this.mlContextBySessionId=new Map,this.sessionIdsByMLContext=new Map,this.mlContextCache=[],this.sessionGraphInputs=new Map,this.sessionGraphOutputs=new Map,this.temporaryGraphInputs=[],this.temporaryGraphOutputs=[],this.temporarySessionTensorIds=new Map,this.mlOpSupportLimitsBySessionId=new Map,to(e.logLevel,!!e.debug)}get currentSessionId(){if(void 0===this.activeSessionId)throw Error("No active session");return this.activeSessionId}onRunStart(e){tl("verbose",()=>`[WebNN] onRunStart {sessionId: ${e}}`),this.activeSessionId=e}onRunEnd(e){tl("verbose",()=>`[WebNN] onRunEnd {sessionId: ${e}}`);let r=this.temporarySessionTensorIds.get(e);if(r){for(let e of r)tl("verbose",()=>`[WebNN] releasing temporary tensor {tensorId: ${e}}`),this.tensorManager.releaseTensorId(e);this.temporarySessionTensorIds.delete(e),this.activeSessionId=void 0}}async createMLContext(e){if(e instanceof GPUDevice){let r=this.mlContextCache.findIndex(r=>r.gpuDevice===e);if(-1!==r)return this.mlContextCache[r].mlContext;{let r=await navigator.ml.createContext(e);return this.mlContextCache.push({gpuDevice:e,mlContext:r}),r}}if(void 0===e){let e=this.mlContextCache.findIndex(e=>void 0===e.options&&void 0===e.gpuDevice);if(-1!==e)return this.mlContextCache[e].mlContext;{let e=await navigator.ml.createContext();return this.mlContextCache.push({mlContext:e}),e}}let r=this.mlContextCache.findIndex(r=>tC(r.options,e));if(-1!==r)return this.mlContextCache[r].mlContext;{let r=await navigator.ml.createContext(e);return this.mlContextCache.push({options:e,mlContext:r}),r}}registerMLContext(e,r){this.mlContextBySessionId.set(e,r);let i=this.sessionIdsByMLContext.get(r);i||(i=new Set,this.sessionIdsByMLContext.set(r,i)),i.add(e),this.mlOpSupportLimitsBySessionId.has(e)||this.mlOpSupportLimitsBySessionId.set(e,r.opSupportLimits()),this.temporaryGraphInputs.length>0&&(this.sessionGraphInputs.set(e,this.temporaryGraphInputs),this.temporaryGraphInputs=[]),this.temporaryGraphOutputs.length>0&&(this.sessionGraphOutputs.set(e,this.temporaryGraphOutputs),this.temporaryGraphOutputs=[])}onReleaseSession(e){this.sessionGraphInputs.delete(e),this.sessionGraphOutputs.delete(e);let r=this.mlContextBySessionId.get(e);if(!r)return;this.tensorManager.releaseTensorsForSession(e),this.mlContextBySessionId.delete(e),this.mlOpSupportLimitsBySessionId.delete(e);let i=this.sessionIdsByMLContext.get(r);if(i.delete(e),0===i.size){this.sessionIdsByMLContext.delete(r);let e=this.mlContextCache.findIndex(e=>e.mlContext===r);-1!==e&&this.mlContextCache.splice(e,1)}}getMLContext(e){return this.mlContextBySessionId.get(e)}getMLOpSupportLimits(e){return this.mlOpSupportLimitsBySessionId.get(e)}reserveTensorId(){return this.tensorManager.reserveTensorId()}releaseTensorId(e){tl("verbose",()=>`[WebNN] releaseTensorId {tensorId: ${e}}`),this.tensorManager.releaseTensorId(e)}async ensureTensor(e,r,i,a,n){let s=tz.get(i);if(!s)throw Error(`Unsupported ONNX data type: ${i}`);return this.tensorManager.ensureTensor(e??this.currentSessionId,r,s,a,n)}async createTemporaryTensor(e,r,i){tl("verbose",()=>`[WebNN] createTemporaryTensor {onnxDataType: ${r}, shape: ${i}}`);let a=tz.get(r);if(!a)throw Error(`Unsupported ONNX data type: ${r}`);let n=this.tensorManager.reserveTensorId();await this.tensorManager.ensureTensor(e,n,a,i,!1);let s=this.temporarySessionTensorIds.get(e);return s?s.push(n):this.temporarySessionTensorIds.set(e,[n]),n}uploadTensor(e,r){if(!ej().shouldTransferToMLTensor)throw Error("Trying to upload to a MLTensor while shouldTransferToMLTensor is false");tl("verbose",()=>`[WebNN] uploadTensor {tensorId: ${e}, data: ${r.byteLength}}`),this.tensorManager.upload(e,r)}async downloadTensor(e,r){return this.tensorManager.download(e,r)}createMLTensorDownloader(e,r){return async()=>{let i=await this.tensorManager.download(e);return ty(i,r)}}registerMLTensor(e,r,i,a){let n=tz.get(i);if(!n)throw Error(`Unsupported ONNX data type: ${i}`);let s=this.tensorManager.registerTensor(e,r,n,a);return tl("verbose",()=>`[WebNN] registerMLTensor {tensor: ${r}, dataType: ${n}, dimensions: ${a}} -> {tensorId: ${s}}`),s}registerGraphInput(e){this.temporaryGraphInputs.push(e)}registerGraphOutput(e){this.temporaryGraphOutputs.push(e)}isGraphInput(e,r){let i=this.sessionGraphInputs.get(e);return!!i&&i.includes(r)}isGraphOutput(e,r){let i=this.sessionGraphOutputs.get(e);return!!i&&i.includes(r)}isGraphInputOutputTypeSupported(e,r,i=!0){let a=tz.get(e4(r)),n=this.mlOpSupportLimitsBySessionId.get(e);return!(typeof a>"u")&&(i?!!n?.input.dataTypes.includes(a):!!n?.output.dataTypes.includes(a))}flush(){}}}),ul=F(()=>{}),ud=F(()=>{ua(),ul(),tO=new Map([[64,250],[128,200],[256,200],[512,200],[2048,230],[4096,200],[8192,50],[16384,50],[32768,50],[65536,50],[131072,50],[262144,50],[524288,50],[1048576,50],[2097152,30],[4194304,20],[8388608,10],[0xc00000,10],[0x1000000,10],[0x1900000,15],[0x2000000,22],[0x2a30000,2],[0x3840000,6],[0x4000000,6],[0x8000000,6],[0xa000000,6]]),tR=[],tB=e=>16*Math.ceil(Number(e)/16),tM=e=>{for(let r=0;r<tR.length;r++){let i=tR[r];if(e<=i)return i}return 16*Math.ceil(e/16)},tD=1,tN=()=>tD++,tP=async(e,r,i,a)=>{let n=tB(i),s=e.device.createBuffer({size:n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});try{let o=e.getCommandEncoder();e.endComputePass(),o.copyBufferToBuffer(r,0,s,0,n),e.flush(),await s.mapAsync(GPUMapMode.READ);let u=s.getMappedRange();if(!a)return new Uint8Array(u.slice(0,i));{let e=a();return e.set(new Uint8Array(u,0,i)),e}}finally{s.destroy()}},tU=class{constructor(e){for(let[r]of(this.backend=e,this.storageCache=new Map,this.freeBuffers=new Map,this.freeUniformBuffers=new Map,this.buffersPending=[],this.capturedPendingBuffers=new Map,tO))tR.push(r),this.freeBuffers.set(r,[]),this.freeUniformBuffers.set(r,[]);this.sessionCount=0}upload(e,r){let i=r.buffer,a=r.byteOffset,n=r.byteLength,s=tB(n),o=this.storageCache.get(e);if(!o)throw Error("gpu data for uploading does not exist");if(Number(o.originalSize)!==n)throw Error(`inconsistent data size. gpu data size=${o.originalSize}, data size=${n}`);if(s===n&&a%4==0)this.backend.device.queue.writeBuffer(o.gpuData.buffer,0,i,a,n);else{let e=new Uint8Array(s);e.set(r),this.backend.device.queue.writeBuffer(o.gpuData.buffer,0,e,0,s)}tl("verbose",()=>`[WebGPU] GpuDataManager.upload(id=${e})`)}memcpy(e,r){let i=this.storageCache.get(e);if(!i)throw Error("source gpu data for memcpy does not exist");let a=this.storageCache.get(r);if(!a)throw Error("destination gpu data for memcpy does not exist");if(i.originalSize!==a.originalSize)throw Error("inconsistent source and destination gpu data size");let n=tB(i.originalSize),s=this.backend.getCommandEncoder();this.backend.endComputePass(),s.copyBufferToBuffer(i.gpuData.buffer,0,a.gpuData.buffer,0,n)}registerExternalBuffer(e,r,i){let a;if(i){if(a=i[0],e===i[1])return tl("verbose",()=>`[WebGPU] GpuDataManager.registerExternalBuffer(size=${r}) => id=${a}, buffer is the same, skip.`),a;if(this.backend.capturedCommandList.has(this.backend.currentSessionId))throw Error(`Registering a different external buffer under graph capture mode is not supported yet.
             Please use the previous external buffer!`)}else a=tN();return this.storageCache.set(a,{gpuData:{id:a,type:0,buffer:e},originalSize:r}),tl("verbose",()=>`[WebGPU] GpuDataManager.registerExternalBuffer(size=${r}) => id=${a}, registered.`),a}unregisterExternalBuffer(e){void 0!==e&&(this.storageCache.delete(e),tl("verbose",()=>`[WebGPU] GpuDataManager.unregisterExternalBuffer() => id=${e}`))}create(e,r=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST){let i=tM(e),a,n=(r&GPUBufferUsage.STORAGE)===GPUBufferUsage.STORAGE,s=(r&GPUBufferUsage.UNIFORM)===GPUBufferUsage.UNIFORM;if(n||s){let e=(n?this.freeBuffers:this.freeUniformBuffers).get(i);a=e&&e.length>0?e.pop():this.backend.device.createBuffer({size:i,usage:r})}else a=this.backend.device.createBuffer({size:i,usage:r});let o={id:tN(),type:0,buffer:a};return this.storageCache.set(o.id,{gpuData:o,originalSize:Number(e)}),tl("verbose",()=>`[WebGPU] GpuDataManager.create(size=${e}) => id=${o.id}`),o}get(e){return this.storageCache.get(e)?.gpuData}release(e){let r="bigint"==typeof e?Number(e):e,i=this.storageCache.get(r);if(!i){if(0===this.storageCache.size)return 0;throw Error("releasing data does not exist")}return tl("verbose",()=>`[WebGPU] GpuDataManager.release(id=${r}), gpuDataId=${i.gpuData.id}`),this.storageCache.delete(r),this.buffersPending.push(i.gpuData.buffer),i.originalSize}async download(e,r){let i=this.storageCache.get(Number(e));if(!i)throw Error("data does not exist");await tP(this.backend,i.gpuData.buffer,i.originalSize,r)}refreshPendingBuffers(){if(0!==this.buffersPending.length){if("default"===this.backend.sessionStatus){for(let e of this.buffersPending){let r=tO.get(e.size);if((e.usage&GPUBufferUsage.STORAGE)===GPUBufferUsage.STORAGE){let i=this.freeBuffers.get(e.size)||[];void 0===r||i.length>=r?e.destroy():i.push(e)}else if((e.usage&GPUBufferUsage.UNIFORM)===GPUBufferUsage.UNIFORM){let i=this.freeUniformBuffers.get(e.size)||[];void 0===r||i.length>=r?e.destroy():i.push(e)}else e.destroy()}this.buffersPending=[]}else{let e=this.capturedPendingBuffers.get(this.backend.currentSessionId);for(let r of(e||(e=[],this.capturedPendingBuffers.set(this.backend.currentSessionId,e)),this.buffersPending))e.push(r);this.buffersPending=[]}}}dispose(){this.freeBuffers.forEach(e=>{e.forEach(e=>{e.destroy()})}),this.freeUniformBuffers.forEach(e=>{e.forEach(e=>{e.destroy()})}),this.storageCache.forEach(e=>{e.gpuData.buffer.destroy()}),this.capturedPendingBuffers.forEach(e=>{e.forEach(e=>{e.destroy()})}),this.storageCache=new Map,this.freeBuffers=new Map,this.freeUniformBuffers=new Map,this.capturedPendingBuffers=new Map}onCreateSession(){this.sessionCount+=1}onReleaseSession(e){let r=this.capturedPendingBuffers.get(e);r&&(r.forEach(e=>{e.destroy()}),this.capturedPendingBuffers.delete(e)),this.sessionCount-=1,0===this.sessionCount&&(tl("warning",()=>"[WebGPU] Clearing webgpu buffer cache"),this.storageCache.forEach(e=>{e.gpuData.buffer.destroy()}),this.storageCache=new Map)}},tL=(...e)=>new tU(...e)}),up=F(()=>{tq=class{constructor(e){Object.assign(this,e)}get cacheKey(){return this.key||(this.key=Object.getOwnPropertyNames(this).sort().map(e=>`${this[e]}`).join(";")),this.key}},tW=e=>new tq(e)}),uc=F(()=>{ur(),un(),tV=64,tG=(e,r)=>{if(3===r)throw Error("vec3 has same alignment as vec4, use vec4 instead");switch(Number(e)){case 10:return r>1?`vec${r}<f16>`:"f16";case 1:return r>1?`vec${r}<f32>`:"f32";case 6:return r>1?`vec${r}<i32>`:"i32";case 12:return r>1?`vec${r}<u32>`:"u32";case 7:if(r>1)throw Error("currently not supported vecX of uint64 yet");return["vec2<u32>","i32"];case 13:if(r>1)throw Error("currently not supported vecX of uint64 yet");return["vec2<u32>","u32"];case 9:if(4!==r)throw Error("bool must be vec4");return["u32","vec4<bool>"];case 22:return"i32";case 21:return"u32";default:throw Error(`Unknown data type: ${e}`)}},tH=(e,r=1)=>{let i=tG(e,r);return"string"==typeof i?i:i[0]},tF=(e,r=1)=>{let i=tG(e,r);return"string"==typeof i?i:i[1]},tj=(...e)=>{let r=[];return e.forEach(e=>{0!==e.length&&r.push({type:12,data:e},{type:12,data:tc.computeStrides(e)})}),r},tK=e=>e%4==0?4:e%2==0?2:1,tZ=(e="f32",r,i="0")=>r&&1!==r?`vec${r}<${e}>(${i})`:`${e}(${i})`,tQ=(e,r,i)=>"f32"===e?i:1===r?`f32(${i})`:`vec${r}<f32>(${i})`,tX=(e,r)=>4===r?`(${e}.x + ${e}.y + ${e}.z + ${e}.w)`:2===r?`(${e}.x + ${e}.y)`:3===r?`(${e}.x + ${e}.y + ${e}.z)`:e,tY=(e,r,i,a)=>e.startsWith("uniforms.")&&i>4?"string"==typeof r?"f16"===a?`${e}[(${r}) / 8][(${r}) % 8 / 4][(${r}) % 8 % 4]`:`${e}[(${r}) / 4][(${r}) % 4]`:"f16"===a?`${e}[${Math.floor(r/8)}][${Math.floor(r%8/4)}][${r%8%4}]`:`${e}[${Math.floor(r/4)}][${r%4}]`:i>1?`${e}[${r}]`:e,tJ=(e,r,i,a,n)=>{let s="number"==typeof i,o=s?i:i.length,u=[...Array(o).keys()],l=o<2?"u32":o<=4?`vec${o}<u32>`:`array<u32, ${o}>`,d=tG(r,n),p="string"==typeof d?d:d[1],c={indices:l,value:p,storage:"string"==typeof d?d:d[0],tensor:r},h=e=>"string"==typeof e?e:`${e}u`,f={offsetToIndices:!1,indicesToOffset:!1,broadcastedIndicesToOffset:!1,set:!1,setByIndices:!1,get:!1,getByIndices:!1},m=s?"uniforms.":"",g=`${m}${e}_shape`,y=`${m}${e}_strides`,_="";for(let e=0;e<o-1;e++)_+=`
    let dim${e} = current / ${tY(y,e,o)};
    let rest${e} = current % ${tY(y,e,o)};
    indices[${e}] = dim${e};
    current = rest${e};
    `;_+=`indices[${o-1}] = current;`;let $=o<2?"":`
  fn o2i_${e}(offset: u32) -> ${c.indices} {
    var indices: ${c.indices};
    var current = offset;
    ${_}
    return indices;
  }`,b=[];if(o>=2)for(let e=o-1;e>=0;e--)b.push(`${tY(y,e,o)} * (indices[${e}])`);let v=o<2?"":`
  fn i2o_${e}(indices: ${c.indices}) -> u32 {
    return ${b.join("+")};
  }`,w=(...e)=>0===o?"0u":`${c.indices}(${e.map(h).join(",")})`,x=(e,r)=>o<2?`${e}`:`${tY(e,r,o)}`,k={},S=(r,i)=>(()=>{if(c.storage===c.value)return`${e}[${r}]=${i};`;if("vec2<u32>"===c.storage&&"i32"===c.value)return`${e}[${r}]=vec2<u32>(u32(${i}), select(0u, 0xFFFFFFFFu, ${i} < 0));`;if("vec2<u32>"===c.storage&&"u32"===c.value)return`${e}[${r}]=vec2<u32>(u32(${i}), 0u);`;if("u32"===c.storage&&"vec4<bool>"===c.value)return`${e}[${r}]=dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(${i}));`;throw Error(`not supported combination of storage type ${c.storage} and value type ${c.value} yet`)})(),T=r=>(()=>{if(c.storage===c.value)return`${e}[${r}]`;if("vec2<u32>"===c.storage&&"i32"===c.value)return`i32(${e}[${r}].x)`;if("vec2<u32>"===c.storage&&"u32"===c.value)return`u32(${e}[${r}].x)`;if("u32"===c.storage&&"vec4<bool>"===c.value)return`vec4<bool>(bool(${e}[${r}] & 0xFFu), bool(${e}[${r}] & 0xFF00u), bool(${e}[${r}] & 0xFF0000u), bool(${e}[${r}] & 0xFF000000u))`;throw Error(`not supported combination of storage type ${c.storage} and value type ${c.value} yet`)})(),I=o<2?"":`
  fn get_${e}ByIndices(indices: ${c.indices}) -> ${p} {
    return ${T(`i2o_${e}(indices)`)};
  }`,E=o<2?"":(()=>{let r=u.map(e=>`d${e}: u32`).join(", "),i=u.map(e=>`d${e}`).join(", ");return`
  fn get_${e}(${r}) -> ${p} {
    return get_${e}ByIndices(${w(i)});
  }`})(),z=o<2?"":`
  fn set_${e}ByIndices(indices: ${c.indices}, value: ${p}) {
    ${S(`i2o_${e}(indices)`,"value")}
  }`,C=o<2?"":(()=>{let r=u.map(e=>`d${e}: u32`).join(", "),i=u.map(e=>`d${e}`).join(", ");return`
  fn set_${e}(${r}, value: ${p}) {
    set_${e}ByIndices(${w(i)}, value);
  }`})();return{impl:()=>{let e=[],r=!1;return f.offsetToIndices&&(e.push($),r=!0),f.indicesToOffset&&(e.push(v),r=!0),f.broadcastedIndicesToOffset&&(Object.values(k).forEach(r=>e.push(r)),r=!0),f.set&&(e.push(C),r=!0),f.setByIndices&&(e.push(z),r=!0),f.get&&(e.push(E),r=!0),f.getByIndices&&(e.push(I),r=!0),!s&&r&&e.unshift(`const ${g} = ${c.indices}(${i.join(",")});`,`const ${y} = ${c.indices}(${tc.computeStrides(i).join(",")});`),e.join(`
`)},type:c,offsetToIndices:r=>(f.offsetToIndices=!0,o<2?r:`o2i_${e}(${r})`),indicesToOffset:r=>(f.indicesToOffset=!0,o<2?r:`i2o_${e}(${r})`),broadcastedIndicesToOffset:(r,i)=>{f.broadcastedIndicesToOffset=!0;let a=`${i.name}broadcastedIndicesTo${e}Offset`;if(a in k)return`${a}(${r})`;let n=[];for(let e=o-1;e>=0;e--){let r=i.indicesGet("outputIndices",e+i.rank-o);n.push(`${x(y,e)} * (${r} % ${x(g,e)})`)}return k[a]=`fn ${a}(outputIndices: ${i.type.indices}) -> u32 {
             return ${n.length>0?n.join("+"):"0u"};
           }`,`${a}(${r})`},indices:w,indicesGet:x,indicesSet:(e,r,i)=>o<2?`${e}=${i};`:`${tY(e,r,o)}=${i};`,set:(...r)=>{if(r.length!==o+1)throw Error(`indices length must be ${o}`);let i=r[o];if("string"!=typeof i)throw Error("value must be string");let a=r.slice(0,o).map(h).join(",");return 0===o?S("0u",i):1===o?S(a[0],i):(f.set=!0,f.setByIndices=!0,f.indicesToOffset=!0,`set_${e}(${a}, ${i})`)},setByOffset:S,setByIndices:(r,i)=>o<2?S(r,i):(f.setByIndices=!0,f.indicesToOffset=!0,`set_${e}ByIndices(${r}, ${i});`),get:(...r)=>{if(r.length!==o)throw Error(`indices length must be ${o}`);let i=r.map(h).join(",");return 0===o?T("0u"):1===o?T(i[0]):(f.get=!0,f.getByIndices=!0,f.indicesToOffset=!0,`get_${e}(${i})`)},getByOffset:T,getByIndices:r=>o<2?T(r):(f.getByIndices=!0,f.indicesToOffset=!0,`get_${e}ByIndices(${r})`),usage:a,name:e,strides:y,shape:g,rank:o}},t0=(e,r,i,a=1)=>tJ(e,r,i,"input",a),t1=(e,r,i,a=1)=>tJ(e,r,i,"output",a),t2=(e,r,i)=>tJ(e,r,i,"atomicOutput",1),t3=(e,r,i,a=1)=>tJ(e,r,i,"internal",a),t4=class{constructor(e,r){this.normalizedDispatchGroup=e,this.limits=r,this.internalVariables=[],this.variables=[],this.uniforms=[],this.variableIndex=0}guardAgainstOutOfBoundsWorkgroupSizes(e){return`if (global_idx >= ${"number"==typeof e?`${e}u`:e}) { return; }`}mainStart(e=tV){let r="number"==typeof e?e:e[0],i="number"==typeof e?1:e[1],a="number"==typeof e?1:e[2];if(r>this.limits.maxComputeWorkgroupSizeX||i>this.limits.maxComputeWorkgroupSizeY||a>this.limits.maxComputeWorkgroupSizeZ)throw Error(`workgroup size [${r}, ${i}, ${a}] exceeds the maximum workgroup size [${this.limits.maxComputeWorkgroupSizeX}, ${this.limits.maxComputeWorkgroupSizeY}, ${this.limits.maxComputeWorkgroupSizeZ}].`);if(r*i*a>this.limits.maxComputeInvocationsPerWorkgroup)throw Error(`workgroup size [${r}, ${i}, ${a}] exceeds the maximum workgroup invocations ${this.limits.maxComputeInvocationsPerWorkgroup}.`);let n=1===this.normalizedDispatchGroup[1]&&1===this.normalizedDispatchGroup[2],s=n?`@builtin(global_invocation_id) global_id : vec3<u32>,
    @builtin(workgroup_id) workgroup_id : vec3<u32>,
    @builtin(local_invocation_index) local_idx : u32,
    @builtin(local_invocation_id) local_id : vec3<u32>`:`@builtin(global_invocation_id) global_id : vec3<u32>,
                                             @builtin(local_invocation_id) local_id : vec3<u32>,
    @builtin(local_invocation_index) local_idx : u32,
    @builtin(workgroup_id) workgroup_id : vec3<u32>,
    @builtin(num_workgroups) num_workgroups : vec3<u32>`,o=n?`let global_idx = global_id.x;
         let workgroup_index = workgroup_id.x;`:`let workgroup_index = workgroup_id.z * num_workgroups[0] * num_workgroups[1] +
             workgroup_id.y * num_workgroups[0] + workgroup_id.x;
         let global_idx = workgroup_index * ${r*i*a}u + local_idx;`;return`@compute @workgroup_size(${r}, ${i}, ${a})
  fn main(${s}) {
    ${o}
  `}appendVariableUniforms(e){0!==e.rank&&(e.shape.startsWith("uniforms.")&&this.uniforms.push({name:e.shape.replace("uniforms.",""),type:"u32",length:e.rank}),e.strides.startsWith("uniforms.")&&this.uniforms.push({name:e.strides.replace("uniforms.",""),type:"u32",length:e.rank}))}declareVariable(e,r){if("internal"===e.usage)throw Error("cannot use internal variable with declareVariable(). use registerInternalVariables() instead.");this.variables.push(e),this.appendVariableUniforms(e);let i="input"===e.usage?"read":"read_write",a="atomicOutput"===e.usage?"atomic<i32>":e.type.storage;return`@group(0) @binding(${r}) var<storage, ${i}> ${e.name}: array<${a}>;`}declareVariables(...e){return e.map(e=>this.declareVariable(e,this.variableIndex++)).join(`
`)}registerInternalVariable(e){if("internal"!==e.usage)throw Error("cannot use input or output variable with registerInternalVariable(). use declareVariables() instead.");this.internalVariables.push(e),this.appendVariableUniforms(e)}registerInternalVariables(...e){return e.forEach(e=>this.registerInternalVariable(e)),this}registerUniform(e,r,i=1){return this.uniforms.push({name:e,type:r,length:i}),this}registerUniforms(e){return this.uniforms=this.uniforms.concat(e),this}uniformDeclaration(){if(0===this.uniforms.length)return"";let e=[];for(let{name:r,type:i,length:a}of this.uniforms)if(a&&a>4)"f16"===i?e.push(`@align(16) ${r}:array<mat2x4<${i}>, ${Math.ceil(a/8)}>`):e.push(`${r}:array<vec4<${i}>, ${Math.ceil(a/4)}>`);else{let n=null==a||1===a?i:`vec${a}<${i}>`;e.push(`${r}:${n}`)}return`
      struct Uniforms { ${e.join(", ")} };
      @group(0) @binding(${this.variableIndex}) var<uniform> uniforms: Uniforms;`}get additionalImplementations(){return this.uniformDeclaration()+this.variables.map(e=>e.impl()).join(`
`)+this.internalVariables.map(e=>e.impl()).join(`
`)}get variablesInfo(){if(0===this.uniforms.length)return;let e=e=>[12,10,1,6][["u32","f16","f32","i32"].indexOf(e)];return this.uniforms.map(r=>[e(r.type),r.length??1])}},t6=(e,r)=>new t4(e,r)}),uh=F(()=>{ur(),un(),up(),uc(),t8=(e,r)=>{if(!e||1!==e.length)throw Error("Transpose requires 1 input.");if(0!==r.length&&r.length!==e[0].dims.length)throw Error(`perm size ${r.length} does not match input rank ${e[0].dims.length}`)},t5=(e,r)=>0!==r.length?r:[...Array(e).keys()].reverse(),t7=(e,r)=>tc.sortBasedOnPerm(e,t5(e.length,r)),t9=(e,r,i,a)=>{let n=`fn perm(i: ${a.type.indices}) -> ${i.type.indices} {
    var a: ${i.type.indices};`;for(let i=0;i<r;++i)n+=`a[${e[i]}]=i[${i}];`;return n+"return a;}"},re=(e,r)=>{let i=[],a=[];for(let n=0;n<e.length;++n)1!==e[n]&&i.push(e[n]),1!==e[r[n]]&&a.push(r[n]);return{newShape:i,newPerm:a}},rt=(e,r)=>{let i=0;for(let a=0;a<e.length;++a)if(1!==r[e[a]]){if(e[a]<i)return!1;i=e[a]}return!0},rr=(e,r)=>{let i=e.dataType,a=e.dims.length,n=t5(a,r),s=t7(e.dims,n),o=e.dims,u=s;if(a<2||rt(n,e.dims))return{name:"TransposeCopy",shaderCache:{inputDependencies:["type"]},getRunData:()=>{let r=tc.size(s);return{outputs:[{dims:s,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(r/64/4)},programUniforms:[{type:12,data:Math.ceil(r/4)}]}},getShaderSource:e=>{let r=t0("input",i,o,4),a=t1("output",i,u,4);return`
  ${e.registerUniform("output_size","u32").declareVariables(r,a)}
  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    output[global_idx] = input[global_idx];
  }`}};let{newShape:l,newPerm:d}=re(e.dims,n),p=tc.areEqual(d,[2,3,1]),c=tc.areEqual(d,[3,1,2]);return 2===l.length||p||c?(u=[(o=p?[l[0],l[1]*l[2]]:c?[l[0]*l[1],l[2]]:l)[1],o[0]],{name:"TransposeShared",shaderCache:{inputDependencies:["type"]},getRunData:()=>{let r=tc.size(s);return{outputs:[{dims:s,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(u[1]/16),y:Math.ceil(u[0]/16)},programUniforms:[{type:12,data:r},...tj(o,u)]}},getShaderSource:e=>{let r=t0("a",i,o.length),a=t1("output",i,u.length);return`
  ${e.registerUniform("output_size","u32").declareVariables(r,a)}
  var<workgroup> tile : array<array<${a.type.value}, 17>, 16>;
  ${e.mainStart([16,16,1])}
    let stride = (uniforms.output_shape[1] - 1) / 16 + 1;
    let workgroup_id_x = workgroup_index % stride;
    let workgroup_id_y = workgroup_index / stride;
    let input_col = workgroup_id_y * 16u + local_id.x;
    let input_row = workgroup_id_x * 16u + local_id.y;
    if (input_row < uniforms.a_shape[0] && input_col < uniforms.a_shape[1]) {
      tile[local_id.y][local_id.x] = ${r.getByIndices(`${r.type.indices}(input_row, input_col)`)};
    }
    workgroupBarrier();

    let output_col = workgroup_id_x * 16u + local_id.x;
    let output_row = workgroup_id_y * 16u + local_id.y;
    if (output_row < uniforms.output_shape[0] && output_col < uniforms.output_shape[1]) {
      ${a.setByIndices(`${a.type.indices}(output_row, output_col)`,"tile[local_id.x][local_id.y]")}
    }
  }`}}):{name:"Transpose",shaderCache:{hint:`${r}`,inputDependencies:["rank"]},getRunData:()=>{let r=tc.size(s);return{outputs:[{dims:s,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(r/64)},programUniforms:[{type:12,data:r},...tj(o,u)]}},getShaderSource:e=>{let r=t0("a",i,o.length),s=t1("output",i,u.length);return`
  ${e.registerUniform("output_size","u32").declareVariables(r,s)}

  ${t9(n,a,r,s)}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let indices = ${s.offsetToIndices("global_idx")};
    let aIndices = perm(indices);

    ${s.setByOffset("global_idx",r.getByIndices("aIndices"))}
  }`}}},ri=(e,r)=>{t8(e.inputs,r.perm),e.compute(rr(e.inputs[0],r.perm))},ra=e=>tW({perm:e.perm})}),uf=F(()=>{ur(),un(),uc(),um(),uh(),rn={max:"select(bestValue, candidate, candidate > bestValue)",min:"select(bestValue, candidate, candidate < bestValue)",mean:"bestValue + candidate",sum:"bestValue + candidate",prod:"bestValue * candidate",sumSquare:"bestValue + candidate * candidate",logSumExp:"bestValue + exp(candidate)",l1:"bestValue + abs(candidate)",l2:"bestValue + candidate * candidate",logSum:"bestValue + candidate"},rs={max:"select(bestValue, candidate, candidate > bestValue)",min:"select(bestValue, candidate, candidate < bestValue)",mean:"bestValue + candidate",sum:"bestValue + candidate",prod:"bestValue * candidate",sumSquare:"bestValue + candidate",logSumExp:"bestValue + candidate",l1:"bestValue + candidate",l2:"bestValue + candidate",logSum:"bestValue + candidate"},ro={max:"_A[offset]",min:"_A[offset]",mean:"0",sum:"0",prod:"1",sumSquare:"0",logSumExp:"0",l1:"0",l2:"0",logSum:"0"},ru={max:"bestValue",min:"bestValue",sum:"bestValue",prod:"bestValue",sumSquare:"bestValue",logSumExp:"log(bestValue)",l1:"bestValue",l2:"sqrt(bestValue)",logSum:"log(bestValue)"},rl=(e,r)=>{let i=[];for(let a=r-e;a<r;++a)i.push(a);return i},rd=(e,r)=>{let i=[],a=e.length;for(let n=0;n<a;n++)-1===r.indexOf(n)&&i.push(e[n]);return[i,r.map(r=>e[r])]},rp=(e,r)=>{let i=e.length+r.length,a=[],n=0;for(let s=0;s<i;s++)-1===r.indexOf(s)?a.push(e[n++]):a.push(1);return a},rc=(e,r)=>{for(let i=0;i<e.length;++i)if(e[e.length-i-1]!==r-1-i)return!1;return!0},rh=(e,r)=>{let i=[];if(!rc(e,r)){for(let a=0;a<r;++a)-1===e.indexOf(a)&&i.push(a);e.forEach(e=>i.push(e))}return i},rf=(e,r,i,a,n,s,o)=>{let u=i[0].dims,l=tc.size(s),d=tc.size(o),p=t0("_A",i[0].dataType,u),c=t1("output",n,s),h=64;1===l&&(h=256);let f=`
          var<workgroup> aBestValues : array<f32, ${h}>;
       `;return{name:e,shaderCache:{hint:`${r};${h}`,inputDependencies:["type"]},getShaderSource:e=>`
        ${e.registerUniform("reduceSize","u32").declareVariables(p,c)}
        ${f}
        fn DIV_CEIL(a : u32, b : u32) -> u32 {
          return ((a - 1u) / b + 1u);
         }
         ${e.mainStart(h)}

          let outputIndex = global_idx / ${h};
          let offset = outputIndex * uniforms.reduceSize;

          var bestValue = f32(${ro[a]});
          let Length = uniforms.reduceSize;
          for (var k = local_idx; k < Length; k = k + ${h}) {
           let candidate = f32(${p.getByOffset("offset + k")});
           bestValue = ${rn[a]};
          }
          aBestValues[local_idx] = bestValue;
          workgroupBarrier();

         var reduceSize = min(Length, ${h}u);
         for (var currentSize = reduceSize / 2u; reduceSize > 1u;
             currentSize = reduceSize / 2u) {
           let interval = DIV_CEIL(reduceSize, 2u);
           if (local_idx < currentSize) {
            let candidate = aBestValues[local_idx + interval];
            bestValue = ${rs[a]};
            aBestValues[local_idx] = bestValue;
           }
           reduceSize = interval;
           workgroupBarrier();
         }

         if (local_idx == 0u) {
          ${c.setByOffset("outputIndex",`${"mean"===a?`${c.type.storage}(bestValue / f32(uniforms.reduceSize))`:`${c.type.storage}(${ru[a]})`}`)};
         }
        }`,getRunData:()=>({outputs:[{dims:s,dataType:n}],dispatchGroup:{x:l},programUniforms:[{type:12,data:d}]})}},rm=(e,r,i,a)=>{let n=1===e.inputs.length?i:rz(e.inputs,i),s=n.axes;0!==s.length||n.noopWithEmptyAxes||(s=e.inputs[0].dims.map((e,r)=>r));let o=tc.normalizeAxes(s,e.inputs[0].dims.length),u=o,l=e.inputs[0],d=rh(u,e.inputs[0].dims.length);d.length>0&&(l=e.compute(rr(e.inputs[0],d),{inputs:[0],outputs:[-1]})[0],u=rl(u.length,l.dims.length));let[p,c]=rd(l.dims,u),h=p;n.keepDims&&(h=rp(p,o)),e.compute(rf(r,n.cacheKey,[l],a,e.inputs[0].dataType,h,c),{inputs:[l]})},rg=(e,r)=>{rm(e,"ReduceMeanShared",r,"mean")},ry=(e,r)=>{rm(e,"ReduceL1Shared",r,"l1")},r_=(e,r)=>{rm(e,"ReduceL2Shared",r,"l2")},r$=(e,r)=>{rm(e,"ReduceLogSumExpShared",r,"logSumExp")},rb=(e,r)=>{rm(e,"ReduceMaxShared",r,"max")},rv=(e,r)=>{rm(e,"ReduceMinShared",r,"min")},rw=(e,r)=>{rm(e,"ReduceProdShared",r,"prod")},rx=(e,r)=>{rm(e,"ReduceSumShared",r,"sum")},rk=(e,r)=>{rm(e,"ReduceSumSquareShared",r,"sumSquare")},rS=(e,r)=>{rm(e,"ReduceLogSumShared",r,"logSum")}}),um=F(()=>{ur(),un(),up(),uc(),uf(),rT=e=>{if(!e||0===e.length||e.length>2)throw Error("Reduce op requires 1 or 2 inputs.");if(2===e.length&&1!==e[1].dims.length)throw Error("Invalid axes input dims.")},rI=e=>["","",`var value = ${e.getByIndices("input_indices")};`,""],rE=(e,r,i,a,n,s,o=!1,u=!1)=>{let l=[],d=i[0].dims,p=d.length,c=tc.normalizeAxes(n,p),h=!u&&0===c.length;d.forEach((e,r)=>{h||c.indexOf(r)>=0?o&&l.push(1):l.push(e)});let f=l.length,m=tc.size(l);return{name:e,shaderCache:r,getShaderSource:e=>{let r=[],n=t0("_A",i[0].dataType,p),u=t1("output",s,f),l=a(n,u,c),m=l[2];for(let e=0,i=0;e<p;e++)h||c.indexOf(e)>=0?(o&&i++,m=`for(var j${e}: u32 = 0; j${e} < ${d[e]}; j${e}++) {
                  ${l[2].includes("last_index")?`let last_index = j${e};`:""}
                  ${n.indicesSet("input_indices",e,`j${e}`)}
                  ${m}
                }`):(r.push(`${n.indicesSet("input_indices",e,u.indicesGet("output_indices",i))};`),i++);return`

        ${e.registerUniform("output_size","u32").declareVariables(n,u)}

        ${e.mainStart()}
          ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          var input_indices: ${n.type.indices};
          let output_indices = ${u.offsetToIndices("global_idx")};

          ${r.join(`
`)}
          ${l[0]}       // init ops for reduce max/min
          ${l[1]}
          ${m}
          ${l[3]}
          ${4===l.length?u.setByOffset("global_idx","value"):l.slice(4).join(`
`)}
        }`},getRunData:()=>({outputs:[{dims:l,dataType:s}],dispatchGroup:{x:Math.ceil(m/64)},programUniforms:[{type:12,data:m},...tj(d,l)]})}},rz=(e,r)=>{let i=[];return e[1].dims[0]>0&&e[1].getBigInt64Array().forEach(e=>i.push(Number(e))),tW({axes:i,keepDims:r.keepDims,noopWithEmptyAxes:r.noopWithEmptyAxes})},rC=(e,r,i,a)=>{let n=e.inputs,s=1===n.length?i:rz(n,i);e.compute(rE(r,{hint:s.cacheKey,inputDependencies:["rank"]},[n[0]],s.noopWithEmptyAxes&&0===s.axes.length?rI:a,s.axes,n[0].dataType,s.keepDims,s.noopWithEmptyAxes),{inputs:[0]})},rA=(e,r)=>{rT(e.inputs),rC(e,"ReduceLogSum",r,(e,r)=>[`var value = ${r.type.storage}(0);`,"",`value += ${e.getByIndices("input_indices")};`,"value = log(value);"])},rO=(e,r)=>{rT(e.inputs),rC(e,"ReduceL1",r,(e,r)=>[`var value = ${r.type.storage}(0);`,"",`value += abs(${e.getByIndices("input_indices")});`,""])},rR=(e,r)=>{rT(e.inputs),rC(e,"ReduceL2",r,(e,r)=>[`var t = ${r.type.value}(0); var value = ${r.type.value}(0);`,"",`t = ${e.getByIndices("input_indices")}; value += (t * t);`,"value = sqrt(value);"])},rB=(e,r)=>{rT(e.inputs),rC(e,"ReduceLogSumExp",r,(e,r)=>[`var value = ${r.type.storage}(0);`,"",`value += exp(${e.getByIndices("input_indices")});`,"value = log(value);"])},rM=(e,r)=>{rT(e.inputs),rC(e,"ReduceMax",r,(e,r,i)=>{let a=[];for(let r=0;r<e.rank;r++)(i.indexOf(r)>=0||0===i.length)&&a.push(e.indicesSet("input_indices",r,0));return[`${a.join(`
`)}`,`var value = ${e.getByIndices("input_indices")};`,`value = max(value, ${e.getByIndices("input_indices")});`,""]})},rD=(e,r)=>{rT(e.inputs),rC(e,"ReduceMean",r,(r,i,a)=>{let n=1;for(let i=0;i<r.rank;i++)(a.indexOf(i)>=0||0===a.length)&&(n*=e.inputs[0].dims[i]);return["var sum = f32(0);","",`sum += f32(${r.getByIndices("input_indices")});`,`let value = ${i.type.value}(sum / ${n});`]})},rN=(e,r)=>{rT(e.inputs),rC(e,"ReduceMin",r,(e,r,i)=>{let a=[];for(let r=0;r<e.rank;r++)(i.indexOf(r)>=0||0===i.length)&&a.push(`input_indices[${r}] = 0;`);return[`${a.join(`
`)}`,`var value = ${e.getByIndices("input_indices")};`,`value = min(value, ${e.getByIndices("input_indices")});`,""]})},rP=(e,r)=>{rT(e.inputs),rC(e,"ReduceProd",r,(e,r)=>[`var value = ${r.type.storage}(1);`,"",`value *= ${e.getByIndices("input_indices")};`,""])},rU=(e,r)=>{rT(e.inputs),rC(e,"ReduceSum",r,(e,r)=>[`var value = ${r.type.storage}(0);`,"",`value += ${e.getByIndices("input_indices")};`,""])},rL=(e,r)=>{rT(e.inputs),rC(e,"ReduceSumSquare",r,(e,r)=>[`var t = ${r.type.value}(0); var value = ${r.type.value}(0);`,"",`t = ${e.getByIndices("input_indices")}; value += t * t;`,""])},rq=(e,r,i)=>{if(0===r.length)return i;let a=1,n=1;for(let i=0;i<r.length;i++)-1===r.indexOf(i)?a*=e[i]:n*=e[i];return n<32&&a>1024},rW=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rD(e,r):rg(e,r)},rV=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rO(e,r):ry(e,r)},rG=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rR(e,r):r_(e,r)},rH=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rB(e,r):r$(e,r)},rF=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rM(e,r):rb(e,r)},rj=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rN(e,r):rv(e,r)},rK=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rP(e,r):rw(e,r)},rZ=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rU(e,r):rx(e,r)},rQ=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rL(e,r):rk(e,r)},rX=(e,r)=>{rq(e.inputs[0].dims,r.axes,r.noopWithEmptyAxes)?rA(e,r):rS(e,r)}}),ug=F(()=>{ur(),up(),um(),rY=e=>{if(!e||0===e.length||e.length>2)throw Error("ArgMinMaxOp op requires 1 or 2 inputs.");if(1!==e[0].dataType)throw Error("Invalid input type.")},rJ=(e,r)=>{rY(e.inputs),e.compute(rE("ArgMin",{hint:r.cacheKey,inputDependencies:["rank"]},[e.inputs[0]],(e,i,a)=>{let n=[];for(let r=0;r<e.rank;r++)(a.indexOf(r)>=0||0===a.length)&&n.push(`input_indices[${r}] = 0;`);return[`${n.join(`
`)}`,`var value = ${e.getByIndices("input_indices")};
var best_index : i32 = 0;`,`if (${e.getByIndices("input_indices")} ${r.selectLastIndex>0?"<=":"<"} value) {
         value = ${e.getByIndices("input_indices")};
         best_index = i32(last_index);
       }`,"",i.setByOffset("global_idx","best_index")]},[r.axis],7,r.keepDims),{inputs:[0]})},r0=(e,r)=>{rY(e.inputs),e.compute(rE("argMax",{hint:r.cacheKey,inputDependencies:["rank"]},[e.inputs[0]],(e,i,a)=>{let n=[];for(let r=0;r<e.rank;r++)(a.indexOf(r)>=0||0===a.length)&&n.push(`input_indices[${r}] = 0;`);return[`${n.join(`
`)}`,`var value = ${e.getByIndices("input_indices")};
var best_index : i32 = 0;`,`if (${e.getByIndices("input_indices")} ${r.selectLastIndex>0?">=":">"} value) {
         value = ${e.getByIndices("input_indices")};
         best_index = i32(last_index);
       }`,"",i.setByOffset("global_idx","best_index")]},[r.axis],7,r.keepDims),{inputs:[0]})},r1=e=>tW(e)}),uy=F(()=>{ur(),un(),ul(),uc(),r2=(e,r)=>{let i=e[0],a=e[1],n=e[2],s=e[3],o=e[4],u=e[5];if(o&&u)throw Error("Attention cannot have both past and attention_bias");if(3!==i.dims.length)throw Error('Input "input" must have 3 dimensions');let l=i.dims[0],d=i.dims[1],p=i.dims[2];if(1!==n.dims.length)throw Error('Input "bias" is expected to have 1 dimensions');if(2!==a.dims.length)throw Error('Input "weights" is expected to have 2 dimensions');if(a.dims[0]!==p)throw Error("Input 1 dimension 0 should have same length as dimension 2 of input 0");if(n.dims[0]!==a.dims[1])throw Error('Input "bias" dimension 0 should have same length as dimension 1 of input "weights"');let c=n.dims[0]/3,h=c,f=h;if(r.qkvHiddenSizes.length>0){if(3!==r.qkvHiddenSizes.length)throw Error("qkv_hidden_sizes attribute should have 3 elements");for(let e of r.qkvHiddenSizes)if(e%r.numHeads!=0)throw Error("qkv_hidden_sizes should be divisible by num_heads");c=r.qkvHiddenSizes[0],h=r.qkvHiddenSizes[1],f=r.qkvHiddenSizes[2]}if(c!==h)throw Error("qkv_hidden_sizes first element should be same as the second");if(n.dims[0]!==c+h+f)throw Error('Input "bias" dimension 0 should have same length as sum of Q/K/V hidden sizes');let m=0;if(o){if(h!==f)throw Error('Input "past" expect k_hidden_size == v_hidden_size');if(5!==o.dims.length)throw Error('Input "past" must have 5 dimensions');if(2!==o.dims[0])throw Error('Input "past" first dimension must be 2');if(o.dims[1]!==l)throw Error('Input "past" second dimension must be batch_size');if(o.dims[2]!==r.numHeads)throw Error('Input "past" third dimension must be num_heads');if(o.dims[4]!==h/r.numHeads)throw Error('Input "past" fifth dimension must be k_hidden_size / num_heads');r.pastPresentShareBuffer||(m=o.dims[3])}let g=d+m;if(s)throw Error("Mask not supported");if(o)throw Error("past is not supported");if(u){if(4!==u.dims.length)throw Error('Input "attention_bias" must have 4 dimensions');if(u.dims[0]!==l||u.dims[1]!==r.numHeads||u.dims[2]!==d||u.dims[3]!==g)throw Error('Expect "attention_bias" shape (batch_size, num_heads, sequence_length, total_sequence_length)')}return{batchSize:l,sequenceLength:d,pastSequenceLength:m,kvSequenceLength:d,totalSequenceLength:g,maxSequenceLength:-1,inputHiddenSize:p,hiddenSize:c,vHiddenSize:f,headSize:Math.floor(c/r.numHeads),vHeadSize:Math.floor(f/r.numHeads),numHeads:r.numHeads,isUnidirectional:!1,pastPresentShareBuffer:!1,maskFilterValue:r.maskFilterValue,maskType:0,scale:r.scale,broadcastResPosBias:!1,passPastInKv:!1,qkvFormat:1}},r3=(e,r,i)=>r&&e?`
      let total_sequence_length_input = u32(${r.getByOffset("0")});
      let present_sequence_length = max(total_sequence_length_input, uniforms.past_sequence_length);
      let is_subsequent_prompt: bool = sequence_length > 1 && sequence_length != total_sequence_length_input;
      let is_first_prompt: bool = is_subsequent_prompt == false && sequence_length == total_sequence_length_input;
      total_sequence_length = u32(${e?.getByOffset("batchIdx")}) + 1;
      var past_sequence_length: u32 = 0;
      if (is_first_prompt == false) {
        past_sequence_length = total_sequence_length - sequence_length;
      }
       `:`
    ${i?"let past_sequence_length = uniforms.past_sequence_length":""};
    let present_sequence_length = total_sequence_length;
    `,r4=(e,r,i,a,n,s,o,u)=>{let l=tK(o?1:s),d=64,p=s/l;p<64&&(d=32);let c=[{type:12,data:r},{type:12,data:i},{type:12,data:a},{type:12,data:n},{type:12,data:p},{type:12,data:Math.ceil(s/l/d)}],h=tH(e.dataType,l),f=tF(1,l),m=["type"];return o&&m.push("type"),u&&m.push("type"),{name:"AttentionProbsSoftmax",shaderCache:{hint:`${d};${h};${l}`,inputDependencies:m},getShaderSource:r=>{let i=t1("x",e.dataType,e.dims,l),a=[i],n=o?t0("seq_lens",o.dataType,o.dims):void 0;n&&a.push(n);let s=u?t0("total_sequence_length_input",u.dataType,u.dims):void 0;s&&a.push(s);let p=tF(e.dataType);return`
  var<workgroup> thread_max: array<f32, ${d}>;
  var<workgroup> thread_sum: array<f32, ${d}>;
  ${r.registerUniforms([{name:"batch_size",type:"u32"},{name:"num_heads",type:"u32"},{name:"past_sequence_length",type:"u32"},{name:"sequence_length",type:"u32"},{name:"total_sequence_length",type:"u32"},{name:"elements_per_thread",type:"u32"}]).declareVariables(...a)}
  ${r.mainStart([d,1,1])}
    let batchIdx = workgroup_id.z / uniforms.num_heads;
    let headIdx = workgroup_id.z % uniforms.num_heads;
    let sequence_length = uniforms.sequence_length;
    var total_sequence_length = uniforms.total_sequence_length;
    ${r3(n,s,!1)}
    let local_offset = local_idx * uniforms.elements_per_thread;
    let offset = (global_idx / ${d}) * uniforms.total_sequence_length + local_offset;
    let seq_causal_length = ${o?"u32(past_sequence_length + workgroup_id.y + 1)":"total_sequence_length"};
    var thread_max_vector = ${f}(-3.4028234663852886e+38f);
    for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
      thread_max_vector = max(${f}(x[offset + i]), thread_max_vector);
    }
    thread_max[local_idx] = ${(()=>{switch(l){case 1:return"thread_max_vector";case 2:return"max(thread_max_vector.x, thread_max_vector.y)";case 4:return"max(max(thread_max_vector.x, thread_max_vector.y), max(thread_max_vector.z, thread_max_vector.w))";default:throw Error(`Unsupported components: ${l}`)}})()};
    workgroupBarrier();

    var max_value =  f32(-3.4028234663852886e+38f);
    for (var i = 0u; i < ${d}; i++) {
      max_value = max(thread_max[i], max_value);
    }

    var sum_vector = ${f}(0);
    for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
      sum_vector += exp(${f}(x[offset + i]) - max_value);
    }
    thread_sum[local_idx] = ${(()=>{switch(l){case 1:return"sum_vector";case 2:return"sum_vector.x + sum_vector.y";case 4:return"sum_vector.x + sum_vector.y + sum_vector.z + sum_vector.w";default:throw Error(`Unsupported components: ${l}`)}})()};
    workgroupBarrier();

    var sum: f32 = 0;
    for (var i = 0u; i < ${d}; i++) {
      sum += thread_sum[i];
    }

    if (sum == 0) {
      for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
        x[offset + i] = ${i.type.value}(${p}(1.0) / ${p}(seq_causal_length));
      }
    } else {
      for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
        var f32input = ${f}(x[offset + i]);
        x[offset + i] = ${i.type.value}(exp(f32input - max_value) / sum);
      }
    }
      ${o?`
        for (var total_seq_id: u32 = seq_causal_length; total_seq_id + local_offset < uniforms.total_sequence_length; total_seq_id++) {
          x[offset + total_seq_id] = ${i.type.value}(${p}(0));
        }`:""};
  }`},getRunData:()=>({outputs:[],dispatchGroup:{x:1,y:n,z:r*i},programUniforms:c})}},r6=(e,r,i,a,n,s,o,u,l)=>{let d=o+s.kvSequenceLength,p=[s.batchSize,s.numHeads,s.sequenceLength,d],c=e>1&&a,h=s.kvNumHeads?s.kvNumHeads:s.numHeads,f=c?[s.batchSize,h,d,s.headSize]:void 0,m=s.nReps?s.nReps:1,g=0===s.scale?1/Math.sqrt(s.headSize):s.scale,y=tK(s.headSize),_=s.headSize/y,$={x:Math.ceil(d/12),y:Math.ceil(s.sequenceLength/12),z:s.batchSize*s.numHeads},b=[{type:12,data:s.sequenceLength},{type:12,data:_},{type:12,data:d},{type:12,data:s.numHeads},{type:12,data:s.headSize},{type:1,data:g},{type:12,data:o},{type:12,data:s.kvSequenceLength},{type:12,data:m}],v=c&&a&&tc.size(a.dims)>0,w=["type","type"];v&&w.push("type"),n&&w.push("type"),u&&w.push("type"),l&&w.push("type");let x=[{dims:p,dataType:r.dataType,gpuDataType:0}];return c&&x.push({dims:f,dataType:r.dataType,gpuDataType:0}),{name:"AttentionProbs",shaderCache:{hint:`${y};${void 0!==n};${void 0!==a};${e}`,inputDependencies:w},getRunData:()=>({outputs:x,dispatchGroup:$,programUniforms:b}),getShaderSource:e=>{let s=t0("q",r.dataType,r.dims,y),o=[s,t0("key",i.dataType,i.dims,y)];if(v){let e=t0("past_key",a.dataType,a.dims,y);o.push(e)}n&&o.push(t0("attention_bias",n.dataType,n.dims));let d=u?t0("seq_lens",u.dataType,u.dims):void 0;d&&o.push(d);let h=l?t0("total_sequence_length_input",l.dataType,l.dims):void 0;h&&o.push(h);let g=t1("output",r.dataType,p),_=[g];c&&_.push(t1("present_key",r.dataType,f,y));let $=tF(1,y);return`
  const TILE_SIZE = 12u;

  var<workgroup> tileQ: array<${s.type.storage}, 144>;
  var<workgroup> tileK: array<${s.type.storage}, 144>;
  ${e.registerUniforms([{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"alpha",type:"f32"},{name:"past_sequence_length",type:"u32"},{name:"kv_sequence_length",type:"u32"},{name:"n_reps",type:"u32"}]).declareVariables(...o,..._)}
  ${e.mainStart([12,12,1])}
    // x holds the N and y holds the M
    let headIdx = workgroup_id.z % uniforms.num_heads;
    let kvHeadIdx = ${1===m?"headIdx":"headIdx / uniforms.n_reps"};
    let kv_num_heads = ${1===m?"uniforms.num_heads":"uniforms.num_heads / uniforms.n_reps"};
    let batchIdx = workgroup_id.z / uniforms.num_heads;
    let m = workgroup_id.y * TILE_SIZE;
    let n = workgroup_id.x * TILE_SIZE;
    let sequence_length = uniforms.M;
    var total_sequence_length = uniforms.N;
    ${r3(d,h,!0)}
    let absKvHeadIdx = batchIdx * kv_num_heads + kvHeadIdx;
    let qOffset = workgroup_id.z * uniforms.M * uniforms.K + m * uniforms.K;
    ${v&&c?"let pastKeyOffset = absKvHeadIdx * uniforms.past_sequence_length * uniforms.K;":""};
    let kOffset = absKvHeadIdx * uniforms.kv_sequence_length * uniforms.K;
    ${c?"let presentKeyOffset = absKvHeadIdx * uniforms.N * uniforms.K;":""}
    var value = ${$}(0);
    for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (global_id.y < uniforms.M && w + local_id.x < uniforms.K) {
        tileQ[TILE_SIZE * local_id.y + local_id.x] = q[qOffset + local_id.y * uniforms.K + w + local_id.x];
      }
      if (n + local_id.y < uniforms.N && w + local_id.x < uniforms.K) {
        var idx = TILE_SIZE * local_id.y + local_id.x;
      ${v&&c?`
              if (n + local_id.y < past_sequence_length) {
                tileK[idx] = past_key[pastKeyOffset + (n + local_id.y) * uniforms.K + w + local_id.x];
              } else if (n + local_id.y - past_sequence_length < uniforms.kv_sequence_length) {
                tileK[idx] = key[kOffset + (n + local_id.y - past_sequence_length) * uniforms.K + w + local_id.x];
              }`:`
          if (n + local_id.y < uniforms.kv_sequence_length) {
            tileK[idx] = key[kOffset + (n + local_id.y) * uniforms.K + w + local_id.x];
          }`}
      ${c?`if (n + local_id.y < present_sequence_length) {
        present_key[presentKeyOffset + (n + local_id.y) * uniforms.K + w + local_id.x] = tileK[idx];
      }`:""}
      }
      workgroupBarrier();

      for (var k: u32 = 0u; k < TILE_SIZE && w+k < uniforms.K; k++) {
          value += ${$}(tileQ[TILE_SIZE * local_id.y + k] * tileK[TILE_SIZE * local_id.x + k]);
      }

      workgroupBarrier();
    }

    if (global_id.y < uniforms.M && global_id.x < total_sequence_length) {
      let headOffset = workgroup_id.z * uniforms.M * uniforms.N;
      let outputIdx = headOffset + global_id.y * uniforms.N + global_id.x;
      var sum: f32 = ${(()=>{switch(y){case 1:return"value";case 2:return"value.x + value.y";case 4:return"value.x + value.y + value.z + value.w";default:throw Error(`Unsupported components: ${y}`)}})()};
        output[outputIdx] = ${g.type.value} (sum * uniforms.alpha) + ${n?"attention_bias[outputIdx]":"0.0"};
    }
  }`}}},r8=(e,r,i,a,n,s,o,u)=>{let l=s+n.kvSequenceLength,d=n.nReps?n.nReps:1,p=n.vHiddenSize*d,c=e>1&&a,h=n.kvNumHeads?n.kvNumHeads:n.numHeads,f=c?[n.batchSize,h,l,n.headSize]:void 0,m=[n.batchSize,n.sequenceLength,p],g={x:Math.ceil(n.vHeadSize/12),y:Math.ceil(n.sequenceLength/12),z:n.batchSize*n.numHeads},y=[{type:12,data:n.sequenceLength},{type:12,data:l},{type:12,data:n.vHeadSize},{type:12,data:n.numHeads},{type:12,data:n.headSize},{type:12,data:p},{type:12,data:s},{type:12,data:n.kvSequenceLength},{type:12,data:d}],_=c&&a&&tc.size(a.dims)>0,$=["type","type"];_&&$.push("type"),o&&$.push("type"),u&&$.push("type");let b=[{dims:m,dataType:r.dataType,gpuDataType:0}];return c&&b.push({dims:f,dataType:r.dataType,gpuDataType:0}),{name:"AttentionScore",shaderCache:{hint:`${void 0!==a};${e}`,inputDependencies:$},getRunData:()=>({outputs:b,dispatchGroup:g,programUniforms:y}),getShaderSource:e=>{let n=t0("probs",r.dataType,r.dims),s=[n,t0("v",i.dataType,i.dims)];_&&s.push(t0("past_value",a.dataType,a.dims));let l=o?t0("seq_lens",o.dataType,o.dims):void 0;o&&s.push(l);let p=u?t0("total_sequence_length_input",u.dataType,u.dims):void 0;u&&s.push(p);let h=[t1("output",r.dataType,m)];return c&&h.push(t1("present_value",r.dataType,f)),`
  const TILE_SIZE = 12u;
  var<workgroup> tileQ: array<${n.type.value}, 144>;
  var<workgroup> tileV: array<${n.type.value}, 144>;
  ${e.registerUniforms([{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"v_hidden_size",type:"u32"},{name:"past_sequence_length",type:"u32"},{name:"kv_sequence_length",type:"u32"},{name:"n_reps",type:"u32"}]).declareVariables(...s,...h)}
  ${e.mainStart([12,12,1])}
   let headIdx = workgroup_id.z % uniforms.num_heads;
   let batchIdx = workgroup_id.z / uniforms.num_heads;
   let kvHeadIdx = ${1===d?"headIdx":"headIdx / uniforms.n_reps"};
   let kv_num_heads = ${1===d?"uniforms.num_heads":"uniforms.num_heads / uniforms.n_reps"};
   let m = global_id.y;
   let n = global_id.x;
   let sequence_length = uniforms.M;
   var total_sequence_length = uniforms.K;
   ${r3(l,p,!0)}
   let offsetA = workgroup_id.z * uniforms.M * uniforms.K + m * uniforms.K;
   let absKvHeadIdx = batchIdx * kv_num_heads + kvHeadIdx; // kvHeadIdx is relative to the batch
   ${_&&c?"let pastValueOffset = absKvHeadIdx * uniforms.N * uniforms.past_sequence_length + n;":""};
   let vOffset = absKvHeadIdx * uniforms.N * uniforms.kv_sequence_length + n;
   ${c?"let presentValueOffset = absKvHeadIdx * uniforms.N * uniforms.K + n;":""}
   var value = ${n.type.storage}(0);
   for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (m < uniforms.M && w + local_id.x < uniforms.K) {
        tileQ[TILE_SIZE * local_id.y + local_id.x] = probs[offsetA + w + local_id.x];
      }
      if (n < uniforms.N && w + local_id.y < uniforms.K) {
        var idx = TILE_SIZE * local_id.y + local_id.x;
        ${_&&c?`
        if (w + local_id.y < past_sequence_length) {
          tileV[idx] = past_value[pastValueOffset + (w + local_id.y) * uniforms.N];
        } else if (w + local_id.y - past_sequence_length < uniforms.kv_sequence_length) {
          tileV[idx] = v[vOffset + (w + local_id.y - past_sequence_length) * uniforms.N];
        }
      `:`
            if (w + local_id.y < uniforms.kv_sequence_length) {
              tileV[idx] = v[vOffset + (w + local_id.y) * uniforms.N];
            }`}
        ${c?`
            if (w + local_id.y < present_sequence_length) {
          present_value[presentValueOffset + (w + local_id.y) * uniforms.N] = tileV[idx];
        }`:""}
      }
     workgroupBarrier();
     for (var k: u32 = 0u; k < TILE_SIZE && w+k < total_sequence_length; k++) {
       value += tileQ[TILE_SIZE * local_id.y + k] * tileV[TILE_SIZE * k + local_id.x];
     }
     workgroupBarrier();
   }

   // we need to transpose output from BNSH_v to BSND_v
   if (m < uniforms.M && n < uniforms.N) {
     let outputIdx = batchIdx * uniforms.M * uniforms.v_hidden_size + m * uniforms.v_hidden_size
       + headIdx * uniforms.N + n;
     output[outputIdx] = value;
   }
  }`}}},r5=(e,r,i,a,n,s,o,u,l,d,p,c)=>{let h=Math.min(e.outputCount,1+(o?1:0)+(u?1:0)),f=h>1?o:void 0,m=h>1?u:void 0,g=h>1?d.pastSequenceLength:0,y=g+d.kvSequenceLength,_=l&&tc.size(l.dims)>0?l:void 0,$=[r,i];f&&tc.size(f.dims)>0&&$.push(f),_&&$.push(_),p&&$.push(p),c&&$.push(c);let b=e.compute(r6(h,r,i,f,_,d,g,p,c),{inputs:$,outputs:h>1?[-1,1]:[-1]})[0];e.compute(r4(b,d.batchSize,d.numHeads,g,d.sequenceLength,y,p,c),{inputs:p&&c?[b,p,c]:[b],outputs:[]});let v=[b,a];m&&tc.size(m.dims)>0&&v.push(m),p&&v.push(p),c&&v.push(c),e.compute(r8(h,b,a,m,d,g,p,c),{inputs:v,outputs:h>1?[0,2]:[0]})},r7=(e,r)=>{let i=[r.batchSize,r.numHeads,r.sequenceLength,r.headSize],a=r.sequenceLength,n=r.inputHiddenSize,s=r.headSize,o={x:Math.ceil(r.headSize/12),y:Math.ceil(r.sequenceLength/12),z:r.batchSize*r.numHeads},u=[e.inputs[0],e.inputs[1],e.inputs[2]],l=[{type:12,data:a},{type:12,data:n},{type:12,data:s},{type:12,data:r.numHeads},{type:12,data:r.headSize},{type:12,data:r.hiddenSize},{type:12,data:r.hiddenSize+r.hiddenSize+r.vHiddenSize}];return e.compute({name:"AttentionPrepare",shaderCache:{inputDependencies:["type","type","type"]},getRunData:()=>({outputs:[{dims:i,dataType:e.inputs[0].dataType,gpuDataType:0},{dims:i,dataType:e.inputs[0].dataType,gpuDataType:0},{dims:i,dataType:e.inputs[0].dataType,gpuDataType:0}],dispatchGroup:o,programUniforms:l}),getShaderSource:e=>{let r=t1("output_q",u[0].dataType,i),a=t1("output_k",u[0].dataType,i),n=t1("output_v",u[0].dataType,i),s=t0("input",u[0].dataType,u[0].dims),o=t0("weight",u[1].dataType,u[1].dims),l=t0("bias",u[2].dataType,u[2].dims),d=s.type.storage;return`
  const TILE_SIZE = 12u;
  var<workgroup> tileInput: array<${d}, 144>;
  var<workgroup> tileWeightQ: array<${d}, 144>;
  var<workgroup> tileWeightK: array<${d}, 144>;
  var<workgroup> tileWeightV: array<${d}, 144>;
  ${e.registerUniforms([{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"hidden_size",type:"u32"},{name:"ldb",type:"u32"}]).declareVariables(s,o,l,r,a,n)}
  ${e.mainStart([12,12,1])}
    let batchIndex = workgroup_id.z / uniforms.num_heads;
    let headNumber = workgroup_id.z % uniforms.num_heads;
    let m = global_id.y;
    let n = global_id.x;

    let inputOffset = batchIndex * (uniforms.M * uniforms.K) + m * uniforms.K;
    let biasOffsetQ = headNumber * uniforms.head_size;
    let biasOffsetK = uniforms.hidden_size + biasOffsetQ;
    let biasOffsetV = uniforms.hidden_size + biasOffsetK;

    var valueQ = ${d}(0);
    var valueK = ${d}(0);
    var valueV = ${d}(0);
    for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (m < uniforms.M && w + local_id.x < uniforms.K) {
        tileInput[TILE_SIZE * local_id.y + local_id.x] = input[inputOffset + w + local_id.x];
      }
      if (n < uniforms.N && w + local_id.y < uniforms.K) {
        let offset = n + (w + local_id.y) * uniforms.ldb;
        tileWeightQ[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetQ + offset];
        tileWeightK[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetK + offset];
        tileWeightV[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetV + offset];
      }
      workgroupBarrier();
      for (var k: u32 = 0u; k<TILE_SIZE && w+k < uniforms.K; k++) {
        let inputTileOffset = TILE_SIZE * local_id.y + k;
        let weightTileOffset = TILE_SIZE * k + local_id.x;
        valueQ += tileInput[inputTileOffset] * tileWeightQ[weightTileOffset];
        valueK += tileInput[inputTileOffset] * tileWeightK[weightTileOffset];
        valueV += tileInput[inputTileOffset] * tileWeightV[weightTileOffset];
      }

      workgroupBarrier();
    }

    let headOffset = (m * uniforms.N + n) % uniforms.head_size;
    valueQ += bias[headOffset + biasOffsetQ];
    valueK += bias[headOffset + biasOffsetK];
    valueV += bias[headOffset + biasOffsetV];

    let offset = workgroup_id.z * uniforms.M * uniforms.N;
    if (m < uniforms.M && n < uniforms.N) {
      let outputIdx = offset + m * uniforms.N + n;
      output_q[outputIdx] = valueQ;
      output_k[outputIdx] = valueK;
      output_v[outputIdx] = valueV;
    }
  }`}},{inputs:u,outputs:[-1,-1,-1]})},r9=(e,r)=>{let i=r2(e.inputs,r),[a,n,s]=r7(e,i);return r5(e,a,n,s,e.inputs[4],void 0,void 0,void 0,e.inputs[5],i)}}),u_=F(()=>{eg(),ur(),un(),up(),uc(),ie=(e,r)=>{if(!e||5!==e.length)throw Error("BatchNormalization requires 5 inputs");let i=(e,r,i)=>{let a=r.length;if(a!==e.length)throw Error(`${i}: num dimensions != ${a}`);r.forEach((r,a)=>{if(r!==e[a])throw Error(`${i}: dim[${a}] do not match`)})};if(e[0].dims.length>1){let a="NHWC"===r.format?r.spatial?e[0].dims.slice(-1):e[0].dims.slice(-1).concat(e[0].dims.slice(1,e[0].dims.length-1)):e[0].dims.slice(1,r.spatial?2:void 0);i(e[1].dims,a,"Invalid input scale"),i(e[2].dims,a,"Invalid input B"),i(e[3].dims,a,"Invalid input mean"),i(e[4].dims,a,"Invalid input var")}else i(e[1].dims,[1],"Invalid input scale"),i(e[2].dims,[1],"Invalid input B"),i(e[3].dims,[1],"Invalid input mean"),i(e[4].dims,[1],"Invalid input var")},it=(e,r)=>{let{epsilon:i,spatial:a,format:n}=r,s=e[0].dims,o=a?tK(s[s.length-1]):1,u="NHWC"===n&&s.length>1?o:1,l=tc.size(s)/o,d=a?s.length:s,p=t0("x",e[0].dataType,e[0].dims,o),c=t0("scale",e[1].dataType,e[1].dims,u),h=t0("bias",e[2].dataType,e[2].dims,u),f=t0("inputMean",e[3].dataType,e[3].dims,u),m=t0("inputVar",e[4].dataType,e[4].dims,u),g=t1("y",e[0].dataType,d,o),y=()=>{let e="";if(a)e=`let cOffset = ${1===s.length?"0u":"NHWC"===n?`outputIndices[${s.length-1}] / ${o}`:"outputIndices[1]"};`;else if("NCHW"===n)e=`
            ${g.indicesSet("outputIndices","0","0")}
            let cOffset = ${g.indicesToOffset("outputIndices")};`;else{e=`var cIndices = ${c.type.indices}(0);
                       cIndices[0] = outputIndices[${s.length-1}];`;for(let r=1;r<c.rank;r++)e+=`cIndices[${r}] = outputIndices[${r}];`;e+=`let cOffset = ${c.indicesToOffset("cIndices")};`}return e};return{name:"BatchNormalization",shaderCache:{hint:`${r.epsilon}_${r.format}_${a}_${o}`,inputDependencies:a?["rank","type","type","type","type"]:void 0},getShaderSource:e=>`
  const epsilon = ${i};
  ${e.registerUniform("outputSize","u32").declareVariables(p,c,h,f,m,g)}
  ${e.mainStart()}
  ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
    var outputIndices = ${g.offsetToIndices(`global_idx * ${o}`)};
    ${y()}
    let scale = ${c.getByOffset("cOffset")};
    let bias = ${h.getByOffset("cOffset")};
    let inputMean = ${f.getByOffset("cOffset")};
    let inputVar = ${m.getByOffset("cOffset")};
    let x = ${p.getByOffset("global_idx")};
    let value = (x - inputMean) * inverseSqrt(inputVar + epsilon) * scale + bias;
    ${g.setByOffset("global_idx","value")}
  }`,getRunData:()=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:a?[{type:12,data:l},...tj(s)]:[{type:12,data:l}]})}},ir=e=>tW(e),ii=(e,r)=>{let{inputs:i,outputCount:a}=e,n=ir({...r,outputCount:a});if(f.webgpu.validateInputContent&&ie(i,n),r.trainingMode)throw Error("BatchNormalization trainingMode is not supported yet.");e.compute(it(i,n))}}),u$=F(()=>{un(),uc(),ia=e=>{if(3!==e[0].dims.length)throw Error("input should have 3 dimensions");if(![320,640,1280].includes(e[0].dims[2]))throw Error("number of channels should be 320, 640 or 1280");if(1!==e[1].dims.length)throw Error("bias is expected to have 1 dimensions");if(e[0].dims[2]!==e[1].dims[0])throw Error("last dimension of input and bias are not the same")},is=e=>{let r=e[0].dims,i=e[0].dims[2],a=tc.size(r)/4,n=e[0].dataType,s=t0("input",n,r,4),o=t0("bias",n,[i],4),u=t0("residual",n,r,4),l=t1("output",n,r,4);return{name:"BiasAdd",getRunData:()=>({outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(a/64)}}),getShaderSource:e=>`
  const channels = ${i}u / 4;
  ${e.declareVariables(s,o,u,l)}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes(a)}
    let value = ${s.getByOffset("global_idx")}
      + ${o.getByOffset("global_idx % channels")} + ${u.getByOffset("global_idx")};
    ${l.setByOffset("global_idx","value")}
  }`}},io=e=>{ia(e.inputs),e.compute(is(e.inputs))}}),ub=F(()=>{ur(),un(),up(),uc(),iu=(e,r,i,a,n,s,o)=>{let u=Math.ceil(r/4),l="";l="string"==typeof n?`${n}(a)`:n("a");let d=t0("inputData",i,[u],4),p=t1("outputData",a,[u],4),c=[{name:"vec_size",type:"u32"}];return o&&c.push(...o),`
      ${e.registerUniforms(c).declareVariables(d,p)}

  ${s??""}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}

    let a = ${d.getByOffset("global_idx")};
    ${p.setByOffset("global_idx",l)}
  }`},il=(e,r,i,a,n,s=e.dataType,o,u)=>{let l=[{type:12,data:Math.ceil(tc.size(e.dims)/4)}];return o&&l.push(...o),{name:r,shaderCache:{hint:n,inputDependencies:["type"]},getShaderSource:r=>iu(r,tc.size(e.dims),e.dataType,s,i,a,u),getRunData:r=>({outputs:[{dims:e.dims,dataType:s}],dispatchGroup:{x:Math.ceil(tc.size(r[0].dims)/64/4)},programUniforms:l})}},id=e=>{e.compute(il(e.inputs[0],"Abs","abs"))},ip=e=>{e.compute(il(e.inputs[0],"Acos","acos"))},ic=e=>{e.compute(il(e.inputs[0],"Acosh","acosh"))},ih=e=>{e.compute(il(e.inputs[0],"Asin","asin"))},im=e=>{e.compute(il(e.inputs[0],"Asinh","asinh"))},ig=e=>{e.compute(il(e.inputs[0],"Atan","atan"))},iy=e=>{e.compute(il(e.inputs[0],"Atanh","atanh"))},i_=e=>tW(e),i$=(e,r)=>{let i;switch(r.to){case 10:i="vec4<f16>";break;case 1:i="vec4<f32>";break;case 12:i="vec4<u32>";break;case 6:i="vec4<i32>";break;case 9:i="vec4<bool>";break;default:throw RangeError(`not supported type (specified in attribute 'to' from 'Cast' operator): ${r.to}`)}e.compute(il(e.inputs[0],"Cast",i,void 0,r.cacheKey,r.to))},ib=e=>{let r,i,a=e.length>=2&&0!==e[1].data,n=e.length>=3&&0!==e[2].data;switch(e[0].dataType){case 1:r=a?e[1].getFloat32Array()[0]:-34028234663852886e22,i=n?e[2].getFloat32Array()[0]:34028234663852886e22;break;case 10:r=a?e[1].getUint16Array()[0]:64511,i=n?e[2].getUint16Array()[0]:31743;break;default:throw Error("Unsupport data type")}return tW({min:r,max:i})},iv=(e,r)=>{let i=r||ib(e.inputs),a=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"Clip",e=>`clamp(${e}, vec4<${a}>(uniforms.min), vec4<${a}>(uniforms.max))`,void 0,i.cacheKey,void 0,[{type:e.inputs[0].dataType,data:i.min},{type:e.inputs[0].dataType,data:i.max}],[{name:"min",type:a},{name:"max",type:a}]),{inputs:[0]})},iw=e=>{e.compute(il(e.inputs[0],"Ceil","ceil"))},ix=e=>{e.compute(il(e.inputs[0],"Cos","cos"))},ik=e=>{e.compute(il(e.inputs[0],"Cosh","cosh"))},iS=e=>tW(e),iT=(e,r)=>{let i=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"Elu",e=>`elu_vf32(${e})`,`
  const elu_alpha_ = ${i}(${r.alpha});

  fn elu_f32(a: ${i}) -> ${i} {
  return select((exp(a) - 1.0) * elu_alpha_, a, a >= 0.0);
  }

  fn elu_vf32(v: vec4<${i}>) -> vec4<${i}> {
  return vec4(elu_f32(v.x), elu_f32(v.y), elu_f32(v.z), elu_f32(v.w));
  }`,r.cacheKey))},iI=(e="f32")=>`
const r0: ${e} = 0.3275911;
const r1: ${e} = 0.254829592;
const r2: ${e} = -0.284496736;
const r3: ${e} = 1.421413741;
const r4: ${e} = -1.453152027;
const r5: ${e} = 1.061405429;

fn erf_vf32(v: vec4<${e}>) -> vec4<${e}> {
  let absv = abs(v);
  let x = 1.0 / (1.0 + r0 * absv);
  return sign(v) * (1.0 - ((((r5 * x + r4) * x + r3) * x + r2) * x + r1) * x * exp(-absv * absv));
}`,iE=e=>{let r=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"Erf",e=>`erf_vf32(${e})`,iI(r)))},iz=e=>{e.compute(il(e.inputs[0],"Exp","exp"))},iC=e=>{e.compute(il(e.inputs[0],"Floor","floor"))},iA=e=>{let r=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"Gelu",e=>`0.5 * ${e} * (1.0 + erf_vf32(${e} * 0.7071067811865475))`,iI(r)))},iO=(e,r)=>{let i=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"LeakyRelu",e=>`select(leaky_relu_alpha_ * ${e}, ${e}, ${e} >= vec4<${i}>(0.0))`,`const leaky_relu_alpha_ = ${i}(${r.alpha});`,r.cacheKey))},iR=e=>{e.compute(il(e.inputs[0],"Not",e=>`!${e}`))},iB=e=>{e.compute(il(e.inputs[0],"Neg",e=>`-${e}`))},iM=e=>{e.compute(il(e.inputs[0],"Reciprocal",e=>`1.0/${e}`))},iD=e=>{let r=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"Relu",e=>`select(vec4<${r}>(0.0), ${e}, ${e} > vec4<${r}>(0.0))`))},iN=e=>{e.compute(il(e.inputs[0],"Sigmoid",e=>`(1.0 / (1.0 + exp(-${e})))`))},iP=e=>tW(e),iU=(e,r)=>{let i=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"HardSigmoid",e=>`max(vec4<${i}>(0.0), min(vec4<${i}>(1.0), ${r.alpha} * ${e} + vec4<${i}>(${r.beta})))`,void 0,r.cacheKey))},iL=e=>{let r=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"HardSwish",e=>`${e} * max(vec4<${r}>(0.0), min(vec4<${r}>(1.0), vec4<${r}>(${r}(1.0 / 6.0)) * ${e} + vec4<${r}>(0.5)))`))},iq=e=>{e.compute(il(e.inputs[0],"Sin","sin"))},iW=e=>{e.compute(il(e.inputs[0],"Sinh","sinh"))},iV=e=>{e.compute(il(e.inputs[0],"Sqrt","sqrt"))},iG=e=>{e.compute(il(e.inputs[0],"Tan","tan"))},iH=e=>`sign(${e}) * (1 - exp(-2 * abs(${e}))) / (1 + exp(-2 * abs(${e})))`,iF=e=>{e.compute(il(e.inputs[0],"Tanh",iH))},ij=(e="f32")=>`
const fast_gelu_a: ${e} = 0.5;
const fast_gelu_b: ${e} = 0.7978845608028654;
const fast_gelu_c: ${e} = 0.035677408136300125;

fn tanh_v(v: vec4<${e}>) -> vec4<${e}> {
  return ${iH("v")};
}
`,iK=e=>`(fast_gelu_a + fast_gelu_a * tanh_v(${e} * (fast_gelu_c * ${e} * ${e} + fast_gelu_b))) * ${e}`,iZ=e=>{let r=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"FastGelu",iK,ij(r),void 0,e.inputs[0].dataType))},iQ=(e,r)=>{let i=tF(e.inputs[0].dataType);return e.compute(il(e.inputs[0],"ThresholdedRelu",e=>`select(vec4<${i}>(0.0), ${e}, ${e} > thresholded_relu_alpha_)`,`const thresholded_relu_alpha_ = vec4<${i}>(${r.alpha});`,r.cacheKey)),0},iX=e=>{e.compute(il(e.inputs[0],"Log","log"))},iY=(e,r)=>`
const alpha = vec4<${e}>(${r});
const one = ${e}(1.0);
const zero = ${e}(0.0);

fn quick_gelu_impl(x: vec4<${e}>) -> vec4<${e}> {
  let v = x *alpha;
  var x1 : vec4<${e}>;
  for (var i = 0; i < 4; i = i + 1) {
    if (v[i] >= zero) {
      x1[i] = one / (one + exp(-v[i]));
    } else {
      x1[i] = one - one / (one + exp(v[i]));
    }
  }
  return x * x1;
}
`,iJ=e=>`quick_gelu_impl(${e})`,i0=(e,r)=>{let i=tF(e.inputs[0].dataType);e.compute(il(e.inputs[0],"QuickGelu",iJ,iY(i,r.alpha),r.cacheKey,e.inputs[0].dataType))}}),uv=F(()=>{un(),uc(),ub(),i1=e=>{if(3!==e[0].dims.length)throw Error("input should have 3 dimensions");if(![2560,5120,10240].includes(e[0].dims[2]))throw Error("hidden state should be 2560, 5120 or 10240");if(1!==e[1].dims.length)throw Error("bias is expected to have 1 dimensions");if(e[0].dims[2]!==e[1].dims[0])throw Error("last dimension of input and bias are not the same")},i2=e=>{let r=e[0].dims.slice();r[2]=r[2]/2;let i=t0("input",e[0].dataType,e[0].dims,4),a=t0("bias",e[0].dataType,[e[0].dims[2]],4),n=t1("output",e[0].dataType,r,4),s=tc.size(r)/4,o=tH(e[0].dataType);return{name:"BiasSplitGelu",getRunData:()=>({outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(s/64)}}),getShaderSource:r=>`
  const M_SQRT2 = sqrt(2.0);
  const halfChannels = ${e[0].dims[2]/4/2}u;

  ${r.declareVariables(i,a,n)}

  ${iI(o)}

  ${r.mainStart()}
    ${r.guardAgainstOutOfBoundsWorkgroupSizes(s)}
    let biasIdx = global_idx % halfChannels;
    let batchIndex = global_idx / halfChannels;
    let inputOffset = biasIdx + batchIndex * halfChannels * 2;
    let valueLeft = input[inputOffset] + bias[biasIdx];
    let valueRight = input[inputOffset + halfChannels] + bias[biasIdx + halfChannels];
    let geluRight = valueRight * 0.5 * (erf_vf32(valueRight / M_SQRT2) + 1);

    ${n.setByOffset("global_idx","valueLeft * geluRight")}
  }`}},i3=e=>{i1(e.inputs),e.compute(i2(e.inputs))}}),uw=F(()=>{ur(),un(),uc(),i4=(e,r,i,a,n,s,o,u,l,d,p,c)=>{let h,f;"string"==typeof u?h=f=(e,r)=>`${u}((${e}),(${r}))`:"function"==typeof u?h=f=u:(h=u.scalar,f=u.vector);let m=t1("outputData",p,a.length,4),g=t0("aData",l,r.length,4),y=t0("bData",d,i.length,4),_;if(n){if(s){let e=1===tc.size(r),a=1===tc.size(i),n=r.length>0&&r[r.length-1]%4==0,s=i.length>0&&i[i.length-1]%4==0;_=e||a?m.setByOffset("global_idx",f(e?`${g.type.value}(${g.getByOffset("0")}.x)`:g.getByOffset("global_idx"),a?`${y.type.value}(${y.getByOffset("0")}.x)`:y.getByOffset("global_idx"))):`
            let outputIndices = ${m.offsetToIndices("global_idx * 4u")};
            let offsetA = ${g.broadcastedIndicesToOffset("outputIndices",m)};
            let offsetB = ${y.broadcastedIndicesToOffset("outputIndices",m)};
            ${m.setByOffset("global_idx",f(o||n?g.getByOffset("offsetA / 4u"):`${g.type.value}(${g.getByOffset("offsetA / 4u")}[offsetA % 4u])`,o||s?y.getByOffset("offsetB / 4u"):`${y.type.value}(${y.getByOffset("offsetB / 4u")}[offsetB % 4u])`))}
          `}else _=m.setByOffset("global_idx",f(g.getByOffset("global_idx"),y.getByOffset("global_idx")))}else{if(!s)throw Error("no necessary to use scalar implementation for element-wise binary op implementation.");let e=(e,r,i="")=>{let a=`aData[indexA${r}][componentA${r}]`,n=`bData[indexB${r}][componentB${r}]`;return`
            let outputIndices${r} = ${m.offsetToIndices(`global_idx * 4u + ${r}u`)};
            let offsetA${r} = ${g.broadcastedIndicesToOffset(`outputIndices${r}`,m)};
            let offsetB${r} = ${y.broadcastedIndicesToOffset(`outputIndices${r}`,m)};
            let indexA${r} = offsetA${r} / 4u;
            let indexB${r} = offsetB${r} / 4u;
            let componentA${r} = offsetA${r} % 4u;
            let componentB${r} = offsetB${r} % 4u;
            ${e}[${r}] = ${i}(${h(a,n)});
          `};_=9===p?`
            var data = vec4<u32>(0);
            ${e("data",0,"u32")}
            ${e("data",1,"u32")}
            ${e("data",2,"u32")}
            ${e("data",3,"u32")}
            outputData[global_idx] = dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(data));`:`
            ${e("outputData[global_idx]",0)}
            ${e("outputData[global_idx]",1)}
            ${e("outputData[global_idx]",2)}
            ${e("outputData[global_idx]",3)}
          `}return`
        ${e.registerUniform("vec_size","u32").declareVariables(g,y,m)}

        ${c??""}

        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
        ${_}
      }`},i6=(e,r,i,a,n,s,o=i.dataType)=>{let u=i.dims.map(Number),l=a.dims.map(Number),d=!tc.areEqual(u,l),p=u,c=tc.size(u),h=!1,f=!1,m=[d];if(d){let e=tp.calcShape(u,l,!1);if(!e)throw Error("Can't perform binary op on the given tensors");p=e.slice(),c=tc.size(p);let r=1===tc.size(u),i=1===tc.size(l),a=u.length>0&&u[u.length-1]%4==0,n=l.length>0&&l[l.length-1]%4==0;m.push(r),m.push(i),m.push(a),m.push(n);let s=1;for(let e=1;e<p.length;e++){let r=u[u.length-e];if(r===l[l.length-e])s*=r;else break}s%4==0?(f=!0,h=!0):(r||i||a||n)&&(h=!0)}else h=!0;return m.push(h),{name:e,shaderCache:{hint:r+m.map(e=>e.toString()).join("_"),inputDependencies:["rank","rank"]},getShaderSource:e=>i4(e,u,l,p,h,d,f,n,i.dataType,a.dataType,o,s),getRunData:()=>({outputs:[{dims:p,dataType:o}],dispatchGroup:{x:Math.ceil(c/64/4)},programUniforms:[{type:12,data:Math.ceil(tc.size(p)/4)},...tj(u,l,p)]})}},i8=(e,r,i,a,n,s)=>{e.compute(i6(r,n??"",e.inputs[0],e.inputs[1],i,a,s))},i5=e=>{i8(e,"Add",(e,r)=>`${e}+${r}`)},i7=e=>{i8(e,"Div",(e,r)=>`${e}/${r}`)},i9=e=>{i8(e,"Equal",{scalar:(e,r)=>`u32(${e}==${r})`,vector:(e,r)=>`vec4<u32>(${e}==${r})`},void 0,void 0,9)},ae=e=>{i8(e,"Mul",(e,r)=>`${e}*${r}`)},at=e=>{let r=t0("input",e.inputs[0].dataType,e.inputs[0].dims).type.value;i8(e,"Pow",{scalar:(e,r)=>`pow_custom(${e},${r})`,vector:(e,r)=>`pow_vector_custom(${e},${r})`},`
    fn pow_custom(a : ${r}, b : ${r}) -> ${r} {
      if (b == ${r}(0.0)) {
        return ${r}(1.0);
      } else if (a < ${r}(0.0) && f32(b) != floor(f32(b))) {
        return ${r}(pow(f32(a), f32(b))); // NaN
      }
      return select(sign(a), ${r}(1.0), round(f32(abs(b) % ${r}(2.0))) != 1.0) * ${r}(${"i32"===r?"round":""}(pow(f32(abs(a)), f32(b))));
    }
    fn pow_vector_custom(a : vec4<${r}>, b : vec4<${r}>) -> vec4<${r}> {
      // TODO: implement vectorized pow
      return vec4<${r}>(pow_custom(a.x, b.x), pow_custom(a.y, b.y), pow_custom(a.z, b.z), pow_custom(a.w, b.w));
    }
      `)},ar=e=>{i8(e,"Sub",(e,r)=>`${e}-${r}`)},ai=e=>{i8(e,"Greater",{scalar:(e,r)=>`u32(${e}>${r})`,vector:(e,r)=>`vec4<u32>(${e}>${r})`},void 0,void 0,9)},aa=e=>{i8(e,"Less",{scalar:(e,r)=>`u32(${e}<${r})`,vector:(e,r)=>`vec4<u32>(${e}<${r})`},void 0,void 0,9)},an=e=>{i8(e,"GreaterOrEqual",{scalar:(e,r)=>`u32(${e}>=${r})`,vector:(e,r)=>`vec4<u32>(${e}>=${r})`},void 0,void 0,9)},as=e=>{i8(e,"LessOrEqual",{scalar:(e,r)=>`u32(${e}<=${r})`,vector:(e,r)=>`vec4<u32>(${e}<=${r})`},void 0,void 0,9)}}),ux=F(()=>{ur(),un(),up(),uc(),ao=(e,r)=>{if(!e||e.length<1)throw Error("too few inputs");let i=e[0],a=i.dataType,n=i.dims.length;e.forEach((e,s)=>{if(0!==s){if(e.dataType!==a)throw Error("input tensors should be one type");if(e.dims.length!==n)throw Error("input tensors should have the same shape");e.dims.forEach((e,a)=>{if(a!==r&&e!==i.dims[a])throw Error("non concat dimensions must match")})}})},au=(e,r,i,a,n=0)=>{let s=e.reduce((e,r)=>e+tc.size(r.dims),0),o=Array(e.length),u=Array(e.length),l=Array(e.length),d=0,p=n,c=[],h=[],f=[{type:12,data:s}];for(let i=0;i<e.length;++i)o[i]=d,u[i]=p,d+=tc.size(e[i].dims),p+=e[i].dims[r],h.push(e[i].dims.length),l[i]=t0(`input${i}`,a,h[i]),c.push("rank"),f.push({type:12,data:o[i]}),f.push({type:12,data:u[i]});for(let r=0;r<e.length;++r)f.push(...tj(e[r].dims));f.push(...tj(i));let m=t1("output",a,i.length),g=l.map((i,a)=>{let n=`
        let inputOffset = global_idx - uniforms.inputOffset${a};
        var outputIndices = ${i.offsetToIndices("inputOffset")};
        ${m.indicesGet("outputIndices",r)} += uniforms.outputAxisOffset${a};
        ${m.setByIndices("outputIndices",i.getByOffset("inputOffset"))}`;return 1===e.length?n:0===a?`if (inputIndex == 0u) {${n}}`:a===e.length-1?`else {${n}}`:`else if (inputIndex == ${a}u) {${n}}`}).join(`
`);return{name:"Concat",shaderCache:{hint:`${r}`,inputDependencies:c},getRunData:()=>({outputs:[{dims:i,dataType:a}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:f}),getShaderSource:r=>`

  ${(()=>{r.registerUniform("outputSize","u32");for(let i=0;i<e.length;i++)r.registerUniform(`inputOffset${i}`,"u32"),r.registerUniform(`outputAxisOffset${i}`,"u32");return r.declareVariables(...l,m)})()}

  fn calculateInputIndex(global_idx: u32) -> u32 {
    ${l.slice(1).map((e,r)=>`if (global_idx < uniforms.inputOffset${r+1}) {
      return ${r}u;
    }`).join(`
`)}
    return ${e.length-1}u;
  }

  ${r.mainStart()}
    ${r.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

    let inputIndex = calculateInputIndex(global_idx);
    ${g}
  }`}},al=(e,r)=>{let i=e.inputs,a=i[0].dims,n=tc.normalizeAxis(r.axis,a.length);ao(i,n);let s=a.slice();s[n]=i.reduce((e,r)=>e+(r.dims.length>n?r.dims[n]:0),0);let o=i.filter(e=>tc.size(e.dims)>0);if(0===o.length){e.output(0,s);return}let u=e.deviceLimits.maxStorageBuffersPerShaderStage-1,l=0;for(let r=0;r<o.length;r+=u){let a=o.slice(r,r+u);e.compute(au(a,n,s,i[0].dataType,l),{inputs:a,outputs:[0]}),l+=a.reduce((e,r)=>e+r.dims[n],0)}},ad=e=>tW({axis:e.axis})}),uk=F(()=>{ur(),un(),ap=(e,r,i="f32")=>{switch(e.activation){case"Relu":return`value = max(value, ${r}(0.0));`;case"Sigmoid":return`value = (${r}(1.0) / (${r}(1.0) + exp(-value)));`;case"Clip":return`value = clamp(value, ${r}(${i}(uniforms.clip_min)), ${r}(${i}(uniforms.clip_max)));`;case"HardSigmoid":return`value = max(${r}(0.0), min(${r}(1.0), ${i}(uniforms.alpha) * value + ${i}(uniforms.beta)));`;case"LeakyRelu":return`value = select(${i}(uniforms.alpha) * value, value, value >= ${r}(0.0));`;case"Tanh":return`let e2x = exp(-2.0 * abs(value));
              value = sign(value) * (1.0 - e2x) / (1.0 + e2x);
        `;case"":return"";default:throw Error(`Unsupported activation ${e.activation}`)}},ac=(e,r)=>{"Clip"===e.activation?r.push({type:1,data:e.clipMax},{type:1,data:e.clipMin}):"HardSigmoid"===e.activation?r.push({type:1,data:e.alpha},{type:1,data:e.beta}):"LeakyRelu"===e.activation&&r.push({type:1,data:e.alpha})},ah=(e,r)=>{"Clip"===e.activation?r.push({name:"clip_max",type:"f32"},{name:"clip_min",type:"f32"}):"HardSigmoid"===e.activation?r.push({name:"alpha",type:"f32"},{name:"beta",type:"f32"}):"LeakyRelu"===e.activation&&r.push({name:"alpha",type:"f32"})},af=e=>{let r=e?.activation||"";if("HardSigmoid"===r){let[i,a]=e?.activation_params||[.2,.5];return{activation:r,alpha:i,beta:a}}if("Clip"===r){let[i,a]=e?.activation_params||[tm,tg];return{activation:r,clipMax:a,clipMin:i}}if("LeakyRelu"===r){let[i]=e?.activation_params||[.01];return{activation:r,alpha:i}}return{activation:r}}}),uS=F(()=>{am=(e,r)=>{switch(e){case 1:return r;case 2:return`vec2<${r}>`;case 3:return`vec3<${r}>`;case 4:return`vec4<${r}>`;default:throw Error(`${e}-component is not supported.`)}},ag=e=>`
      ${e?"value = value + getBiasByOutputCoords(coords);":""}
      `}),uT=F(()=>{ay=e=>`
fn getIndexFromCoords4D(coords : vec4<i32>, shape : vec4<i32>) -> i32 {
  return dot(coords, vec4<i32>(
      shape.y * shape.z * shape.w, shape.z * shape.w, shape.w, 1));
}
fn getOutputIndexFromCoords(coords : vec4<i32>) -> i32 {
  return dot(coords, vec4<i32>(
    i32(${e}.x), i32(${e}.y), i32(${e}.z), 1));
}
`}),uI=F(()=>{ur(),un(),uc(),uk(),a_=(e,r,i,a,n)=>{let s=a-i;return`
      ${Array.from({length:i}).map((i,o)=>`
      if (${tY(r.shape,o,r.rank)} != 1) {
        ${r.indicesSet(e,o,tY(n,o+s,a))}
      } else {
        ${r.indicesSet(e,o,0)}
      }`).join("")}
`},a$=(e,r,i,a,n=!1,s)=>{let o=e[0].dims,u=e[1].dims,l=o[o.length-2],d=u[u.length-1],p=o[o.length-1],c=tK(d),h=tK(p),f=tK(l),m=tc.size(i)/c/f,g=e.length>2,y=a?a.slice(0,-2):i.slice(0,-2),_=[tc.size(y),l,d],$=[{type:12,data:m},{type:12,data:l},{type:12,data:d},{type:12,data:p}];return ac(r,$),$.push(...tj(y,o,u)),g&&$.push(...tj(e[2].dims)),$.push(...tj(_)),{name:"MatMulNaive",shaderCache:{hint:`${r.activation};${c};${h};${f};${n}`,inputDependencies:g?["rank","rank","rank"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:s?s(i):i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(m/64)},programUniforms:$}),getShaderSource:a=>{let s=t3("batch_dims",e[0].dataType,y.length),l=t0("a",e[0].dataType,o.length,h),d=t0("b",e[1].dataType,u.length,c),p=t1("output",e[0].dataType,_.length,c),m=tH(p.type.tensor),$=ap(r,p.type.value,m),b=[l,d],v="";if(g){let r=n?c:1;b.push(t0("bias",e[2].dataType,e[2].dims.length,r)),v=`${n?`value += bias[col / ${r}];`:`value += ${p.type.value}(bias[row + i]);`}`}let w=[{name:"output_size",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"}];return ah(r,w),`
  ${a.registerUniforms(w).registerInternalVariables(s).declareVariables(...b,p)}
  ${a.mainStart()}
    ${a.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let col = (global_idx % (uniforms.N / ${c})) * ${c};
    var index1 = global_idx / (uniforms.N / ${c});
    let stride1 = uniforms.M / ${f};
    let row = (index1 % stride1) * ${f};
    let batch = index1 / stride1;

    ${2===i.length?"":`let batch_indices = ${s.offsetToIndices("batch")};`}

    var a_indices: ${l.type.indices};
    ${a_("a_indices",l,l.rank-2,s.rank,"batch_indices")}
    ${l.indicesSet("a_indices",l.rank-2,0)}
    ${l.indicesSet("a_indices",l.rank-1,0)}
    let a_offset = ${l.indicesToOffset("a_indices")};

    var b_indices: ${d.type.indices};
    ${a_("b_indices",d,d.rank-2,s.rank,"batch_indices")}
    ${d.indicesSet("b_indices",d.rank-2,0)}
    ${d.indicesSet("b_indices",d.rank-1,0)}
    let b_offset = ${d.indicesToOffset("b_indices")};
    var values: array<${p.type.value}, ${f}>;
    for (var k: u32 = 0u; k < uniforms.K; k = k + ${h}) {
      ${(()=>{let e=`var a_data: ${l.type.value};`;for(let r=0;r<h;r++)e+=`
              let b_data${r} = b[(b_offset + (k + ${r}) * uniforms.N + col) / ${c}];`;for(let r=0;r<f;r++){e+=`a_data = a[(a_offset + (row + ${r}) * uniforms.K + k) / ${h}];`;for(let i=0;i<h;i++)e+=`
            values[${r}] = fma(${d.type.value}(a_data${1===h?"":`[${i}]`}), b_data${i}, values[${r}]);
`}return e})()}
    }
    for (var i = 0u; i < ${f}u; i++) {
      var value = values[i];
      ${v}
      ${$}
      let cur_indices = ${p.type.indices}(batch, row + i, col);
      let offset = ${p.indicesToOffset("cur_indices")};
      ${p.setByOffset(`offset / ${c}`,"value")};
    }
  }
  `}}}}),uE=F(()=>{ur(),un(),uc(),uk(),uI(),uS(),ab=(e,r)=>e?`
        mm_Asub[inputRow][inputCol] = mm_readA(batch,
          kStart + inputRow,
          globalRowStart / innerElementSize + inputCol${r?", batchIndices":""});
        `:`
        mm_Asub[inputRow][inputCol] = mm_readA(batch,
          globalRow + innerRow,
          kStart / innerElementSize + inputCol${r?", batchIndices":""});
        `,av=(e,r)=>e?`
        let ACached0 = mm_Asub[k * innerElementSize][localRow];
        let ACached1 = mm_Asub[k * innerElementSize + 1][localRow];
        let ACached2 = mm_Asub[k * innerElementSize + 2][localRow];
        ${3===r?"":"let ACached3 = mm_Asub[k * innerElementSize + 3][localRow];"}
        for (var i = 0; i < rowPerThread; i = i + 1) {
          acc[i] = BCached0 * ACached0[i] + acc[i];
          acc[i] = BCached1 * ACached1[i] + acc[i];
          acc[i] = BCached2 * ACached2[i] + acc[i];
          ${3===r?"":"acc[i] = BCached3 * ACached3[i] + acc[i];"}
        }`:`
        for (var i = 0; i < rowPerThread; i = i + 1) {
          let ACached = mm_Asub[tileRow + i][k];
          acc[i] = BCached0 * ACached.x + acc[i];
          acc[i] = BCached1 * ACached.y + acc[i];
          acc[i] = BCached2 * ACached.z + acc[i];
          ${3===r?"":"acc[i] = BCached3 * ACached.w + acc[i];"}
        }`,aw=(e,r,i="f32",a,n=!1,s=32,o=!1,u=32)=>{let l=r[1]*e[1],d=r[0]*e[0],p=n?l:s,c=n?s:l,h=p/r[0],f=s/r[1];if(!((n&&4===h&&4===e[1]||!n&&(3===h||4===h))&&p%r[0]==0&&s%r[1]==0&&4===e[0]))throw Error(`If transposeA ${n} is true, innerElementSize ${h} and workPerThread[1] ${e[1]} must be 4.
      Otherwise, innerElementSize ${h} must be 3 or 4.
  tileAWidth ${p} must be divisible by workgroupSize[0]${r[0]}. tileInner ${s} must be divisible by workgroupSize[1] ${r[1]}. colPerThread ${e[0]} must be 4.`);return`
var<workgroup> mm_Asub: array<array<vec${h}<${i}>, ${p/h}>, ${c}>;
var<workgroup> mm_Bsub: array<array<vec4<${i}>, ${d/e[0]}>, ${s}>;

const rowPerThread = ${e[1]};
const colPerThread = ${e[0]};
const innerElementSize = ${h};
const tileInner = ${s};

@compute @workgroup_size(${r[0]}, ${r[1]}, ${r[2]})
fn main(@builtin(local_invocation_id) localId : vec3<u32>,
        @builtin(global_invocation_id) globalId : vec3<u32>,
        @builtin(workgroup_id) workgroupId : vec3<u32>) {
  let localRow = i32(localId.y);
  let tileRow = localRow * rowPerThread;
  let tileCol = i32(localId.x);

  let globalRow =i32(globalId.y) * rowPerThread;
  let globalCol = i32(globalId.x);
  let batch = ${o?"0":"i32(globalId.z)"};
  ${a?`let batchIndices = ${a.offsetToIndices("u32(batch)")};`:""}
  let globalRowStart = i32(workgroupId.y) * ${l};

  let num_tiles = ${o?`${Math.ceil(u/s)}`:"(uniforms.dim_inner - 1) / tileInner + 1"};
  var kStart = ${o?`i32(globalId.z) * ${u}`:"0"};

  var acc: array<vec4<${i}>, rowPerThread>;

  // Loop over shared dimension.
  let tileRowB = localRow * ${f};
  for (var t = 0; t < num_tiles; t = t + 1) {
      // Load one tile of A into local memory.
      for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
          let inputRow = tileRow + innerRow;
          let inputCol = tileCol;
          ${ab(n,a)}
      }

      // Load one tile of B into local memory.
      for (var innerRow = 0; innerRow < ${f}; innerRow = innerRow + 1) {
          let inputRow = tileRowB + innerRow;
          let inputCol = tileCol;
          mm_Bsub[inputRow][inputCol] = mm_readB(batch, kStart + inputRow, globalCol${a?", batchIndices":""});
      }
      kStart = kStart + tileInner;
      workgroupBarrier();

      // Compute acc values for a single thread.
      for (var k = 0; k < tileInner / innerElementSize; k = k + 1) {
          let BCached0 = mm_Bsub[k * innerElementSize][tileCol];
          let BCached1 = mm_Bsub[k * innerElementSize + 1][tileCol];
          let BCached2 = mm_Bsub[k * innerElementSize + 2][tileCol];
          ${3===h?"":"let BCached3 = mm_Bsub[k * innerElementSize + 3][tileCol];"}

          ${av(n,h)}
      }

      workgroupBarrier();
  }

  for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      mm_write(batch, globalRow + innerRow, globalCol, acc[innerRow]);
  }
}`},ax=(e,r)=>e?`
            mm_Asub[inputRow][inputCol] = mm_readA(batch,
              kStart + inputRow,
              globalRowStart + inputCol${r?", batchIndices":""});
            `:`
            mm_Asub[inputRow][inputCol] = mm_readA(batch,
              globalRowStart + inputRow,
              kStart + inputCol${r?", batchIndices":""});
            `,ak=e=>e?"let ACached = mm_Asub[k][tileRow + innerRow];":"let ACached = mm_Asub[tileRow + innerRow][k];",aS=(e,r,i="f32",a,n=!1,s=32,o=!1,u=32,l=!1)=>{let d=e[1]*r[1],p=e[0]*r[0],c=n?d:s,h=n?s:d;if(!(h%r[1]==0&&c%r[0]==0&&s%r[1]==0))throw Error(`tileAHight ${h} must be divisible by workgroupSize[1]${r[1]}, tileAWidth ${c} must be divisible by workgroupSize[0]${r[0]}, tileInner ${s} must be divisible by workgroupSize[1]${r[1]}`);let f=h/r[1],m=c/r[0],g=s/r[1],y=l?`
    let localRow = i32(localId.y);
    let localCol = i32(localId.x);
    let globalRowStart = i32(workgroupId.y) * ${d};
    let globalColStart = i32(workgroupId.x) * ${p};

    // Loop over shared dimension.
    for (var t = 0; t < num_tiles; t = t + 1) {
      // Load one tile of A into local memory.
      for (var inputRow = localRow; inputRow < ${h}; inputRow = inputRow + ${r[1]}) {
        for (var inputCol = localCol; inputCol < ${c}; inputCol = inputCol + ${r[0]}) {
          ${ax(n,a)}
        }
      }
      // Load one tile of B into local memory.
      for (var inputRow = localRow; inputRow < ${s}; inputRow = inputRow + ${r[1]}) {
            for (var inputCol = localCol; inputCol < ${p}; inputCol = inputCol + ${r[0]}) {
          mm_Bsub[inputRow][inputCol] = mm_readB(batch,
            kStart + inputRow,
            globalColStart + inputCol${a?", batchIndices":""});
        }
      }
      kStart = kStart + tileInner;
      workgroupBarrier();

      // Compute acc values for a single thread.
      var BCached : array<${i}, colPerThread>;
      for (var k = 0; k < tileInner; k = k + 1) {
        for (var inner = 0; inner < colPerThread; inner = inner + 1) {
          BCached[inner] = mm_Bsub[k][localCol + inner * ${r[0]}];
        }
        for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
          let ACached = ${n?`mm_Asub[k][localRow + innerRow * ${r[1]}];`:`mm_Asub[localRow + innerRow * ${r[1]}][k];`}
          for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
            acc[innerRow][innerCol] = acc[innerRow][innerCol] +
                ACached * BCached[innerCol];
          }
        }
      }
      workgroupBarrier();
    }
    for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      let gRow = globalRowStart + localRow + innerRow * ${r[1]};
      for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
        let gCol = globalColStart + localCol + innerCol * ${r[0]};
        mm_write(batch, gRow, gCol, acc[innerRow][innerCol]);
      }
    }
    `:`
let tileRow = i32(localId.y) * rowPerThread;
let tileCol = i32(localId.x) * colPerThread;

let globalRow = i32(globalId.y) * rowPerThread;
let globalCol = i32(globalId.x) * colPerThread;
let globalRowStart = i32(workgroupId.y) * ${d};

let tileRowA = i32(localId.y) * ${f};
let tileColA = i32(localId.x) * ${m};
let tileRowB = i32(localId.y) * ${g};
// Loop over shared dimension.
for (var t = 0; t < num_tiles; t = t + 1) {
  // Load one tile of A into local memory.
  for (var innerRow = 0; innerRow < ${f}; innerRow = innerRow + 1) {
    for (var innerCol = 0; innerCol < ${m}; innerCol = innerCol + 1) {
      let inputRow = tileRowA + innerRow;
      let inputCol = tileColA + innerCol;
      ${ax(n,a)}
    }
  }

  // Load one tile of B into local memory.
  for (var innerRow = 0; innerRow < ${g}; innerRow = innerRow + 1) {
    for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
      let inputRow = tileRowB + innerRow;
      let inputCol = tileCol + innerCol;
      mm_Bsub[inputRow][inputCol] = mm_readB(batch,
        kStart + inputRow,
        globalCol + innerCol${a?", batchIndices":""});
    }
  }
  kStart = kStart + tileInner;
  workgroupBarrier();

  // Compute acc values for a single thread.
  var BCached : array<${i}, colPerThread>;
  for (var k = 0; k < tileInner; k = k + 1) {
    for (var inner = 0; inner < colPerThread; inner = inner + 1) {
      BCached[inner] = mm_Bsub[k][tileCol + inner];
    }

    for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      ${ak(n)}
      for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
        acc[innerRow][innerCol] = acc[innerRow][innerCol] + ACached * BCached[innerCol];
      }
    }
  }

  workgroupBarrier();
}

for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
  for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
    mm_write(batch, globalRow + innerRow, globalCol + innerCol,
        acc[innerRow][innerCol]);
  }
}
`;return`
  var<workgroup> mm_Asub : array<array<${i}, ${c}>, ${h}>;
  var<workgroup> mm_Bsub : array<array<${i}, ${p}>, ${s}>;
  const rowPerThread = ${e[1]};
  const colPerThread = ${e[0]};
  const tileInner = ${s};

@compute @workgroup_size(${r[0]}, ${r[1]}, ${r[2]})
fn main(@builtin(local_invocation_id) localId : vec3<u32>,
        @builtin(global_invocation_id) globalId : vec3<u32>,
        @builtin(workgroup_id) workgroupId : vec3<u32>) {
    let batch = ${o?"0":"i32(globalId.z)"};
    ${a?`let batchIndices = ${a.offsetToIndices("u32(batch)")};`:""}
    let num_tiles = ${o?`${Math.ceil(u/s)}`:"(uniforms.dim_inner - 1) / tileInner + 1"};
    var kStart = ${o?`i32(globalId.z) * ${u}`:"0"};

    var acc : array<array<${i}, colPerThread>, rowPerThread>;
    ${y}
  }
`},aT=(e,r,i,a,n=!1)=>{let[s,o,u,l]=a,d=tH(a[0].type.tensor);return`
    fn mm_readA(batch: i32, row: i32, colIn: i32, batchIndices: ${s.type.indices}) -> ${am(e,d)} {
      var value = ${am(e,d)}(0.0);
      let col = colIn * ${e};
      if(row < uniforms.dim_a_outer && col < uniforms.dim_inner)
      {
        var aIndices: ${o.type.indices};
        ${a_("aIndices",o,o.rank-2,s.rank,"batchIndices")}
        ${o.indicesSet("aIndices",o.rank-2,"u32(row)")}
        ${o.indicesSet("aIndices",o.rank-1,"u32(colIn)")}
        value = ${o.getByIndices("aIndices")};
      }
      return value;
    }

    fn mm_readB(batch: i32, row: i32, colIn: i32, batchIndices: ${s.type.indices}) -> ${am(e,d)} {
      var value = ${am(e,d)}(0.0);
      let col = colIn * ${e};
      if(row < uniforms.dim_inner && col < uniforms.dim_b_outer)
      {
        var bIndices: ${u.type.indices};
        ${a_("bIndices",u,u.rank-2,s.rank,"batchIndices")}
        ${u.indicesSet("bIndices",u.rank-2,"u32(row)")}
        ${u.indicesSet("bIndices",u.rank-1,"u32(colIn)")}
        value = ${u.getByIndices("bIndices")};
      }
      return value;
    }

    fn mm_write(batch: i32, row: i32, colIn: i32, valueIn: ${am(e,d)}) {
      let col = colIn * ${e};
      if (row < uniforms.dim_a_outer && col < uniforms.dim_b_outer) {
        var value = valueIn;
        let coords = vec3<i32>(batch, row, colIn);
        ${r?`value = value + ${n?"bias[colIn]":`${am(e,d)}(bias[row])`};`:""}
        ${i}
        ${l.setByIndices("vec3<u32>(coords)","value")}
      }
    }
    `},aI=(e,r,i,a,n=!1,s)=>{let o=e[0].dims,u=e[1].dims,l=o.slice(0,-2),d=u.slice(0,-2),p=a?a.slice(0,-2):i.slice(0,-2),c=tc.size(p),h=o[o.length-2],f=o[o.length-1],m=u[u.length-1],g=f%4==0&&m%4==0,y=h<=8?[4,1,1]:[4,4,1],_=[8,8,1],$=[Math.ceil(m/_[0]/y[0]),Math.ceil(h/_[1]/y[1]),Math.ceil(c/_[2]/y[2])],b=g?4:1,v=[...l,h,f/b],w=v.length,x=[...d,f,m/b],k=x.length,S=[c,h,m/b],T=[{type:6,data:h},{type:6,data:m},{type:6,data:f}];ac(r,T),T.push(...tj(p,v,x));let I=["rank","rank"],E=e.length>2;return E&&(T.push(...tj(e[2].dims)),I.push("rank")),T.push(...tj(S)),{name:"MatMul",shaderCache:{hint:`${y};${r.activation};${g};${n}`,inputDependencies:I},getRunData:()=>({outputs:[{dims:s?s(i):i,dataType:e[0].dataType}],dispatchGroup:{x:$[0],y:$[1],z:$[2]},programUniforms:T}),getShaderSource:i=>{let a=p.length,s=t3("batchDims",e[0].dataType,a,1),o=tH(e[0].dataType),u=t0("a",e[0].dataType,w,b),l=t0("b",e[1].dataType,k,b),d=t1("result",e[0].dataType,S.length,b),c=[u,l];if(E){let r=n?b:1;c.push(t0("bias",e[2].dataType,e[2].dims.length,r))}let h=[{name:"dim_a_outer",type:"i32"},{name:"dim_b_outer",type:"i32"},{name:"dim_inner",type:"i32"}];ah(r,h);let f=tH(d.type.tensor),m=aT(b,E,ap(r,d.type.value,f),[s,u,l,d],n);return`
  ${i.registerUniforms(h).registerInternalVariables(s).declareVariables(...c,d)}
  ${m}
  ${g?aw(y,_,o,s):aS(y,_,o,s)}
                   `}}}}),uz=F(()=>{ur(),ua(),uc(),uk(),uS(),uT(),uE(),aE=(e,r,i,a,n=!1,s,o=4,u=4,l=4,d="f32")=>{let p=e=>{switch(e){case 1:return"return w[row * i32(uniforms.w_shape[3]) + colIn];";case 4:return"return w[row * i32(uniforms.w_shape[3]) / 4 + colIn];";default:throw Error(`innerElementSize ${e} is not supported.`)}},c=e?`
    let coord = vec4<i32>(batch, xRow, xCol, xCh);
    `:`
    let coord = vec4<i32>(batch, xCh, xRow, xCol);
    `,h=e?`
    let coords = vec4<i32>(
      batch,
      row / outWidth,
      row % outWidth,
      col);
    `:`
    let coords = vec4<i32>(
      batch,
      row,
      col / outWidth,
      col % outWidth);
    `,f=e?"row":"col",m=e?"col":"row",g=`
    let inChannels = i32(uniforms.w_shape[2]);
    let outWidth = ${e?"i32(uniforms.result_shape[2])":"i32(uniforms.result_shape[3])"};
    let outRow = ${f} / outWidth;
    let outCol = ${f} % outWidth;

    let WRow = ${m} / (i32(uniforms.w_shape[1]) * inChannels);
    let WCol = ${m} / inChannels % i32(uniforms.w_shape[1]);
    let xRow = outRow * uniforms.stride[0] + uniforms.dilation[0] * WRow - uniforms.pad[0];
    let xCol = outCol * uniforms.stride[1] + uniforms.dilation[1] * WCol - uniforms.pad[1];
    let xCh = ${m} % inChannels;
    var resData = ${am(o,d)}(0.0);
    // The bounds checking is always needed since we use it to pad zero for
    // the 'same' padding type.
    if (xRow >= 0 && xRow < ${e?"i32(uniforms.x_shape[1])":"i32(uniforms.x_shape[2])"} && xCol >= 0 && xCol < ${e?"i32(uniforms.x_shape[2])":"i32(uniforms.x_shape[3])"}) {
      ${c}
      let xIndex = getIndexFromCoords4D(coord, vec4<i32>(uniforms.x_shape));
      ${(e=>{switch(e){case 1:return"resData = x[xIndex];";case 3:return`resData = vec3<${d}>(x[xIndex], x[xIndex + 1], x[xIndex + 2]);`;case 4:return"resData = x[xIndex / 4];";default:throw Error(`innerElementSize ${e} is not supported.`)}})(o)}
    }
    return resData;`,y=e?r&&a?`
    let col = colIn * ${o};
    ${g}`:`
    let col = colIn * ${o};
    if (row < uniforms.dim_a_outer && col < uniforms.dim_inner) {
      ${g}
    }
    return ${am(o,d)}(0.0);`:a&&i?`
    let col = colIn * ${o};
    ${g}`:`
    let col = colIn * ${o};
    if (row < uniforms.dim_inner && col < uniforms.dim_b_outer) {
      ${g}
    }
    return ${am(o,d)}(0.0);`,_=e?a&&i?p(u):`
    let col = colIn * ${u};
    if (row < uniforms.dim_inner && col < uniforms.dim_b_outer) {
      ${p(u)}
    }
    return ${am(u,d)}(0.0);`:`
    let col = colIn * ${u};
    if (row < uniforms.dim_inner && col < uniforms.dim_a_outer) {
      ${p(u)}
    }
    return ${am(u,d)}(0.0);`,$=am(l,d),b=e?am(o,d):am(u,d),v=e?am(u,d):am(o,d),w=ap(s,$,d);return`
    fn mm_readA(batch: i32, row : i32, colIn : i32) -> ${b} {
      ${e?y:_}
    }

    fn mm_readB(batch: i32, row : i32, colIn : i32) -> ${v} {
      ${e?_:y}
    }

    fn mm_write(batch: i32, row : i32, colIn : i32, valueIn : ${$}) {
      let col = colIn * ${l};
      if (row < uniforms.dim_a_outer && col < uniforms.dim_b_outer)
      {
      var value = valueIn;
      let outWidth = ${e?"i32(uniforms.result_shape[2])":"i32(uniforms.result_shape[3])"};
      ${h}
      ${ag(n)}
      ${w}
      setOutputAtCoords(coords[0], coords[1], coords[2], coords[3], value);
      }
    }`},az=(e,r,i,a,n,s,o,u,l)=>{let d="NHWC"===r.format,p=d?e[0].dims[3]:e[0].dims[1],c=i[0],h=d?i[2]:i[3],f=d?i[1]:i[2],m=d?i[3]:i[1],g=d&&(p%4==0||p%3==0)&&m%4==0,y=d?m:h*f,_=d?h*f:m,$=[8,8,1],b=a<=8?[4,1,1]:[4,4,1],v=[Math.ceil(y/$[0]/b[0]),Math.ceil(_/$[1]/b[1]),Math.ceil(c/$[2]/b[2])];tl("verbose",()=>`[conv2d_mm_webgpu] dispatch = ${v}`);let w=g?d&&p%4!=0?3:4:1,x=$[1]*b[1],k=$[0]*b[0],S=Math.max($[0]*w,$[1]),T=a%x==0,I=n%k==0,E=s%S==0,z=g?[w,4,4]:[1,1,1],C=[{type:6,data:a},{type:6,data:n},{type:6,data:s},{type:6,data:[r.pads[0],r.pads[1]]},{type:6,data:r.strides},{type:6,data:r.dilations}];ac(r,C),C.push(...tj(e[0].dims,e[1].dims));let A=["rank","rank"];return o&&(C.push(...tj(e[2].dims)),A.push("rank")),C.push(...tj(i)),{name:"Conv2DMatMul",shaderCache:{hint:`${r.cacheKey};${w};${g};${T};${I};${E};${x};${k};${S}`,inputDependencies:A},getRunData:()=>({outputs:[{dims:l?l(i):i,dataType:e[0].dataType}],dispatchGroup:{x:v[0],y:v[1],z:v[2]},programUniforms:C}),getShaderSource:a=>{let n=[{name:"dim_a_outer",type:"i32"},{name:"dim_b_outer",type:"i32"},{name:"dim_inner",type:"i32"},{name:"pad",type:"i32",length:2},{name:"stride",type:"i32",length:2},{name:"dilation",type:"i32",length:2}];ah(r,n);let s=g?4:1,l=tH(e[0].dataType),p=`
      fn setOutputAtIndex(flatIndex : i32, value : ${g?`vec4<${l}>`:l}) {
        result[flatIndex] = ${g?`vec4<${l}>`:l}(value);
      }
      fn setOutputAtCoords(d0 : i32, d1 : i32, d2 : i32, d3 : i32, value : ${g?`vec4<${l}>`:l}) {
        let flatIndex = getOutputIndexFromCoords(vec4<i32>(d0, d1, d2, d3));
        setOutputAtIndex(flatIndex ${g?"/ 4":""}, value);
      }`,c=[t0("x",e[0].dataType,e[0].dims.length,3===w?1:w),t0("w",e[1].dataType,e[1].dims.length,s)],h=t1("result",e[0].dataType,i.length,s);if(o){let r=t0("bias",e[2].dataType,e[2].dims.length,s);c.push(r),p+=`
        fn getBiasByOutputCoords(coords : vec4<i32>) -> ${g?`vec4<${l}>`:l} {
          return bias[coords.${d?"w":"y"}${g?"/ 4":""}];
        }`}return`
        ${ay("uniforms.result_strides")}
        //struct Uniforms { xShape : vec4<i32>, wShape : vec4<i32>, outShape : vec4<i32>,
        //  outShapeStrides: vec3<i32>, filterDims : vec2<i32>, pad : vec2<i32>, stride : vec2<i32>,
        //  dilation : vec2<i32>, dimAOuter : i32, dimBOuter : i32, dimInner : i32 };
        ${a.registerUniforms(n).declareVariables(...c,h)}
        ${p}
        ${aE(d,T,I,E,o,r,z[0],z[1],z[2],l)}
        ${g?aw(b,$,l,void 0,!d,S):aS(b,$,l,void 0,!d,S,!1,void 0,u)}`}}}}),uC=F(()=>{ur(),ua(),un(),uc(),uk(),uS(),aC=e=>{let r=1;for(let i=0;i<e.length;i++)r*=e[i];return r},aA=e=>"number"==typeof e?[e,e,e]:e,aO=(e,r)=>r<=1?e:e+(e-1)*(r-1),aR=(e,r,i,a=1)=>{let n=aO(r,a);return Math.floor((e[0]*(i-1)-i+n)/2)},aB=(e,r,i,a,n)=>{null==n&&(n=aR(e,r[0],a[0]));let s=[0,0,0,i];for(let i=0;i<3;i++)e[i]+2*n>=r[i]&&(s[i]=Math.trunc((e[i]-r[i]+2*n)/a[i]+1));return s},aM=(e,r,i,a,n,s,o,u,l,d)=>{let p,c,h,f;if("VALID"===e&&(e=0),"number"==typeof e){p={top:e,bottom:e,left:e,right:e,front:e,back:e};let m=aB([r,i,a,1],[u,l,d],1,[n,s,o],e);c=m[0],h=m[1],f=m[2]}else if(Array.isArray(e)){if(!e.every((e,r,i)=>e===i[0]))throw Error(`Unsupported padding parameter: ${e}`);p={top:e[0],bottom:e[1],left:e[2],right:e[3],front:e[4],back:e[5]};let m=aB([r,i,a,1],[u,l,d],1,[n,s,o],e[0]);c=m[0],h=m[1],f=m[2]}else if("SAME_UPPER"===e){c=Math.ceil(r/n),h=Math.ceil(i/s),f=Math.ceil(a/o);let e=(c-1)*n+u-r,m=(h-1)*s+l-i,g=(f-1)*o+d-a,y=Math.floor(e/2),_=Math.floor(m/2),$=Math.floor(g/2);p={top:_,bottom:m-_,left:$,right:g-$,front:y,back:e-y}}else throw Error(`Unknown padding parameter: ${e}`);return{padInfo:p,outDepth:c,outHeight:h,outWidth:f}},aD=(e,r,i,a,n,s=!1,o="channelsLast")=>{let u,l,d,p,c;if("channelsLast"===o)[u,l,d,p,c]=e;else if("channelsFirst"===o)[u,c,l,d,p]=e;else throw Error(`Unknown dataFormat ${o}`);let[h,,f,m,g]=r,[y,_,$]=aA(i),[b,v,w]=aA(a),x=aO(f,b),k=aO(m,v),S=aO(g,w),{padInfo:T,outDepth:I,outHeight:E,outWidth:z}=aM(n,l,d,p,y,_,$,x,k,S),C=s?h*c:h,A=[0,0,0,0,0];return"channelsFirst"===o?A=[u,C,I,E,z]:"channelsLast"===o&&(A=[u,I,E,z,C]),{batchSize:u,dataFormat:o,inDepth:l,inHeight:d,inWidth:p,inChannels:c,outDepth:I,outHeight:E,outWidth:z,outChannels:C,padInfo:T,strideDepth:y,strideHeight:_,strideWidth:$,filterDepth:f,filterHeight:m,filterWidth:g,effectiveFilterDepth:x,effectiveFilterHeight:k,effectiveFilterWidth:S,dilationDepth:b,dilationHeight:v,dilationWidth:w,inShape:e,outShape:A,filterShape:r}},aN=(e,r,i,a,n,s)=>{let o="channelsLast"===s,u=(o?e[0].dims[3]:e[0].dims[1],[Math.ceil(aC(({x:i.map((e,r)=>r)}).x.map(e=>i[e]))/64),1,1]);tl("verbose",()=>`[conv3d_naive_webgpu] dispatch = ${u}`);let l=[{type:12,data:tc.size(i)},{type:12,data:a},{type:12,data:n},{type:12,data:r.strides},{type:12,data:r.dilations}];ac(r,l),l.push(...tj(e[0].dims,e[1].dims));let d=["rank","rank"],p=3===e.length;return p&&(l.push(...tj(e[2].dims)),d.push("rank")),l.push(...tj(i)),{name:"Conv3DNaive",shaderCache:{hint:`${r.cacheKey};${o};1;${p}`,inputDependencies:d},getRunData:()=>({outputs:[{dims:i,dataType:e[0].dataType}],dispatchGroup:{x:u[0],y:u[1],z:u[2]},programUniforms:l}),getShaderSource:s=>{let u=[{name:"output_size",type:"u32"},{name:"filter_dims",type:"u32",length:a.length},{name:"pads",type:"u32",length:n.length},{name:"strides",type:"u32",length:r.strides.length},{name:"dilations",type:"u32",length:r.dilations.length}];ah(r,u);let l=tH(e[0].dataType),d=t0("x",e[0].dataType,e[0].dims.length,1),c=t0("W",e[1].dataType,e[1].dims.length,1),h=[d,c],f=t1("result",e[0].dataType,i.length,1),m="";if(p){let r=t0("bias",e[2].dataType,e[2].dims.length,1);h.push(r),m+=`
        fn getBiasByOutputCoords(coords : array<u32, 5>) -> ${l} {
          return bias[${o?tY("coords",4,5):tY("coords",1,5)}];
        }`}let g=am(1,l),y=ap(r,g,l);return`
            ${m}
            fn getX(d0 : u32, d1 : u32, d2 : u32, d3 : u32, d4 : u32) -> ${l} {
              let aIndices = array<u32, 5>(d0, d1, d2, d3, d4);
              return ${d.getByIndices("aIndices")};
            }
            fn getW(d0 : u32, d1 : u32, d2 : u32, d3 : u32, d4 : u32) -> ${l} {
              let aIndices = array<u32, 5>(d0, d1, d2, d3, d4);
              return ${c.getByIndices("aIndices")};
            }
          ${s.registerUniforms(u).declareVariables(...h,f)}
          ${s.mainStart()}
          ${s.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
              let coords = ${f.offsetToIndices("global_idx")};
              let batch = ${tY("coords",0,d.rank)};
              let d2 = ${o?tY("coords",d.rank-1,d.rank):tY("coords",1,d.rank)};
              let xFRCCorner = vec3<u32>(${o?tY("coords",1,d.rank):tY("coords",2,d.rank)},
              ${o?tY("coords",2,d.rank):tY("coords",3,d.rank)},
              ${o?tY("coords",3,d.rank):tY("coords",4,d.rank)}) * uniforms.strides - uniforms.pads;
              let xFCorner = xFRCCorner.x;
              let xRCorner = xFRCCorner.y;
              let xCCorner = xFRCCorner.z;
              let xShapeY = ${o?tY("uniforms.x_shape",1,d.rank):tY("uniforms.x_shape",2,d.rank)};
              let xShapeZ = ${o?tY("uniforms.x_shape",2,d.rank):tY("uniforms.x_shape",3,d.rank)};
              let xShapeW = ${o?tY("uniforms.x_shape",3,d.rank):tY("uniforms.x_shape",4,d.rank)};
              let xShapeU = ${o?tY("uniforms.x_shape",4,d.rank):tY("uniforms.x_shape",1,d.rank)};
              let inputDepthNearestVec4 = (xShapeU / 4) * 4;
              let inputDepthVec4Remainder = xShapeU % 4;

              var value = ${l}(0);
              for (var wF = 0u; wF < uniforms.filter_dims[0]; wF++) {
                let xF = xFCorner + wF * uniforms.dilations[0];
                if (xF < 0 || xF >= xShapeY) {
                  continue;
                }

                for (var wR = 0u; wR < uniforms.filter_dims[1]; wR++) {
                  let xR = xRCorner + wR * uniforms.dilations[1];
                  if (xR < 0 || xR >= xShapeZ) {
                    continue;
                  }

                  for (var wC = 0u; wC < uniforms.filter_dims[2]; wC++) {
                    let xC = xCCorner + wC * uniforms.dilations[2];
                    if (xC < 0 || xC >= xShapeW) {
                      continue;
                    }

                    for (var d1 = 0u; d1 < inputDepthNearestVec4; d1 += 4) {
                      ${o?`let xValues = vec4<${l}>(
                               getX(batch, xF, xR, xC, d1),
                               getX(batch, xF, xR, xC, d1 + 1),
                               getX(batch, xF, xR, xC, d1 + 2),
                               getX(batch, xF, xR, xC, d1 + 3));
                            `:`let xValues = vec4<${l}>(
                               getX(batch, d1, xF, xR, xC),
                               getX(batch, d1 + 1, xF, xR, xC),
                               getX(batch, d1 + 2, xF, xR, xC),
                               getX(batch, d1 + 3, xF, xR, xC));
                            `}
                            let wValues = vec4<${l}>(
                              getW(d2, d1, wF, wR, wC),
                              getW(d2, d1 + 1, wF, wR, wC),
                              getW(d2, d1 + 2, wF, wR, wC),
                              getW(d2, d1 + 3, wF, wR, wC));
                      value += dot(xValues, wValues);
                    }
                    if (inputDepthVec4Remainder == 1) {
                        ${o?`value += getX(batch, xF, xR, xC, inputDepthNearestVec4)
                          * getW(d2, inputDepthNearestVec4, wF, wR, wC);`:`value += getX(batch, inputDepthNearestVec4, xF, xR, xC)
                          * getW(d2, inputDepthNearestVec4, wF, wR, wC);`}
                    } else if (inputDepthVec4Remainder == 2) {
                      ${o?`let xValues = vec2<${l}>(
                        getX(batch, xF, xR, xC, inputDepthNearestVec4),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 1));
                      `:`let xValues = vec2<${l}>(
                        getX(batch, inputDepthNearestVec4, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 1, xF, xR, xC));
                    `}
                    let wValues = vec2<${l}>(
                      getW(d2, inputDepthNearestVec4, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 1, wF, wR, wC));
                      value += dot(xValues, wValues);
                    } else if (inputDepthVec4Remainder == 3) {
                      ${o?`let xValues = vec3<${l}>(
                        getX(batch, xF, xR, xC, inputDepthNearestVec4),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 1),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 2));
                      `:`let xValues = vec3<${l}>(
                        getX(batch, inputDepthNearestVec4, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 1, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 2, xF, xR, xC));
                    `}
                    let wValues = vec3<${l}>(
                      getW(d2, inputDepthNearestVec4, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 1, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 2, wF, wR, wC));
                      value += dot(xValues, wValues);
                    }
                  }
                }
              }
              ${p?"value = value + getBiasByOutputCoords(coords)":""};
              ${y}
              result[global_idx] = ${l}(value);
          }`}}}}),uA=F(()=>{ur(),un(),uc(),uk(),aP=(e,r,i,a)=>{let n=e.length>2,s=n?"value += b[output_channel];":"",o=e[0].dims,u=e[1].dims,l="NHWC"===r.format,d=l?i[3]:i[1],p=d/r.group,c=l&&p>=4?tK(d):1,h=tc.size(i)/c,f=[{type:12,data:h},{type:12,data:r.dilations},{type:12,data:[r.strides[0],r.strides[1]]},{type:12,data:[r.pads[0],r.pads[1]]},{type:12,data:p}];return ac(r,f),f.push(...tj(o,[u[0],u[1],u[2],u[3]/c])),f.push(...tj([i[0],i[1],i[2],i[3]/c])),{name:"GroupedConv",shaderCache:{hint:`${r.cacheKey}_${c}`,inputDependencies:n?["rank","rank","rank"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:a?a(i):i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(h/64)},programUniforms:f}),getShaderSource:a=>{let d=t1("output",e[0].dataType,i.length,c),p=tH(d.type.tensor),h=ap(r,d.type.value,p),f=t0("x",e[0].dataType,o.length),m=t0("w",e[1].dataType,u.length,c),g=[f,m];n&&g.push(t0("b",e[2].dataType,e[2].dims,c));let y=[{name:"output_size",type:"u32"},{name:"dilations",type:"u32",length:r.dilations.length},{name:"strides",type:"u32",length:2},{name:"pads",type:"u32",length:2},{name:"output_channels_per_group",type:"u32"}];ah(r,y);let _=l?`
      for (var wHeight: u32 = 0u; wHeight < uniforms.w_shape[0]; wHeight++) {
        let xHeight = xRCCorner.x + wHeight * uniforms.dilations[0];

        if (xHeight < 0u || xHeight >= uniforms.x_shape[1]) {
          continue;
        }

        for (var wWidth: u32 = 0u; wWidth < uniforms.w_shape[1]; wWidth++) {
          let xWidth = xRCCorner.y + wWidth * uniforms.dilations[1];
          if (xWidth < 0u || xWidth >= uniforms.x_shape[2]) {
            continue;
          }

          for (var wInChannel: u32 = 0u; wInChannel < uniforms.w_shape[2]; wInChannel++) {
            let input_channel = in_channel_offset + wInChannel;
            let xVal = ${f.get("batch","xHeight","xWidth","input_channel")};
            let wVal = ${m.get("wHeight","wWidth","wInChannel","output_channel")};
            value += xVal * wVal;
          }
        }
      }
      `:`
      for (var wInChannel: u32 = 0u; wInChannel < uniforms.w_shape[1]; wInChannel++) {
        let input_channel = in_channel_offset + wInChannel;
        for (var wHeight: u32 = 0u; wHeight < uniforms.w_shape[2]; wHeight++) {
          let xHeight = xRCCorner.x + wHeight * uniforms.dilations[0];

          if (xHeight < 0u || xHeight >= uniforms.x_shape[2]) {
            continue;
          }

          for (var wWidth: u32 = 0u; wWidth < uniforms.w_shape[3]; wWidth++) {
            let xWidth = xRCCorner.y + wWidth * uniforms.dilations[1];
            if (xWidth < 0u || xWidth >= uniforms.x_shape[3]) {
              continue;
            }

            let xVal = ${f.get("batch","input_channel","xHeight","xWidth")};
            let wVal = ${m.get("output_channel","wInChannel","wHeight","wWidth")};
            value += xVal * wVal;
          }
        }
      }
      `;return`
  ${a.registerUniforms(y).declareVariables(...g,d)}

  ${a.mainStart()}
    ${a.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let outputIndices = ${d.offsetToIndices("global_idx")};
    let batch: u32 = outputIndices[0];
    let output_channel: u32 = outputIndices[${l?3:1}];
    let xRCCorner: vec2<u32> = vec2<u32>(outputIndices[${l?1:2}], outputIndices[${l?2:3}]) * uniforms.strides - uniforms.pads;
    let group_id: u32 = output_channel * ${c} / uniforms.output_channels_per_group;
    var in_channel_offset = group_id * uniforms.w_shape[${l?2:1}];

    var value: ${d.type.value} = ${d.type.value}(0);
    ${_}
    ${s}
    ${h}
    ${d.setByOffset("global_idx","value")}
  }`}}},aU=(e,r,i,a)=>{let n=e.length>2,s=tK(i[3]),o=tK(i[2]),u=tc.size(i)/s/o,l=[e[0].dims[0],e[0].dims[1],e[0].dims[2],e[0].dims[3]/s],d=[e[1].dims[0],e[1].dims[1],e[1].dims[2],e[1].dims[3]/s],p=[i[0],i[1],i[2],i[3]/s],c=[{type:12,data:u},{type:6,data:[r.strides[0],r.strides[1]]},{type:6,data:[r.pads[0],r.pads[1]]}];ac(r,c),c.push(...tj(l,d,p));let h=(o-1)*r.strides[1]+d[1];return{name:"GroupedConv-Vectorize",shaderCache:{hint:`${r.cacheKey};${s};${o};${h};${d[0]};${d[1]}`,inputDependencies:n?["rank","rank","type"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:a?a(i):i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(u/64)},programUniforms:c}),getShaderSource:i=>{let a=t1("output",e[0].dataType,p.length,s),u=tH(a.type.tensor),c=ap(r,a.type.value,u),f=t0("x",e[0].dataType,l.length,s),m=t0("w",e[1].dataType,d.length,s),g=[f,m];n&&g.push(t0("b",e[2].dataType,e[2].dims,s));let y=[{name:"output_size",type:"u32"},{name:"strides",type:"i32",length:2},{name:"pads",type:"i32",length:2}];return ah(r,y),`
  ${i.registerUniforms(y).declareVariables(...g,a)}
  ${i.mainStart()}
    ${i.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let width0 = uniforms.output_shape[3];
    let output_channel = global_idx % width0;
    var index1 = global_idx / width0;
    let width1 = uniforms.output_shape[2] / ${o}u;
    let col = (index1 % width1) * ${o}u;
    index1 = index1 / width1;
    let row = index1 % uniforms.output_shape[1];
    let batch = index1 / uniforms.output_shape[1];

    let x_corner = vec2<i32>(i32(row), i32(col)) * uniforms.strides - uniforms.pads;

    var x_vals: array<${f.type.value}, ${h}>;
    var values: array<${a.type.value}, ${o}>;
    let input_channel = output_channel;
    // Use constant instead of uniform can give better performance for w's height/width.
    for (var w_height: u32 = 0u; w_height < ${d[0]}; w_height++) {
      let x_height = x_corner.x + i32(w_height);
      if (x_height >= 0 && u32(x_height) < uniforms.x_shape[1]) {
        for (var i = 0; i < ${h}; i++) {
          let x_width = x_corner.y + i;
          if (x_width >= 0 && u32(x_width) < uniforms.x_shape[2]) {
            x_vals[i] = ${f.get("batch","u32(x_height)","u32(x_width)","input_channel")};
          } else {
            x_vals[i] = ${f.type.value}(0);
          }
        }
        for (var w_width: u32 = 0u; w_width < ${d[1]}; w_width++) {
          let w_val = ${m.get("w_height","w_width","0","output_channel")};
          for (var i = 0u; i < ${o}u; i++) {
            values[i] = fma(x_vals[i * u32(uniforms.strides[1]) + w_width], w_val, values[i]);
          }
        }
      }
    }

    for (var i = 0u; i < ${o}u; i++) {
      var value = values[i];
      ${n?"value += b[output_channel];":""}
      ${c}
      ${a.set("batch","row","col + i","output_channel","value")};
    }
  }`}}}}),uO=F(()=>{un(),uz(),uC(),uE(),uA(),uk(),uI(),uh(),aL=(e,r,i,a,n,s)=>{let o=e[0],u=e.slice(s?1:2,s?3:4),l=u.length,d=r[0],p=r.slice(2).map((e,r)=>e+(e-1)*(i[r]-1)),c=u.map((e,r)=>e+a[r]+a[r+l]).map((e,r)=>Math.floor((e-p[r]+n[r])/n[r]));return c.splice(0,0,o),c.splice(s?3:1,0,d),c},aq=[2,3,1,0],aW=(e,r)=>{if(!e||2!==e.length&&3!==e.length)throw Error("Conv requires 2 or 3 inputs");if(e[0].dims.length>5)throw Error("greater than 5D is not supported");if(e[0].dims.length!==e[1].dims.length)throw Error("filter does not have same dimension as input");if(e[0].dims["NHWC"===r.format?e[0].dims.length-1:1]!==e[1].dims[1]*r.group)throw Error("FILTER_IN_CHANNEL should be equal to DATA_CHANNEL");if(3===e.length&&(1!==e[2].dims.length||e[1].dims[0]!==e[2].dims[0]))throw Error("invalid bias");let i=e[0].dims.length-2;if(r.dilations.length!==i)throw Error(`dilations should be ${i}D`);if(r.strides.length!==i)throw Error(`strides should be ${i}D`);if(r.pads.length!==2*i)throw Error(`pads should be ${2*i}D`);if(0!==r.kernelShape.length&&r.kernelShape.length!==e[1].dims.length-2)throw Error("invalid kernel shape")},aV=(e,r)=>{let i=e.kernelShape.slice();i.length<r[1].dims.length-2&&i.push(...Array(r[1].dims.length-2-i.length).fill(0));for(let e=2;e<r[1].dims.length;++e)0===i[e-2]&&(i[e-2]=r[1].dims[e]);let a=e.pads.slice();th.adjustPadsBasedOnAutoPad(r[0].dims,e.strides,e.dilations,i,a,"NHWC"===e.format,e.autoPad);let n=Object.assign({},e);return Object.assign(n,{kernelShape:i,pads:a}),n},aG=e=>{let r=af(e),i=e.format;return{autoPad:["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][e.auto_pad],format:i,dilations:e.dilations,group:e.group,kernelShape:e.kernel_shape,pads:e.pads,strides:e.strides,wIsConst:e.w_is_const(),...r,cacheKey:`${e.format};${r.activation};`}},aH=(e,r,i,a)=>{let n="NHWC"===i.format,s=aL(r[0].dims,r[1].dims,i.dilations,i.pads,i.strides,n);if(1!==i.group){let o=[r[0]];if(n){let a=e.kernelCustomData.wT??e.compute(rr(r[1],aq),{inputs:[1],outputs:[i.wIsConst?-2:-1]})[0];i.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=a),o.push(a)}else o.push(r[1]);3===r.length&&o.push(r[2]),!e.adapterInfo.isArchitecture("ampere")&&n&&r[1].dims[0]===i.group&&1===r[1].dims[1]&&1===i.dilations[0]&&1===i.dilations[1]?e.compute(aU(o,i,s,a),{inputs:o}):e.compute(aP(o,i,s,a),{inputs:o});return}let o=3===r.length,u=r[0].dims[n?1:2],l=r[0].dims[n?2:3],d=r[0].dims[n?3:1],p=r[1].dims[2],c=r[1].dims[3],h=s[n?1:2],f=s[n?2:3],m=s[n?3:1],g=n&&p===u&&c===l&&0===i.pads[0]&&0===i.pads[1];if(g||1===p&&1===c&&1===i.dilations[0]&&1===i.dilations[1]&&1===i.strides[0]&&1===i.strides[1]&&0===i.pads[0]&&0===i.pads[1]){let p=s[0],c,y,_,$=[];if(n){let a=e.kernelCustomData.wT??e.compute(rr(r[1],aq),{inputs:[1],outputs:[i.wIsConst?-2:-1]})[0];if(i.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=a),g){let e=u*l*d;c=r[0].reshape([1,p,e]),y=a.reshape([1,e,m]),_=[1,p,m]}else c=r[0].reshape([p,u*l,d]),y=a.reshape([1,d,m]),_=[p,h*f,m];$.push(c),$.push(y)}else c=r[0].reshape([p,d,u*l]),y=r[1].reshape([1,m,d]),_=[p,m,h*f],$.push(y),$.push(c);o&&$.push(r[2]);let b=_[2],v=$[0].dims[$[0].dims.length-1];b<8&&v<8?e.compute(a$($,i,s,_,n,a),{inputs:$}):e.compute(aI($,i,s,_,n,a),{inputs:$});return}let y=e.kernelCustomData.wT??e.compute(rr(r[1],aq),{inputs:[1],outputs:[i.wIsConst?-2:-1]})[0];i.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=y);let _=[r[0],y];o&&_.push(r[2]);let $=n?h*f:m,b=n?m:h*f,v=p*c*d;e.compute(az(_,i,s,$,b,v,o,!0,a),{inputs:_})},aF=(e,r)=>{let i="NHWC"===r.format,a=[e.inputs[0].reshape(i?[e.inputs[0].dims[0],1,e.inputs[0].dims[1],e.inputs[0].dims[2]]:[e.inputs[0].dims[0],e.inputs[0].dims[1],1,e.inputs[0].dims[2]]),e.inputs[1].reshape([e.inputs[1].dims[0],e.inputs[1].dims[1],1,e.inputs[1].dims[2]])];3===e.inputs.length&&a.push(e.inputs[2]);let n=[0,r.pads[0],0,r.pads[1]],s=[1].concat(r.strides),o=[1].concat(r.dilations),u=[1].concat(r.kernelShape),l=aV({...r,pads:n,strides:s,dilations:o,kernelShape:u},a);aH(e,a,l,e=>i?[e[0],e[2],e[3]]:[e[0],e[1],e[3]])},aj=(e,r,i)=>{let a="NHWC"===i.format?"channelsLast":"channelsFirst",n=aV(i,r),s="NOTSET"===i.autoPad?i.pads:i.autoPad,o=aD(r[0].dims,r[1].dims,i.strides,i.dilations,s,!1,a);e.compute(aN(r,n,o.outShape,[o.filterDepth,o.filterHeight,o.filterWidth],[o.padInfo.front,o.padInfo.top,o.padInfo.left],a))},aK=(e,r)=>{if(aW(e.inputs,r),3===e.inputs[0].dims.length)aF(e,r);else if(5===e.inputs[0].dims.length)aj(e,e.inputs,r);else{let i=aV(r,e.inputs);aH(e,e.inputs,i)}}}),uR=F(()=>{ur(),ua(),un(),uc(),aZ=(e,r,i)=>{let a=e.length>2,n=r.outputShape,s="NHWC"===r.format,o=r.group,u=e[1].dims,l=u[2]/o,d=u[3],p=s?tK(l):1,c=s&&1===d&&l>=4,h=c?4*Math.floor(l/4):Math.floor(l/p)*p,f=l-h,m=s?tK(d):1,g=s?1===d?p:m:1,y=tc.size(n)/m,_=[Math.ceil(y/64),1,1];tl("verbose",()=>`[conv2d_backprop_webgpu] dispatch = ${_}`);let $=["rank","rank"],b=[r.strides[0],r.strides[1]],v=[r.kernelShape[s?1:2],r.kernelShape[s?2:3]],w=[r.dilations[0],r.dilations[1]],x=[v[0]+(r.dilations[0]<=1?0:(r.kernelShape[s?1:2]-1)*(r.dilations[0]-1)),v[1]+(r.dilations[1]<=1?0:(r.kernelShape[s?2:3]-1)*(r.dilations[1]-1))],k=[x[0]-1-Math.floor((r.pads[0]+r.pads[2])/2),x[1]-1-Math.floor((r.pads[1]+r.pads[3])/2)],S=[{type:12,data:y},{type:12,data:b},{type:12,data:v},{type:12,data:w},{type:12,data:x},{type:6,data:k},{type:12,data:h},{type:12,data:l},{type:12,data:d},...tj(e[0].dims,e[1].dims)];return a&&(S.push(...tj(e[2].dims)),$.push("rank")),S.push(...tj(n)),{name:"ConvTranspose2D",shaderCache:{hint:`${r.cacheKey};${p}${g}${m}${c}${f}`,inputDependencies:$},getRunData:()=>({dispatchGroup:{x:_[0],y:_[1],z:_[2]},outputs:[{dims:i?i(n):n,dataType:e[0].dataType}],programUniforms:S}),getShaderSource:r=>{let i=[{name:"output_size",type:"u32"},{name:"strides",type:"u32",length:b.length},{name:"filter_dims",type:"u32",length:v.length},{name:"dilations",type:"u32",length:v.length},{name:"effective_filter_dims",type:"u32",length:x.length},{name:"pads",type:"i32",length:k.length},{name:"input_channels_per_group_int",type:"u32"},{name:"input_channels_per_group",type:"u32"},{name:"output_channels_per_group",type:"u32"}],o=tH(e[0].dataType),u=s?1:2,l=s?2:3,d=s?3:1,h=t0("W",e[1].dataType,e[1].dims.length,g),y=t0("Dy",e[0].dataType,e[0].dims.length,p),_=[y,h];a&&_.push(t0("bias",e[2].dataType,[n[d]].length,m));let $=t1("result",e[0].dataType,n.length,m),w=`
            let outputIndices = ${$.offsetToIndices(`global_idx * ${m}`)};
            let batch = ${$.indicesGet("outputIndices",0)};
            let d1 = ${$.indicesGet("outputIndices",d)};
            let r = ${$.indicesGet("outputIndices",u)};
            let c = ${$.indicesGet("outputIndices",l)};
            let dyCorner = vec2<i32>(i32(r), i32(c)) - uniforms.pads;
            let dyRCorner = dyCorner.x;
            let dyCCorner = dyCorner.y;
            let groupId = d1 / uniforms.output_channels_per_group;
            let wOutChannel = d1 - groupId * uniforms.output_channels_per_group;
            // Convolve dy(?, ?, d2) with w(:, :, d1, d2) to compute dx(xR, xC, d1).
            // ? = to be determined. : = across all values in that axis.
            var dotProd = ${$.type.value}(0.0);
            var wR: u32 = 0;
            if (uniforms.dilations.x == 1) {
              // Minimum wR >= 0 that satisfies (dyRCorner + wR) % (uniforms.strides.x) == 0
              wR = u32(((dyRCorner + i32(uniforms.strides.x) - 1) / i32(uniforms.strides.x)) * i32(uniforms.strides.x) - dyRCorner);
            }
            for (; wR < uniforms.effective_filter_dims.x; wR = wR + 1) {
              if (wR % uniforms.dilations.x != 0) {
                continue;
              }
              let dyR = (${o}(dyRCorner) + ${o}(wR)) / ${o}(uniforms.strides[0]);
              let wRPerm = uniforms.filter_dims.x - 1 - wR / uniforms.dilations.x;
              if (dyR < 0.0 || dyR >= ${o}(uniforms.Dy_shape[${u}]) || fract(dyR) > 0.0 ||
                  wRPerm < 0) {
                continue;
              }
              let idyR: u32 = u32(dyR);
              var wC: u32 = 0;
              if (uniforms.dilations.y == 1) {
                // Minimum wC >= 0 that satisfies (dyCCorner + wC) % (uniforms.strides.y) == 0
                wC = u32(((dyCCorner + i32(uniforms.strides.y) - 1) / i32(uniforms.strides.y)) * i32(uniforms.strides.y) - dyCCorner);
              }
              for (; wC < uniforms.effective_filter_dims.y; wC = wC + 1) {
                if (wC % uniforms.dilations.y != 0) {
                  continue;
                }
                let dyC = (${o}(dyCCorner) + ${o}(wC)) / ${o}(uniforms.strides.y);
                let wCPerm = uniforms.filter_dims.y - 1 - wC / uniforms.dilations.y;
                if (dyC < 0.0 || dyC >= ${o}(uniforms.Dy_shape[${l}]) ||
                    fract(dyC) > 0.0 || wCPerm < 0) {
                  continue;
                }
                let idyC: u32 = u32(dyC);
                var inputChannel = groupId * uniforms.input_channels_per_group;
                ${c?`
                var x_offset = ${y.indicesToOffset(`${y.type.indices}(batch, idyR, idyC, inputChannel)`)} / ${p};
                var w_offset = ${h.indicesToOffset(`${h.type.indices}(wRPerm, wCPerm, inputChannel, wOutChannel)`)} / ${g};
                  `:""}
                for (var d2: u32 = 0; d2 < uniforms.input_channels_per_group_int; d2 = d2 + ${c?4:p}) {
                  ${(()=>{let e="";if(c)4===p?e+=`
        let xValue = ${y.getByOffset("x_offset")};
        let wValue = ${h.getByOffset("w_offset")};
        dotProd = dotProd + dot(xValue, wValue);
        x_offset += 1u;
        w_offset += 1u;`:2===p?e+=`
          dotProd = dotProd + dot(vec4<${o}>(${y.getByOffset("x_offset")}, ${y.getByOffset("x_offset + 1u")}), vec4<${o}>(${h.getByOffset("w_offset")}, ${h.getByOffset("w_offset + 1u")}));
          x_offset += 2u;
          w_offset += 2u;`:1===p&&(e+=`
          dotProd = dotProd + dot(vec4<${o}>(${y.getByOffset("x_offset")}, ${y.getByOffset("x_offset + 1u")}, ${y.getByOffset("x_offset + 2u")}, ${y.getByOffset("x_offset + 3u")}), vec4<${o}>(${h.getByOffset("w_offset")}, ${h.getByOffset("w_offset + 1u")}, ${h.getByOffset("w_offset + 2u")}, ${h.getByOffset("w_offset + 3u")}));
          x_offset += 4u;
          w_offset += 4u;`);else if(e+=`
                  let xValue = ${s?y.getByOffset(`${y.indicesToOffset(`${y.type.indices}(batch, idyR, idyC, inputChannel)`)} / ${p}`):y.get("batch","inputChannel","idyR","idyC")};
        `,1===p)e+=`
          let w_offset = ${h.indicesToOffset(`${h.type.indices}(u32(wRPerm), u32(wCPerm), inputChannel, wOutChannel)`)};
          let wValue = ${h.getByOffset(`w_offset / ${g}`)};
          dotProd = dotProd + xValue * wValue;`;else for(let r=0;r<p;r++)e+=`
            let wValue${r} = ${h.getByOffset(`${h.indicesToOffset(`${h.type.indices}(u32(wRPerm), u32(wCPerm), inputChannel + ${r}, wOutChannel)`)} / ${g}`)};
            dotProd = dotProd + xValue[${r}] * wValue${r};`;return e})()}
                  inputChannel = inputChannel + ${c?4:p};
                }
                ${(()=>{if(0===f)return"";if(!c)throw Error(`packInputAs4 ${c} is not true.`);let e="";if(1===p){e+="dotProd = dotProd";for(let r=0;r<f;r++)e+=`
            + ${y.getByOffset(`x_offset + ${r}`)} * ${h.getByOffset(`w_offset + ${r}`)}`;e+=";"}else if(2===p){if(2!==f)throw Error(`Invalid inputChannelsRemainder ${f}.`);e+=`
          let xValue = ${y.getByOffset("x_offset")};
          let wValue = ${h.getByOffset("w_offset")};
          dotProd = dotProd + dot(xValue, wValue);`}return e})()}
                wC = wC + uniforms.strides.y - 1;
              }
              wR = wR + uniforms.strides[0] - 1;
            }
            let value = dotProd${a?` + bias[d1 / ${m}]`:""};
            ${$.setByOffset("global_idx","value")};
          `;return`
    ${r.registerUniforms(i).declareVariables(..._,$)}
      ${r.mainStart()}
      ${r.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")};
    ${w}}`}}}}),uB=F(()=>{uR(),uk(),uh(),aQ=(e,r,i,a,n,s)=>(e-1)*r+i+(a-1)*n+1-s,aX=(e,r,i,a,n)=>{let s=Math.floor(e/2);"SAME_UPPER"===r?(i[a]=s,i[n]=e-s):"SAME_LOWER"===r&&(i[a]=e-s,i[n]=s)},aY=(e,r,i,a,n,s,o,u,l,d)=>{let p=e.length-2,c=0===d.length;l.length<p&&l.push(...Array(p-l.length).fill(0));let h=e[0],f=r[u?3:1]*n;for(let n=0,h=e.length-p-(u?1:0);n<p;++n,++h){let u=e[h],f=c?u*o[n]:d[n];aX(aQ(u,o[n],s[n],r[h],i[n],f),a,s,n,n+p),c&&d.push(o[n]*(u-1)+l[n]+(r[h]-1)*i[n]+1-s[n]-s[n+p])}d.splice(0,0,h),d.splice(u?3:1,0,f)},aJ=(e,r)=>{let i=e.kernelShape.slice();if(0===e.kernelShape.length||0===e.kernelShape.reduce((e,r)=>e*r,1)){i.length=0;for(let e=2;e<r[1].dims.length;++e)i.push(r[1].dims[e])}let a="NHWC"===e.format;i.splice(0,0,r[1].dims[0]),i.splice(a?3:1,0,r[1].dims[1]);let n=e.pads.slice(),s=e.outputShape.slice(),o=e.outputPadding.slice(),u=r[0].dims,l=e.dilations.slice();0===l.reduce((e,r)=>e+r,0)&&(l=Array(r[0].dims.length-2).fill(1));let d=e.strides.slice();0===d.reduce((e,r)=>e+r,0)&&(d=Array(r[0].dims.length-2).fill(1)),aY(u,i,l,e.autoPad,e.group,n,d,a,o,s);let p=Object.assign({},e);return Object.assign(p,{kernelShape:i,pads:n,outputPadding:o,outputShape:s,dilations:l,strides:d}),p},a0=e=>{let r=af(e),i=e.format,a=["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][typeof e.autoPad>"u"?0:e.autoPad],n=e.dilations,s=e.group??1,o=e.kernelShape,u=e.pads,l=e.strides,d=e.wIsConst();return{autoPad:a,format:i,dilations:n,group:s,kernelShape:o,outputPadding:e.outputPadding,outputShape:e.outputShape,pads:u,strides:l,wIsConst:d,...r,cacheKey:`${e.format};${r.activation};`}},a1=(e,r)=>{if(!e||2!==e.length&&3!==e.length)throw Error("Conv requires 2 or 3 inputs");if(4!==e[0].dims.length&&3!==e[0].dims.length)throw Error("currently only support 2-dimensional conv");if(e[0].dims.length!==e[1].dims.length)throw Error("filter does not have same dimension as input");if(e[0].dims["NHWC"===r.format?e[0].dims.length-1:1]!==e[1].dims[0])throw Error("FILTER_IN_CHANNEL should be equal to DATA_CHANNEL");let i=e[1].dims[1]*r.group;if(3===e.length&&(1!==e[2].dims.length||e[2].dims[0]!==i))throw Error("invalid bias");let a=e[0].dims.length-2;if(r.dilations.reduce((e,r)=>e+r,0)>0&&r.dilations.length!==a)throw Error(`dilations should be ${a}D`);if(r.strides.reduce((e,r)=>e+r,0)>0&&r.strides.length!==a)throw Error(`strides should be ${a}D`);if(r.pads.reduce((e,r)=>e+r,0)>0&&r.pads.length!==2*a)throw Error(`pads should be ${2*a}D`);if(r.outputPadding.length!==a&&0!==r.outputPadding.length)throw Error(`output_padding should be ${a}D`);if(r.kernelShape.reduce((e,r)=>e+r,0)>0&&0!==r.kernelShape.length&&r.kernelShape.length!==e[1].dims.length-2)throw Error("invalid kernel shape");if(0!==r.outputShape.length&&r.outputShape.length!==e[0].dims.length-2)throw Error("invalid output shape")},a2=(e,r,i,a)=>{let n=e.kernelCustomData.wT??e.compute(rr(r[1],[2,3,0,1]),{inputs:[1],outputs:[i.wIsConst?-2:-1]})[0];i.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=n);let s=[r[0],n];3===r.length&&s.push(r[2]),e.compute(aZ(s,i,a),{inputs:s})},a3=(e,r)=>{let i="NHWC"===r.format,a=[e.inputs[0].reshape(i?[e.inputs[0].dims[0],1,e.inputs[0].dims[1],e.inputs[0].dims[2]]:[e.inputs[0].dims[0],e.inputs[0].dims[1],1,e.inputs[0].dims[2]]),e.inputs[1].reshape([e.inputs[1].dims[0],e.inputs[1].dims[1],1,e.inputs[1].dims[2]])];3===e.inputs.length&&a.push(e.inputs[2]);let n=r.kernelShape;(0===n.length||0===n[0])&&(n=[e.inputs[1].dims[2]]);let s=r.dilations;(0===s.length||0===s[0])&&(s=[1]);let o=r.strides;(0===o.length||0===o[0])&&(o=[1]);let u=r.pads;0===u.length&&(u=[0,0]),u=[0,u[0],0,u[1]],o=[1].concat(o),s=[1].concat(s),n=[1].concat(n);let l=r.outputPadding;l=[0].concat(l);let d=aJ({...r,pads:u,strides:o,dilations:s,kernelShape:n,outputPadding:l},a);a2(e,a,d,e=>i?[e[0],e[2],e[3]]:[e[0],e[1],e[3]])},a4=(e,r)=>{if(a1(e.inputs,r),3===e.inputs[0].dims.length)a3(e,r);else{let i=aJ(r,e.inputs);a2(e,e.inputs,i)}}}),uM=F(()=>{ur(),un(),up(),uc(),a6=(e,r,i,a)=>{let n=tc.size(r),s=r.length,o=t0("input",e,s),u=t1("output",e,s),l=6===i.dataType?i.getInt32Array()[0]:Number(i.getBigInt64Array()[0]),d=tc.normalizeAxis(l,s);return{name:"CumSum",shaderCache:{hint:a.cacheKey,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:r,dataType:e}],dispatchGroup:{x:Math.ceil(n/64)},programUniforms:[{type:12,data:n},{type:12,data:d},...tj(r,r)]}),getShaderSource:e=>{let r=` i32(${o.indicesGet("inputIndices","uniforms.axis")}) `,i=tY("uniforms.input_shape","uniforms.axis",s),n=a.reverse?r+(a.exclusive?" + 1":""):"0",l=a.reverse?i:r+(a.exclusive?"":" + 1");return`
                ${e.registerUniform("outputSize","u32").registerUniform("axis","u32").declareVariables(o,u)}
                ${e.mainStart()}
                  ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
                  var inputIndices = ${u.offsetToIndices("global_idx")};
                  var sum = ${u.type.value}(0);
                  let first : i32 = ${n};
                  let last : i32 = ${l};
                  for (var i : i32 = first; i < last; i++) {
                    ${o.indicesSet("inputIndices","uniforms.axis","u32(i)")};
                    sum = sum + ${o.getByIndices("inputIndices")};
                  }
                  ${u.setByOffset("global_idx","sum")};
                }`}}},a8=(e,r)=>{let i=e.inputs[0].dims,a=e.inputs[0].dataType,n=e.inputs[1];e.compute(a6(a,i,n,r),{inputs:[0]})},a5=e=>{let r=1===e.exclusive,i=1===e.reverse;return tW({exclusive:r,reverse:i})}}),uD=F(()=>{ur(),un(),up(),uc(),a7=e=>{if(!e||1!==e.length)throw Error("DepthToSpace requires 1 input.");if(4!==e[0].dims.length)throw Error("DepthToSpace requires 4D input.")},a9=(e,r,i,a)=>{let n=[];n.push(`fn perm(i: ${a.type.indices}) -> ${i.type.indices} {
    var a: ${i.type.indices};`);for(let a=0;a<r;++a)n.push(i.indicesSet("a",e[a],`i[${a}]`));return n.push("return a;}"),n.join(`
`)},ne=(e,r)=>{let i,a,n,s,o,u,l="NHWC"===r.format,d=r.blocksize,p="DCR"===r.mode;l?([i,a,n,s]=e.dims,o=p?[i,a,n,d,d,s/d**2]:[i,a,n,s/d**2,d,d],u=p?[0,1,3,2,4,5]:[0,1,4,2,5,3]):([i,a,n,s]=[e.dims[0],e.dims[2],e.dims[3],e.dims[1]],o=p?[i,d,d,s/d**2,a,n]:[i,s/d**2,d,d,a,n],u=p?[0,3,4,1,5,2]:[0,1,4,2,5,3]);let c=e.reshape(o),h=c.dims.length,f=e.dataType,m=t0("a",f,h),g=t1("output",f,h);return{name:"DepthToSpace",shaderCache:{hint:`${e.dims};${r.blocksize};${r.mode}`,inputDependencies:["rank"]},getRunData:e=>{let r=l?[i,a*d,n*d,s/d**2]:[i,s/d**2,a*d,n*d],o=tc.size(r),p=c.dims,h=tc.sortBasedOnPerm(p,u);return{outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(o/64)},programUniforms:[{type:12,data:o},...tj(p,h)]}},getShaderSource:e=>`
  ${e.registerUniform("output_size","u32").declareVariables(m,g)}

  ${a9(u,h,m,g)}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let indices = ${g.offsetToIndices("global_idx")};
    let aIndices = perm(indices);

    ${g.setByOffset("global_idx",m.getByIndices("aIndices"))}
  }`}},nt=(e,r)=>{a7(e.inputs),e.compute(ne(e.inputs[0],r))},nr=e=>tW({blocksize:e.blocksize,mode:e.mode,format:e.format})}),uN=F(()=>{ur(),un(),up(),uc(),ni=2*Math.PI,na=e=>{let r=[],i=e;for(let e of[4,2,3,5])for(;i%e==0;)r.push(e),i/=e;return 1===i?r:void 0},nn=e=>{let r=e.toPrecision(9);return/[.eE]/.test(r)?r:`${r}.0`},ns=(e,r,i,a,n)=>{let s=i/e,o=512-a,u=e=>`smem[${o}u + base + ${e*r}u]`,l=`  for (var t = local_idx; t < ${s}u; t += 256u) {
`;l+=`    let twiddleIndex = t % ${r}u;
    let angleUnit = f32(twiddleIndex);
    var leg: array<vec2<f32>, 5>;
`;for(let i=0;i<e;i++){let o=`${a}u + t + ${i*s}u`;if(0===i)l+=`    leg[0] = smem[${o}];
`;else{let a=n*ni*i/(e*r);l+=`    { let a = ${nn(a)} * angleUnit; leg[${i}] = cmul(smem[${o}], vec2<f32>(cos(a), sin(a))); }
`}}if(l+=`    let base = (t / ${r}u) * ${r*e}u + twiddleIndex;
`,2===e)l+=`    ${u(0)} = leg[0] + leg[1];
    ${u(1)} = leg[0] - leg[1];
`;else if(4===e)l+=`    let evenSum = leg[0] + leg[2]; let evenDiff = leg[0] - leg[2];
    let oddSum = leg[1] + leg[3]; let oddDiff = leg[1] - leg[3];
    let oddRot = ${n<0?"vec2<f32>(oddDiff.y, -oddDiff.x)":"vec2<f32>(-oddDiff.y, oddDiff.x)"};
    ${u(0)} = evenSum + oddSum;
    ${u(1)} = evenDiff + oddRot;
    ${u(2)} = evenSum - oddSum;
    ${u(3)} = evenDiff - oddRot;
`;else for(let r=0;r<e;r++){let i=["leg[0]"];for(let a=1;a<e;a++){let s=n*ni*(a*r)/e,o=nn(Math.cos(s)),u=nn(Math.sin(s));i.push(`vec2<f32>(leg[${a}].x*${o} - leg[${a}].y*${u}, leg[${a}].x*${u} + leg[${a}].y*${o})`)}l+=`    ${u(r)} = ${i.join(" + ")};
`}return`${l}  }
  workgroupBarrier();
`},no=(e,r,i)=>{let a="",n=1,s=0;for(let o of e)a+=ns(o,n,r,s,i),n*=o,s=512-s;return{code:a,resultOffset:s}},nu=(e,r,i,a,n)=>{let s=e.dims,o=s.length,u=s[o-1],l=s[r],d=i&&a?(l-1)*2:l;void 0!==n&&(d=n);let p=i&&a?1:2,c=a&&!i?Math.floor(d/2)+1:d,h=s.slice();h[r]=c,h[o-1]=p;let f=1;for(let e=r+1;e<o-1;e++)f*=s[e];let m=tc.size(s)/u/l;return{dataType:e.dataType,outputDims:h,length:d,signalLength:l,inner:f,batch:m,inputComponents:u,outputComponents:p,outputLength:c,inverse:i,onesided:a}},nl=(e,r)=>[r,e.length,e.inputComponents,e.outputComponents,e.inverse,e.onesided].join(";"),nd=e=>[{type:12,data:e.batch},{type:12,data:e.signalLength},{type:12,data:e.inner},{type:12,data:e.outputLength}],np=(e,r,i)=>e.registerUniform("batch","u32").registerUniform("signalLength","u32").registerUniform("inner","u32").registerUniform("outputLength","u32").declareVariables(r,i),nc=e=>{let{dataType:r,length:i,inputComponents:a,outputComponents:n,inverse:s,onesided:o}=e,u=tF(r),l=s?1:-1,d=s?1/i:1,p=na(i);return{name:"DFT",shaderCache:{hint:nl(e,"fft"),inputDependencies:["type"]},getShaderSource:e=>{let c=t0("x",r,[1]),h=t1("y",r,[1]),f=e=>{let r=`inBase + (${e}) * uniforms.inner * ${a}u`,i=`f32(${c.getByOffset(r)})`,n=2===a?`f32(${c.getByOffset(`${r} + 1u`)})`:"0.0";return`vec2<f32>(${i}, ${n})`},m;if(s&&o){let e=Math.floor(i/2)+1,r=i%2==0?`select(provided, provided - 1u, provided == ${e}u)`:"provided";m=`
    let provided = min(uniforms.signalLength, ${e}u);
    for (var i = local_idx; i < ${i}u; i += 256u) {
      if (i < provided) { smem[i] = ${f("i")}; } else { smem[i] = vec2<f32>(0.0); }
    }
    workgroupBarrier();
    for (var k = local_idx + 1u; k < ${r}; k += 256u) {
      let h = smem[k];
      smem[${i}u - k] = vec2<f32>(h.x, -h.y);
    }
    workgroupBarrier();`}else m=`
    let loadCount = min(uniforms.signalLength, ${i}u);
    for (var i = local_idx; i < ${i}u; i += 256u) {
      if (i < loadCount) { smem[i] = ${f("i")}; } else { smem[i] = vec2<f32>(0.0); }
    }
    workgroupBarrier();`;let{code:g,resultOffset:y}=no(p,i,l),_=1===d?`smem[${y}u + i]`:`smem[${y}u + i] * ${nn(d)}`,$=2===n?h.setByOffset("off + 1u",`${u}(v.y)`):"";return`
  ${np(e,c,h)}
  var<workgroup> smem: array<vec2<f32>, 1024>;
  fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  ${e.mainStart(256)}
    let row = workgroup_index;
    if (row >= uniforms.batch) { return; }
    let outer = row / uniforms.inner;
    let within = row % uniforms.inner;
    let inBase = (outer * uniforms.signalLength * uniforms.inner + within) * ${a}u;
    let outBase = (outer * uniforms.outputLength * uniforms.inner + within) * ${n}u;
    ${m}
${g}    for (var i = local_idx; i < uniforms.outputLength; i += 256u) {
      let v = ${_};
      let off = outBase + i * uniforms.inner * ${n}u;
      ${h.setByOffset("off",`${u}(v.x)`)}
      ${$}
    }
  }`},getRunData:()=>({outputs:[{dims:e.outputDims,dataType:r}],programUniforms:nd(e),dispatchGroup:{x:e.batch}})}},nh=e=>{let{dataType:r,length:i,inputComponents:a,outputComponents:n,inverse:s,onesided:o}=e,u=tF(r),l=s?1:-1,d=s?1/i:1;return{name:"DFT",shaderCache:{hint:nl(e,"direct"),inputDependencies:["type"]},getShaderSource:e=>{let p=t0("x",r,[1]),c=t1("y",r,[1]),h=e=>{let r=`inBase + (${e}) * uniforms.inner * ${a}u`,i=`f32(${p.getByOffset(r)})`,n=2===a?`f32(${p.getByOffset(`${r} + 1u`)})`:"0.0";return`vec2<f32>(${i}, ${n})`},f=s&&o?`fn spectrum(inBase: u32, k: u32) -> vec2<f32> {
    let provided = min(uniforms.signalLength, ${Math.floor(i/2)+1}u);
    if (k < provided) { return ${h("k")}; }
    let m = ${i}u - k;
    if (m < provided) {
      let h = ${h("m")};
      return vec2<f32>(h.x, -h.y);
    }
    return vec2<f32>(0.0, 0.0);
  }`:`fn spectrum(inBase: u32, n: u32) -> vec2<f32> {
    if (n < uniforms.signalLength) { return ${h("n")}; }
    return vec2<f32>(0.0, 0.0);
  }`,m=`
      let angle = ${nn(l*ni)} * f32(knMod) / ${nn(i)};
      acc += cmul(spectrum(inBase, n), vec2<f32>(cos(angle), sin(angle)));
      knMod += k;
      if (knMod >= ${i}u) { knMod -= ${i}u; }`,g=2===n?c.setByOffset("off + 1u",`${u}(v.y)`):"",y=1===d?"acc":`acc * ${nn(d)}`;return`
  ${np(e,p,c)}
  fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  ${f}
  ${e.mainStart(256)}
    let row = workgroup_index;
    if (row >= uniforms.batch) { return; }
    let outer = row / uniforms.inner;
    let within = row % uniforms.inner;
    let inBase = (outer * uniforms.signalLength * uniforms.inner + within) * ${a}u;
    let outBase = (outer * uniforms.outputLength * uniforms.inner + within) * ${n}u;
    for (var k = local_idx; k < uniforms.outputLength; k += 256u) {
      var acc = vec2<f32>(0.0, 0.0);
      var knMod = 0u;
      for (var n = 0u; n < ${i}u; n++) {${m}
      }
      let v = ${y};
      let off = outBase + k * uniforms.inner * ${n}u;
      ${c.setByOffset("off",`${u}(v.x)`)}
      ${g}
    }
  }`},getRunData:()=>({outputs:[{dims:e.outputDims,dataType:r}],programUniforms:nd(e),dispatchGroup:{x:e.batch}})}},nf=e=>{if(!e||0===e.dataType)return;if(1!==tc.size(e.dims))throw Error("DFT optional scalar inputs must have exactly 1 element.");if(6===e.dataType)return e.getInt32Array()[0];let r=Number(e.getBigInt64Array()[0]);if(!Number.isSafeInteger(r))throw Error("DFT optional scalar inputs are out of JavaScript safe integer range.");return r},nm=e=>{if(!e||e.length<1)throw Error("DFT requires at least 1 input.");let r=e[0].dims;if(r.length<2)throw Error("DFT input must have at least 2 dimensions.");let i=r[r.length-1];if(1!==i&&2!==i)throw Error("DFT input's innermost dimension must be 1 (real) or 2 (complex).")},ng=(e,r)=>{nm(e.inputs);let i=e.inputs[0],a=i.dims.length,n=0!==r.inverse,s=0!==r.onesided,o=nf(e.inputs[1]);if(void 0!==o&&o<=0)throw Error("dft_length must be greater than zero.");let u=tc.normalizeAxis(nf(e.inputs[2])??r.axis,a);if(u===a-1)throw Error("DFT axis must refer to a signal dimension, not the innermost (real/imaginary) dimension.");if(n&&s&&2!==i.dims[a-1])throw Error("Inverse one-sided DFT (IRFFT) requires complex-valued input (innermost dimension 2).");let l=nu(i,u,n,s,o);if(l.length<=0)throw Error(`Invalid DFT length: ${l.length}`);let d=l.length<=512&&void 0!==na(l.length)?nc(l):nh(l);e.compute(d,{inputs:[0]})},ny=e=>tW({axis:e.axis??1,inverse:e.inverse??0,onesided:e.onesided??0})}),uP=F(()=>{ur(),un(),up(),uc(),nb="^"+(n$="("+(n_="[a-zA-Z]|\\.\\.\\.")+")+")+"$",nv="^("+n$+",)*"+n$+"$",nw=class{constructor(e=-1){this.symbolToIndices=new Map,this.inputIndex=e}addSymbol(e,r){let i=this.symbolToIndices.get(e);void 0===i?i=[r]:i.push(r),this.symbolToIndices.set(e,i)}},nx=class{constructor(e,r){this.equation=r,this.hasEllipsis=!1,this.symbolToInfo=new Map,this.lhs=[],this.outputDims=[];let[i,a]=r.includes("->")?r.split("->",2):[r,""];if(!i.match(RegExp(nv)))throw Error("Invalid LHS term");if(i.split(",").forEach((r,i)=>{let a=e[i].dims.slice();if(!r.match(RegExp(nb)))throw Error("Invalid LHS term");let n=this.processTerm(r,!0,a,i);this.lhs.push(n)}),""===a)a+=[...this.symbolToInfo.entries()].filter(([e,r])=>1===r.count||"..."===e).map(([e])=>e).join("");else if(!a.match(RegExp(n$)))throw Error("Invalid RHS");a.match(RegExp(n_,"g"))?.forEach(e=>{if("..."===e)this.outputDims=this.outputDims.concat(this.ellipsisDims);else{let r=this.symbolToInfo.get(e);if(void 0===r)throw Error("Invalid RHS symbol");this.outputDims.push(r.dimValue)}}),this.rhs=this.processTerm(a,!1,this.outputDims)}addSymbol(e,r,i){let a=this.symbolToInfo.get(e);if(void 0!==a){if(a.dimValue!==r&&1!==a.count)throw Error("Dimension mismatch");a.count++,a.inputIndices.push(i)}else a={count:1,dimValue:r,inputIndices:[i]};this.symbolToInfo.set(e,a)}processTerm(e,r,i,a=-1){let n=i.length,s=!1,o=[],u=0;if(!e.match(RegExp(nb))&&!r&&""!==e)throw Error("Invalid LHS term");let l=e.match(RegExp(n_,"g")),d=new nw(a);return l?.forEach((e,p)=>{if("..."===e){if(s)throw Error("Only one ellipsis is allowed per input term");s=!0;let e=n-l.length+1;if(e<0)throw Error("Ellipsis out of bounds");if(o=i.slice(u,u+e),this.hasEllipsis){if(this.ellipsisDims.length!==o.length||this.ellipsisDims.toString()!==o.toString())throw Error("Ellipsis dimensions mismatch")}else if(r)this.hasEllipsis=!0,this.ellipsisDims=o;else throw Error("Ellipsis must be specified in the LHS");for(let e=0;e<o.length;e++){let r=String.fromCharCode(48+e);d.addSymbol(r,p+e),this.addSymbol(r,i[u++],a)}}else d.addSymbol(e,p+(this.hasEllipsis?this.ellipsisDims.length-1:0)),this.addSymbol(e,i[u++],a)}),d}},nk=e=>e+"_max",nS=(e,r,i,a)=>{let n=e.map(e=>e.length).map((e,i)=>t0(`input${i}`,r,e)),s=tc.size(a),o=t1("output",r,a.length),u=[...i.symbolToInfo.keys()].filter(e=>!i.rhs.symbolToIndices.has(e));return{name:"Einsum",shaderCache:{hint:i.equation,inputDependencies:e.map(()=>"rank")},getRunData:()=>{let n=u.filter(e=>i.symbolToInfo.has(e)).map(e=>({type:12,data:i.symbolToInfo.get(e)?.dimValue||0}));n.push({type:12,data:s});let o=e.map((e,r)=>[...tj(e)]).reduce((e,r)=>e.concat(r),n);return o.push(...tj(a)),{outputs:[{dims:a,dataType:r}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:o}},getShaderSource:e=>{let r=[],a=[],s=[],l=[],d=[],p=i.symbolToInfo.size===i.rhs.symbolToIndices.size;i.symbolToInfo.forEach((e,u)=>{if(i.rhs.symbolToIndices.has(u)){let a=i.rhs.symbolToIndices.get(u)?.[0];void 0!==a&&i.lhs.forEach((i,s)=>{if(e.inputIndices.includes(s)){let e=i.symbolToIndices.get(u);if(void 0===e)throw Error("Invalid symbol error");e.forEach(e=>{r.push(`${n[s].indicesSet(`input${s}Indices`,e,o.indicesGet("outputIndices",a))}`)})}})}else i.lhs.forEach((r,i)=>{if(e.inputIndices.includes(i)){let e=r.symbolToIndices.get(u);if(void 0===e)throw Error("Invalid symbol error");e.forEach(e=>{a.push(`${n[i].indicesSet(`input${i}Indices`,e,`${u}`)}`)}),d.push(`prod *= ${n[i].getByIndices(`input${i}Indices`)};`)}}),s.push(`for(var ${u}: u32 = 0; ${u} < uniforms.${nk(u)}; ${u}++) {`),l.push("}")});let c=p?[...r,`let sum = ${n.map((e,r)=>e.getByIndices(`input${r}Indices`)).join(" * ")};`]:[...r,"var sum = 0.0;",...s,...a,"var prod = 1.0;",...d,"sum += prod;",...l];return`
            ${e.registerUniforms(u.map(e=>({name:`${nk(e)}`,type:"u32"}))).registerUniform("outputSize","u32").declareVariables(...n,o)}

            ${e.mainStart()}
            ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
            var outputIndices = ${o.offsetToIndices("global_idx")};
            ${n.map((e,r)=>`var input${r}Indices: ${n[r].type.indices};`).join(`
`)}
            ${c.join(`
`)};
            ${o.setByOffset("global_idx","sum")};
          }`}}},nT=(e,r)=>{let i=new nx(e.inputs,r.equation),a=i.outputDims,n=e.inputs.map((e,r)=>e.dims);e.compute(nS(n,e.inputs[0].dataType,i,a))},nI=e=>{let r=e.equation.replace(/\s+/g,"");return tW({equation:r})}}),uU=F(()=>{ur(),un(),uc(),nE=e=>{if(!e||2!==e.length)throw Error("Expand requires 2 input.");let r=e[0].dims,i=Array.from(e[1].getBigInt64Array(),Number),a=i.length<r.length?0:i.length-r.length,n=r.length<i.length?0:r.length-i.length;for(;a<i.length&&n<r.length;++a,++n)if(i[a]!==r[n]&&1!==i[a]&&1!==r[n])throw Error("Expand requires shape to be broadcastable to input")},nz=(e,r)=>{let i=e.length-r.length,a=[];for(let r=0;r<i;++r)a.push(e[r]);for(let n=0;n<r.length;++n)a.push(1===r[n]?e[n+i]:r[n]);return a},nC=(e,r)=>e.length>r.length?nz(e,r):nz(r,e),nA=e=>{let r=e[0].dims,i=nC(r,Array.from(e[1].getBigInt64Array(),Number)),a=e[0].dataType,n=9===a||1===tc.size(r),s=9===a||r.length>0&&r[r.length-1]%4==0?4:1,o=n||i.length>0&&i[i.length-1]%4==0?4:1,u=Math.ceil(tc.size(i)/o),l=[{type:12,data:u},...tj(r,i)];return{name:"Expand",shaderCache:{hint:`${i.length};${s}${o}`,inputDependencies:["rank"]},getShaderSource:e=>{let n=t0("input",a,r.length,s),u=t1("output",a,i.length,o),l;if(9===a){let e=(e,r,i="")=>`
          let outputIndices${r} = ${u.offsetToIndices(`outputOffset + ${r}u`)};
          let offset${r} = ${n.broadcastedIndicesToOffset(`outputIndices${r}`,u)};
          let index${r} = offset${r} / 4u;
          let component${r} = offset${r} % 4u;
          ${e}[${r}] = ${i}(${n.getByOffset(`index${r}`)}[component${r}]);
        `;l=`
        let outputOffset = global_idx * ${o};
        var data = vec4<u32>(0);
        ${e("data",0,"u32")}
        ${e("data",1,"u32")}
        ${e("data",2,"u32")}
        ${e("data",3,"u32")}
        ${u.setByOffset("global_idx","data")}
      }`}else l=`
        let outputIndices = ${u.offsetToIndices(`global_idx * ${o}`)};
        let inputOffset = ${n.broadcastedIndicesToOffset("outputIndices",u)};
        let data = ${u.type.value}(${n.getByOffset(`inputOffset / ${s}`)});
        ${u.setByOffset("global_idx","data")}
      }`;return`
    ${e.registerUniform("vec_size","u32").declareVariables(n,u)}
    ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
    ${l}`},getRunData:()=>({outputs:[{dims:i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(u/64)},programUniforms:l})}},nO=e=>{nE(e.inputs),e.compute(nA(e.inputs),{inputs:[0]})}}),uL=F(()=>{ur(),un(),uc(),ub(),nR=e=>{let r=e[0].dataType,i=tc.size(e[0].dims),a=tc.size(e[1].dims),n=a%4==0;return{name:"FastGeluWithBias",shaderCache:{hint:`${n}`,inputDependencies:["type","type"]},getShaderSource:e=>{let i=t0("x",r,[1],4),a=t0("bias",r,[1],4),s=t1("y",r,[1],4),o=e=>`
      let bias${e}_offset: u32 = (global_idx * 4 + ${e}) % uniforms.bias_size;
      let bias${e} = ${a.getByOffset(`bias${e}_offset / 4`)}[bias${e}_offset % 4];`,u=n?`
      let bias = ${a.getByOffset("global_idx % (uniforms.bias_size / 4)")};`:`${o(0)}${o(1)}${o(2)}${o(3)}
      let bias = ${i.type.value}(bias0, bias1, bias2, bias3);`;return`${e.registerUniforms([{name:"output_vec_size",type:"u32"},{name:"bias_size",type:"u32"}]).declareVariables(i,a,s)}

    ${ij(tF(r))}

    ${e.mainStart(tV)}
      ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_vec_size")}

      let x = ${i.getByOffset("global_idx")};
      ${u}
      let x_in = x + bias;
      ${s.setByOffset("global_idx",iK("x_in"))}
    }`},getRunData:e=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],programUniforms:[{type:12,data:Math.ceil(i/4)},{type:12,data:a}],dispatchGroup:{x:Math.ceil(i/tV/4)}})}},nB=e=>{e.inputs.length<2||0===tc.size(e.inputs[1].dims)?iZ(e):e.compute(nR(e.inputs))}}),uq=F(()=>{ur(),un(),up(),uc(),nM=e=>{if(!e||2!==e.length)throw Error("Gather requires 2 inputs.")},nD=(e,r)=>{let i=e[0].dims,a=e[1].dims,n=i.length,s=tc.normalizeAxis(r.axis,n),o=i.slice(0);o.splice(s,1,...a);let u=i[s],l=9===e[0].dataType?4:1,d=Math.ceil(tc.size(o)/l),p=[{type:12,data:d},{type:6,data:u},{type:12,data:s},...tj(e[0].dims,e[1].dims,o)];return{name:"Gather",shaderCache:{hint:r.cacheKey,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:o,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(d/64)},programUniforms:p}),getShaderSource:r=>{let i=t0("data",e[0].dataType,e[0].dims.length,l),u=t0("inputIndices",e[1].dataType,e[1].dims.length),d=t1("output",e[0].dataType,o.length,l),p=e=>{let r=a.length,l=`var indicesIndices${e}  = ${u.type.indices}(0);`;for(let i=0;i<r;i++)l+=`${r>1?`indicesIndices${e}[${i}]`:`indicesIndices${e}`} = ${o.length>1?`outputIndices${e}[uniforms.axis + ${i}]`:`outputIndices${e}`};`;l+=`
          var idx${e} = ${u.getByIndices(`indicesIndices${e}`)};
          if (idx${e} < 0) {
            idx${e} = idx${e} + uniforms.axisDimLimit;
          }
          var dataIndices${e} : ${i.type.indices};
        `;for(let i=0,a=0;i<n;i++)i===s?(l+=`${n>1?`dataIndices${e}[${i}]`:`dataIndices${e}`} = u32(idx${e});`,a+=r):(l+=`${n>1?`dataIndices${e}[${i}]`:`dataIndices${e}`} = ${o.length>1?`outputIndices${e}[${a}]`:`outputIndices${e}`};`,a++);return l},c;if(9===e[0].dataType){let e=(e,r,a="")=>`
          let outputIndices${r} = ${d.offsetToIndices(`outputOffset + ${r}u`)};
          ${p(r)};
          let offset${r} = ${i.indicesToOffset(`dataIndices${r}`)};
          let index${r} = offset${r} / 4u;
          let component${r} = offset${r} % 4u;
          ${e}[${r}] = ${a}(${i.getByOffset(`index${r}`)}[component${r}]);
        `;c=`
        let outputOffset = global_idx * ${l};
        var value = vec4<u32>(0);
        ${e("value",0,"u32")}
        ${e("value",1,"u32")}
        ${e("value",2,"u32")}
        ${e("value",3,"u32")}
        ${d.setByOffset("global_idx","value")}
      `}else c=`
      let outputIndices = ${d.offsetToIndices("global_idx")};
      ${p("")};
      let value = ${i.getByIndices("dataIndices")};
      ${d.setByOffset("global_idx","value")};
      `;return`
      ${r.registerUniform("outputSize","u32").registerUniform("axisDimLimit","i32").registerUniform("axis","u32").declareVariables(i,u,d)}
      ${r.mainStart()}
        ${r.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
        ${c}
      }`}}},nN=e=>tW({axis:e.axis}),nP=(e,r)=>{nM(e.inputs),e.compute(nD(e.inputs,r))}}),uW=F(()=>{ur(),un(),uc(),nU=(e,r,i,a,n,s,o,u,l)=>{let d=[{type:12,data:s},{type:12,data:a},{type:12,data:n},{type:12,data:i},{type:12,data:o},{type:12,data:u},{type:12,data:l}],p=[s];return d.push(...tj(r.dims,p)),e.compute({name:"computeSliceOffsets",shaderCache:{hint:`${n.length}_${i.length}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:p,dataType:e.inputs[1].dataType}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:d}),getShaderSource:e=>{let a=t0("indices_data",r.dataType,r.dims.length),s=t1("input_slice_offsets_data",12,1,1),o=[{name:"output_size",type:"u32"},{name:"batch_dims",type:"u32"},{name:"input_dims",type:"u32",length:n.length},{name:"sizes_from_slice_dims_data",type:"u32",length:i.length},{name:"num_slices_per_batch",type:"u32"},{name:"input_batch_stride",type:"u32"},{name:"num_slice_dims",type:"u32"}];return`
  ${e.registerUniforms(o).declareVariables(a,s)}
  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let batch_idx = global_idx / uniforms.num_slices_per_batch;
    let base_offset = batch_idx * uniforms.input_batch_stride;

    let slice_indices_base_offset = global_idx * uniforms.num_slice_dims;
    var relative_slice_offset = 0;
    for (var dim_idx = 0u; dim_idx < uniforms.num_slice_dims; dim_idx ++) {
      var index = i32(indices_data[dim_idx + slice_indices_base_offset].x);
      let input_dim_idx = uniforms.batch_dims + dim_idx;
      if (index < 0) {
        ${1===n.length?"index += i32(uniforms.input_dims);":"index += i32(uniforms.input_dims[input_dim_idx]);"}
      }
      ${1===i.length?"relative_slice_offset += index * i32(uniforms.sizes_from_slice_dims_data);":"relative_slice_offset += index * i32(uniforms.sizes_from_slice_dims_data[dim_idx]);"}
    }

    input_slice_offsets_data[global_idx] =  base_offset + u32(relative_slice_offset);
  }`}},{inputs:[r],outputs:[-1]})[0]},nL=(e,r)=>{let i=e.inputs,a=i[0].dims,n=i[0].dataType,s=i[1].dims,o=s[s.length-1],u=tc.sizeToDimension(s,s.length-1),l=tc.sizeFromDimension(a,r.batchDims+o),d=tc.sizeToDimension(a,r.batchDims),p=tc.sizeFromDimension(a,r.batchDims),c=Array(o),h=l;for(let e=0;e<o;++e)c[o-1-e]=h,h*=a[r.batchDims+o-1-e];let f=nU(e,i[1],c,r.batchDims,a,u,u/d,p,o),m=r.batchDims+o;if(m>a.length)throw Error("last dimension of indices must not be larger than rank of input tensor");let g=s.slice(0,-1).concat(a.slice(m)),y=tc.size(g),_=[{type:12,data:y},{type:12,data:l},...tj(i[0].dims,f.dims,g)];e.compute({name:"GatherND",shaderCache:{hint:r.cacheKey,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:g,dataType:n}],dispatchGroup:{x:Math.ceil(y/64)},programUniforms:_}),getShaderSource:e=>{let r=t0("data",i[0].dataType,i[0].dims.length),a=t0("slice_offsets",12,f.dims.length),n=t1("output",i[0].dataType,g.length);return`
          ${e.registerUniform("output_size","u32").registerUniform("slice_size","u32").declareVariables(r,a,n)}
            ${e.mainStart()}
            ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          let slice_offset = slice_offsets[global_idx / uniforms.slice_size];
          output[global_idx] = data[u32(slice_offset) + global_idx % uniforms.slice_size];
        }`}},{inputs:[i[0],f]})},nq=e=>({batchDims:e.batch_dims,cacheKey:""})}),uV=F(()=>{ur(),un(),up(),uc(),nW=(e,r)=>{if(e.length<3||e.length>4)throw Error("GatherBlockQuantized requires 3 or 4 inputs.");let i=tc.normalizeAxis(r.quantizeAxis,e[0].dims.length),a=r.blockSize,n=e[0],s=e[2],o=4===e.length?e[3]:void 0;if(s.dims.length!==n.dims.length||!n.dims.map((e,r)=>r===i?Math.ceil(e/a)===s.dims[r]:e===s.dims[r]).reduce((e,r)=>e&&r,!0))throw Error("Scales must have the same rank as the input tensor and the dims should match except on gatherAxis.");if(o){if(o.dataType!==n.dataType)throw Error("Zero point must have the same data type as the input tensor.");if(o.dims.length!==s.dims.length||!o.dims.map((e,r)=>e===s.dims[r]).reduce((e,r)=>e&&r,!0))throw Error("Zero point must have the same rank as the input tensor and the dims should match except on quantizeAxis.")}},nV=(e,r)=>{let i=e[0].dims,a=e[1].dims,n=i.length,s=tc.normalizeAxis(r.gatherAxis,n),o=tc.normalizeAxis(r.quantizeAxis,n),u=i.slice(0);u.splice(s,1,...a);let l=tc.size(u),d=e[2].dataType,p=22===e[0].dataType,c=[{type:12,data:l},{type:12,data:o},{type:12,data:s},{type:12,data:r.blockSize},...tj(...e.map((e,r)=>e.dims),u)];return{name:"GatherBlockQuantized",shaderCache:{hint:`${r.cacheKey};${e.filter((e,r)=>1!==r).map(e=>e.dims.join("_")).join(";")}`,inputDependencies:Array.from({length:e.length},(e,r)=>"rank")},getRunData:()=>({outputs:[{dims:u,dataType:d}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:c}),getShaderSource:r=>{let n=t0("data",e[0].dataType,e[0].dims.length),o=t0("inputIndices",e[1].dataType,e[1].dims.length),l=t0("scales",e[2].dataType,e[2].dims.length),c=e.length>3?t0("zeroPoint",e[3].dataType,e[3].dims.length):void 0,h=t1("output",d,u.length),f=[n,o,l];return c&&f.push(c),`
        ${r.registerUniforms([{name:"output_size",type:"u32"},{name:"quantize_axis",type:"u32"},{name:"gather_axis",type:"u32"},{name:"block_size",type:"u32"}]).declareVariables(...f,h)}
        ${r.mainStart()}
        let output_indices = ${h.offsetToIndices("global_idx")};
        var indices_indices = ${o.type.indices}(0);
        ${a.length>1?`
          for (var i: u32 = 0; i < ${a.length}; i++) {
            let index = ${h.indicesGet("output_indices","uniforms.gather_axis + i")};
            ${o.indicesSet("indices_indices","i","index")};
          }`:`indices_indices = ${h.indicesGet("output_indices","uniforms.gather_axis")};`};
        var data_indices = ${n.type.indices}(0);
        for (var i: u32 = 0; i < uniforms.gather_axis; i++) {
          let index = ${h.indicesGet("output_indices","i")};
          ${n.indicesSet("data_indices","i","index")};
        }
        var index_from_indices = ${o.getByIndices("indices_indices")};
        if (index_from_indices < 0) {
          index_from_indices += ${i[s]};
        }
        ${n.indicesSet("data_indices","uniforms.gather_axis","u32(index_from_indices)")};
        for (var i = uniforms.gather_axis + 1; i < ${u.length}; i++) {
          let index = ${h.indicesGet("output_indices",`i + ${a.length} - 1`)};
          ${n.indicesSet("data_indices","i","index")};
        }
        let data_offset = ${n.indicesToOffset("data_indices")};
        let data_index = data_offset % 8;
        // Convert 4-bit packed data to 8-bit packed data.
        let packed_4bit_quantized_data = ${n.getByOffset("data_offset / 8")};
        let packed_8bit_quantized_data = (packed_4bit_quantized_data >> (4 * (data_index % 2))) & 0x0f0f0f0f;
        let quantized_data_vec = ${p?"unpack4xI8":"unpack4xU8"}(u32(packed_8bit_quantized_data));
        let quantized_data = quantized_data_vec[data_index / 2];
        var scale_indices = data_indices;
        let quantize_axis_index = ${l.indicesGet("data_indices","uniforms.quantize_axis")} / uniforms.block_size;
        ${l.indicesSet("scale_indices","uniforms.quantize_axis","quantize_axis_index")};
        var scale = ${l.getByIndices("scale_indices")};
        ${c?`
              let zero_point_indices = scale_indices;
              let zero_point_offset = ${c.indicesToOffset("zero_point_indices")};
              let zero_point_index = zero_point_offset % 8;
              let packed_4bit_zero_points = ${c.getByOffset("zero_point_offset / 8")};
              let packed_8bit_zero_points = (packed_4bit_zero_points >> (4 * (zero_point_index % 2))) & 0x0f0f0f0f;
              let zero_point_vec = ${p?"unpack4xI8":"unpack4xU8"}(u32(packed_8bit_zero_points));
              let zero_point = zero_point_vec[zero_point_index / 2];`:"var zero_point = 0"};
        let dequantized_data = ${tF(d)}(quantized_data - zero_point) * scale;
        ${h.setByOffset("global_idx","dequantized_data")};
    }`}}},nG=(e,r)=>{nW(e.inputs,r),e.compute(nV(e.inputs,r))},nH=e=>tW({blockSize:e.blockSize,gatherAxis:e.gatherAxis,quantizeAxis:e.quantizeAxis})}),uG=F(()=>{ur(),un(),up(),uc(),nF=e=>{if(!e||2!==e.length)throw Error("GatherElements requires 2 inputs.");if(e[0].dims.length<1)throw Error("GatherElements requires that the data input be rank >= 1.");if(e[0].dims.length!==e[1].dims.length)throw Error(`GatherElements requires that the data input and
                     indices input tensors be of same rank.`)},nj=(e,r)=>{let i=e[0].dims,a=e[0].dataType,n=i.length,s=e[1].dims,o=e[1].dataType,u=tc.normalizeAxis(r.axis,n),l=i[u],d=s.slice(0),p=tc.size(d),c=t0("input",a,n),h=t0("indicesInput",o,s.length),f=t1("output",a,d.length),m=[{type:12,data:p},{type:6,data:l},{type:12,data:u}];return m.push(...tj(i,s,d)),{name:"GatherElements",shaderCache:{inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:d,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(p/64)},programUniforms:m}),getShaderSource:e=>`
      ${e.registerUniform("outputSize","u32").registerUniform("axisDimLimit","i32").registerUniform("axis","u32").declareVariables(c,h,f)}
      ${e.mainStart()}
      ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

      let outputIndices = ${f.offsetToIndices("global_idx")};

      var idx = ${h.getByOffset("global_idx")};
      if (idx < 0) {
        idx = idx + uniforms.axisDimLimit;
      }
      var inputIndices = ${c.type.indices}(outputIndices);
      ${c.indicesSet("inputIndices","uniforms.axis","u32(idx)")};
      let value = ${c.getByIndices("inputIndices")};

      ${f.setByOffset("global_idx","value")};
  }`}},nK=e=>tW({axis:e.axis}),nZ=(e,r)=>{nF(e.inputs),e.compute(nj(e.inputs,r))}}),uH=F(()=>{ur(),un(),uc(),nQ=e=>{if(!e)throw Error("Input is missing");if(e.length<2||e.length>3)throw Error("Invaid input number.");if(3===e.length&&e[2].dims.length>2)throw Error("Invalid input shape of C");if(e[0].dataType!==e[1].dataType||3===e.length&&e[0].dataType!==e[2].dataType)throw Error("Input types are mismatched")},nX=(e,r)=>{let i=e[0].dims.slice(),a=e[1].dims.slice(),[n,s,o]=tf.getShapeOfGemmResult(i,r.transA,a,r.transB,3===e.length?e[2].dims:void 0),u=[n,s];if(!u)throw Error("Can't use gemm on the given tensors");let l=Math.ceil(s/16),d=Math.ceil(n/16),p=(tc.size(u),[{type:12,data:l},{type:12,data:n},{type:12,data:s},{type:12,data:o},{type:1,data:r.alpha},{type:1,data:r.beta}]),c=["type","type"];return 3===e.length&&(p.push(...tj(e[2].dims)),c.push("rank")),p.push(...tj(u)),{name:"GemmShared",shaderCache:{hint:`${r.cacheKey}`,inputDependencies:c},getRunData:()=>({outputs:[{dims:u,dataType:e[0].dataType}],dispatchGroup:{x:l*d},programUniforms:p}),getShaderSource:i=>{let a=t0("a",e[0].dataType,e[0].dims),n=t0("b",e[1].dataType,e[1].dims),s=null,o=[a,n];3===e.length&&(s=t0("c",e[2].dataType,e[2].dims.length),o.push(s));let l=t1("output",e[0].dataType,u.length);o.push(l);let d="",p="";r.transA&&r.transB?(p=`
      var col = tile_row_start + local_id.x;
      var row = k_start + local_id.y;
      if (col < uniforms.M && row < uniforms.K) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.M + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${a.type.value}(0);
      }

      col = k_start + local_id.x;
      row = tile_col_start + local_id.y;
      if (col < uniforms.K && row < uniforms.N) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.K + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${n.type.value}(0);
      }
      `,d="value += tile_a[k][local_id.y] * tile_b[local_id.x][k];"):r.transA&&!r.transB?(p=`
      var col = tile_row_start + local_id.x;
      var row = k_start + local_id.y;
      if (col < uniforms.M && row < uniforms.K) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.M + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${a.type.value}(0);
      }

      col = tile_col_start + local_id.x;
      row = k_start + local_id.y;
      if (col < uniforms.N && row < uniforms.K) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.N + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${n.type.value}(0);
      }
      `,d="value += tile_a[k][local_id.y] * tile_b[k][local_id.x];"):!r.transA&&r.transB?(p=`
      var col = k_start + local_id.x;
      var row = tile_row_start + local_id.y;
      if (col < uniforms.K && row < uniforms.M) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.K + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${a.type.value}(0);
      }

      col = k_start + local_id.x;
      row = tile_col_start + local_id.y;
      if (col < uniforms.K && row < uniforms.N) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.K + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${n.type.value}(0);
      }
      `,d="value += tile_a[local_id.y][k] * tile_b[local_id.x][k];"):r.transA||r.transB||(p=`
      var col = k_start + local_id.x;
      var row = tile_row_start + local_id.y;
      if (col < uniforms.K && row < uniforms.M) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.K + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${a.type.value}(0);
      }

      col = tile_col_start + local_id.x;
      row = k_start + local_id.y;
      if (col < uniforms.N && row < uniforms.K) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.N + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${n.type.value}(0);
      }
      `,d="value += tile_a[local_id.y][k] * tile_b[k][local_id.x];");let c=1===r.alpha?"":"value *= uniforms.alpha;";return`
  ${i.registerUniforms([{name:"num_tile_n",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"},{name:"alpha",type:"f32"},{name:"beta",type:"f32"}]).declareVariables(...o)}
  var<workgroup> tile_a: array<array<${a.type.storage}, 16>, 16>;
  var<workgroup> tile_b: array<array<${n.type.storage}, 16>, 16>;
  ${i.mainStart([16,16,1])}
    let tile_col_start = (workgroup_index % uniforms.num_tile_n) * 16;
    let tile_row_start = (workgroup_index / uniforms.num_tile_n) * 16;
    let num_tiles = (uniforms.K - 1) / 16 + 1;
    var k_start = 0u;
    var value = ${l.type.value}(0);
    for (var t: u32 = 0u; t < num_tiles; t++) {
      ${p}
      k_start = k_start + 16;
      workgroupBarrier();

      for (var k: u32 = 0u; k < 16; k++) {
        ${d}
      }
      workgroupBarrier();
    }

    ${c}
    let m = tile_row_start + local_id.y;
    let n = tile_col_start + local_id.x;
    ${null!=s?`let cOffset = ${s.broadcastedIndicesToOffset("vec2(m, n)",l)}; value += ${l.type.value}(uniforms.beta) * ${s.getByOffset("cOffset")};`:""}
    if (m < uniforms.M && n < uniforms.N) {
      output[m * uniforms.N + n] = value;
    }
  }`}}},nY=e=>({transA:e.transA,transB:e.transB,alpha:e.alpha,beta:e.beta,cacheKey:`${e.transA};${e.transB};${1===e.alpha}`}),nJ=(e,r)=>{nQ(e.inputs),e.compute(nX(e.inputs,r))}}),uF=F(()=>{ur(),un(),up(),uc(),[n0,n1,n2,n3]=[0,1,2,3],n4=e=>{if(4!==e[0].dims.length)throw Error("only 4-D tensor is supported.");if(e[0].dims.length!==e[1].dims.length)throw Error("input dimensions must be equal to grid dimensions");if(e[0].dims.length-2!==e[1].dims[e[1].dims.length-1])throw Error(`last dimension of grid must be equal to ${e[0].dims.length-2}`);if(e[0].dims[0]!==e[1].dims[0])throw Error("grid batch size must match input batch size")},n6=`
  fn gs_get_cubic_coeffs(x: f32) -> vec4<f32> {
    let cubic_alpha = -0.75f;
    let x_abs = abs(x);
    var coeffs: vec4<f32>;
    coeffs[0] = (((cubic_alpha * (x_abs + 1) - 5 * cubic_alpha) * (x_abs + 1) + 8 * cubic_alpha) * (x_abs + 1) - 4 * cubic_alpha);
    coeffs[1] = (((cubic_alpha + 2) * x_abs - (cubic_alpha + 3)) * x_abs * x_abs + 1);
    coeffs[2] = (((cubic_alpha + 2) * (1 - x_abs) - (cubic_alpha + 3)) * (1 - x_abs) * (1 - x_abs) + 1);
    coeffs[3] = (((cubic_alpha * (2 - x_abs) - 5 * cubic_alpha) * (2 - x_abs) + 8 * cubic_alpha) * (2 - x_abs) - 4 * cubic_alpha);
    return coeffs;
  }
`,n8=e=>`
  fn gs_bicubic_interpolate(p: mat4x4<${e}>, x: f32, y: f32) -> ${e} {
    var v: vec4<f32>;
    var coeffs = gs_get_cubic_coeffs(x);
    for (var i = 0; i < 4; i++) {
      v[i] = coeffs[0] * p[i][0] + coeffs[1] * p[i][1] + coeffs[2] * p[i][2] + coeffs[3] * p[i][3];
    }
    coeffs = gs_get_cubic_coeffs(y);
    let pixel = ${e}(coeffs[0] * v[0] + coeffs[1] * v[1] + coeffs[2] * v[2] + coeffs[3] * v[3]);
    return pixel;
  }
`,n5=e=>`
  fn gs_denormalize(n: f32, length: i32) -> f32 {
    ${0===e.alignCorners?`
    // alignCorners: false => [-1, 1] to [-0.5, length - 0.5]
    return ((n + 1.0) * f32(length) - 1.0) / 2.0;
    `:`
    // alignCorners: true => [-1, 1] to [0, length - 1]
    return (n + 1.0) / 2.0 * (f32(length - 1));
    `}
  }
`,n7=e=>`
  ${"reflection"===e.paddingMode?`
      fn gs_reflect(x: i32, x_min: f32, x_max: f32) -> u32 {
        var dx = 0.0;
        var fx = f32(x);
        let range = x_max - x_min;
        if (fx < x_min) {
          dx = x_min - fx;
          let n = u32(dx / range);
          let r = dx - f32(n) * range;
          if (n % 2 == 0) {
            fx = x_min + r;
          } else {
            fx = x_max - r;
          }
        } else if (fx > x_max) {
          dx = fx - x_max;
          let n = u32(dx / range);
          let r = dx - f32(n) * range;
          if (n % 2 == 0) {
            fx = x_max - r;
          } else {
            fx = x_min + r;
          }
        }
        return u32(fx);
      }`:""}
`,n9=(e,r,i)=>`
  fn pixel_at_grid(r: i32, c: i32, H: i32, W: i32, batch: u32, channel: u32, border: vec4<f32>) -> ${r} {
     var pixel = ${r}(0);
     var indices = vec4<u32>(0);
     indices[${n0}] = batch;
     indices[${n1}] = channel;`+(()=>{switch(i.paddingMode){case"zeros":return`
          if (r >= 0 && r < H && c >=0 && c < W) {
            indices[${n2}] = u32(r);
            indices[${n3}] = u32(c);
          } else {
            return ${r}(0);
          }
        `;case"border":return`
          indices[${n2}] = u32(clamp(r, 0, H - 1));
          indices[${n3}] = u32(clamp(c, 0, W - 1));
        `;case"reflection":return`
          indices[${n2}] = gs_reflect(r, border[1], border[3]);
          indices[${n3}] = gs_reflect(c, border[0], border[2]);
        `;default:throw Error(`padding mode ${i.paddingMode} is not supported`)}})()+`
    return ${e.getByIndices("indices")};
  }
`,se=(e,r,i)=>(()=>{switch(i.mode){case"nearest":return`
          let result = pixel_at_grid(i32(round(y)), i32(round(x)), H_in, W_in, indices[${n0}], indices[${n1}], border);
        `;case"bilinear":return`
          let x1 = i32(floor(x));
          let y1 = i32(floor(y));
          let x2 = x1 + 1;
          let y2 = y1 + 1;

          let p11 = pixel_at_grid(y1, x1, H_in, W_in, indices[${n0}], indices[${n1}], border);
          let p12 = pixel_at_grid(y1, x2, H_in, W_in, indices[${n0}], indices[${n1}], border);
          let p21 = pixel_at_grid(y2, x1, H_in, W_in, indices[${n0}], indices[${n1}], border);
          let p22 = pixel_at_grid(y2, x2, H_in, W_in, indices[${n0}], indices[${n1}], border);

          let dx2 = ${r}(f32(x2) - x);
          let dx1 = ${r}(x - f32(x1));
          let dy2 = ${r}(f32(y2) - y);
          let dy1 = ${r}(y - f32(y1));
          let result = dy2 * (dx2 * p11 + dx1 * p12) + dy1 * (dx2 * p21 + dx1 * p22);
        `;case"bicubic":return`
          let x0 = i32(floor(x)) - 1;
          let y0 = i32(floor(y)) - 1;
          var p: mat4x4<${r}>;
          for (var h = 0; h < 4; h++) {
            for (var w = 0; w < 4; w++) {
              p[h][w] = pixel_at_grid(h + y0, w + x0, H_in, W_in, indices[${n0}], indices[${n1}], border);
            }
          }

          let dx = x - f32(x0 + 1);
          let dy = y - f32(y0 + 1);
          let result = gs_bicubic_interpolate(p, dx, dy);
        `;default:throw Error(`mode ${i.mode} is not supported`)}})()+`${e.setByOffset("global_idx","result")}`,st=(e,r)=>{let i=t0("x",e[0].dataType,e[0].dims.length),a=[e[1].dims[0],e[1].dims[1],e[1].dims[2]],n=t0("grid",e[1].dataType,a.length,2),s=[e[0].dims[0],e[0].dims[1],e[1].dims[1],e[1].dims[2]];"NHWC"===r.format&&(s=[e[0].dims[0],e[1].dims[1],e[1].dims[2],e[0].dims[3]],[n0,n1,n2,n3]=[0,3,1,2]);let o=t1("output",e[0].dataType,s.length),u=i.type.value,l=[{type:12,data:tc.size(s)},...tj(e[0].dims,a,s)];return{name:"GridSample",shaderCache:{hint:`${r.cacheKey}`,inputDependencies:["type","type"]},getRunData:e=>{let r=tc.size(s);return{outputs:[{dims:s,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(r/64)},programUniforms:l}},getShaderSource:e=>`
  ${e.registerUniform("output_size","u32").declareVariables(i,n,o)}
  ${n6}
  ${n8(u)}
  ${n5(r)}
  ${n7(r)}
  ${n9(i,u,r)}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let H_in = i32(uniforms.x_shape[${n2}]);
      let W_in = i32(uniforms.x_shape[${n3}]);

      ${0===r.alignCorners?`
      let x_min = -0.5;
      let x_max = f32(W_in) - 0.5;
      let y_min = -0.5;
      let y_max = f32(H_in) - 0.5;
      `:`
      let x_min = 0.0;
      let x_max = f32(W_in) - 1.0;
      let y_min = 0.0;
      let y_max = f32(H_in) - 1.0;
      `};
      let border = vec4<f32>(x_min, y_min, x_max, y_max);

      let indices = ${o.offsetToIndices("global_idx")};
      var grid_indices = vec3<u32>(indices[${n0}], indices[${n2}], indices[${n3}]);
      let nxy = ${n.getByIndices("grid_indices")};
      var x = gs_denormalize(f32(nxy[0]), W_in);
      var y = gs_denormalize(f32(nxy[1]), H_in);

      ${se(o,u,r)}
  }`}},sr=(e,r)=>{n4(e.inputs),e.compute(st(e.inputs,r))},si=e=>tW({alignCorners:e.align_corners,mode:e.mode,paddingMode:e.padding_mode,format:e.format})}),uj=F(()=>{ur(),un(),up(),ul(),uy(),uc(),uh(),sa=(e,r)=>e.length>r&&e[r].dims.length>0?e[r]:void 0,sn=(e,r)=>{let i,a=e[0],n=sa(e,1),s=sa(e,2),o=sa(e,3),u=sa(e,4),l=sa(e,5),d=sa(e,6),p=sa(e,7);if(3!==a.dims.length&&5!==a.dims.length)throw Error("Input query is expected to have 3 or 5 dimensions");let c=a.dims[0],h=a.dims[1],f=3===a.dims.length?a.dims[2]:r.numHeads*a.dims[4],m=h,g=0,y=0,_=Math.floor(f/r.numHeads);if(d&&p&&tc.size(d.dims)&&tc.size(p.dims)){if(4!==d.dims.length)throw Error('Input "past_key" is expected to have 4 dimensions');if(d.dims[0]!==c||d.dims[1]!==r.numHeads||d.dims[3]!==_)throw Error('Input "past_key" shape (batch_size, num_heads, past_sequence_length, head_size)');if(p.dims[0]!==c||p.dims[1]!==r.numHeads||p.dims[3]!==_)throw Error('Input "past_value" shape (batch_size, num_heads, past_sequence_length, head_size)');if(d.dims[2]!==p.dims[2])throw Error('Input "past_key" and "past_value" shall have same dim 2 (past_sequence_length)');if(4!==p.dims.length)throw Error('Input "past_value" is expected to have 4 dimensions');g=d.dims[2],y=d.dims[2]}else if(d&&tc.size(d.dims)||p&&tc.size(p.dims))throw Error('Input "past_key" and "past_value" shall be both present or both absent');if(n&&tc.size(n.dims)>0){if(3!==a.dims.length)throw Error('Input "query" is expected to have 3 dimensions when key is given');if(n.dims.length<3||n.dims.length>5)throw Error('Input "key" is expected to have 3, 4, or 5 dimensions');if(a.dims[0]!==n.dims[0])throw Error('Input "query" and "key" shall have same dim 0 (batch size)');if(3===n.dims.length){if(n.dims[2]!==a.dims[2])throw Error('Input "query" and "key" shall have same dim 2 (hidden_size)');i=2,m=n.dims[1]}else if(5===n.dims.length){if(n.dims[2]!==r.numHeads||2!==n.dims[3]||n.dims[4]!==_)throw Error('Expect "key" shape (batch_size, kv_sequence_length, num_heads, 2, head_size) for packed kv');if(s)throw Error('Expect "value" be none when "key" has packed kv format.');i=5,m=n.dims[1]}else{if(n.dims[1]!==r.numHeads||n.dims[3]!==_)throw Error('Expect "key" shape (batch_size, num_heads, kv_sequence_length, head_size) for past_key');i=0,m=n.dims[2]}}else{if(5!==a.dims.length)throw Error('Input "query" is expected to have 5 dimensions when key is empty');if(a.dims[2]!==r.numHeads||3!==a.dims[3])throw Error('Expect "query" shape (batch_size, kv_sequence_length, num_heads, 3, head_size) for packed kv');i=3}if(o&&tc.size(o.dims)>0){if(1!==o.dims.length)throw Error('Input "bias" is expected to have 1 dimension');if(n&&5===n.dims.length&&2===n.dims[3])throw Error("bias is not allowed for packed kv.")}let $=g+m,b=0;if(u&&tc.size(u.dims)>0){b=8;let e=u.dims;throw 1===e.length?e[0]===c?b=1:e[0]===3*c+2&&(b=3):2===e.length&&e[0]===c&&e[1]===$&&(b=5),8===b?Error('Input "key_padding_mask" shape shall be (batch_size) or (batch_size, total_sequence_length)'):Error("Mask not supported")}let v=!1,w=f;if(s&&tc.size(s.dims)>0){if(3!==s.dims.length&&4!==s.dims.length)throw Error('Input "value" is expected to have 3 or 4 dimensions');if(a.dims[0]!==s.dims[0])throw Error('Input "query" and "value" shall have same dim 0 (batch_size)');if(3===s.dims.length){if(m!==s.dims[1])throw Error('Input "key" and "value" shall have the same dim 1 (kv_sequence_length)');w=s.dims[2]}else{if(m!==s.dims[2])throw Error('Input "key" and "value" shall have the same dim 2 (kv_sequence_length)');w=s.dims[1]*s.dims[3],v=!0}}if(u&&tc.size(u.dims)>0)throw Error("Key padding mask is not supported");if(l&&tc.size(l.dims)>0){if(4!==l.dims.length)throw Error('Input "attention_bias" is expected to have 4 dimensions');if(l.dims[0]!==c||l.dims[1]!==r.numHeads||l.dims[2]!==h||l.dims[3]!==$)throw Error('Expect "attention_bias" shape (batch_size, num_heads, sequence_length, total_sequence_length)')}return{batchSize:c,sequenceLength:h,pastSequenceLength:g,kvSequenceLength:m,totalSequenceLength:$,maxSequenceLength:y,inputHiddenSize:0,hiddenSize:f,vHiddenSize:w,headSize:_,vHeadSize:Math.floor(w/r.numHeads),numHeads:r.numHeads,isUnidirectional:!1,pastPresentShareBuffer:!1,maskFilterValue:r.maskFilterValue,maskType:b,scale:r.scale,broadcastResPosBias:!1,passPastInKv:v,qkvFormat:i}},ss=e=>tW({...e}),so=tW({perm:[0,2,1,3]}),su=(e,r,i,a,n,s,o)=>{let u=[a,n,s],l=tc.size(u),d=[{type:12,data:l},{type:12,data:o},{type:12,data:s}];return e.compute({name:"MultiHeadAttentionAddBias",shaderCache:{inputDependencies:["type","type"]},getRunData:()=>({outputs:[{dims:u,dataType:r.dataType,gpuDataType:0}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:d}),getShaderSource:e=>{let a=t1("qkv_with_bias",r.dataType,u),n=t0("qkv",r.dataType,u),s=t0("bias",i.dataType,u);return`
  ${e.registerUniforms([{name:"output_size",type:"u32"},{name:"bias_offset",type:"u32"},{name:"hidden_size",type:"u32"}]).declareVariables(n,s,a)}
  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let bias_offset_idx = (global_idx % uniforms.hidden_size) + uniforms.bias_offset;

    qkv_with_bias[global_idx] = qkv[global_idx] + bias[bias_offset_idx];
  }`}},{inputs:[r,i],outputs:[-1]})[0]},sl=(e,r,i,a,n,s,o,u)=>{let l=s;if(!(o&&tc.size(o.dims)>0))return 3===s.dims.length&&(l=s.reshape([r,a,i,n])),1===i||1===a?l:e.compute(rr(l,so.perm),{inputs:[l],outputs:[-1]})[0];if(1===a)throw Error("AddBiasReshape is not implemented. Please export your model with packed QKV or KV");return l=(l=su(e,s,o,r,a,i*n,u)).reshape([r,a,i,n]),1===i||1===a?l:e.compute(rr(l,so.perm),{inputs:[l],outputs:[-1]})[0]},sd=(e,r)=>{let i=sn(e.inputs,r),a=e.inputs[0],n=sa(e.inputs,1),s=sa(e.inputs,2),o=sa(e.inputs,3),u=sa(e.inputs,4),l=sa(e.inputs,5),d=sa(e.inputs,6),p=sa(e.inputs,7);if(5===a.dims.length)throw Error("Packed QKV is not implemented");if(n?.dims.length===5)throw Error("Packed KV is not implemented");let c=n&&s&&4===n.dims.length&&4===s.dims.length,h=sl(e,i.batchSize,i.numHeads,i.sequenceLength,i.headSize,a,o,0);if(c)return r5(e,h,n,s,u,void 0,d,p,l,i);if(!n||!s)throw Error("key and value must be provided");let f=sl(e,i.batchSize,i.numHeads,i.kvSequenceLength,i.headSize,n,o,i.hiddenSize),m=sl(e,i.batchSize,i.numHeads,i.kvSequenceLength,i.vHeadSize,s,o,2*i.hiddenSize);r5(e,h,f,m,u,void 0,d,p,l,i)}}),uK=F(()=>{ur(),un(),up(),uc(),sp=e=>{if(!e||e.length<1)throw Error("too few inputs")},sc=(e,r)=>{let i=[],a=r.numOutputs;return e[1].dims[0]>0&&(e[1].getBigInt64Array().forEach(e=>i.push(Number(e))),a=i.length),tW({numOutputs:a,axis:r.axis,splitSizes:i})},sh=e=>`
fn calculateOutputIndex(index: u32) -> u32 {
    for (var i: u32 = 0u; i < ${e}u; i += 1u ) {
    if (index < ${tY("uniforms.size_in_split_axis","i",e)}) {
        return i;
    }
    }
    return ${e}u;
}`,sf=e=>{let r=e.length,i=[];for(let a=0;a<r;++a){let n=e[a].setByIndices("indices","input[global_idx]");1===r?i.push(n):0===a?i.push(`if (output_number == ${a}u) { ${n} }`):a===r-1?i.push(`else { ${n} }`):i.push(`else if (output_number == ${a}) { ${n} }`)}return`
      fn writeBufferData(output_number: u32, indices: ${e[0].type.indices}, global_idx: u32) {
        ${i.join(`
`)}
      }`},sm=(e,r)=>{let i=e[0].dims,a=tc.size(i),n=e[0].dataType,s=tc.normalizeAxis(r.axis,i.length),o=Array(r.numOutputs),u=t0("input",n,i.length),l=Array(r.numOutputs),d=[],p=[],c=0,h=[{type:12,data:a}];for(let a=0;a<r.numOutputs;a++){c+=r.splitSizes[a],l[a]=c;let u=i.slice();u[s]=r.splitSizes[a],p.push(u),o[a]=t1(`output${a}`,n,u.length),d.push({dims:p[a],dataType:e[0].dataType})}return h.push({type:12,data:l},...tj(i,...p)),{name:"Split",shaderCache:{hint:r.cacheKey,inputDependencies:["rank"]},getShaderSource:e=>`
  ${e.registerUniform("input_size","u32").registerUniform("size_in_split_axis","u32",l.length).declareVariables(u,...o)}
  ${sh(l.length)}
  ${sf(o)}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.input_size")}

    var indices = ${u.offsetToIndices("global_idx")};
    var index = ${u.indicesGet("indices",s)};
    let output_number = calculateOutputIndex(index);
    if (output_number != 0) {
      index -= ${tY("uniforms.size_in_split_axis","output_number - 1u",l.length)};
      ${u.indicesSet("indices",s,"index")};
    }
    writeBufferData(output_number, indices, global_idx);
  }`,getRunData:()=>({outputs:d,dispatchGroup:{x:Math.ceil(a/64)},programUniforms:h})}},sg=(e,r)=>{sp(e.inputs);let i=1===e.inputs.length?r:sc(e.inputs,r);e.compute(sm(e.inputs,i),{inputs:[0]})},sy=e=>{let r=e.axis,i=e.splitSizes,a=e.numOutputs<0?i.length:e.numOutputs;if(a!==i.length)throw Error("numOutputs and splitSizes length must be equal");return tW({axis:r,numOutputs:a,splitSizes:i})}}),uZ=F(()=>{ur(),un(),up(),uc(),s_=(e,r)=>{let[i,a,n,s]=e,{numHeads:o,rotaryEmbeddingDim:u}=r;if(3!==i.dims.length&&4!==i.dims.length)throw Error(`Input 'x' is expected to have 3 or 4 dimensions, got ${i.dims.length}`);if(!tc.areEqual(a.dims,[])&&!tc.areEqual(a.dims,[1])&&2!==a.dims.length)throw Error(`Input 'position_ids' is expected to have 0, 1, or 2 dimensions, got ${a.dims.length}`);if(2!==n.dims.length)throw Error(`Input 'cos_cache' is expected to have 2 dimensions, got ${n.dims.length}`);if(2!==s.dims.length)throw Error(`Input 'sin_cache' is expected to have 2 dimensions, got ${s.dims.length}`);if(!tc.areEqual(n.dims,s.dims))throw Error("Inputs 'cos_cache' and 'sin_cache' are expected to have the same shape");if(u>0&&0===o)throw Error("num_heads must be provided if rotary_embedding_dim is specified");let l=i.dims[0],d=i.dims[i.dims.length-2],p=n.dims[0],c=tc.sizeFromDimension(i.dims,1)/d,h=0===u?2*n.dims[1]:c/o;if(u>h)throw Error("rotary_embedding_dim must be less than or equal to head_size");if(2===a.dims.length){if(l!==a.dims[0])throw Error(`Input 'position_ids' dimension 0 should be of size batch_size, got ${a.dims[0]}`);if(d!==a.dims[1])throw Error(`Input 'position_ids' dimension 1 should be of size sequence_length, got ${a.dims[1]}`)}if(d>p)throw Error("Updating cos_cache and sin_cache in RotaryEmbedding is not currently supported");if(h/2!==n.dims[1]&&u/2!==n.dims[1])throw Error(`Input 'cos_cache' dimension 1 should be same as head_size / 2 or rotary_embedding_dim / 2, got ${n.dims[1]}`)},s$=(e,r)=>{let{interleaved:i,numHeads:a,rotaryEmbeddingDim:n,scale:s}=r,o=e[0].dims[0],u=tc.sizeFromDimension(e[0].dims,1),l=e[0].dims[e[0].dims.length-2],d=u/l,p=e[2].dims[1],c=0===n?2*p:d/a,h=[o,l,d/c,c-p],f=tc.computeStrides(h),m=[{type:1,data:s},{type:12,data:h},{type:12,data:f},...3===e[0].dims.length?Array({type:12,data:[u,d,c,1]}):[],...4===e[0].dims.length?Array({type:12,data:[u,c,l*c,1]}):[],...tj(e[0].dims,e[1].dims,e[2].dims,e[3].dims,e[0].dims)];return{name:"RotaryEmbedding",shaderCache:{hint:tW({interleaved:i}).cacheKey,inputDependencies:["rank","rank","rank","rank"]},getShaderSource:r=>{let a=t0("input",e[0].dataType,e[0].dims.length),n=t0("position_ids",e[1].dataType,e[1].dims.length),s=t0("cos_cache",e[2].dataType,e[2].dims.length),o=t0("sin_cache",e[3].dataType,e[3].dims.length),u=t1("output",e[0].dataType,e[0].dims.length);return r.registerUniforms([{name:"scale",type:"f32"},{name:"global_shape",type:"u32",length:h.length},{name:"global_strides",type:"u32",length:f.length},{name:"input_output_strides",type:"u32",length:f.length}]),`
        ${r.declareVariables(a,n,s,o,u)}

        ${r.mainStart(tV)}
          let half_rotary_emb_dim = uniforms.${s.name}_shape[1];
          let bsnh = global_idx / uniforms.global_strides % uniforms.global_shape;
          let size = uniforms.global_shape[0] * uniforms.global_strides[0];
          ${r.guardAgainstOutOfBoundsWorkgroupSizes("size")}

          if (bsnh[3] < half_rotary_emb_dim) {
            let position_ids_idx =
                ${n.broadcastedIndicesToOffset("bsnh.xy",t1("",n.type.tensor,2))};
            let position_id =
                u32(${n.getByOffset("position_ids_idx")}) + select(0, bsnh[1], position_ids_idx == 0);
            let i = dot(bsnh, uniforms.input_output_strides) + select(0, bsnh[3], ${i});
            let j = i + select(half_rotary_emb_dim, 1, ${i});
            let re = ${a.getByOffset("i")} * ${s.get("position_id","bsnh[3]")} -
                ${a.getByOffset("j")} * ${o.get("position_id","bsnh[3]")};
            ${u.setByOffset("i","re")}
            let im = ${a.getByOffset("i")} * ${o.get("position_id","bsnh[3]")} +
                ${a.getByOffset("j")} * ${s.get("position_id","bsnh[3]")};
            ${u.setByOffset("j","im")}
          } else {
            let k = dot(bsnh, uniforms.input_output_strides) + half_rotary_emb_dim;
            ${u.setByOffset("k",a.getByOffset("k"))}
          }
        }`},getRunData:()=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(tc.size(h)/tV)},programUniforms:m})}},sb=(e,r)=>{s_(e.inputs,r),e.compute(s$(e.inputs,r))}}),uQ=F(()=>{up(),ur(),uy(),uj(),uK(),uh(),uZ(),uc(),sv=(e,r)=>{if(r.doRotary&&e.length<=7)throw Error("cos_cache and sin_cache inputs are required if do_rotary is specified");let i=e[0],a=e[1],n=e[2],s=e[3],o=e[4];if(0!==r.doRotary&&e.length<=7)throw Error("cos_cast and sin_cache are expected if do_rotary attribute is non-zero");if(-1!==r.localWindowSize)throw Error("Local attention is not supported");if(0!==r.softcap)throw Error("Softcap is not supported");if(0!==r.rotaryInterleaved)throw Error("Rotary interleaved is not supported");if(r.smoothSoftmax)throw Error("Smooth softmax is not supported");if(3!==i.dims.length&&5!==i.dims.length)throw Error("Input query is expected to have 3 or 5 dimensions");let u=i.dims[0],l=i.dims[1],d=3===i.dims.length?i.dims[2]:r.numHeads*i.dims[4],p=l,c=0,h=!a||0===a.dims.length,f=Math.floor(h?d/(r.numHeads+2*r.kvNumHeads):d/r.numHeads);h&&(d=f*r.numHeads);let m=s&&0!==s.dims.length,g=o&&0!==o.dims.length;if(m&&4===s.dims.length&&s.dims[0]===u&&s.dims[1]!==r.kvNumHeads&&s.dims[2]===r.kvNumHeads&&s.dims[3]===f)throw Error("BSNH pastKey/pastValue is not supported");if(m&&g){if(4!==s.dims.length)throw Error('Input "past_key" is expected to have 4 dimensions');if(4!==o.dims.length)throw Error('Input "past_value" is expected to have 4 dimensions');c=s.dims[2]}else if(m||g)throw Error('Input "past_key" and "past_value" shall be both present or both absent');let y=1;if(a&&a.dims.length>0){if(3!==i.dims.length)throw Error('Input "query" is expected to have 3 dimensions when key is given');if(a.dims.length<3||a.dims.length>5)throw Error('Input "key" is expected to have 3, 4, or 5 dimensions');if(i.dims[0]!==a.dims[0])throw Error('Input "query" and "key" shall have same dim 0 (batch size)');if(3===a.dims.length){if(i.dims[2]%a.dims[2]!=0)throw Error('Dimension 2 of "query" should be a multiple of "key"');p=a.dims[1]}else if(5===a.dims.length){if(a.dims[2]!==r.numHeads||2!==a.dims[3]||a.dims[4]!==f)throw Error('Expect "key" shape (batch_size, kv_sequence_length, num_heads, 2, head_size) for packed kv');if(n)throw Error('Expect "value" be none when "key" has packed kv format.');p=a.dims[1]}else{if(a.dims[1]!==r.numHeads||a.dims[3]!==f)throw Error('Expect "key" shape (batch_size, num_heads, kv_sequence_length, head_size) for past_key');p=a.dims[2]}}else{if(3!==i.dims.length&&5!==i.dims.length)throw Error('Input "query" is expected to have 3 or 5 dimensions when key is empty');if(5===i.dims.length&&(i.dims[2]!==r.numHeads||3!==i.dims[3]))throw Error('Expect "query" shape (batch_size, kv_sequence_length, num_heads, 3, head_size) for packed kv');y=3}let _=!1,$=r.kvNumHeads?f*r.kvNumHeads:d;if(n&&n.dims.length>0){if(3!==n.dims.length&&4!==n.dims.length)throw Error('Input "value" is expected to have 3 or 4 dimensions');if(i.dims[0]!==n.dims[0])throw Error('Input "query" and "value" shall have same dim 0 (batch_size)');if(3===n.dims.length){if(p!==n.dims[1])throw Error('Input "key" and "value" shall have the same dim 1 (kv_sequence_length)');$=n.dims[2]}else{if(p!==n.dims[2])throw Error('Input "past_key" and "past_value" shall have the same dim 2 (kv_sequence_length)');$=n.dims[1]*n.dims[3],_=!0}}let b=e.length>4?e[5]:void 0;if(b){if(0===b.dims.length)throw Error("seqlens_k must be at least 1D, got scalar.");let e=b.dims.reduce((e,r)=>e*r,1);if(e!==u)throw Error(`seqlens_k must have batch_size (${u}) elements, got ${e}.`);for(let e=0;e<b.dims.length;e++)if(1!==b.dims[e]&&b.dims[e]!==u)throw Error(`seqlens_k has unexpected shape. Each dimension must be 1 or batch_size (${u}), got dims[${e}] = ${b.dims[e]}.`)}return{batchSize:u,sequenceLength:l,pastSequenceLength:c,kvSequenceLength:p,totalSequenceLength:-1,maxSequenceLength:-1,inputHiddenSize:0,hiddenSize:d,vHiddenSize:$,headSize:f,vHeadSize:Math.floor($/r.kvNumHeads),numHeads:r.numHeads,kvNumHeads:r.kvNumHeads,nReps:r.numHeads/r.kvNumHeads,pastPresentShareBuffer:!1,maskType:0,scale:r.scale,broadcastResPosBias:!1,passPastInKv:_,qkvFormat:y}},sw=tW({perm:[0,2,1,3]}),sx=(e,r,i)=>{let a=r,n=i.kvNumHeads;return 3===r.dims.length&&0!==i.kvSequenceLength&&(a=r.reshape([i.batchSize,i.kvSequenceLength,n,i.headSize]),a=e.compute(rr(a,sw.perm),{inputs:[a],outputs:[-1]})[0]),a},sk=(e,r,i,a)=>{let n=[e*r],s=e*r,o=[{type:12,data:s},{type:12,data:r},{type:12,data:e}];return{name:"GeneratePositionIds",shaderCache:{hint:`${e};${r}`,inputDependencies:["type","type"]},getRunData:()=>({outputs:[{dims:n,dataType:7}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:o}),getShaderSource:e=>{let r=t0("seq_lens",i.dataType,i.dims),s=t0("total_seq_lens",a.dataType,a.dims),o=t1("pos_ids",7,n);return`
  ${e.registerUniforms([{name:"output_size",type:"u32"},{name:"sequence_length",type:"u32"},{name:"batch_size",type:"u32"}]).declareVariables(r,s,o)}
  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let total_sequence_length = u32(${s.getByOffset("0")});
    let is_subsequent_prompt = uniforms.sequence_length > 1 && uniforms.sequence_length != total_sequence_length;
    let is_first_prompt = !is_subsequent_prompt && uniforms.sequence_length == total_sequence_length;
    let batch_idx = global_idx / uniforms.sequence_length;
    let sequence_idx = i32(global_idx % uniforms.sequence_length);
    var pos_id: i32 = 0;
    let seqlen = ${r.getByOffset("batch_idx")};
    let total_seqlen = seqlen + 1;
    if (is_first_prompt) {
      if (sequence_idx < total_seqlen) {
        pos_id = sequence_idx;
      } else {
        pos_id = 1;
      }
      ${o.setByOffset("global_idx","pos_id")}
    } else if (is_subsequent_prompt) {
      let past_seqlen = total_seqlen - i32(uniforms.sequence_length);
      if (past_seqlen + sequence_idx < total_seqlen) {
        pos_id = past_seqlen + sequence_idx;
      } else {
        pos_id = 1;
      }
      ${o.setByOffset("global_idx","pos_id")}
    } else if (global_idx < uniforms.batch_size) {
      ${o.setByOffset("global_idx","seqlen")}
    };
  }
  `}}},sS=(e,r)=>{if(e.inputs.length>14&&e.inputs[14]||e.inputs.length>15&&e.inputs[15])throw Error("GroupQueryAttention (JSEP): q_norm_weight / k_norm_weight inputs are not supported. The per-head Q/K RMS normalization prologue is implemented only on the CUDA and native WebGPU EPs.");let i=sv(e.inputs,r);if(5===e.inputs[0].dims.length)throw Error("Packed QKV is not implemented");if(e.inputs[1]?.dims.length===5)throw Error("Packed KV is not implemented");let a=e.inputs[0],n=e.inputs[1]&&e.inputs[1].dims.length>0?e.inputs[1]:void 0,s=e.inputs[2]&&e.inputs[2].dims.length>0?e.inputs[2]:void 0,o=e.inputs[3]&&0!==e.inputs[3].dims.length?e.inputs[3]:void 0,u=e.inputs[4]&&0!==e.inputs[4].dims.length?e.inputs[4]:void 0,l=e.inputs.length>4?e.inputs[5]:void 0,d=e.inputs.length>5?e.inputs[6]:void 0,p=i.kvNumHeads?i.kvNumHeads:i.numHeads,c=tW({axis:2,numOutputs:3,splitSizes:[i.numHeads*i.headSize,p*i.headSize,p*i.headSize]}),[h,f,m]=n||s?[a,n,s]:e.compute(sm([a],c),{inputs:[a],outputs:[-1,-1,-1]}),g,y;if(r.doRotary){let a=e.compute(sk(i.batchSize,i.sequenceLength,l,d),{inputs:[l,d],outputs:[-1]})[0],n=e.inputs[7],s=e.inputs[8],o=tW({interleaved:0!==r.rotaryInterleaved,numHeads:i.numHeads,rotaryEmbeddingDim:0,scale:r.scale}),u=[h,a,n,s],p=[-1];g=e.compute(s$(u,o),{inputs:u,outputs:p})[0],u.splice(0,1,f);let c=tW({interleaved:0!==r.rotaryInterleaved,numHeads:i.kvNumHeads,rotaryEmbeddingDim:0,scale:r.scale});y=e.compute(s$(u,c),{inputs:u,outputs:p})[0]}let _=sl(e,i.batchSize,i.numHeads,i.sequenceLength,i.headSize,r.doRotary?g:h,void 0,0),$=sx(e,r.doRotary?y:f,i),b=sx(e,m,i);r5(e,_,$,b,void 0,void 0,o,u,void 0,i,l,d)}}),uX=F(()=>{ur(),un(),uh(),uc(),sT=(e,r,i,a,n,s,o,u)=>{let l=tK(s),d=1===l?"f32":`vec${l}f`,p=1===l?"vec2f":`mat2x${l}f`,c=n*o,h=64;1===c&&(h=256);let f=[n,o,s/l],m=[n,o,2],g=[];return g.push(...tj(f,m)),e.compute({name:"InstanceNormComputeChannelScaleShift",shaderCache:{hint:`${l};${u};${h}`,inputDependencies:["rank","type","type"]},getRunData:()=>({outputs:[{dims:m,dataType:1}],dispatchGroup:{x:c},programUniforms:g}),getShaderSource:e=>{let n=t0("x",r.dataType,3,l),s=[n,t0("scale",i.dataType,i.dims),t0("bias",a.dataType,a.dims),t1("output",1,3,2)];return`
  var<workgroup> workgroup_shared : array<${p}, ${h}>;
  const workgroup_size = ${h}u;
  ${e.declareVariables(...s)}
  ${e.mainStart(h)}
    let batch = workgroup_index / uniforms.x_shape[1];
    let channel = workgroup_index % uniforms.x_shape[1];
    let hight = uniforms.x_shape[2];
    // initialize workgroup memory
    var sum = ${d}(0);
    var squared_sum = ${d}(0);
    for (var h = local_idx; h < hight; h += workgroup_size) {
      let value = ${d}(${n.get("batch","channel","h")});
      sum += value;
      squared_sum += value * value;
    }
    workgroup_shared[local_idx] = ${p}(sum, squared_sum);
    workgroupBarrier();

    for (var currSize = workgroup_size >> 1;  currSize > 0; currSize = currSize >> 1) {
      if (local_idx < currSize) {
        workgroup_shared[local_idx] = workgroup_shared[local_idx] + workgroup_shared[local_idx + currSize];
      }
      workgroupBarrier();
    }
    if (local_idx == 0) {
      let sum_final = ${tX("workgroup_shared[0][0]",l)} / f32(hight * ${l});
      let squared_sum_final = ${tX("workgroup_shared[0][1]",l)} / f32(hight * ${l});

      let inv_std_dev = inverseSqrt(squared_sum_final - sum_final * sum_final + f32(${u}));
      let channel_scale = inv_std_dev * f32(scale[channel]);
      let channel_shift = f32(bias[channel]) - sum_final * channel_scale;
      output[workgroup_index] = vec2f(channel_scale, channel_shift);
    }
  }`}},{inputs:[r,i,a],outputs:[-1]})[0]},sI=(e,r,i)=>{let a=r[0].dims,n=a[0],s=a[1],o=tc.sizeFromDimension(a,2),u=tK(o),l=tc.size(a)/u,d=sT(e,r[0],r[1],r[2],n,o,s,i.epsilon),p=[n,s,o/u],c=[n,s];e.compute({name:"InstanceNormalization",shaderCache:{hint:`${u}`,inputDependencies:["type","none"]},getRunData:()=>({outputs:[{dims:a,dataType:r[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:[{type:12,data:l},...tj(p,c,p)]}),getShaderSource:e=>{let i=t0("x",r[0].dataType,p.length,u),a=t0("scale_shift",1,c.length,2),n=t1("output",r[0].dataType,p.length,u),s=[i,a,n];return`
  ${e.registerUniform("output_size","u32").declareVariables(...s)}
  ${e.mainStart()}
  ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let outputIndices = ${n.offsetToIndices("global_idx")};
      let batch = outputIndices[0];
      let channel = outputIndices[1];
      let scale_shift = ${a.getByIndices("vec2<u32>(batch, channel)")};
      let value = ${i.getByOffset("global_idx")} * ${n.type.value}(scale_shift.x) + ${n.type.value}(scale_shift.y);
      ${n.setByOffset("global_idx","value")};
  }`}},{inputs:[r[0],d]})},sE=(e,r,i)=>{let a=r[0].dims,n=a[0],s=a[a.length-1],o=tc.sizeFromDimension(a,1)/s,u=tK(s),l=tc.size(a)/u,d=[{type:12,data:o},{type:12,data:Math.floor(s/u)}],p=!1,c=[0,a.length-1];for(let e=0;e<a.length-2;e++)p=p||1!==a[e+1],c.push(e+1);let h=(p=p&&1!==a[a.length-1])?e.compute(rr(e.inputs[0],c),{inputs:[e.inputs[0]],outputs:[-1]})[0]:e.inputs[0].reshape(Array.from({length:a.length},(e,r)=>a[c[r]])),f=sT(e,h,r[1],r[2],n,o,s,i.epsilon);e.compute({name:"InstanceNormalizationNHWC",shaderCache:{hint:`${u}`,inputDependencies:["type","type"]},getRunData:()=>({outputs:[{dims:a,dataType:r[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:d}),getShaderSource:e=>{let i=tH(r[0].dataType),n=1===u?"vec2f":`mat${u}x2f`,s=e=>{let r=0===e?"x":"y",a=1===u?"f32":`vec${u}f`;switch(u){case 1:return`${i}(${a}(scale.${r}))`;case 2:return`vec2<${i}>(${a}(scale[0].${r}, scale[1].${r}))`;case 4:return`vec4<${i}>(${a}(scale[0].${r}, scale[1].${r}, scale[2].${r}, scale[3].${r}))`;default:throw Error(`Not supported compoents ${u}`)}},o=t0("input",r[0].dataType,r[0].dims,u),l=t1("output",r[0].dataType,a,u);return`
  @group(0) @binding(0) var<storage, read> input : array<${o.type.storage}>;
  @group(0) @binding(1) var<storage, read> scale_input : array<${n}>;
  @group(0) @binding(2) var<storage, read_write> output : array<${l.type.storage}>;
  struct Uniforms {H: u32, C : u32};
  @group(0) @binding(3) var<uniform> uniforms: Uniforms;

  ${e.mainStart()}
    let current_image_number = global_idx / (uniforms.C * uniforms.H);
    let current_channel_number = global_idx % uniforms.C;

    let scale_offset = current_image_number * uniforms.C + current_channel_number;
    let scale = scale_input[scale_offset];
    output[global_idx] = fma(input[global_idx], ${s(0)}, ${s(1)});
  }`}},{inputs:[r[0],f]})},sz=(e,r)=>{"NHWC"===r.format?sE(e,e.inputs,r):sI(e,e.inputs,r)}}),uY=F(()=>{ur(),un(),uc(),sC=e=>{if(!e||e.length<2)throw Error("layerNorm requires at least 2 inputs.")},sA=(e,r,i)=>{let a=r.simplified,n=e[0].dims,s=e[1],o=!a&&e[2],u=tc.normalizeAxis(r.axis,n.length),l=tc.sizeToDimension(n,u),d=tc.sizeFromDimension(n,u),p=tc.size(s.dims),c=o?tc.size(o.dims):0;if(p!==d||o&&c!==d)throw Error(`Size of X.shape()[axis:] == ${d}.
       Size of scale and bias (if provided) must match this.
       Got scale size of ${p} and bias size of ${c}`);let h=[];for(let e=0;e<n.length;++e)e<u?h.push(n[e]):h.push(1);let f=tK(d),m=["type","type"],g=[{type:12,data:l},{type:1,data:d},{type:12,data:Math.floor(d/f)},{type:1,data:r.epsilon}];o&&m.push("type");let y=i>1,_=i>2,$=[{dims:n,dataType:e[0].dataType}];return y&&$.push({dims:h,dataType:1}),_&&$.push({dims:h,dataType:1}),{name:"LayerNormalization",shaderCache:{hint:`${f};${i};${a}`,inputDependencies:m},getRunData:()=>({outputs:$,dispatchGroup:{x:Math.ceil(l/64)},programUniforms:g}),getShaderSource:r=>{let i=tH(e[0].dataType),u=[t0("x",e[0].dataType,e[0].dims,f),t0("scale",s.dataType,s.dims,f)];return o&&u.push(t0("bias",o.dataType,o.dims,f)),u.push(t1("output",e[0].dataType,n,f)),y&&u.push(t1("mean_data_output",1,h)),_&&u.push(t1("inv_std_output",1,h)),`
  ${r.registerUniforms([{name:"norm_count",type:"u32"},{name:"norm_size",type:"f32"},{name:"norm_size_vectorized",type:"u32"},{name:"epsilon",type:"f32"}]).declareVariables(...u)}
  ${r.mainStart()}
    ${r.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.norm_count")}
    let offset = global_idx * uniforms.norm_size_vectorized;
    var mean_vector = ${tZ("f32",f)};
    var mean_square_vector = ${tZ("f32",f)};

    for (var h: u32 = 0u; h < uniforms.norm_size_vectorized; h++) {
      let value = ${tQ(i,f,"x[h + offset]")};
      mean_vector += value;
      mean_square_vector += value * value;
    }
    let mean = ${tX("mean_vector",f)} / uniforms.norm_size;
    let inv_std_dev = inverseSqrt(${tX("mean_square_vector",f)} / uniforms.norm_size ${a?"":"- mean * mean"} + uniforms.epsilon);

    for (var j: u32 = 0; j < uniforms.norm_size_vectorized; j++) {
      let f32input = ${tQ(i,f,"x[j + offset]")};
      let f32scale = ${tQ(i,f,"scale[j]")};
      output[j + offset] = ${u[0].type.value}((f32input ${a?"":"- mean"}) * inv_std_dev * f32scale
        ${o?`+ ${tQ(i,f,"bias[j]")}`:""}
      );
    }

    ${y?"mean_data_output[global_idx] = mean":""};
    ${_?"inv_std_output[global_idx] = inv_std_dev":""};
  }`}}},sO=(e,r)=>{sC(e.inputs),e.compute(sA(e.inputs,r,e.outputCount))}}),uJ=F(()=>{un(),uI(),uE(),sR=e=>{if(!e||2!==e.length)throw Error("MatMul requires 2 inputs.");if(e[0].dims[e[0].dims.length-1]!==e[1].dims[e[1].dims.length-2])throw Error("shared dimension does not match.")},sB=e=>{sR(e.inputs);let r=tp.calcShape(e.inputs[0].dims,e.inputs[1].dims,!0);if(!r)throw Error("Can't use matmul on the given tensors");let i=r[r.length-1],a=e.inputs[0].dims[e.inputs[0].dims.length-1];if(i<8&&a<8)e.compute(a$(e.inputs,{activation:""},r));else{let n=r[r.length-2],s=tc.size(e.inputs[0].dims.slice(0,-2)),o=tc.size(e.inputs[1].dims.slice(0,-2));if(1!==s&&1===n&&1===o){let n=e.inputs[0].reshape([1,s,a]),o=e.inputs[1].reshape([1,a,i]),u=[1,s,i],l=[n,o];e.compute(aI(l,{activation:""},r,u),{inputs:l})}else e.compute(aI(e.inputs,{activation:""},r))}}}),u0=F(()=>{ur(),un(),up(),uc(),sM=(e,r)=>{if(e.length<3||e.length>4)throw Error("MatMulNBits requires 3 or 4 inputs");let i=e[0],a=i.dims.length;if(i.dims[a-1]!==r.k)throw Error("The last dim of input shape does not match the k value");let n=Math.floor((r.k+r.blockSize-1)/r.blockSize),s=r.blockSize/8*r.bits,o=e[1];if(!tc.areEqual(o.dims,[r.n,n,s]))throw Error("The second inputs must be 3D tensor with shape N X nBlocksPerCol X blobSize");let u=e[2].dims;if(tc.size(u)!==r.n*n)throw Error("scales input size error.");if(4===e.length){let i=e[3].dims,a=r.n*(8===r.bits?n:Math.floor((n*r.bits+7)/8));if(tc.size(i)!==a)throw Error("zeroPoints input size error.")}},sD=(e,r)=>{let i=e[0].dims,a=i.length,n=i[a-2],s=r.k,o=r.n,u=i.slice(0,a-2),l=tc.size(u),d=e[1].dims[2]/4,p=e[0].dataType,c=tK(r.k),h=tK(d),f=tK(o),m=u.concat([n,o]),g=n>1&&o/f%2==0?2:1,y=tc.size(m)/f/g,_=[],$=[l,n,s/c],b=tc.convertShape(e[1].dims).slice();b.splice(-1,1,d/h),_.push(...tj($)),_.push(...tj(b)),_.push(...tj(e[2].dims)),4===e.length&&_.push(...tj(tc.convertShape(e[3].dims)));let v=[l,n,o/f];return _.push(...tj(v)),{name:"MatMulNBits",shaderCache:{hint:`${r.blockSize};${r.bits};${c};${h};${f};${g};64`,inputDependencies:Array(e.length).fill("rank")},getRunData:()=>({outputs:[{dims:m,dataType:p}],dispatchGroup:{x:y},programUniforms:_}),getShaderSource:i=>{let a=$.length,n=t0("a",e[0].dataType,a,c),s=t0("b",12,b.length,h),o=t0("scales",e[2].dataType,e[2].dims.length),u=[n,s,o],l=4===e.length?t0("zero_points",12,e[3].dims.length):void 0;l&&u.push(l);let p=v.length,m=t1("output",e[0].dataType,p,f),y=tH(e[0].dataType),_=(()=>{switch(c){case 1:return`array<${y}, 8>`;case 2:return`mat4x2<${y}>`;case 4:return`mat2x4<${y}>`;default:throw Error(`${c}-component is not supported.`)}})(),w=Math.floor(32/r.bits),x=Math.floor(w/8);return`
        var<workgroup> workgroup_shared: array<${m.type.value}, ${64*g}>;
        ${i.declareVariables(...u,m)}
        ${i.mainStart([64,1,1])}
          let output_indices = ${m.offsetToIndices(`(global_idx / 64) * ${g}`)};
          let col = output_indices[2];
          let row = output_indices[1];
          let batch = output_indices[0];
          let nBlocksPerCol = uniforms.b_shape[1];

          for (var block = local_id.x; block < nBlocksPerCol; block += 64) {
            //process one block
            var word_offset: u32 = block * ${r.blockSize/c};
            ${(()=>{let e=`
            var col_index = col * ${f};
            ${l?`
            let zero_point_values_per_byte: u32 = ${Math.floor(8/r.bits)}u;
            let zero_point_bytes_per_col = (nBlocksPerCol + zero_point_values_per_byte - 1u) / zero_point_values_per_byte;
            var zero_point_byte_count: u32;
            var zero_point_word_index: u32;
            var zero_point_byte_offset: u32;
            let zero_point_sub_offset: u32 = block % zero_point_values_per_byte;
            var zero_point_bits_offset: u32;
            var zero_point_word: u32;`:`
            // The default zero point is ${Math.pow(2,r.bits-1)} for unsigned ${r.bits}-bit quantization.
            let zero_point = ${y}(${Math.pow(2,r.bits-1).toFixed(1)});`}
            `;for(let i=0;i<f*g;i++)e+=`
            let scale${i} = ${o.getByOffset("col_index * nBlocksPerCol + block")};
            ${l?`
            zero_point_byte_count = col_index * zero_point_bytes_per_col + (block / zero_point_values_per_byte);
            zero_point_word_index = zero_point_byte_count >> 0x2u;
            zero_point_byte_offset = zero_point_byte_count & 0x3u;
            zero_point_bits_offset = (zero_point_byte_offset << 3) + (zero_point_sub_offset * ${r.bits}u);
            zero_point_word = ${l.getByOffset("zero_point_word_index")} >> zero_point_bits_offset;
            let zero_point${i} = ${y}((zero_point_word) & ${2===r.bits?"0x3u":"0xFu"});`:""}
            col_index += 1;`;return e})()}
            for (var word: u32 = 0; word < ${d}; word += ${h}) {
              ${(()=>{let e=`col_index = col * ${f};`;for(let r=0;r<f*g;r++)e+=`
            let b${r}_data = ${s.getByIndices(`${s.type.indices}(col_index, block, word)`)};
            col_index += 1;`;return e+`
            var b_value: u32;
            let b_mask: u32 = ${2===r.bits?"0x03030303u":"0x0F0F0F0Fu"};
            var b_value_lower: vec4<u32>;
            var b_value_upper: vec4<u32>;
            var b_quantized_values: ${_};
            var b_dequantized_values: ${_};`})()}
              for (var i: u32 = 0; i < ${h}; i++) {
                ${(()=>{let e="";for(let i=0;i<x;i++){let a=i*r.bits*4,s=a+r.bits;e+=`
          // reuse a data (pass ${i})
            var input_offset${i>0?i:""} = ${0===i?n.indicesToOffset(`${n.type.indices}(batch, row, word_offset)`):"input_offset"};
            var a_data${i>0?i:""}: ${_};
            for (var j${i>0?i:""}: u32 = 0; j${i>0?i:""} < ${8/c}; j${i>0?i:""}++) {
              a_data${i>0?i:""}[j${i>0?i:""}] = ${n.getByOffset(`input_offset${i>0?i:""}`)};
              input_offset${i>0?i:""}++;
            }
          `;for(let n=0;n<f*g;n++)e+=`
            b_value = ${1===h?`b${n}_data`:`b${n}_data[i]`};
            ${2===r.bits?`{
              let half_word = b_value >> ${16*i}u;
              let byte_lo = half_word & 0xFFu;
              let byte_hi = (half_word >> 8u) & 0xFFu;
              let spread_word = (byte_lo & 0xFu) | ((byte_lo >> 4u) << 8u) | ((byte_hi & 0xFu) << 16u) | ((byte_hi >> 4u) << 24u);
              b_value_lower = unpack4xU8(spread_word & b_mask);
              b_value_upper = unpack4xU8((spread_word >> 2u) & b_mask);
            }`:`b_value_lower = unpack4xU8((b_value >> ${a}u) & b_mask);
            b_value_upper = unpack4xU8((b_value >> ${s}u) & b_mask);`}
            b_quantized_values = ${_}(${Array.from({length:4},(e,r)=>`${y}(b_value_lower[${r}]), ${y}(b_value_upper[${r}])`).join(", ")});
            b_dequantized_values = ${1===c?`${_}(${Array.from({length:8},(e,r)=>`(b_quantized_values[${r}] - ${l?`zero_point${n}`:"zero_point"}) * scale${n}`).join(", ")});`:`(b_quantized_values - ${_}(${Array(8).fill(`${l?`zero_point${n}`:"zero_point"}`).join(",")})) * scale${n};`};
            workgroup_shared[local_id.x * ${g} + ${Math.floor(n/f)}]${f>1?`[${n%f}]`:""} += ${Array.from({length:8/c},(e,r)=>`${1===c?`a_data${i>0?i:""}[${r}] * b_dequantized_values[${r}]`:`dot(a_data${i>0?i:""}[${r}], b_dequantized_values[${r}])`}`).join(" + ")};
          `}return e})()}
                word_offset += ${w/c};
              }
            }
          }
          workgroupBarrier();

          if (local_id.x < ${g}) {
            var output_value: ${m.type.value} = ${m.type.value}(0);
            var workgroup_shared_offset: u32 = local_id.x;
            for (var b: u32 = 0u; b < 64u; b++) {
              output_value += workgroup_shared[workgroup_shared_offset];
              workgroup_shared_offset += ${g};
            }
            ${m.setByIndices(`${m.type.indices}(batch, row, col + local_id.x)`,"output_value")};
          }
        }`}}},sN=(e,r)=>{let i=e[0].dims,a=i.length,n=i[a-2],s=r.k,o=r.n,u=i.slice(0,a-2),l=tc.size(u),d=e[1].dims[2]/4,p=e[0].dataType,c=tK(r.k),h=tK(d),f=u.concat([n,o]),m=o%8==0?8:o%4==0?4:1,g=128/m,y=Math.floor(32/r.bits),_=g*h*y,$=_/c,b=_/r.blockSize,v=tc.size(f)/m,w=[],x=[l,n,s/c],k=tc.convertShape(e[1].dims).slice();k.splice(-1,1,d/h),w.push(...tj(x)),w.push(...tj(k)),w.push(...tj(e[2].dims)),4===e.length&&w.push(...tj(tc.convertShape(e[3].dims)));let S=[l,n,o];return w.push(...tj(S)),{name:"BlockwiseMatMulNBits32",shaderCache:{hint:`${r.blockSize};${c};${h};${g};${m}`,inputDependencies:Array(e.length).fill("rank")},getRunData:()=>({outputs:[{dims:f,dataType:p}],dispatchGroup:{x:v},programUniforms:w}),getShaderSource:i=>{let a=x.length,n=t0("a",e[0].dataType,a,c),s=t0("b",12,k.length,h),o=t0("scales",e[2].dataType,e[2].dims.length),u=[n,s,o],l=4===e.length?t0("zero_points",12,e[3].dims.length):void 0;l&&u.push(l);let d=S.length,p=t1("output",e[0].dataType,d),f=tH(e[0].dataType),_=()=>{switch(c){case 1:return`
          let a_data0 = vec4<${f}>(sub_a[word_offset], sub_a[word_offset + 1], sub_a[word_offset + 2], sub_a[word_offset + 3]);
          let a_data1 = vec4<${f}>(sub_a[word_offset + 4], sub_a[word_offset + 5], sub_a[word_offset + 6], sub_a[word_offset + 7]);`;case 2:return`
          let a_data0 = vec4<${f}>(sub_a[word_offset], sub_a[word_offset + 1]);
          let a_data1 = vec4<${f}>(sub_a[word_offset + 2], sub_a[word_offset + 3]);`;case 4:return`
          let a_data0 = sub_a[word_offset];
          let a_data1 = sub_a[word_offset + 1];`;default:throw Error(`${c}-component is not supported.`)}};return`
        var<workgroup> sub_a: array<${n.type.value}, ${$}>;
        var<workgroup> inter_results: array<array<${p.type.value}, ${g}>, ${m}>;
        ${i.declareVariables(...u,p)}
        ${i.mainStart([g,m,1])}
          let output_indices = ${p.offsetToIndices(`workgroup_index * ${m}`)};
          let col = output_indices[2];
          let row = output_indices[1];
          let batch = output_indices[0];
          let n_blocks_per_col = uniforms.b_shape[1];
          let num_tiles =  (n_blocks_per_col - 1) / ${b} + 1;

          // Loop over shared dimension.
          for (var tile: u32 = 0; tile < num_tiles; tile += 1) {
            let a_col_start = tile * ${$};
            // load one tile A data into shared memory.
            for (var a_offset = local_idx; a_offset < ${$}; a_offset += 128)
            {
              let a_col = a_col_start + a_offset;
              if (a_col < uniforms.a_shape[2])
              {
                sub_a[a_offset] = ${n.getByIndices(`${n.type.indices}(batch, row, a_col)`)};
              } else {
                sub_a[a_offset] = ${n.type.value}(0);
              }
            }
            workgroupBarrier();

            // each thread process one block
            let b_row = col + local_id.y;
            let block = tile * ${b} + local_id.x;
            ${l?`
            let zero_point_values_per_byte: u32 = ${Math.floor(8/r.bits)}u;
            let zero_point_bytes_per_col = (n_blocks_per_col + zero_point_values_per_byte - 1u) / zero_point_values_per_byte;
            let zero_point_byte_count = b_row * zero_point_bytes_per_col + (block / zero_point_values_per_byte);
            let zero_point_word_index = zero_point_byte_count >> 0x2u;
            let zero_point_byte_offset = zero_point_byte_count & 0x3u;
            let zero_point_sub_offset: u32 = block % zero_point_values_per_byte;
            let zero_point_bits_offset = (zero_point_byte_offset << 3) + (zero_point_sub_offset * ${r.bits}u);
            let zero_point_word = ${l.getByOffset("zero_point_word_index")} >> zero_point_bits_offset;
            let zero_point = ${f}((zero_point_word) & ${2===r.bits?"0x3u":"0xFu"});`:`
            // The default zero point is ${Math.pow(2,r.bits-1)} for unsigned ${r.bits}-bit quantization.
            let zero_point = ${f}(${Math.pow(2,r.bits-1).toFixed(1)});`}
            let scale = ${o.getByOffset("b_row * n_blocks_per_col + block")};
            let b_data = ${s.getByIndices(`${s.type.indices}(b_row, block, 0)`)};
            var word_offset = local_id.x * ${r.blockSize/c};
            for (var i: u32 = 0; i < ${h}; i++) {
              let b_value = ${1===h?"b_data":"b_data[i]"};
              ${(()=>{let e=Math.floor(y/8),i="";for(let a=0;a<e;a++){let e=a*r.bits*4,n=e+r.bits;i+=`
              ${_()}
              {${2===r.bits?`
                let half_word = b_value >> ${16*a}u;
                let byte_lo = half_word & 0xFFu;
                let byte_hi = (half_word >> 8u) & 0xFFu;
                let spread_word = (byte_lo & 0xFu) | ((byte_lo >> 4u) << 8u) | ((byte_hi & 0xFu) << 16u) | ((byte_hi >> 4u) << 24u);
                let b_value_lower = unpack4xU8(spread_word & 0x03030303u);
                let b_value_upper = unpack4xU8((spread_word >> 2u) & 0x03030303u);`:`
                let b_value_lower = unpack4xU8((b_value >> ${e}u) & 0x0F0F0F0Fu);
                let b_value_upper = unpack4xU8((b_value >> ${n}u) & 0x0F0F0F0Fu);`}
                let b_quantized_values = mat2x4<${f}>(${Array.from({length:4},(e,r)=>`${f}(b_value_lower[${r}]), ${f}(b_value_upper[${r}])`).join(", ")});
                let b_dequantized_values = (b_quantized_values - mat2x4<${f}>(${Array(8).fill("zero_point").join(",")})) * scale;
                inter_results[local_id.y][local_id.x] += ${Array.from({length:2},(e,r)=>`dot(a_data${r}, b_dequantized_values[${r}])`).join(" + ")};
              }
              word_offset += ${8/c};`}return i})()}
            }
            workgroupBarrier();
          }

          if (local_idx < ${m}) {
            var output_value: ${p.type.value} = ${p.type.value}(0);
            for (var b = 0u; b < ${g}; b++) {
              output_value += inter_results[local_idx][b];
            }
            if (col + local_idx < uniforms.output_shape[2])
            {
              ${p.setByIndices(`${p.type.indices}(batch, row, col + local_idx)`,"output_value")}
            }
          }
        }`}}},sP=(e,r)=>{sM(e.inputs,r),32===r.blockSize&&e.adapterInfo.isVendor("intel")&&e.adapterInfo.isArchitecture("gen-12lp")?e.compute(sN(e.inputs,r)):e.compute(sD(e.inputs,r))},sU=e=>tW(e)}),u1=F(()=>{ur(),un(),uc(),sL=e=>{if(!e||e.length<1)throw Error("Too few inputs");if(1!==e[0].dataType&&10!==e[0].dataType)throw Error("Input type must be float or float16.");if(e.length>=2){let r=2*e[0].dims.length===e[1].dims[0];if(4===e.length&&(r=2*e[3].dims[0]===e[1].dims[0]),!r)throw Error("The pads should be a 1D tensor of shape [2 * input_rank] or [2 * num_axes].")}},sq=(e,r,i)=>{let a="";for(let n=r-1;n>=0;--n)a+=`
            k = i32(${e.indicesGet("indices",n)}) - ${tY("uniforms.pads",n,i)};
            if (k < 0) {
              break;
            }
            if (k >= i32(${tY("uniforms.x_shape",n,r)})) {
              break;
            }
            offset += k * i32(${tY("uniforms.x_strides",n,r)});
        `;return`
          value = ${e.type.value}(uniforms.constant_value);
          for (var i = 0; i < 1; i++) {
            var offset = 0;
            var k = 0;
            ${a}
            value = x[offset];
          }
      `},sW=(e,r,i)=>{let a="";for(let n=r-1;n>=0;--n)a+=`
                k = i32(${e.indicesGet("indices",n)}) - ${tY("uniforms.pads",n,i)};
                if (k < 0) {
                  k = -k;
                }
                {
                  let _2n_1 = 2 * (i32(${tY("uniforms.x_shape",n,r)}) - 1);
                  k = k % _2n_1;
                  if(k >= i32(${tY("uniforms.x_shape",n,r)})) {
                    k = _2n_1 - k;
                  }
                }
                offset += k * i32(${tY("uniforms.x_strides",n,r)});
            `;return`
              var offset = 0;
              var k = 0;
              ${a}
              value = x[offset];
          `},sV=(e,r,i)=>{let a="";for(let n=r-1;n>=0;--n)a+=`
                k = i32(${e.indicesGet("indices",n)}) - ${tY("uniforms.pads",n,i)};
                if (k < 0) {
                  k = 0;
                }
                if (k >= i32(${tY("uniforms.x_shape",n,r)})) {
                  k = i32(${tY("uniforms.x_shape",n,r)}) - 1;
                }
                offset += k * i32(${tY("uniforms.x_strides",n,r)});
            `;return`
              var offset = 0;
              var k = 0;
              ${a}
              value = x[offset];
          `},sG=(e,r,i)=>{let a="";for(let n=r-1;n>=0;--n)a+=`
                k = i32(${e.indicesGet("indices",n)}) - ${tY("uniforms.pads",n,i)};
                if (k < 0)  {
                  k += i32(${tY("uniforms.x_shape",n,r)}]);
                }
                if (k >= i32(${tY("uniforms.x_shape",n,r)})) {
                  k -= i32(${tY("uniforms.x_shape",n,r)});
                }
                offset += k * i32(${tY("uniforms.x_strides",n,r)});
            `;return`
              var offset = 0;
              var k = 0;
              ${a}
              value = x[offset];
          `},sH=(e,r,i)=>{switch(i.mode){case 0:return sq(e,r,i.pads.length);case 1:return sW(e,r,i.pads.length);case 2:return sV(e,r,i.pads.length);case 3:return sG(e,r,i.pads.length);default:throw Error("Invalid mode")}},sF=(e,r)=>{let i=tc.padShape(e[0].dims.slice(),r.pads),a=e[0].dims,n=[{type:12,data:tc.size(i)},{type:6,data:r.pads}],s=e.length>=3&&e[2].data;return 0===r.mode&&n.push({type:s?e[2].dataType:1,data:r.value}),n.push(...tj(e[0].dims,i)),{name:"Pad",shaderCache:{hint:`${r.mode}${s}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(tc.size(i)/64)},programUniforms:n}),getShaderSource:n=>{let o=t1("output",e[0].dataType,i.length),u=t0("x",e[0].dataType,a.length),l=u.type.value,d=sH(o,a.length,r),p=[{name:"output_size",type:"u32"},{name:"pads",type:"i32",length:r.pads.length}];return 0===r.mode&&p.push({name:"constant_value",type:s?l:"f32"}),`
            ${n.registerUniforms(p).declareVariables(u,o)}
            ${n.mainStart()}
            ${n.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

            let indices = ${o.offsetToIndices("global_idx")};

            var value = ${l}(0);
            ${d}
            output[global_idx] = value;
        }`}}},sj=(e,r)=>{if(!(e.length>1))return r;{let i=e[1].getBigInt64Array(),a=e.length>=3&&e[2].data?10===e[2].dataType?e[2].getUint16Array()[0]:e[2].getFloat32Array()[0]:0,n=e[0].dims.length,s=new Int32Array(2*n).fill(0);if(e.length>=4){let r=e[3].getBigInt64Array();for(let e=0;e<r.length;e++)s[Number(r[e])]=Number(i[e]),s[Number(r[e])+n]=Number(i[e+r.length])}else i.forEach((e,r)=>s[Number(r)]=Number(e));let o=[];return s.forEach(e=>o.push(e)),{mode:r.mode,value:a,pads:o}}},sK=(e,r)=>{sL(e.inputs);let i=sj(e.inputs,r);e.compute(sF(e.inputs,i),{inputs:[0]})}}),u2=F(()=>{eg(),ur(),un(),uc(),sZ=e=>{if(f.webgpu.validateInputContent&&(!e||1!==e.length))throw Error("Pool ops requires 1 input.")},sQ=(e,r,i)=>{let a="NHWC"===r.format,n=e.dims.slice();a&&n.splice(1,0,n.pop());let s=Object.hasOwnProperty.call(r,"dilations"),o=r.kernelShape.slice(),u=r.strides.slice(),l=s?r.dilations.slice():[],d=r.pads.slice();th.adjustPoolAttributes(i,n,o,u,l,d);let p=th.computePoolOutputShape(i,n,u,l,o,d,r.autoPad,r.ceilMode),c=Object.assign({},r);s?Object.assign(c,{kernelShape:o,strides:u,pads:d,dilations:l,cacheKey:r.cacheKey}):Object.assign(c,{kernelShape:o,strides:u,pads:d,cacheKey:r.cacheKey});let h=p.slice();return h.push(h.splice(1,1)[0]),[c,a?h:p]},sX=(e,r)=>{let i="NHWC"===r.format,a=[{type:12,data:tc.size(e)},{type:12,data:tc.size(r.kernelShape)}],n=[{name:"outputSize",type:"u32"},{name:"kernelSize",type:"u32"}];if(r.kernelShape.length<=2){let e=r.kernelShape[r.kernelShape.length-1],i=r.strides[r.strides.length-1],s=r.pads[r.pads.length/2-1],o=r.pads[r.pads.length-1],u=!!(s+o);a.push({type:12,data:e},{type:12,data:i},{type:12,data:s},{type:12,data:o}),n.push({name:"kw",type:"u32"},{name:"sw",type:"u32"},{name:"pwStart",type:"u32"},{name:"pwEnd",type:"u32"});let l=!1;if(2===r.kernelShape.length){let e=r.kernelShape[r.kernelShape.length-2],i=r.strides[r.strides.length-2],s=r.pads[r.pads.length/2-2],o=r.pads[r.pads.length-2];l=!!(s+o),a.push({type:12,data:e},{type:12,data:i},{type:12,data:s},{type:12,data:o}),n.push({name:"kh",type:"u32"},{name:"sh",type:"u32"},{name:"phStart",type:"u32"},{name:"phEnd",type:"u32"})}return[a,n,!0,u,l]}{if(i)throw Error("Pooling with kernelShape.length > 2 is not supported for NHWC format.");let e=tc.computeStrides(r.kernelShape);return a.push({type:12,data:e},{type:12,data:r.pads},{type:12,data:r.strides}),n.push({name:"kernelStrides",type:"u32",length:e.length},{name:"pads",type:"u32",length:r.pads.length},{name:"strides",type:"u32",length:r.strides.length}),[a,n,!!r.pads.reduce((e,r)=>e+r),!1,!1]}},sY=(e,r,i,a,n,s,o,u,l,d,p,c)=>{let h="NHWC"===n.format,f=r.type.value,m=t1("output",r.type.tensor,a);if(n.kernelShape.length<=2){let a="",d="",g="",y=i-(h?2:1);if(a=p?`
                for (var i: u32 = 0u; i < uniforms.kw; i++) {
                  xIndices[${y}] = indices[${y}] * uniforms.sw - uniforms.pwStart + i;
                  if (xIndices[${y}] < 0 || xIndices[${y}]
                      >= uniforms.x_shape[${y}]) {
                    pad++;
                    continue;
                  }
                  let x_val = x[${r.indicesToOffset("xIndices")}];
                  ${s}
                }`:`
                for (var i: u32 = 0u; i < uniforms.kw; i++) {
                  xIndices[${y}] = indices[${y}] * uniforms.sw - uniforms.pwStart + i;
                  let x_val = x[${r.indicesToOffset("xIndices")}];
                  ${s}
                }`,2===n.kernelShape.length){let e=i-(h?3:2);d=c?`
                for (var j: u32 = 0u; j < uniforms.kh; j++) {
                  xIndices[${e}] = indices[${e}] * uniforms.sh - uniforms.phStart + j;
                  if (xIndices[${e}] < 0 || xIndices[${e}] >= uniforms.x_shape[${e}]) {
                    pad += i32(uniforms.kw);
                    continue;
                  }
              `:`
                for (var j: u32 = 0u; j < uniforms.kh; j++) {
                  xIndices[${e}] = indices[${e}] * uniforms.sh - uniforms.phStart + j;
                `,g=`
              }
            `}return`
            ${e.registerUniforms(l).declareVariables(r,m)}

            ${e.mainStart()}
              ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

              let indices = ${m.offsetToIndices("global_idx")};
              var xIndices = ${m.offsetToIndices("global_idx")};

              var value = ${f}(${u});
              var pad = 0;
              ${d}
              ${a}
              ${g}
              ${o}

              output[global_idx] = value;
            }`}{if(h)throw Error("Pooling with kernelShape.length > 2 is not supported for NHWC format.");let a=n.kernelShape.length,p=n.pads.length,c="";return c=d?`
                if (xIndices[j] >= uniforms.x_shape[j]) {
                  pad++;
                  isPad = true;
                  break;
                }
              }
              if (!isPad) {
                let x_val = x[${r.indicesToOffset("xIndices")}];
                ${s}
              }`:`
              }
              let x_val = x[${r.indicesToOffset("xIndices")}];
              ${s}
            `,`
            ${e.registerUniforms(l).declareVariables(r,m)}

            ${e.mainStart()}
              ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
              let indices = ${m.offsetToIndices("global_idx")};
              var xIndices = ${m.offsetToIndices("global_idx")};

              var offsets: array<u32, ${a}>;

              var value = ${f}(${u});
              var pad = 0;
              var isPad = false;

              for (var i: u32 = 0u; i < uniforms.kernelSize; i++) {
                var offset = i;
                for (var j = 0u; j < ${a-1}u; j++) {
                  offsets[j] = offset / ${tY("uniforms.kernelStrides","j",a)};
                  offset -= offsets[j] * ${tY("uniforms.kernelStrides","j",a)};
                }
                offsets[${a-1}] = offset;

                isPad = false;
                for (var j = ${i-a}u; j < ${i}u; j++) {
                  xIndices[j] = indices[j] * ${tY("uniforms.strides",`j - ${i-a}u`,a)}
                    + offsets[j - ${i-a}u] - ${tY("uniforms.pads","j - 2u",p)};
                  ${c}
              }
              ${o}

              output[global_idx] = value;
            }`}},sJ=e=>`${e.format};${e.ceilMode};${e.autoPad};${e.kernelShape.length}`,s0=e=>`${sJ(e)};${e.countIncludePad}`,s1=e=>`${sJ(e)};${e.storageOrder};${e.dilations}`,s2=e=>({format:e.format,autoPad:["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][e.auto_pad],ceilMode:e.ceil_mode,kernelShape:e.kernel_shape,strides:e.strides,pads:e.pads}),s3=(e,r,i,a)=>{let[n,s]=sQ(r,a,i),o=t0("x",r.dataType,r.dims.length),u=o.type.value,l="";n.countIncludePad?l+=`value /= ${u}(uniforms.kernelSize);`:l+=`value /= ${u}(i32(uniforms.kernelSize) - pad);`;let[d,p,c,h,f]=sX(s,n);return d.push(...tj(r.dims,s)),{name:e,shaderCache:{hint:`${a.cacheKey};${c};${h};${f}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:s,dataType:r.dataType}],dispatchGroup:{x:Math.ceil(tc.size(s)/64)},programUniforms:d}),getShaderSource:e=>sY(e,o,r.dims.length,s.length,n,"value += x_val;",l,0,p,c,h,f)}},s4=e=>{let r=0!==e.count_include_pad,i=s2(e);if(0!==i.ceilMode)throw Error("ceil_mode output-shape is computed, but ceil_mode kernel execution (padding/divisor) is not yet implemented in the WebGPU AveragePool kernel");let a={countIncludePad:r,...i,cacheKey:""};return{...a,cacheKey:s0(a)}},s6=(e,r)=>{sZ(e.inputs),e.compute(s3("AveragePool",e.inputs[0],!1,r))},s8={autoPad:"",ceilMode:0,countIncludePad:!1,kernelShape:[],strides:[],pads:[],storageOrder:0,dilations:[]},s5=e=>{let r=e.format;return{format:r,...s8,cacheKey:r}},s7=(e,r)=>{sZ(e.inputs),e.compute(s3("GlobalAveragePool",e.inputs[0],!0,r))},s9=(e,r,i,a)=>{let[n,s]=sQ(r,a,i),o=`
      value = max(x_val, value);
    `,u=t0("x",r.dataType,r.dims.length),[l,d,p,c,h]=sX(s,n);return l.push(...tj(r.dims,s)),{name:e,shaderCache:{hint:`${a.cacheKey};${p};${c};${h}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:s,dataType:r.dataType}],dispatchGroup:{x:Math.ceil(tc.size(s)/64)},programUniforms:l}),getShaderSource:e=>sY(e,u,r.dims.length,s.length,n,o,"",10===r.dataType?-65504:-1e5,d,p,c,h)}},oe=(e,r)=>{sZ(e.inputs),e.compute(s9("MaxPool",e.inputs[0],!1,r))},ot=e=>{let r=e.storage_order,i=e.dilations,a=s2(e);if(0!==r)throw Error("column major storage order is not yet supported for MaxPool");if(0!==a.ceilMode)throw Error("ceil_mode output-shape is computed, but ceil_mode kernel execution (padding) is not yet implemented in the WebGPU MaxPool kernel");let n={storageOrder:r,dilations:i,...a,cacheKey:""};return{...n,cacheKey:s1(n)}},or=e=>{let r=e.format;return{format:r,...s8,cacheKey:r}},oi=(e,r)=>{sZ(e.inputs),e.compute(s9("GlobalMaxPool",e.inputs[0],!0,r))}}),u3=F(()=>{ur(),un(),up(),uc(),oa=(e,r)=>{if(e.length<2||e.length>3)throw Error("DequantizeLinear requires 2 or 3 inputs.");if(3===e.length&&e[1].dims===e[2].dims)throw Error("x-scale and x-zero-point must have the same shape.");if(3===e.length&&e[0].dataType!==e[2].dataType)throw Error("x and x-zero-point must have the same data type.");if(0!==e[1].dims.length&&1!==e[1].dims.length&&e[1].dims.length!==e[0].dims.length)throw Error("scale input must be a scalar, a 1D tensor, or have the same rank as the input tensor.");if(e.length>2){if(e[0].dataType!==e[2].dataType)throw Error("x and x-zero-point must have the same data type.");if(e[1].dims.length!==e[2].dims.length)throw Error("scale and zero-point inputs must have the same rank.");if(!e[1].dims.map((r,i)=>r===e[2].dims[i]).reduce((e,r)=>e&&r,!0))throw Error("scale and zero-point inputs must have the same shape.")}if(r.blockSize>0){if(0===e[1].dims.length||1===e[1].dims.length&&1===e[1].dims[0])throw Error("blockSize must be set only for block quantization.");if(!e[1].dims.map((i,a)=>a===r.axis||i===e[0].dims[a]).reduce((e,r)=>e&&r,!0))throw Error("For block qunatization, scale input shape to match the input shape except for the axis");if(e[1].dims.length!==e[0].dims.length)throw Error("For block qunatization the scale input rank must be the same as the x rank.");let i=e[0].dims[r.axis],a=e[1].dims[r.axis];if(r.blockSize<Math.ceil(i/a)||r.blockSize>Math.ceil(i/(a-1)-1))throw Error("blockSize must be with in the range [ceil(dI / Si), ceil(dI / (Si - 1) - 1)].")}},on=(e,r)=>{let i=tc.normalizeAxis(r.axis,e[0].dims.length),a=e[0].dataType,n=3===a,s=e[0].dims,o=e[1].dataType,u=tc.size(s),l=3===a||2===a,d=l?[Math.ceil(tc.size(e[0].dims)/4)]:e[0].dims,p=e[1].dims,c=e.length>2?e[2]:void 0,h=c?l?[Math.ceil(tc.size(c.dims)/4)]:c.dims:void 0,f=0===p.length||1===p.length&&1===p[0],m=!1===f&&1===p.length,g=tK(u),y=f&&(!l||4===g),_=y?g:1,$=t0("input",l?12:a,d.length,y&&!l?g:1),b=t0("scale",o,p.length),v=c?t0("zero_point",l?12:a,h.length):void 0,w=t1("output",o,s.length,_),x=[$,b];v&&x.push(v);let k=[d,p];c&&k.push(h);let S=[{type:12,data:u/_},{type:12,data:i},{type:12,data:r.blockSize},...tj(...k,s)];return{name:"DequantizeLinear",shaderCache:{hint:r.cacheKey,inputDependencies:v?["rank","rank","rank"]:["rank","rank"]},getShaderSource:e=>`
      ${e.registerUniforms([{name:"output_size",type:"u32"},{name:"axis",type:"u32"},{name:"block_size",type:"u32"}]).declareVariables(...x,w)}
      ${e.mainStart()}
          ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          let output_indices = ${w.offsetToIndices("global_idx")};

          // Set input x
          ${l?`
            let input = ${$.getByOffset("global_idx / 4")};
            let x_vec = ${n?"unpack4xI8(input)":"unpack4xU8(input)"};
            let x_value = ${1===_?"x_vec[global_idx % 4]":"x_vec"};`:`let x_value = ${$.getByOffset("global_idx")};`};

          // Set scale input
          ${f?`let scale_value= ${b.getByOffset("0")}`:m?`
            let scale_index = ${w.indicesGet("output_indices","uniforms.axis")};
            let scale_value= ${b.getByOffset("scale_index")};`:`
            var scale_indices: ${b.type.indices} = output_indices;
            let index = ${b.indicesGet("scale_indices","uniforms.axis")} / uniforms.block_size;
            ${b.indicesSet("scale_indices","uniforms.axis","index")};
            let scale_value= ${b.getByIndices("scale_indices")};`};

          // Set zero-point input
          ${v?f?l?`
                let zero_point_input = ${v.getByOffset("0")};
                let zero_point_vec =  ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value= zero_point_vec[0]`:`let zero_point_value = ${v.getByOffset("0")}`:m?l?`
                let zero_point_index = ${w.indicesGet("output_indices","uniforms.axis")};
                let zero_point_input = ${v.getByOffset("zero_point_index / 4")};
                let zero_point_vec =  ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value = zero_point_vec[zero_point_index % 4]`:`
                let zero_point_index = ${w.indicesGet("output_indices","uniforms.axis")};
                let zero_point_value = ${v.getByOffset("zero_point_index")};`:l?`
                let zero_point_offset = ${b.indicesToOffset("scale_indices")};
                let zero_point_input = ${v.getByOffset("zero_point_offset / 4")};
                let zero_point_vec = ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value = zero_point_vec[zero_point_offset % 4];`:`let zero_point_value = ${v.getByIndices("scale_indices")};`:`let zero_point_value = ${l?n?"i32":"u32":$.type.value}(0);`};
      // Compute and write output
      ${w.setByOffset("global_idx",`${w.type.value}(x_value - zero_point_value) * scale_value`)};
      }`,getRunData:()=>({outputs:[{dims:s,dataType:o}],dispatchGroup:{x:Math.ceil(u/_/64),y:1,z:1},programUniforms:S})}},os=(e,r)=>{oa(e.inputs,r),e.compute(on(e.inputs,r))},oo=e=>tW({axis:e.axis,blockSize:e.blockSize})}),u4=F(()=>{eg(),ur(),uc(),ou=(e,r,i)=>{if(e===r||e<r&&i<0||e>r&&i>0)throw Error("Range these inputs' contents are invalid.")},ol=(e,r,i,a)=>{let n=Math.abs(Math.ceil((r-e)/i)),s=[n],o=[{type:12,data:n},{type:a,data:e},{type:a,data:i},...tj(s)];return{name:"Range",shaderCache:{hint:`${a}`},getShaderSource:e=>{let r=t1("output",a,s.length),i=r.type.value;return`
        ${e.registerUniforms([{name:"outputSize",type:"u32"},{name:"start",type:i},{name:"delta",type:i}]).declareVariables(r)}
        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
        output[global_idx] = uniforms.start + ${i}(global_idx) * uniforms.delta;
      }`},getRunData:()=>({outputs:[{dims:s,dataType:a}],dispatchGroup:{x:Math.ceil(n/64)},programUniforms:o})}},od=e=>{let r=0,i=0,a=0;6===e.inputs[0].dataType?(r=e.inputs[0].getInt32Array()[0],i=e.inputs[1].getInt32Array()[0],a=e.inputs[2].getInt32Array()[0]):1===e.inputs[0].dataType&&(r=e.inputs[0].getFloat32Array()[0],i=e.inputs[1].getFloat32Array()[0],a=e.inputs[2].getFloat32Array()[0]),f.webgpu.validateInputContent&&ou(r,i,a),e.compute(ol(r,i,a,e.inputs[0].dataType),{inputs:[]})}}),u6=F(()=>{ur(),un(),up(),uc(),op=(e,r,i,a)=>{if("none"!==e&&"i32"!==a&&"u32"!==a&&"f32"!==a)throw Error(`Input ${a} is not supported with reduction ${e}.`);let n=`{
                var oldValue = 0;
                loop {
                  let newValueF32 =`,s=`;
                  let newValue = bitcast<i32>(newValueF32);
                  let res = atomicCompareExchangeWeak(&${r}, oldValue, newValue);
                  if res.exchanged {
                    break;
                  }
                  oldValue = res.old_value;
                }
              }`;switch(e){case"none":return`${r}=${i};`;case"add":return"i32"===a||"u32"===a?`atomicAdd(&${r}, bitcast<${a}>(${i}));`:`
              ${n}bitcast<${a}>(oldValue) + (${i})${s}`;case"max":return"i32"===a||"u32"===a?`atomicMax(&${r}, bitcast<${a}>(${i}));`:`
                ${n}max(bitcast<f32>(oldValue), (${i}))${s}`;case"min":return"i32"===a||"u32"===a?`atomicMin(&${r}, bitcast<${a}>(${i}));`:`${n}min(bitcast<${a}>(oldValue), (${i}))${s}`;case"mul":return`${n}(bitcast<${a}>(oldValue) * (${i}))${s}`;default:throw Error(`Reduction ${e} is not supported.`)}},oc=(e,r)=>{let i=e[0].dims,a=e[1].dims,n=Math.ceil(tc.sizeToDimension(a,a.length-1)/1),s=a[a.length-1],o=tc.sizeFromDimension(i,s),u=[{type:12,data:n},{type:12,data:s},{type:12,data:o},...tj(e[1].dims,e[2].dims,i)];return{name:"ScatterND",shaderCache:{hint:`${r.cacheKey}_${r.reduction}`,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(n/64)},programUniforms:u}),getShaderSource:a=>{let n=t0("indices",e[1].dataType,e[1].dims.length),s=t0("updates",e[2].dataType,e[2].dims.length,1),o="none"!==r.reduction&&""!==r.reduction?t2("output",e[0].dataType,i.length):t1("output",e[0].dataType,i.length,1);return`
      ${a.registerUniform("output_size","u32").registerUniform("last_index_dimension","u32").registerUniform("num_updates_elements","u32").declareVariables(n,s,o)}
      ${a.mainStart()}
        ${a.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
  var data_offset = 0u;
  let indices_start = uniforms.last_index_dimension * global_idx;
  let indices_end = indices_start + uniforms.last_index_dimension;
  for (var i = indices_start; i < indices_end; i++) {
    var index = i32(indices[i].x);
    ${1===e[0].dims.length?`
    let element_count_dim = uniforms.output_strides;
    let dim_value = uniforms.output_shape;`:`
    let element_count_dim = uniforms.output_strides[i - indices_start];
    let dim_value = uniforms.output_shape[i - indices_start];`}
    if (index >= 0) {
      if (index >= i32(dim_value)) {
        index = i32(dim_value - 1);
      }
    } else {
      if (index < -i32(dim_value)) {
        index = 0;
      } else {
        index += i32(dim_value);
      }
    }
    data_offset += u32((u32(index) * element_count_dim));
  }

  for (var i = 0u; i < uniforms.num_updates_elements; i++) {
    let value = updates[uniforms.num_updates_elements * global_idx + i];
    ${op(r.reduction,"output[data_offset + i]","value",o.type.value)}
  }

      }`}}},oh=e=>tW({reduction:e.reduction}),of=(e,r)=>{e.compute(oc(e.inputs,r),{inputs:[e.inputs[1],e.inputs[2]],outputs:[]})}}),u8=F(()=>{ur(),un(),up(),uc(),om=(e,r)=>{if(e.every(e=>e>0||(()=>{throw Error("Resize requires scales input values to be positive")})),e.length>0){if("linear"===r.mode){if(!(2===e.length||3===e.length||4===e.length&&1===e[0]&&1===e[1]||4===e.length&&1===e[0]&&1===e[3]||5===e.length&&1===e[0]&&1===e[1]))throw Error(`For linear mode, Resize requires scales to be 2D, 3D, 4D with either two outermost or one innermost and
            one outermost scale values equal to 1, or 5D with two outermost scale values equal to 1`)}else if("cubic"===r.mode&&!(2===e.length||4===e.length&&1===e[0]&&1===e[1]||4===e.length&&1===e[0]&&1===e[3]))throw Error("Resize requires scales input size to be 2 or 4 for cubic mode")}},og=(e,r,i)=>{r.every(e=>e>=0&&e<i||(()=>{throw Error("Resize requires axes input values to be positive and less than rank")}));let a=Array(i).fill(1);return r.forEach((r,i)=>a[r]=e[i]),a},oy=(e,r,i,a,n,s)=>{let[o,u,l]=i>10?[1,2,3]:[-1,e.length>1?1:-1,-1],d=e[0].dims.length;if(o>0&&e.length>o&&e[o].dims.length>0)e[o].getFloat32Array().forEach(e=>s.push(e));else if("tf_crop_and_resize"===r.coordinateTransformMode)throw Error("Resize requires RoI input to be specified when coordinateTransformMode is tfCropAndResize");if(u>0&&e.length>u&&1===e[u].dims.length&&e[u].dims[0]>0){if(e[u].getFloat32Array().forEach(e=>a.push(e)),0!==a.length&&a.length!==d&&i>=18&&a.length!==r.axes.length)throw Error("Resize requires scales input size to be same as input rank or axes size for opset 18 and up");om(a,r),r.axes.length>0&&og(a,r.axes,d).forEach((e,r)=>a[r]=e)}if(l>0&&e.length>l&&1===e[l].dims.length&&e[l].dims[0]>0&&(e[l].getBigInt64Array().forEach(e=>n.push(Number(e))),0!==n.length&&n.length!==d&&i>=18&&n.length!==r.axes.length))throw Error("Resize requires sizes input size to be same as input rank or axes size for opset 18 and up");if(r.axes.length>0){if(0!==a.length&&a.length!==r.axes.length)throw Error('Resize requires "scales" input size to be of axes rank when axes attributes is specified');if(0!==n.length&&n.length!==r.axes.length)throw Error('Resize requires "sizes" input size to be of rank axes rank when axes attributes is specified')}if("u">typeof a&&"u">typeof n&&a.length>0&&n.length>d)throw Error("Resize requires only of scales or sizes to be specified")},o_=(e,r,i,a)=>`
  // The whole part and the fractional part are calculated separately due to inaccuracy of floating
  // point division. As an example, f32(21) / f32(7) may evaluate to 2.99... instead of 3, causing an
  // offset-by-one error later in floor().
  let big = (${e}) * (${r});
  let whole = ${a}(big / (${i}));
  let fract = ${a}(big % (${i})) / ${a}(${i});
  return whole + fract;
`,o$=(e,r)=>`fn getOriginalCoordinateFromResizedCoordinate(xResized: u32, xScale: f32, lengthResized: u32,
     lengthOriginal: u32, roiStart: f32, roiEnd: f32) -> ${r} { `+(()=>{switch(e){case"asymmetric":return`
          if (xScale < 1.0 || floor(xScale) != xScale) {
            return ${r}(xResized) / ${r}(xScale);
          } else {
            ${o_("xResized","lengthOriginal","lengthResized",r)}
          }
        `;case"pytorch_half_pixel":return`if (lengthResized > 1) {
                    return (${r}(xResized) + 0.5) / ${r}(xScale) - 0.5;
                  } else {
                    return 0.0;
                  }`;case"tf_half_pixel_for_nn":return`return (${r}(xResized) + 0.5) / ${r}(xScale);`;case"align_corners":return`if (lengthResized == 1) {
                    return 0.0;
                  } else {
                    ${o_("xResized","lengthOriginal - 1","lengthResized - 1",r)}
                  }`;case"tf_crop_and_resize":return`if (lengthResized > 1) {
                    return ${r}(roiStart) * ${r}(lengthOriginal - 1) +
                        (${r}(xResized) * ${r}(roiEnd - roiStart) * ${r}(lengthOriginal - 1)) /
                        ${r}(lengthResized - 1);
                  } else {
                    return 0.5 * ${r}(roiStart + roiEnd) * ${r}(lengthOriginal - 1);
                  }`;case"half_pixel_symmetric":return`const outputWidth = ${r}xScale * ${r}(lengthResized);
                  const adjustment = ${r}(lengthResized) / outputWidth;
                  const center = ${r}(lengthOriginal) / 2;
                  const offset = center * (1 - adjustment);
                  return offset + ((${r}(xResized) + 0.5) / ${r}(xScale)) - 0.5;`;case"half_pixel":return`return ((${r}(xResized) + 0.5) / ${r}(xScale)) - 0.5;`;default:throw Error(`Coordinate transform mode ${e} is not supported`)}})()+"}",ob=(e,r,i)=>`fn getNearestPixelFromOriginal(xOriginal: ${i}, isDownSample: bool) -> ${i} {`+(()=>{switch(e){case"round_prefer_ceil":return"if (fract(xOriginal) == 0.5) {             return ceil(xOriginal);           } else {             return round(xOriginal);           }";case"floor":return"return floor(xOriginal);";case"ceil":return"return ceil(xOriginal);";case"round_prefer_floor":return"if (fract(xOriginal) == 0.5) {                     return floor(xOriginal);                   } else {                     return round(xOriginal);                   }";default:if(r<11)return"if (isDownSample)                     {                       return ceil(xOriginal);                     } else {                       return xOriginal;                     }";throw Error(`Nearest mode ${e} is not supported`)}})()+"}",ov=(e,r,i)=>{let a=Array(i).fill(0).concat(Array(i).fill(1)),n=0===e.length?a:e.slice();return r.length>0?(r.forEach((e,s)=>{a[e]=n[s],a[s+i]=n[r.length+s]}),a):n},ow=(e,r,i,a)=>{let n=[];if(i.length>0){if(a.length>0){if(e.forEach(e=>n.push(e)),Math.max(...a)>e.length)throw Error("axes is out of bound");a.forEach((e,r)=>n[e]=i[r])}else i.forEach(e=>n.push(e))}else{if(0===r.length)throw Error("Resize requires either scales or sizes.");n=e.map((e,i)=>Math.round(e*r[i]))}return n},ox=(e,r,i)=>{let a=(()=>{switch(i.keepAspectRatioPolicy){case"not_larger":return i.axes.length>0?Math.min(...i.axes.map(e=>r[e]),Number.MAX_VALUE):Math.min(...r,Number.MAX_VALUE);case"not_smaller":return i.axes.length>0?Math.max(...i.axes.map(e=>r[e]),Number.MIN_VALUE):Math.max(...r,Number.MIN_VALUE);default:throw Error(`Keep aspect ratio policy ${i.keepAspectRatioPolicy} is not supported`)}})();r.fill(1,0,r.length);let n=e.slice();return i.axes.length>0?(i.axes.forEach(e=>r[e]=a),i.axes.forEach(i=>n[i]=Math.round(e[i]*r[i]))):(r.fill(a,0,r.length),n.forEach((e,i)=>n[i]=Math.round(e*r[i]))),n},ok=(e,r,i,a,n)=>`
    fn calculateOriginalIndicesFromOutputIndices(output_indices: ${e.type.indices}) -> array<${e.type.value}, ${i.length}> {
      var original_indices: array<${e.type.value}, ${i.length}>;
      for (var i:u32 = 0; i < ${i.length}; i++) {
        var output_index = ${e.indicesGet("output_indices","i")};
        var scale = ${tY("uniforms.scales","i",a)};
        var roi_low = ${tY("uniforms.roi","i",n)};
        var roi_hi = ${tY("uniforms.roi",`i + ${r.length}`,n)};
        if (scale == 1.0) {
          original_indices[i] = ${e.type.value}(output_index);
        } else {
          var input_shape_i = ${tY("uniforms.input_shape","i",r.length)};
          var output_shape_i = ${tY("uniforms.output_shape","i",i.length)};
          original_indices[i] = getOriginalCoordinateFromResizedCoordinate(output_index, scale, output_shape_i,
                                                                           input_shape_i, roi_low, roi_hi);
        }
      }
      return original_indices;
    }`,oS=(e,r,i,a,n,s,o)=>`
    fn calculateInputIndicesFromOutputIndices(output_indices: ${r.type.indices}) -> ${e.type.indices} {
      var input_indices: ${e.type.indices};
      for (var i:u32 = 0; i < ${a.length}; i++) {
        var output_index = ${r.indicesGet("output_indices","i")};
        var input_index: u32;
        var scale = ${tY("uniforms.scales","i",n)};
        if (scale == 1.0) {
          input_index = output_index;
        } else {
          var roi_low = ${tY("uniforms.roi","i",s)};
          var roi_hi = ${tY("uniforms.roi",`i + ${i.length}`,s)};
          var input_shape_i = ${tY("uniforms.input_shape","i",i.length)};
          var output_shape_i = ${tY("uniforms.output_shape","i",a.length)};
          var original_idx = getOriginalCoordinateFromResizedCoordinate(output_index, scale, output_shape_i,
                                                                        input_shape_i, roi_low, roi_hi);
          if (!${o} || (original_idx >= 0 && original_idx < ${r.type.value}(input_shape_i))) {
            if (original_idx < 0) {
              input_index = 0;
            } else if (original_idx > ${r.type.value}(input_shape_i - 1)) {
              input_index = input_shape_i - 1;
            } else {
              input_index = u32(getNearestPixelFromOriginal(original_idx, scale < 1));
            }
          } else {
            input_index = u32(original_idx);
          }
        }
        ${e.indicesSet("input_indices","i","input_index")}
      }
      return input_indices;
    }`,oT=(e,r)=>`
    fn checkInputIndices(input_indices: ${e.type.indices}) -> bool {
      for (var i:u32 = 0; i < ${r.length}; i++) {
        var input_index = ${e.indicesGet("input_indices","i")};
        if (input_index < 0 || input_index >= ${tY("uniforms.input_shape","i",r.length)}) {
          return false;
        }
      }
      return true;
    }`,oI=(e,r,i,a)=>e.rank>a?`
    ${e.indicesSet("input_indices",r,"channel")};
    ${e.indicesSet("input_indices",i,"batch")};
`:"",oE=(e,r,i,a,n)=>{let[s,o,u,l]=2===i.length?[-1,0,1,-1]:[0,2,3,1],d=e.type.value;return`
    fn getInputValue(batch: u32, channel: u32, row: u32, col: u32) -> ${d} {
      var input_indices: ${e.type.indices};
      ${e.indicesSet("input_indices",o,`max(0, min(row, ${i[o]} - 1))`)};
      ${e.indicesSet("input_indices",u,`max(0, min(col, ${i[u]} - 1))`)};
      ${oI(e,l,s,2)}
      return ${e.getByIndices("input_indices")};
    }

    fn bilinearInterpolation(output_indices: ${r.type.indices}) -> ${d} {
      var originalIndices = calculateOriginalIndicesFromOutputIndices(output_indices);
      var row:${d} = originalIndices[${o}];
      var col:${d} = originalIndices[${u}];
      ${a?`if (row < 0 || row > (${i[o]} - 1) || col < 0 || col > (${i[u]} - 1)) {
        return ${n};
      }`:""};
      row = max(0, min(row, ${i[o]} - 1));
      col = max(0, min(col, ${i[u]} - 1));
      var row1: u32 = u32(row);
      var col1: u32 = u32(col);
      var row2: u32 = u32(row + 1);
      var col2: u32 = u32(col + 1);
      var channel: u32 = ${i.length>2?`u32(originalIndices[${l}])`:"0"};
      var batch: u32 =  ${i.length>2?`u32(originalIndices[${s}])`:"0"};
      var x11: ${d} = getInputValue(batch, channel, row1, col1);
      var x12: ${d} = getInputValue(batch, channel, row1, col2);
      var x21: ${d} = getInputValue(batch, channel, row2, col1);
      var x22: ${d} = getInputValue(batch, channel, row2, col2);
      var dx1: ${d} = abs(row - ${d}(row1));
      var dx2: ${d} = abs(${d}(row2) - row);
      var dy1: ${d} = abs(col - ${d}(col1));
      var dy2: ${d} = abs(${d}(col2) - col);
      if (row1 == row2) {
        dx1 = 0.5;
        dx2 = 0.5;
      }
      if (col1 == col2) {
        dy1 = 0.5;
        dy2 = 0.5;
      }
      return (x11 * dx2 * dy2 + x12 * dx2 * dy1 + x21 * dx1 * dy2 + x22 * dx1 * dy1);
    }`},oz=(e,r,i,a,n,s,o,u,l,d)=>{let[p,c]=2===i.length?[0,1]:[2,3],h=e.type.value,f=o=>{let c=o===p?"row":"col";return`
      fn ${c}CubicInterpolation(input_indices: ${e.type.indices}, output_indices: ${r.type.indices}) -> ${h} {
        var output_index = ${r.indicesGet("output_indices",o)};
        var originalIdx: ${h} = getOriginalCoordinateFromResizedCoordinate(output_index, ${n[o]},
        ${a[o]}, ${i[o]}, ${s[o]}, ${s[o]} + ${i.length});
        var fractOriginalIdx: ${h} = originalIdx - floor(originalIdx);
        var coefs = getCubicInterpolationCoefs(fractOriginalIdx);

        if (${u} && (originalIdx < 0 || originalIdx > (${i[o]} - 1))) {
          return ${l};
        }
        var data: array<${h}, 4> = array<${h}, 4>(0.0, 0.0, 0.0, 0.0);
        for (var i: i32 = -1; i < 3; i++) {
          var ${c}: ${h} = originalIdx + ${h}(i);
          if (${c} < 0 || ${c} >= ${i[o]}) {
            ${d?`coefs[i + 1] = 0.0;
                        continue;`:u?`return ${l};`:`${c} = max(0, min(${c}, ${i[o]} - 1));`};
          }
        var input_indices_copy: ${e.type.indices} = input_indices;
          ${e.indicesSet("input_indices_copy",o,`u32(${c})`)};
          data[i + 1] = ${o===p?e.getByIndices("input_indices_copy"):"rowCubicInterpolation(input_indices_copy, output_indices)"};
        }
        return cubicInterpolation1D(data, coefs);
      }`};return`
    ${f(p)};
    ${f(c)};
  fn getCubicInterpolationCoefs(s: ${h}) -> array<${h}, 4> {
    var absS = abs(s);
    var coeffs: array<${h}, 4> = array<${h}, 4>(0.0, 0.0, 0.0, 0.0);
    var oneMinusAbsS: ${h} = 1.0 - absS;
    var twoMinusAbsS: ${h} = 2.0 - absS;
    var onePlusAbsS: ${h} = 1.0 + absS;
    coeffs[0] = ((${o} * onePlusAbsS - 5 * ${o}) * onePlusAbsS + 8 * ${o}) * onePlusAbsS - 4 * ${o};
    coeffs[1] = ((${o} + 2) * absS - (${o} + 3)) * absS * absS + 1;
    coeffs[2] = ((${o} + 2) * oneMinusAbsS - (${o} + 3)) * oneMinusAbsS * oneMinusAbsS + 1;
    coeffs[3] = ((${o} * twoMinusAbsS - 5 * ${o}) * twoMinusAbsS + 8 * ${o}) * twoMinusAbsS - 4 * ${o};
    return coeffs;
  }

  fn cubicInterpolation1D(x: array<${h}, 4>, coefs: array<${h}, 4>) -> ${h} {
    var coefsSum: ${h} = coefs[0] + coefs[1] + coefs[2] + coefs[3];
    return (x[0] * coefs[0] + x[1] * coefs[1]+ x[2] * coefs[2]+ x[3] * coefs[3]) / coefsSum;
  }

  fn bicubicInterpolation(output_indices: ${r.type.indices}) -> ${h} {
    var input_indices: ${e.type.indices} = output_indices;
    return colCubicInterpolation(input_indices, output_indices);
  }
    `},oC=(e,r,i,a,n)=>{let[s,o,u,l,d]=3===i.length?[-1,0,1,2,-1]:[0,2,3,4,1],p=e.type.value;return`
    fn getInputValue(batch: u32, channel: u32, depth:u32, height: u32, width: u32) -> ${p} {
      var input_indices: ${e.type.indices};
      ${e.indicesSet("input_indices",o,`max(0, min(depth, ${i[o]} - 1))`)};
      ${e.indicesSet("input_indices",u,`max(0, min(height, ${i[u]} - 1))`)};
      ${e.indicesSet("input_indices",l,`max(0, min(width, ${i[l]} - 1))`)};
      ${oI(e,d,s,3)}
      return ${e.getByIndices("input_indices")};
    }

    fn trilinearInterpolation(output_indices: ${r.type.indices}) -> ${p} {
      var originalIndices = calculateOriginalIndicesFromOutputIndices(output_indices);
      var depth:${p} = originalIndices[${o}];
      var height:${p} = originalIndices[${u}];
      var width:${p} = originalIndices[${l}];
      ${a?`if (depth < 0 || depth > (${i[o]} - 1) || height < 0 || height > (${i[u]} - 1) || width < 0 || (width > ${i[l]} - 1)) {
      return ${n};
        }`:""};

    depth = max(0, min(depth, ${i[o]} - 1));
      height = max(0, min(height, ${i[u]} - 1));
      width = max(0, min(width, ${i[l]} - 1));
      var depth1: u32 = u32(depth);
      var height1: u32 = u32(height);
      var width1: u32 = u32(width);
      var depth2: u32 = u32(depth + 1);
      var height2: u32 = u32(height + 1);
      var width2: u32 = u32(width + 1);
      var channel: u32 = ${i.length>3?`u32(originalIndices[${d}])`:"0"};
      var batch: u32 =  ${i.length>3?`u32(originalIndices[${s}])`:"0"};

      var x111: ${p} = getInputValue(batch, channel, depth1, height1, width1);
      var x112: ${p} = getInputValue(batch, channel, depth1, height1, width2);
      var x121: ${p} = getInputValue(batch, channel, depth1, height2, width1);
      var x122: ${p} = getInputValue(batch, channel, depth1, height2, width2);
      var x211: ${p} = getInputValue(batch, channel, depth2, height1, width1);
      var x212: ${p} = getInputValue(batch, channel, depth2, height1, width2);
      var x221: ${p} = getInputValue(batch, channel, depth2, height2, width1);
      var x222: ${p} = getInputValue(batch, channel, depth2, height2, width2);
      var dx1: ${p} = abs(depth - ${p}(depth1));
      var dx2: ${p} = abs(${p}(depth2) - depth);
      var dy1: ${p} = abs(height - ${p}(height1));
      var dy2: ${p} = abs(${p}(height2) - height);
      var dz1: ${p} = abs(width - ${p}(width1));
      var dz2: ${p} = abs(${p}(width2) - width);
      if (depth1 == depth2) {
        dx1 = 0.5;
        dx2 = 0.5;
      }
      if (height1 == height2) {
        dy1 = 0.5;
        dy2 = 0.5;
      }
      if (width1 == width2) {
        dz1 = 0.5;
        dz2 = 0.5;
      }
      return (x111 * dx2 * dy2 * dz2 + x112 * dx2 * dy2 * dz1 + x121 * dx2 * dy1 *dz2 + x122 * dx2 * dy1 * dz1 +
              x211 * dx1 * dy2 * dz2 + x212 * dx1 * dy2 * dz1 + x221 * dx1 * dy1 *dz2 + x222 * dx1 * dy1 * dz1);
    }`},oA=(e,r,i,a,n,s)=>{let o=e.dims,u=ov(s,r.axes,o.length),l=ow(o,a,n,r.axes),d=a.slice();0===a.length&&(d=o.map((e,r)=>0===e?1:l[r]/e),"stretch"!==r.keepAspectRatioPolicy&&(l=ox(o,d,r)));let p=t1("output",e.dataType,l.length),c=t0("input",e.dataType,o.length),h=tc.size(l),f=o.length===l.length&&o.every((e,r)=>e===l[r]),m="tf_crop_and_resize"===r.coordinateTransformMode,g=r.extrapolationValue,y=c.type.value;return{name:"Resize",shaderCache:{hint:`${r.cacheKey}|${i}|${d.length>0?"cubic"===r.mode?d:d.length:""}|${n.length>0?n:""}|${u.length>0?u:""}|${f}|${"nearest"===r.mode?o.length:o}`,inputDependencies:["rank"]},getShaderSource:e=>`
      ${f?"":`
      ${o$(r.coordinateTransformMode,y)};
      ${(()=>{switch(r.mode){case"nearest":return`
              ${oT(c,o)};
              ${ob(r.nearestMode,i,y)};
              ${oS(c,p,o,l,d.length,u.length,m)};
              `;case"linear":return`
              ${ok(p,o,l,d.length,u.length)};
              ${(()=>{if(2===o.length||4===o.length)return`${oE(c,p,o,m,g)}`;if(3===o.length||5===o.length)return`${oC(c,p,o,m,g)}`;throw Error("Linear mode only supports input dims 2, 3, 4 and 5 are supported in linear mode.")})()};
            `;case"cubic":return`
            ${(()=>{if(2===o.length||4===o.length)return`${oz(c,p,o,l,d,u,r.cubicCoeffA,m,r.extrapolationValue,r.excludeOutside)}`;throw Error("Cubic mode only supports input dims 2 and 4 are supported in linear mode.")})()};
            `;default:throw Error("Invalid resize mode")}})()};
      `}
      ${e.registerUniform("output_size","u32").registerUniform("scales","f32",d.length).registerUniform("roi","f32",u.length).declareVariables(c,p)}
      ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
        ${f?"output[global_idx] = input[global_idx];":`
        let output_indices = ${p.offsetToIndices("global_idx")};
        var input_indices: ${c.type.indices};
        ${(()=>{switch(r.mode){case"nearest":return`input_indices = calculateInputIndicesFromOutputIndices(output_indices);
                if (checkInputIndices(input_indices)) {
                  output[global_idx] = ${c.getByIndices("input_indices")};
                } else {
                  output[global_idx] = ${r.extrapolationValue};
                }`;case"linear":return`output[global_idx] = ${2===o.length||4===o.length?"bilinearInterpolation":"trilinearInterpolation"}(output_indices);`;case"cubic":return"output[global_idx] = bicubicInterpolation(output_indices);";default:throw Error(`Unsupported resize mode: ${r.mode}`)}})()};
`}
      }`,getRunData:()=>({outputs:[{dims:l,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(h/64)},programUniforms:[{type:12,data:h},{type:1,data:d},{type:1,data:u},...tj(o,l)]})}},oO=e=>{let r=e.customDataBuffer;return new Uint32Array(r.buffer,r.byteOffset,1)[0]},oR=(e,r)=>{let i=[],a=[],n=[],s=oO(e);if(0!==r.antialias)throw Error("Only default value (0) for Antialias attribute is supported");oy(e.inputs,r,s,i,a,n),e.compute(oA(e.inputs[0],r,s,i,a,n),{inputs:[0]})},oB=e=>{let r=e.antialias,i=e.axes,a=e.coordinateTransformMode,n=e.cubicCoeffA,s=0!==e.excludeOutside,o=e.extrapolationValue,u=e.keepAspectRatioPolicy,l=e.mode,d=""===e.nearestMode?"simple":e.nearestMode;return tW({antialias:r,axes:i,coordinateTransformMode:a,cubicCoeffA:n,excludeOutside:s,extrapolationValue:o,keepAspectRatioPolicy:u,mode:l,nearestMode:d})}}),u5=F(()=>{ur(),un(),uc(),oM=e=>{if(!e||e.length<3)throw Error("layerNorm requires at least 3 inputs.");let r=e[0],i=e[1],a=e[2];if(r.dataType!==i.dataType||r.dataType!==a.dataType)throw Error("All inputs must have the same data type");if(3!==r.dims.length&&2!==r.dims.length)throw Error("Input must be 2D or 3D");if(3!==i.dims.length&&2!==i.dims.length)throw Error("Skip must be 2D or 3D");let n=r.dims[r.dims.length-1],s=r.dims[r.dims.length-2];if(i.dims[i.dims.length-1]!==n)throw Error("Skip must have the same hidden size as input");if(i.dims[i.dims.length-2]!==s)throw Error("Skip must have the same sequence length as input");if(1!==a.dims.length)throw Error("Gamma must be 1D");if(a.dims[a.dims.length-1]!==n)throw Error("Gamma must have the same hidden size as input");if(e.length>3){let r=e[3];if(1!==r.dims.length)throw Error("Beta must be 1D");if(r.dims[r.dims.length-1]!==n)throw Error("Beta must have the same hidden size as input")}if(e.length>4){let r=e[4];if(1!==r.dims.length)throw Error("Bias must be 1D");if(r.dims[r.dims.length-1]!==n)throw Error("Bias must have the same hidden size as input")}},oD=(e,r,i,a)=>{let n=r.simplified,s=e[0].dims,o=tc.size(s),u=s.slice(-1)[0],l=a?s.slice(0,-1).concat(1):[],d=!n&&e.length>3,p=e.length>4,c=a&&i>1,h=a&&i>2,f=i>3,m=tK(u),g=[{type:12,data:o},{type:12,data:m},{type:12,data:u},{type:1,data:r.epsilon}],y=[{dims:s,dataType:e[0].dataType}];return i>1&&y.push({dims:l,dataType:1}),i>2&&y.push({dims:l,dataType:1}),i>3&&y.push({dims:s,dataType:e[0].dataType}),{name:"SkipLayerNormalization",shaderCache:{hint:`${m};${c};${h};${f}`,inputDependencies:e.map((e,r)=>"type")},getShaderSource:r=>{let i=[t0("x",e[0].dataType,e[0].dims,m),t0("skip",e[1].dataType,e[1].dims,m),t0("gamma",e[2].dataType,e[2].dims,m)];d&&i.push(t0("beta",e[3].dataType,e[3].dims,m)),p&&i.push(t0("bias",e[4].dataType,e[4].dims,m)),i.push(t1("output",e[0].dataType,s,m)),c&&i.push(t1("mean_output",1,l)),h&&i.push(t1("inv_std_output",1,l)),f&&i.push(t1("input_skip_bias_sum",e[0].dataType,s,m));let a=tH(e[0].dataType),o=tH(1,m);return`

      ${r.registerUniforms([{name:"output_size",type:"u32"},{name:"components",type:"u32"},{name:"hidden_size",type:"u32"},{name:"epsilon",type:"f32"}]).declareVariables(...i)}
      var<workgroup> sum_shared : array<${o}, 64>;
      var<workgroup> sum_squared_shared : array<${o}, 64>;

      ${r.mainStart([64,1,1])}
        let ix = local_id.x;
        let iy = global_id.x / 64;

        let hidden_size_vectorized: u32 = uniforms.hidden_size / uniforms.components;
        var stride = hidden_size_vectorized / 64;
        let offset = ix * stride + iy * hidden_size_vectorized;
        let offset1d = stride * ix;
        if (ix == 63) {
          stride = hidden_size_vectorized - stride * ix;
        }
        for (var i: u32 = 0; i < stride; i++) {
          let skip_value = skip[offset + i];
          let bias_value = ${p?"bias[offset1d + i]":a+"(0.0)"};
          let input_value = x[offset + i];
          let value = input_value + skip_value + bias_value;
          ${f?"input_skip_bias_sum[offset + i] = value;":""}
          output[offset + i] = value;
          let f32_value = ${tQ(a,m,"value")};
          sum_shared[ix] += f32_value;
          sum_squared_shared[ix] += f32_value * f32_value;
        }
        workgroupBarrier();

        var reduce_size : u32 = 64;
        for (var curr_size = reduce_size >> 1;  curr_size > 0; curr_size = reduce_size >> 1) {
          reduce_size = curr_size + (reduce_size & 1);
          if (ix < curr_size) {
            sum_shared[ix] += sum_shared[ix + reduce_size];
            sum_squared_shared[ix] += sum_squared_shared[ix + reduce_size];
          }
          workgroupBarrier();
        }

        let sum = sum_shared[0];
        let square_sum = sum_squared_shared[0];
        let mean = ${tX("sum",m)} / f32(uniforms.hidden_size);
        let inv_std_dev = inverseSqrt(${tX("square_sum",m)} / f32(uniforms.hidden_size) ${n?"":"- mean * mean"} + uniforms.epsilon);
        ${c?"mean_output[global_idx] = mean;":""}
        ${h?"inv_std_output[global_idx] = inv_std_dev;":""}

        for (var i: u32 = 0; i < stride; i++) {
          output[offset + i] = (output[offset + i] ${n?"":`- ${a}(mean)`}) *
            ${a}(inv_std_dev) * gamma[offset1d + i]
            ${d?"+ beta[offset1d + i]":""};
        }
      }`},getRunData:()=>({outputs:y,dispatchGroup:{x:Math.ceil(o/u)},programUniforms:g})}},oN=(e,r)=>{oM(e.inputs);let i=[0];e.outputCount>1&&i.push(-3),e.outputCount>2&&i.push(-3),e.outputCount>3&&i.push(3),e.compute(oD(e.inputs,r,e.outputCount,!1),{outputs:i})}}),u7=F(()=>{ur(),un(),up(),uc(),oP=(e,r)=>{if(!e||e.length<1)throw Error("too few inputs");if(0!==r.axes.length){if(r.axes.length!==r.starts.length||r.axes.length!==r.ends.length)throw Error("axes, starts and ends must have the same length")}else if(r.starts.length!==r.ends.length)throw Error("starts and ends must have the same length");e.slice(1).forEach((r,i)=>{if(6!==e[i+1].dataType&&7!==e[i+1].dataType)throw Error(`Input ${i} must be an array of int32 or int64`)})},oU=(e,r)=>{let i=[];if(e.length>r){if(7===e[r].dataType)e[r].getBigInt64Array().forEach(e=>i.push(Number(e)));else if(6===e[r].dataType)e[r].getInt32Array().forEach(e=>i.push(Number(e)));else throw Error(`Input ${r} must be an array of int32 or int64`)}return i},oL=(e,r)=>{if(!(e.length>1))return r;{let r=oU(e,1),i=oU(e,2),a=oU(e,3);return 0===a.length&&(a=[...Array(e[0].dims.length).keys()]),tW({starts:r,ends:i,axes:a})}},oq=(e,r,i,a,n)=>{let s=e;return e<0&&(s+=i[a[r]]),n[r]<0?Math.max(0,Math.min(s,i[a[r]]-1)):Math.max(0,Math.min(s,i[a[r]]))},oW=(e,r,i)=>`fn calculateInputIndices(output_indices: ${r.type.indices}) -> ${e.type.indices} {
          var input_indices: ${e.type.indices};
          var carry = 0u;
          for (var i = ${i.length-1}; i >= 0; i--) {
            let input_shape_i = ${tY("uniforms.input_shape","i",i.length)};
            let steps_i = ${tY("uniforms.steps","i",i.length)};
            let signs_i = ${tY("uniforms.signs","i",i.length)};
            let starts_i = ${tY("uniforms.starts","i",i.length)};
            var output_index = ${r.indicesGet("output_indices","i")};
            var input_index = output_index * steps_i + starts_i + carry;
            carry = input_index / input_shape_i;
            input_index = input_index % input_shape_i;
            if (signs_i < 0) {
              input_index = input_shape_i - input_index - 1u + starts_i;
            }
            ${e.indicesSet("input_indices","i","input_index")};
          }
          return input_indices;
      }`,oV=(e,r)=>{let i=e[0].dims,a=tc.size(i),n=r.axes.length>0?tc.normalizeAxes(r.axes,i.length):[...Array(i.length).keys()],s=oU(e,4);s.forEach(e=>0!==e||(()=>{throw Error("step cannot be 0")})),0===s.length&&(s=Array(n.length).fill(1));let o=r.starts.map((e,r)=>oq(e,r,i,n,s)),u=r.ends.map((e,r)=>oq(e,r,i,n,s));if(n.length!==o.length||n.length!==u.length)throw Error("start, ends and axes should have the same number of elements");if(n.length!==i.length)for(let e=0;e<i.length;++e)n.includes(e)||(o.splice(e,0,0),u.splice(e,0,i[e]),s.splice(e,0,1));let l=s.map(e=>Math.sign(e));s.forEach((e,r,i)=>{if(e<0){let a=(u[r]-o[r])/e,n=o[r],l=n+a*s[r];o[r]=l,u[r]=n,i[r]=-e}});let d=i.slice(0);n.forEach((e,r)=>{d[e]=Math.ceil((u[e]-o[e])/s[e])});let p={dims:d,dataType:e[0].dataType},c=t1("output",e[0].dataType,d.length),h=t0("input",e[0].dataType,e[0].dims.length),f=tc.size(d),m=[{name:"outputSize",type:"u32"},{name:"starts",type:"u32",length:o.length},{name:"signs",type:"i32",length:l.length},{name:"steps",type:"u32",length:s.length}],g=[{type:12,data:f},{type:12,data:o},{type:6,data:l},{type:12,data:s},...tj(e[0].dims,d)];return{name:"Slice",shaderCache:{hint:`${l.length}_${o.length}_${s.length}`,inputDependencies:["rank"]},getShaderSource:e=>`
      ${e.registerUniforms(m).declareVariables(h,c)}
        ${oW(h,c,i)}
        ${e.mainStart()}
          ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
          let output_indices = ${c.offsetToIndices("global_idx")};
          let input_indices = calculateInputIndices(output_indices);
          ${c.setByOffset("global_idx",h.getByIndices("input_indices"))}
      }`,getRunData:()=>({outputs:[p],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:g})}},oG=(e,r)=>{oP(e.inputs,r);let i=oL(e.inputs,r);e.compute(oV(e.inputs,i),{inputs:[0]})},oH=e=>{let r=e.starts,i=e.ends,a=e.axes;return tW({starts:r,ends:i,axes:a})}}),u9=F(()=>{ur(),un(),up(),uh(),uc(),oF=e=>{if(!e||1!==e.length)throw Error("Softmax op requires 1 input.")},oj=(e,r)=>{let i=e.inputs[0],a=i.dims,n=tc.size(a),s=a.length,o=tc.normalizeAxis(r.axis,s),u=o<a.length-1,l,d=[];u?((d=Array.from({length:s},(e,r)=>r))[o]=s-1,d[s-1]=o,l=e.compute(rr(i,d),{inputs:[i],outputs:[-1]})[0]):l=i;let p=l.dims,c=p[s-1],h=n/c,f=tK(c),m=c/f,g=64;1===h&&(g=256);let y=(e,r)=>4===r?`max(max(${e}.x, ${e}.y), max(${e}.z, ${e}.w))`:2===r?`max(${e}.x, ${e}.y)`:3===r?`max(max(${e}.x, ${e}.y), ${e}.z)`:e,_=t0("x",l.dataType,l.dims,f),$=t1("result",l.dataType,l.dims,f),b=_.type.value,v="f32"===tH(l.dataType)?`var threadMax = ${b}(-3.4028234663852886e+38f);`:`var threadMax = ${b}(-65504.0h);`,w=e.compute({name:"Softmax",shaderCache:{hint:`${f};${g}`,inputDependencies:["type"]},getRunData:()=>({outputs:[{dims:p,dataType:l.dataType}],dispatchGroup:{x:h},programUniforms:[{type:6,data:m}]}),getShaderSource:e=>`
      var<workgroup> rowMaxShared : ${b};
      var<workgroup> rowSumShared : ${b};
      var<workgroup> threadShared : array<${b}, ${g}>;

      fn getValue(row: i32, col: i32, row_stride: i32) -> ${b} {
        let index = row * row_stride + col;
        return x[index];
      }

      fn setValue(row: i32, col: i32, row_stride: i32, value: ${b}) {
        let index = row * row_stride + col;
        result[index] = value;
      }
      ${e.registerUniform("packedCols","i32").declareVariables(_,$)}
      ${e.mainStart(g)}
        let gindex = i32(global_idx);
        let lindex = i32(local_idx);
        const wg = ${g};
        let row = gindex / wg;
        let cols = uniforms.packedCols;
        let row_stride : i32 = uniforms.packedCols;

        // find the rows max
        ${v}
        for (var col = lindex; col < cols; col += wg) {
          let value = getValue(row, col, row_stride);
          threadMax = max(threadMax, value);
        }
        if (lindex < cols) {
          threadShared[lindex] = threadMax;
        }
        workgroupBarrier();

        var reduceSize = min(cols, wg);
        for (var currSize = reduceSize >> 1;  currSize > 0; currSize = reduceSize >> 1) {
          reduceSize = currSize + (reduceSize & 1);
          if (lindex < currSize) {
            threadShared[lindex] = max(threadShared[lindex], threadShared[lindex + reduceSize]);
          }
          workgroupBarrier();
        }
        if (lindex == 0) {
          rowMaxShared = ${b}(${y("threadShared[0]",f)});
        }
        workgroupBarrier();

        // find the rows sum
        var threadSum = ${b}(0.0);
        for (var col = lindex; col < cols; col += wg) {
          let subExp = exp(getValue(row, col, row_stride) - rowMaxShared);
          threadSum += subExp;
        }
        threadShared[lindex] = threadSum;
        workgroupBarrier();

        for (var currSize = wg >> 1;  currSize > 0; currSize = currSize >> 1) {
          if (lindex < currSize) {
            threadShared[lindex] = threadShared[lindex] + threadShared[lindex + currSize];
          }
          workgroupBarrier();
        }
        if (lindex == 0) {
          rowSumShared = ${b}(${tX("threadShared[0]",f)});
        }
        workgroupBarrier();

        // calculate final value for each element in the row
        for (var col = lindex; col < cols; col += wg) {
          var value = exp(getValue(row, col, row_stride) - rowMaxShared) / rowSumShared;
          // max operation protects against NaN since all values should be >=0
          value = max(value, ${b}(0.0));
          setValue(row, col, row_stride, value);
        }
      }`},{inputs:[l],outputs:[u?-1:0]})[0];u&&e.compute(rr(w,d),{inputs:[w]})},oK=(e,r)=>{oF(e.inputs),oj(e,r)},oZ=e=>tW({axis:e.axis})}),le=F(()=>{ur(),un(),uc(),oQ=e=>Array.from(e.getBigInt64Array(),Number),oX=e=>{if(!e||2!==e.length)throw Error("Tile requires 2 inputs.");if(1!==e[0].dataType&&10!==e[0].dataType&&6!==e[0].dataType&&12!==e[0].dataType)throw Error("Tile only support float, float16, int32, and uint32 data types");if(7!==e[1].dataType)throw Error("Tile `repeats` input should be of int64 data type");if(1!==e[1].dims.length)throw Error("Tile `repeats` input should be 1-D");if(oQ(e[1]).length!==e[0].dims.length)throw Error("Tile `repeats` input should have same number of elements as rank of input data tensor")},oY=(e,r)=>{let i=[];for(let a=0;a<e.length;++a)i.push(e[a]*r[a]);return i},oJ=(e,r)=>{let i=e[0].dims,a=r??oQ(e[1]),n=oY(i,a),s=tc.size(n),o=e[0].dataType,u=t0("input",o,i.length),l=t1("output",o,n.length);return{name:"Tile",shaderCache:{hint:`${a}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:n,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:[{type:12,data:s},...tj(e[0].dims,n)]}),getShaderSource:e=>`
      const inputShape = ${u.indices(...i)};
      ${e.registerUniform("output_size","u32").declareVariables(u,l)}
      ${e.mainStart()}
      ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let output_indices = ${l.offsetToIndices("global_idx")};
      var input_indices: ${u.type.indices};
      for (var i = 0; i < ${i.length}; i++) {
        let input_dim_i = ${u.indicesGet("uniforms.input_shape","i")};
        let input_dim_value = ${l.indicesGet("output_indices","i")}  % input_dim_i;

        ${u.indicesSet("input_indices","i","input_dim_value")}
      }
      ${l.setByOffset("global_idx",u.getByIndices("input_indices"))}
    }`}},o0=e=>{oX(e.inputs),e.compute(oJ(e.inputs),{inputs:[0]})}}),lt=F(()=>{ur(),un(),uc(),o1=(e,r,i,a,n)=>{let s=t1("output_data",n,i.length,4),o=t0("a_data",r[1].dataType,r[1].dims.length,4),u=t0("b_data",r[2].dataType,r[2].dims.length,4),l=t0("c_data",r[0].dataType,r[0].dims.length,4),d,p=(e,r,i)=>`select(${r}, ${e}, ${i})`;if(a){let e=(e,r,i="")=>{let a=`a_data[index_a${r}][component_a${r}]`,n=`b_data[index_b${r}][component_b${r}]`,d=`bool(c_data[index_c${r}] & (0xffu << (component_c${r} * 8)))`;return`
            let output_indices${r} = ${s.offsetToIndices(`global_idx * 4u + ${r}u`)};
            let offset_a${r} = ${o.broadcastedIndicesToOffset(`output_indices${r}`,s)};
            let offset_b${r} = ${u.broadcastedIndicesToOffset(`output_indices${r}`,s)};
            let offset_c${r} = ${l.broadcastedIndicesToOffset(`output_indices${r}`,s)};
            let index_a${r} = offset_a${r} / 4u;
            let index_b${r} = offset_b${r} / 4u;
            let index_c${r} = offset_c${r} / 4u;
            let component_a${r} = offset_a${r} % 4u;
            let component_b${r} = offset_b${r} % 4u;
            let component_c${r} = offset_c${r} % 4u;
            ${e}[${r}] = ${i}(${p(a,n,d)});
          `};d=9===n?`
            var data = vec4<u32>(0);
            ${e("data",0,"u32")}
            ${e("data",1,"u32")}
            ${e("data",2,"u32")}
            ${e("data",3,"u32")}
            output_data[global_idx] = dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(data));`:`
            ${e("output_data[global_idx]",0)}
            ${e("output_data[global_idx]",1)}
            ${e("output_data[global_idx]",2)}
            ${e("output_data[global_idx]",3)}
          `}else d=s.setByOffset("global_idx",p(o.getByOffset("global_idx"),u.getByOffset("global_idx"),l.getByOffset("global_idx")));return`
        ${e.registerUniform("vec_size","u32").declareVariables(l,o,u,s)}
        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
        ${d}
      }`},o2=e=>{let r=e[1].dims,i=e[2].dims,a=e[0].dims,n=e[1].dataType,s=!(tc.areEqual(r,i)&&tc.areEqual(i,a)),o=r,u=tc.size(r);if(s){let e=tp.calcShape(tp.calcShape(r,i,!1),a,!1);if(!e)throw Error("Can't perform where op on the given tensors");o=e,u=tc.size(o)}let l=Math.ceil(u/4);return{name:"Where",shaderCache:{inputDependencies:["rank","rank","rank"]},getShaderSource:r=>o1(r,e,o,s,n),getRunData:()=>({outputs:[{dims:o,dataType:n}],dispatchGroup:{x:Math.ceil(u/64/4)},programUniforms:[{type:12,data:l},...tj(a,r,i,o)]})}},o3=e=>{e.compute(o2(e.inputs))}}),lr=F(()=>{ug(),uy(),u_(),u$(),uv(),uw(),ux(),uO(),uB(),uM(),uD(),uN(),uP(),uU(),uL(),uq(),uW(),uV(),uG(),uH(),uF(),uQ(),uX(),uY(),uJ(),u0(),uj(),u1(),u2(),u3(),u4(),u6(),um(),u8(),uZ(),u5(),u7(),u9(),uK(),le(),uh(),ub(),lt(),o4=new Map([["Abs",[id]],["Acos",[ip]],["Acosh",[ic]],["Add",[i5]],["ArgMax",[r0,r1]],["ArgMin",[rJ,r1]],["Asin",[ih]],["Asinh",[im]],["Atan",[ig]],["Atanh",[iy]],["Attention",[r9]],["AveragePool",[s6,s4]],["BatchNormalization",[ii]],["BiasAdd",[io]],["BiasSplitGelu",[i3]],["Cast",[i$,i_]],["Ceil",[iw]],["Clip",[iv]],["Concat",[al,ad]],["Conv",[aK,aG]],["ConvTranspose",[a4,a0]],["Cos",[ix]],["Cosh",[ik]],["CumSum",[a8,a5]],["DepthToSpace",[nt,nr]],["DequantizeLinear",[os,oo]],["DFT",[ng,ny]],["Div",[i7]],["Einsum",[nT,nI]],["Elu",[iT,iS]],["Equal",[i9]],["Erf",[iE]],["Exp",[iz]],["Expand",[nO]],["FastGelu",[nB]],["Floor",[iC]],["FusedConv",[aK,aG]],["Gather",[nP,nN]],["GatherElements",[nZ,nK]],["GatherBlockQuantized",[nG,nH]],["GatherND",[nL,nq]],["Gelu",[iA]],["Gemm",[nJ,nY]],["GlobalAveragePool",[s7,s5]],["GlobalMaxPool",[oi,or]],["Greater",[ai]],["GreaterOrEqual",[an]],["GridSample",[sr,si]],["GroupQueryAttention",[sS]],["HardSigmoid",[iU,iP]],["HardSwish",[iL]],["InstanceNormalization",[sz]],["LayerNormalization",[sO]],["LeakyRelu",[iO,iS]],["Less",[aa]],["LessOrEqual",[as]],["Log",[iX]],["MatMul",[sB]],["MatMulNBits",[sP,sU]],["MaxPool",[oe,ot]],["Mul",[ae]],["MultiHeadAttention",[sd,ss]],["Neg",[iB]],["Not",[iR]],["Pad",[sK]],["Pow",[at]],["QuickGelu",[i0,iS]],["Range",[od]],["Reciprocal",[iM]],["ReduceMin",[rj]],["ReduceMean",[rW]],["ReduceMax",[rF]],["ReduceSum",[rZ]],["ReduceProd",[rK]],["ReduceL1",[rV]],["ReduceL2",[rG]],["ReduceLogSum",[rX]],["ReduceLogSumExp",[rH]],["ReduceSumSquare",[rQ]],["Relu",[iD]],["Resize",[oR,oB]],["RotaryEmbedding",[sb]],["ScatterND",[of,oh]],["Sigmoid",[iN]],["Sin",[iq]],["Sinh",[iW]],["Slice",[oG,oH]],["SkipLayerNormalization",[oN]],["Split",[sg,sy]],["Sqrt",[iV]],["Softmax",[oK,oZ]],["Sub",[ar]],["Tan",[iG]],["Tanh",[iF]],["ThresholdedRelu",[iQ,iS]],["Tile",[o0]],["Transpose",[ri,ra]],["Where",[o3]]])}),li=F(()=>{eg(),ua(),uc(),o6=class{constructor(e){this.backend=e,this.repo=new Map,this.attributesBound=!1}getArtifact(e){return this.repo.get(e)}setArtifact(e,r){this.repo.set(e,r)}run(e,r,i,a,n){y(e.programInfo.name);let s=this.backend.device,o=this.backend.getComputePassEncoder();this.backend.writeTimestamp(2*this.backend.pendingDispatchNumber);let u=[];for(let e of r)u.push({binding:u.length,resource:{buffer:e.buffer}});for(let e of i)u.push({binding:u.length,resource:{buffer:e.buffer}});n&&u.push({binding:u.length,resource:n});let l=s.createBindGroup({layout:e.computePipeline.getBindGroupLayout(0),entries:u,label:e.programInfo.name});if("capturing"===this.backend.sessionStatus){let r={kernelId:this.backend.currentKernelId,computePipeline:e.computePipeline,bindGroup:l,dispatchGroup:a};this.backend.capturedCommandList.get(this.backend.currentSessionId).push(r)}o.setPipeline(e.computePipeline),o.setBindGroup(0,l),o.dispatchWorkgroups(...a),this.backend.writeTimestamp(2*this.backend.pendingDispatchNumber+1),this.backend.pendingDispatchNumber++,(this.backend.pendingDispatchNumber>=this.backend.maxDispatchNumber||"at-passes"===this.backend.queryType)&&this.backend.endComputePass(),this.backend.pendingDispatchNumber>=this.backend.maxDispatchNumber&&this.backend.flush(),_(e.programInfo.name)}dispose(){}build(e,r){y(e.name);let i=this.backend.device,a=[];[{feature:"shader-f16",extension:"f16"},{feature:"subgroups",extension:"subgroups"}].forEach(e=>{i.features.has(e.feature)&&a.push(`enable ${e.extension};`)});let n=t6(r,this.backend.device.limits),s=e.getShaderSource(n),o=`${a.join(`
`)}
${n.additionalImplementations}
${s}`,u=i.createShaderModule({code:o,label:e.name});tl("verbose",()=>`[WebGPU] ${e.name} shader code: ${o}`);let l=i.createComputePipeline({compute:{module:u,entryPoint:"main"},layout:"auto",label:e.name});return _(e.name),{programInfo:e,computePipeline:l,uniformVariablesInfo:n.variablesInfo}}normalizeDispatchGroupSize(e){let r="number"==typeof e?e:e.x,i="number"==typeof e?1:e.y||1,a="number"==typeof e?1:e.z||1,n=this.backend.device.limits.maxComputeWorkgroupsPerDimension;if(r<=n&&i<=n&&a<=n)return[r,i,a];let s=r*i*a,o=Math.ceil(Math.sqrt(s));if(!(o>n))return[o,o,1];if((o=Math.ceil(Math.cbrt(s)))>n)throw Error("Total dispatch size exceeds WebGPU maximum.");return[o,o,o]}}}),la={};j(la,{WebGpuBackend:()=>lu});var ln,ls,lo,lu,ll=F(()=>{eg(),ur(),ua(),us(),ud(),lr(),li(),ln=(e,r)=>{if(r.length!==e.length)throw Error(`inputDependencies length ${r.length} is not equal to inputTensors length ${e.length}.`);let i=[];for(let a=0;a<e.length;++a){let n=e[a].dataType;switch(r[a]){case"none":i.push("");break;case"type":i.push(`${n}`);break;case"rank":{let r=e[a].dims.length;i.push(`${n};${r}`);break}case"dims":{let r=e[a].dims.join(",");i.push(`${n};${r}`);break}default:throw Error(`unsupported input dependency: ${r[a]}`)}}return i.join("|")},ls=(e,r,i)=>{let a=e.name;return e.shaderCache?.hint&&(a+="["+e.shaderCache.hint+"]"),a+=":"+i+`:${ln(r,e.shaderCache?.inputDependencies??Array(r.length).fill("dims"))}`},lo=class{constructor(e){e&&(this.architecture=e.architecture,this.vendor=e.vendor)}isArchitecture(e){return this.architecture===e}isVendor(e){return this.vendor===e}},lu=class{constructor(){this.currentSessionId=null,this.currentKernelId=null,this.commandEncoder=null,this.computePassEncoder=null,this.maxDispatchNumber=16,this.pendingDispatchNumber=0,this.pendingKernels=[],this.pendingQueries=new Map,this.sessionStatus="default",this.capturedCommandList=new Map,this.capturedPendingKernels=new Map,this.sessionExternalDataMapping=new Map}get currentKernelCustomData(){if(null===this.currentKernelId)throw Error("currentKernelCustomData(): currentKernelId is null. (should not happen)");let e=this.kernelCustomData.get(this.currentKernelId);return e||(e={},this.kernelCustomData.set(this.currentKernelId,e)),e}async initialize(e,r){this.env=e;let i=[],a={requiredLimits:{maxComputeWorkgroupStorageSize:r.limits.maxComputeWorkgroupStorageSize,maxComputeWorkgroupsPerDimension:r.limits.maxComputeWorkgroupsPerDimension,maxStorageBufferBindingSize:r.limits.maxStorageBufferBindingSize,maxBufferSize:r.limits.maxBufferSize,maxComputeInvocationsPerWorkgroup:r.limits.maxComputeInvocationsPerWorkgroup,maxComputeWorkgroupSizeX:r.limits.maxComputeWorkgroupSizeX,maxComputeWorkgroupSizeY:r.limits.maxComputeWorkgroupSizeY,maxComputeWorkgroupSizeZ:r.limits.maxComputeWorkgroupSizeZ},requiredFeatures:i},n=e=>r.features.has(e)&&i.push(e)&&!0;n("chromium-experimental-timestamp-query-inside-passes")||n("timestamp-query"),n("shader-f16"),n("subgroups"),this.device=await r.requestDevice(a);let s=r.info??("function"==typeof r.requestAdapterInfo?await r.requestAdapterInfo():void 0);this.adapterInfo=new lo(s),this.gpuDataManager=tL(this),this.programManager=new o6(this),this.kernels=new Map,this.kernelPersistentData=new Map,this.kernelCustomData=new Map,to(e.logLevel,!!e.debug),this.device.onuncapturederror=e=>{e.error instanceof GPUValidationError&&console.error(`An uncaught WebGPU validation error was raised: ${e.error.message}`)},Object.defineProperty(this.env.webgpu,"device",{value:this.device,writable:!1,enumerable:!0,configurable:!0}),Object.defineProperty(this.env.webgpu,"adapter",{value:r,writable:!1,enumerable:!0,configurable:!1}),this.setQueryType()}dispose(){"u">typeof this.querySet&&this.querySet.destroy(),this.gpuDataManager.dispose(),this.device&&this.env?.webgpu&&this.device.lost.then(()=>{delete this.env.webgpu.device})}getCommandEncoder(){return this.commandEncoder||(this.commandEncoder=this.device.createCommandEncoder()),this.commandEncoder}getComputePassEncoder(){if(!this.computePassEncoder){let e=this.getCommandEncoder(),r={};"at-passes"===this.queryType&&(r.timestampWrites={querySet:this.querySet,beginningOfPassWriteIndex:2*this.pendingDispatchNumber,endOfPassWriteIndex:2*this.pendingDispatchNumber+1}),this.computePassEncoder=e.beginComputePass(r)}return this.computePassEncoder}endComputePass(){this.computePassEncoder&&(this.computePassEncoder.end(),this.computePassEncoder=null)}flush(){let e;this.commandEncoder&&(y(),this.endComputePass(),"none"!==this.queryType&&(this.commandEncoder.resolveQuerySet(this.querySet,0,2*this.pendingDispatchNumber,this.queryResolveBuffer,0),e=this.device.createBuffer({size:16*this.pendingDispatchNumber,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),this.pendingQueries.set(e,this.pendingKernels),this.pendingKernels=[],this.commandEncoder.copyBufferToBuffer(this.queryResolveBuffer,0,e,0,16*this.pendingDispatchNumber)),this.device.queue.submit([this.commandEncoder.finish()]),this.gpuDataManager.refreshPendingBuffers(),this.commandEncoder=null,this.pendingDispatchNumber=0,"none"!==this.queryType&&e.mapAsync(GPUMapMode.READ).then(()=>{let r=new BigUint64Array(e.getMappedRange()),i=this.pendingQueries.get(e);for(let e=0;e<r.length/2;e++){let a=i[e],n=a.kernelId,s=this.kernels.get(n),o=s.kernelType,u=s.kernelName,l=a.programName,d=a.inputTensorViews,p=a.outputTensorViews,c=r[2*e],h=r[2*e+1];typeof this.queryTimeBase>"u"&&(this.queryTimeBase=c);let f=Number(c-this.queryTimeBase),g=Number(h-this.queryTimeBase);if(!Number.isSafeInteger(f)||!Number.isSafeInteger(g))throw RangeError("incorrect timestamp range");if(this.env.webgpu.profiling?.ondata)this.env.webgpu.profiling.ondata({version:1,inputsMetadata:d.map(e=>({dims:e.dims,dataType:e6(e.dataType)})),outputsMetadata:p.map(e=>({dims:e.dims,dataType:e6(e.dataType)})),kernelId:n,kernelType:o,kernelName:u,programName:l,startTime:f,endTime:g});else{let e="";d.forEach((r,i)=>{e+=`input[${i}]: [${r.dims}] | ${e6(r.dataType)}, `});let r="";p.forEach((e,i)=>{r+=`output[${i}]: [${e.dims}] | ${e6(e.dataType)}, `}),console.log(`[profiling] kernel "${n}|${o}|${u}|${l}" ${e}${r}start time: ${f} ns, execution time: ${g-f} ns`)}m("GPU",`${l}::${c}::${h}`)}e.unmap(),this.pendingQueries.delete(e)}),_())}run(e,r,i,a,n,s){let o;y(e.name);let u=[];for(let e=0;e<r.length;++e){let i=r[e].data;if(0===i)continue;let a=this.gpuDataManager.get(i);if(!a)throw Error(`no GPU data for input: ${i}`);u.push(a)}let{outputs:l,dispatchGroup:d,programUniforms:p}=e.getRunData(r),c=0===i.length?l.map((e,r)=>r):i;if(c.length!==l.length)throw Error(`Output size ${c.length} must be equal to ${l.length}.`);let h=[],f=[];for(let e=0;e<l.length;++e){if(!Number.isInteger(c[e])||c[e]<-3||c[e]>=s)throw Error(`Invalid output index: ${c[e]}`);if(-3===c[e])continue;let r=-1===c[e],i=-2===c[e],o=r||i?n(l[e].dataType,l[e].dims):a(c[e],l[e].dataType,l[e].dims);if(h.push(o),0===o.data)continue;let u=this.gpuDataManager.get(o.data);if(!u)throw Error(`no GPU data for output: ${o.data}`);if(r&&this.temporaryData.push(u),i){let e=this.kernelPersistentData.get(this.currentKernelId);e||(e=[],this.kernelPersistentData.set(this.currentKernelId,e)),e.push(u)}f.push(u)}if(u.length!==r.length||f.length!==h.length){if(0===f.length)return _(e.name),h;throw Error(`Program ${e.name} has zero-sized tensor(s) in inputs or outputs. This is not supported now.`)}if(p){let e=0,r=[];p.forEach(i=>{let a="number"==typeof i.data?[i.data]:i.data;if(0===a.length)return;let n=10===i.type?2:4,s,o;10===i.type?(o=a.length>4?16:a.length>2?8:a.length*n,s=a.length>4?16:n*a.length):(o=a.length<=2?a.length*n:16,s=16),e=Math.ceil(e/o)*o,r.push(e);let u=10===i.type?8:4;e+=a.length>4?Math.ceil(a.length/u)*s:a.length*n});let i=new ArrayBuffer(e=16*Math.ceil(e/16));p.forEach((e,a)=>{let n=r[a],s="number"==typeof e.data?[e.data]:e.data;if(6===e.type)new Int32Array(i,n,s.length).set(s);else if(12===e.type)new Uint32Array(i,n,s.length).set(s);else if(10===e.type)new Uint16Array(i,n,s.length).set(s);else if(1===e.type)new Float32Array(i,n,s.length).set(s);else throw Error(`Unsupported uniform type: ${e6(e.type)}`)});let a=this.gpuDataManager.create(e,GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM);this.device.queue.writeBuffer(a.buffer,0,i,0,e),this.gpuDataManager.release(a.id),o={offset:0,size:e,buffer:a.buffer}}let m=this.programManager.normalizeDispatchGroupSize(d),g=ls(e,r,1===m[1]&&1===m[2]),$=this.programManager.getArtifact(g);if($||($=this.programManager.build(e,m),this.programManager.setArtifact(g,$),tl("info",()=>`[artifact] key: ${g}, programName: ${e.name}`)),p&&$.uniformVariablesInfo){if(p.length!==$.uniformVariablesInfo.length)throw Error(`Uniform variables count mismatch: expect ${$.uniformVariablesInfo.length}, got ${p.length} in program "${$.programInfo.name}".`);for(let e=0;e<p.length;e++){let r=p[e],i=r.type,a="number"==typeof r.data?1:r.data.length,[n,s]=$.uniformVariablesInfo[e];if(i!==n||a!==s)throw Error(`Uniform variable ${e} mismatch: expect type ${n} with size ${s}, got type ${i} with size ${a} in program "${$.programInfo.name}".`)}}if(tl("info",()=>`[ProgramManager] run "${e.name}" (key=${g}) with ${m[0]}x${m[1]}x${m[2]}`),"none"!==this.queryType||"capturing"===this.sessionStatus){let e={kernelId:this.currentKernelId,programName:$.programInfo.name,inputTensorViews:r,outputTensorViews:h};this.pendingKernels.push(e),"capturing"===this.sessionStatus&&this.capturedPendingKernels.get(this.currentSessionId).push(e)}return this.programManager.run($,u,f,m,o),_(e.name),h}upload(e,r){this.gpuDataManager.upload(e,r)}memcpy(e,r){this.gpuDataManager.memcpy(e,r)}async download(e,r){await this.gpuDataManager.download(e,r)}alloc(e){return this.gpuDataManager.create(e).id}free(e){return this.gpuDataManager.release(e)}createKernel(e,r,i,a){let n=o4.get(e);if(!n)throw Error(`kernel not implemented: ${e}`);let s={kernelType:e,kernelName:a,kernelEntry:n[0],attributes:[n[1],i]};this.kernels.set(r,s)}releaseKernel(e){let r=this.kernelPersistentData.get(e);if(r){for(let e of r)this.gpuDataManager.release(e.id);this.kernelPersistentData.delete(e)}this.kernelCustomData.delete(e),this.kernels.delete(e)}computeKernel(e,r,i){let a=this.kernels.get(e);if(!a)throw Error(`kernel not created: ${e}`);let n=a.kernelType,s=a.kernelName,o=a.kernelEntry,u=a.attributes;if(null!==this.currentKernelId)throw Error(`kernel "[${n}] ${s}" is not allowed to be called recursively`);this.currentKernelId=e,u[0]&&(u[1]=u[0](u[1]),u[0]=void 0),tl("info",()=>`[WebGPU] Start to run kernel "[${n}] ${s}"...`);let l=this.env.debug;this.temporaryData=[];try{return l&&this.device.pushErrorScope("validation"),o(r,u[1]),0}catch(e){return i.push(Promise.resolve(`[WebGPU] Kernel "[${n}] ${s}" failed. ${e}`)),1}finally{for(let e of(l&&i.push(this.device.popErrorScope().then(e=>e?`GPU validation error for kernel "[${n}] ${s}": ${e.message}`:null)),this.temporaryData))this.gpuDataManager.release(e.id);this.temporaryData=[],this.currentKernelId=null}}registerBuffer(e,r,i,a){let n=this.sessionExternalDataMapping.get(e);n||(n=new Map,this.sessionExternalDataMapping.set(e,n));let s=n.get(r),o=this.gpuDataManager.registerExternalBuffer(i,a,s);return n.set(r,[o,i]),o}unregisterBuffers(e){let r=this.sessionExternalDataMapping.get(e);r&&(r.forEach(e=>this.gpuDataManager.unregisterExternalBuffer(e[0])),this.sessionExternalDataMapping.delete(e))}getBuffer(e){let r=this.gpuDataManager.get(e);if(!r)throw Error(`no GPU data for buffer: ${e}`);return r.buffer}createDownloader(e,r,i){return async()=>{let a=await tP(this,e,r);return ty(a.buffer,i)}}writeTimestamp(e){"inside-passes"===this.queryType&&this.computePassEncoder.writeTimestamp(this.querySet,e)}setQueryType(){this.queryType="none",(this.env.webgpu.profiling?.mode==="default"||(typeof this.env.trace>"u"?this.env.wasm.trace:this.env.trace))&&(this.device.features.has("chromium-experimental-timestamp-query-inside-passes")?this.queryType="inside-passes":this.device.features.has("timestamp-query")&&(this.queryType="at-passes"),"none"!==this.queryType&&typeof this.querySet>"u"&&(this.querySet=this.device.createQuerySet({type:"timestamp",count:2*this.maxDispatchNumber}),this.queryResolveBuffer=this.device.createBuffer({size:16*this.maxDispatchNumber,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.QUERY_RESOLVE})))}captureBegin(){tl("info","captureBegin"),this.capturedCommandList.get(this.currentSessionId)||this.capturedCommandList.set(this.currentSessionId,[]),this.capturedPendingKernels.get(this.currentSessionId)||this.capturedPendingKernels.set(this.currentSessionId,[]),this.flush(),this.sessionStatus="capturing"}captureEnd(){tl("info","captureEnd"),this.flush(),this.sessionStatus="default"}replay(){tl("info","replay"),this.sessionStatus="replaying";let e=this.capturedCommandList.get(this.currentSessionId),r=this.capturedPendingKernels.get(this.currentSessionId),i=e.length;this.pendingKernels=[];for(let a=0;a<i;a++){let i=this.getComputePassEncoder(),n=e[a];this.writeTimestamp(2*this.pendingDispatchNumber),i.setPipeline(n.computePipeline),i.setBindGroup(0,n.bindGroup),i.dispatchWorkgroups(...n.dispatchGroup),this.writeTimestamp(2*this.pendingDispatchNumber+1),this.pendingDispatchNumber++,"none"!==this.queryType&&this.pendingKernels.push(r[a]),(this.pendingDispatchNumber>=this.maxDispatchNumber||"at-passes"===this.queryType)&&this.endComputePass(),this.pendingDispatchNumber>=this.maxDispatchNumber&&this.flush()}this.flush(),this.sessionStatus="default"}onCreateSession(){this.gpuDataManager.onCreateSession()}onReleaseSession(e){this.unregisterBuffers(e),this.capturedCommandList.has(e)&&this.capturedCommandList.delete(e),this.capturedPendingKernels.has(e)&&this.capturedPendingKernels.delete(e),this.gpuDataManager.onReleaseSession(e)}onRunStart(e){this.currentSessionId=e,this.setQueryType()}}}),ld={};j(ld,{init:()=>lh});var lp,lc,lh,lf,lm,lg,ly,l_,l$,lb,lv,lw,lx,lk,lS,lT,lI,lE,lz,lC,lA,lO,lR,lB,lM,lD,lN,lP,lU,lL,lq,lW,lV,lG,lH,lF,lj,lK,lZ,lQ,lX,lY,lJ,l0,l1,l2,l3=F(()=>{ur(),ua(),un(),uu(),lp=class e{constructor(e,r,i,a){this.module=e,this.dataType=r,this.data=i,this.dims=a}getFloat32Array(){if(1!==this.dataType)throw Error("Invalid data type");let e=tc.size(this.dims);return 0===e?new Float32Array:new Float32Array(this.module.HEAP8.buffer,this.data,e)}getBigInt64Array(){if(7!==this.dataType)throw Error("Invalid data type");let e=tc.size(this.dims);return 0===e?new BigInt64Array:new BigInt64Array(this.module.HEAP8.buffer,this.data,e)}getInt32Array(){if(6!==this.dataType)throw Error("Invalid data type");let e=tc.size(this.dims);return 0===e?new Int32Array:new Int32Array(this.module.HEAP8.buffer,this.data,e)}getUint16Array(){if(10!==this.dataType&&4!==this.dataType)throw Error("Invalid data type");let e=tc.size(this.dims);return 0===e?new Uint16Array:new Uint16Array(this.module.HEAP8.buffer,this.data,e)}reshape(r){if(tc.size(r)!==tc.size(this.dims))throw Error("Invalid new shape");return new e(this.module,this.dataType,this.data,r)}},lc=class{constructor(e,r,i){this.module=e,this.backend=r,this.customDataOffset=0,this.customDataSize=0,this.adapterInfo=r.adapterInfo,this.deviceLimits=r.device.limits;let a=e.PTR_SIZE,n=i/e.PTR_SIZE,s=4===a?"i32":"i64";this.opKernelContext=Number(e.getValue(a*n++,s));let o=Number(e.getValue(a*n++,s));this.outputCount=Number(e.getValue(a*n++,s)),this.customDataOffset=Number(e.getValue(a*n++,"*")),this.customDataSize=Number(e.getValue(a*n++,s));let u=[];for(let r=0;r<o;r++){let r=Number(e.getValue(a*n++,s)),i=Number(e.getValue(a*n++,"*")),o=Number(e.getValue(a*n++,s)),l=[];for(let r=0;r<o;r++)l.push(Number(e.getValue(a*n++,s)));u.push(new lp(e,r,i,l))}this.inputs=u}get kernelCustomData(){return this.backend.currentKernelCustomData}get customDataBuffer(){return this.module.HEAPU8.subarray(this.customDataOffset,this.customDataOffset+this.customDataSize)}compute(e,r){let i=r?.inputs?.map(e=>"number"==typeof e?this.inputs[e]:e)??this.inputs,a=r?.outputs??[];return this.backend.run(e,i,a,(e,r,i)=>new lp(this.module,r,this.output(e,i),i),(e,r)=>{let i=e8(e,r);if(!i)throw Error(`Unsupported data type: ${e}`);let a=i>0?this.backend.gpuDataManager.create(i).id:0;return new lp(this.module,e,a,r)},this.outputCount)}output(e,r){let i=this.module.stackSave();try{let i=this.module.PTR_SIZE,a=4===i?"i32":"i64",n=this.module.stackAlloc((1+r.length)*i);this.module.setValue(n,r.length,a);for(let e=0;e<r.length;e++)this.module.setValue(n+i*(e+1),r[e],a);return this.module._JsepOutput(this.opKernelContext,e,n)}catch(i){throw Error(`Failed to generate kernel's output[${e}] with dims [${r}]. If you are running with pre-allocated output, please make sure the output type/dims are correct. Error: ${i}`)}finally{this.module.stackRestore(i)}}},lh=async(e,r,i,a)=>{let n=r.jsepInit;if(!n)throw Error("Failed to initialize JSEP. The WebAssembly module is not built with JSEP support.");if("webgpu"===e){let e=new(ll(),Z(la)).WebGpuBackend;await e.initialize(i,a),n("webgpu",[e,r=>e.alloc(Number(r)),r=>e.free(r),(i,a,n,s=!1)=>{if(s)tl("verbose",()=>`[WebGPU] jsepCopyGpuToGpu: src=${Number(i)}, dst=${Number(a)}, size=${Number(n)}`),e.memcpy(Number(i),Number(a));else{tl("verbose",()=>`[WebGPU] jsepCopyCpuToGpu: dataOffset=${Number(i)}, gpuDataId=${Number(a)}, size=${Number(n)}`);let s=r.HEAPU8.subarray(Number(i>>>0),Number(i>>>0)+Number(n));e.upload(Number(a),s)}},async(i,a,n)=>{tl("verbose",()=>`[WebGPU] jsepCopyGpuToCpu: gpuDataId=${i}, dataOffset=${a}, size=${n}`),await e.download(Number(i),()=>r.HEAPU8.subarray(Number(a)>>>0,Number(a+n)>>>0))},(i,a,n)=>e.createKernel(i,Number(a),n,r.UTF8ToString(r._JsepGetNodeName(Number(a)))),r=>e.releaseKernel(r),(i,a,n,s)=>{tl("verbose",()=>`[WebGPU] jsepRun: sessionHandle=${n}, kernel=${i}, contextDataOffset=${a}`);let o=new lc(r,e,Number(a));return e.computeKernel(Number(i),o,s)},()=>e.captureBegin(),()=>e.captureEnd(),()=>e.replay()])}else{let e=new tA(i);n("webnn",[e,()=>e.reserveTensorId(),r=>e.releaseTensorId(r),async(r,i,a,n,s)=>e.ensureTensor(r,i,a,n,s),(r,i)=>{e.uploadTensor(r,i)},async(r,i)=>e.downloadTensor(r,i),(r,i)=>e.registerMLContext(r,i),!!i.trace])}}}),l4=F(()=>{eg(),ue(),ut(),ur(),o7(),o9(),ui(),lf=(e,r)=>{0!==ej()._OrtInit(e,r)&&eQ("Can't initialize onnxruntime.")},lm=async e=>{lf(e.wasm.numThreads,e7(e.logLevel))},lg=async(e,r)=>{ej().asyncInit?.();let i=e.webgpu.adapter;if("webgpu"===r){if(typeof navigator>"u"||!navigator.gpu)throw Error("WebGPU is not supported in current environment");if(i){if("object"!=typeof i.limits||"object"!=typeof i.features||"function"!=typeof i.requestDevice)throw Error("Invalid GPU adapter set in `env.webgpu.adapter`. It must be a GPUAdapter object.")}else{let r=e.webgpu.powerPreference;if(void 0!==r&&"low-power"!==r&&"high-performance"!==r)throw Error(`Invalid powerPreference setting: "${r}"`);let a=e.webgpu.forceFallbackAdapter;if(void 0!==a&&"boolean"!=typeof a)throw Error(`Invalid forceFallbackAdapter setting: "${a}"`);if(!(i=await navigator.gpu.requestAdapter({powerPreference:r,forceFallbackAdapter:a})))throw Error('Failed to get GPU adapter. You may need to enable flag "--enable-unsafe-webgpu" if you are using Chrome.')}}if("webnn"===r&&(typeof navigator>"u"||!navigator.ml))throw Error("WebNN is not supported in current environment");{let a=(l3(),Z(ld)).init;"webgpu"===r&&await a("webgpu",ej(),e,i),"webnn"===r&&await a("webnn",ej(),e)}},ly=new Map,l_=e=>{let r=ej(),i=r.stackSave();try{let i=r.PTR_SIZE,a=r.stackAlloc(2*i);0!==r._OrtGetInputOutputCount(e,a,a+i)&&eQ("Can't get session input/output count.");let n=4===i?"i32":"i64";return[Number(r.getValue(a,n)),Number(r.getValue(a+i,n))]}finally{r.stackRestore(i)}},l$=(e,r)=>{let i=ej(),a=i.stackSave(),n=0;try{let a=i.PTR_SIZE,s=i.stackAlloc(2*a);0!==i._OrtGetInputOutputMetadata(e,r,s,s+a)&&eQ("Can't get session input/output metadata.");let o=Number(i.getValue(s,"*"));n=Number(i.getValue(s+a,"*"));let u=i.HEAP32[n/4];if(0===u)return[o,0];let l=i.HEAPU32[n/4+1],d=[];for(let e=0;e<l;e++){let r=Number(i.getValue(n+8+e*a,"*"));d.push(0!==r?i.UTF8ToString(r):Number(i.getValue(n+8+(e+l)*a,"*")))}return[o,u,d]}finally{i.stackRestore(a),0!==n&&i._OrtFree(n)}},lb=e=>{let r=ej(),i=r._malloc(e.byteLength);if(0===i)throw Error(`Can't create a session. failed to allocate a buffer of size ${e.byteLength}.`);return r.HEAPU8.set(e,i),[i,e.byteLength]},lv=async(e,r)=>{let i,a,n=ej();Array.isArray(e)?[i,a]=e:e.buffer===n.HEAPU8.buffer?[i,a]=[e.byteOffset,e.byteLength]:[i,a]=lb(e);let s=0,o=0,u=0,l=[],d=[],p=[];try{if([o,l]=await e3(r),r?.externalData&&n.mountExternalData){let e=[];for(let i of r.externalData){let r="string"==typeof i?i:i.path,a="string"==typeof i?i:i.data;e.push(tr(a).then(e=>{n.mountExternalData(r,e)}))}await Promise.all(e)}for(let e of r?.executionProviders??[])if(("string"==typeof e?e:e.name)==="webnn"){if(n.shouldTransferToMLTensor=!1,"string"!=typeof e){let r=e?.context,i=e?.gpuDevice,a=e?.deviceType,s=e?.powerPreference;r?n.currentContext=r:i?n.currentContext=await n.webnnCreateMLContext(i):n.currentContext=await n.webnnCreateMLContext({deviceType:a,powerPreference:s})}else n.currentContext=await n.webnnCreateMLContext();break}s=await n._OrtCreateSession(i,a,o),n.webgpuOnCreateSession?.(s),0===s&&eQ("Can't create a session."),n.jsepOnCreateSession?.(),n.currentContext&&(n.webnnRegisterMLContext(s,n.currentContext),n.currentContext=void 0,n.shouldTransferToMLTensor=!0);let[e,c]=l_(s),h=!!r?.enableGraphCapture,f=[],m=[],g=[],y=[],_=[];for(let r=0;r<e;r++){let[e,i,a]=l$(s,r);0===e&&eQ("Can't get an input name."),d.push(e);let o=n.UTF8ToString(e);f.push(o),g.push(0===i?{name:o,isTensor:!1}:{name:o,isTensor:!0,type:e6(i),shape:a})}for(let i=0;i<c;i++){let[a,o,u]=l$(s,i+e);0===a&&eQ("Can't get an output name."),p.push(a);let l=n.UTF8ToString(a);m.push(l),y.push(0===o?{name:l,isTensor:!1}:{name:l,isTensor:!0,type:e6(o),shape:u});{if(h&&r?.preferredOutputLocation===void 0){_.push("gpu-buffer");continue}let e="string"==typeof r?.preferredOutputLocation?r.preferredOutputLocation:r?.preferredOutputLocation?.[l]??"cpu",i=n.webnnIsGraphOutput;if("cpu"===e&&i&&i(s,l)){_.push("ml-tensor-cpu-output");continue}if("cpu"!==e&&"cpu-pinned"!==e&&"gpu-buffer"!==e&&"ml-tensor"!==e)throw Error(`Not supported preferred output location: ${e}.`);if(h&&"gpu-buffer"!==e)throw Error(`Not supported preferred output location: ${e}. Only 'gpu-buffer' location is supported when enableGraphCapture is true.`);_.push(e)}}let $=null;return _.some(e=>"gpu-buffer"===e||"ml-tensor"===e||"ml-tensor-cpu-output"===e)&&(u=n._OrtCreateBinding(s),0===u&&eQ("Can't create IO binding."),$={handle:u,outputPreferredLocations:_,outputPreferredLocationsEncoded:_.map(e=>"ml-tensor-cpu-output"===e?"ml-tensor":e).map(e=>tt(e))}),ly.set(s,[s,d,p,$,h,!1]),[s,f,m,g,y]}catch(e){throw d.forEach(e=>n._OrtFree(e)),p.forEach(e=>n._OrtFree(e)),0!==u&&0!==n._OrtReleaseBinding(u)&&eQ("Can't release IO binding."),0!==s&&0!==n._OrtReleaseSession(s)&&eQ("Can't release session."),e}finally{n._free(i),0!==o&&0!==n._OrtReleaseSessionOptions(o)&&eQ("Can't release session options."),l.forEach(e=>n._free(e)),n.unmountExternalData?.()}},lw=e=>{let r=ej(),i=ly.get(e);if(!i)throw Error(`cannot release session. invalid session id: ${e}`);let[a,n,s,o,u]=i;o&&(u&&0!==r._OrtClearBoundOutputs(o.handle)&&eQ("Can't clear bound outputs."),0!==r._OrtReleaseBinding(o.handle)&&eQ("Can't release IO binding.")),r.jsepOnReleaseSession?.(e),r.webnnOnReleaseSession?.(e),r.webgpuOnReleaseSession?.(e),n.forEach(e=>r._OrtFree(e)),s.forEach(e=>r._OrtFree(e)),0!==r._OrtReleaseSession(a)&&eQ("Can't release session."),ly.delete(e)},lx=new Map,lk=1,lS=new Map,lT=e=>{let r=ej(),i=r._malloc(e.byteLength);if(0===i)throw Error(`Can't create a LoRA adapter. failed to allocate a buffer of size ${e.byteLength}.`);try{r.HEAPU8.set(e,i);let a=r._OrtCreateLoraAdapter(i,e.byteLength);0===a&&eQ("Can't create a LoRA adapter.");let n=lk++;return lx.set(n,a),n}finally{r._free(i)}},lI=e=>{let r=ej(),i=lx.get(e);if(void 0===i)throw Error(`cannot release LoRA adapter. invalid adapter id: ${e}`);if(lS.has(e))throw Error(`cannot release LoRA adapter. the adapter is used by a run in progress. adapter id: ${e}`);0!==r._OrtReleaseLoraAdapter(i)&&eQ("Can't release LoRA adapter."),lx.delete(e)},lE=async(e,r,i,a,n,s,o=!1)=>{if(!e){r.push(0);return}let u=ej(),l=u.PTR_SIZE,d=e[0],p=e[1],c=e[3],h=c,f,m;if("string"===d&&("gpu-buffer"===c||"ml-tensor"===c))throw Error("String tensor is not supported on GPU.");if(o&&"gpu-buffer"!==c)throw Error(`External buffer must be provided for input/output index ${s} when enableGraphCapture is true.`);if("gpu-buffer"===c){let r=e[2].gpuBuffer;m=e8(e4(d),p);{let e=u.jsepRegisterBuffer;if(!e)throw Error('Tensor location "gpu-buffer" is not supported without using WebGPU.');f=e(a,s,r,m)}}else if("ml-tensor"===c){let r=e[2].mlTensor;m=e8(e4(d),p);let i=u.webnnRegisterMLTensor;if(!i)throw Error('Tensor location "ml-tensor" is not supported without using WebNN.');f=i(a,r,e4(d),p)}else{let r=e[2];if(Array.isArray(r)){m=l*r.length,f=u._malloc(m),i.push(f);for(let e=0;e<r.length;e++){if("string"!=typeof r[e])throw TypeError(`tensor data at index ${e} is not a string`);u.setValue(f+e*l,eK(r[e],i),"*")}}else{let e=u.webnnIsGraphInput,s=u.webnnIsGraphOutput;if("string"!==d&&e&&s){let o=u.UTF8ToString(n);if(e(a,o)||s(a,o)){let e=e4(d);m=e8(e,p),h="ml-tensor";let i=u.webnnCreateTemporaryTensor,n=u.webnnUploadTensor;if(!i||!n)throw Error('Tensor location "ml-tensor" is not supported without using WebNN.');let s=await i(a,e,p);n(s,new Uint8Array(r.buffer,r.byteOffset,r.byteLength)),f=s}else m=r.byteLength,f=u._malloc(m),i.push(f),u.HEAPU8.set(new Uint8Array(r.buffer,r.byteOffset,m),f)}else m=r.byteLength,f=u._malloc(m),i.push(f),u.HEAPU8.set(new Uint8Array(r.buffer,r.byteOffset,m),f)}}let g=u.stackSave(),y=u.stackAlloc(4*p.length);try{p.forEach((e,r)=>u.setValue(y+r*l,e,4===l?"i32":"i64"));let e=u._OrtCreateTensor(e4(d),f,m,y,p.length,tt(h));0===e&&eQ(`Can't create tensor for input/output. session=${a}, index=${s}.`),r.push(e)}finally{u.stackRestore(g)}},lz=async(e,r,i,a,n,s,o=[])=>{let u=ej(),l=u.PTR_SIZE,d=ly.get(e);if(!d)throw Error(`cannot run inference. invalid session id: ${e}`);let p=d[0],c=d[1],h=d[2],f=d[3],m=d[4],g=d[5],y=[];if(o.length>0){if(f)throw Error("LoRA adapters are not supported for a session that uses IO binding, e.g. when an output is preferred to be on GPU, or when the WebNN execution provider produces an output.");for(let e of o){let r=lx.get(e);if(void 0===r)throw Error(`cannot run inference. invalid LoRA adapter id: ${e}`);y.push(r)}}let _=r.length,v=a.length,w=0,x=[],k=[],S=[],T=[],I=[],E=u.stackSave(),z=u.stackAlloc(_*l),C=u.stackAlloc(_*l),A=u.stackAlloc(v*l),O=u.stackAlloc(v*l);try{let d;for(let e of o)lS.set(e,(lS.get(e)??0)+1);[w,x]=eX(s,y),$("wasm prepareInputOutputTensor");for(let a=0;a<_;a++)await lE(i[a],k,T,e,c[r[a]],r[a],m);for(let r=0;r<v;r++)await lE(n[r],S,T,e,h[a[r]],_+a[r],m);b("wasm prepareInputOutputTensor");for(let e=0;e<_;e++)u.setValue(z+e*l,k[e],"*"),u.setValue(C+e*l,c[r[e]],"*");for(let e=0;e<v;e++)u.setValue(A+e*l,S[e],"*"),u.setValue(O+e*l,h[a[e]],"*");if(f&&!g){let{handle:i,outputPreferredLocations:s,outputPreferredLocationsEncoded:o}=f;if(c.length!==_)throw Error(`input count from feeds (${_}) is expected to be always equal to model's input count (${c.length}).`);$("wasm bindInputsOutputs");for(let a=0;a<_;a++){let n=r[a];await u._OrtBindInput(i,c[n],k[a])!==0&&eQ(`Can't bind input[${a}] for session=${e}.`)}for(let r=0;r<v;r++){let l=a[r];n[r]?.[3]?(I.push(S[r]),0!==u._OrtBindOutput(i,h[l],S[r],0)&&eQ(`Can't bind pre-allocated output[${r}] for session=${e}.`)):0!==u._OrtBindOutput(i,h[l],0,o[l])&&eQ(`Can't bind output[${r}] to ${s[r]} for session=${e}.`)}b("wasm bindInputsOutputs"),ly.set(e,[p,c,h,f,m,!0])}u.jsepOnRunStart?.(p),u.webnnOnRunStart?.(p),d=f?await u._OrtRunWithBinding(p,f.handle,v,A,w):await u._OrtRun(p,C,z,_,O,v,A,w),0!==d&&eQ("failed to call OrtRun().");let E=[],R=[];$("wasm ProcessOutputTensor");for(let r=0;r<v;r++){let i=Number(u.getValue(A+r*l,"*"));if(i===S[r]||I.includes(S[r])){E.push(n[r]),i!==S[r]&&0!==u._OrtReleaseTensor(i)&&eQ("Can't release tensor.");continue}let s=u.stackSave(),o=u.stackAlloc(4*l),d=!1,p,c=0;try{0!==u._OrtGetTensorData(i,o,o+l,o+2*l,o+3*l)&&eQ(`Can't access output tensor data on index ${r}.`);let n=4===l?"i32":"i64",s=Number(u.getValue(o,n));c=u.getValue(o+l,"*");let h=u.getValue(o+2*l,"*"),m=Number(u.getValue(o+3*l,n)),g=[];for(let e=0;e<m;e++)g.push(Number(u.getValue(h+e*l,n)));0!==u._OrtFree(h)&&eQ("Can't free memory for tensor dims.");let y=g.reduce((e,r)=>e*r,1);p=e6(s);let _=f?.outputPreferredLocations[a[r]];if("string"===p){if("gpu-buffer"===_||"ml-tensor"===_)throw Error("String tensor is not supported on GPU.");let e=[];for(let r=0;r<y;r++){let i=u.getValue(c+r*l,"*"),a=u.getValue(c+(r+1)*l,"*"),n=r===y-1?void 0:a-i;e.push(u.UTF8ToString(i,n))}E.push([p,g,e,"cpu"])}else if("gpu-buffer"===_&&y>0){let e=u.jsepGetBuffer;if(!e)throw Error('preferredLocation "gpu-buffer" is not supported without using WebGPU.');let r=e(c),a=e8(s,y);if(void 0===a||!e9(p))throw Error(`Unsupported data type: ${p}`);d=!0,E.push([p,g,{gpuBuffer:r,download:u.jsepCreateDownloader(r,a,p),dispose:()=>{0!==u._OrtReleaseTensor(i)&&eQ("Can't release tensor.")}},"gpu-buffer"])}else if("ml-tensor"===_&&y>0){let r=u.webnnEnsureTensor,a=u.webnnIsGraphInputOutputTypeSupported;if(!r||!a)throw Error('preferredLocation "ml-tensor" is not supported without using WebNN.');if(void 0===e8(s,y)||!te(p))throw Error(`Unsupported data type: ${p}`);if(!a(e,p,!1))throw Error(`preferredLocation "ml-tensor" for ${p} output is not supported by current WebNN Context.`);let n=await r(e,c,s,g,!1);d=!0,E.push([p,g,{mlTensor:n,download:u.webnnCreateMLTensorDownloader(c,p),dispose:()=>{u.webnnReleaseTensorId(c),u._OrtReleaseTensor(i)}},"ml-tensor"])}else if("ml-tensor-cpu-output"===_&&y>0){let e=u.webnnCreateMLTensorDownloader(c,p)(),r=E.length;d=!0,R.push((async()=>{let a=[r,await e];return u.webnnReleaseTensorId(c),u._OrtReleaseTensor(i),a})()),E.push([p,g,[],"cpu"])}else{let e=new(e5(p))(y);new Uint8Array(e.buffer,e.byteOffset,e.byteLength).set(u.HEAPU8.subarray(c,c+e.byteLength)),E.push([p,g,e,"cpu"])}}finally{u.stackRestore(s),"string"===p&&c&&u._free(c),d||u._OrtReleaseTensor(i)}}for(let[r,i]of(f&&!m&&(0!==u._OrtClearBoundOutputs(f.handle)&&eQ("Can't clear bound outputs."),ly.set(e,[p,c,h,f,m,!1])),await Promise.all(R)))E[r][2]=i;return b("wasm ProcessOutputTensor"),E}finally{for(let e of(u.webnnOnRunEnd?.(p),u.stackRestore(E),k.forEach(e=>u._OrtReleaseTensor(e)),S.forEach(e=>u._OrtReleaseTensor(e)),T.forEach(e=>u._free(e)),0!==w&&u._OrtReleaseRunOptions(w),x.forEach(e=>u._free(e)),o)){let r=lS.get(e)-1;0===r?lS.delete(e):lS.set(e,r)}}},lC=e=>{let r=ej(),i=ly.get(e);if(!i)throw Error("invalid session id");let a=i[0],n=r._OrtEndProfiling(a);0===n&&eQ("Can't get an profile file name."),r._OrtFree(n)},lA=e=>{let r=[];for(let i of e){let e=i[2];!Array.isArray(e)&&"buffer"in e&&r.push(e.buffer)}return r}}),l6=F(()=>{eg(),l4(),o7(),o5(),ui(),lO=()=>!!f.wasm.proxy&&"u">typeof document,lB=!1,lM=!1,lD=!1,lU=new Map,lL=(e,r)=>{let i=lU.get(e);i?i.push(r):lU.set(e,[r])},lq=()=>{if(lB||!lM||lD||!lR)throw Error("worker not ready")},lW=e=>{switch(e.data.type){case"init-wasm":lB=!1,e.data.err?(lD=!0,lP[1](e.data.err)):(lM=!0,lP[0]()),lN&&(URL.revokeObjectURL(lN),lN=void 0);break;case"init-ep":case"copy-from":case"create":case"release":case"run":case"end-profiling":{let r=lU.get(e.data.type);e.data.err?r.shift()[1](e.data.err):r.shift()[0](e.data.out)}}},lV=async()=>{if(!lM){if(lB)throw Error("multiple calls to 'initWasm()' detected.");if(lD)throw Error("previous call to 'initWasm()' failed.");if(lB=!0,lO())return new Promise((e,r)=>{lR?.terminate(),eD().then(([a,n])=>{try{(lR=n).onerror=e=>r(e),lR.onmessage=lW,lP=[e,r];let s={type:"init-wasm",in:f};!s.in.wasm.wasmPaths&&(a||eI)&&(s.in.wasm.wasmPaths={wasm:new i.U(i(1988)).href}),lR.postMessage(s),lN=a}catch(e){r(e)}},r)});try{await eF(f.wasm),await lm(f),lM=!0}catch(e){throw lD=!0,e}finally{lB=!1}}},lG=async e=>{if(lO())return lq(),new Promise((r,i)=>{lL("init-ep",[r,i]);let a={type:"init-ep",in:{epName:e,env:f}};lR.postMessage(a)});await lg(f,e)},lH=async e=>lO()?(lq(),new Promise((r,i)=>{lL("copy-from",[r,i]),lR.postMessage({type:"copy-from",in:{buffer:e}},[e.buffer])})):lb(e),lF=async(e,r)=>{if(!lO())return lv(e,r);if(r?.preferredOutputLocation)throw Error('session option "preferredOutputLocation" is not supported for proxy.');return lq(),new Promise((i,a)=>{lL("create",[i,a]);let n={type:"create",in:{model:e,options:{...r}}},s=[];e instanceof Uint8Array&&s.push(e.buffer),lR.postMessage(n,s)})},lj=async e=>{if(lO())return lq(),new Promise((r,i)=>{lL("release",[r,i]),lR.postMessage({type:"release",in:e})});lw(e)},lK=async e=>{if(lO())throw Error("LoRA adapter is not supported for proxy.");let r="string"==typeof e?await tr(e):e;return lT(r)},lZ=async e=>{if(lO())throw Error("LoRA adapter is not supported for proxy.");lI(e)},lQ=async(e,r,i,a,n,s,o)=>{if(!lO())return lz(e,r,i,a,n,s,o);if(o.length>0)throw Error("LoRA adapter is not supported for proxy.");if(i.some(e=>"cpu"!==e[3]))throw Error("input tensor on GPU is not supported for proxy.");if(n.some(e=>e))throw Error("pre-allocated output tensor is not supported for proxy.");return lq(),new Promise((n,o)=>{lL("run",[n,o]),lR.postMessage({type:"run",in:{sessionId:e,inputIndices:r,inputs:i,outputIndices:a,options:s}},lA(i))})},lX=async e=>{if(lO())return lq(),new Promise((r,i)=>{lL("end-profiling",[r,i]),lR.postMessage({type:"end-profiling",in:e})});lC(e)}}),l8=F(()=>{eg(),l6(),lY=class{async loadAdapter(e){y(),this.adapterId=await lK(e),_()}async dispose(){return lZ(this.adapterId)}}}),l5=F(()=>{eg(),l8(),l6(),ur(),ey(),ui(),lJ=(e,r)=>{switch(e.location){case"cpu":return[e.type,e.dims,e.data,"cpu"];case"gpu-buffer":return[e.type,e.dims,{gpuBuffer:e.gpuBuffer},"gpu-buffer"];case"ml-tensor":return[e.type,e.dims,{mlTensor:e.mlTensor},"ml-tensor"];default:throw Error(`invalid data location: ${e.location} for ${r()}`)}},l0=e=>{switch(e[3]){case"cpu":return new N(e[0],e[2],e[1]);case"gpu-buffer":{let r=e[0];if(!e9(r))throw Error(`not supported data type: ${r} for deserializing GPU tensor`);let{gpuBuffer:i,download:a,dispose:n}=e[2];return N.fromGpuBuffer(i,{dataType:r,dims:e[1],download:a,dispose:n})}case"ml-tensor":{let r=e[0];if(!te(r))throw Error(`not supported data type: ${r} for deserializing MLTensor tensor`);let{mlTensor:i,download:a,dispose:n}=e[2];return N.fromMLTensor(i,{dataType:r,dims:e[1],download:a,dispose:n})}default:throw Error(`invalid data location: ${e[3]}`)}},l1=class{async fetchModelAndCopyToWasmMemory(e){return lH(await tr(e))}async loadModel(e,r){let i;y(),i="string"==typeof e?await this.fetchModelAndCopyToWasmMemory(e):e,[this.sessionId,this.inputNames,this.outputNames,this.inputMetadata,this.outputMetadata]=await lF(i,r),_()}async dispose(){return lj(this.sessionId)}async run(e,r,i,a=[]){y();let n=a.map(e=>{if(!(e instanceof lY))throw Error("LoRA adapter was not created by the WebAssembly backend.");return e.adapterId}),s=[],o=[];Object.entries(e).forEach(e=>{let r=e[0],i=e[1],a=this.inputNames.indexOf(r);if(-1===a)throw Error(`invalid input '${r}'`);s.push(i),o.push(a)});let u=[],l=[];Object.entries(r).forEach(e=>{let r=e[0],i=e[1],a=this.outputNames.indexOf(r);if(-1===a)throw Error(`invalid output '${r}'`);u.push(i),l.push(a)});let d=s.map((e,r)=>lJ(e,()=>`input "${this.inputNames[o[r]]}"`)),p=u.map((e,r)=>e?lJ(e,()=>`output "${this.outputNames[l[r]]}"`):null),c=await lQ(this.sessionId,o,d,l,p,i,n),h={};for(let e=0;e<c.length;e++)h[this.outputNames[l[e]]]=u[e]??l0(c[e]);return _(),h}startProfiling(){}endProfiling(){lX(this.sessionId)}}}),l7=F(()=>{l2=e=>{if(e?.epContextDataRead)throw Error('session option "epContextDataRead" is not supported by ONNX Runtime Web')}}),l9={};j(l9,{OnnxruntimeWebAssemblyBackend:()=>dt,initializeFlags:()=>de,wasmBackend:()=>dr});var de,dt,dr,di=F(()=>{eg(),l8(),l6(),l5(),l7(),de=()=>{("number"!=typeof f.wasm.initTimeout||f.wasm.initTimeout<0)&&(f.wasm.initTimeout=0);let e=f.wasm.simd;if("boolean"!=typeof e&&void 0!==e&&"fixed"!==e&&"relaxed"!==e&&(console.warn(`Property "env.wasm.simd" is set to unknown value "${e}". Reset it to \`false\` and ignore SIMD feature checking.`),f.wasm.simd=!1),"boolean"!=typeof f.wasm.proxy&&(f.wasm.proxy=!1),"boolean"!=typeof f.wasm.trace&&(f.wasm.trace=!1),"number"!=typeof f.wasm.numThreads||!Number.isInteger(f.wasm.numThreads)||f.wasm.numThreads<=0){if("u">typeof self&&!self.crossOriginIsolated)f.wasm.numThreads=1;else{let e=typeof navigator>"u"?H("node:os").cpus().length:navigator.hardwareConcurrency;f.wasm.numThreads=Math.min(4,Math.ceil((e||1)/2))}}},dr=new(dt=class{async init(e){de(),await lV(),await lG(e)}async createInferenceSessionHandler(e,r){l2(r);let i=new l1;return await i.loadModel(e,r),i}async createLoraAdapterHandler(e){let r=new lY;return await r.loadAdapter(e),r}})});eg(),eg(),eg();{let e=(di(),Z(l9)).wasmBackend;o("webgpu",e,5),o("webnn",e,5),o("cpu",e,10),o("wasm",e,10)}Object.defineProperty(f.versions,"web",{value:"1.31.1",enumerable:!0})}}]);