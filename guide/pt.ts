import type { GuideTexts, Samples } from '../entry/src/main/ets/app/guide';

export const PT_SAMPLES: Samples = { typed: ['ola', 'mumdo'], written: ['Olá', 'mundo'], greeting: 'Oi', name: 'miko' };

export const PT: GuideTexts = {
  tagline: 'Digite sem mirar. Deslize para corrigir.',
  watchTour: 'Ver o tour',
  skip: 'Pular',
  next: 'Avançar',
  start: 'Começar',
  demo: 'Demonstração',
  steps: {
    correct: { title: 'Digite sem mirar, deslize para a direita', body: 'Toque perto das letras. Deslizar para a direita escreve a palavra que você queria, com um espaço.' },
    others: { title: 'Outra palavra? Deslize para baixo', body: 'Cada deslize para baixo coloca a próxima sugestão no lugar.' },
    back: { title: 'Fique com a sua palavra', body: 'Depois de uma correção, deslize para cima para ter a sua palavra de volta. Deslize de novo para cima, ou toque nela acima das teclas, para adicioná-la ao dicionário.' },
    delete: { title: 'Deslize para a esquerda para apagar', body: 'Um deslize curto apaga uma palavra. Deixe o dedo parado para apagar mais.' },
    emoji: { title: 'Os emojis ficam na tecla Apagar', body: 'Deslize para a esquerda nessa tecla para abri-los. Para cima, ela começa uma nova linha.' },
    settings: { title: 'Segure 123 para os ajustes', body: 'Lá estão idiomas, temas, tamanho das teclas, som e suas estatísticas.' },
  },
  setUp: 'Ative o Flicky',
  isOn: 'O Flicky está ativo',
  isOnHint: 'Em qualquer app, segure a tecla do globo para escolhê-lo.',
  iphone: {
    steps: [
      'Abra os ajustes e toque em Teclados.',
      'Ative o Flicky.',
      'Em qualquer app, segure a tecla do globo e escolha Flicky.',
    ],
    button: 'Abrir ajustes',
    access: 'O acesso total é opcional. O iOS precisa dele para som, vibração, recortar, copiar, colar e baixar palavras.',
  },
  harmony: {
    keyboards: 'Teclado',
    inUse: 'Em uso',
    isOff: 'O Flicky está desativado',
    isOffHint: 'Ative-o nos ajustes, em métodos de entrada, e volte.',
    openSettings: 'Abrir ajustes',
    notRead: 'Não foi possível ler os teclados.',
    lookFor: 'Abra os ajustes, procure “Métodos de entrada” e escolha o Flicky.',
    notChanged: 'O teclado não mudou. Escolha-o nos ajustes, em métodos de entrada.',
    chooseDefault: 'Escolha {} como teclado padrão e volte.',
    asksAgain: 'O celular pergunta mais uma vez. Na lista, o Flicky pode se chamar “keyboard”.',
    settings: 'Ajustes',
    settingsButton: 'Ajustes do teclado',
    settingsHint: 'Eles abrem no teclado. Toque em OK e experimente aqui. Se aparecerem letras, segure 123.',
    chooseFirst: 'Escolha primeiro o Flicky acima.',
    settingsField: 'Ajustes e um lugar para testar',
  },
  feedback: {
    title: 'Feedback',
    send: { title: 'Enviar feedback', body: 'Abre uma issue pública no GitHub' },
    star: { title: 'Dar uma estrela no GitHub', body: 'O Flicky é gratuito e de código aberto' },
  },
  tryIt: 'Experimente',
  tryHint: 'Digite aqui',
  passwordHint: 'Senha: sem correção',
  gestures: [
    {
      title: 'Em uma letra',
      lines: [
        { sign: '→', title: 'Corrigir e adicionar um espaço', body: 'De novo para a direita coloca um ponto. A barra de espaço faz o mesmo.' },
        { sign: '←', title: 'Apagar uma palavra', body: 'Continue segurando para apagar mais. Volte para recuperá-las.' },
        { sign: '↑', title: 'Sugestão anterior', body: 'Depois de uma correção, é a sua própria palavra. Deslize de novo para cima, ou toque nela acima das teclas, para adicioná-la ao dicionário. Toque nela outra vez para esquecê-la. Deslize para cima e segure para repetir a letra.' },
        { sign: '↓', title: 'Próxima sugestão', body: 'Algumas letras fazem outra coisa: X recorta, C copia, V cola, Z desfaz, e A seleciona tudo no HarmonyOS. L e H escrevem emojis.' },
        { sign: '⟷', title: 'Mover o cursor', body: 'Segure uma letra e deslize para o lado.' },
        { sign: 'ã', title: 'Acentos', body: 'Segure uma letra e solte: ã, é, í, õ, ú e ç.' },
      ],
    },
    {
      title: 'Nas outras teclas',
      lines: [
        { sign: '⇧', title: 'Shift', body: 'Direita: símbolos, de novo para mais. Cima: próximo idioma. Baixo: próximo teclado. Segurar: correção sim ou não.' },
        { sign: '⌫', title: 'Apagar', body: 'Esquerda: emojis. Cima: nova linha. Baixo: ocultar o teclado. Segurar: ver seus atalhos.' },
        { sign: '123', title: 'Números', body: 'Segurar: ajustes. Cima: textos colados.' },
      ],
    },
    {
      title: 'Com dois dedos',
      lines: [
        { sign: '⇊', title: 'Ocultar a linha de baixo', body: 'Dois dedos para baixo deixam só as letras. Dois dedos para cima trazem a linha de volta.' },
        { sign: '⇆', title: 'Digitar com uma mão', body: 'Dois dedos para a esquerda ou para a direita levam as teclas para esse lado. Toque no lado livre para voltar.' },
      ],
    },
  ],
  privacy: 'Tudo o que você digita fica no seu celular. O Flicky só fica online para baixar as palavras de alguns idiomas quando você os ativa. Para isso, precisa de acesso total.',
  licence: 'Os pares de palavras foram contados de frases do tatoeba.org, com licença CC BY 2.0 FR.',
  showLicences: 'Mostrar as licenças',
};
