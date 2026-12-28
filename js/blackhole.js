// =========================================================
// TimeMiller — lo que se ve por la ventana de la nave, en un shader WebGL
//
// En el espacio: el gas de Gargantúa fluye sobre la foto y el planeta gira con
// una superficie propia. En el viaje: la cámara se acerca al planeta, cruza
// las nubes y baja hasta el océano de Miller, que es todo dibujado. Si no hay
// WebGL, o la página se abre como archivo suelto y el navegador no permite
// usar la imagen como textura, queda la imagen fija del CSS.
// =========================================================

// Geometría medida en píxeles sobre gargantua.webp. El centro del agujero
// negro cae fuera de la imagen, a la derecha.
const BLACK_HOLE = { imageWidth: 1536, imageHeight: 1024, x: 1760, y: 280, horizon: 455 };

// Sitios de la foto a los que se puede acercar la cámara
const PLANET = { x: 735.7, y: 490 };
const SHIP = { x: 228, y: 410 };

// Devuelve una función draw(segundos, vista), que no hace nada hasta que la
// imagen está lista (entonces llama a onReady). La vista tiene:
//   target, anchor, zoom: qué punto de la foto se ve, dónde y a qué aumento
//   dive: 0 en el espacio, 1 sobre el océano de Miller
//   ship: 1 si se ve la nave de la foto; 0 cuando ya estamos dentro de ella
//   look: hacia dónde se mira, de -1 a 1 (solo lo usa Miller; en el espacio ya
//   viene incluido en el encuadre)
//   center, half: centro y media anchura de lo visible, en píxeles de la foto
function createBlackHole(canvas, onReady) {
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
    uniform vec2 targetPoint;
    uniform vec2 anchor;
    uniform float zoom;
    uniform float dive;
    uniform float ship;
    uniform vec2 center;
    uniform vec2 look;
    uniform float halfWidth;
    uniform float time;

    const vec2 SIZE = vec2(${BLACK_HOLE.imageWidth}.0, ${BLACK_HOLE.imageHeight}.0);
    const vec2 CENTER = vec2(${BLACK_HOLE.x}.0, ${BLACK_HOLE.y}.0);
    const vec2 DISK_POINT = vec2(1100.0, 640.0);
    const vec2 DISK_DIR = vec2(0.9348, -0.3552);
    const float DISK_SPEED = 75.0;
    const float IMAGE_SHIFT = 0.22; // la foto se mueve menos que el brillo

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

    float fbm(vec2 p) {
      return 0.5 * noise(p) + 0.27 * noise(p * 2.1 + 11.0) + 0.15 * noise(p * 4.3 + 23.0)
           + 0.08 * noise(p * 8.9 + 41.0);
    }

    // La foto en un punto. Ya dentro de la nave la tapo con cielo de al lado.
    // Más allá de los bordes la imagen se refleja, también sin nave.
    vec3 photo(vec2 p) {
      vec2 q = SIZE - abs(SIZE - abs(p));
      vec3 color = texture2D(image, q / SIZE).rgb;
      float hidden = 1.0 - smoothstep(215.0, 275.0, distance(q, vec2(235.0, 410.0)));
      hidden *= p.x < 0.0 ? 1.0 : 1.0 - ship;
      if (hidden <= 0.0) return color;
      vec2 sky = vec2(q.x * 0.47 + 470.0, q.y * 0.75 - 20.0);
      return mix(color, texture2D(image, sky / SIZE).rgb, hidden);
    }

    // Dibuja el planeta encima del de la foto, en el mismo sitio y tamaño
    vec3 withPlanet(vec3 color, vec2 p) {
      vec2 d = (p - vec2(${PLANET.x}, ${PLANET.y}.0)) / vec2(41.5, 40.5);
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

      // De cerca se ve lo que es: un océano entero bajo las nubes
      if (dive > 0.0) {
        float clouds = 0.45 * noise3(ground * 5.0 + 5.0) + 0.3 * noise3(ground * 13.0)
                     + 0.15 * noise3(ground * 34.0) + 0.1 * noise3(ground * 80.0);
        vec3 sea = mix(vec3(0.13, 0.23, 0.29), vec3(0.86, 0.87, 0.86), smoothstep(0.34, 0.78, clouds));
        surface = mix(surface, sea, smoothstep(0.08, 0.32, dive));
      }

      float light = smoothstep(-0.12, 0.95, dot(normal, vec3(0.86, -0.08, 0.5)));
      float rim = smoothstep(0.75, 1.0, r) * smoothstep(0.1, 0.9, d.x) * 0.5;
      vec3 planet = surface * (0.02 + 1.15 * light) + rim * vec3(1.0, 0.9, 0.8);
      return mix(planet, color, smoothstep(1.0 - 0.04 / sqrt(zoom), 1.0, r));
    }

    float streaks(vec2 p) {
      float value = 0.6 * noise(p) + 0.4 * noise(p * vec2(1.9, 2.3) + 17.0);
      return smoothstep(0.25, 0.75, value);
    }

    vec3 glow(vec2 point, float light, float mask) {
      vec3 color = photo(point);
      vec3 tint = mix(vec3(0.62, 0.36, 0.18), vec3(1.35, 1.25, 1.15), light);
      return color * mix(vec3(1.0), tint, mask);
    }

    vec3 space(vec2 p) {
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
        return withPlanet(photo(p), p);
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
      return color;
    }

    // Nubes que vienen hacia la cámara: dos capas que crecen y se relevan
    float flyingClouds(vec2 q) {
      float value = 0.0;
      for (int i = 0; i < 2; i++) {
        float phase = dive * 9.0 + time * 0.12 + float(i) * 0.5;
        float near = fract(phase);
        float weight = 1.0 - abs(2.0 * near - 1.0);
        value += weight * fbm(q * mix(5.0, 0.7, near) + floor(phase) * 13.0 + float(i) * 31.0 + 60.0);
      }
      return value;
    }

    // El océano de Miller. q: posición en pantalla, con 0 en el centro, 1 en
    // el borde de abajo y -1 en el de arriba.
    vec3 miller(vec2 q) {
      float holeX = halfWidth * (halfWidth > 0.9 ? 0.82 : 0.6);
      float landed = smoothstep(0.62, 1.0, dive);
      float horizon = mix(-1.5, -0.02, landed);
      float height = mix(9.0, 1.0, landed); // altura de la cámara
      float up = horizon - q.y;

      // La ola gigante: al fondo parece una cordillera
      float swell = 0.5 + 0.5 * sin(time * 0.13);
      float ridge = 0.2 + 0.1 * swell + 0.12 * (noise(vec2(q.x * 1.3 + time * 0.02, 3.0)) - 0.5)
                  + 0.018 * noise(vec2(q.x * 14.0, time * 0.3));
      ridge *= landed;

      vec3 haze = vec3(0.68, 0.73, 0.75);
      if (up > ridge) {
        // Cielo nublado, en perspectiva, con Gargantúa detrás
        float far = 1.0 / (up + 0.22);
        float clouds = fbm(vec2(q.x * far * 1.1 + 40.0, far * 2.4 + time * 0.025));
        vec3 sky = mix(vec3(0.24, 0.31, 0.37), haze, smoothstep(0.25, 0.75, clouds));
        sky = mix(haze, sky, smoothstep(0.0, 0.55, up));

        vec2 g = q - vec2(holeX, -0.46);
        float r = length(g);
        float size = 0.17;
        float ring = exp(-abs(r - size) * 38.0) + 0.35 * exp(-max(r - size, 0.0) * 7.0);
        float band = exp(-abs(g.y + g.x * 0.3) * 70.0) * exp(-abs(g.x) * 3.2);
        sky *= 1.0 - 0.6 * (1.0 - smoothstep(size - 0.02, size, r));
        return sky + vec3(1.0, 0.72, 0.42) * (0.75 * ring + 0.8 * band) * (1.15 - 0.7 * clouds);
      }
      if (up > 0.0) {
        float rise = up / max(ridge, 0.001);
        float folds = fbm(vec2(q.x * 9.0, rise * 1.6 - time * 0.12));
        vec3 wall = mix(vec3(0.16, 0.25, 0.29), vec3(0.34, 0.45, 0.49), rise * 0.6 + folds * 0.5);
        float foam = smoothstep(0.86, 1.0, rise + 0.16 * (folds - 0.5));
        wall = mix(wall, vec3(0.88, 0.91, 0.91), foam * 0.8);
        return mix(haze, wall, 0.45 + 0.4 * rise);
      }

      // Agua poco profunda, casi un espejo, con ondas que vienen hacia aquí
      float far = height / (0.03 - up);
      vec2 water = vec2(q.x * far, far + time * 0.35);
      float ripples = 0.6 * noise(water * vec2(1.6, 3.2) + 90.0) + 0.4 * noise(water * vec2(4.5, 9.0) + 30.0);
      ripples = mix(ripples, 0.5, smoothstep(6.0, 26.0, far)); // lejos no hay detalle
      vec3 sea = mix(vec3(0.13, 0.22, 0.26), vec3(0.56, 0.64, 0.66), smoothstep(0.3, 0.8, ripples));
      sea += vec3(0.5, 0.33, 0.18) * smoothstep(0.55, 0.8, ripples)
           * exp(-abs(q.x - holeX) * 3.0);
      return mix(sea, haze, exp(up * 3.5) * 0.7);
    }

    void main() {
      vec2 point = uv * SIZE;
      vec2 q = (point - center) / (SIZE.y * 0.5);
      if (dive <= 0.0) {
        gl_FragColor = vec4(space(targetPoint + (point - anchor) / zoom), 1.0);
        return;
      }

      // El cambio de escena ocurre a 0.62, cuando las nubes lo tapan todo
      vec3 color = dive < 0.62 ? space(targetPoint + (point - anchor) / zoom) : miller(q + look * vec2(0.75, 0.4));
      float cover = smoothstep(0.4, 0.58, dive) * (1.0 - smoothstep(0.66, 0.88, dive));
      if (cover > 0.0) {
        float clouds = flyingClouds(q);
        vec3 white = mix(vec3(0.36, 0.41, 0.45), vec3(0.82, 0.84, 0.85), smoothstep(0.25, 0.7, clouds));
        color = mix(color, white, smoothstep(0.0, 1.0, cover * (1.3 + clouds) - 0.3 * clouds));
      }

      // Calor de la entrada, en los bordes de la ventana
      float heat = smoothstep(0.26, 0.46, dive) * (1.0 - smoothstep(0.54, 0.74, dive));
      if (heat > 0.0) {
        float flames = noise(vec2(atan(q.x, -q.y) * 5.0 + 30.0, length(q) * 2.0 - dive * 40.0 + 60.0));
        heat *= smoothstep(0.35, 1.3, length(q / vec2(max(halfWidth, 0.6), 1.0))) * (0.45 + 0.55 * flames);
        color = mix(color, vec3(1.0, 0.46, 0.16), heat * 0.85);
      }
      gl_FragColor = vec4(color, 1.0);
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
  const view = {};
  for (const name of ["targetPoint", "anchor", "zoom", "dive", "ship", "center", "look", "halfWidth", "time"]) {
    view[name] = gl.getUniformLocation(program, name);
  }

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
      onReady();
    } catch {
      // file:// en algunos navegadores: me quedo con la imagen fija
    }
  });
  image.src = "img/gargantua.webp";

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    canvas.hidden = true;
  });

  return (seconds, { target, anchor, zoom, dive, ship, look, center, half }) => {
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
    gl.uniform2f(view.targetPoint, target.x, target.y);
    gl.uniform2f(view.anchor, anchor.x, anchor.y);
    gl.uniform1f(view.zoom, zoom);
    gl.uniform1f(view.dive, dive);
    gl.uniform1f(view.ship, ship);
    gl.uniform2f(view.center, center.x, center.y);
    gl.uniform2f(view.look, look.x, look.y);
    gl.uniform1f(view.halfWidth, half / (BLACK_HOLE.imageHeight / 2));
    gl.uniform1f(view.time, seconds % 3600);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.hidden = false;
  };
}
