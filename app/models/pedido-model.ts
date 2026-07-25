// =============================================================================
// ARCHIVO: app/models/pedido-model.ts
// DESCRIPCIÓN: Modelo de datos que representa un Pedido de despacho.
//              Contiene la información recibida desde la App 2 (lote auditado)
//              y los campos que el operador del almacén completa para el despacho.
//
//              CAMPOS DE ORIGEN (App 1 → App 2 → App 3):
//              - idLote, producto, latitudOrigen, longitudOrigen
//              - estadoCalidad, notasInspector, nombreInspector
//
//              CAMPOS DE DESPACHO (completados en App 3):
//              - idPedido, cantidadDespachada, unidadMedida
//              - latitudDestino, longitudDestino
//              - nombreCliente, direccionEntrega, fechaDespacho
// =============================================================================

export class PedidoModel {
  // ── Campos recibidos desde la App 2 (Intent entrante) ─────────────────────

  /** Identificador único del lote (ej. "LOTE-2024-001"). */
  idLote: string;

  /** Nombre del producto o materia prima (ej. "Maíz Amarillo"). */
  producto: string;

  /** Latitud geográfica del punto de origen del lote. */
  latitudOrigen: number;

  /** Longitud geográfica del punto de origen del lote. */
  longitudOrigen: number;

  /** Resultado de la inspección: "APROBADO" o "RECHAZADO". */
  estadoCalidad: string;

  /** Observaciones del inspector de la App 2. */
  notasInspector: string;

  /** Nombre del inspector que realizó la auditoría. */
  nombreInspector: string;

  // ── Campos de despacho completados en esta App 3 ──────────────────────────

  /** Identificador único del pedido generado (ej. "PED-2024-001"). */
  idPedido: string;

  /** Cantidad de producto despachada. */
  cantidadDespachada: string;

  /** Unidad de medida (kg, lb, unidades, quintales). */
  unidadMedida: string;

  /** Latitud del destino de entrega (seleccionado en el mapa). */
  latitudDestino: number;

  /** Longitud del destino de entrega (seleccionado en el mapa). */
  longitudDestino: number;

  /** Nombre completo del cliente que recibe el pedido. */
  nombreCliente: string;

  /** Dirección textual de entrega. */
  direccionEntrega: string;

  /** Fecha y hora del despacho en formato ISO 8601. */
  fechaDespacho: string;

  // ── Constructor ───────────────────────────────────────────────────────────

  constructor(data?: Partial<PedidoModel>) {
    this.idLote = data?.idLote ?? 'SIN_ID';
    this.producto = data?.producto ?? 'Desconocido';
    this.latitudOrigen = data?.latitudOrigen ?? 0.0;
    this.longitudOrigen = data?.longitudOrigen ?? 0.0;
    this.estadoCalidad = data?.estadoCalidad ?? 'PENDIENTE';
    this.notasInspector = data?.notasInspector ?? '';
    this.nombreInspector = data?.nombreInspector ?? '';
    this.idPedido = data?.idPedido ?? '';
    this.cantidadDespachada = data?.cantidadDespachada ?? '';
    this.unidadMedida = data?.unidadMedida ?? 'kg';
    this.latitudDestino = data?.latitudDestino ?? 0.0;
    this.longitudDestino = data?.longitudDestino ?? 0.0;
    this.nombreCliente = data?.nombreCliente ?? '';
    this.direccionEntrega = data?.direccionEntrega ?? '';
    this.fechaDespacho = data?.fechaDespacho ?? '';
  }

  // ── Métodos de serialización ──────────────────────────────────────────────

  /**
   * Construye un PedidoModel a partir de los extras del Intent entrante
   * (proveniente de la App 2 - Inspección Sanitaria).
   */
  static fromIntentExtras(extras: any): PedidoModel {
    return new PedidoModel({
      idLote: extras?.id_lote?.toString() ?? 'SIN_ID',
      producto: extras?.producto?.toString() ?? 'Desconocido',
      latitudOrigen: parseFloat(extras?.latitud_origen?.toString() ?? '0.0') || 0.0,
      longitudOrigen: parseFloat(extras?.longitud_origen?.toString() ?? '0.0') || 0.0,
      estadoCalidad: extras?.estado_calidad?.toString() ?? 'PENDIENTE',
      notasInspector: extras?.notas_inspector?.toString() ?? '',
      nombreInspector: extras?.nombre_inspector?.toString() ?? '',
    });
  }

  /**
   * Convierte el modelo completo a un objeto plano para enviar
   * como extras en el Intent hacia la App 4 (Navegación del Transportista).
   */
  toIntentExtras(): Record<string, any> {
    return {
      // Datos de origen (propagados desde App 1 → App 2)
      id_lote: this.idLote,
      producto: this.producto,
      latitud_origen: this.latitudOrigen,
      longitud_origen: this.longitudOrigen,
      // Datos de auditoría (App 2)
      estado_calidad: this.estadoCalidad,
      notas_inspector: this.notasInspector,
      nombre_inspector: this.nombreInspector,
      // Datos de despacho (App 3 - esta app)
      id_pedido: this.idPedido,
      cantidad_despachada: this.cantidadDespachada,
      unidad_medida: this.unidadMedida,
      latitud_destino: this.latitudDestino,
      longitud_destino: this.longitudDestino,
      nombre_cliente: this.nombreCliente,
      direccion_entrega: this.direccionEntrega,
      fecha_despacho: this.fechaDespacho,
    };
  }

  // ── Método de demostración ────────────────────────────────────────────────

  /**
   * Retorna un PedidoModel de prueba para facilitar el desarrollo
   * cuando la App 3 se abre directamente (sin Intent de la App 2).
   */
  static demostracion(): PedidoModel {
    return new PedidoModel({
      idLote: 'LOTE-DEMO-001',
      producto: 'Quinua Orgánica (DEMO)',
      latitudOrigen: -0.2201641,   // Coordenadas de Quito, Ecuador (EPN)
      longitudOrigen: -78.5123274,
      estadoCalidad: 'APROBADO',
      notasInspector: 'Lote en excelentes condiciones. Apto para distribución.',
      nombreInspector: 'Ing. María García (DEMO)',
    });
  }

  /**
   * Representación legible del modelo para depuración.
   */
  toString(): string {
    return `PedidoModel(idLote: ${this.idLote}, producto: ${this.producto}, ` +
      `estado: ${this.estadoCalidad}, pedido: ${this.idPedido})`;
  }
}
