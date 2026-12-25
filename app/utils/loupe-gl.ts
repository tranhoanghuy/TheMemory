import { Mesh, Plane, Program, Renderer, RenderTarget, Texture, Transform, Triangle } from 'ogl'

/**
 * Kính lúp WebGL, hai lượt vẽ:
 *  1. Vẽ lại phần mặt bàn dưới kính (khung slide, ảnh, chữ) ở độ phóng to, vào một lớp đệm rộng hơn mặt kính.
 *  2. Lấy lớp đệm đó qua thấu kính: giữa phẳng, rìa bị khúc xạ, ba kênh màu lệch nhau dần.
 */
export interface LensSlide {
  id: string, sm: string, hi: string
  x: number, y: number, tilt: number // tâm slide trong tọa độ bàn (px), độ nghiêng (deg)
  win: { w: number, h: number }      // ô cửa (mm)
  no: string, caption: string, tag: string, big: boolean // tag: ngày đọc được bằng mắt thường; big: khung kiểu điện thoại
}
export interface LensView { x: number, y: number, scale: number, mm: number }
export interface LensTheme { glass: string, hot: string, mount: string, edge: string, ink: string, leak: string, wash: string }

const OVER = 1.42 // lớp đệm rộng hơn mặt kính bấy nhiêu để rìa có chỗ mà bẻ cong
const LABEL = 1024
const MAX_HI = 5

const quadVert = /* glsl */`#version 300 es
in vec2 uv; in vec3 position;
uniform vec2 uPos, uSize, uHalf; uniform float uRot;
out vec2 vUv;
void main(){
  vec2 p = position.xy * uSize; p.y = -p.y;             // y đi xuống, như màn hình
  float c = cos(uRot), s = sin(uRot);
  p = vec2(c*p.x - s*p.y, s*p.x + c*p.y) + uPos;
  gl_Position = vec4(p.x / uHalf.x, -p.y / uHalf.y, 0., 1.);
  vUv = vec2(uv.x, 1. - uv.y);
}`

const slideFrag = /* glsl */`#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D tPhoto, tLabel; uniform float uReady, uQuad, uLeak; uniform vec4 uWash;
uniform vec2 uWin; uniform vec3 uMount, uEdge, uInk;
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec2 p = (vUv - .5) * uQuad;                          // mm
  float aa = fwidth(p.x) + 1e-4;
  float d = box(p, vec2(25.), 1.5);
  float shade = .30 * exp(-max(d, 0.) * 1.5);           // chắn sáng, tỏa đều quanh vật
  float grain = fract(sin(dot(floor(p * 7.), vec2(12.9898, 78.233))) * 43758.5453) - .5;
  vec3 col = uMount + grain * .035 + .05 * smoothstep(.45, .0, abs(d + 1.1)); // hạt nhựa và cạnh dập
  col = mix(col, uEdge, smoothstep(-.35, -.05, d));
  col = mix(col, uInk, texture(tLabel, p / 50. + .5).a);
  float w = box(p, uWin * .5, .4);
  // Ánh đèn lọt quanh ô cửa, lấy màu từ chính tấm ảnh
  col = mix(col, mix(textureLod(tPhoto, clamp(p / uWin + .5, .04, .96), 6.).rgb, uWash.rgb, uWash.a), uReady * uLeak * smoothstep(3.5, 0., w) * step(d, -.4));
  vec3 photo = mix(uEdge, texture(tPhoto, p / uWin + .5).rgb, uReady);
  col = mix(col, uEdge * .55, smoothstep(.45, .1, w));  // mép ô cửa có độ dày
  col = mix(col, photo, smoothstep(aa, -aa, w));
  float a = smoothstep(aa, -aa, d);
  o = vec4(col * a, a + (1. - a) * shade);              // premultiplied
}`

const labelFrag = /* glsl */`#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tLabel; uniform vec3 uInk;
void main(){ float a = texture(tLabel, vUv).a; o = vec4(uInk * a, a); }`

