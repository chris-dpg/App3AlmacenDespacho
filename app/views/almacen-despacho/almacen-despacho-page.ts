// =============================================================================
// ARCHIVO: app/views/almacen-despacho/almacen-despacho-page.ts
// DESCRIPCIÓN: Lógica de la pantalla principal de Almacén Central y Despacho.
//              Gestiona:
//              1. Carga de datos del Intent entrante (App 2)
//              2. Mapa OpenStreetMap vía WebView + Leaflet.js
//              3. Formulario de despacho con validación
//              4. Envío del Intent explícito hacia App 4
//
//              MAPA: Se implementa usando un WebView que carga una página HTML
//              con Leaflet.js (librería de mapas de código abierto). Los
//              marcadores y eventos del mapa se controlan vía JavaScript bridge.
// =============================================================================

import {
  EventData, Page, WebView, Label, TextField, TextView,
  LoadEventData, Dialogs, Application,
} from '@nativescript/core';
import { PedidoModel } from '../../models/pedido-model';
import { IntentService } from '../../services/intent-service';

declare var android: any;

// ── Estado global de la página ──────────────────────────────────────────────
let page: Page;
let pedido: PedidoModel | null = null;
let mapWebView: WebView;
let mapReady = false;
let enviando = false;

// Coordenadas del destino seleccionado en el mapa
let destinoLat = 0;
let destinoLng = 0;
let destinoSeleccionado = false;

// Unidades de medida disponibles
const unidades = ['kg', 'lb', 'quintales', 'unidades', 'toneladas', 'sacos'];
let unidadSeleccionada = 'kg';

// =============================================================================
// EVENTO: navigatingTo — Se dispara al navegar hacia esta página
// =============================================================================

export function onNavigatingTo(args: EventData): void {
  page = args.object as Page;

  // ── Cargar datos del Intent ────────────────────────────────────────────
  cargarDatosIntent();
}

// =============================================================================
// CARGA DE DATOS DEL INTENT
// =============================================================================

function cargarDatosIntent(): void {
  try {
    // Intentamos leer los datos del Intent de la App 2.
    pedido = IntentService.recibirDatosDesdeApp2();

    // Si no hay Intent, usamos datos de demostración.
    if (!pedido) {
      console.log('[AlmacenDespacho] No hay Intent. Usando datos de demostración.');
      pedido = PedidoModel.demostracion();
    }

    // Generamos un ID de pedido automático.
    const timestamp = Date.now().toString().slice(-6);
    pedido.idPedido = `PED-${new Date().getFullYear()}-${timestamp}`;

    // Establecemos la fecha de despacho actual.
    pedido.fechaDespacho = new Date().toISOString();

    // Actualizamos la UI con los datos recibidos.
    actualizarUI();

  } catch (error) {
    console.log('[AlmacenDespacho] Error al cargar datos:', error);
    pedido = PedidoModel.demostracion();
    pedido.idPedido = `PED-${new Date().getFullYear()}-000000`;
    pedido.fechaDespacho = new Date().toISOString();
    actualizarUI();
  }
}

// =============================================================================
// ACTUALIZACIÓN DE LA UI
// =============================================================================

function actualizarUI(): void {
  if (!page || !pedido) return;

  // Subtítulo con ID del lote y producto.
  const lblSubtitulo = page.getViewById<Label>('lblSubtitulo');
  if (lblSubtitulo) {
    lblSubtitulo.text = `Lote: ${pedido.idLote}  •  ${pedido.producto}`;
  }

  // ID del pedido auto-generado.
  const txtIdPedido = page.getViewById<TextField>('txtIdPedido');
  if (txtIdPedido) {
    txtIdPedido.text = pedido.idPedido;
  }

  // Resumen del lote certificado.
  const lblResumen = page.getViewById<Label>('lblResumenLote');
  if (lblResumen) {
    const estadoEmoji = pedido.estadoCalidad === 'APROBADO' ? '✅' : '❌';
    lblResumen.text =
      `ID Lote: ${pedido.idLote}\n` +
      `Producto: ${pedido.producto}\n` +
      `Calidad: ${estadoEmoji} ${pedido.estadoCalidad}\n` +
      `Inspector: ${pedido.nombreInspector}\n` +
      `Origen: ${pedido.latitudOrigen.toFixed(5)}, ${pedido.longitudOrigen.toFixed(5)}`;
  }

  // Coordenadas en la tarjeta del mapa.
  const lblCoords = page.getViewById<Label>('lblCoordenadas');
  if (lblCoords) {
    lblCoords.text = `Origen: ${pedido.latitudOrigen.toFixed(5)}, ${pedido.longitudOrigen.toFixed(5)}`;
  }
}

