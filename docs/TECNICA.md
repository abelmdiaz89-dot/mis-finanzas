# Documentación técnica

## Reglas que no hay que romper
- Importes: enteros en centavos. Nunca decimales flotantes para sumar.
- La cotización se guarda en cada movimiento; no se recalcula el pasado.
- El intérprete nunca completa un importe que no esté escrito.
- Borrado lógico (`deletedAt`) y `version` creciente, para sincronizar.
- La privacidad se decide en la base (RLS), no en la interfaz.

## Modificar
- Categorías y palabras clave iniciales: `core/categories.ts`.
- Frases que entiende el chat: `core/parser.ts`. Agregá primero un caso en `core/core.test.ts`.
- Cambios de base: nuevo archivo en `supabase/migrations/`, nunca editar uno ya aplicado; sumar el caso a `supabase/tests/privacy_test.sql`.

## Privacidad: alcance y límites
- El detalle de un rubro se ve solo si aceptaron todos los miembros. Al abrirlo se ve también el historial anterior de ese rubro.
- Cambiar los miembros del grupo anula todas las aceptaciones.
- `group_totals` entrega solo semanas o meses completos y no cruza persona con rubro.
- Con dos personas, los totales permiten deducir datos: total del rubro menos lo propio es lo del otro, y mirando seguido se puede notar cada compra.
- Quien administra el proyecto de Supabase puede leer toda la base. El candado protege entre usuarios de la app, no frente a ese administrador.

## Sincronización
- `core/sync.ts` es el motor; `app/src/cloud.ts` lo conecta con Supabase.
- El id local de categoría se convierte en un UUID fijo por grupo (`uuidFor`).
- Si el mismo movimiento cambió en dos dispositivos, gana el cambio más reciente.
- Se sincronizan movimientos y categorías. Objetivos, presupuestos, plata del mes, palabras aprendidas y el chat quedan en cada dispositivo.
- Los movimientos de la otra persona van aparte (`shared`) y se reemplazan en cada pasada: al cerrar un candado desaparecen en la próxima sincronización. Lo que el otro ya vio no se puede borrar de su memoria.
- Las claves de IA y la configuración del servidor se guardan fuera del estado y no viajan en las copias.

## Tarjetas, préstamos y gastos fijos
`core/agenda.ts`. Cada cuota o vencimiento pagado crea un gasto; el plan guarda el id de ese movimiento, así borrar el gasto lo deja pendiente. Estos planes son locales (no se sincronizan).

## Panel de administración
`app/src/Admin.tsx`. Usa los permisos existentes de la base (renombrar y quitar integrantes solo el creador); no tiene acceso especial a movimientos.

## Proyecto Supabase
`mis-finanzas` (ref lvddajgmkbeiemhwtcht, sa-east-1). Migraciones aplicadas: init, invitaciones, permisos_disparadores (también en `supabase/migrations/0003`).
