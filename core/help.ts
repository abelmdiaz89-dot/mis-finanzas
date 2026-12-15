// Guía de la app que usa el asistente: qué hace cada cosa, dónde está y cómo llegar.
export interface Go { tab: 'stats' | 'movs' | 'inicio' | 'goals' | 'config'; view?: string; section?: string; label: string }
export interface Topic { keys: RegExp; title: string; text: string; go?: Go }

// Orden: de lo más específico a lo más general (gana el primero que coincide).
export const TOPICS: Topic[] = [
  { keys: /carrito|supermercado|compras inteligentes|despensa|stock|relevar|lista de compras/, title: 'Compras inteligentes',
    text: 'Botón del carrito, arriba a la izquierda en Inicio. Compra: escribí dónde estás (queda guardado) y abajo "yerba 4 x 5000". Despensa: lo que queda y "Relevar stock". Qué comprar: cuánto llevar para 15 a 120 días y la lista. Precios e Historial. Qué ve la otra persona se elige en Estadísticas > Nosotros.', go: { tab: 'inicio', view: 'shop', label: 'Ir a Compras' } },
  { keys: /solo mio|comparti(r|do) (un |el |la )?(objetivo|tarjeta|prestamo|gasto)|sincroniz/, title: 'Compartir',
    text: 'Objetivos, presupuestos, tarjetas, préstamos y gastos fijos se sincronizan entre los dos. En cada objetivo, tarjeta, préstamo o gasto fijo, el botón "Compartido / Solo mío" decide si la otra persona lo ve.', go: { tab: 'goals', label: 'Ir a Objetivos' } },
  { keys: /candado|desbloque|bloque|nosotros|detalle del otro|compartid/, title: 'Candados',
    text: 'En Estadísticas > Nosotros. Cada rubro arranca cerrado: tocá "Pedir"; cuando la otra persona toca "Aceptar", se abre. "Cerrar" lo vuelve a bloquear.', go: { tab: 'stats', view: 'group', label: 'Ir a los candados' } },
  { keys: /informe|reporte|pdf|excel|exportar/, title: 'Informes',
    text: 'En Estadísticas, abajo de todo: "Informe del período elegido", botones PDF y Excel. Antes elegí Semana, Mes o Período.', go: { tab: 'stats', label: 'Ir a Estadísticas' } },
  { keys: /manual|instructivo/, title: 'Manual',
    text: 'En Configuración, el icono de hoja con flecha arriba a la derecha descarga el manual en PDF.', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /gasto fijo|fijos|alquiler|expensas|vencimiento|calendario|suscripcion/, title: 'Calendario y gastos fijos',
    text: 'En Objetivos > Calendario. "Agregar gasto fijo" carga alquiler o servicios; al pagarlo tocá "Pagar".', go: { tab: 'goals', view: 'calendar', label: 'Ir al Calendario' } },
  { keys: /tarjeta|cuota|prestamo|deuda|efectivo|debito|credito|como pague|medio de pago/, title: 'Tarjetas y préstamos',
    text: 'Al anotar un gasto decí "en efectivo", "con débito" o "con la (tarjeta)"; si no, te pregunto. En Objetivos > Tarjetas: "Agregar tarjeta", "Cargar deuda anterior" y "Pagar resumen". Lo comprado con tarjeta se descuenta cuando lo pagás.', go: { tab: 'goals', view: 'cards', label: 'Ir a Tarjetas' } },
  { keys: /plata del mes|cuanta plata|con cuanto|aviso|notificacion/, title: 'Plata del mes y avisos',
    text: 'En Objetivos > "Plata de este mes": escribí con cuánto contás y tocá Guardar. Ahí mismo está "Activar notificaciones".', go: { tab: 'goals', view: 'goals', label: 'Ir a Objetivos' } },
  { keys: /presupuesto|limite/, title: 'Presupuestos',
    text: 'En Objetivos, sección "Presupuestos del mes": elegí la categoría, poné el límite y tocá "Fijar límite".', go: { tab: 'goals', view: 'goals', label: 'Ir a Objetivos' } },
  { keys: /objetivo|meta|ahorro/, title: 'Objetivos',
    text: 'En Objetivos tocá "Nuevo objetivo". Para sumar plata escribí el importe y tocá "Aportar".', go: { tab: 'goals', view: 'goals', label: 'Ir a Objetivos' } },
  { keys: /restablec|reset|resete|borrar todo|borro todo|de cero|formatear/, title: 'Restablecer todo',
    text: 'En Configuración, abajo de "Tus datos": "Restablecer todo". Pide la contraseña de tu cuenta y deja en cero solo lo tuyo. Después podés tildar "Borrar también los eliminados".', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /copia|respaldo|backup|restaurar/, title: 'Copia de seguridad',
    text: 'En Configuración > Tus datos: "Guardar copia de seguridad" y "Restaurar copia".', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /invit|codigo|grupo|cuenta|contrasena|sesion|sincroniz/, title: 'Cuenta y sincronización',
    text: 'En Configuración > Cuenta y sincronización: entrar, "Sincronizar ahora", invitar y cerrar sesión. Se sincronizan movimientos, categorías, objetivos, presupuestos, tarjetas, préstamos y gastos fijos. Lo marcado "Solo mío" no lo ve la otra persona.', go: { tab: 'config', section: 'Cuenta y sincronización', label: 'Ir a la cuenta' } },
  { keys: /mascota|brazos|piernas|evoluciona|globos|modo discreto/, title: 'Mascota',
    text: 'El robot reacciona a lo que anotás y, si no lo tocás, le salen cuerpo, brazos y piernas. Pedile "hacé malabares", "caminá" o "enojate". Si está transformado, un toque lo vuelve a su forma. En Configuración > Robot asistente (mascota) lo regulás o lo dejás quieto.', go: { tab: 'config', section: 'Robot asistente (mascota)', label: 'Ir a la mascota' } },
  { keys: /gemini|clave|\bapi\b|z\.?ai|modelo|inteligencia|robot|asistente/, title: 'Asistente',
    text: 'En Configuración > Asistente de IA elegís Automático o Manual, pegás la clave de Gemini (el icono de llave explica cómo sacarla) o descargás el modelo. El robot se arrastra con el dedo y el tacho borra la conversación.', go: { tab: 'config', section: 'Asistente de IA', label: 'Ir al asistente' } },
  { keys: /categoria|rubro/, title: 'Categorías',
    text: 'En Configuración > Categorías, arriba está "Agregar categoría nueva"; más abajo podés renombrar, ordenar y borrar.', go: { tab: 'config', section: 'Categorías (agregar o cambiar)', label: 'Ir a Categorías' } },
  { keys: /panel|administra|quitar (a )?(un )?usuario/, title: 'Panel de administración',
    text: 'En Configuración, botón "Panel de administración": nombre del grupo, integrantes e invitaciones.', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /tema|oscuro|claro|apariencia|color/, title: 'Apariencia',
    text: 'En Configuración > Apariencia: Automático, Claro u Oscuro.', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /dolar|cotizacion|euro/, title: 'Cotizaciones',
    text: 'En Configuración > Cotizaciones: "Actualizar ahora" o escribí el valor a mano.', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /actualiz|version|nueva app|apk/, title: 'Actualizar la app',
    text: 'En Android instalá el APK nuevo encima del anterior, sin desinstalar. En iPhone cerrá la app web y volvé a abrirla con internet. La versión está al final de Configuración.', go: { tab: 'config', label: 'Ir a Configuración' } },
  { keys: /chat|limpiar|tacho/, title: 'Limpiar el chat',
    text: 'En Inicio, el tacho chico arriba (dos toques) limpia la pantalla. Los movimientos quedan.', go: { tab: 'inicio', label: 'Ir a Inicio' } },
  { keys: /borr|elimin|corrig|edit|equivoq|recuperar/, title: 'Corregir o eliminar',
    text: 'Tocá el movimiento en Inicio o en Movimientos para editarlo o eliminarlo. Para recuperarlo: Movimientos > "Ver eliminados".', go: { tab: 'movs', label: 'Ir a Movimientos' } },
  { keys: /grafico|estadistica|comparar/, title: 'Estadísticas',
    text: 'En Estadísticas ves totales, categorías y meses anteriores, por semana, mes o período.', go: { tab: 'stats', label: 'Ir a Estadísticas' } },
  { keys: /anot|cargo|cargar|registr|agrego|ingreso|sueldo|gasto/, title: 'Anotar',
    text: 'En Inicio escribí como en un chat: "gasté 8000 en almuerzo" o "cobré 900.000 de sueldo". También podés pedírmelo a mí.', go: { tab: 'inicio', label: 'Ir a Inicio' } },
  { keys: /movimiento|historial|buscar/, title: 'Movimientos',
    text: 'En Movimientos está todo lo anotado, con buscador.', go: { tab: 'movs', label: 'Ir a Movimientos' } },
];

export const HOWTO = /\b(donde (esta|estan|veo|cargo|encuentro|se|pongo|cambio|activo|configuro|hago|descargo|anoto|saco|consigo)|como (hago|puedo|veo|cargo|agrego|se|cambio|activo|borro|elimino|exporto|invito|uso|funciona|anoto|registro|descargo|pago|abro|cierro|desbloqueo|bloqueo|creo|pongo|actualizo|saco|corrijo|edito)|para que sirve|no encuentro|ayuda|explicame)\b/;

export const findTopic = (question: string) => TOPICS.find(t => t.keys.test(question));
export const guide = () => TOPICS.map(t => `- ${t.title}: ${t.text}`).join('\n');