// =============================================================================
// MAPA: WebView con Leaflet.js (OpenStreetMap)
// =============================================================================

/**
 * Se ejecuta cuando el WebView del mapa ha sido cargado en la UI.
 * Inyecta el HTML con Leaflet.js para renderizar el mapa.
 */
export function onMapLoaded(args: LoadEventData): void {
  mapWebView = args.object as WebView;

  // Si estamos en Android, registramos un WebViewClient personalizado
  // que intercepta la navegación antes de que ocurra, previniendo errores
  // y evitando congelar el hilo de JavaScript (sin usar stopLoading).
  if (mapWebView.android) {
    const CustomWebViewClient = (android.webkit.WebViewClient as any).extend({
      shouldOverrideUrlLoading: function(view, request) {
        let url = "";
        if (typeof request === "string") {
          url = request;
        } else if (request && typeof request.getUrl === "function") {
          url = request.getUrl().toString();
        }

        if (url && url.startsWith("ns-bridge://")) {
          procesarCoordenadasBridge(url);
          return true; // Retorna true para cancelar la navegación nativa
        }
        return false;
      }
    });
    mapWebView.android.setWebViewClient(new CustomWebViewClient());
  }

  // Coordenadas por defecto (centro de Ecuador)
  let lat = -1.8312;
  let lng = -78.1834;
  let zoom = 7;

  // Si tenemos datos del lote, centramos ahí con más zoom.
  if (pedido && pedido.latitudOrigen !== 0) {
    lat = pedido.latitudOrigen;
    lng = pedido.longitudOrigen;
    zoom = 13;
  }

  // Puntos simulados de pedidos para mostrar "densidad de pedidos"
  // (representa distintos puntos de entrega en la zona urbana)
  const pedidosSimulados = generarPedidosSimulados(lat, lng);

  // HTML completo con Leaflet.js
  const htmlMapa = generarHTMLMapa(lat, lng, zoom, pedidosSimulados);

  // Cargamos el HTML en el WebView.
  mapWebView.src = htmlMapa;
}

/**
 * Genera puntos simulados de pedidos alrededor de unas coordenadas base.
 * Estos representan la "densidad de pedidos" para optimizar rutas.
 */
function generarPedidosSimulados(baseLat: number, baseLng: number): Array<{ lat: number; lng: number; label: string }> {
  return [
    { lat: baseLat + 0.008, lng: baseLng + 0.012, label: 'Pedido Norte-1' },
    { lat: baseLat - 0.005, lng: baseLng + 0.015, label: 'Pedido Este-1' },
    { lat: baseLat + 0.012, lng: baseLng - 0.008, label: 'Pedido Oeste-1' },
    { lat: baseLat - 0.010, lng: baseLng - 0.010, label: 'Pedido Sur-1' },
    { lat: baseLat + 0.003, lng: baseLng + 0.020, label: 'Pedido Centro-1' },
    { lat: baseLat - 0.015, lng: baseLng + 0.005, label: 'Pedido Sur-2' },
    { lat: baseLat + 0.018, lng: baseLng + 0.003, label: 'Pedido Norte-2' },
    { lat: baseLat - 0.002, lng: baseLng - 0.018, label: 'Pedido Oeste-2' },
  ];
}

/**
 * Genera el HTML completo con Leaflet.js para el mapa interactivo.
 * Incluye:
 * - Mapa base de OpenStreetMap
 * - Marcador rojo del origen del lote (ícono personalizado)
 * - Marcadores azules de pedidos simulados (densidad de pedidos)
 * - Marcador verde de destino (seleccionable al tocar el mapa)
 * - Comunicación JavaScript → NativeScript vía cambio de hash de URL
 */
