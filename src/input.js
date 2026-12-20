export class FloatingJoystick {
  constructor(container) {
    this.container = container;
    this.baseEl = document.getElementById('joystick-base');
    this.knobEl = document.getElementById('joystick-knob');
    this.hintEl = document.getElementById('drag-hint');

    this.active = false;
    this.pointerId = null;
    this.originX = 0;
    this.originY = 0;
    this.maxRadius = 48;

    this.vecX = 0;
    this.vecZ = 0;

    // PCテスト用のキーボード補助入力
    this.keys = new Set();

    this._bindEvents();
  }

  _bindEvents() {
    this.container.addEventListener('pointerdown', (e) => {
      if (this.active) return;
      this.active = true;
      this.pointerId = e.pointerId;
      this.originX = e.clientX;
      this.originY = e.clientY;
      this.vecX = 0;
      this.vecZ = 0;

      if (this.hintEl) {
        this.hintEl.classList.add('fade-out');
      }

      this.baseEl.style.left = `${this.originX}px`;
      this.baseEl.style.top = `${this.originY}px`;
      this.knobEl.style.transform = 'translate(0px, 0px)';
      this.baseEl.classList.remove('hidden');

      try {
        this.container.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.container.addEventListener('pointermove', (e) => {
      if (!this.active || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.originX;
      const dy = e.clientY - this.originY;
      const dist = Math.hypot(dx, dy);

      if (dist < 4) {
        this.vecX = 0;
        this.vecZ = 0;
        this.knobEl.style.transform = 'translate(0px, 0px)';
        return;
      }

      const clamped = Math.min(dist, this.maxRadius);
      const nx = dx / dist;
      const ny = dy / dist;

      this.knobEl.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
      const strength = clamped / this.maxRadius;
      this.vecX = nx * strength;
      this.vecZ = ny * strength;
    });

    const endDrag = (e) => {
      if (!this.active || e.pointerId !== this.pointerId) return;
      this.active = false;
      this.pointerId = null;
      this.vecX = 0;
      this.vecZ = 0;
      this.baseEl.classList.add('hidden');
    };

    this.container.addEventListener('pointerup', endDrag);
    this.container.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (this.hintEl) this.hintEl.classList.add('fade-out');
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  getMoveVector() {
    if (this.active) {
      return { x: this.vecX, z: this.vecZ };
    }

    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;

    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      return { x: kx / len, z: kz / len };
    }

    return { x: 0, z: 0 };
  }
}