const lensVert = /* glsl */`#version 300 es
in vec2 uv; in vec2 position; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position, 0., 1.); }`

const lensFrag = /* glsl */`#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tScene; uniform vec3 uHot;
const float OVER = ${OVER.toFixed(2)};
vec3 at(vec2 p, float k, float r4){ return texture(tScene, p * (1. + k * r4) / OVER * .5 + .5).rgb; }
void main(){
  vec2 p = vUv * 2. - 1.; float r = length(p), r2 = r * r, r4 = r2 * r2;
  float aa = fwidth(r);
  // Chiết suất khác nhau theo bước sóng: lam bị bẻ nhiều hơn đỏ, chỉ thấy rõ ở rìa
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) {
    float j = float(i) / 3.;
    c.r += at(p, mix(.300, .322, j), r4).r;
    c.g += at(p, mix(.322, .348, j), r4).g;
    c.b += at(p, mix(.348, .378, j), r4).b;
  }
  c /= 4.;
  c *= 1. - .34 * smoothstep(.80, 1., r);
  // Đèn ở dưới kính nên mép thấu kính gom sáng thành một đường mảnh
  c = mix(c, uHot, .55 * smoothstep(.022, .0, abs(r - .955)));
  float a = 1. - smoothstep(1. - aa * 1.5, 1., r);
  o = vec4(c * a, a);
}`

type RGB = [number, number, number]
const rgb = (hex: string): RGB => {
  const h = hex.trim().slice(1), n = Number.parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16) // bản build rút #ffffff thành #fff
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]
}

/** Màu dạng rgb(...) hoặc #rrggbbaa: bản build có thể viết lại token */
function washOf(css: string) {
  const c = document.createElement('canvas').getContext('2d')!
  c.fillStyle = css.trim(); c.fillRect(0, 0, 1, 1)
  const d = c.getImageData(0, 0, 1, 1).data
  return [d[0]! / 255, d[1]! / 255, d[2]! / 255, d[3]! / 255]
}

interface Photo { tex: Texture, ready: boolean, hi: 0 | 1 | 2, used: number }

export class LoupeGL {
  private renderer: Renderer
  private target: RenderTarget
  private scene = new Transform()
  private lens: Mesh
  private quad: Plane
  private blank: Texture
  private meshes: Mesh[] = []
  private title: Mesh
  private photos = new Map<string, Photo>()
  private labels = new Map<string, Texture>()
  private colors!: Record<Exclude<keyof LensTheme, 'leak' | 'wash'>, RGB>
  private leak = 0
  private wash = [1, 1, 1, 0]
  private clock = 0
  private dead = false

  /** onDirty: có ảnh vừa giải mã xong, cần vẽ lại */
  constructor(private canvas: HTMLCanvasElement, private size: number, dpr: number, theme: LensTheme, private onDirty: () => void) {
    this.renderer = new Renderer({ canvas, dpr, width: size, height: size, alpha: true, premultipliedAlpha: true, antialias: false, depth: false, webgl: 2 })
    const gl = this.renderer.gl
    if (!this.renderer.isWebgl2) throw new Error('Cần WebGL2')
    gl.clearColor(0, 0, 0, 0)
    const px = Math.round(size * dpr * OVER)
    this.target = new RenderTarget(gl, { width: px, height: px, depth: false })
    this.quad = new Plane(gl)
    this.blank = new Texture(gl, { image: new Uint8Array([0, 0, 0, 0]), width: 1, height: 1, generateMipmaps: false })
    this.lens = new Mesh(gl, {
      geometry: new Triangle(gl),
      program: new Program(gl, { vertex: lensVert, fragment: lensFrag, depthTest: false, depthWrite: false, uniforms: { tScene: { value: this.target.texture }, uHot: { value: [1, 1, 1] } } }),
    })
    this.title = this.mesh(labelFrag, { tLabel: { value: this.blank } })
    this.title.setParent(this.scene)
    this.setTheme(theme)
  }