function generarHTMLMapa(lat: number, lng: number, zoom: number,
  pedidos: Array<{ lat: number; lng: number; label: string }>): string {

  const pedidosJSON = JSON.stringify(pedidos);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; }
    #map { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    // ── Inicialización del mapa ──────────────────────────────────────────
    var map = L.map('map', {
      center: [${lat}, ${lng}],
      zoom: ${zoom},
      zoomControl: true,
      attributionControl: false
    });

    // ── Capa de tiles de OpenStreetMap ──────────────────────────────────
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap'
    }).addTo(map);

    // ── Ícono personalizado: Origen del lote (rojo) ─────────────────────
    var iconoOrigen = L.divIcon({
      html: '<div style="background:#D32F2F;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>',
      className: '',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });

    // Marcador del origen del lote
    L.marker([${lat}, ${lng}], { icon: iconoOrigen })
      .addTo(map)
      .bindPopup('<b>📍 Origen del Lote</b><br>Lat: ${lat.toFixed(5)}<br>Lng: ${lng.toFixed(5)}');

    // ── Marcadores de pedidos simulados (azul) ─────────────────────────
    var iconoPedido = L.divIcon({
      html: '<div style="background:#1565C0;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.3);"></div>',
      className: '',
      iconSize: [12, 12],
      iconAnchor: [6, 6]
    });

    var pedidos = ${pedidosJSON};
    pedidos.forEach(function(p) {
      L.marker([p.lat, p.lng], { icon: iconoPedido })
        .addTo(map)
        .bindPopup('<b>📦 ' + p.label + '</b>');
    });

    // ── Marcador de destino (verde, seleccionable) ─────────────────────
    var iconoDestino = L.divIcon({
      html: '<div style="background:#2E7D32;width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.5);"></div>',
      className: '',
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });

    var destinoMarker = null;

    // ── Evento: Tap en el mapa para seleccionar destino ────────────────
    map.on('click', function(e) {
      var lat = e.latlng.lat;
      var lng = e.latlng.lng;

      // Removemos el marcador anterior si existe
      if (destinoMarker) {
        map.removeLayer(destinoMarker);
      }

      // Creamos nuevo marcador de destino
      destinoMarker = L.marker([lat, lng], { icon: iconoDestino })
        .addTo(map)
        .bindPopup('<b>🏠 Destino de Entrega</b><br>Lat: ' + lat.toFixed(5) + '<br>Lng: ' + lng.toFixed(5))
        .openPopup();

      // Comunicamos las coordenadas a NativeScript vía navegación ficticia
      window.location.href = 'ns-bridge://destino/' + lat.toFixed(6) + '/' + lng.toFixed(6);
    });

    // ── Leyenda del mapa ──────────────────────────────────────────────
    var legend = L.control({position: 'topright'});
    legend.onAdd = function(map) {
      var div = L.DomUtil.create('div', 'legend');
      div.style.cssText = 'background:rgba(0,0,0,0.75);color:#fff;padding:8px 12px;border-radius:8px;font-size:11px;line-height:1.6;';
      div.innerHTML =
        '<div style="display:flex;align-items:center;gap:6px;"><div style="background:#D32F2F;width:10px;height:10px;border-radius:50%;border:1px solid #fff;"></div> Origen del Lote</div>' +
        '<div style="display:flex;align-items:center;gap:6px;"><div style="background:#1565C0;width:10px;height:10px;border-radius:50%;border:1px solid #fff;"></div> Pedidos en Zona</div>' +
        '<div style="display:flex;align-items:center;gap:6px;"><div style="background:#2E7D32;width:10px;height:10px;border-radius:50%;border:1px solid #fff;"></div> Destino (toca el mapa)</div>';
      return div;
    };
    legend.addTo(map);

    // Función para centrar el mapa
    function centerMap() {
      map.setView([${lat}, ${lng}], ${zoom});
    }

    // Informar que la carga ha terminado y el mapa está listo
    window.location.href = 'ns-bridge://ready';
  </script>
