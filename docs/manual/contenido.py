# Texto del manual: única fuente para Word, PDF y TXT. ('p', texto) párrafo, ('l', [..]) pasos, ('img', nombre) captura.
TITULO = 'Mis finanzas — Manual de uso'
INTRO = 'Paso a paso para anotar, revisar y compartir sus gastos. Las capturas usan datos de ejemplo. Versión 0.6, diciembre de 2026.'
SECCIONES = [
 ('Cómo moverse por la app', [
   ('p', 'El menú de abajo tiene cinco botones: Estadísticas, Movimientos, Inicio (al medio), Objetivos y Configuración. El botón redondo con la cabeza de robot es el asistente y aparece en todas las pantallas.')]),
 ('Anotar gastos e ingresos', [
   ('l', ['Tocá Inicio.', 'Escribí como en un chat y tocá la flecha. Por ejemplo: "gasté 7000 en huevos y 5000 en verduras".', 'Revisá la tarjeta de confirmación: importe, categoría y fecha.', 'Si la app pregunta algo, elegí una opción o volvé a escribir con el importe.']),
   ('p', 'Otros ejemplos: "cobré 1.200.000 de sueldo", "ayer pagué 25 mil de luz con débito", "tengo que pagar 30000 de luz" (queda pendiente), "pagué usd 20 de Netflix". Los importes van en números: 70.000, 70 mil o 70 lucas. No se reconocen escritos solo con letras.'),
   ('img', 'chat')]),
 ('Corregir, eliminar y limpiar el chat', [
   ('l', ['Tocá el registro en el chat o en Movimientos.', 'Cambiá lo que haga falta y tocá Guardar. Si cambiás la categoría, la app la recuerda.', 'Para eliminar, tocá Eliminar dos veces.', 'Para recuperarlo, andá a Movimientos > Ver eliminados y tocalo.']),
   ('p', 'El tacho chico arriba del chat (dos toques) limpia solo la pantalla. Los movimientos quedan guardados.'),
   ('img', 'movimientos')]),
 ('Estadísticas e informes', [
   ('l', ['Tocá Estadísticas.', 'Elegí Semana, Mes o Período.', 'Bajá hasta "Informe del período elegido".', 'Tocá PDF o Excel. En el teléfono se abre Compartir; en la computadora se descarga.']),
   ('p', 'El informe trae resumen y comparación con el período anterior, gastos por categoría, presupuestos (en informes mensuales), objetivos y movimientos. El PDF agrega recomendaciones.'),
   ('img', 'estadisticas')]),
 ('Plata del mes y avisos', [
   ('l', ['Tocá Objetivos.', 'En "Plata de este mes" escribí con cuánto contás y tocá Guardar.', 'Tocá "Activar notificaciones" y aceptá el permiso.']),
   ('p', 'La app resta gastos y ahorro apartado, descuenta lo que vence este mes para calcular cuánto queda por día, y avisa al quedar 50%, 25%, 10% y 0. Este aviso se calcula con la app abierta.'),
   ('img', 'plata')]),
 ('Objetivos y presupuestos', [
   ('l', ['En Objetivos tocá "Nuevo objetivo", poné el importe y, si querés, una fecha.', 'Para sumar dinero a un objetivo, escribí el importe y tocá Aportar.', 'En "Presupuestos del mes" elegí una categoría, poné el límite y tocá "Fijar límite". Avisa al 70%, 90% y 100%.'])]),
 ('Calendario y gastos fijos', [
   ('l', ['Tocá Objetivos > Calendario.', 'Tocá "Agregar gasto fijo": alquiler, expensas, internet, seguro o suscripción, con importe y día.', 'El punto rojo marca un vencimiento pendiente y el verde uno pagado. Tocá un día para ver su detalle.', 'Cuando lo pagues tocá Pagar: se anota el gasto con fecha de hoy.']),
   ('p', 'Si borrás ese gasto, el vencimiento vuelve a quedar pendiente. Al abrir la app se avisa lo vencido y lo que vence en los próximos tres días. La app de Android además deja programado el aviso del día anterior (con las notificaciones activadas).'),
   ('img', 'calendario')]),
 ('Tarjetas y préstamos', [
   ('l', ['Tocá Objetivos > Tarjetas > "Agregar tarjeta": nombre, límite, día de cierre y de vencimiento.', 'Tocá "Agregar compra": importe total, cuotas y fecha. La app calcula el primer vencimiento.', 'Para un préstamo tocá "Agregar préstamo": capital, cuotas, valor de cada cuota y primer vencimiento.', 'Al pagar una cuota tocá Pagar.']),
   ('p', 'Importante: cada cuota cuenta como gasto cuando la marcás pagada. No anotes además la compra ni el pago del resumen en el chat, para no contar dos veces. Si ya anotaste una compra en cuotas, usá el botón "A (tarjeta)" para pasarla. El capital pendiente del préstamo es una aproximación; el banco puede amortizar distinto.'),
   ('img', 'tarjetas')]),
 ('El asistente (robot)', [
   ('l', ['Tocá el robot y preguntá: "¿cómo vamos este mes?", "¿cuánto gasté en huevos?", "¿qué vence?".', 'Para el dólar: "¿a cuánto está el dólar?" o "cuánto son 100 dólares".', 'Para ubicarte: "¿dónde están los candados?". El botón debajo de la respuesta te lleva.', 'Para anotar: "anotá 5000 de pan".', 'El tacho de arriba borra la conversación.', 'Arrastralo con el dedo para ponerlo donde no te moleste.']),
   ('p', 'El icono de llave (arriba en el robot y en Configuración > Asistente de IA) abre los pasos para sacar la clave, con el enlace, el lugar para pegarla y el botón "Probar".'),
   ('l', ['Gemini: entrá a aistudio.google.com/apikey con tu cuenta de Google, tocá "Create API key", copiala, pegala y tocá "Probar".', 'Z.ai (opcional): entrá a z.ai/manage-apikey/apikey-list, creá la cuenta y una clave nueva.', 'La clave se pega en cada teléfono y no se comparte.']),
   ('p', 'Para que entienda las preguntas de cualquier forma, pegá en Configuración > Asistente de IA una clave de Gemini (gratis en aistudio.google.com/apikey), en cada teléfono. Gemini interpreta la pregunta y las cifras las calcula la app. Recibe tu pregunta y un resumen de totales, sin descripciones; en el plan gratuito, Google puede usar y revisar lo enviado. Sin clave, el robot entiende las preguntas más comunes. En modo Automático usa Gemini con wifi; si el teléfono no informa la red (iPhone) y no hay modelo descargado, también.')]),
 ('Lo que se comparte entre los dos', [
   ('p', 'Con la cuenta creada se sincronizan objetivos, presupuestos, tarjetas, préstamos y gastos fijos. En cada objetivo, tarjeta, préstamo o gasto fijo podés tocar "Compartido" para dejarlo en "Solo mío". Los presupuestos son siempre compartidos y cuentan el gasto de los dos. La "Plata de este mes" es de cada uno. Los movimientos siguen protegidos por los candados.')]),
 ('Cuenta, sincronización y candados', [
   ('l', ['En Configuración > Cuenta y sincronización cargá la dirección y la clave pública del servidor (ver la guía de puesta en marcha).', 'Cada persona crea su cuenta.', 'Una toca "Crear grupo" e "Invitar", y le pasa el código a la otra, que toca "Unirme".', 'Para ver lo compartido tocá Estadísticas > Nosotros.', 'En un rubro tocá "Pedir". La otra persona toca "Aceptar" y recién ahí se abre el detalle.', 'Cualquiera puede tocar "Cerrar" para volver a bloquearlo.']),
   ('p', 'Se sincronizan movimientos y categorías. Objetivos, presupuestos, plata del mes, tarjetas, préstamos y gastos fijos quedan en cada teléfono.')]),
 ('Configuración y panel de administración', [
   ('p', 'El icono de hoja con flecha, arriba a la derecha, descarga este manual. Desde Configuración también se elige el tema, la cotización y las categorías.'),
   ('p', 'El dólar se toma del Banco Nación a través de CriptoYa; si no responde, del oficial de DolarAPI, y se indica cuál se usó. También se puede escribir a mano.'),
   ('p', '"Panel de administración" permite a quien creó el grupo cambiar su nombre, invitar o quitar integrantes, ver los totales y configurar categorías. No muestra detalles bloqueados. En la versión web se abre agregando #admin al final de la dirección.'),
   ('img', 'config')]),
 ('Copias de seguridad', [
   ('l', ['En Configuración > Tus datos tocá "Guardar copia de seguridad" y guardá el archivo fuera del teléfono.', 'Para recuperar, tocá "Restaurar copia" y elegí el archivo. Reemplaza lo que haya.']),
   ('p', 'Hacé una copia antes de actualizar o desinstalar la app. La copia no incluye claves de IA ni datos de la otra persona.')]),
]
