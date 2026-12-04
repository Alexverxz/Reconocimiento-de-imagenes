// ============================================================================
// PRÁCTICA 2: RECONOCIMIENTO Y CARACTERÍSTICAS DE IMÁGENES
// Archivo: script.js
// ============================================================================

let modeloCoco = null;
let imagenesAnalizadas = [];

// Traducción de etiquetas comunes de COCO-SSD al español
const TRADUCCIONES_COCO = {
  person: "Persona",
  bicycle: "Bicicleta",
  car: "Auto",
  motorcycle: "Motocicleta",
  bus: "Autobús",
  truck: "Camión",
  bird: "Ave",
  cat: "Gato",
  dog: "Perro",
  horse: "Caballo",
  sheep: "Oveja",
  cow: "Vaca",
  elephant: "Elefante",
  bear: "Oso",
  zebra: "Cebra",
  giraffe: "Jirafa",
  backpack: "Mochila",
  umbrella: "Paraguas",
  handbag: "Bolso",
  tie: "Corbata",
  bottle: "Botella",
  cup: "Taza",
  fork: "Tenedor",
  knife: "Cuchillo",
  spoon: "Cuchara",
  bowl: "Tazón",
  banana: "Plátano",
  apple: "Manzana",
  sandwich: "Sándwich",
  orange: "Naranja",
  broccoli: "Brócoli",
  carrot: "Zanahoria",
  pizza: "Pizza",
  donut: "Dona",
  chair: "Silla",
  couch: "Sofá",
  potted_plant: "Planta",
  bed: "Cama",
  tv: "Televisor",
  laptop: "Laptop",
  mouse: "Mouse",
  remote: "Control remoto",
  keyboard: "Teclado",
  cell_phone: "Celular",
  book: "Libro",
  clock: "Reloj",
  scissors: "Tijeras",
  teddy_bear: "Peluche"
};

document.addEventListener("DOMContentLoaded", () => {
  configurarEventosCarga();
  cargarModeloVisual();
});

/**
 * Carga el modelo COCO-SSD en segundo plano sin bloquear la interfaz.
 */
async function cargarModeloVisual() {
  const badge = document.getElementById("estado-modelo");
  try {
    if (window.cocoSsd) {
      modeloCoco = await window.cocoSsd.load();
      badge.className = "badge bg-success-subtle text-success border border-success px-3 py-2";
      badge.innerHTML = `<i class="bi bi-check-circle me-1"></i> IA Visual Lista`;
    } else {
      badge.className = "badge bg-warning-subtle text-warning border border-warning px-3 py-2";
      badge.innerHTML = `<i class="bi bi-sliders me-1"></i> Modo Análisis Local`;
    }
  } catch (err) {
    console.warn("No se pudo cargar COCO-SSD, se usará análisis local:", err);
    badge.className = "badge bg-warning-subtle text-warning border border-warning px-3 py-2";
    badge.innerHTML = `<i class="bi bi-sliders me-1"></i> Modo Análisis Local`;
  }
}

/**
 * Configura selección de archivos y arrastrar/soltar (Drag & Drop).
 */
function configurarEventosCarga() {
  const input = document.getElementById("input-imagenes");
  const zonaDrop = document.getElementById("zona-drop");
  const btnLimpiar = document.getElementById("btn-limpiar-todo");

  input.addEventListener("change", async (e) => {
    const archivos = Array.from(e.target.files || []);
    if (archivos.length > 0) {
      await procesarLoteArchivos(archivos);
      input.value = "";
    }
  });

  ["dragenter", "dragover"].forEach((evento) => {
    zonaDrop.addEventListener(evento, (e) => {
      e.preventDefault();
      zonaDrop.classList.add("drag-activa");
    });
  });

  ["dragleave", "drop"].forEach((evento) => {
    zonaDrop.addEventListener(evento, (e) => {
      e.preventDefault();
      zonaDrop.classList.remove("drag-activa");
    });
  });

  zonaDrop.addEventListener("drop", async (e) => {
    const archivos = Array.from(e.dataTransfer?.files || []);
    if (archivos.length > 0) {
      await procesarLoteArchivos(archivos);
    }
  });

  btnLimpiar.addEventListener("click", () => {
    imagenesAnalizadas = [];
    document.getElementById("grid-resultados").innerHTML = "";
    document.getElementById("seccion-comunes").classList.add("d-none");
    document.getElementById("resumen-carga").textContent = "Sin imágenes cargadas todavía.";
    btnLimpiar.classList.add("d-none");
  });
}

