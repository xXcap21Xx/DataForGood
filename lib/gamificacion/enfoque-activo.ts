// Interruptor del enfoque (decisión del 28 nov, tras la reunión con el Dr.): se retira el enfoque y queda un solo
// avatar. El código se conserva por si se retoma; con false no se puede elegir ni ver, los rangos vuelven a
// «Investigador», no hay textos por enfoque ni filtro en Líderes. Se borra todo en la limpieza final.
// Sin imports: lo usan componentes de cliente y de servidor.

export const ENFOQUE_ACTIVO = false;

/** Pasos del registro: el 5 era el del enfoque. */
export const PASOS_DEL_REGISTRO = ENFOQUE_ACTIVO ? 5 : 4;
