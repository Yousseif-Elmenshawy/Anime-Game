// ============================================================
// 3D ANIME SHOOTER - Full Game Engine
// ============================================================

// ---- GLOBALS ----
let scene, camera, renderer, clock;
let player = { velocity: new THREE.Vector3(), speed: 8, height: 1.7 };
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false;
let isLocked = false;
let enemies = [];
let bullets = [];
let particles = [];
let score = 0;
let wave = 1;
let health = 100;
let maxHealth = 100;
let gameRunning = false;
let enemiesSpawned = 0;
let enemiesPerWave = 5;
let waveInProgress = false;
let killCount = 0;

// ---- WEAPONS ----
const weapons = {
    rifle: {
        name: 'Rifle', ammo: 30, maxAmmo: 30, damage: 20, fireRate: 100, spread: 0.02,
        sound: { freq: 800, dur: 0.08, type: 'square' }
    },
    pistol: {
        name: 'Pistol', ammo: 15, maxAmmo: 15, damage: 35, fireRate: 250, spread: 0.01,
        sound: { freq: 1200, dur: 0.06, type: 'square' }
    },
    shotgun: {
        name: 'Shotgun', ammo: 8, maxAmmo: 8, damage: 15, fireRate: 500, spread: 0.08,
        pellets: 6, sound: { freq: 400, dur: 0.15, type: 'sawtooth' }
    }
};
let currentWeapon = 'rifle';
let lastFireTime = 0;
let isReloading = false;

// ---- AUDIO ENGINE ----
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let masterGain = audioCtx.createGain();
masterGain.gain.value = 0.3;
masterGain.connect(audioCtx.destination);

// Music state
let musicPlaying = false;
let musicOscillators = [];
let musicInterval = null;

function initAudio() {
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playSound(params) {
    if (!params) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = params.type || 'square';
    osc.frequency.setValueAtTime(params.freq || 800, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (params.dur || 0.1));
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + (params.dur || 0.1));
}

function playReloadSound() {
    const dur = 0.6;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.linearRampToValueAtTime(600, audioCtx.currentTime + dur);
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + dur);
}

function playHitSound() {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, audioCtx.currentTime);
    osc.frequency.linearRampToValueAtTime(80, audioCtx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.15);
}

function playDamageSound() {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, audioCtx.currentTime);
    osc.frequency.linearRampToValueAtTime(50, audioCtx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.2);
}

function startMusic() {
    if (musicPlaying) return;
    musicPlaying = true;
    
    function playBeat() {
        if (!musicPlaying) return;
        const now = audioCtx.currentTime;
        
        // Bass
        const bass = audioCtx.createOscillator();
        const bg = audioCtx.createGain();
        bass.type = 'triangle';
        const notes = [110, 110, 130.81, 146.83, 110, 110, 130.81, 110];
        const note = notes[Math.floor(Math.random() * notes.length)];
        bass.frequency.setValueAtTime(note, now);
        bg.gain.setValueAtTime(0.15, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        bass.connect(bg);
        bg.connect(masterGain);
        bass.start(now);
        bass.stop(now + 0.3);
        musicOscillators.push(bass);
        
        // Melody
        if (Math.random() > 0.3) {
            const mel = audioCtx.createOscillator();
            const mg = audioCtx.createGain();
            mel.type = 'square';
            const melodyNotes = [220, 261.63, 329.63, 392, 349.23, 329.63, 293.66, 261.63];
            const mNote = melodyNotes[Math.floor(Math.random() * melodyNotes.length)];
            mel.frequency.setValueAtTime(mNote, now);
            mg.gain.setValueAtTime(0.06, now);
            mg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
            mel.connect(mg);
            mg.connect(masterGain);
            mel.start(now);
            mel.stop(now + 0.2);
            musicOscillators.push(mel);
        }
    }
    
    musicInterval = setInterval(playBeat, 300);
}

function stopMusic() {
    musicPlaying = false;
    if (musicInterval) clearInterval(musicInterval);
    musicOscillators.forEach(o => { try { o.stop(); } catch(e) {} });
    musicOscillators = [];
}

// ---- ENEMY TYPES ----
const enemyColors = [0xff3366, 0x66ff33, 0x33ccff, 0xffaa00, 0xff66ff];
const enemyNames = ['Neko Girl', 'Samurai Bot', 'Mecha Maid', 'Yandere Sniper', 'Cyber Ninja'];

// ---- INIT ----
function init() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a1a);
    scene.fog = new THREE.Fog(0x0a0a1a, 30, 70);
    
    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.y = player.height;
    
    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);
    
    clock = new THREE.Clock();
    
    // Lighting
    const ambient = new THREE.AmbientLight(0x222244, 0.4);
    scene.add(ambient);
    
    const dirLight = new THREE.DirectionalLight(0xffaa88, 0.8);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);
    
    const fillLight = new THREE.DirectionalLight(0x4488ff, 0.3);
    fillLight.position.set(-10, 10, -10);
    scene.add(fillLight);
    
    const hemiLight = new THREE.HemisphereLight(0x4488ff, 0xff4488, 0.4);
    scene.add(hemiLight);
    
    // Ground
    createGround();
    
    // Walls / Arena
    createArena();
    
    // Neon decorations
    createDecorations();
    
    // Events
    window.addEventListener('resize', onResize);
    document.addEventListener('click', onPointerClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.getElementById('start-btn').addEventListener('click', startGame);
    document.getElementById('restart-btn').addEventListener('click', restartGame);
    
    // Start screen
    document.getElementById('start-screen').style.display = 'flex';
    
    animate();
}

