/* warp.js - the FNaF trick: a prerendered cylindrical panorama is re-projected every frame by a vertex shader
   (a flat picture bent so that it looks 3D as the camera turns), then a post-process pass adds film grain,
   scanlines, vignette, chromatic aberration, bloom and damage/alarm tints.

   Panorama convention (set by the offline renderer):  u = W/2 + R*theta ,  v = H/2 - R*h
   a pixel is the direction (sin theta, h, cos theta).  Camera yaw psi gives the screen position
       sx = cx + F*tan(theta - psi),    sy = cy - F*h / cos(theta - psi)                                  */
'use strict';
class Warp {
  constructor(canvas) {
    this.cv = canvas;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL is not available');
    this.gl = gl;
    this.R = 1300;
    this.yaw = 0;
    this.F = 1; this.res = [canvas.width, canvas.height];
    this.fx = { time: 0, flicker: 0, damage: 0, alarm: 0, glitch: 0, dark: 0, scan: 0.35, grain: 0.05, vig: 0.62, chroma: 0.0005 };
    this._buildPrograms();
    this._buildFBO();
    this.vbo = gl.createBuffer();
    this.quadBuf = gl.createBuffer();
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    this._meshes = {};
  }
  _compile(vs, fs) {
    const gl = this.gl;
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  _buildPrograms() {
    const vs = `
      attribute vec2 aPos; attribute vec2 aUV;
      uniform vec2 uRes; uniform float uYaw; uniform float uF; uniform vec3 uPano;
      varying vec2 vUV;
      void main(){
        float th = (aPos.x - uPano.x*0.5)/uPano.z - uYaw;
        float h  = (uPano.y*0.5 - aPos.y)/uPano.z;
        float c = cos(th);
        vec2 px;
        if (c < 0.12) { px = uRes*9.0; }
        else { px = uRes*0.5 + vec2(uF*tan(th), -uF*h/c); }
        gl_Position = vec4(px.x/uRes.x*2.0-1.0, 1.0-px.y/uRes.y*2.0, 0.0, 1.0);
        vUV = aUV;
      }`;
    const fs = `
      precision mediump float;
      varying vec2 vUV; uniform sampler2D uTex; uniform vec4 uTint; uniform float uMode;
      void main(){
        vec4 c = texture2D(uTex, vUV);
        c *= uTint;
        if (uMode > 0.5) { c.rgb *= c.a; }   // premultiply for additive screens
        gl_FragColor = c;
      }`;
    this.pWarp = this._compile(vs, fs);
    // flat (screen-space) textured quads, used for overlays
    const vs2 = `attribute vec2 aPos; attribute vec2 aUV; uniform vec2 uRes; varying vec2 vUV;
      void main(){ gl_Position = vec4(aPos.x/uRes.x*2.0-1.0, 1.0-aPos.y/uRes.y*2.0, 0.0, 1.0); vUV = aUV; }`;
    this.pFlat = this._compile(vs2, fs);
    const vs3 = `attribute vec2 aPos; varying vec2 vUV; void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;
    const fs3 = `
      precision highp float;
      varying vec2 vUV; uniform sampler2D uTex; uniform vec2 uRes;
      uniform float uTime, uFlicker, uDamage, uAlarm, uGlitch, uDark, uScan, uGrain, uVig, uChroma;
      float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec2 uv = vUV;
        // horizontal glitch bands
        if (uGlitch > 0.0) {
          float band = floor(uv.y*28.0 + uTime*30.0);
          float hh = hash(vec2(band, floor(uTime*18.0)));
          if (hh > 1.0 - uGlitch*0.5) uv.x += (hash(vec2(band,3.0))-0.5)*0.08*uGlitch;
        }
        float ca = uChroma*(1.0 + uGlitch*6.0 + uDamage*3.0);
        vec2 d = (uv-0.5);
        vec3 col;
        col.r = texture2D(uTex, uv + d*ca*8.0).r;
        col.g = texture2D(uTex, uv).g;
        col.b = texture2D(uTex, uv - d*ca*8.0).b;
        // cheap bloom
        vec3 b = vec3(0.0); float wsum = 0.0;
        for (int i=-2;i<=2;i++){ for(int j=-2;j<=2;j++){
          vec2 o = vec2(float(i),float(j))*vec2(5.0)/uRes;
          vec3 s = texture2D(uTex, uv+o).rgb; float l = max(max(s.r,s.g),s.b);
          b += s*smoothstep(0.72,1.0,l); wsum += 1.0; } }
        col += b/wsum*0.35;
        // scanlines + grain
        float scan = 0.5 + 0.5*sin(uv.y*uRes.y*3.14159);
        col *= 1.0 - uScan*0.18*(1.0-scan);
        col += (hash(uv*uRes + uTime) - 0.5)*uGrain;
        // vignette
        float v = smoothstep(0.95, 0.25, length(d*vec2(1.0,0.85)));
        col *= mix(1.0, v, uVig);
        // flicker, damage (red pulse), alarm (red wash), darkness
        col *= 1.0 - uFlicker*0.35;
        col += vec3(0.5,0.02,0.0)*uDamage*(0.5+0.5*sin(uTime*40.0))*0.35;
        col = mix(col, col*vec3(1.35,0.55,0.5), uAlarm*(0.5+0.5*sin(uTime*6.0)));
        col *= 1.0 - uDark;
        gl_FragColor = vec4(col,1.0);
      }`;
    this.pPost = this._compile(vs3, fs3);
  }
  _buildFBO() {
    const gl = this.gl;
    this.fbTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.fbTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.cv.width, this.cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fbTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.quadVB = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVB);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }
  resize(w, h) {
    this.cv.width = w; this.cv.height = h; this.res = [w, h];
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.fbTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  // textures ---------------------------------------------------------
  makeTexture(source, opts = {}) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex: t, w: source.width, h: source.height, src: source };
  }
  update(t) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.src); }

  // frame --------------------------------------------------------------
  begin(pano, yaw) {
    const gl = this.gl;
    this.pano = pano; this.yaw = yaw;
    this.F = this.R * this.res[1] / pano.h;          // keeps the full panorama height on screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.viewport(0, 0, this.res[0], this.res[1]);
    gl.clearColor(0.0, 0.0, 0.0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  _setWarp(tex, tint, mode) {
    const gl = this.gl, P = this.pWarp;
    gl.useProgram(P.p);
    gl.uniform2f(P.u.uRes, this.res[0], this.res[1]);
    gl.uniform1f(P.u.uYaw, this.yaw); gl.uniform1f(P.u.uF, this.F);
    gl.uniform3f(P.u.uPano, this.pano.w, this.pano.h, this.R);
    gl.uniform4f(P.u.uTint, tint[0], tint[1], tint[2], tint[3]);
    gl.uniform1f(P.u.uMode, mode || 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.tex); gl.uniform1i(P.u.uTex, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const a = gl.getAttribLocation(P.p, 'aPos'), b = gl.getAttribLocation(P.p, 'aUV');
    gl.enableVertexAttribArray(a); gl.enableVertexAttribArray(b);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(b, 2, gl.FLOAT, false, 16, 8);
  }
  _grid(nx, ny, f) {                               // f(s,t) -> [panoX, panoY]
    const key = nx + 'x' + ny;
    if (!this._meshes[key]) {
      const idx = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + (nx + 1), d = c + 1; idx.push(a, b, c, b, d, c); }
      this._meshes[key] = new Uint16Array(idx);
    }
    const v = new Float32Array((nx + 1) * (ny + 1) * 4);
    let k = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const s = i / nx, t = j / ny, p = f(s, t); v[k++] = p[0]; v[k++] = p[1]; v[k++] = s; v[k++] = t; }
    return [v, this._meshes[key]];
  }
  _draw(v, idx) {
    const gl = this.gl;
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
    if (!this.ibo) this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  }
  // whole panorama (or a sub-rectangle of the pano space) with a texture covering exactly that rectangle
  drawRect(tex, x0, y0, x1, y1, tint = [1, 1, 1, 1], mode = 0, nx = 96, ny = 16) {
    this._setWarp(tex, tint, mode);
    const [v, idx] = this._grid(nx, ny, (s, t) => [x0 + (x1 - x0) * s, y0 + (y1 - y0) * t]);
    this._draw(v, idx);
  }
  // quad given by 4 pano-space corners TL,TR,BR,BL (bilinear), texture covers it fully
  drawQuad(tex, q, tint = [1, 1, 1, 1], mode = 0, n = 8) {
    this._setWarp(tex, tint, mode);
    const [v, idx] = this._grid(n, n, (s, t) => [
      (1 - s) * (1 - t) * q[0][0] + s * (1 - t) * q[1][0] + s * t * q[2][0] + (1 - s) * t * q[3][0],
      (1 - s) * (1 - t) * q[0][1] + s * (1 - t) * q[1][1] + s * t * q[2][1] + (1 - s) * t * q[3][1]]);
    this._draw(v, idx);
  }
  // point projection (same maths as the shader) -> screen px or null when behind the camera
  project(u, v) {
    const th = (u - this.pano.w / 2) / this.R - this.yaw, h = (this.pano.h / 2 - v) / this.R, c = Math.cos(th);
    if (c < 0.12) return null;
    return [this.res[0] / 2 + this.F * Math.tan(th), this.res[1] / 2 - this.F * h / c];
  }
  // additive soft glow sprite in pano space (used for lamps, beacon)
  glow(tex, u, v, r, tint) { this.drawRect(tex, u - r, v - r, u + r, v + r, tint, 1, 4, 4); }   // mode 1 = premultiplied: use with additive blending
  end(time) {
    const gl = this.gl, P = this.pPost, f = this.fx;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.res[0], this.res[1]);
    gl.disable(gl.BLEND);
    gl.useProgram(P.p);
    gl.uniform2f(P.u.uRes, this.res[0], this.res[1]);
    gl.uniform1f(P.u.uTime, time); gl.uniform1f(P.u.uFlicker, f.flicker); gl.uniform1f(P.u.uDamage, f.damage);
    gl.uniform1f(P.u.uAlarm, f.alarm); gl.uniform1f(P.u.uGlitch, f.glitch); gl.uniform1f(P.u.uDark, f.dark);
    gl.uniform1f(P.u.uScan, f.scan); gl.uniform1f(P.u.uGrain, f.grain); gl.uniform1f(P.u.uVig, f.vig); gl.uniform1f(P.u.uChroma, f.chroma);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbTex); gl.uniform1i(P.u.uTex, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVB);
    const a = gl.getAttribLocation(P.p, 'aPos'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
  }
}

// soft round glow texture (white, alpha falloff) used with tinting
function makeGlowCanvas(s = 128) {
  const c = mkCanvas(s, s), x = c.getContext('2d');
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s); return c;
}
