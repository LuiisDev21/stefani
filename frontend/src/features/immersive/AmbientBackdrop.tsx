import { useEffect, useRef, useState } from "react";
import { AMBIENT_DIM, COVER_SIZE, processCover, type CoverArt } from "../../lib/coverArt";
import { coverCache } from "../../lib/coverCache";
import { frameScheduler } from "../../lib/frameScheduler";
import { buildImmersiveContrast, type ImmersiveScrim } from "../../lib/lyricContrast";

const GRID = 48;
const CROSSFADE_MS = 1400;
const MAX_RENDER_WIDTH = 768;
const MAX_RENDER_HEIGHT = 432;
const AMBIENT_FRAME_MS = 1000 / 30;
const DEFAULT_SCRIM = buildImmersiveContrast(null).scrim;

/**
 * The ambient backdrop warps a tiny, pre-blurred copy of the cover with two
 * octaves of simplex noise. The warp is computed per vertex on a coarse grid
 * (one draw call, no vertex buffers rebuilt) and interpolated across the
 * fragment; the texture is only 64×64, the internal canvas is capped at
 * 768×432 regardless of DPR. It draws at up to 30 FPS while
 * the music plays (paused/hidden/reduced-motion stops the loop). Mica/Acrylic
 * never get repainted by CSS blur.
 */
