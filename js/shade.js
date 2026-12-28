// Shadow that comes off things: ragged wisps of dark pixels that rise and fall apart, and a pool of it that creeps
// over the floor. The Rotstitch Doll's golem uses it. Looks only, every client makes its own.
// One `Shade` is one draw call however many wisps it holds. All of them share one shader, compiled behind the
// loading screen (`Magic.boards` keeps one in the scene).
class Shade {
    // parent: what space it lives in, max: wisps at once, cell: the size of a pixel in metres.
    constructor(parent, max, cell) {
        this.max = max;
        this.live = [];
        this.acc = 0;
        const g = this.geo = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const attr = name => {
            const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
            g.setAttribute(name, a);
            return a;
        };
        this.at = attr('at');       // x, y, z, size
        this.how = attr('how');     // age 0..1 (a pool: seconds), seed, 1 for a pool, how solid it is
        g.instanceCount = 0;
        this.mesh = new THREE.Mesh(g, Shade.material(cell));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 1;
        this.mesh.visible = false;
        this.mesh.raycast = () => {};
        parent.add(this.mesh);
    }

    static material(cell) {
        return new THREE.ShaderMaterial({
            uniforms: { cell: { value: cell } },
            vertexShader: `
                attribute vec4 at; attribute vec4 how;
                varying vec2 vUv; varying vec4 vHow; varying vec2 vPix;
                uniform float cell;
                void main() {
                    vHow = how;
                    vUv = vec2(position.x + 0.5, position.y);
                    if (how.z > 0.5) {
                        vPix = vec2(at.w / cell);
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(at.xyz + vec3(position.x, 0.0, 0.5 - position.y) * at.w, 1.0);
                        return;
                    }
                    // Turned to the camera, tips up.
                    vec2 size = at.w * vec2(0.62, 1.0 + 0.5 * how.x);
                    vPix = size / cell;
                    vec2 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy;
                    up = normalize(up + vec2(0.0, 0.05));
                    vec4 p = modelViewMatrix * vec4(at.xyz, 1.0);
                    float k = length(modelViewMatrix[0].xyz);
                    p.xy += k * (vec2(up.y, -up.x) * position.x * size.x + up * (position.y - 0.3) * size.y);
                    gl_Position = projectionMatrix * p;
                }`,
            fragmentShader: `
                varying vec2 vUv; varying vec4 vHow; varying vec2 vPix;
                float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
                float noise(vec2 p) {
                    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
                }
                void main() {
                    vec2 n = max(floor(vPix + 0.5), vec2(3.0));
                    vec2 p = (floor(vUv * n) + 0.5) / n;
                    float seed = vHow.y * 37.0;
                    float v;
                    if (vHow.z > 0.5) {
                        // Fingers of shadow that reach out over the floor and draw back.
                        vec2 q = (p - 0.5) * 2.0;
                        float r = length(q);
                        vec2 d = q / max(r, 0.001);
                        float reach = 0.42 + 0.62 * noise(d * 2.7 + vec2(seed, vHow.x * 0.35)) * noise(d * 6.0 + vec2(vHow.x * 0.5, seed)) + 0.12 * noise(d * 9.0 + seed);
                        v = reach - r + 0.16 * (noise(p * 11.0 - d * vHow.x * 0.8 + seed) - 0.5);
                    } else {
                        // A tongue that sways more toward its tip and is eaten away as it ages.
                        float x = p.x - 0.5 + (noise(vec2(p.y * 2.6 - vHow.x * 2.2, seed)) - 0.5) * 0.7 * p.y;
                        float wide = 0.4 * sqrt(clamp(p.y * 6.0, 0.0, 1.0)) * (1.0 - 0.85 * p.y);
                        v = 1.0 - abs(x) / max(wide, 0.001) + 1.1 * (noise(p * vec2(5.0, 4.0) + vec2(seed, -vHow.x * 3.0)) - 0.5);
                        v = min(v, 1.0) - mix(0.1, 1.25, vHow.x * vHow.x);
                    }
                    if (v < 0.0) discard;
                    vec3 c = v > 0.4 ? vec3(0.051, 0.055, 0.067) : v > 0.16 ? vec3(0.110, 0.118, 0.133) : vec3(0.204, 0.216, 0.239);
                    gl_FragColor = vec4(c, vHow.w * (v > 0.16 ? 0.85 : 0.5));
                }`,
            transparent: true, depthWrite: false
        });
    }

    // How many to make this frame at `n` a second (fewer at lower particle settings).
    due(n, dt) {
        this.acc = Math.min(8, this.acc + n * dt * (0.4 + 0.6 * DETAIL.particles));
        const k = Math.floor(this.acc);
        this.acc -= k;
        return k;
    }

    wisp(x, y, z, vx, vy, vz, size, life, solid = 1) {
        if (this.live.length < this.max - CONFIG.maxPlayers) {
            this.live.push({ x, y, z, vx, vy, vz, size, life, solid, t: 0, seed: Math.random() });
        }
    }

    // pools: [{ x, y, z, size, t, seed, solid }], given anew every frame.
    update(dt, pools) {
        const [A, H] = [this.at.array, this.how.array];
        let n = 0;
        const put = (o, size, age, pool) => {
            if (n < this.max) {
                A.set([o.x, o.y, o.z, size], n * 4);
                H.set([age, o.seed, pool, o.solid], n * 4);
                n++;
            }
        };
        for (const o of pools || []) {
            put(o, o.size, o.t, 1);
        }
        const slow = Math.exp(-1.2 * dt);
        this.live = this.live.filter(o => {
            o.t += dt;
            o.x += o.vx * dt;
            o.y += o.vy * dt;
            o.z += o.vz * dt;
            o.vx *= slow;
            o.vz *= slow;
            const k = o.t / o.life;
            if (k < 1) {
                put(o, o.size * (0.45 + 0.55 * Math.min(1, k / 0.25)), k, 0);
            }
            return k < 1;
        });
        this.geo.instanceCount = n;
        this.mesh.visible = n > 0;
        if (n) {
            for (const a of [this.at, this.how]) {
                a.updateRange.count = n * 4;
                a.needsUpdate = true;
            }
        }
    }

    clear() {
        this.live.length = 0;
        this.geo.instanceCount = 0;
        this.mesh.visible = false;
    }

    dispose() {
        this.mesh.parent && this.mesh.parent.remove(this.mesh);
        this.geo.dispose();
        this.mesh.material.dispose();
    }
}