/**
 * Procesa uno o varios archivos de imagen y actualiza la vista.
 */
async function procesarLoteArchivos(archivos) {
  const btnLimpiar = document.getElementById("btn-limpiar-todo");
  document.getElementById("resumen-carga").textContent = `Analizando ${archivos.length} imagen(es)...`;

  for (const archivo of archivos) {
    try {
      const resultado = await analizarImagen(archivo);
      imagenesAnalizadas.push(resultado);
      renderizarTarjetaImagen(resultado);
    } catch (error) {
      console.error("Error al procesar archivo:", archivo.name, error);
    }
  }

  document.getElementById("resumen-carga").textContent =
    `${imagenesAnalizadas.length} imagen(es) analizada(s) en total.`;
  btnLimpiar.classList.remove("d-none");

  actualizarCaracteristicasComunes();
}

/**
 * Lee un archivo como imagen, extrae colores, forma, tipo y detecta elementos.
 */
function analizarImagen(archivo) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();

    lector.onload = (evento) => {
      const img = new Image();

      img.onload = async () => {
        const ancho = img.naturalWidth || img.width || 1;
        const alto = img.naturalHeight || img.height || 1;

        // 1. Forma / orientación según proporción
        const proporcion = ancho / alto;
        let forma = "Horizontal";
        if (proporcion >= 0.9 && proporcion <= 1.1) {
          forma = "Cuadrada";
        } else if (proporcion < 0.9) {
          forma = "Vertical";
        }

        // 2. Muestreo en Canvas para colores y tipo
        const canvas = document.getElementById("canvas-analisis");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const maxLado = 240;
        const escala = Math.min(1, maxLado / Math.max(ancho, alto));
        canvas.width = Math.max(1, Math.round(ancho * escala));
        canvas.height = Math.max(1, Math.round(alto * escala));

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const datosPixeles = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const paleta = extraerPaletaDominante(datosPixeles);
        const colorPrincipal = paleta[0]?.nombre || "Neutro";

        // 3. Detección de objetos con COCO-SSD (si está disponible)
        let detecciones = [];
        if (modeloCoco) {
          try {
            const predicciones = await modeloCoco.detect(img);
            detecciones = predicciones
              .filter((p) => p.score >= 0.45)
              .map((p) => ({
                etiqueta: TRADUCCIONES_COCO[p.class] || p.class,
                confianza: Math.round(p.score * 100),
                bbox: p.bbox,
                origen: "IA"
              }));
          } catch (_) {
            detecciones = [];
          }
        }

        // 4. Estimación de tipo (Fotografía vs Gráfico / Ilustración)
        const tipo = estimarTipoImagen(archivo, datosPixeles, detecciones.length);

        // 5. Si no hubo detecciones de IA, detectar regiones contrastadas como formas
        const elementosDetectados =
          detecciones.length > 0
            ? detecciones
            : detectarRegionesVisuales(datosPixeles, canvas.width, canvas.height);

        // Formato legible
        const extension = archivo.name.includes(".")
          ? archivo.name.split(".").pop().toUpperCase()
          : (archivo.type.split("/")[1] || "IMAGEN").toUpperCase();

        resolve({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          nombre: archivo.name,
          url: evento.target.result,
          formato: extension,
          ancho,
          alto,
          forma,
          colorPrincipal,
          paleta,
          tipo,
          elementos: elementosDetectados
        });
      };

      img.onerror = () => reject(new Error("No se pudo decodificar la imagen"));
      img.src = evento.target.result;
    };

    lector.onerror = () => reject(new Error("Error al leer el archivo"));
    lector.readAsDataURL(archivo);
  });
}

