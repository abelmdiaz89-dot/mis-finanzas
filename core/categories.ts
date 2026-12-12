import type { Category } from './types';

// [id, nombre, palabras clave]
const TREE: [string, string, [string, string, string][]][] = [
  ['alim', 'Alimentación', [
    ['super', 'Supermercado', 'super supermercado mercado almacen despensa chino fideos arroz yerba aceite harina azucar'],
    ['carne', 'Carnicería', 'carniceria carne asado pollo pescado milanesas pollería polleria'],
    ['verdu', 'Verdulería', 'verduleria verdura verduras fruta frutas papas tomate cebolla'],
    ['pana', 'Panadería', 'panaderia pan facturas tortillas bollos'],
    ['lacteos', 'Huevos y lácteos', 'huevos huevo leche queso yogur yogurt manteca lacteos fiambre'],
    ['bebidas', 'Bebidas', 'bebidas gaseosa coca agua mineral cerveza vino soda jugo'],
    ['fuera', 'Comidas fuera del hogar', 'almuerzo cena restaurante restaurant bar cafe desayuno merienda comida sandwich empanadas pizza'],
    ['delivery', 'Delivery', 'delivery pedidosya pedidos ya rappi'],
  ]],
  ['trans', 'Transporte', [
    ['comb', 'Combustible', 'nafta combustible gasoil diesel gnc ypf shell axion'],
    ['publico', 'Transporte público', 'colectivo bondi sube subte tren pasaje pasajes omnibus'],
    ['taxi', 'Taxi y aplicaciones', 'taxi uber cabify didi remis'],
    ['estac', 'Estacionamiento', 'estacionamiento cochera parking'],
    ['peaje', 'Peajes', 'peaje peajes'],
  ]],
  ['vehi', 'Vehículos', [
    ['vmant', 'Mantenimiento', 'service lubricentro lavadero alineacion balanceo cambio de aceite'],
    ['vrep', 'Reparaciones', 'mecanico gomeria chapista taller'],
    ['vseg', 'Seguros', 'seguro del auto seguro de la moto seguro del vehiculo'],
    ['vimp', 'Impuestos', 'patente vtv rto multa'],
    ['vrepu', 'Repuestos', 'repuesto repuestos cubiertas bateria'],
    ['vfin', 'Financiación del vehículo', 'cuota del auto cuota de la moto plan de ahorro'],
  ]],
  ['vivi', 'Vivienda', [
    ['alq', 'Alquiler', 'alquiler'],
    ['exp', 'Expensas', 'expensas'],
    ['luz', 'Electricidad', 'luz electricidad edet edesur edenor'],
    ['agua', 'Agua', 'boleta del agua factura de agua aysa sat'],
    ['gas', 'Gas', 'gas garrafa gasnor metrogas naturgy'],
    ['net', 'Internet', 'internet wifi fibertel'],
    ['tel', 'Telefonía', 'telefono celular movistar personal claro tuenti'],
    ['hogar', 'Mantenimiento del hogar', 'ferreteria plomero electricista pintura muebles limpieza'],
  ]],
  ['salud', 'Salud', [
    ['medi', 'Medicamentos', 'farmacia remedio remedios medicamento medicamentos'],
    ['consu', 'Consultas médicas', 'medico doctor doctora consulta pediatra'],
    ['estu', 'Estudios', 'analisis radiografia ecografia laboratorio'],
    ['odon', 'Odontología', 'dentista odontologo'],
    ['osde', 'Seguros médicos', 'obra social prepaga osde swiss medical'],
  ]],
  ['edu', 'Educación', [
    ['curso', 'Cursos', 'curso cursos capacitacion taller de'],
    ['libro', 'Libros', 'libro libros'],
    ['util', 'Materiales', 'utiles fotocopias cuaderno'],
    ['cuotaedu', 'Cuotas', 'colegio facultad universidad cuota escolar jardin'],
  ]],
  ['fin', 'Finanzas', [
    ['tarj', 'Tarjetas de crédito', 'tarjeta visa mastercard naranja'],
    ['prest', 'Préstamos', 'prestamo credito personal'],
    ['cuotas', 'Cuotas', ''],
    ['inte', 'Intereses', 'interes intereses'],
    ['comi', 'Comisiones bancarias', 'comision comisiones mantenimiento de cuenta'],
    ['ahorros', 'Ahorros', ''],
    ['inver', 'Inversiones', 'plazo fijo acciones cedears fci cripto'],
  ]],
  ['vest', 'Vestimenta', [
    ['ropa', 'Ropa', 'ropa remera pantalon campera camisa vestido jean buzo medias'],
    ['calz', 'Calzado', 'zapatillas zapatos calzado botas ojotas'],
    ['acc', 'Accesorios', 'cartera mochila reloj anteojos cinturon'],
  ]],
  ['ent', 'Entretenimiento', [
    ['salidas', 'Salidas', 'salida cine boliche recital teatro entrada entradas'],
    ['vaca', 'Vacaciones', 'vacaciones hotel viaje hospedaje vuelo'],
    ['susc', 'Suscripciones', 'netflix spotify disney youtube suscripcion flow'],
    ['recre', 'Actividades recreativas', 'gimnasio gym cancha futbol padel juego juegos'],
  ]],
  ['trab', 'Trabajo', [
    ['tlab', 'Transporte laboral', 'viatico viaticos'],
    ['alab', 'Alimentación laboral', 'almuerzo del trabajo vianda'],
    ['herr', 'Herramientas', 'herramienta herramientas'],
    ['mat', 'Materiales', 'materiales de trabajo insumos'],
    ['reemb', 'Gastos reembolsables', 'reembolsable'],
  ]],
  ['otros', 'Otros', [
    ['regalo', 'Regalos', 'regalo regalos'],
    ['mascota', 'Mascotas', 'veterinaria veterinario perro gato alimento balanceado mascota'],
    ['impre', 'Imprevistos', 'imprevisto'],
    ['varios', 'Gastos varios', ''],
  ]],
];

export function defaultCategories(): Category[] {
  return TREE.flatMap(([id, name, subs]) => [
    { id, name, parentId: null },
    ...subs.map(([sid, sname, kw]) => ({ id: sid, name: sname, parentId: id, keywords: kw ? [kw] : [] })),
  ]);
}

// Las palabras clave con espacios que hay que tratar como frase completa.
export const PHRASES = [
  'seguro del auto', 'seguro de la moto', 'seguro del vehiculo', 'cambio de aceite', 'cuota del auto',
  'cuota de la moto', 'plan de ahorro', 'boleta del agua', 'factura de agua', 'pedidos ya', 'obra social',
  'swiss medical', 'cuota escolar', 'plazo fijo', 'credito personal', 'mantenimiento de cuenta',
  'almuerzo del trabajo', 'materiales de trabajo', 'agua mineral', 'taller de', 'alimento balanceado',
];
