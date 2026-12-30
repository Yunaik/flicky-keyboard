import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const ES_SAMPLES: Samples = { typed: ['hpla', 'mumdo'], written: ['Hola', 'mundo'], greeting: 'Hola', name: 'miko' };

export const ES: GuideTexts = {
  tagline: 'Escribe sin apuntar. Desliza para corregir.',
  watchTour: 'Ver el recorrido',
  skip: 'Saltar',
  next: 'Siguiente',
  start: 'Empezar',
  demo: 'Demostración',
  steps: {
    correct: { title: 'Escribe sin apuntar, desliza a la derecha', body: 'Toca cerca de las letras. Al deslizar a la derecha se escribe la palabra que querías, con un espacio.' },
    others: { title: '¿Otra palabra? Desliza hacia abajo', body: 'Cada deslizamiento hacia abajo pone la siguiente sugerencia.' },
    back: { title: 'Quédate con tu palabra', body: 'Tras una corrección, desliza hacia arriba para recuperar tu palabra. Desliza otra vez hacia arriba, o tócala encima de las teclas, para añadirla al diccionario.' },
    delete: { title: 'Desliza a la izquierda para borrar', body: 'Un deslizamiento corto borra una palabra. Deja el dedo puesto para borrar más.' },
    emoji: { title: 'Los emojis están en la tecla Borrar', body: 'Desliza a la izquierda en esa tecla para abrirlos. Hacia arriba empieza una línea nueva.' },
    settings: { title: 'Mantén 123 para los ajustes', body: 'Ahí tienes idiomas, temas, tamaño de las teclas, sonido y tus estadísticas.' },
  },
  setUp: 'Activa Flicky',
  isOn: 'Flicky está activado',
  isOnHint: 'En cualquier app, mantén la tecla del globo para elegirlo.',
  iphone: {
    steps: [
      'Abre los ajustes y toca Teclados.',
      'Activa Flicky.',
      'En cualquier app, mantén la tecla del globo y elige Flicky.',
    ],
    button: 'Abrir ajustes',
    access: 'El acceso total es opcional. iOS lo necesita para el sonido, la vibración, cortar, copiar, pegar y descargar palabras.',
  },
  harmony: {
    keyboards: 'Teclado',
    inUse: 'En uso',
    isOff: 'Flicky está desactivado',
    isOffHint: 'Actívalo en los ajustes, en métodos de entrada, y vuelve.',
    openSettings: 'Abrir ajustes',
    notRead: 'No se pudieron leer los teclados.',
    lookFor: 'Abre los ajustes, busca «Métodos de entrada» y elige ahí Flicky.',
    notChanged: 'El teclado no cambió. Elígelo en los ajustes, en métodos de entrada.',
    chooseDefault: 'Elige {} como teclado predeterminado y vuelve.',
    asksAgain: 'El teléfono pregunta otra vez. En su lista, Flicky puede llamarse «keyboard».',
    settings: 'Ajustes',
    settingsButton: 'Ajustes del teclado',
    settingsHint: 'Se abren en el teclado. Toca Listo y pruébalos aquí. Si ves letras, mantén 123.',
    chooseFirst: 'Elige primero Flicky arriba.',
    settingsField: 'Ajustes y un sitio para probarlos',
  },
  feedback: {
    title: 'Comentarios',
    send: { title: 'Enviar comentarios', body: 'Abre una incidencia pública en GitHub' },
    star: { title: 'Dar una estrella en GitHub', body: 'Flicky es gratis y de código abierto' },
  },
  tryIt: 'Pruébalo',
  tryHint: 'Escribe aquí',
  passwordHint: 'Contraseña: sin corrección',
  gestures: [
    {
      title: 'En una letra',
      lines: [
        { sign: '→', title: 'Corregir y añadir un espacio', body: 'Otra vez a la derecha pone un punto. La barra espaciadora hace lo mismo.' },
        { sign: '←', title: 'Borrar una palabra', body: 'Sigue pulsando para borrar más. Vuelve atrás para recuperarlas.' },
        { sign: '↑', title: 'Sugerencia anterior', body: 'Tras una corrección es tu propia palabra. Desliza otra vez hacia arriba, o tócala encima de las teclas, para añadirla al diccionario. Tócala de nuevo para olvidarla. Desliza hacia arriba y mantén para repetir la letra.' },
        { sign: '↓', title: 'Siguiente sugerencia', body: 'Algunas letras hacen otra cosa: X corta, C copia, V pega, Z deshace, y A selecciona todo en HarmonyOS. L y H escriben emojis.' },
        { sign: '⟷', title: 'Mover el cursor', body: 'Mantén una letra y desliza a un lado.' },
        { sign: 'ñ', title: 'Acentos', body: 'Mantén una letra y suelta: á, é, í, ó, ú y ñ.' },
      ],
    },
    {
      title: 'En las otras teclas',
      lines: [
        { sign: '⇧', title: 'Mayús', body: 'Derecha: símbolos, otra vez para más. Arriba: idioma siguiente. Abajo: teclado siguiente. Mantener: corrección sí o no.' },
        { sign: '⌫', title: 'Borrar', body: 'Izquierda: emojis. Arriba: línea nueva. Abajo: ocultar el teclado. Mantener: ver tus atajos.' },
        { sign: '123', title: 'Números', body: 'Mantener: ajustes. Arriba: textos pegados.' },
      ],
    },
    {
      title: 'Con dos dedos',
      lines: [
        { sign: '⇊', title: 'Ocultar la fila inferior', body: 'Dos dedos hacia abajo dejan solo las letras. Dos dedos hacia arriba devuelven la fila.' },
        { sign: '⇆', title: 'Escribir con una mano', body: 'Dos dedos a la izquierda o a la derecha llevan las teclas a ese lado. Toca el lado libre para volver.' },
      ],
    },
  ],
  privacy: 'Todo lo que escribes se queda en tu teléfono. Flicky solo se conecta para descargar las palabras de algunos idiomas cuando los activas. Para eso necesita acceso total.',
  licence: 'Los pares de palabras se cuentan de frases de tatoeba.org, con licencia CC BY 2.0 FR.',
  showLicences: 'Mostrar las licencias',
};
