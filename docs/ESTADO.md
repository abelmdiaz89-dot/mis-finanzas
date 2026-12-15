# Estado (versión 0.3)

Probado en navegador: chat, edición, presupuestos, objetivos, plata del mes, calendario, gastos fijos, tarjetas, préstamos, informes PDF y Excel, manual, robot arrastrable, asistente por reglas, elección automática de IA (Gemini simulado), cotización BNA (simulada). Contra PostgreSQL real: privacidad, invitaciones y sincronización. Cuenta y candados en pantalla: contra un servidor simulado.

Sin probar contra lo real: compilación del APK, Supabase, Gemini, Z.ai, modelo local, CriptoYa/DolarAPI desde la app, notificaciones, detección de wifi.

Falta: sincronizar objetivos, presupuestos, tarjetas, préstamos y gastos fijos; app de iOS compilada; importar Excel; avisos de "plata del mes" con la app cerrada; voz; tickets por foto; SQLite nativo; más de un grupo por cuenta.

## 0.4

- El asistente responde cotizaciones (Banco Nación y blue), ayuda de la app con acceso directo, preguntas sobre registros, y anota movimientos.
- Probado con pruebas unitarias y de navegador (cotización simulada). Sin probar contra CriptoYa/DolarAPI reales, Gemini ni el modelo local.

## 0.5

- Sincronización de objetivos, presupuestos, tarjetas, préstamos y gastos fijos (tabla shared_items con RLS; "Solo mío"). Probada contra PostgreSQL real y servidor simulado; falta probar entre los dos teléfonos.
- Con clave de Gemini, el modelo interpreta la pregunta y la app calcula las cifras. Sin probar contra Gemini real.
- Botón para borrar la conversación del asistente.

## 0.6

- Icono de llave con los pasos y enlaces para sacar las claves de Gemini y Z.ai, y botón "Probar". Sin probar contra los servicios reales.

## 0.7

- Android: la app respeta la barra de estado y los botones del teléfono. Sin probar en el dispositivo.
- "Restablecer todo" con contraseña de la cuenta. Probado con servidor simulado.
- Corregida la fecha de la cotización (mostraba el día siguiente de noche).

## 0.8.0
- Pregunta el medio de pago si no se dice; compras con tarjeta van a la cuenta de la tarjeta; deuda anterior; pagar resumen; saldo en Estadísticas.
- Tarjetas nuevas nacen "Solo mío".
- Borrado definitivo de eliminados (migración 0005) con contraseña y doble confirmación.
- "Agregar categoría nueva" arriba de la sección Categorías.
- Probado con pruebas automáticas (servidor simulado y PostgreSQL local). Sin probar en teléfono real.

## 0.8.1
- Las gráficas de Estadísticas siguen lo elegido (semana: por día; mes: por semana + 6 meses; período: según largo). Migración 0005 aplicada en Supabase.

## 0.9.0

- Compras inteligentes: compra por chat, pagos combinados, gasto sin duplicar, despensa, relevamiento, recomendaciones, lista, precios, historial y estadísticas. El robot y el chat entienden frases de despensa.
- Migración 0006 (tabla shop_items con RLS).
- Probado: casos 1 a 7 del pedido (pruebas unitarias, navegador y PostgreSQL real para la privacidad). Sin probar en los teléfonos ni entre los dos equipos.
- No incluido: código de barras, foto del ticket, OCR y voz propia (se puede dictar con el micrófono del teclado).
- La estacionalidad no se calcula: hace falta al menos un año de datos.

## 0.9.1

- Compra: sin lista de comercios precargada (se guardan los escritos), total con ícono de local, barra para escribir abajo, botones chicos arriba de la barra.
- Privacidad de compras en Estadísticas > Nosotros; comercios guardados en Configuración.

## 0.10.0

- Mascota: máquina de estados (core/pet.ts), SVG + CSS sobre el robot original, brazos y piernas progresivos, paseo por zonas libres, el contacto restaura, globos con datos reales, configuración.
- Aprende: palabras por chat, nombre, hábitos, y hace menos lo que se interrumpe.
- No se usó Rive ni Lottie: necesitan archivos diseñados en sus editores.
- Probado en navegador. Sin probar en los teléfonos: batería y fluidez reales.

## 0.11.0

- Sacudir (divierte, marea, enoja) y lanzar con rebote (core/toss.ts).
- Compras: la barra del comercio va abajo.
- El tacho del chat y del asistente se ve siempre (apagado si no hay nada).
- Sin probar en Safari/iPhone ni en teléfonos reales (no hay WebKit en el entorno).

## 0.12.0

- Robot rediseñado (misma identidad: antena y ojos celestes). Al evolucionar desaparece el círculo; brazos desde el cuello, con cuerpo y pies.
- Nuevo: malabares, aplausos, aburrirse, enojarse solo, caminata sobre el piso; pedidos por botones y chat (core/pet.ts order).
- Evoluciona antes: brazos 45 s, piernas 60 s.
- Sin probar en teléfonos reales ni Safari.

## 0.12.2

- Se vuelve a la pantalla de compra de 0.12.0 (se quitó la lista dentro de la compra).
- La lista de Qué comprar se completa con lo que se carga en la compra: tilda, cantidad y precio, o agrega lo nuevo (con carrito). Se deshace al quitar el producto o descartar.

## 0.12.3

- Qué comprar: el período es un botón que despliega las opciones; las recomendaciones quedan plegadas y se ve la lista de compras.
