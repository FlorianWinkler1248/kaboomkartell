/**
 * visualizer-shader — der eine Shader des Radio-Visualizers (WebGL1).
 *
 * Pate stand die Pult-Szene „lichtgeschwindigkeit": Sterne, die sich im
 * Warp zu Streifen ziehen und vom Fluchtpunkt nach außen schießen. Hier als
 * ein einziger billiger Vollflächen-Shader: keine Schleife, keine Textur,
 * keine Nachbearbeitung. Die Uniforms heißen wie im Pult (szenen/basis.js,
 * vollbildSzene): uRes, uPhase, uPuls, uBass, uEnergie, uTakt, uFarbe.
 *
 * Aufbau je Pixel:
 *  - Polarkoordinaten um die Bildmitte (eine Länge, ein atan, ein log);
 *  - der Winkel fällt in eine von 72 Spuren, je Spur drei Pseudo-Zufallswerte
 *    (je ein sin); auf der Spur läuft ein Streifen im log-Radius nach außen,
 *    Kopf hell, Schweif klingt ab (ein pow);
 *  - wie viele Spuren leuchten, folgt weich der Energie; die Breite der
 *    Streifen und das Leuchten am Fluchtpunkt folgen dem Bass (ein exp);
 *  - Ringe wandern einmal je Takt nach außen und atmen mit uPuls (ein cos);
 *  - Deckkraft und Auslauf nach unten sind feste Uniforms, also keine
 *    CSS-Deckkraft und keine CSS-Maske über einer Fläche, die sich in jedem
 *    Bild ändert.
 * Ausgabe vormultipliziert (premultipliedAlpha), Grund durchsichtig.
 */

export const VERTEX_SHADER = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform float uPhase;    // 0..1, Fluss; Spuren laufen in ganzen Vielfachen, also nahtlos
uniform float uPuls;     // 0..1, weiches Atmen über den Takt
uniform float uBass;     // 0..1, geglättet
uniform float uEnergie;  // 0..1, geglättet
uniform float uTakt;     // 0..1 innerhalb des Takts
uniform vec3 uFarbe;     // Akzentfarbe des Channels
uniform vec3 uFarbe2;    // Zweitfarbe für einzelne Spuren
uniform float uDeckkraft;
uniform float uAuslauf;  // Anteil der Höhe, über den es nach unten ausläuft (0 = aus)
uniform float uLeben;    // 0 Ruhe-Standbild, 1 läuft

const float SPUREN = 72.0;
const float TAU = 6.2831853;

float hash(float n) {
  return fract(sin(n * 78.233) * 4375.8545);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = min(uRes.x / uRes.y, 4.0);
  vec2 p = (uv - 0.5) * vec2(asp, 1.0);
  float r = length(p) + 0.0001;

  // Spur aus dem Winkel
  float a = atan(p.y, p.x) / TAU + 0.5;
  float s = a * SPUREN;
  float id = floor(s);
  float quer = abs(fract(s) - 0.5);
  float h1 = hash(id + 1.0);
  float h2 = hash(id + 23.0);
  float h3 = hash(id + 57.0);

  // Streifen im log-Radius: außen schneller, wie im Warp
  float z = log(r);
  float tempo = 1.0 + floor(h2 * 3.0);
  float q = fract(z * 0.55 - uPhase * tempo + h1);
  float streifen = pow(q, 7.0);

  float breite = 0.12 + 0.18 * uBass;
  float spur = 1.0 - smoothstep(breite * 0.4, breite, quer);
  float dichte = 0.35 + 0.45 * uEnergie;
  float an = smoothstep(h3 - 0.12, h3 + 0.12, dichte);
  float nahe = smoothstep(0.03, 0.22, r);

  float licht = streifen * spur * an * nahe * (0.55 + 0.3 * uPuls + 0.35 * uEnergie);

  // Fluchtpunkt
  float glut = exp(-r * r * 9.0) * (0.12 + 0.3 * uBass + 0.08 * uPuls);

  // Ringe, einmal je Takt nach außen
  float ring = pow(0.5 + 0.5 * cos((z * 1.6 - uTakt) * TAU), 8.0) * nahe * (0.04 + 0.08 * uPuls);

  vec3 farbe = mix(uFarbe, uFarbe2, step(0.82, h2) * 0.85);
  float hell = clamp(licht + glut + ring, 0.0, 1.0) * (0.55 + 0.45 * uLeben);

  float auslauf = uAuslauf > 0.0 ? smoothstep(0.0, uAuslauf, uv.y) : 1.0;
  float alpha = hell * uDeckkraft * auslauf;
  gl_FragColor = vec4(farbe * alpha, alpha);
}
`;
