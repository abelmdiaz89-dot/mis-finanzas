---
title: "Mis finanzas — Guía de puesta en marcha"
---

Orden recomendado: 1) APK, 2) base de datos, 3) asistente de IA, 4) web (opcional), 5) prueba final.

# 1. APK de Android (GitHub)

1. Entrá a github.com con tu cuenta y tocá **New repository**.
2. Nombre: **mis-finanzas**. Elegí **Private**, marcá **Add a README** y creá.
3. Cargá la firma: en el repositorio, **Settings > Secrets and variables > Actions > New repository secret**. Nombre: `ANDROID_KEYSTORE_B64`. Valor: todo el contenido del archivo `firma-android-secreta.txt`. Guardá ese archivo en un lugar privado.
4. Subí el código. Opción fácil: avisale a Claude que el repositorio está creado y lo sube él. Opción manual, en una computadora: descomprimí el zip y subilo con GitHub Desktop (la carpeta oculta `.github` tiene que ir incluida).
5. Abrí la pestaña **Actions > APK de Android** y esperá el tilde verde. Si aparece una cruz roja, copiá el error y mandámelo: el APK todavía no se compiló nunca.
6. Entrá a esa ejecución y, en **Artifacts**, descargá `mis-finanzas-apk`. Es un zip: adentro está `app-debug.apk`.
7. Pasalo al teléfono, abrilo y permití "instalar aplicaciones desconocidas" para la app que lo abre.

Es un APK de prueba para uso propio, no para Play Store. Antes de instalar una versión nueva, guardá una copia de seguridad.

# 2. Cuentas y candados (Supabase)

**Ya está hecho:** el proyecto `mis-finanzas` (São Paulo), las tablas y los candados. La app ya trae la dirección y la clave pública. Falta:

1. En supabase.com, abrí el proyecto y andá a **Authentication > Sign In / Providers > Email**. Desactivá **Confirm email** y guardá. Sin esto la otra persona no puede entrar: el correo incluido solo envía mensajes a los miembros de tu organización.
2. En la app, cada uno: **Configuración > Cuenta y sincronización**, nombre, correo y contraseña, y **Crear cuenta**. Después **Entrar** si no entró solo.
3. Uno toca **Crear grupo**, luego **Invitar**, y le pasa el código al otro, que toca **Unirme**.
4. Cuando ya estén los dos, en la misma pantalla de Supabase desactivá **Allow new users to sign up**.

Anoten bien las contraseñas: la recuperación por correo no va a funcionar para quien no sea miembro de la organización, salvo que se configure un servidor de correo propio. El plan gratuito se pausa tras una semana sin uso y no hace copias automáticas.

# 3. Asistente de IA

1. **Gemini**: en aistudio.google.com creá una clave (**Get API key**) y pegala en Configuración > Asistente de IA. En el plan gratuito Google puede usar y revisar lo que se envía.
2. **Z.ai** (opcional): creá una cuenta en z.ai, generá una clave en la sección API Keys y pegala en la app.
3. **Modelo en el teléfono**: con wifi, elegí Qwen y tocá **Descargar modelo** (unos 490 MB). Probalo antes de depender de él: en teléfonos con poca memoria puede fallar o ser muy lento.

Cada uno pega su propia clave en su teléfono.

# 4. Versión web (opcional: iPhone, computadora y panel)

1. GitHub Pages es gratis solo en repositorios **públicos**. Para publicar la web, en Settings > General > Danger Zone cambiá la visibilidad a Public. El código no contiene claves ni datos.
2. En **Settings > Pages > Source** elegí **GitHub Actions**. En **Actions > Publicar web** tocá **Run workflow**.
3. La dirección queda en Settings > Pages. Ponela en Supabase: **Authentication > URL Configuration > Site URL**.
4. En iPhone: abrila en Safari, **Compartir > Agregar a inicio**. El panel de administración se abre agregando `#admin` al final.

Una app nativa de iPhone requiere una Mac y una cuenta de desarrollador de Apple paga.

# 5. Prueba final, con los dos teléfonos

- Cada uno anota un gasto y toca Sincronizar ahora.
- En Estadísticas > Nosotros se ven los totales y ningún detalle.
- Uno toca **Pedir** en un rubro: sigue cerrado. El otro toca **Aceptar**: se abre. Uno toca **Cerrar**: desaparece en la próxima sincronización.
- Preguntale algo al robot con wifi y con datos, y fijate debajo de la respuesta quién contestó.
- Cargá un gasto fijo que venza mañana, activá las notificaciones y revisá que llegue el aviso.
- Actualizá la cotización y compará con la del Banco Nación.

Estas pruebas no se pudieron hacer antes con los servicios reales. Si algo falla, mandame una captura.