// ---- CREATE GROUND ----
function createGround() {
    const groundGeom = new THREE.PlaneGeometry(100, 100);
    const groundMat = new THREE.MeshStandardMaterial({
        color: 0x1a1a2e,
        roughness: 0.8,
        metalness: 0.2,
    });
    const ground = new THREE.Mesh(groundGeom, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    
    // Grid
    const gridHelper = new THREE.GridHelper(100, 40, 0xff3366, 0x3366ff);
    gridHelper.position.y = 0.05;
    scene.add(gridHelper);
}

// ---- CREATE ARENA ----
function createArena() {
    const wallMat = new THREE.MeshStandardMaterial({
        color: 0x16213e,
        roughness: 0.6,
        metalness: 0.3,
        transparent: true,
        opacity: 0.9
    });
    
    const wallPositions = [
        { pos: [0, 2, -25], size: [50, 4, 0.5] },
        { pos: [0, 2, 25], size: [50, 4, 0.5] },
        { pos: [-25, 2, 0], size: [0.5, 4, 50] },
        { pos: [25, 2, 0], size: [0.5, 4, 50] },
    ];
    
    wallPositions.forEach(w => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(...w.size), wallMat);
        wall.position.set(...w.pos);
        wall.castShadow = true;
        wall.receiveShadow = true;
        scene.add(wall);
        
        // Neon strip on walls
        const stripMat = new THREE.MeshStandardMaterial({
            color: 0xff3366,
            emissive: 0xff3366,
            emissiveIntensity: 0.3
        });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w.size[0] - 1, 0.05, 0.05), stripMat);
        strip.position.set(...w.pos);
        strip.position.y = 3.8;
        scene.add(strip);
    });
    
    // Center pillars
    for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const px = Math.cos(angle) * 8;
        const pz = Math.sin(angle) * 8;
        const pillarMat = new THREE.MeshStandardMaterial({
            color: 0x0f3460,
            emissive: 0x0f3460,
            emissiveIntensity: 0.1,
            roughness: 0.3,
            metalness: 0.7
        });
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 4, 8), pillarMat);
        pillar.position.set(px, 2, pz);
        pillar.castShadow = true;
        scene.add(pillar);
        
        // Glow ring
        const glowMat = new THREE.MeshStandardMaterial({
            color: 0x00d4ff,
            emissive: 0x00d4ff,
            emissiveIntensity: 0.5,
            transparent: true,
            opacity: 0.6
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.6, 16), glowMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(px, 0.1, pz);
        scene.add(ring);
    }
}

// ---- DECORATIONS ----
function createDecorations() {
    // Floating neon orbs
    for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const r = 12 + Math.random() * 8;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const y = 1.5 + Math.random() * 3;
        
        const color = enemyColors[i % enemyColors.length];
        const orbMat = new THREE.MeshStandardMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.8,
            transparent: true,
            opacity: 0.3
        });
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), orbMat);
        orb.position.set(x, y, z);
        orb.userData.floatSpeed = 0.5 + Math.random();
        orb.userData.floatOffset = Math.random() * Math.PI * 2;
        scene.add(orb);
    }
}

