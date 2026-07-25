// =============================================================================
// ARCHIVO: app/services/intent-service.ts
// DESCRIPCIÓN: Servicio central de comunicación mediante Intents de Android.
//              Contiene dos responsabilidades principales:
//              1. Recibir y parsear el Intent entrante enviado por la App 2.
//              2. Construir y lanzar el Intent explícito hacia la App 4.
//
//              En NativeScript, accedemos directamente a las APIs nativas de
//              Android a través del runtime bridge (no necesitamos MethodChannel
//              como en Flutter). Podemos usar android.content.Intent directamente.
//
//              FLUJO:
//              App 2 ─(Intent + extras)→ IntentService.ts ─(Intent)→ App 4
// =============================================================================

import { Application, Utils } from '@nativescript/core';
import { PedidoModel } from '../models/pedido-model';

export class IntentService {

  // ── Package name de la App 4 (destino del Intent de salida) ──────────────

  /** Identificador del paquete de la App 4 de Navegación del Transportista. */
  private static readonly PACKAGE_APP4 = 'com.epn.app4_navegacion';

  /** Activity principal de la App 4 que recibirá el Intent. */
  private static readonly ACTIVITY_APP4 = 'com.epn.app4_navegacion.MainActivity';

  // ── Acciones de Intent ───────────────────────────────────────────────────

  /** Acción del Intent entrante desde la App 2. */
  private static readonly ACCION_ENTRADA = 'com.epn.app2.ENVIAR_AUDITORIA';

  /** Acción del Intent de salida hacia la App 4. */
  private static readonly ACCION_SALIDA = 'com.epn.app3.ENVIAR_DESPACHO';

  // ==========================================================================
  // MÉTODO 1: RECEPCIÓN DEL INTENT ENTRANTE (DESDE APP 2)
  // ==========================================================================

  /**
   * Lee los extras del Intent con que fue lanzada la Activity principal.
   * En NativeScript, accedemos directamente al Intent nativo de Android
   * a través del runtime bridge — no se necesita MethodChannel.
   *
   * Retorna un PedidoModel con los datos recibidos, o null si la app fue
   * abierta sin un Intent válido (desde el launcher del dispositivo).
   */
  static recibirDatosDesdeApp2(): PedidoModel | null {
    try {
      // Obtenemos la Activity actual de Android a través de NativeScript.
      const activity = Application.android?.foregroundActivity
        || Application.android?.startActivity;

      if (!activity) {
        console.log('[IntentService] ⚠️  No se pudo obtener la Activity actual.');
        return null;
      }

      // Accedemos al Intent nativo de Android con el que se lanzó la Activity.
      const intent: android.content.Intent = activity.getIntent();

      if (!intent) {
        console.log('[IntentService] ⚠️  No hay Intent disponible.');
        return null;
      }

      // Leemos el Bundle de extras del Intent.
      const extras: android.os.Bundle = intent.getExtras();

      if (!extras) {
        console.log('[IntentService] ⚠️  No se recibieron extras de Intent. ' +
          'La app fue abierta sin datos entrantes.');
        return null;
      }

      // Convertimos el Bundle nativo a un objeto JavaScript.
      const extrasObj: Record<string, any> = {};
      const keys = extras.keySet();
      const iterator = keys.iterator();

      while (iterator.hasNext()) {
        const key = iterator.next() as string;
        extrasObj[key] = extras.get(key);
      }

      console.log('[IntentService] ✅ Extras recibidos:', JSON.stringify(extrasObj));

      // Construimos el modelo a partir de los extras.
      return PedidoModel.fromIntentExtras(extrasObj);

    } catch (error) {
      console.log('[IntentService] ❌ Error al leer Intent:', error);
      return null;
    }
  }

  // ==========================================================================
  // MÉTODO 2: ENVÍO DEL INTENT EXPLÍCITO HACIA LA APP 4
  // ==========================================================================

  /**
   * Empaqueta el PedidoModel con datos de despacho y lanza un Intent
   * explícito dirigido a la Activity principal de la App 4.
   *
   * Un Intent EXPLÍCITO especifica el package y la clase destino de forma
   * directa, por lo que solo la App 4 puede recibirlo (más seguro).
   *
   * Lanza una excepción si el Intent no pudo ser enviado.
   */
  static enviarDespachoAApp4(pedido: PedidoModel): void {
    try {
      // Obtenemos el contexto de la aplicación Android.
      const context: android.content.Context = Utils.android.getApplicationContext();

      if (!context) {
        throw new Error('No se pudo obtener el contexto de Android.');
      }

      // Convertimos el modelo a extras planos.
      const extras = pedido.toIntentExtras();

      console.log('[IntentService] 🚀 Enviando despacho a App 4:', JSON.stringify(extras));

      // Construimos el Intent explícito usando las APIs nativas de Android.
      const intent = new android.content.Intent();

      // Acción personalizada que la App 4 debe declarar en su intent-filter.
      intent.setAction(this.ACCION_SALIDA);

      // Componente explícito: package + clase destino.
      // Esto garantiza que solo la App 4 reciba este Intent.
      const componentName = new android.content.ComponentName(
        this.PACKAGE_APP4,
        this.ACTIVITY_APP4,
      );
      intent.setComponent(componentName);

      // Agregamos todos los extras como String al Bundle del Intent.
      // Los extras String son los más portables entre tecnologías.
      for (const key of Object.keys(extras)) {
        const value = extras[key];
        if (value !== null && value !== undefined) {
          intent.putExtra(key, String(value));
        }
      }

      // Flags del Intent:
      // FLAG_ACTIVITY_NEW_TASK: necesario para iniciar desde contexto de app.
      // FLAG_ACTIVITY_CLEAR_TOP: reutiliza la instancia existente de App 4.
      intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
      intent.addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP);

      // Lanzamos el Intent.
      context.startActivity(intent);

      console.log('[IntentService] ✅ Intent lanzado correctamente hacia ' + this.PACKAGE_APP4);

    } catch (error) {
      const mensajeError = '[IntentService] ❌ No se pudo lanzar el Intent hacia App 4. ' +
        'Verifica que la App 4 (package: ' + IntentService.PACKAGE_APP4 + ') esté instalada. ' +
        'Error: ' + error;
      console.log(mensajeError);
      throw new Error(mensajeError);
    }
  }
}