/**
 * Agrupa píxeles en categorías de color y calcula porcentajes.
 */
function extraerPaletaDominante(data) {
  const conteo = new Map();
  let totalValidos = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue; // Ignora píxeles transparentes

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const nombreColor = clasificarColorRGB(r, g, b);

    totalValidos++;
    const actual = conteo.get(nombreColor) || {
      nombre: nombreColor,
      cantidad: 0,
      sumaR: 0,
      sumaG: 0,
      sumaB: 0
    };
    actual.cantidad++;
    actual.sumaR += r;
    actual.sumaG += g;
    actual.sumaB += b;
    conteo.set(nombreColor, actual);
  }

  if (totalValidos === 0) {
    return [{ nombre: "Transparente", porcentaje: 100, hex: "#334155" }];
  }

  return Array.from(conteo.values())
    .sort((a, b) => b.cantidad - a.cantidad)
    .slice(0, 4)
    .map((item) => {
      const rAvg = Math.round(item.sumaR / item.cantidad);
      const gAvg = Math.round(item.sumaG / item.cantidad);
      const bAvg = Math.round(item.sumaB / item.cantidad);
      return {
        nombre: item.nombre,
        porcentaje: Math.max(1, Math.round((item.cantidad / totalValidos) * 100)),
        hex: rgbAHex(rAvg, gAvg, bAvg)
      };
    });
}

/**
 * Clasifica un píxel RGB en una etiqueta de color intuitiva.
 */
function clasificarColorRGB(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const brillo = (r + g + b) / 3;
  const saturacion = max === 0 ? 0 : (max - min) / max;

  if (brillo < 42) return "Negro / Oscuro";
  if (brillo > 218 && saturacion < 0.15) return "Blanco / Claro";
  if (saturacion < 0.18) return "Gris / Neutro";

  if (r >= g && g >= b) {
    if (r - b > 80 && g > 90 && g < 200) return "Naranja";
    if (r > 180 && g > 180 && b < 90) return "Amarillo";
    return "Rojo";
  }
  if (g > r && g >= b) {
    if (r > 130 && g > 130 && b < 90) return "Amarillo / Verde";
    return "Verde";
  }
  if (b > r && b >= g) {
    if (r > 95 && b > 105) return "Morado / Violeta";
    if (g > 135 && b > 150) return "Cian / Turquesa";
    return "Azul";
  }
  if (r > b && b > g) {
    return "Morado / Violeta";
  }
  return "Color Mixto";
}

/**
 * Estima si la imagen corresponde a fotografía o gráfico/ilustración.
 */
function estimarTipoImagen(archivo, data, numObjetosIA) {
  const ext = archivo.name.toLowerCase();
  if (ext.endsWith(".svg") || ext.endsWith(".ico")) {
    return "Gráfico / Vector";
  }
  if (numObjetosIA > 0) {
    return "Fotografía / Escena";
  }

  const coloresUnicos = new Set();
  for (let i = 0; i < data.length; i += 16) {
    const r = Math.round(data[i] / 32) * 32;
    const g = Math.round(data[i + 1] / 32) * 32;
    const b = Math.round(data[i + 2] / 32) * 32;
    coloresUnicos.add(`${r},${g},${b}`);
  }

  return coloresUnicos.size < 45 ? "Ilustración / Fondo" : "Fotografía / Textura";
}

/**
 * Respaldo local cuando no hay detecciones COCO-SSD: identifica regiones
 * con mayor contraste/variación en una cuadrícula para mostrar formas/zonas.
 */