// ---- ENEMY CREATION ----
function createEnemy() {
    const typeIndex = Math.floor(Math.random() * enemyColors.length);
    const color = enemyColors[typeIndex];
    const name = enemyNames[typeIndex];
    
    const group = new THREE.Group();
    
    // Spawn position outside arena
    let x, z;
    const side = Math.floor(Math.random() * 4);
    switch(side) {
        case 0: x = (Math.random() - 0.5) * 40; z = -22; break;
        case 1: x = (Math.random() - 0.5) * 40; z = 22; break;
        case 2: x = -22; z = (Math.random() - 0.5) * 40; break;
        case 3: x = 22; z = (Math.random() - 0.5) * 40; break;
    }
    
    // Body
    const bodyMat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 0.2 + (wave * 0.02),
        roughness: 0.3,
        metalness: 0.5
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 1.2, 8), bodyMat);
    body.position.y = 0.6;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headMat = new THREE.MeshStandardMaterial({
        color: 0xffddaa,
        emissive: 0xffddaa,
        emissiveIntensity: 0.05,
        roughness: 0.4
    });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), headMat);
    head.position.y = 1.4;
    head.castShadow = true;
    group.add(head);
    
    // Anime eyes
    const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.5
    });
    const pupilMat = new THREE.MeshStandardMaterial({
        color: 0x000000
    });
    
    [-0.12, 0.12].forEach(offset => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
        eye.position.set(offset, 1.45, -0.25);
        group.add(eye);
        
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), pupilMat);
        pupil.position.set(offset, 1.44, -0.28);
        group.add(pupil);
    });
    
    // Weapon
    const wpnMat = new THREE.MeshStandardMaterial({
        color: 0x888888,
        metalness: 0.8,
        roughness: 0.3
    });
    const wpn = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.6), wpnMat);
    wpn.position.set(0.3, 0.4, -0.3);
    group.add(wpn);
    
    // Health bar
    const barBg = new THREE.Mesh(
        new THREE.PlaneGeometry(0.8, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x333333, side: THREE.DoubleSide })
    );
    barBg.position.y = 1.9;
    group.add(barBg);
    
    const hp = 30 + wave * 5;
    const barFill = new THREE.Mesh(
        new THREE.PlaneGeometry(0.78, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xff3366, side: THREE.DoubleSide })
    );
    barFill.position.y = 1.9;
    group.add(barFill);
    
    // Glow aura
    const auraMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.1,
        side: THREE.BackSide
    });
    const aura = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), auraMat);
    aura.position.y = 0.8;
    group.add(aura);
    
    group.position.set(x, 0, z);
    
    // Enemy data
    const enemyData = {
        group: group,
        hp: hp,
        maxHp: hp,
        speed: 2 + wave * 0.2,
        damage: 10 + wave * 2,
        attackCooldown: 0,
        attackRange: 2,
        barFill: barFill,
        aura: aura,
        name: name,
        color: color,
        alive: true,
        hitFlash: 0,
        spawnAnim: 0
    };
    
    // Spawn animation
    group.scale.set(0, 0, 0);
    
    scene.add(group);
    enemies.push(enemyData);
    enemiesSpawned++;
    
    // Spawn effect
    createParticles(group.position.clone(), color, 10, 0.5);
    playSound({ freq: 300, dur: 0.2, type: 'sine' });
    
    return enemyData;
}

// ---- PARTICLES ----
function createParticles(position, color, count, spread = 1) {
    const particleGeom = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    
    const c = new THREE.Color(color);
    
    for (let i = 0; i < count; i++) {
        positions[i * 3] = position.x + (Math.random() - 0.5) * spread;
        positions[i * 3 + 1] = position.y + (Math.random() - 0.5) * spread;
        positions[i * 3 + 2] = position.z + (Math.random() - 0.5) * spread;
        velocities.push({
            x: (Math.random() - 0.5) * 5,
            y: Math.random() * 5,
            z: (Math.random() - 0.5) * 5
        });
    }
    
    particleGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    const particleMat = new THREE.PointsMaterial({
        color: color,
        size: 0.1,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending
    });
    
    const particleSystem = new THREE.Points(particleGeom, particleMat);
    scene.add(particleSystem);
    
    particles.push({
        system: particleSystem,
        velocities: velocities,
        life: 1,
        count: count
    });
}

