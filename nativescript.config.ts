// =============================================================================
// ARCHIVO: nativescript.config.ts
// DESCRIPCIÓN: Configuración principal del proyecto NativeScript.
//              Define el ID de la aplicación (package name), la ruta de la app
//              y los recursos específicos de Android.
//
//              IMPORTANTE: El `id` DEBE coincidir con el package name que la
//              App 2 usa para lanzar el Intent explícito hacia esta app.
// =============================================================================

import { NativeScriptConfig } from '@nativescript/core';

export default {
  // Package name de la App 3 — DEBE coincidir con el valor declarado en
  // el IntentService de la App 2 (Flutter): 'com.epn.app3_despacho'
  id: 'com.epn.app3_despacho',

  appPath: 'app',
  appResourcesPath: 'App_Resources',

  android: {
    v8Flags: '--expose_gc',
    markingMode: 'none',
  },
} as NativeScriptConfig;