  private mesh(fragment: string, extra: Record<string, { value: unknown }>) {
    const gl = this.renderer.gl
    const program = new Program(gl, {
      vertex: quadVert, fragment, transparent: true, depthTest: false, depthWrite: false, cullFace: false,
      uniforms: { uPos: { value: [0, 0] }, uSize: { value: [1, 1] }, uHalf: { value: [1, 1] }, uRot: { value: 0 }, uInk: { value: [0, 0, 0] }, ...extra },
    })
    program.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    return new Mesh(gl, { geometry: this.quad, program, frustumCulled: false })
  }

  setTheme(t: LensTheme) {
    this.leak = Number(t.leak) || 0
    this.wash = washOf(t.wash)
    this.colors = { glass: rgb(t.glass), hot: rgb(t.hot), mount: rgb(t.mount), edge: rgb(t.edge), ink: rgb(t.ink) }
    this.lens.program.uniforms.uHot!.value = this.colors.hot
  }

  private text(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    let tex = this.labels.get(key)
    if (tex) return tex
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    draw(cv.getContext('2d')!)
    tex = new Texture(this.renderer.gl, { image: cv, flipY: false, premultiplyAlpha: true, minFilter: this.renderer.gl.LINEAR_MIPMAP_LINEAR })
    this.labels.set(key, tex)
    return tex
  }

  /** Bỏ chữ đã vẽ, dùng khi font vừa tải xong */
  clearLabels() {
    for (const t of this.labels.values()) this.renderer.gl.deleteTexture(t.texture)
    this.labels.clear()
  }

  private async load(id: string, url: string, hi: boolean) {
    const p = this.photos.get(id)!
    try {
      const blob = await (await fetch(url)).blob()
      const bmp = await createImageBitmap(blob)
      if (this.dead || !this.photos.has(id) || (!hi && p.hi === 2)) return bmp.close()
      const gl = this.renderer.gl
      const tex = new Texture(gl, { image: bmp as unknown as HTMLImageElement, flipY: false, generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, anisotropy: 4 })
      tex.update(0) // nạp ngay lên GPU, không đợi tới lúc rê kính
      gl.deleteTexture(p.tex.texture)
      p.tex = tex; p.ready = true
      if (hi) p.hi = 2
      bmp.close()
      this.evict()
      this.onDirty()
    }
    catch { if (hi) p.hi = 0 }
  }

  /** Giữ ít ảnh lớn trong bộ nhớ GPU, bỏ tấm lâu nhất chưa soi */
  private evict() {
    const big = [...this.photos].filter(([, p]) => p.hi === 2).sort((a, b) => a[1].used - b[1].used)
    while (big.length > MAX_HI) {
      const [id, p] = big.shift()!
      this.renderer.gl.deleteTexture(p.tex.texture)
      this.photos.delete(id)
    }
  }

  private photo(s: LensSlide, wantHi: boolean) {
    let p = this.photos.get(s.id)
    if (!p) {
      p = { tex: new Texture(this.renderer.gl, { image: new Uint8Array([0, 0, 0, 0]), width: 1, height: 1, generateMipmaps: false }), ready: false, hi: 0, used: 0 }
      this.photos.set(s.id, p)
      void this.load(s.id, s.sm, false)
    }
    p.used = ++this.clock
    if (wantHi && p.hi === 0) { p.hi = 1; void this.load(s.id, s.hi, true) }
    return p
  }