// ---- BULLET ----
function fireBullet() {
    const weapon = weapons[currentWeapon];
    const now = Date.now();
    if (now - lastFireTime < weapon.fireRate) return;
    if (isReloading) return;
    if (weapon.ammo <= 0) {
        reloadWeapon();
        return;
    }
    
    initAudio();
    weapon.ammo--;
    lastFireTime = now;
    updateAmmoUI();
    
    // Muzzle flash
    const flash = document.getElementById('muzzle-flash');
    flash.classList.remove('active');
    void flash.offsetWidth;
    flash.classList.add('active');
    
    // Sound
    playSound(weapon.sound);
    
    // Crosshair hit
    const crosshair = document.getElementById('crosshair');
    crosshair.classList.add('hit');
    setTimeout(() => crosshair.classList.remove('hit'), 80);
    
    // Raycast
    const center = new THREE.Vector2(0, 0);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(center, camera);
    
    // Add spread
    if (weapon.spread > 0) {
        raycaster.ray.direction.x += (Math.random() - 0.5) * weapon.spread;
        raycaster.ray.direction.y += (Math.random() - 0.5) * weapon.spread;
        raycaster.ray.direction.z += (Math.random() - 0.5) * weapon.spread;
        raycaster.ray.direction.normalize();
    }
    
    // Shotgun multiple pellets
    const pellets = weapon.pellets || 1;
    for (let p = 0; p < pellets; p++) {
        if (p > 0) {
            raycaster.setFromCamera(center, camera);
            raycaster.ray.direction.x += (Math.random() - 0.5) * weapon.spread;
            raycaster.ray.direction.y += (Math.random() - 0.5) * weapon.spread;
            raycaster.ray.direction.z += (Math.random() - 0.5) * weapon.spread;
            raycaster.ray.direction.normalize();
        }
        
        // Visual bullet
        createBulletTrail(raycaster.ray.origin.clone(), raycaster.ray.direction.clone());
        
        // Check enemy hits
        const enemyMeshes = enemies.filter(e => e.alive).map(e => {
            const meshes = [];
            e.group.children.forEach(child => {
                if (child.isMesh) meshes.push(child);
            });
            return meshes;
        }).flat();
        
        const intersects = raycaster.intersectObjects(enemyMeshes);
        
        if (intersects.length > 0) {
            const hitMesh = intersects[0].object;
            let hitEnemy = null;
            for (const e of enemies) {
                if (!e.alive) continue;
                if (e.group.children.includes(hitMesh) || e.group.children.some(c => c === hitMesh)) {
                    hitEnemy = e;
                    break;
                }
            }
            // Also check by proximity
            if (!hitEnemy) {
                const hitPoint = intersects[0].point;
                let closestDist = Infinity;
                for (const e of enemies) {
                    if (!e.alive) continue;
                    const dist = e.group.position.distanceTo(hitPoint);
                    if (dist < closestDist) {
                        closestDist = dist;
                        hitEnemy = e;
                    }
                }
                if (closestDist > 3) hitEnemy = null;
            }
            
            if (hitEnemy) {
                const damage = weapon.damage + (currentWeapon === 'shotgun' ? Math.floor(Math.random() * 10) : 0);
                hitEnemy.hp -= damage;
                hitEnemy.hitFlash = 0.2;
                
                // Update HP bar
                const hpPercent = Math.max(0, hitEnemy.hp / hitEnemy.maxHp);
                hitEnemy.barFill.scale.x = hpPercent;
                hitEnemy.barFill.position.x = -0.39 * (1 - hpPercent);
                
                // Hit particles
                createParticles(intersects[0].point, hitEnemy.color, 5, 0.2);
                
                if (hitEnemy.hp <= 0) {
                    killEnemy(hitEnemy);
                } else {
                    playHitSound();
                }
                
                addKillFeed(`Hit ${hitEnemy.name} (-${damage})`);
            } else {
                // Wall hit
                if (intersects.length > 0) {
                    createParticles(intersects[0].point, 0x00d4ff, 3, 0.1);
                }
            }
        }
    }
}

function createBulletTrail(origin, direction) {
    const trailGeom = new THREE.BufferGeometry();
    const end = origin.clone().add(direction.clone().multiplyScalar(30));
    const positions = new Float32Array([
        origin.x, origin.y, origin.z,
        end.x, end.y, end.z
    ]);
    trailGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    
    const trailMat = new THREE.LineBasicMaterial({
        color: 0xffaa00,
        transparent: true,
        opacity: 0.6,
        linewidth: 1
    });
    
    const trail = new THREE.Line(trailGeom, trailMat);
    scene.add(trail);
    
    bullets.push({
        line: trail,
        life: 0.1
    });
}

