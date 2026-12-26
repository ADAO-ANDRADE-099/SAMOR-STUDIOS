import type { ColorGrade } from '../types/studio';
import { buildCurveLUT } from './colorEngine';

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_image;
uniform sampler2D u_curveLut;

uniform float u_splitRatio;
uniform float u_useExposure;
uniform float u_useBalance;
uniform float u_useCurvesLut;
uniform float u_useFilm;

uniform float u_contrast;
uniform float u_pivot;
uniform float u_shadows;
uniform float u_highlights;

uniform vec3 u_lift;
uniform vec3 u_gamma;
uniform vec3 u_gain;
uniform vec3 u_offset;

uniform float u_saturation;
uniform float u_vibrance;
uniform float u_clarity;
uniform float u_vignette;
uniform float u_grain;
uniform float u_seed;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec4 src = texture(u_image, v_uv);

  if (u_splitRatio >= 0.0 && v_uv.x > u_splitRatio) {
    outColor = src;
    return;
  }

  float r = src.r;
  float g = src.g;
  float b = src.b;

  // Node 1: Shadows / Highlights + Contrast around pivot
  if (u_useExposure > 0.5) {
    float luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (u_shadows != 0.0) {
      float shadowMask = (1.0 - luma) * (1.0 - luma);
      float sDelta = u_shadows * 0.32 * shadowMask;
      r += sDelta;
      g += sDelta;
      b += sDelta;
    }
    if (u_highlights != 0.0) {
      float hiMask = luma * luma;
      float hDelta = u_highlights * 0.32 * hiMask;
      r += hDelta;
      g += hDelta;
      b += hDelta;
    }
    if (u_contrast != 1.0) {
      r = (r - u_pivot) * u_contrast + u_pivot;
      g = (g - u_pivot) * u_contrast + u_pivot;
      b = (b - u_pivot) * u_contrast + u_pivot;
    }
  }

  // Node 2: Lift / Gamma / Gain + WB Offset
  if (u_useBalance > 0.5) {
    r = r * u_gain.r + u_lift.r * (1.0 - clamp(r, 0.0, 1.0)) + u_offset.r;
    g = g * u_gain.g + u_lift.g * (1.0 - clamp(g, 0.0, 1.0)) + u_offset.g;
    b = b * u_gain.b + u_lift.b * (1.0 - clamp(b, 0.0, 1.0)) + u_offset.b;

    if (u_gamma.r != 0.0) {
      float cr = clamp(r, 0.0, 1.0);
      r = cr + u_gamma.r * 4.0 * cr * (1.0 - cr) * 0.35;
    }
    if (u_gamma.g != 0.0) {
      float cg = clamp(g, 0.0, 1.0);
      g = cg + u_gamma.g * 4.0 * cg * (1.0 - cg) * 0.35;
    }
    if (u_gamma.b != 0.0) {
      float cb = clamp(b, 0.0, 1.0);
      b = cb + u_gamma.b * 4.0 * cb * (1.0 - cb) * 0.35;
    }
  }

  // Node 3: 1D Channel + Master Curves LUT & Skin-aware Vibrance / Saturation
  if (u_useCurvesLut > 0.5) {
    float nr = clamp(r, 0.0, 1.0);
    float ng = clamp(g, 0.0, 1.0);
    float nb = clamp(b, 0.0, 1.0);

    r = texture(u_curveLut, vec2(nr, 0.5)).r;
    g = texture(u_curveLut, vec2(ng, 0.5)).g;
    b = texture(u_curveLut, vec2(nb, 0.5)).b;

    if (u_saturation != 1.0 || u_vibrance != 0.0) {
      float luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      float maxC = max(r, max(g, b));
      float minC = min(r, min(g, b));
      float curSat = maxC - minC;
      float isSkinLike = (r > g && g > b) ? 0.45 : 1.0;
      float effSat = u_saturation + u_vibrance * (1.0 - curSat) * isSkinLike;

      r = luma + (r - luma) * effSat;
      g = luma + (g - luma) * effSat;
      b = luma + (b - luma) * effSat;
    }
  }

  // Node 4: Micro-clarity, Vignette, Film Grain
  if (u_useFilm > 0.5) {
    if (u_clarity > 0.0) {
      float luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      float midWeight = 4.0 * luma * (1.0 - luma);
      float boost = 1.0 + u_clarity * 0.35 * midWeight;
      r = (r - 0.5) * boost + 0.5;
      g = (g - 0.5) * boost + 0.5;
      b = (b - 0.5) * boost + 0.5;
    }
    if (u_vignette > 0.0) {
      vec2 centered = v_uv * 2.0 - 1.0;
      float dist2 = dot(centered, centered);
      float vig = 1.0 - u_vignette * 0.52 * max(0.0, dist2 - 0.22);
      r *= vig;
      g *= vig;
      b *= vig;
    }
    if (u_grain > 0.0) {
      float n = hash12(v_uv * 1024.0 + u_seed) - 0.5;
      float gAmount = n * u_grain * 0.09;
      r += gAmount;
      g += gAmount;
      b += gAmount;
    }
  }

  outColor = vec4(clamp(vec3(r, g, b), 0.0, 1.0), src.a);
}
`;

export function gradeHasActiveSelectiveMasks(
  grade: ColorGrade,
  rubylithMaskId: string | null
): boolean {
  const masks = grade.masks;
  if (!masks || masks.length === 0) return false;
  return masks.some((m) => {
    if (!m.enabled || m.opacity <= 0.005) return false;
    if (rubylithMaskId === m.id) return true;
    const a = m.adjustments;
    return (
      Math.abs(a.exposure) > 0.005 ||
      Math.abs(a.contrast) > 0.005 ||
      Math.abs(a.temperature) > 0.1 ||
      Math.abs(a.saturation) > 0.005 ||
      Math.abs(a.highlights) > 0.005 ||
      Math.abs(a.shadows) > 0.005
    );
  });
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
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

export class WebGLColorProcessor {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private imageTex: WebGLTexture | null = null;
  private lutTex: WebGLTexture | null = null;
  private lutData = new Uint8Array(256 * 4);
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private frameCounter = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    this.gl = gl;
    if (gl) {
      this.init(gl);
    }
  }

  public isSupported(): boolean {
    return Boolean(this.gl && this.program && this.imageTex && this.lutTex);
  }

  private init(gl: WebGL2RenderingContext): void {
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    this.program = program;

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.vao = vao;

    const imageTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, imageTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.imageTex = imageTex;

    const lutTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, lutTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.lutTex = lutTex;

    const names = [
      'u_image',
      'u_curveLut',
      'u_splitRatio',
      'u_useExposure',
      'u_useBalance',
      'u_useCurvesLut',
      'u_useFilm',
      'u_contrast',
      'u_pivot',
      'u_shadows',
      'u_highlights',
      'u_lift',
      'u_gamma',
      'u_gain',
      'u_offset',
      'u_saturation',
      'u_vibrance',
      'u_clarity',
      'u_vignette',
      'u_grain',
      'u_seed',
    ];
    for (const name of names) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
  }

  public renderToContext(
    srcCanvas: HTMLCanvasElement,
    dstCtx: CanvasRenderingContext2D,
    width: number,
    height: number,
    grade: ColorGrade,
    splitRatio: number | null
  ): boolean {
    const gl = this.gl;
    if (!gl || !this.program || !this.vao || !this.imageTex || !this.lutTex) {
      return false;
    }

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    // Upload source canvas texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
    gl.uniform1i(this.uniforms.u_image, 0);

    // Build and upload combined 1D curves LUT (Master o Red/Green/Blue)
    const useCurvesLut = grade.nodes.curvesAndLut;
    if (useCurvesLut) {
      const lutMaster = buildCurveLUT(grade.curves.master);
      const lutRed = buildCurveLUT(grade.curves.red);
      const lutGreen = buildCurveLUT(grade.curves.green);
      const lutBlue = buildCurveLUT(grade.curves.blue);
      for (let i = 0; i < 256; i++) {
        const o = i * 4;
        this.lutData[o] = lutMaster[lutRed[i]];
        this.lutData[o + 1] = lutMaster[lutGreen[i]];
        this.lutData[o + 2] = lutMaster[lutBlue[i]];
        this.lutData[o + 3] = 255;
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        256,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        this.lutData
      );
      gl.uniform1i(this.uniforms.u_curveLut, 1);
    }

    const useExposure = grade.nodes.exposure;
    const useBalance = grade.nodes.balance;
    const useFilm = grade.nodes.filmEffects;

    const temp = useBalance ? grade.temperature / 100 : 0;
    const tint = useBalance ? grade.tint / 100 : 0;

    gl.uniform1f(this.uniforms.u_splitRatio, splitRatio !== null ? splitRatio : -1.0);
    gl.uniform1f(this.uniforms.u_useExposure, useExposure ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_useBalance, useBalance ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_useCurvesLut, useCurvesLut ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.u_useFilm, useFilm ? 1.0 : 0.0);

    gl.uniform1f(this.uniforms.u_contrast, useExposure ? grade.contrast : 1.0);
    gl.uniform1f(this.uniforms.u_pivot, useExposure ? grade.pivot : 0.5);
    gl.uniform1f(this.uniforms.u_shadows, useExposure ? grade.shadows : 0.0);
    gl.uniform1f(this.uniforms.u_highlights, useExposure ? grade.highlights : 0.0);

    gl.uniform3f(
      this.uniforms.u_lift,
      useBalance ? grade.lift.r * 0.35 + grade.lift.luma * 0.25 : 0,
      useBalance ? grade.lift.g * 0.35 + grade.lift.luma * 0.25 : 0,
      useBalance ? grade.lift.b * 0.35 + grade.lift.luma * 0.25 : 0
    );
    gl.uniform3f(
      this.uniforms.u_gamma,
      useBalance ? grade.gamma.r * 0.45 + grade.gamma.luma * 0.3 : 0,
      useBalance ? grade.gamma.g * 0.45 + grade.gamma.luma * 0.3 : 0,
      useBalance ? grade.gamma.b * 0.45 + grade.gamma.luma * 0.3 : 0
    );
    gl.uniform3f(
      this.uniforms.u_gain,
      useBalance ? 1 + grade.gain.r * 0.45 + grade.gain.luma * 0.35 : 1,
      useBalance ? 1 + grade.gain.g * 0.45 + grade.gain.luma * 0.35 : 1,
      useBalance ? 1 + grade.gain.b * 0.45 + grade.gain.luma * 0.35 : 1
    );
    gl.uniform3f(
      this.uniforms.u_offset,
      useBalance
        ? grade.offset.r * 0.25 + grade.offset.luma * 0.25 + temp * 0.18 + tint * 0.08
        : 0,
      useBalance ? grade.offset.g * 0.25 + grade.offset.luma * 0.25 - tint * 0.14 : 0,
      useBalance
        ? grade.offset.b * 0.25 + grade.offset.luma * 0.25 - temp * 0.18 + tint * 0.08
        : 0
    );

    gl.uniform1f(this.uniforms.u_saturation, useCurvesLut ? grade.saturation : 1.0);
    gl.uniform1f(this.uniforms.u_vibrance, useCurvesLut ? grade.vibrance : 0.0);
    gl.uniform1f(this.uniforms.u_clarity, useFilm ? grade.clarity : 0.0);
    gl.uniform1f(this.uniforms.u_vignette, useFilm ? grade.vignette : 0.0);
    gl.uniform1f(this.uniforms.u_grain, useFilm ? grade.filmGrain : 0.0);

    this.frameCounter = (this.frameCounter + 1) % 1000;
    gl.uniform1f(this.uniforms.u_seed, this.frameCounter * 0.173);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    dstCtx.drawImage(this.canvas, 0, 0, width, height);
    return true;
  }

  public dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.imageTex) gl.deleteTexture(this.imageTex);
    if (this.lutTex) gl.deleteTexture(this.lutTex);
    if (this.program) gl.deleteProgram(this.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
  }
}
