# Instalación

Requisitos: Node 22 o superior.

## Web
    npm ci
    npm run dev        # desarrollo, muestra la dirección local
    npm run build      # genera dist/

Para usarla en el teléfono, publicá `dist/` en un alojamiento estático con HTTPS (Cloudflare Pages, Netlify, GitHub Pages; tienen planes gratuitos).

- iPhone: abrir en Safari, Compartir, "Agregar a inicio".
- Android: abrir en Chrome, menú, "Instalar app".

Los datos quedan atados a la dirección web. Si cambiás de dirección, guardá antes una copia y restaurala.

## APK de Android
No se compiló en el entorno donde se desarrolló (no permitía descargar el SDK de Android).

Opción A, sin instalar nada: subí el proyecto a un repositorio de GitHub. El flujo "APK de Android" (`.github/workflows/android.yml`) la compila; se descarga desde la pestaña Actions.

Opción B, en tu computadora con Android Studio:

    npm ci && npm run build && npx cap sync android && npx cap open android

Luego: Build > Build APK(s). Es un APK de prueba (debug); para distribuirlo hace falta firmarlo.

## iOS (requiere Mac con Xcode)
    npm ci && npm run build && npx cap sync ios && npx cap open ios

En Xcode, elegir tu equipo en Signing y ejecutar en el iPhone. Con una cuenta Apple gratuita la instalación vence a los pocos días; para TestFlight o App Store hace falta el programa pago de Apple. La opción gratuita es la versión web en el iPhone.

## Base de datos (Supabase)
La aplicación todavía NO se conecta al backend. Para dejarlo creado:

1. Crear un proyecto en supabase.com.
2. SQL Editor: pegar y ejecutar `supabase/migrations/0001_init.sql`.

Para probar los permisos en una computadora con PostgreSQL (como usuario común, no root; crea y borra una base temporal):

    npm run test:db

En el plan gratuito, Supabase pausa los proyectos sin actividad durante una semana y no hace copias automáticas.

## Pruebas
    npm test
    npm run build && npm run preview     # en otra consola: python3 e2e/smoke.py
La prueba de navegador requiere Python con Playwright.

## Publicar la versión completa (GitHub Pages)
El flujo `.github/workflows/pages.yml` publica la web en cada envío a `main`. En el repositorio: Settings > Pages > Source: GitHub Actions.
Con un repositorio privado, Pages puede requerir un plan pago; Cloudflare Pages o Netlify son alternativas.

## Cuentas, sincronización y candados (Supabase)
1. Ejecutar en el SQL Editor, en orden, `supabase/migrations/0001_init.sql` y `0002_invitaciones.sql`.
2. Authentication > URL Configuration: poner como Site URL la dirección donde publicaste la app.
3. En la app: Configuración > Cuenta y sincronización. Pegar la URL del proyecto y la clave **anon / publishable** (nunca la secreta).
4. Cada persona crea su cuenta. Una crea el grupo, toca Invitar y le pasa el código a la otra, que toca Unirme.
5. Los candados están en Estadísticas > Nosotros.

El cambio de contraseña por correo funciona desde la versión web, no desde la app instalada.

## Asistente de IA
- Gemini: crear una clave en Google AI Studio y pegarla en Configuración. Z.ai: clave desde su plataforma.
- Modelo del teléfono: Configuración > Descargar modelo (con wifi). Queda guardado en el dispositivo.

## Guía paso a paso
Ver `GUIA_PUESTA_EN_MARCHA.md` (APK, firma, Supabase, IA y web).