// ---- KILL ENEMY ----
function killEnemy(enemy) {
    if (!enemy.alive) return;
    enemy.alive = false;
    
    score += 10 + wave * 5;
    killCount++;
    updateScoreUI();
    
    // Death particles
    createParticles(enemy.group.position.clone(), enemy.color, 30, 1);
    
    // Death sound
    playSound({ freq: 200, dur: 0.3, type: 'sawtooth' });
    
    // Score popup
    addKillFeed(`💀 ${enemy.name} eliminated!`);
    
    // Remove enemy
    scene.remove(enemy.group);
    
    // Check wave
    checkWaveComplete();
}

// ---- WAVE SYSTEM ----
function startWave() {
    if (waveInProgress) return;
    waveInProgress = true;
    enemiesSpawned = 0;
    
    const enemyCount = enemiesPerWave + wave * 2;
    document.getElementById('wave-value').textContent = wave;
    
    addKillFeed(`=== WAVE ${wave} ===`);
    
    let spawned = 0;
    const spawnInterval = setInterval(() => {
        if (!gameRunning) { clearInterval(spawnInterval); return; }
        if (spawned >= enemyCount) {
            clearInterval(spawnInterval);
            return;
        }
        createEnemy();
        spawned++;
    }, 800);
}

function checkWaveComplete() {
    const alive = enemies.filter(e => e.alive);
    if (alive.length === 0 && waveInProgress) {
        waveInProgress = false;
        wave++;
        setTimeout(startWave, 2000);
    }
}

// ---- RELOAD ----
function reloadWeapon() {
    const weapon = weapons[currentWeapon];
    if (isReloading || weapon.ammo === weapon.maxAmmo) return;
    isReloading = true;
    playReloadSound();
    addKillFeed('🔄 Reloading...');
    
    setTimeout(() => {
        weapon.ammo = weapon.maxAmmo;
        isReloading = false;
        updateAmmoUI();
        addKillFeed('✅ Reloaded!');
    }, 800);
}

// ---- WEAPON SWITCH ----
function switchWeapon(weaponId) {
    if (isReloading) return;
    if (!weapons[weaponId]) return;
    currentWeapon = weaponId;
    document.getElementById('weapon-name').textContent = weapons[weaponId].name;
    updateAmmoUI();
    addKillFeed(`🔫 Switched to ${weapons[weaponId].name}`);
}

// ---- UI UPDATES ----
function updateHealthUI() {
    const fill = document.getElementById('health-fill');
    const text = document.getElementById('health-text');
    const percent = Math.max(0, health / maxHealth * 100);
    fill.style.width = percent + '%';
    text.textContent = Math.round(health);
    
    if (percent < 30) {
        fill.style.background = 'linear-gradient(90deg, #ff0000, #ff0040)';
    } else {
        fill.style.background = 'linear-gradient(90deg, #ff0040, #ff3366)';
    }
}

function updateAmmoUI() {
    const weapon = weapons[currentWeapon];
    document.getElementById('ammo-current').textContent = weapon.ammo;
    document.getElementById('ammo-max').textContent = weapon.maxAmmo;
}

function updateScoreUI() {
    document.getElementById('score-value').textContent = score;
}

// ---- KILL FEED ----
function addKillFeed(msg) {
    const feed = document.getElementById('kill-feed');
    const item = document.createElement('div');
    item.className = 'kill-feed-item';
    item.textContent = msg;
    feed.appendChild(item);
    
    setTimeout(() => {
        if (item.parentNode) item.remove();
    }, 3000);
}

// ---- PLAYER DAMAGE ----
function takeDamage(amount) {
    health -= amount;
    updateHealthUI();
    
    const overlay = document.getElementById('damage-overlay');
    overlay.classList.add('active');
    setTimeout(() => overlay.classList.remove('active'), 100);
    
    playDamageSound();
    
    if (health <= 0) {
        gameOver();
    }
}

// ---- GAME OVER ----
function gameOver() {
    gameRunning = false;
    document.exitPointerLock();
    stopMusic();
    document.getElementById('final-score').textContent = score;
    document.getElementById('final-wave').textContent = wave;
    document.getElementById('game-over-screen').style.display = 'flex';
}

