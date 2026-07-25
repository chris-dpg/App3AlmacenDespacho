// =============================================================================
// ARCHIVO: app/app.ts
// DESCRIPCIÓN: Punto de entrada principal de la App 3 - Almacén Central.
//              Aplica la clase 'ns-dark' al frame raíz para forzar el
//              tema oscuro coherente con la App 2 (Flutter).
// =============================================================================

import { Application } from '@nativescript/core';

// Forzamos el tema oscuro al iniciar la app.
Application.setCssFileName('app.css');

Application.run({ moduleName: 'app-root' });

/*
Do not place any code after the application has been started as it will not
be executed on iOS.
*/