</body>
</html>`;
}

// =============================================================================
// EVENTO: Centrar mapa en el origen
// =============================================================================

export function onCenterMap(): void {
  if (mapWebView && mapReady) {
    mapWebView.android?.loadUrl('javascript:centerMap()');
  }
}

// =============================================================================
// EVENTO: Selector de unidad de medida
// =============================================================================

export function onSelectUnidad(): void {
  Dialogs.action({
    title: 'Unidad de Medida',
    message: 'Selecciona la unidad para la cantidad despachada:',
    cancelButtonText: 'Cancelar',
    actions: unidades,
  }).then((result) => {
    if (result && result !== 'Cancelar') {
      unidadSeleccionada = result;
      const lblUnidad = page.getViewById<Label>('lblUnidad');
      if (lblUnidad) {
        lblUnidad.text = `${result} ▼`;
      }
    }
  });
}

// =============================================================================
// EVENTO: Recargar datos del Intent (desde la barra superior)
// =============================================================================

export function onReloadIntent(): void {
  cargarDatosIntent();
}

// =============================================================================
// EVENTO: Despachar y enviar a App 4
// =============================================================================

export function onDespachar(): void {
  if (enviando || !pedido) return;

  // ── Obtener valores del formulario ──────────────────────────────────────
  const txtCantidad = page.getViewById<TextField>('txtCantidad');
  const txtCliente = page.getViewById<TextField>('txtCliente');
  const txtDireccion = page.getViewById<TextView>('txtDireccion');

  const cantidad = txtCantidad?.text?.trim() ?? '';
  const cliente = txtCliente?.text?.trim() ?? '';
  const direccion = txtDireccion?.text?.trim() ?? '';

  // ── Validación ──────────────────────────────────────────────────────────
  const errores: string[] = [];

  if (!cantidad || isNaN(Number(cantidad)) || Number(cantidad) <= 0) {
    errores.push('• La cantidad a despachar debe ser un número positivo.');
  }
  if (!cliente || cliente.length < 3) {
    errores.push('• El nombre del cliente es obligatorio (mín. 3 caracteres).');
  }
  if (!direccion || direccion.length < 5) {
    errores.push('• La dirección de entrega es obligatoria (mín. 5 caracteres).');
  }

  // Ya no necesitamos leer el hash al despachar porque el evento loadStarted
  // captura las coordenadas y actualiza el estado en tiempo real.
  if (!destinoSeleccionado) {
    errores.push('• Toca en el mapa para seleccionar el destino de entrega.');
  }

  if (errores.length > 0) {
    Dialogs.alert({
      title: '⚠️ Campos Incompletos',
      message: errores.join('\n'),
      okButtonText: 'Entendido',
    });
    return;
  }

  // Ejecutamos directamente sin mostrar diálogo de confirmación
  ejecutarDespacho(cantidad, cliente, direccion);
}

/**
 * Procesa la URL recibida por el bridge del mapa y extrae las coordenadas o el estado de carga.
 */
function procesarCoordenadasBridge(url: string): void {
  try {
    const path = url.replace('ns-bridge://', '');
    const parts = path.split('/');

    if (parts[0] === 'ready') {
      mapReady = true;
      console.log('[Bridge] Mapa Leaflet cargado y listo.');
      return;
    }

    if (parts[0] === 'destino' && parts.length >= 3) {
      const lat = parseFloat(parts[1]);
      const lng = parseFloat(parts[2]);
      if (!isNaN(lat) && !isNaN(lng)) {
        destinoLat = lat;
        destinoLng = lng;
        destinoSeleccionado = true;

        // Actualizamos la UI con las coordenadas del destino.
        const lblDestino = page.getViewById<Label>('lblDestino');
        if (lblDestino) {
          lblDestino.text = `📍 Lat: ${destinoLat.toFixed(5)}, Lng: ${destinoLng.toFixed(5)}`;
        }
        console.log(`[Bridge] Destino recibido: Lat=${destinoLat}, Lng=${destinoLng}`);
      }
    }
  } catch (e) {
    console.log('[Bridge] Error procesando coordenadas bridge:', e);
  }
}

/**
 * Ejecuta el envío del despacho hacia la App 4.
 */
function ejecutarDespacho(cantidad: string, cliente: string, direccion: string): void {
  if (!pedido) return;

  enviando = true;
  const btnDespachar = page.getViewById<any>('btnDespachar');
  const lblBtnText = page.getViewById<Label>('lblBtnText');

  if (btnDespachar) {
    btnDespachar.isEnabled = false;
    btnDespachar.opacity = 0.5;
  }
  if (lblBtnText) {
    lblBtnText.text = 'Enviando...';
  }

  try {
    // Completamos los datos de despacho en el modelo.
    pedido.cantidadDespachada = cantidad;
    pedido.unidadMedida = unidadSeleccionada;
    pedido.nombreCliente = cliente;
    pedido.direccionEntrega = direccion;
    pedido.latitudDestino = destinoLat;
    pedido.longitudDestino = destinoLng;
    pedido.fechaDespacho = new Date().toISOString();

    // Lanzamos el Intent hacia la App 4.
    IntentService.enviarDespachoAApp4(pedido);

    // Confirmamos al usuario.
    Dialogs.alert({
      title: '✅ Despacho Exitoso',
      message: `Pedido ${pedido.idPedido} enviado a Transporte correctamente.\n\n` +
        `Producto: ${pedido.producto}\n` +
        `Cantidad: ${cantidad} ${unidadSeleccionada}\n` +
        `Cliente: ${cliente}`,
      okButtonText: 'Aceptar',
    });

  } catch (error) {
    Dialogs.alert({
      title: '❌ Error de Envío',
      message: 'No se pudo enviar a la App de Transporte. ' +
        'Verifica que esté instalada.\n\n' + error,
      okButtonText: 'Entendido',
    });
  } finally {
    enviando = false;
    if (btnDespachar) {
      btnDespachar.isEnabled = true;
      btnDespachar.opacity = 1.0;
    }
    if (lblBtnText) {
      lblBtnText.text = 'Despachar y Enviar';
    }
  }
}