const VERTEX_SHADER = `
precision highp float;
attribute vec2 a_p;
uniform float u_time;
uniform float u_intensity;
uniform float u_scale;
uniform float u_rotate;
varying vec2 v_uv;
varying vec2 v_warp;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  v_uv = vec2(a_p.x, 1.0 - a_p.y);
  v_warp = vec2(0.0);
  if (u_intensity != 0.0) {
    vec2 uv = (v_uv - 0.5) / u_scale + 0.5;
    if (u_rotate != 0.0) {
      float s = sin(u_rotate), c = cos(u_rotate);
      uv = mat2(c, s, -s, c) * (uv - 0.5) + 0.5;
    }
    float t = u_time * 0.05;
    float centerWeight = 1.0 - smoothstep(0.0, 0.7, length(uv - 0.5));
    float n1 = snoise(uv * 0.35 + vec2(t, t * 0.7));
    float n2 = snoise(uv * 0.35 + vec2(-t * 0.8, t * 0.5) + vec2(50.0, 50.0));
    float n3 = snoise(uv * 0.9 + vec2(t * 1.2, -t) + vec2(100.0, 0.0));
    float n4 = snoise(uv * 0.9 + vec2(-t, t * 1.1) + vec2(0.0, 100.0));
    v_warp = vec2(n1 * 0.65 + n3 * 0.35, n2 * 0.65 + n4 * 0.35) * centerWeight * u_intensity;
  }
  gl_Position = vec4(a_p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform float u_blend;
uniform float u_scale;
uniform float u_saturation;
uniform float u_dim;
uniform float u_contrast;
uniform float u_dither;
uniform vec2 u_resolution;
varying vec2 v_uv;
varying vec2 v_warp;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec2 uv = (v_uv - 0.5) / u_scale + 0.5;
  vec2 w = clamp(uv + v_warp, 0.0, 1.0);
  vec3 color = mix(texture2D(u_b, w).rgb, texture2D(u_a, w).rgb, u_blend);
  vec2 c = v_uv - 0.5;
  color *= 1.0 - dot(c, c) * 0.32;
  float gray = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(gray), color, u_saturation);
  color = (color - 0.5) * u_contrast + 0.5;
  color *= u_dim;
  // Static spatial dither hides banding without a temporal shimmer.
  color += (hash(vec3(floor(v_uv * u_resolution), 0.0)) - 0.5) * u_dither;
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

interface AmbientRenderer {
  setArt(art: CoverArt): void;
  setActive(active: boolean): void;
  dispose(): void;
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function buildGrid(): Float32Array {
  const vertices = GRID * GRID * 6;
  const data = new Float32Array(vertices * 2);
  let offset = 0;
  for (let q = 0; q < GRID * GRID; q += 1) {
    const cellX = q % GRID;
    const cellY = Math.floor(q / GRID);
    for (let k = 0; k < 6; k += 1) {
      const cornerX = k === 1 || k === 4 || k === 5 ? 1 : 0;
      const cornerY = k === 2 || k === 3 || k === 5 ? 1 : 0;
      data[offset] = (cellX + cornerX) / GRID;
      data[offset + 1] = (cellY + cornerY) / GRID;
      offset += 2;
    }
  }
  return data;
}

function createAmbientRenderer(canvas: HTMLCanvasElement): AmbientRenderer | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    }) as WebGLRenderingContext | null;
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertexShader || !fragmentShader) {
    if (vertexShader) gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
    return null;
  }
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const positionLocation = gl.getAttribLocation(program, "a_p");
  const uniforms = {
    u_a: gl.getUniformLocation(program, "u_a"),
    u_b: gl.getUniformLocation(program, "u_b"),
    u_blend: gl.getUniformLocation(program, "u_blend"),
    u_time: gl.getUniformLocation(program, "u_time"),
    u_intensity: gl.getUniformLocation(program, "u_intensity"),
    u_scale: gl.getUniformLocation(program, "u_scale"),
    u_rotate: gl.getUniformLocation(program, "u_rotate"),
    u_saturation: gl.getUniformLocation(program, "u_saturation"),
    u_dim: gl.getUniformLocation(program, "u_dim"),
    u_contrast: gl.getUniformLocation(program, "u_contrast"),
    u_dither: gl.getUniformLocation(program, "u_dither"),
    u_resolution: gl.getUniformLocation(program, "u_resolution"),
  };

  const buffer = gl.createBuffer();
  if (!buffer || positionLocation < 0) {
    gl.deleteProgram(program);
    return null;
  }
  const grid = buildGrid();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW);
  const vertexCount = grid.length / 2;

  const makeTexture = (): WebGLTexture | null => {
    const texture = gl!.createTexture();
    if (!texture) return null;
    gl!.bindTexture(gl!.TEXTURE_2D, texture);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    gl!.pixelStorei(gl!.UNPACK_ALIGNMENT, 1);
    gl!.texImage2D(
      gl!.TEXTURE_2D,
      0,
      gl!.RGBA,
      1,
      1,
      0,
      gl!.RGBA,
      gl!.UNSIGNED_BYTE,
      new Uint8Array([11, 11, 12, 255]),
    );
    return texture;
  };
  const textureA = makeTexture();
  const textureB = makeTexture();
  if (!textureA || !textureB) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    if (textureA) gl.deleteTexture(textureA);
    if (textureB) gl.deleteTexture(textureB);
    return null;
  }
  const textures = [textureA, textureB];

  let disposed = false;
  let stopFrames: (() => void) | null = null;
  let lastTs = 0;
  let lastDrawTs = Number.NEGATIVE_INFINITY;
  let time = 0;
  let blend = 1;
  let blendStart = 0;
  let activeSlot = 0;
  let hasArt = false;
  let needsDraw = true;
  let layoutDirty = true;
  let active = false;

  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, Math.round(bounds.width || window.innerWidth || 1));
    const cssHeight = Math.max(1, Math.round(bounds.height || window.innerHeight || 1));
    const scale = Math.min(1, MAX_RENDER_WIDTH / cssWidth, MAX_RENDER_HEIGHT / cssHeight);
    const width = Math.max(1, Math.round(cssWidth * scale));
    const height = Math.max(1, Math.round(cssHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  };

  const draw = () => {
    if (disposed || gl!.isContextLost()) return;
    if (layoutDirty) {
      resize();
      layoutDirty = false;
    }
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.disable(gl!.DEPTH_TEST);
    gl!.disable(gl!.BLEND);
    gl!.disable(gl!.CULL_FACE);
    gl!.useProgram(program);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
    gl!.enableVertexAttribArray(positionLocation);
    gl!.vertexAttribPointer(positionLocation, 2, gl!.FLOAT, false, 0, 0);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[0]);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[1]);
    gl!.uniform1i(uniforms.u_a, activeSlot);
    gl!.uniform1i(uniforms.u_b, 1 - activeSlot);
    const eased = blend * blend * (3 - 2 * blend);
    gl!.uniform1f(uniforms.u_blend, hasArt ? eased : 1);
    gl!.uniform1f(uniforms.u_time, time);
    gl!.uniform1f(uniforms.u_intensity, 0.85);
    gl!.uniform1f(uniforms.u_scale, 1.22);
    gl!.uniform1f(uniforms.u_rotate, 0);
    gl!.uniform1f(uniforms.u_saturation, 1.45);
    gl!.uniform1f(uniforms.u_dim, AMBIENT_DIM);
    gl!.uniform1f(uniforms.u_contrast, 1.0);
    gl!.uniform1f(uniforms.u_dither, 0.008);
    gl!.uniform2f(uniforms.u_resolution, canvas.width, canvas.height);
    gl!.drawArrays(gl!.TRIANGLES, 0, vertexCount);
  };

  const motionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = Boolean(motionQuery?.matches);

  const moving = () =>
    active && !reducedMotion && !document.hidden && !disposed;

  const tick = (timestamp: number) => {
    if (disposed) return;
    if (!lastTs) lastTs = timestamp;
    const dt = Math.min(0.1, Math.max(0, (timestamp - lastTs) / 1000));
    lastTs = timestamp;
    if (blend < 1) {
      blend = Math.min(1, (timestamp - blendStart) / CROSSFADE_MS);
      if (blend >= 1) needsDraw = true;
    }
    if (moving()) time += dt;
    // The backdrop is deliberately soft; reserve display-rate updates for the lyric and controls.
    if (needsDraw || ((moving() || blend < 1) && timestamp - lastDrawTs >= AMBIENT_FRAME_MS - 1)) {
      draw();
      lastDrawTs = timestamp;
      needsDraw = false;
    }
    if (!(moving() || blend < 1)) {
      stopFrames?.();
      stopFrames = null;
    }
  };

  const kick = () => {
    if (disposed || stopFrames) return;
    lastTs = 0;
    stopFrames = frameScheduler.subscribe(tick);
  };

  const onResize = () => {
    layoutDirty = true;
    needsDraw = true;
    kick();
  };
  const onVisibility = () => {
    if (document.hidden) return;
    lastTs = 0;
    needsDraw = true;
    kick();
  };
  const onMotionChange = () => {
    reducedMotion = Boolean(motionQuery?.matches);
    kick();
  };

  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  motionQuery?.addEventListener?.("change", onMotionChange);
  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(canvas);
  }

  needsDraw = true;
  kick();

  return {
    setArt(art) {
      if (disposed || !gl || gl.isContextLost()) return;
      const slot = hasArt ? 1 - activeSlot : 0;
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, textures[slot]);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        COVER_SIZE,
        COVER_SIZE,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        art.pixels,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (hasArt) {
        blend = 0;
        blendStart = performance.now();
      } else {
        blend = 1;
      }
      activeSlot = slot;
      hasArt = true;
      needsDraw = true;
      kick();
    },
    setActive(next) {
      if (active === next) return;
      active = next;
      lastTs = 0;
      kick();
    },
    dispose() {
      disposed = true;
      stopFrames?.();
      stopFrames = null;
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery?.removeEventListener?.("change", onMotionChange);
      resizeObserver?.disconnect();
      if (gl) {
        gl.deleteBuffer(buffer);
        gl.deleteTexture(textures[0]);
        gl.deleteTexture(textures[1]);
        gl.deleteProgram(program);
      }
    },
  };
}

function drawFallback(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const side = Math.min(width, height);
  if (!side) return;
  canvas.width = 12;
  canvas.height = 12;
  context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 12, 12);
}

/**
 * Ambient background for the immersive player.
 *
 * WebGL is the main path: a pre-blurred 64×64 cover texture is warped by two
 * octaves of simplex noise in the vertex shader and sampled in one full-screen
 * draw, with a crossfade between tracks. Motion stops while paused, hidden or
 * under prefers-reduced-motion. Without WebGL the small 12×12 canvas fallback
 * still paints a soft colour wash without CSS blur or backdrop-filter.
 */
export function AmbientBackdrop({
  url,
  active,
  onArtwork,
}: {
  url?: string;
  active: boolean;
  onArtwork?: (art: CoverArt | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<AmbientRenderer | null>(null);
  const onArtworkRef = useRef(onArtwork);
  onArtworkRef.current = onArtwork;
  const [fallback, setFallback] = useState(false);
  const [tint, setTint] = useState("rgb(28, 30, 36)");
  const [scrim, setScrim] = useState<ImmersiveScrim>(DEFAULT_SCRIM);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof window === "undefined" || !("WebGLRenderingContext" in window)) {
      setFallback(true);
      return;
    }
    const renderer = createAmbientRenderer(canvas);
    if (!renderer) {
      setFallback(true);
      return;
    }
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.setActive(active);
  }, [active, fallback]);

  useEffect(() => {
    if (!url) {
      setReady(false);
      setTint("rgb(28, 30, 36)");
      setScrim(DEFAULT_SCRIM);
      onArtworkRef.current?.(null);
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => {
      if (cancelled) return;
      try {
        let art = coverCache.get(url);
        if (!art) {
          const width = image.naturalWidth || image.width;
          const height = image.naturalHeight || image.height;
          const side = Math.min(width, height);
          if (!side) return;
          const offscreen = document.createElement("canvas");
          offscreen.width = COVER_SIZE;
          offscreen.height = COVER_SIZE;
          const context = offscreen.getContext("2d", { willReadFrequently: true });
          if (!context) return;
          context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, COVER_SIZE, COVER_SIZE);
          const data = context.getImageData(0, 0, COVER_SIZE, COVER_SIZE).data;
          art = processCover(data, COVER_SIZE);
          coverCache.set(url, art);
        }
        const contrast = buildImmersiveContrast(art);
        const renderer = rendererRef.current;
        if (renderer) {
          renderer.setArt(art);
        } else if (fallback && canvasRef.current) {
          drawFallback(canvasRef.current, image);
        }
        setTint(`rgb(${art.average[0]}, ${art.average[1]}, ${art.average[2]})`);
        setScrim(contrast.scrim);
        onArtworkRef.current?.(art);
        setReady(true);
      } catch {
        setReady(false);
      }
    };
    image.onerror = () => {
      if (!cancelled) {
        setReady(false);
        setScrim(DEFAULT_SCRIM);
        onArtworkRef.current?.(null);
      }
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url, fallback]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ backgroundColor: tint }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {/* Static scrim, raised only when the cover is bright enough to threaten
          lyric contrast; no CSS blur and no per-frame style churn. */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(120% 85% at 50% 0%, rgba(255,255,255,0.08), transparent 55%), linear-gradient(to bottom, rgba(11,11,12,${scrim.top.toFixed(3)}), rgba(11,11,12,${scrim.mid.toFixed(3)}) 55%, rgba(11,11,12,${scrim.bottom.toFixed(3)}))`,
        }}
      />
      {ready ? null : <div className="ambient-art-fallback absolute inset-0 bg-[#0b0b0c]" />}
    </div>
  );
}
