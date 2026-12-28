// =========================================================
// TimeMiller — hace fluir el gas de Gargantúa sobre la imagen de fondo
//
// Un shader WebGL desplaza el brillo a lo largo del halo y del disco. El
// planeta gira con una superficie propia, iluminada desde el mismo lado que en
// la foto. La nave y las estrellas no se tocan. Si no hay
// WebGL, o la página se abre como archivo suelto y el navegador no permite
// usar la imagen como textura, queda la imagen fija del CSS.
// =========================================================

// Geometría medida en píxeles sobre gargantua.webp. El centro del agujero
// negro cae fuera de la imagen, a la derecha.
const BLACK_HOLE = { imageWidth: 1536, imageHeight: 1024, x: 1760, y: 280, horizon: 455 };

// Devuelve una función draw(segundos, warp), que no hace nada hasta que la
// imagen está lista. warp va de -1 a 1 y curva la luz durante el viaje a
// Miller (el signo es el sentido del giro); 0 es la vista normal. Muestra el canvas solo cuando ya tiene algo dibujado.
function createBlackHole(canvas) {
  const PLANET_TURN = 45; // segundos que tarda el planeta en dar una vuelta
  const CYCLE = 8; // segundos que dura cada capa antes de reiniciarse

  const VERTEX = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
      gl_Position = vec4(position, 0.0, 1.0);
    }`;

  const FRAGMENT = `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D image;
    uniform vec2 age;   // segundos de cada capa, centrados en 0
    uniform vec2 seed;  // cambia en cada ciclo para que no se repita
    uniform float spin; // giro del planeta, en radianes
    uniform float warp; // viaje: 0 en reposo, hasta 1 o -1

    const vec2 SIZE = vec2(${BLACK_HOLE.imageWidth}.0, ${BLACK_HOLE.imageHeight}.0);
    const vec2 CENTER = vec2(${BLACK_HOLE.x}.0, ${BLACK_HOLE.y}.0);
    const vec2 DISK_POINT = vec2(1100.0, 640.0);
    const vec2 DISK_DIR = vec2(0.9348, -0.3552);
    const float DISK_SPEED = 75.0;
    const float IMAGE_SHIFT = 0.22; // la foto se mueve menos que el brillo

    // Caída hacia el agujero negro: acerca la imagen y la retuerce más cuanto
    // más cerca del centro. FALL queda dentro de la foto para no ver el borde.
    const vec2 FALL = vec2(1290.0, 470.0);
    vec2 bend(vec2 p) {
      vec2 d = (p - FALL) * (1.0 - 0.45 * abs(warp));
      float twist = 1.5 * warp * exp(-length(d) / 330.0);
      float c = cos(twist);
      float s = sin(twist);
      return FALL + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
    }

    float hash(vec2 p) {
      p = fract(p * vec2(0.1031, 0.1130));
      p += dot(p, p.yx + 33.33);
      return fract((p.x + p.y) * p.x * 7.13);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    // Ruido en 3D: así la superficie del planeta no tiene costura al girar
    float noise3(vec3 p) {
      float slice = floor(p.z);
      float f = fract(p.z);
      f = f * f * (3.0 - 2.0 * f);
      return mix(noise(p.xy + slice * 37.0), noise(p.xy + (slice + 1.0) * 37.0), f);
    }

    // Dibuja el planeta encima del de la foto, en el mismo sitio y tamaño
    vec3 withPlanet(vec3 color, vec2 p) {
      vec2 d = (p - vec2(735.7, 490.0)) / vec2(41.5, 40.5);
      float r = length(d);
      if (r > 1.0) return color;

      vec3 normal = vec3(d.x, d.y, sqrt(1.0 - r * r));
      vec3 tilted = vec3(0.95 * d.x + 0.31 * d.y, 0.95 * d.y - 0.31 * d.x, normal.z);
      float c = cos(spin);
      float s = sin(spin);
      vec3 ground = vec3(c * tilted.x - s * tilted.z, tilted.y, s * tilted.x + c * tilted.z) + 9.0;

      float land = 0.45 * noise3(ground * 3.0) + 0.33 * noise3(ground * 7.0)
                 + 0.22 * noise3(ground * 15.0);
      vec3 surface = mix(vec3(0.26, 0.27, 0.29), vec3(0.86, 0.7, 0.55), smoothstep(0.28, 0.72, land));

      float light = smoothstep(-0.12, 0.95, dot(normal, vec3(0.86, -0.08, 0.5)));
      float rim = smoothstep(0.75, 1.0, r) * smoothstep(0.1, 0.9, d.x) * 0.5;
      vec3 planet = surface * (0.02 + 1.15 * light) + rim * vec3(1.0, 0.9, 0.8);
      return mix(planet, color, smoothstep(0.96, 1.0, r));
    }

    float streaks(vec2 p) {
      float value = 0.6 * noise(p) + 0.4 * noise(p * vec2(1.9, 2.3) + 17.0);
      return smoothstep(0.25, 0.75, value);
    }

    vec3 glow(vec2 point, float light, float mask) {
      vec3 color = texture2D(image, point / SIZE).rgb;
      vec3 tint = mix(vec3(0.62, 0.36, 0.18), vec3(1.35, 1.25, 1.15), light);
      return color * mix(vec3(1.0), tint, mask);
    }

    void main() {
      vec2 p = bend(uv * SIZE);
      float flare = 1.0 + 0.2 * abs(warp);

      // Disco: banda diagonal que se ensancha hacia el agujero negro
      vec2 q = p - DISK_POINT;
      float along = dot(q, DISK_DIR);
      float across = dot(q, vec2(-DISK_DIR.y, DISK_DIR.x));
      float thickness = mix(60.0, 150.0, clamp((p.x - 250.0) / 900.0, 0.0, 1.0));
      float disk = (1.0 - smoothstep(thickness * 0.5, thickness + 60.0, abs(across)))
                 * smoothstep(150.0, 450.0, p.x);

      // Halo: la parte trasera del disco, curvada por la gravedad. Baja por
      // arriba y sube por debajo hasta unirse con el disco.
      vec2 d = p - CENTER;
      float r = length(d);
      float angle = atan(d.y, -d.x);
      float halo = smoothstep(455.0, 520.0, r) * (1.0 - smoothstep(860.0, 940.0, r));
      float direction = across < 0.0 ? 1.0 : -1.0;
      float orbit = direction * 0.11 * pow(600.0 / max(r, 300.0), 1.5);

      if (max(disk, halo) < 0.002) {
        gl_FragColor = vec4(withPlanet(texture2D(image, p / SIZE).rgb, p) * flare, 1.0);
        return;
      }

      // Dos capas desfasadas: cada una se reinicia cuando es invisible, así
      // el flujo es continuo y la imagen nunca se estira demasiado.
      vec3 color = vec3(0.0);
      float blend = abs(age.x) * ${(2 / CYCLE).toFixed(4)};
      for (int i = 0; i < 2; i++) {
        float t = i == 0 ? age.x : age.y;
        float s = i == 0 ? seed.x : seed.y;
        float weight = i == 0 ? 1.0 - blend : blend;

        float moved = angle - orbit * t * IMAGE_SHIFT * halo;
        vec2 haloPoint = CENTER + r * vec2(-cos(moved), sin(moved));
        float haloLight = streaks(vec2((angle - orbit * t) * 5.0 + s, r * 0.035));

        vec2 diskPoint = p - DISK_DIR * DISK_SPEED * t * IMAGE_SHIFT * disk;
        float diskLight = streaks(vec2((along - DISK_SPEED * t) / 150.0 + s, across / 20.0 + 50.0));

        color += weight * mix(glow(haloPoint, haloLight, halo),
                              glow(diskPoint, diskLight, disk), disk);
      }
      gl_FragColor = vec4(color * flare, 1.0);
    }`;

  const idle = () => {};
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return idle;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return idle;
  gl.useProgram(program);

  // Un solo triángulo que cubre todo el canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const ageUniform = gl.getUniformLocation(program, "age");
  const seedUniform = gl.getUniformLocation(program, "seed");
  const spinUniform = gl.getUniformLocation(program, "spin");
  const warpUniform = gl.getUniformLocation(program, "warp");

  // En pantallas chicas dibujo menos píxeles para cuidar la batería
  const scale = Math.min(window.innerWidth, window.innerHeight) < 700 ? 0.625 : 1;
  canvas.width = BLACK_HOLE.imageWidth * scale;
  canvas.height = BLACK_HOLE.imageHeight * scale;
  gl.viewport(0, 0, canvas.width, canvas.height);

  let ready = false;
  const image = new Image();
  image.addEventListener("load", () => {
    try {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      ready = true;
    } catch {
      // file:// en algunos navegadores: me quedo con la imagen fija
    }
  });
  image.src = "img/gargantua.webp";

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    canvas.hidden = true;
  });

  return (seconds, warp) => {
    if (!ready) return;
    const first = seconds / CYCLE;
    const second = first + 0.5;
    gl.uniform2f(ageUniform, ((first % 1) - 0.5) * CYCLE, ((second % 1) - 0.5) * CYCLE);
    gl.uniform2f(
      seedUniform,
      (Math.floor(first) % 50) * 7 + 20,
      (Math.floor(second) % 50) * 7 + 400,
    );
    gl.uniform1f(spinUniform, ((seconds / PLANET_TURN) % 1) * Math.PI * 2);
    gl.uniform1f(warpUniform, warp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.hidden = false;
  };
}
