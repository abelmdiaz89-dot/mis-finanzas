# Compras inteligentes: análisis y plan

## Lo que ya existe y se reutiliza
- Estado local (IndexedDB) + sincronización con Supabase con RLS.
- Movimientos (`transactions`), tarjetas y cuotas (`shared_items`: card, plan), categorías, estadísticas, robot.

## Cambios
- Tabla nueva `shop_items` (migración 0006): mismas reglas que `shared_items` (cada fila compartida o "solo mía").
  Tabla aparte para que las versiones anteriores de la app sigan funcionando.
- Tipos de documento: purchase (detalle, privado), summary (total por comercio, compartido), event (stock, compartido),
  list, store, alias (compartidos). Los borradores no se suben.
- `core/shop.ts`: lectura de renglones, stock verificado/estimado, consumo, recomendaciones y precios.
- `app/src/Shop*.tsx`: compra, despensa y relevamiento, qué comprar y listas, precios, historial.
- Una compra confirmada crea el gasto (o las cuotas) una sola vez, o se vincula a uno ya anotado.

## Cómo estima
- Consumo de un intervalo = stock anterior + compras − stock relevado − descartes.
- Los intervalos recientes pesan más; con cada relevamiento se recalcula.
- "Con datos": entre dos relevamientos. "Estimación": desde la primera compra, por consumos anotados o por frecuencia.
  "Información insuficiente": no alcanza; no se recomienda cantidad.