// ---- RESTART ----
function restartGame() {
    // Clear enemies
    enemies.forEach(e => {
        if (e.group.parent) scene.remove(e.group);
    });
    enemies = [];
    
    // Clear bullets
    bullets.forEach(b => {
        if (b.line.parent) scene.remove(b.line);
    });
    bullets = [];
    
    // Clear particles
    particles.forEach(p => {
        if (p.system.parent) scene.remove(p.system);
    });
    particles = [];
    
    // Reset values
    health = maxHealth;
    score = 0;
    wave = 1;
    killCount = 0;
    enemiesSpawned = 0;
    waveInProgress = false;
    enemiesPerWave = 5;
    currentWeapon = 'rifle';
    weapons.rifle.ammo = 30;
    weapons.pistol.ammo = 15;
    weapons.shotgun.ammo = 8;
    isReloading = false;
    player.velocity.set(0, 0, 0);
    camera.position.set(0, player.height, 0);
    
    updateHealthUI();
    updateAmmoUI();
    updateScoreUI();
    document.getElementById('wave-value').textContent = 1;
    document.getElementById('weapon-name').textContent = 'Rifle';
    document.getElementById('game-over-screen').style.display = 'none';
    document.getElementById('kill-feed').innerHTML = '';
    
    startGame();
}

// ---- START GAME ----
function startGame() {
    initAudio();
    document.getElementById('start-screen').style.display = 'none';
    document.getElementById('game-over-screen').style.display = 'none';
    
    gameRunning = true;
    health = maxHealth;
    score = 0;
    wave = 1;
    enemiesSpawned = 0;
    waveInProgress = false;
    enemiesPerWave = 5;
    currentWeapon = 'rifle';
    killCount = 0;
    weapons.rifle.ammo = 30;
    weapons.pistol.ammo = 15;
    weapons.shotgun.ammo = 8;
    isReloading = false;
    player.velocity.set(0, 0, 0);
    camera.position.set(0, player.height, 0);
    
    // Clear old enemies
    enemies.forEach(e => { if (e.group.parent) scene.remove(e.group); });
    enemies = [];
    bullets.forEach(b => { if (b.line.parent) scene.remove(b.line); });
    bullets = [];
    particles.forEach(p => { if (p.system.parent) scene.remove(p.system); });
    particles = [];
    document.getElementById('kill-feed').innerHTML = '';
    
    updateHealthUI();
    updateAmmoUI();
    updateScoreUI();
    document.getElementById('wave-value').textContent = 1;
    document.getElementById('weapon-name').textContent = 'Rifle';
    
    // Start music
    startMusic();
    
    // Lock pointer
    renderer.domElement.requestPointerLock();
    
    // First wave
    setTimeout(startWave, 1000);
}

// ---- INPUT ----
function onPointerClick() {
    if (!isLocked && gameRunning) {
        renderer.domElement.requestPointerLock();
        return;
    }
    if (gameRunning && isLocked) {
        fireBullet();
    }
}

function onKeyDown(e) {
    switch(e.code) {
        case 'KeyW': moveForward = true; break;
        case 'KeyS': moveBackward = true; break;
        case 'KeyA': moveLeft = true; break;
        case 'KeyD': moveRight = true; break;
        case 'KeyR': if (gameRunning) reloadWeapon(); break;
        case 'Digit1': if (gameRunning) switchWeapon('rifle'); break;
        case 'Digit2': if (gameRunning) switchWeapon('pistol'); break;
        case 'Digit3': if (gameRunning) switchWeapon('shotgun'); break;
    }
}

function onKeyUp(e) {
    switch(e.code) {
        case 'KeyW': moveForward = false; break;
        case 'KeyS': moveBackward = false; break;
        case 'KeyA': moveLeft = false; break;
        case 'KeyD': moveRight = false; break;
    }
}

function onMouseMove(e) {
    if (!isLocked) return;
    camera.rotation.order = 'YXZ';
    camera.rotation.y -= e.movementX * 0.002;
    camera.rotation.x -= e.movementY * 0.002;
    camera.rotation.x = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, camera.rotation.x));
}