  render(slides: LensSlide[], focus: string | null, v: LensView, title: { x: number, y: number, w: number, lines: string[] }) {
    const gl = this.renderer.gl, C = this.colors
    const half = this.size / 2 * OVER / v.scale
    const place = (m: Mesh, x: number, y: number, w: number, h: number, rot: number) => {
      const u = m.program.uniforms
      u.uPos!.value = [x - v.x, y - v.y]; u.uSize!.value = [w, h]; u.uHalf!.value = [half, half]; u.uRot!.value = rot; u.uInk!.value = C.ink
    }

    const tw = title.w, th = title.w / 3
    this.title.visible = Math.abs(title.x + tw / 2 - v.x) < half + tw / 2 && Math.abs(title.y + th / 2 - v.y) < half + th / 2
    if (this.title.visible) {
      const u = this.title.program.uniforms
      const key = `title:${title.lines.join('|')}:${Math.round(tw)}`
      u.tLabel!.value = this.text(key, 1536, 512, (c) => {
        const k = 1536 / tw // số px của bản vẽ cho mỗi px trên bàn
        c.fontStretch = 'expanded'
        c.textBaseline = 'alphabetic'
        c.font = `600 ${TITLE_PX.size * k}px Archivo, sans-serif`
        c.fillText(title.lines[0]!, 0, TITLE_PX.line1 * k)
        c.fontStretch = 'normal'
        c.font = `450 ${14 * k}px Archivo, sans-serif`
        c.fillText(title.lines[1]!, 0, TITLE_PX.line2 * k)
        if (title.lines[2]) c.fillText(title.lines[2], 0, TITLE_PX.line3 * k)
      })
      place(this.title, title.x + tw / 2, title.y + th / 2, tw, th, 0)
    }

    const QUAD = 62 // mm, chừa chỗ cho bóng quanh khung
    while (this.meshes.length < slides.length) {
      const m = this.mesh(slideFrag, { tPhoto: { value: this.blank }, tLabel: { value: this.blank }, uReady: { value: 0 }, uQuad: { value: QUAD }, uLeak: { value: 0 }, uWash: { value: [1, 1, 1, 0] }, uWin: { value: [36, 24] }, uMount: { value: C.mount }, uEdge: { value: C.edge } })
      m.setParent(this.scene)
      this.meshes.push(m)
    }
    this.meshes.forEach((m, i) => {
      const s = slides[i]
      m.visible = !!s
      if (!s) return
      const u = m.program.uniforms, p = this.photo(s, s.id === focus)
      u.tPhoto!.value = p.tex; u.uReady!.value = p.ready ? 1 : 0
      u.tLabel!.value = this.text(`${s.id}|${s.no}|${s.tag}|${s.caption}`, LABEL, LABEL, (c) => {
        const k = LABEL / MOUNT
        c.textBaseline = 'alphabetic'
        c.font = `500 ${(s.big ? 3.2 : 2.8) * k}px Archivo, sans-serif`
        c.fillText(s.tag, (s.big ? 2.4 : 4) * k, (s.big ? 50 - (50 - s.win.h) / 4 + 1.1 : 46.3) * k)
        if (s.tag) c.textAlign = 'right'
        c.font = `500 ${1.7 * k}px Archivo, sans-serif`
        c.fillText(s.caption, (s.tag ? 46 : 4) * k, 46.3 * k, 32 * k)
        c.textAlign = 'right'
        c.font = `600 ${2.4 * k}px Archivo, sans-serif`
        c.fillText(s.no, 46 * k, 5.4 * k)
      })
      u.uWin!.value = [s.win.w, s.win.h]; u.uMount!.value = C.mount; u.uEdge!.value = C.edge; u.uLeak!.value = this.leak; u.uWash!.value = this.wash
      place(m, s.x, s.y, QUAD * v.mm, QUAD * v.mm, s.tilt * Math.PI / 180)
    })

    gl.clearColor(...C.hot, 1)
    this.renderer.render({ scene: this.scene, target: this.target, sort: false, frustumCull: false })
    gl.clearColor(0, 0, 0, 0)
    this.renderer.render({ scene: this.lens })
  }

  destroy() {
    this.dead = true
    this.renderer.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
