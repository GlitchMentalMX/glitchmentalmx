// Fuente única de las subsecciones de "IA sin letra chiquita". La leen la
// barra lanzadora del home y la tarjeta del Panel de Señales: para agregar
// una subsección nueva, solo se edita este arreglo.
// El orden importa: en móvil la barra es un carrusel y solo se ven los
// primeros chips sin deslizar (Precios, Descuentos, Estudiantes).
export const IA_SIN_LETRA_CHIQUITA_HREF = '/ia-sin-letra-chiquita/';

export const iaSinLetraChiquitaSublinks: { label: string; href: string }[] = [
  { label: 'Precios', href: '/precios-ia/' },
  { label: 'Descuentos', href: '/codigos-descuento-ia/' },
  { label: 'Estudiantes', href: '/descuentos-para-estudiantes-ia/' },
  { label: 'Privacidad', href: '/quien-entrena-con-tus-datos/' },
  { label: 'Pruebas gratis', href: '/prueba-gratis-sin-tarjeta/' },
];
