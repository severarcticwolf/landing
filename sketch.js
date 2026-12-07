// sketch.js
// Интерактивная анимация фона: поле частиц с физикой, полностью написанное кодом.
// Без библиотек. Чистый Canvas 2D.

const canvas = document.getElementById('bg-canvas');
const ctx = canvas.getContext('2d');

let W = 0;
let H = 0;
let dpr = Math.min(window.devicePixelRatio || 1, 2);

// Мышь
const mouse = {
  x: -9999,
  y: -9999,
  active: false,
};

// Ударные волны от кликов
const waves = [];

// Конфигурация поля
const CONFIG = {
  count: 120,          // количество частиц (адаптивно)
  maxSpeed: 0.6,       // макс. собственная скорость дрейфа
  mouseRadius: 220,    // радиус влияния мыши
  mouseForce: 0.035,   // сила притяжения к мыши
  waveForce: 2.2,      // сила ударной волны
  linkDistance: 130,   // дистанция соединения линий
  particleRadius: 1.6,
};

let particles = [];

// ---------- Инициализация ----------

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Адаптивное количество частиц под площадь экрана
  const area = W * H;
  const target = Math.floor(area / 12000);
  CONFIG.count = Math.max(60, Math.min(220, target));

  // Пересоздаём частицы, сохраняя позиции при изменении размера
  if (particles.length === 0) {
    initParticles();
  } else {
    while (particles.length < CONFIG.count) particles.push(makeParticle());
    while (particles.length > CONFIG.count) particles.pop();
  }
}

function makeParticle() {
  const angle = Math.random() * Math.PI * 2;
  const speed = Math.random() * CONFIG.maxSpeed;
  return {
    x: Math.random() * W,
    y: Math.random() * H,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    baseSpeed: speed,
    r: CONFIG.particleRadius * (0.6 + Math.random() * 0.9),
    // индивидуальная фаза для мерцания
    phase: Math.random() * Math.PI * 2,
  };
}

function initParticles() {
  particles = [];
  for (let i = 0; i < CONFIG.count; i++) {
    particles.push(makeParticle());
  }
}

// ---------- Физика ----------

function updateParticles(dt) {
  const t = performance.now() * 0.001;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // 1. Собственный дрейф: плавное изменение направления через синус
    p.vx += Math.cos(t * 0.7 + p.phase) * 0.008;
    p.vy += Math.sin(t * 0.9 + p.phase) * 0.008;

    // 2. Притяжение к мыши
    if (mouse.active) {
      const dx = mouse.x - p.x;
      const dy = mouse.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < CONFIG.mouseRadius && dist > 0.001) {
        const strength = (1 - dist / CONFIG.mouseRadius);
        const force = strength * strength * CONFIG.mouseForce;
        p.vx += (dx / dist) * force * 60 * dt;
        p.vy += (dy / dist) * force * 60 * dt;
      }
    }

    // 3. Ударные волны от кликов
    for (let w = 0; w < waves.length; w++) {
      const wave = waves[w];
      const dx = p.x - wave.x;
      const dy = p.y - wave.y;
      const dist = Math.hypot(dx, dy);
      const ringDist = Math.abs(dist - wave.radius);
      if (ringDist < 40 && dist > 0.001) {
        const strength = (1 - ringDist / 40) * (1 - wave.age / wave.life);
        p.vx += (dx / dist) * CONFIG.waveForce * strength * 60 * dt;
        p.vy += (dy / dist) * CONFIG.waveForce * strength * 60 * dt;
      }
    }

    // 4. Ограничение скорости
    const speed = Math.hypot(p.vx, p.vy);
    const maxAllowed = CONFIG.maxSpeed * 4;
    if (speed > maxAllowed) {
      p.vx = (p.vx / speed) * maxAllowed;
      p.vy = (p.vy / speed) * maxAllowed;
    }

    // 5. Трение, чтобы частицы не разгонялись бесконечно
    p.vx *= 0.985;
    p.vy *= 0.985;

    // 6. Движение
    p.x += p.vx * 60 * dt;
    p.y += p.vy * 60 * dt;

    // 7. Заворачивание за края экрана (тороидальная топология)
    if (p.x < -20) p.x = W + 20;
    if (p.x > W + 20) p.x = -20;
    if (p.y < -20) p.y = H + 20;
    if (p.y > H + 20) p.y = -20;
  }
}

// ---------- Отрисовка ----------

function draw() {
  // Полупрозрачная заливка создаёт шлейф от движения
  ctx.fillStyle = 'rgba(10, 10, 15, 0.22)';
  ctx.fillRect(0, 0, W, H);

  // Соединения частиц линиями
  for (let i = 0; i < particles.length; i++) {
    const a = particles[i];
    for (let j = i + 1; j < particles.length; j++) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distSq = dx * dx + dy * dy;
      const maxDist = CONFIG.linkDistance;
      if (distSq < maxDist * maxDist) {
        const dist = Math.sqrt(distSq);
        const alpha = (1 - dist / maxDist) * 0.28;
        ctx.strokeStyle = `rgba(108, 140, 255, ${alpha})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  // Соединение частиц с мышью (эффект «магнита»)
  if (mouse.active) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      if (dist < CONFIG.mouseRadius * 0.7) {
        const alpha = (1 - dist / (CONFIG.mouseRadius * 0.7)) * 0.5;
        ctx.strokeStyle = `rgba(167, 139, 250, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mouse.x, mouse.y);
        ctx.stroke();
      }
    }
  }

  // Сами частицы
  const t = performance.now() * 0.001;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // Мерцание
    const flicker = 0.75 + Math.sin(t * 2 + p.phase) * 0.25;

    // Цвет: голубой у краёв, фиолетовый у мыши
    let color = `rgba(140, 170, 255, ${0.7 * flicker})`;
    if (mouse.active) {
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      if (dist < CONFIG.mouseRadius) {
        const glow = 1 - dist / CONFIG.mouseRadius;
        const r = Math.round(140 + glow * 80);
        const g = Math.round(170 + glow * 40);
        const b = 255;
        color = `rgba(${r}, ${g}, ${b}, ${0.7 + glow * 0.3})`;
      }
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ударные волны: рисуем кольца
  for (let w = waves.length - 1; w >= 0; w--) {
    const wave = waves[w];
    const progress = wave.age / wave.life;
    if (progress >= 1) {
      waves.splice(w, 1);
      continue;
    }
    const alpha = (1 - progress) * 0.6;
    ctx.strokeStyle = `rgba(167, 139, 250, ${alpha})`;
    ctx.lineWidth = 2 * (1 - progress);
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ---------- Главный цикл ----------

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Обновляем волны
  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    w.age += dt;
    w.radius += w.speed * dt;
  }

  updateParticles(dt);
  draw();

  requestAnimationFrame(loop);
}

// ---------- События ----------

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.active = true;
});

window.addEventListener('mouseleave', () => {
  mouse.active = false;
});

window.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
  }
}, { passive: true });

window.addEventListener('touchend', () => {
  mouse.active = false;
});

window.addEventListener('click', (e) => {
  waves.push({
    x: e.clientX,
    y: e.clientY,
    radius: 0,
    speed: 600,
    age: 0,
    life: 1.2,
  });
});

window.addEventListener('touchstart', (e) => {
  if (e.touches.length > 0) {
    waves.push({
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      radius: 0,
      speed: 600,
      age: 0,
      life: 1.2,
    });
  }
}, { passive: true });

// ---------- Старт ----------

resize();
requestAnimationFrame(loop);