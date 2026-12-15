# Texto del manual: única fuente para Word, PDF y TXT.
# ('h', subtítulo) · ('p', párrafo) · ('l', [pasos numerados]) · ('b', [viñetas]) · ('img', captura)
TITULO = 'Mis finanzas — Manual de uso'
INTRO = 'Guía práctica, paso a paso, de todas las funciones. Las capturas usan datos de ejemplo. Versión 0.12.3, diciembre de 2026.'
SECCIONES = [
 ('Empezar en 5 minutos', [
   ('p', 'Si es la primera vez, hacé esto en orden. Cada punto se explica en detalle más adelante.'),
   ('l', ['Instalá la app (sección 2).', 'Entrá con tu cuenta en Configuración > Cuenta y sincronización (sección 16).', 'Tocá Inicio y anotá un gasto: "gasté 8000 en el super".', 'En Objetivos escribí con cuánta plata contás este mes y activá las notificaciones.', 'Cargá tus gastos fijos en Objetivos > Calendario.', 'Si querés que el robot entienda cualquier pregunta, sacá la clave gratis de Gemini (sección 15).']),
   ('h', 'Rutina recomendada'),
   ('b', ['Cada día: anotá los gastos apenas los hacés (10 segundos cada uno).', 'Cada semana: mirá Estadísticas > Semana y corregí lo que haya quedado en otra categoría.', 'Cada mes: cargá la plata del mes, pagá los vencimientos desde el Calendario y guardá una copia de seguridad.'])]),

 ('Instalar y actualizar', [
   ('h', 'Android'),
   ('l', ['En el celular tocá este enlace: github.com/abelmdiaz89-dot/mis-finanzas/releases/latest/download/mis-finanzas.apk', 'Esperá la descarga y abrí el archivo (está en Descargas).', 'Si Android lo pide, permití instalar apps desde esa aplicación.', 'Tocá Instalar (o Actualizar) y abrí la app.']),
   ('p', 'Para actualizar repetí los mismos pasos e instalá encima. No desinstales la app: perderías lo que no esté sincronizado o copiado.'),
   ('h', 'iPhone'),
   ('l', ['Abrí en Safari: abelmdiaz89-dot.github.io/mis-finanzas', 'Tocá el botón Compartir (cuadrado con flecha).', 'Elegí "Agregar a inicio" y confirmá.', 'Abrí siempre la app desde el ícono nuevo e iniciá sesión ahí.']),
   ('p', 'Para actualizar, cerrá la app y volvé a abrirla con internet. El número de versión está al final de Configuración.')]),

 ('Conocer la pantalla', [
   ('b', ['Estadísticas: totales, gráficos, informes y lo compartido ("Nosotros").', 'Movimientos: la lista de todo lo anotado, con buscador.', 'Inicio (al medio): el chat para anotar.', 'Objetivos: plata del mes, objetivos, presupuestos, calendario y tarjetas.', 'Configuración: apariencia, cotizaciones, asistente, cuenta, categorías y copias.', 'Robot (botón redondo flotante): el asistente, disponible en todas las pantallas.']),
   ('p', 'Los botones que borran piden dos toques: el primero cambia a "¿Seguro?" y el segundo confirma.'),
   ('img', 'inicio')]),

 ('Anotar gastos e ingresos', [
   ('l', ['Tocá Inicio.', 'Escribí abajo como en un mensaje.', 'Tocá la flecha (o Enter).', 'Revisá la tarjeta que aparece: importe, categoría y fecha. Si está mal, tocala para corregir.']),
   ('img', 'chat'),
   ('h', 'Qué podés escribir'),
   ('b', ['Un gasto: "gasté 8000 en el super".', 'Varios juntos: "gasté 7000 en huevos y 5000 en verduras" (se guardan dos).', 'Un ingreso: "cobré 1.200.000 de sueldo".', 'En otra fecha: "ayer gasté 3000 en pan", "el lunes puse 20000 de nafta", "el 5/12 pagué 15000 de internet".', 'Con medio de pago: "pagué 25 mil de luz con débito", "con efectivo", "por transferencia".', 'En cuotas: "compré una campera 60000 en 3 cuotas".', 'Pendiente de pago: "tengo que pagar 30000 de luz".', 'En otra moneda: "pagué usd 20 de Netflix".', 'Ahorro: "guardé 50000". No cuenta como gasto.', 'Devolución: "me devolvieron 5000". Resta de los gastos.']),
   ('p', 'El importe va en números: 70000, 70.000, 70 mil, 70 lucas o 1,5 millones. No se reconoce si está escrito solo con letras ("setenta mil").'),
   ('h', 'Cómo lo pagaste'),
   ('p', 'Si no lo decís, la app pregunta: Efectivo, Débito, Transferencia o una tarjeta. El gasto no queda anotado hasta que elijas. También podés contestar escribiendo "efectivo" o "débito".'),
   ('p', 'Para que no pregunte, decilo en el mensaje: "en efectivo", "con débito", "con la Visa". Si escribís varios gastos juntos, pregunta una sola vez.'),
   ('img', 'medio'),
   ('h', 'Cuando la app te pregunta'),
   ('p', 'La app nunca inventa un importe. Si algo no está claro, pregunta: tocá una de las opciones o "Cancelar".'),
   ('b', ['"nafta 70": pregunta si son $ 70 o $ 70.000.', 'Varios números en una frase: pregunta cuál es el importe.', 'Transferencias a otra persona: pregunta si es gasto, ingreso o entre tus cuentas.', 'Sin número: volvé a escribir el mensaje con el importe.']),
   ('img', 'pregunta'),
   ('p', 'Si escribís un plan ("voy a gastar 5000") no se registra nada.')]),

 ('Compras inteligentes', [
   ('p', 'El carrito arriba a la izquierda, en Inicio, abre las compras del súper, la despensa del hogar y las recomendaciones. La flecha de arriba vuelve al chat.'),
   ('h', 'La lista se completa sola'),
   ('p', 'Mientras cargás una compra, "Qué comprar > Lista de compras" la acompaña: lo que agregás y ya estaba en la lista se tilda y toma la cantidad y el precio de la compra; lo que no estaba se agrega tildado. Los que vienen de una compra llevan un carrito chiquito. Si quitás un producto de la compra o la descartás, la lista vuelve a como estaba.'),
   ('h', 'Cargar una compra'),
   ('l', ['Tocá el carrito, escribí dónde estás comprando y tocá la flecha. El comercio queda guardado: la próxima lo tocás.', 'Escribí cada producto en la barra de abajo, como en WhatsApp: "yerba 4 x 5000", "5 edulcorante 2500", "arroz 1kg 2 x 1800", "carne 1,5 kg total 12000".', 'El precio es por unidad. Si es el total del renglón, poné "total" delante.', 'Con + y − cambiás la cantidad. Tocando el producto editás precio, categoría, observaciones y vencimiento.', 'Arriba de la barra: Descartar, Guardar (deja el borrador) y Finalizar. Al finalizar elegí cómo pagaste y confirmá.']),
   ('p', 'Arriba queda el total; el ícono del local muestra comercio, fecha y cantidad. Para quitar un comercio: Configuración > Comercios guardados.'),
   ('p', 'El borrador se guarda solo: podés cerrar la app y seguir después. Los productos ya comprados aparecen como sugerencias con su último precio.'),
   ('img', 'compra'),
   ('h', 'Cómo se anota el gasto'),
   ('b', ['La compra crea el gasto sola: no hace falta escribirlo en Inicio.', 'Si ya lo habías anotado, elegilo en "¿Ya anotaste este gasto en Inicio?" y no se duplica.', 'Para pagar con varios medios tocá "+ Pago combinado". Las partes tienen que sumar el total.', 'Con crédito y una tarjeta cargada, queda en la tarjeta con sus cuotas y se descuenta al pagar el resumen.']),
   ('h', 'Despensa'),
   ('p', 'Muestra cuánto queda de cada cosa. "Verificado hoy" es lo que contaste; "estimado" es un cálculo según el consumo.'),
   ('b', ['"Ya tengo en casa": escribí "2 yerba" para anotar lo que no compraste con la app.', 'Tocando un producto: Quedan, Usé, Se venció / tiré, Ajustar o A la lista.', 'Si el mismo producto quedó con dos nombres, usá "Es el mismo producto que otro".', 'También podés escribir en Inicio o al robot: "quedan 2 yerbas", "se terminó el papel higiénico", "usamos 1 edulcorante", "compré 3 paquetes de yerba en el almacén" (sin precio: suma stock y no anota gasto).']),
   ('h', 'Relevar antes de comprar'),
   ('l', ['En Despensa tocá "Relevar stock antes de comprar".', 'Elegí para cuántos días querés comprar.', 'En cada producto escribí cuánto queda o marcá Agotado, Disponible, No recuerdo o No lo compré.', 'Leé la sugerencia que aparece debajo y tocá "Guardar relevamiento".']),
   ('img', 'relevar'),
   ('h', 'Qué comprar y lista'),
   ('p', 'En "Qué comprar" tocá el botón de arriba (muestra los días elegidos) y elegí 15, 30, 60, 90, 120 días u otro número. Las recomendaciones están plegadas: tocá "Para los próximos N días" para verlas; por defecto queda a la vista solo la lista de compras. Cada recomendación explica por qué y dice en qué se basa:'),
   ('b', ['Con datos: sale de relevamientos.', 'Estimación: sale de pocas mediciones; tomala como orientación.', 'Información insuficiente: no hay cómo calcularlo, así que no inventa una cantidad.']),
   ('p', '"Armar la lista con esto" pasa las cantidades a la lista de compras, que ven los dos. Se tilda sola cuando confirmás una compra con ese producto.'),
   ('img', 'quecomprar'),
   ('h', 'Cómo aprende'),
   ('p', 'El consumo se calcula así: lo que había, más lo comprado, menos lo que encontraste. Cada relevamiento nuevo lo corrige, y lo reciente pesa más. En el producto ves cuánto había estimado y cuánto había en realidad. Conviene relevar una o dos veces por mes.'),
   ('h', 'Precios e historial'),
   ('b', ['Precios: compara comercios por unidad, kilo o litro, muestra subas, el mejor precio visto y la evolución. Para comparar envases distintos, escribí el contenido ("yerba 500g").', 'Historial: cada compra con su detalle. "Corregir" la reabre; "Eliminar" quita también su gasto y su stock.', 'En "Ver eliminadas" podés recuperarlas, o tildarlas y borrarlas para siempre con tu contraseña.', 'En Estadísticas, "Compras del súper" muestra el gasto por comercio, categoría y producto, las cantidades y el consumo.']),
   ('h', 'Qué ve la otra persona'),
   ('p', 'Se elige en Estadísticas > Nosotros, junto a los candados, en "Mis compras".'),
   ('b', ['La despensa y la lista son del hogar: las ven los dos, sin precios.', 'Los totales por comercio y rubro se comparten (se puede apagar).', 'El detalle de tus compras es solo tuyo, salvo que actives "Mostrar el detalle".', 'La comparación de precios usa tus compras y las que te compartan.']),
   ('h', 'Preguntale al robot'),
   ('b', ['"¿Qué tengo que comprar para 4 meses?"', '"Armame la lista para un mes"', '"¿Cuánto queda de yerba?" o "¿cuánto dura el papel higiénico?"', '"¿Dónde está más barata la yerba?"', '"Consejos de compras" o "¿qué aprendiste de nuestro consumo?"'])]),

 ('Corregir, eliminar y recuperar', [
   ('h', 'Corregir un movimiento'),
   ('l', ['Tocá la tarjeta en Inicio o el renglón en Movimientos.', 'Cambiá importe, moneda, tipo, categoría, descripción, fecha, medio de pago o estado.', 'Tocá Guardar.']),
   ('p', 'Cuando cambiás la categoría, la app aprende: la próxima vez que escribas la misma palabra usa la que elegiste.'),
   ('img', 'editar'),
   ('h', 'Eliminar y recuperar'),
   ('l', ['Abrí el movimiento, tocá Eliminar y después "¿Seguro?".', 'Para recuperarlo, andá a Movimientos > "Ver eliminados".', 'Tocalo y vuelve a la lista.']),
   ('h', 'Marcar pagado un pendiente'),
   ('p', 'En Movimientos, debajo del renglón pendiente tocá "Marcar pagado hoy".'),
   ('h', 'Limpiar el chat'),
   ('p', 'El tacho chico arriba del chat (dos toques) limpia solo la pantalla. Los movimientos quedan guardados.')]),

 ('Movimientos: buscar y filtrar', [
   ('l', ['Tocá Movimientos.', 'Escribí en "Buscar" una palabra de la descripción o de la categoría.', 'Para ver un solo rubro, andá a Estadísticas y tocá la categoría en la lista del gráfico.', 'Para quitar el filtro, tocá la etiqueta con ✕.']),
   ('img', 'movimientos')]),

 ('Estadísticas e informes', [
   ('h', 'Ver tus números'),
   ('l', ['Tocá Estadísticas y dejá elegido "Míos".', 'Elegí Semana, Mes o Período (con fechas Desde y Hasta).', 'Arriba ves Ingresos, Gastos, Resultado y lo Apartado como ahorro, comparado con el período anterior.', 'Bajá para ver gastos por categoría, las barras de ingresos y gastos (tocá una para ver sus números), el resultado acumulado y las recomendaciones.']),
   ('b', ['Semana: las barras muestran día por día, de lunes a domingo.', 'Mes: semana por semana, y debajo la comparación de los últimos 6 meses.', 'Período: por día, semana o mes, según cuántos días elijas.']),
   ('p', 'Semana y Mes muestran lo mismo si todo lo anotado en el mes es de esta semana, o si todavía no anotaste nada.'),
   ('p', 'El "resultado acumulado" es la suma de ingresos menos gastos anotados. No es el saldo de tus cuentas.'),
   ('img', 'estadisticas'),
   ('h', 'Sacar un informe en PDF o Excel'),
   ('l', ['Elegí el período.', 'Bajá hasta "Informe del período elegido".', 'Tocá PDF o Excel.', 'En el teléfono instalado se abre Compartir (guardar, WhatsApp, correo); en la web se descarga.']),
   ('p', 'El informe trae resumen y comparación, categorías, presupuestos (si es un mes completo), objetivos y movimientos. El PDF agrega recomendaciones.')]),

 ('Plata del mes y avisos', [
   ('l', ['Tocá Objetivos.', 'En "Plata de este mes" escribí con cuánto contás y tocá Guardar.', 'Tocá "Activar notificaciones" y aceptá el permiso.']),
   ('p', 'La barra muestra cuánto queda y cuánto podés gastar por día hasta fin de mes, ya descontando lo pendiente de pago. Si al ritmo actual no llega, te dice cerca de qué día se termina.'),
   ('p', 'Te avisa al quedar 50%, 25%, 10% y 0. Este aviso se calcula con la app abierta. En iPhone las notificaciones requieren tener la app agregada a inicio.'),
   ('p', 'Si un mes no cargás nada, usa el último monto. La plata del mes es de cada persona: no se comparte.'),
   ('img', 'plata')]),

 ('Objetivos de ahorro y presupuestos', [
   ('h', 'Crear un objetivo'),
   ('l', ['En Objetivos tocá "Nuevo objetivo".', 'Poné el importe que querés juntar.', 'Opcional: nombre, fecha objetivo, ahorro inicial, aporte mensual y prioridad.', 'Tocá Guardar.']),
   ('p', 'Con fecha, la app calcula cuánto apartar por mes, semana y día.'),
   ('h', 'Sumar plata'),
   ('p', 'En la tarjeta del objetivo escribí el importe y tocá Aportar. Si el objetivo es compartido, se ve lo que puso la otra persona, sin el detalle.'),
   ('h', 'Poner un límite por categoría'),
   ('l', ['Bajá a "Presupuestos del mes".', 'Elegí la categoría y escribí el límite (o tocá el valor sugerido).', 'Tocá "Fijar límite".']),
   ('p', 'Avisa en pantalla al llegar al 70%, 90% y 100%. Con la cuenta creada, los presupuestos son compartidos y cuentan el gasto de los dos.'),
   ('img', 'objetivos')]),

 ('Calendario y gastos fijos', [
   ('h', 'Cargar un gasto fijo'),
   ('l', ['Tocá Objetivos > Calendario.', 'Tocá "Agregar gasto fijo".', 'Poné qué es (alquiler, expensas, internet, seguro, suscripción), el importe, el día de vencimiento y la categoría.', 'Tocá Guardar.']),
   ('h', 'Pagarlo cuando vence'),
   ('l', ['En el calendario, el punto rojo es un vencimiento pendiente y el verde uno pagado.', 'Tocá el día (o buscalo en "Vencimientos del mes").', 'Tocá Pagar: se anota el gasto con fecha de hoy.']),
   ('p', 'No lo anotes además en el chat, porque se contaría dos veces. Si borrás ese gasto, el vencimiento vuelve a quedar pendiente.'),
   ('p', 'Al abrir la app se avisa lo vencido y lo que vence en los próximos tres días. La app de Android deja además programado el aviso del día anterior (con las notificaciones activadas).'),
   ('img', 'calendario')]),

 ('Tarjetas de crédito', [
   ('p', 'Lo que se paga en efectivo, débito o transferencia se descuenta en el momento. Lo que se compra con tarjeta queda en la cuenta de la tarjeta y se descuenta de tus ingresos cuando pagás el resumen.'),
   ('h', 'Crear la tarjeta'),
   ('l', ['Tocá Objetivos > Tarjetas > "Agregar tarjeta".', 'Poné nombre, límite, día de cierre y día de vencimiento. Guardar.']),
   ('p', 'Se crea como "Solo mío". Si la pasás a "Compartido", la otra persona ve sus compras.'),
   ('h', 'Cargar lo que ya debías'),
   ('l', ['En la tarjeta tocá "Cargar deuda anterior".', 'Poné cuánto pagás por cuota, cuántas cuotas faltan y el próximo vencimiento. Si es el total del resumen, dejá 1 cuota.', 'Tocá Guardar.']),
   ('h', 'Compras nuevas'),
   ('b', ['En el chat: "gasté 30000 en ropa con la Visa" o "compré una campera 60000 en 3 cuotas".', 'O en la tarjeta, "Agregar compra" (ahí podés poner cuotas con interés).']),
   ('h', 'Pagar'),
   ('l', ['En la tarjeta tocá "Pagar resumen" y después "¿Seguro?": marca todo lo que vence en ese resumen.', 'Para una sola cuota, tocá "Pagar" en su renglón.']),
   ('p', 'No anotes además el pago del resumen en el chat. En Estadísticas, "Tarjetas (este mes)" muestra lo que te queda después del próximo resumen.'),
   ('p', 'Las compras con tarjeta que anotaste antes de crearla aparecen abajo: tocá "A (nombre de tarjeta)" para pasarlas.'),
   ('img', 'tarjetas')]),

 ('Préstamos y deudas', [
   ('l', ['Tocá Objetivos > Tarjetas y bajá a "Préstamos y deudas".', 'Tocá "Agregar préstamo".', 'Poné qué es, capital recibido, cantidad de cuotas, valor de cada cuota y primer vencimiento.', 'Si ya pagaste algunas, indicá cuántas.', 'En cada pago tocá Pagar.']),
   ('p', 'Ves cuotas pagas, lo que falta, el interés total y el capital pendiente. El capital es una aproximación: el banco puede calcularlo distinto.')]),

 ('El asistente (robot)', [
   ('l', ['Tocá el botón del robot.', 'Tocá una sugerencia o escribí tu pregunta.', 'Tocá la flecha.', 'Si la respuesta tiene un botón ("Ir a…"), tocalo y te lleva a esa pantalla.']),
   ('img', 'robot'),
   ('h', 'Preguntas sobre tu plata'),
   ('b', ['"¿Cómo vamos este mes?"', '"¿Cuánto gasté esta semana?" · "¿y el mes pasado?" (con Gemini entiende la continuación)', '"¿Cuánto gasté en huevos?" · "¿cuánto gasté en nafta?"', '"¿En qué gasté más?"', '"¿Cuánto me queda?"', '"¿Cuánto cobré este mes?"', '"Mis últimos movimientos"', '"¿Qué vence este mes?"', '"¿Cuánto debo de la tarjeta?"', '"¿Cómo van mis presupuestos?" · "¿cómo van mis objetivos?"', '"Dame consejos para ahorrar"']),
   ('h', 'Dólar y euro'),
   ('b', ['"¿A cuánto está el dólar?": compra y venta del Banco Nación, y el blue.', '"¿Cuánto son 100 dólares?"', '"200.000 pesos en dólares"', '"¿A cuánto está el euro?"']),
   ('h', 'Dónde está cada cosa y cómo se usa'),
   ('b', ['"¿Dónde están los candados?"', '"¿Cómo exporto a PDF?"', '"¿Cómo cargo una tarjeta?"', '"¿Cómo hago una copia de seguridad?"']),
   ('h', 'Anotar desde el robot'),
   ('p', 'Empezá con "anotá": "anotá 5000 de pan". También sirve "gasté 3000 en nafta". Contesta qué anotó y lo podés corregir en Inicio.'),
   ('h', 'La mascota'),
   ('p', 'El robot parpadea, mira y reacciona cuando anotás. Si no lo tocás, evoluciona de a poco: primero mira y se aburre; cerca de los 45 segundos se le va el círculo y le salen cuerpo y brazos desde el cuello, después las piernas, y entonces camina, hace malabares, baila, aplaude, juega, estudia, se enoja o se duerme.'),
   ('b', ['Si ya le salieron brazos o piernas, o está lejos, un toque lo devuelve a su forma y lugar. Otro toque abre el asistente.', 'Si está en su forma original, un toque lo saluda y abre el asistente.', 'Cuando usás la app vuelve a su lugar para no tapar botones.', 'Festeja ahorros y metas cumplidas y se preocupa si se pasa un presupuesto.', 'Si interrumpís seguido una actividad, la hace menos.']),
   ('h', 'Pedirle cosas'),
   ('p', 'Abrí el asistente y tocá uno de los botones de abajo (Caminá, Malabares, Bailá, Jugá, Divertite, Aburrite, Enojate, Dormí), o escribilo: "hacé malabares", "caminá", "enojate". La ventana se cierra para que lo veas. Un toque lo devuelve a su forma original.'),
   ('h', 'Jugar con él'),
   ('b', ['Agitalo un poco sin soltarlo: se divierte.', 'Agitalo más fuerte: se marea.', 'Si lo mareás otra vez enseguida, se enoja.', 'Lanzalo y soltalo en movimiento: vuela, rebota y queda abajo.', 'Si lo soltás despacio, queda donde lo dejaste.']),
   ('h', 'Enseñarle'),
   ('b', ['"Aprendé que birra es bebidas": la próxima vez clasifica solo.', '"Me llamo Abel": te saluda por tu nombre.', '"¿Qué aprendiste?": te cuenta tus hábitos (desde 5 gastos), las palabras enseñadas y el consumo de la casa.']),
   ('h', 'Controlarlo'),
   ('p', 'En Configuración > Robot asistente (mascota): animaciones, globos, desplazamiento, modo discreto, frecuencia, restablecer apariencia y olvidar lo aprendido. Con frecuencia "Mucha" evoluciona en la mitad del tiempo. Si el teléfono tiene activado "reducir movimiento", no se anima.'),
   ('h', 'Moverlo y limpiar'),
   ('b', ['Mantené apretado el robot y arrastralo donde no moleste; recuerda el lugar.', 'El icono de tacho, arriba, borra la conversación.', 'La ✕ cierra la ventana.', 'El icono de llave abre la ayuda para las claves.']),
   ('p', 'La respuesta indica abajo quién la dio: "App" o las reglas del teléfono, o el modelo usado. Lo que redacta un modelo puede tener errores. El robot usa lo que ve tu teléfono, nunca el detalle bloqueado de la otra persona.')]),

 ('Inteligencia artificial: claves y modos', [
   ('p', 'Sin configurar nada, el robot responde las preguntas más comunes. Con Gemini entiende cualquier forma de preguntar: el modelo interpreta y la app calcula las cifras.'),
   ('h', 'Sacar la clave de Gemini (gratis)'),
   ('l', ['Tocá el icono de llave (en el robot o en Configuración > Asistente de IA).', 'Tocá "Ir a sacar la clave de Gemini" (aistudio.google.com/apikey).', 'Entrá con tu cuenta de Google y aceptá los términos.', 'Tocá "Create API key" o usá la que ya aparezca, y copiala.', 'Volvé a la app, pegala en "Pegar clave de Gemini" y tocá "Probar".', 'Tiene que aparecer "La clave funciona". Repetí en el otro teléfono.']),
   ('img', 'clave'),
   ('p', 'No compartas la clave con nadie. Queda guardada solo en ese teléfono. Gemini recibe tu pregunta, las anteriores y un resumen de totales con nombres de categorías y objetivos, sin descripciones. En el plan gratuito, Google puede usar y revisar lo enviado.'),
   ('h', 'Z.ai (opcional)'),
   ('p', 'Es otra opción en línea. Sacá la clave en z.ai/manage-apikey/apikey-list, pegala igual y elegí Z.ai en Configuración > Asistente de IA.'),
   ('h', 'Elegir cuándo usar cada uno'),
   ('b', ['Automático: con wifi usa el servicio en línea; con datos móviles o sin conexión, el modelo del teléfono. Si el teléfono no informa la red (iPhone) y no hay modelo descargado, usa el de en línea.', 'Manual > Gemini: lo usa siempre que haya internet, también con datos. Es lo recomendable si querés respuestas libres en todo momento.', 'Modelo del teléfono: se descarga una vez con wifi (490 a 806 MB), no necesita clave y no envía nada afuera. Es más limitado y necesita buena memoria.'])]),

 ('Cuenta, grupo y sincronización', [
   ('p', 'El servidor ya está configurado. Las dos cuentas de esta instalación ya están creadas en un mismo grupo y no se aceptan registros nuevos.'),
   ('h', 'Entrar'),
   ('l', ['Tocá Configuración > Cuenta y sincronización.', 'Escribí correo y contraseña.', 'Tocá Entrar.']),
   ('p', 'Sincroniza solo al abrir la app, después de cada cambio y cada minuto mientras está abierta. Sin internet podés seguir anotando: se envía al volver la conexión. "Sincronizar ahora" lo fuerza.'),
   ('h', 'Invitar (solo en una instalación nueva)'),
   ('l', ['Una persona toca "Crear grupo" y después "Invitar".', 'Le pasa el código a la otra (vale 48 horas, un solo uso).', 'La otra crea su cuenta, escribe el código y toca "Unirme".']),
   ('p', '"Compartir el total de mis ingresos" decide si la otra persona ve cuánto ingresaste en total.')]),

 ('Nosotros y los candados', [
   ('p', 'Los dos ven los totales, pero el detalle de cada categoría del otro está cerrado hasta que ambos acepten.'),
   ('l', ['Tocá Estadísticas > Nosotros.', 'Elegí Semana o Mes.', 'En la categoría que quieras tocá "Pedir".', 'La otra persona entra al mismo lugar y toca "Aceptar".', 'Recién ahí aparece abajo "Detalle abierto del otro".', 'Cualquiera puede tocar "Cerrar" para volver a bloquearlo.']),
   ('b', ['Cerrado: nadie ve el detalle del otro.', 'Esperando al otro: vos pediste y falta que acepte.', 'Te piden abrirlo: te toca decidir.', 'Abierto: los dos ven el detalle de esa categoría.'])]),

 ('Qué se comparte: Compartido y Solo mío', [
   ('b', ['Movimientos: cada uno ve los suyos; los del otro solo con candado abierto.', 'Objetivos, tarjetas, préstamos y gastos fijos: compartidos, salvo que los pongas en "Solo mío".', 'Presupuestos: siempre compartidos.', 'Plata del mes, claves y chat: de cada teléfono.']),
   ('l', ['Buscá el botón "👥 Compartido" en el objetivo, tarjeta, préstamo o gasto fijo.', 'Tocalo para pasar a "🔒 Solo mío".', 'Tocalo otra vez para volver a compartir.']),
   ('p', 'Solo quien lo creó puede cambiarlo. Los nombres de lo compartido (por ejemplo, una compra en cuotas) los ve la otra persona. Si los dos cargaron lo mismo, aparece dos veces: borren uno.')]),

 ('Categorías', [
   ('h', 'Agregar una categoría'),
   ('l', ['Tocá Configuración > "Categorías (agregar o cambiar)".', 'Arriba, en "Agregar categoría nueva", escribí el nombre.', 'Elegí "Como rubro principal" o "Dentro de…".', 'Tocá Agregar. Ya podés usar ese nombre en el chat.']),
   ('h', 'Cambiar o borrar'),
   ('l', ['Abrí un rubro para ver sus subcategorías.', 'Para renombrar, escribí sobre el nombre y tocá afuera.', 'Con las flechas cambiás el orden; con ✕ (dos toques) se borra.']),
   ('p', 'Al borrar una categoría, sus movimientos pasan a "Varios". No se pierden.')]),

 ('Configuración y panel de administración', [
   ('b', ['Icono de hoja con flecha (arriba a la derecha): descarga este manual en PDF.', 'Apariencia: Automático, Claro u Oscuro.', 'Cotizaciones: "Actualizar ahora" o escribí el valor a mano. Indica de dónde salió y la fecha.', 'Panel de administración: quien creó el grupo puede cambiar el nombre, invitar o quitar integrantes, ver totales y ordenar categorías. No muestra detalles bloqueados. En la web se abre agregando #admin al final de la dirección.']),
   ('p', 'El dólar es el de venta del Banco Nación (publicado por CriptoYa); si no responde, el oficial de DolarAPI. Cada movimiento en moneda extranjera guarda la cotización del momento. Si falta, no entra en los totales en pesos hasta que la cargues al editarlo.'),
   ('img', 'config')]),

 ('Copias de seguridad', [
   ('l', ['Tocá Configuración y bajá a "Tus datos".', 'Tocá "Guardar copia de seguridad".', 'Guardá el archivo fuera del teléfono (Drive, correo).', 'Para recuperar tocá "Restaurar copia" y elegí el archivo.']),
   ('p', 'Restaurar reemplaza los datos actuales. La copia no incluye claves de IA, datos de la cuenta ni datos de la otra persona. "Exportar a Excel (CSV)" baja todos tus movimientos en una planilla.')]),

 ('Restablecer todo (empezar de cero)', [
   ('l', ['Guardá antes una copia de seguridad.', 'Tocá Configuración y bajá hasta "Restablecer todo".', 'Escribí la contraseña de tu cuenta.', 'Tocá "Borrar todo lo mío" y después "¿Seguro?".']),
   ('p', 'Deja en cero tus movimientos, chat, plata del mes, objetivos, presupuestos, tarjetas, préstamos y gastos fijos, en el teléfono y en la cuenta, y vuelve a cerrar los candados que habías aceptado. Lo tuyo que era compartido desaparece también del otro teléfono. No toca lo de la otra persona, las categorías, la cuenta ni las claves.'),
   ('p', 'Los movimientos se pueden recuperar uno por uno en Movimientos > Ver eliminados; lo demás no. Sin sesión iniciada solo limpia ese teléfono y pide escribir BORRAR.'),
   ('h', 'Borrar también los eliminados'),
   ('l', ['Al terminar de restablecer aparece la casilla "Borrar también los eliminados", sin marcar.', 'Tildala, volvé a escribir tu contraseña.', 'Tocá "Borrar para siempre" y después "¿Seguro?".']),
   ('p', 'Borra para siempre todos tus movimientos eliminados, de la cuenta y del teléfono. No se pueden recuperar. No toca los de la otra persona. Si cerraste la ventana, repetí "Restablecer todo" y la casilla vuelve a aparecer. Las copias de seguridad que guardaste como archivo no cambian.')]),
 ('Si algo no funciona', [
   ('h', 'No veo los cambios nuevos'),
   ('p', 'Mirá la versión al final de Configuración. Android: instalá el APK nuevo. iPhone: cerrá la app del todo y abrila con internet.'),
   ('h', 'No aparece lo que cargó la otra persona'),
   ('b', ['Los dos teléfonos tienen que tener la versión nueva y haber entrado a su cuenta.', 'Tocá "Sincronizar ahora" en ambos.', 'Verificá que no esté en "Solo mío". Los movimientos necesitan el candado abierto.']),
   ('h', 'La clave de Gemini falla'),
   ('b', ['"Clave rechazada": copiala de nuevo, completa y sin espacios.', '"Límite gratuito": esperá y probá más tarde.', '"No se pudo probar": revisá la conexión.']),
   ('h', 'El robot responde con "Reglas (sin modelo)"'),
   ('p', 'No hay un modelo disponible para esa conexión. Elegí Manual > Gemini en Configuración > Asistente de IA.'),
   ('h', 'No llegan los avisos'),
   ('p', 'Tocá "Activar notificaciones" en Objetivos y revisá que el teléfono las permita para esta app. El aviso de plata del mes aparece con la app abierta.'),
   ('h', 'No aparece la cotización'),
   ('p', 'Sin conexión queda la última. Podés escribirla a mano en Configuración > Cotizaciones.')]),
]