function onPointerLockChange() {
    isLocked = document.pointerLockElement === renderer.domElement;
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// ---- UPDATE ----
function update() {
    const delta = Math.min(clock.getDelta(), 0.05);
    
    if (!gameRunning) return;
    if (!isLocked) return;
    
    // Player movement
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    forward.y = 0;
    forward.normalize();
    
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    right.y = 0;
    right.normalize();
    
    const speed = player.speed * delta;
    const movement = new THREE.Vector3();
    
    if (moveForward) movement.add(forward);
    if (moveBackward) movement.sub(forward);
    if (moveRight) movement.add(right);
    if (moveLeft) movement.sub(right);
    
    if (movement.length() > 0) {
        movement.normalize().multiplyScalar(speed);
        player.velocity.lerp(movement, 0.2);
    } else {
        player.velocity.lerp(new THREE.Vector3(), 0.1);
    }
    
    // Apply movement with bounds
    const newPos = camera.position.clone().add(player.velocity);
    const bounds = 23;
    newPos.x = Math.max(-bounds, Math.min(bounds, newPos.x));
    newPos.z = Math.max(-bounds, Math.min(bounds, newPos.z));
    camera.position.copy(newPos);
    
    // Update enemies
    enemies.forEach(enemy => {
        if (!enemy.alive) return;
        
        // Spawn animation
        if (enemy.group.scale.x < 1) {
            enemy.group.scale.x = Math.min(1, enemy.group.scale.x + delta * 4);
            enemy.group.scale.y = Math.min(1, enemy.group.scale.y + delta * 4);
            enemy.group.scale.z = Math.min(1, enemy.group.scale.z + delta * 4);
            return;
        }
        
        // Move towards player
        const dir = new THREE.Vector3().copy(camera.position);
        dir.y = 0;
        dir.sub(enemy.group.position);
        const dist = dir.length();
        dir.normalize();
        
        if (dist > enemy.attackRange) {
            enemy.group.position.x += dir.x * enemy.speed * delta;
            enemy.group.position.z += dir.z * enemy.speed * delta;
        }
        
        // Face player
        enemy.group.lookAt(camera.position.x, enemy.group.position.y, camera.position.z);
        
        // Attack
        if (dist < enemy.attackRange) {
            enemy.attackCooldown -= delta;
            if (enemy.attackCooldown <= 0) {
                takeDamage(enemy.damage);
                enemy.attackCooldown = 1;
                
                // Attack flash
                enemy.hitFlash = 0.3;
            }
        }
        
        // Hit flash
        if (enemy.hitFlash > 0) {
            enemy.hitFlash -= delta;
            if (enemy.hitFlash > 0) {
                const flashIntensity = enemy.hitFlash / 0.2;
                enemy.group.children.forEach(child => {
                    if (child.isMesh && child.material && child.material.emissiveIntensity !== undefined) {
                        child.material.emissiveIntensity = flashIntensity * 2;
                    }
                });
            } else {
                enemy.group.children.forEach(child => {
                    if (child.isMesh && child.material && child.material.emissiveIntensity !== undefined) {
                        child.material.emissiveIntensity = 0.2;
                    }
                });
            }
        }
        
        // Aura pulse
        if (enemy.aura) {
            enemy.aura.material.opacity = 0.05 + Math.sin(Date.now() * 0.003) * 0.05;
        }
        
        // HP bar faces camera
        const bar = enemy.barFill;
        if (bar) {
            bar.lookAt(camera.position);
        }
    });
    
    // Update bullets
    bullets.forEach((b, i) => {
        b.life -= delta;
        b.line.material.opacity = Math.max(0, b.life / 0.1);
        if (b.life <= 0) {
            scene.remove(b.line);
            bullets.splice(i, 1);
        }
    });
    
    // Update particles
    particles.forEach((p, i) => {
        p.life -= delta * 2;
        if (p.life <= 0) {
            scene.remove(p.system);
            particles.splice(i, 1);
            return;
        }
        p.system.material.opacity = p.life;
        const positions = p.system.geometry.attributes.position.array;
        for (let j = 0; j < p.count; j++) {
            positions[j * 3] += p.velocities[j].x * delta;
            positions[j * 3 + 1] += p.velocities[j].y * delta - delta * 3;
            positions[j * 3 + 2] += p.velocities[j].z * delta;
        }
        p.system.geometry.attributes.position.needsUpdate = true;
    });
    
    // Animate decorations
    scene.children.forEach(child => {
        if (child.isMesh && child.userData.floatSpeed) {
            child.position.y += Math.sin(Date.now() * 0.001 * child.userData.floatSpeed + child.userData.floatOffset) * 0.001;
        }
    });
}

// ---- ANIMATION LOOP ----
function animate() {
    requestAnimationFrame(animate);
    update();
    renderer.render(scene, camera);
}

// ---- START ----
window.addEventListener('load', init);