function detectarRegionesVisuales(data, ancho, alto) {
  if (ancho < 8 || alto < 8) {
    return [{ etiqueta: "Forma general", confianza: 70, bbox: null, origen: "Local" }];
  }

  const filas = 2;
  const cols = 2;
  const pasoX = Math.floor(ancho / cols);
  const pasoY = Math.floor(alto / filas);
  const hallazgos = [];

  for (let fy = 0; fy < filas; fy++) {
    for (let fx = 0; fx < cols; fx++) {
      const x0 = fx * pasoX;
      const y0 = fy * pasoY;
      let minB = 255;
      let maxB = 0;

      for (let y = y0; y < y0 + pasoY; y += 2) {
        for (let x = x0; x < x0 + pasoX; x += 2) {
          const idx = (y * ancho + x) * 4;
          const b = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
          if (b < minB) minB = b;
          if (b > maxB) maxB = b;
        }
      }

      const contraste = maxB - minB;
      if (contraste > 55) {
        hallazgos.push({
          etiqueta: "Región / Forma",
          confianza: Math.min(95, Math.round(50 + contraste / 4)),
          bbox: null,
          origen: "Local"
        });
      }
    }
  }

  if (hallazgos.length === 0) {
    return [{ etiqueta: "Superficie uniforme", confianza: 85, bbox: null, origen: "Local" }];
  }
  return hallazgos.slice(0, 3);
}

/**
 * Renderiza la tarjeta de análisis individual para cada imagen cargada.
 */
function renderizarTarjetaImagen(item) {
  const grid = document.getElementById("grid-resultados");
  const col = document.createElement("div");
  col.className = "col-md-6 col-lg-4";

  const etiquetasElementos = item.elementos
    .map(
      (el) =>
        `<span class="badge bg-info-subtle text-info border border-info-subtle me-1 mb-1">${escaparHTML(
          el.etiqueta
        )} (${el.confianza}%)</span>`
    )
    .join("");

  const segmentosBarra = item.paleta
    .map(
      (c) =>
        `<div style="width: ${c.porcentaje}%; background-color: ${c.hex};" title="${escaparHTML(
          c.nombre
        )}: ${c.porcentaje}%"></div>`
    )
    .join("");

  const leyendaColores = item.paleta
    .map(
      (c) =>
        `<span class="me-2 small text-secondary"><i class="bi bi-circle-fill me-1" style="color:${c.hex}; font-size:0.65rem;"></i>${escaparHTML(
          c.nombre
        )} ${c.porcentaje}%</span>`
    )
    .join("");

  col.innerHTML = `
    <div class="card panel-card h-100 shadow-sm overflow-hidden">
      <div class="marco-imagen-wrapper">
        <img src="${item.url}" alt="${escaparHTML(item.nombre)}" class="imagen-analizada">
      </div>
      <div class="card-body">
        <h3 class="h6 fw-bold text-truncate mb-3" title="${escaparHTML(item.nombre)}">
          ${escaparHTML(item.nombre)}
        </h3>

        <table class="table table-borderless tabla-detalles small mb-3">
          <tbody>
            <tr>
              <td class="text-secondary">Formato</td>
              <td class="text-end fw-semibold">${escaparHTML(item.formato)}</td>
            </tr>
            <tr>
              <td class="text-secondary">Dimensiones</td>
              <td class="text-end fw-semibold">${item.ancho} × ${item.alto} px</td>
            </tr>
            <tr>
              <td class="text-secondary">Forma</td>
              <td class="text-end"><span class="badge bg-secondary-subtle text-light border border-secondary">${escaparHTML(
                item.forma
              )}</span></td>
            </tr>
            <tr>
              <td class="text-secondary">Tipo</td>
              <td class="text-end"><span class="badge bg-primary-subtle text-primary border border-primary-subtle">${escaparHTML(
                item.tipo
              )}</span></td>
            </tr>
            <tr>
              <td class="text-secondary">Color principal</td>
              <td class="text-end fw-semibold">${escaparHTML(item.colorPrincipal)}</td>
            </tr>
          </tbody>
        </table>

        <div class="mb-3">
          <div class="small text-secondary mb-1">Elementos / formas detectadas</div>
          <div>${etiquetasElementos}</div>
        </div>

        <div>
          <div class="small text-secondary mb-1">Distribución de color</div>
          <div class="barra-colores mb-2">${segmentosBarra}</div>
          <div class="d-flex flex-wrap">${leyendaColores}</div>
        </div>
      </div>
    </div>
  `;

  // Si hubo detecciones con coordenadas de COCO-SSD, dibuja marcos proporcionales
  const wrapper = col.querySelector(".marco-imagen-wrapper");
  const imgEl = col.querySelector(".imagen-analizada");
  imgEl.addEventListener("load", () => {
    item.elementos.forEach((el) => {
      if (!el.bbox || !imgEl.clientWidth || !imgEl.clientHeight) return;
      const [bx, by, bw, bh] = el.bbox;
      const escX = imgEl.clientWidth / item.ancho;
      const escY = imgEl.clientHeight / item.alto;
      const offsetX = (wrapper.clientWidth - imgEl.clientWidth) / 2;
      const offsetY = (wrapper.clientHeight - imgEl.clientHeight) / 2;

      const caja = document.createElement("div");
      caja.className = "caja-deteccion";
      caja.style.left = `${offsetX + bx * escX}px`;
      caja.style.top = `${offsetY + by * escY}px`;
      caja.style.width = `${bw * escX}px`;
      caja.style.height = `${bh * escY}px`;
      caja.innerHTML = `<span class="etiqueta-deteccion">${escaparHTML(el.etiqueta)}</span>`;
      wrapper.appendChild(caja);
    });
  });

  grid.appendChild(col);
}

