// Every pixel of the game world: space, star, planets, station, pods, rocks,
// ship, particles and the rescue beam. No shadowBlur anywhere in the loop — glow is
// layered radial gradients and additive particles, which stay fast at 60 FPS.
import { PLANETS, STAR, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    offsetX = (canvas.width - VIEW.width * scale) / 2;
    offsetY = (canvas.height - VIEW.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function drawBackground(state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, '#070b1e');
    gradient.addColorStop(0.55, '#0d1330');
    gradient.addColorStop(1, '#120e2e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Nebulae: three slow, faint colour washes so space is never flat black.
    const nebulae = [
      { x: 150, y: 110, r: 190, color: 'rgba(88, 60, 180, 0.16)' },
      { x: 830, y: 430, r: 210, color: 'rgba(20, 110, 140, 0.14)' },
      { x: 760, y: 80, r: 150, color: 'rgba(180, 60, 110, 0.10)' },
    ];
    for (const nebula of nebulae) {
      const glow = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }

    // Stars twinkle on the mission clock and drift in parallax against the
    // ship, so the field has depth: far stars barely move, near stars do.
    for (const star of state.stars) {
      const parallax = star.layer === 0 ? 0.012 : 0.03;
      const sx = (((star.x - state.ship.x * parallax) % VIEW.width) + VIEW.width) % VIEW.width;
      const sy = (((star.y - state.ship.y * parallax) % VIEW.height) + VIEW.height) % VIEW.height;
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * star.speed + star.phase);
      ctx.globalAlpha = star.layer === 0 ? 0.5 * twinkle + 0.2 : 0.65 * twinkle + 0.35;
      ctx.fillStyle = star.layer === 0 ? '#aebaff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawOrbitRings() {
    ctx.strokeStyle = 'rgba(140, 160, 255, 0.10)';
    ctx.lineWidth = 1;
    for (const planet of PLANETS) {
      ctx.beginPath();
      ctx.ellipse(STAR.x, STAR.y, planet.orbit, planet.orbit * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawStar(state) {
    // Layered glow: a wide faint halo, a closer hot halo, then the burning core.
    const halo = ctx.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 3.2);
    halo.addColorStop(0, 'rgba(255, 170, 60, 0.35)');
    halo.addColorStop(0.5, 'rgba(255, 120, 40, 0.12)');
    halo.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(STAR.x, STAR.y, STAR.radius * 3.2, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(STAR.x - 10, STAR.y - 12, 4, STAR.x, STAR.y, STAR.radius);
    body.addColorStop(0, '#fff6c8');
    body.addColorStop(0.55, '#ffb347');
    body.addColorStop(1, '#ff6a1a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(STAR.x, STAR.y, STAR.radius, 0, Math.PI * 2);
    ctx.fill();
    // Slow solar flares: two arcs that breathe with the mission clock.
    ctx.strokeStyle = 'rgba(255, 200, 90, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i += 1) {
      const a0 = state.time * 0.25 + i * Math.PI;
      ctx.beginPath();
      ctx.arc(STAR.x, STAR.y, STAR.radius + 6 + 3 * Math.sin(state.time * 0.9 + i * 2), a0, a0 + 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 236, 180, 0.9)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VEYRA', STAR.x, STAR.y + STAR.radius + 16);
  }

  function drawPlanet(state, planet, position) {
    const { x, y } = position;
    const r = planet.radius;
    // Day side faces the star: a light pool offset toward Veyra over a dark disc.
    const dx = STAR.x - x;
    const dy = STAR.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const lightX = x + (dx / d) * r * 0.35;
    const lightY = y + (dy / d) * r * 0.35;
    const shade = ctx.createRadialGradient(lightX, lightY, r * 0.1, x, y, r * 1.05);
    shade.addColorStop(0, planet.color);
    shade.addColorStop(0.65, planet.color);
    shade.addColorStop(1, planet.dark);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Surface detail, one mark per kind so each world reads as a place.
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (planet.detail === 'rings') {
      ctx.strokeStyle = 'rgba(230, 210, 255, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.45, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else if (planet.detail === 'craters') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      for (const [cx, cy, cr] of [[-0.3, -0.2, 0.28], [0.35, 0.25, 0.2], [0.1, -0.45, 0.16]]) {
        ctx.beginPath();
        ctx.arc(x + cx * r, y + cy * r, cr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (planet.detail === 'lava') {
      ctx.fillStyle = 'rgba(255, 220, 120, 0.85)';
      for (const [cx, cy, cr] of [[-0.35, 0.1, 0.14], [0.3, -0.3, 0.11], [0.05, 0.4, 0.12]]) {
        ctx.beginPath();
        ctx.arc(x + cx * r, y + cy * r, cr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (planet.detail === 'ice') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.72, r * 0.8, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.75, r * 0.6, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Ocean, jungle, desert: a couple of soft darker swirls.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y + r * 0.15, r * 0.55, r * 0.28, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + r * 0.35, y - r * 0.35, r * 0.4, r * 0.2, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Rescued worlds wear a gold ring and a check.
    if (planet.rescued) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', x, y - r - 8);
    }

    // The planet's rover, parked on the surface: a tiny six-wheeled rig with
    // an antenna. During a rescue it drives to the beam point; the rest of
    // the time it waits where the crew left it.
    const roverX = x + Math.cos(planet.roverAngle) * (r + 1);
    const roverY = y + Math.sin(planet.roverAngle) * (r + 1);
    ctx.save();
    ctx.translate(roverX, roverY);
    ctx.rotate(planet.roverAngle + Math.PI / 2);
    ctx.fillStyle = '#d7dee8';
    ctx.fillRect(-4, -2.5, 8, 5);
    ctx.fillStyle = '#2b3a6b';
    ctx.fillRect(-4, -3.5, 3, 2);
    ctx.fillStyle = '#1a2233';
    ctx.beginPath();
    ctx.arc(-2.5, 3, 1.4, 0, Math.PI * 2);
    ctx.arc(2.5, 3, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(3, -2.5);
    ctx.lineTo(5, -6);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = planet.rescued ? '#ffd76a' : 'rgba(232, 236, 255, 0.85)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name, x, y + r + 13);
    ctx.fillStyle = 'rgba(160, 175, 220, 0.75)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(planet.rescued ? 'RESCUED' : `${planet.crew} CREW · ${planet.value} SALVAGE`, x, y + r + 25);
  }

  function drawStation(state, position) {
    const { x, y } = position;
    // Docking halo so the player can see the refuel zone at a glance.
    ctx.strokeStyle = state.docked ? 'rgba(110, 231, 255, 0.8)' : 'rgba(110, 231, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.time * 0.4);
    ctx.fillStyle = '#cfe6ff';
    ctx.fillRect(-11, -3, 22, 6);
    ctx.fillRect(-3, -11, 6, 22);
    ctx.fillStyle = '#6ee7ff';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(232, 236, 255, 0.85)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HAVEN STATION', x, y + 58);
  }

  function drawPods(state) {
    for (const pod of state.pods) {
      if (pod.taken) continue;
      const pulse = 1 + 0.18 * Math.sin(state.time * 3 + pod.phase);
      const glow = ctx.createRadialGradient(pod.x, pod.y, 0, pod.x, pod.y, 16 * pulse);
      glow.addColorStop(0, 'rgba(110, 231, 255, 0.5)');
      glow.addColorStop(1, 'rgba(110, 231, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pod.x, pod.y, 16 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(pod.x, pod.y);
      ctx.rotate(state.time * 0.8 + pod.phase);
      ctx.fillStyle = '#8ef1ff';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 7);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(190, 240, 255, 0.9)';
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('He-3', pod.x, pod.y + 18);
    }
  }

  function drawAsteroids(state, world) {
    for (const asteroid of state.asteroids) {
      const pos = world.asteroidPosition(asteroid);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(asteroid.rotation);
      ctx.fillStyle = '#6b7280';
      ctx.strokeStyle = '#3f4550';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < asteroid.verts.length; i += 1) {
        const angle = (i / asteroid.verts.length) * Math.PI * 2;
        const r = asteroid.size * asteroid.verts[i];
        if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawRescueBeam(state) {
    if (!state.beam) return;
    const planet = state.beam.planet;
    const pos = { x: STAR.x + planet.orbit * Math.cos(planet.angle), y: STAR.y + planet.orbit * 0.92 * Math.sin(planet.angle) };
    const ship = state.ship;
    // Beam from ship to the crew below, then an expanding ring and a progress arc.
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const progress = state.beam.progress;
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 10, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 10 + progress * 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`RESCUING ${Math.round(progress * 100)}%`, pos.x, pos.y - planet.radius - 18);
  }

  function drawShip(state) {
    const ship = state.ship;
    // Blink while invulnerable after a hit — the player sees the grace period.
    if (state.invulnerable > 0 && Math.floor(state.time * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      // A hot glow behind the flame so thrust reads even at a glance.
      const glow = ctx.createRadialGradient(-14, 0, 0, -14, 0, 26);
      glow.addColorStop(0, 'rgba(255, 150, 50, 0.5)');
      glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(-14, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      // Flame: two flickering triangles, orange outside, yellow core.
      const flicker = 1 + 0.25 * Math.sin(state.time * 42);
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-10 - 16 * flicker, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-10 - 10 * flicker, 0);
      ctx.lineTo(-10, 3);
      ctx.closePath();
      ctx.fill();
    }
    // The Kestrel: one dart silhouette — nose, swept wings, cockpit.
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-9, -8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b3a6b';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6ee7ff';
    ctx.beginPath();
    ctx.arc(4, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(state) {
    // Additive glow: particles bloom over the dark field without any blur pass.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of state.particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * (0.6 + 0.4 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    draw(state, world, screen) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      // Screen shake after a hit: a small random offset that dies with shake.
      if (state.shake > 0) {
        const magnitude = state.shake * 14;
        ctx.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
      }
      drawBackground(state);
      drawOrbitRings();
      drawStar(state);
      for (const planet of state.planets) {
        const pos = world.planetPosition(planet);
        drawPlanet(state, planet, pos);
      }
      drawStation(state, world.stationPosition());
      drawPods(state);
      drawAsteroids(state, world);
      drawRescueBeam(state);
      drawShip(state);
      drawParticles(state);
      // Vignette: darkened corners focus the eye on the system, cinema-style.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const vignette = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.42,
        canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.72,
      );
      vignette.addColorStop(0, 'rgba(2, 4, 12, 0)');
      vignette.addColorStop(1, 'rgba(2, 4, 12, 0.38)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    },
  };
}
