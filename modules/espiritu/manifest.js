export default {
  id: "espiritu",
  tabLabel: "Espíritu",
  // Lee dayData/calMarks de Semana (core) y kidsHealth del módulo salud, todo vía props. updateDay
  // también viene de Semana. Única clave propia (issue #54): entregaEstado = pendientes persistentes
  // (en curso / no olvidar), listas configurables de toma/consumo/efectos y "hoy no" por noche.
  state: { entregaEstado: { default: {} } },
};