/**
 * Compara todas las imágenes cargadas y muestra qué comparten (forma, color, tipo y elementos).
 */
function actualizarCaracteristicasComunes() {
  const seccion = document.getElementById("seccion-comunes");
  const cuerpo = document.getElementById("contenido-comunes");

  if (imagenesAnalizadas.length < 2) {
    seccion.classList.add("d-none");
    return;
  }

  const total = imagenesAnalizadas.length;
  const formasComunes = contarFrecuencia(imagenesAnalizadas.map((i) => i.forma), total);
  const coloresComunes = contarFrecuencia(imagenesAnalizadas.map((i) => i.colorPrincipal), total);
  const tiposComunes = contarFrecuencia(imagenesAnalizadas.map((i) => i.tipo), total);
  const elementosComunes = contarFrecuencia(
    imagenesAnalizadas.flatMap((i) => [...new Set(i.elementos.map((e) => e.etiqueta))]),
    total
  );

  cuerpo.innerHTML = `
    <div class="row g-3 small">
      <div class="col-md-3">
        <div class="fw-semibold text-secondary mb-1">Forma / Orientación</div>
        ${renderChipsComunes(formasComunes, "bg-secondary-subtle text-light border border-secondary")}
      </div>
      <div class="col-md-3">
        <div class="fw-semibold text-secondary mb-1">Color Principal</div>
        ${renderChipsComunes(coloresComunes, "bg-success-subtle text-success border border-success-subtle")}
      </div>
      <div class="col-md-3">
        <div class="fw-semibold text-secondary mb-1">Tipo de Imagen</div>
        ${renderChipsComunes(tiposComunes, "bg-primary-subtle text-primary border border-primary-subtle")}
      </div>
      <div class="col-md-3">
        <div class="fw-semibold text-secondary mb-1">Elementos / Rasgos</div>
        ${renderChipsComunes(elementosComunes, "bg-info-subtle text-info border border-info-subtle")}
      </div>
    </div>
  `;

  seccion.classList.remove("d-none");
}

function contarFrecuencia(valores, totalImagenes) {
  const mapa = new Map();
  valores.forEach((v) => mapa.set(v, (mapa.get(v) || 0) + 1));
  return Array.from(mapa.entries())
    .filter(([, cant]) => cant >= 2)
    .map(([etiqueta, cant]) => ({
      etiqueta,
      cant,
      enTodas: cant === totalImagenes
    }));
}

function renderChipsComunes(lista, claseBadge) {
  if (!lista.length) {
    return `<span class="text-secondary fst-italic">Sin coincidencias repetidas</span>`;
  }
  return lista
    .map(
      (item) =>
        `<span class="badge ${claseBadge} me-1 mb-1">${escaparHTML(item.etiqueta)} (${item.cant} img${
          item.enTodas ? " · todas" : ""
        })</span>`
    )
    .join("");
}

function rgbAHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0"))
      .join("")
  );
}

function escaparHTML(texto) {
  return String(texto ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}