// Página de cámara del Escáner EAN → SKU.
// Solo lee códigos de barra y los envía a la app de Apps Script que la abrió.
// No contiene maestro, usuarios ni SKUs. No usa CDN: el lector principal es el nativo de Chrome
// (BarcodeDetector) y el respaldo es una copia de html5-qrcode 2.3.8 alojada en este repositorio.
(function () {
  'use strict';

  const ORIGEN_APP = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/;   // iframe de la web app de Apps Script
  const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
  const $ = id => document.getElementById(id);
  const app = window.opener;
  let origenApp = null, cola = [], seq = 0, ultimo = { c: '', t: 0 }, audio = null, flujo = null, activo = false;

  function estado(clase, txt) { const e = $('estado'); e.className = clase; e.textContent = txt; }

  function sonido(ok) {
    try {
      if (navigator.vibrate) navigator.vibrate(ok ? 60 : [80, 60, 80]);
      if (!audio) return;
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = ok ? 1200 : 300; g.gain.value = 0.15;
      o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + (ok ? 0.08 : 0.25));
    } catch (e) {}
  }

  // ---------- Comunicación con la app ----------
  function enviar(codigo) {
    const msg = { tipo: 'escaneo', id: ++seq, codigo };
    if (origenApp) app.postMessage(msg, origenApp);
    else cola.push(msg);
  }

  function conectar() {
    if (!app || app.closed) {
      estado('err', 'Abre esta página desde la app "Escáner EAN → SKU".');
      $('btnIniciar').disabled = true;
      return;
    }
    try { app.postMessage({ tipo: 'listo' }, '*'); } catch (e) {}   // sin datos: solo anuncia que está lista
  }

  window.addEventListener('message', e => {
    if (e.source !== app || !ORIGEN_APP.test(e.origin)) return;
    const m = e.data || {};
    if (m.tipo === 'hola') {
      origenApp = e.origin;
      $('total').textContent = String(Number(m.total) || 0);
      if ($('estado').textContent === 'Esperando…' || $('estado').textContent === 'Conectando con la app…') {
        estado('', 'Conectado. Apunta al código de barras.');
      }
      cola.splice(0).forEach(x => app.postMessage(x, origenApp));
    } else if (m.tipo === 'resultado') {
      $('total').textContent = String(Number(m.total) || 0);
      estado(m.ok ? 'ok' : 'err', String(m.texto || '').slice(0, 120));
      sonido(!!m.ok);
    }
  });

  function alLeer(txt) {
    const c = String(txt).trim().toUpperCase().slice(0, 64);
    const ahora = Date.now();
    if (!c || (c === ultimo.c && ahora - ultimo.t < 2000)) return;   // la cámara lee el mismo código varias veces por segundo
    ultimo = { c, t: ahora };
    enviar(c);
  }

  // ---------- Lector nativo (principal) ----------
  async function iniciarNativo() {
    const soportados = await BarcodeDetector.getSupportedFormats();
    const formats = FORMATOS.filter(f => soportados.includes(f));
    if (!formats.length) throw new Error('sin-formatos');
    const detector = new BarcodeDetector({ formats });

    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    const video = $('video');
    video.srcObject = flujo;
    await video.play();
    activo = true;

    const ciclo = async () => {
      if (!activo) return;
      try {
        if (video.readyState >= 2) {
          const r = await detector.detect(video);
          if (r.length) alLeer(r[0].rawValue);
        }
      } catch (e) {}
      setTimeout(ciclo, 120);
    };
    ciclo();
  }

  // ---------- Respaldo: html5-qrcode alojada en este repositorio ----------
  // Huella SRI de html5-qrcode 2.3.8 (archivo oficial de npm). El navegador rechaza cualquier copia alterada.
  const SRI = 'sha384-c9d8RFSL+u3exBOJ4Yp3HUJXS4znl9f+z66d1y54ig+ea249SpqR+w1wyvXz/lk+';
  const FUENTES = [
    'html5-qrcode.min.js',                                                   // 1) copia en este repositorio
    'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js'   // 2) última contingencia: CDN, verificado con SRI
  ];

  function cargarScript(src) {
    return new Promise((ok, fallo) => {
      const sc = document.createElement('script');
      sc.src = src;
      sc.integrity = SRI;
      sc.crossOrigin = 'anonymous';
      sc.onload = ok;
      sc.onerror = () => { sc.remove(); fallo(new Error('no cargó ' + src)); };
      document.head.appendChild(sc);
    });
  }

  async function cargarRespaldo() {
    if (window.Html5Qrcode) return;
    for (const src of FUENTES) {
      try { await cargarScript(src); if (window.Html5Qrcode) return; } catch (e) {}
    }
    throw new Error('No se pudo cargar el lector de respaldo.');
  }

  async function iniciarRespaldo() {
    await cargarRespaldo();
    $('video').classList.add('oculto');
    $('guia').classList.add('oculto');
    $('reader').classList.remove('oculto');
    const F = window.Html5QrcodeSupportedFormats;
    const qr = new window.Html5Qrcode('reader', {
      formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128],
      verbose: false
    });
    await qr.start(
      { facingMode: 'environment' },
      { fps: 12, qrbox: (w, h) => ({ width: Math.max(50, Math.floor(w * 0.9)), height: Math.max(50, Math.floor(Math.min(w, h) * 0.45)) }) },
      alLeer,
      () => {}
    );
  }

  async function iniciar() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    $('btnIniciar').disabled = true;
    $('inicio').classList.add('oculto');
    $('visor').classList.remove('oculto');
    try {
      if ('BarcodeDetector' in window) {
        try { await iniciarNativo(); }
        catch (e) {
          if (e && e.name === 'NotAllowedError') throw e;   // permiso denegado: el respaldo tampoco servirá
          await iniciarRespaldo();
        }
      } else {
        await iniciarRespaldo();
      }
      if (!origenApp) estado('', 'Conectando con la app…');
    } catch (err) {
      $('visor').classList.add('oculto');
      $('inicio').classList.remove('oculto');
      $('btnIniciar').disabled = false;
      $('msgInicio').textContent = 'No se pudo abrir la cámara. Revisa el permiso de cámara de Chrome para este sitio.';
      estado('err', String((err && err.message) || err).slice(0, 120));
    }
  }

  function terminar() {
    activo = false;
    if (flujo) flujo.getTracks().forEach(t => t.stop());
    window.close();   // vuelve a la pestaña de la app
    setTimeout(() => estado('', 'Ya puedes volver a la pestaña de la app.'), 300);
  }

  $('btnIniciar').addEventListener('click', iniciar);
  $('btnTerminar').addEventListener('click', terminar);

  conectar();
  const reintento = setInterval(() => { if (origenApp) clearInterval(reintento); else conectar(); }, 1500);
})();
