/* ==========================================================================
   NATAL DA NAIR & JOÃOZINHO: BINGO DE NATAL 2026

   Organização deste arquivo:
     1. Regras do bingo      (funções puras, não tocam na tela)
     2. Armazenamento local  (leitura e gravação no navegador)
     3. Estado               (os dados da rodada atual)
     4. Interface            (desenha o estado na tela)
     5. Comemoração          (animação de conquista)
     6. Ações                (o que acontece em cada toque)
     7. Início

   IMPORTANTE: tudo é salvo somente neste navegador e neste aparelho.
   Não existe servidor nem sincronização entre celulares. Por isso o site
   reconhece as conquistas desta cartela, mas não sabe quem da família
   completou primeiro: essa conferência é feita pelas pessoas.
   ========================================================================== */
'use strict';

/* ==========================================================================
   1. REGRAS DO BINGO
   A cartela é uma lista de 25 casas, lida da esquerda para a direita e de
   cima para baixo. Posição = linha * 5 + coluna. A casa livre vale null.
   ========================================================================== */
const TAMANHO = 5;
const TOTAL_CASAS = TAMANHO * TAMANHO;
const CASA_LIVRE = 12;
const LETRAS = ['B', 'I', 'N', 'G', 'O'];
const NUMEROS_POR_COLUNA = 15;
const INDICES = [0, 1, 2, 3, 4];

/** Os 11 selos. `casas` diz quais posições precisam estar marcadas. */
const CONQUISTAS = [
  ...INDICES.map((linha) => ({
    id: `linha-0${linha + 1}`,
    tipo: 'linha',
    indice: linha,
    nome: `Linha 0${linha + 1}`,
    casas: INDICES.map((coluna) => linha * TAMANHO + coluna),
  })),
  ...INDICES.map((coluna) => ({
    id: `coluna-${LETRAS[coluna].toLowerCase()}`,
    tipo: 'coluna',
    indice: coluna,
    nome: `Coluna ${LETRAS[coluna]}`,
    casas: INDICES.map((linha) => linha * TAMANHO + coluna),
  })),
  {
    id: 'cartela-cheia',
    tipo: 'cheia',
    indice: 0,
    nome: 'Cartela Cheia',
    casas: Array.from({ length: TOTAL_CASAS }, (_, casa) => casa),
  },
];

/** Faixa de cada coluna: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75. */
function faixaDaColuna(coluna) {
  const minimo = coluna * NUMEROS_POR_COLUNA + 1;
  return { minimo, maximo: minimo + NUMEROS_POR_COLUNA - 1 };
}

/** Sorteia `quantidade` números diferentes da faixa, em ordem crescente. */
function sortearNumeros(minimo, maximo, quantidade) {
  const disponiveis = [];
  for (let numero = minimo; numero <= maximo; numero++) disponiveis.push(numero);

  const sorteados = [];
  while (sorteados.length < quantidade) {
    const posicao = Math.floor(Math.random() * disponiveis.length);
    // splice retira o número da lista, então ele nunca se repete
    sorteados.push(disponiveis.splice(posicao, 1)[0]);
  }
  return sorteados.sort((a, b) => a - b);
}

function gerarCartela() {
  const cartela = new Array(TOTAL_CASAS).fill(null);
  INDICES.forEach((coluna) => {
    const casas = INDICES.map((linha) => linha * TAMANHO + coluna).filter((casa) => casa !== CASA_LIVRE);
    const { minimo, maximo } = faixaDaColuna(coluna);
    const numeros = sortearNumeros(minimo, maximo, casas.length);
    casas.forEach((casa, i) => { cartela[casa] = numeros[i]; });
  });
  return cartela;
}

/** Gera uma cartela garantidamente diferente da anterior. */
function gerarCartelaDiferente(anterior) {
  let nova = gerarCartela();
  while (anterior && nova.join() === anterior.join()) nova = gerarCartela();
  return nova;
}

/** Confere tamanho, casa livre, faixas e repetição. Usada ao ler dados salvos. */
function cartelaValida(cartela) {
  if (!Array.isArray(cartela) || cartela.length !== TOTAL_CASAS) return false;
  if (cartela[CASA_LIVRE] !== null) return false;
  if (new Set(cartela).size !== TOTAL_CASAS) return false;
  return cartela.every((numero, casa) => {
    if (casa === CASA_LIVRE) return true;
    const { minimo, maximo } = faixaDaColuna(casa % TAMANHO);
    return Number.isInteger(numero) && numero >= minimo && numero <= maximo;
  });
}

/** Todas as conquistas completas nas marcações que ainda não foram registradas. */
function conquistasNovas(marcadas, jaRegistradas) {
  return CONQUISTAS.filter((conquista) =>
    !jaRegistradas.has(conquista.id) && conquista.casas.every((casa) => marcadas.has(casa)));
}

/* ==========================================================================
   2. ARMAZENAMENTO LOCAL
   O nome fica separado da rodada: trocar de rodada nunca mexe no nome.
   ========================================================================== */
const CHAVE_NOME = 'natal-nair-joaozinho:nome';
const CHAVE_RODADA = 'natal-nair-joaozinho:rodada';
let armazenamentoFunciona = true;

function lerDado(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave));
  } catch (erro) {
    console.warn('Não foi possível ler os dados salvos:', chave, erro);
    return null;
  }
}

function salvarDado(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    armazenamentoFunciona = true;
  } catch (erro) {
    // Navegação restrita ou espaço cheio: o jogo continua, mas a pessoa é avisada.
    console.warn('Não foi possível salvar:', chave, erro);
    armazenamentoFunciona = false;
  }
}

/* ==========================================================================
   3. ESTADO
   ========================================================================== */
const estado = {
  nome: '',
  rodada: 0,
  cartela: null,          // null = ainda não existe cartela
  marcadas: new Set(),    // posições marcadas (a casa livre sempre está aqui)
  conquistas: new Set(),  // ids dos selos já desbloqueados e comemorados
};

function carregarEstado() {
  const nome = lerDado(CHAVE_NOME);
  estado.nome = typeof nome === 'string' ? nome : '';

  const salvo = lerDado(CHAVE_RODADA) || {};
  estado.rodada = Number.isInteger(salvo.rodada) && salvo.rodada > 0 ? salvo.rodada : 0;

  // Dados estragados não derrubam o site: a pessoa apenas gera outra cartela.
  if (!cartelaValida(salvo.cartela)) {
    estado.cartela = null;
    estado.marcadas = new Set([CASA_LIVRE]);
    estado.conquistas = new Set();
    return;
  }
  const lista = (valor) => (Array.isArray(valor) ? valor : []);
  const casaExiste = (casa) => Number.isInteger(casa) && casa >= 0 && casa < TOTAL_CASAS;
  estado.cartela = salvo.cartela;
  estado.marcadas = new Set([CASA_LIVRE, ...lista(salvo.marcadas).filter(casaExiste)]);
  estado.conquistas = new Set(lista(salvo.conquistas).filter((id) => CONQUISTAS.some((c) => c.id === id)));
  // Garante consistência sem repetir a comemoração.
  conquistasNovas(estado.marcadas, estado.conquistas).forEach((c) => estado.conquistas.add(c.id));
}

function salvarRodada() {
  salvarDado(CHAVE_RODADA, {
    rodada: estado.rodada,
    cartela: estado.cartela,
    marcadas: [...estado.marcadas],
    conquistas: [...estado.conquistas],
  });
}

function salvarNome(nome) {
  estado.nome = nome;
  salvarDado(CHAVE_NOME, nome);
}

/** Troca tudo que pertence à rodada. O nome não é tocado. */
function iniciarRodada() {
  estado.rodada += 1;
  estado.cartela = gerarCartelaDiferente(estado.cartela);
  estado.marcadas = new Set([CASA_LIVRE]);
  estado.conquistas = new Set();
  salvarRodada();
}

/**
 * Marca ou desmarca uma casa e devolve as conquistas desbloqueadas agora.
 * Desmarcar não retira selos: cada selo é ganho uma única vez por rodada.
 */
function alternarCasa(casa) {
  if (casa === CASA_LIVRE) return [];
  if (estado.marcadas.has(casa)) {
    estado.marcadas.delete(casa);
    salvarRodada();
    return [];
  }
  estado.marcadas.add(casa);
  const novas = conquistasNovas(estado.marcadas, estado.conquistas);
  novas.forEach((conquista) => estado.conquistas.add(conquista.id));
  salvarRodada();
  return novas;
}

/* ==========================================================================
   4. INTERFACE
   ========================================================================== */
const $ = (id) => document.getElementById(id);
const preferePoucoMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
const arquivoDoSelo = (conquista) => `selo_${conquista.id}.svg`;

function criar(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

/**
 * Monta um título com letras independentes. São duas camadas iguais: a de trás
 * faz o contorno e a da frente a cor, para o contorno nunca cobrir a letra vizinha.
 */
function montarLetreiro(elemento, texto) {
  elemento.replaceChildren(...['contorno', 'cor'].map((camada) => {
    const bloco = criar('span', `letreiro-${camada}`);
    bloco.setAttribute('aria-hidden', 'true');
    let posicao = 0;
    texto.split(' ').forEach((palavra, i) => {
      if (i) bloco.append(' ');
      const grupo = criar('span', 'palavra');
      [...palavra].forEach((letra) => {
        const span = criar('span', 'letra', letra);
        span.style.setProperty('--i', posicao++);
        grupo.append(span);
      });
      bloco.append(grupo);
    });
    return bloco;
  }));
}

/** Pequeno mapa 5x5 que mostra quais casas valem o selo ainda bloqueado. */
function criarMapa(conquista) {
  const mapa = criar('span', 'mapa');
  for (let casa = 0; casa < TOTAL_CASAS; casa++) {
    mapa.append(criar('i', conquista.casas.includes(casa) ? 'vale' : ''));
  }
  return mapa;
}

function desenharCartela() {
  $('bandeiras').replaceChildren(...LETRAS.map((letra, coluna) => {
    const span = criar('span', 'bandeira', letra);
    span.dataset.coluna = coluna;
    span.style.setProperty('--i', coluna);
    return span;
  }));

  $('grade').replaceChildren(...estado.cartela.map((numero, casa) => {
    const livre = casa === CASA_LIVRE;
    const elemento = criar(livre ? 'div' : 'button', livre ? 'casa casa-livre' : 'casa');
    elemento.dataset.casa = casa;
    elemento.style.setProperty('--linha', Math.floor(casa / TAMANHO));
    elemento.style.setProperty('--coluna', casa % TAMANHO);
    if (livre) {
      const sol = criar('img');
      sol.src = 'sol-de-gorro.svg';
      sol.alt = '';
      elemento.append(sol, criar('span', '', 'LIVRE'));
    } else {
      elemento.type = 'button';
      elemento.append(criar('span', 'bola', numero));
    }
    return elemento;
  }));
  atualizarCartela();
}

/** Atualiza marcações e destaques sem recriar os botões. */
function atualizarCartela() {
  const linhas = new Set();
  const colunas = new Set();
  CONQUISTAS.filter((c) => estado.conquistas.has(c.id)).forEach((c) => {
    if (c.tipo === 'linha') linhas.add(c.indice);
    if (c.tipo === 'coluna') colunas.add(c.indice);
  });

  $('grade').querySelectorAll('.casa').forEach((elemento) => {
    const casa = Number(elemento.dataset.casa);
    const linha = Math.floor(casa / TAMANHO);
    const coluna = casa % TAMANHO;
    const marcada = estado.marcadas.has(casa);
    elemento.classList.toggle('marcada', marcada);
    elemento.classList.toggle('na-linha', linhas.has(linha));
    elemento.classList.toggle('na-coluna', colunas.has(coluna));
    if (casa !== CASA_LIVRE) {
      elemento.setAttribute('aria-pressed', marcada);
      elemento.setAttribute('aria-label', `${LETRAS[coluna]} ${estado.cartela[casa]}`);
    }
  });
  $('bandeiras').querySelectorAll('.bandeira').forEach((elemento) => {
    elemento.classList.toggle('completa', colunas.has(Number(elemento.dataset.coluna)));
  });
  $('aviso-armazenamento').hidden = armazenamentoFunciona;
}

function atualizarCabecalho() {
  $('nome-participante').textContent = estado.nome;
  $('btn-nome').setAttribute('aria-label', `${estado.nome}, rodada ${estado.rodada}. Trocar nome`);
  $('numero-rodada').textContent = `Rodada ${estado.rodada}`;
}

function atualizarColecao() {
  const total = estado.conquistas.size;
  $('contador-topo').textContent = `${total}/${CONQUISTAS.length}`;
  $('contador-colecao').textContent = `${total} de ${CONQUISTAS.length}`;

  $('miniaturas').replaceChildren(...CONQUISTAS.map((conquista) => {
    const ganho = estado.conquistas.has(conquista.id);
    const item = criar('li', ganho ? 'miniatura ganho' : 'miniatura');
    item.dataset.selo = conquista.id;
    const imagem = criar('img');
    imagem.src = arquivoDoSelo(conquista);
    imagem.alt = `${conquista.nome}: ${ganho ? 'conquistado' : 'ainda não conquistado'}`;
    item.append(imagem);
    return item;
  }));
  desenharAlbum();
}

function desenharAlbum() {
  const total = estado.conquistas.size;
  $('album-resumo').textContent = `${estado.nome} · Rodada ${estado.rodada} · ${total} de ${CONQUISTAS.length}`;

  const criarEspaco = (conquista) => {
    const ganho = estado.conquistas.has(conquista.id);
    const item = criar('li', `espaco ${ganho ? 'ganho' : 'vazio'} espaco-${conquista.tipo}`);
    const moldura = criar(ganho ? 'button' : 'div', 'espaco-moldura');
    const imagem = criar('img');
    imagem.src = arquivoDoSelo(conquista);
    imagem.alt = '';
    moldura.append(imagem);
    if (ganho) {
      moldura.type = 'button';
      moldura.setAttribute('aria-label', `Ampliar selo ${conquista.nome}`);
      moldura.addEventListener('click', () => ampliarSelo(conquista));
    } else {
      moldura.append(criarMapa(conquista));
    }
    const legenda = criar('p', '', conquista.nome);
    if (!ganho) legenda.append(criar('span', 'so-leitor', ', ainda não conquistado'));
    item.append(moldura, legenda);
    return item;
  };

  // O sexto espaço da página das linhas é só um enfeite do álbum.
  const enfeite = criar('li', 'espaco-enfeite');
  const arranjo = criar('img');
  arranjo.src = 'arranjo-tropical.svg';
  arranjo.alt = '';
  enfeite.append(arranjo);

  $('album-selos-linhas').replaceChildren(
    ...CONQUISTAS.filter((c) => c.tipo === 'linha').map(criarEspaco), enfeite);
  $('album-selos-colunas').replaceChildren(
    ...CONQUISTAS.filter((c) => c.tipo !== 'linha').map(criarEspaco));
}

function ampliarSelo(conquista) {
  const zoom = $('album-zoom');
  const imagem = zoom.querySelector('img');
  imagem.src = arquivoDoSelo(conquista);
  imagem.alt = `Selo ${conquista.nome}`;
  zoom.hidden = false;
  zoom.focus();
}

function desenharJogo() {
  atualizarCabecalho();
  desenharCartela();
  atualizarColecao();
}

/** Com uma cartela em andamento, a tela inicial serve para trocar o nome. */
function prepararInicio() {
  const emAndamento = estado.cartela !== null;
  $('campo-nome').value = estado.nome;
  $('erro-nome').textContent = '';
  $('postal-titulo').textContent = emAndamento ? 'Quer trocar o nome?' : 'Vamos começar a brincadeira?';
  $('postal-mensagem').textContent = emAndamento
    ? 'Sua cartela e seus selos continuam guardados.'
    : 'Pegue sua cartela, marque as bolas e complete o álbum de selos.';
  $('btn-gerar').textContent = emAndamento ? 'Voltar à cartela' : 'Gerar minha cartela';
}

function mostrarTela(id) {
  $('tela-inicio').hidden = id !== 'tela-inicio';
  $('tela-jogo').hidden = id !== 'tela-jogo';
  window.scrollTo(0, 0);
}

/** Desce o toldo, faz a troca escondida atrás dele e sobe de novo. */
let cortinaOcupada = false;
async function trocarComCortina(troca) {
  const cortina = $('cortina');
  if (cortinaOcupada) return;
  if (preferePoucoMovimento.matches || !cortina.animate) { troca(); return; }
  cortinaOcupada = true;
  cortina.style.visibility = 'visible';
  const mover = (de, para, easing) => cortina.animate(
    [{ transform: `translateY(${de})` }, { transform: `translateY(${para})` }],
    { duration: 380, easing, fill: 'forwards' }).finished;
  try {
    await mover('-105%', '0%', 'cubic-bezier(.3,0,.3,1)');
    troca();
    await mover('0%', '-105%', 'cubic-bezier(.6,0,.8,.4)');
  } finally {
    cortina.style.visibility = '';
    cortinaOcupada = false;
  }
}

/* ==========================================================================
   5. COMEMORAÇÃO
   ========================================================================== */
const DURACAO_FESTA = 3600;
const DURACAO_CARTELA_CHEIA = 7500;
const CORES_CONFETE = ['#D94F40', '#E6B94F', '#A9D8DF', '#FFF9EC', '#2F7455'];
const FIGURAS_CONFETE = ['estrela.svg', 'estrela-vermelha.svg', 'brilho.svg', 'hibisco.svg', 'floco.svg'];
// Cor de fundo escolhida para contrastar com cada selo.
const FUNDO_DA_FESTA = {
  'linha-01': 'vermelho', 'linha-02': 'azul', 'linha-03': 'verde', 'linha-04': 'vermelho', 'linha-05': 'dourado',
  'coluna-b': 'azul', 'coluna-i': 'vermelho', 'coluna-n': 'dourado', 'coluna-g': 'verde', 'coluna-o': 'vermelho',
  'cartela-cheia': 'dourado',
};
let relogioFesta = null;

function tituloDaFesta(novas) {
  const tem = (tipo) => novas.some((c) => c.tipo === tipo);
  if (tem('cheia')) return 'CARTELA CHEIA!';
  if (tem('linha') && tem('coluna')) return 'LINHA E COLUNA!';
  return tem('linha') ? 'LINHA COMPLETA!' : 'COLUNA COMPLETA!';
}

/** Junta os nomes em português: "A", "A e B", "A, B e C". */
function juntarNomes(nomes) {
  return nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

function comemorar(novas, casaTocada) {
  const festa = $('festa');
  const cheia = novas.some((c) => c.tipo === 'cheia');
  // Na cartela cheia, o selo especial fica no centro e os outros ao lado.
  const ordem = cheia ? [...novas].sort((a, b) => (b.tipo === 'cheia') - (a.tipo === 'cheia')) : novas;
  const titulo = tituloDaFesta(novas);
  const nomes = juntarNomes(ordem.map((c) => c.nome));
  const mensagem = `${estado.nome}, você ganhou ${ordem.length > 1 ? 'os selos' : 'o selo'} ${nomes}. Avise a família!`;

  festa.className = `festa fundo-${FUNDO_DA_FESTA[ordem[0].id]}${cheia ? ' festa-cheia' : ''}`;
  montarLetreiro($('festa-titulo'), titulo);
  $('festa-selos').replaceChildren(...ordem.map((conquista, i) => {
    const imagem = criar('img', i === 0 ? 'principal' : 'extra');
    imagem.src = arquivoDoSelo(conquista);
    imagem.alt = '';
    imagem.dataset.selo = conquista.id;
    imagem.style.setProperty('--i', i);
    return imagem;
  }));
  $('festa-selos').dataset.quantidade = ordem.length;
  $('festa-mensagem').textContent = mensagem;
  $('anuncio').textContent = `${titulo} ${mensagem}`;

  // A cor se espalha a partir do número que completou a conquista.
  const { left, top, width, height } = casaTocada.getBoundingClientRect();
  festa.style.setProperty('--x', `${left + width / 2}px`);
  festa.style.setProperty('--y', `${top + height / 2}px`);

  // Esconder e mostrar reinicia as animações do CSS.
  festa.hidden = true;
  void festa.offsetWidth;
  festa.hidden = false;
  soltarConfetes(cheia ? 110 : 36, cheia ? 3 : 1);

  clearTimeout(relogioFesta);
  relogioFesta = setTimeout(encerrarFesta, cheia ? DURACAO_CARTELA_CHEIA : DURACAO_FESTA);
}

function soltarConfetes(quantidade, levas) {
  const area = $('festa-confetes');
  area.replaceChildren();
  if (preferePoucoMovimento.matches || !area.animate) return;
  const sortear = (min, max) => min + Math.random() * (max - min);

  for (let i = 0; i < quantidade; i++) {
    let confete;
    if (i % 4 === 0) {
      confete = criar('img', 'confete-figura');
      confete.src = FIGURAS_CONFETE[Math.floor(sortear(0, FIGURAS_CONFETE.length))];
      confete.alt = '';
    } else {
      confete = criar('i', 'confete-papel');
      confete.style.background = CORES_CONFETE[i % CORES_CONFETE.length];
    }
    confete.style.left = `${sortear(-2, 100)}%`;
    area.append(confete);
    const giro = sortear(-540, 540);
    confete.animate([
      { transform: 'translate(0, -12vh) rotate(0deg)' },
      { transform: `translate(${sortear(-18, 18)}vw, 112vh) rotate(${giro}deg)` },
    ], {
      duration: sortear(1900, 3300),
      delay: (i % levas) * 1500 + sortear(0, 700),
      easing: 'cubic-bezier(.25,.4,.6,1)',
      fill: 'both',
    });
  }
}

/** Fecha a comemoração e leva cada selo até o seu lugar na coleção. */
function encerrarFesta() {
  const festa = $('festa');
  clearTimeout(relogioFesta);
  if (festa.hidden) return;
  const selos = [...$('festa-selos').children].map((imagem) => ({
    imagem, origem: imagem.getBoundingClientRect(),
  }));
  festa.hidden = true;
  $('festa-confetes').replaceChildren();
  if (!preferePoucoMovimento.matches) selos.forEach(voarParaColecao);
}

function voarParaColecao({ imagem, origem }) {
  const destino = document.querySelector(`.miniatura[data-selo="${imagem.dataset.selo}"]`);
  const alvo = destino.getBoundingClientRect();
  const visivel = alvo.top < window.innerHeight && alvo.bottom > 0;
  if (!visivel || !imagem.animate) return;

  const copia = criar('img', 'selo-voando');
  copia.src = imagem.src;
  copia.alt = '';
  Object.assign(copia.style, { left: `${origem.left}px`, top: `${origem.top}px`, width: `${origem.width}px` });
  document.body.append(copia);
  copia.animate([
    { transform: 'none' },
    { transform: `translate(${alvo.left - origem.left}px, ${alvo.top - origem.top}px) scale(${alvo.width / origem.width})` },
  ], { duration: 520, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.finally(() => {
    copia.remove();
    destino.classList.add('chegou');
  });
}

/* ==========================================================================
   6. AÇÕES
   ========================================================================== */
function aoEnviarNome(evento) {
  evento.preventDefault();
  const nome = $('campo-nome').value.trim().replace(/\s+/g, ' ');
  if (!nome) {
    $('erro-nome').textContent = 'Escreva seu nome para começar.';
    $('campo-nome').focus();
    return;
  }
  if (cortinaOcupada) return;
  salvarNome(nome);
  if (!estado.cartela) iniciarRodada();
  document.activeElement.blur(); // fecha o teclado do celular
  trocarComCortina(() => { desenharJogo(); mostrarTela('tela-jogo'); });
}

function aoTocarNaGrade(evento) {
  const botao = evento.target.closest('button.casa');
  if (!botao) return;
  const novas = alternarCasa(Number(botao.dataset.casa));
  atualizarCartela();
  if (novas.length) {
    atualizarColecao();
    comemorar(novas, botao);
  }
}

function aoConfirmarRodada() {
  $('confirmacao').close();
  if (cortinaOcupada) return;
  iniciarRodada();
  trocarComCortina(() => { desenharJogo(); window.scrollTo(0, 0); });
}

function abrirAlbum() {
  $('album-zoom').hidden = true;
  $('album').showModal();
  $('album').scrollTop = 0;
}

/** Outra aba do mesmo navegador mudou os dados: acompanha para não sobrescrever. */
function aoMudarEmOutraAba(evento) {
  if (evento.key !== null && evento.key !== CHAVE_NOME && evento.key !== CHAVE_RODADA) return;
  carregarEstado();
  if (estado.nome && estado.cartela) {
    desenharJogo();
  } else {
    prepararInicio();
    mostrarTela('tela-inicio');
  }
}

function ligarEventos() {
  $('form-nome').addEventListener('submit', aoEnviarNome);
  $('campo-nome').addEventListener('input', () => { $('erro-nome').textContent = ''; });
  $('grade').addEventListener('click', aoTocarNaGrade);
  $('btn-nome').addEventListener('click', () => {
    trocarComCortina(() => { prepararInicio(); mostrarTela('tela-inicio'); });
  });

  $('btn-album').addEventListener('click', abrirAlbum);
  $('btn-album-topo').addEventListener('click', abrirAlbum);
  $('btn-fechar-album').addEventListener('click', () => $('album').close());
  $('album-zoom').addEventListener('click', () => { $('album-zoom').hidden = true; });
  $('album').addEventListener('cancel', (evento) => {
    // Esc fecha primeiro o selo ampliado, depois o álbum.
    if ($('album-zoom').hidden) return;
    evento.preventDefault();
    $('album-zoom').hidden = true;
  });

  $('btn-nova-rodada').addEventListener('click', () => $('confirmacao').showModal());
  $('btn-cancelar-rodada').addEventListener('click', () => $('confirmacao').close());
  $('btn-confirmar-rodada').addEventListener('click', aoConfirmarRodada);

  $('festa').addEventListener('click', encerrarFesta);
  document.addEventListener('keydown', (evento) => { if (evento.key === 'Escape') encerrarFesta(); });
  window.addEventListener('storage', aoMudarEmOutraAba);
}

/* ==========================================================================
   7. INÍCIO
   Quem já tem nome e cartela salvos volta direto para o jogo, com a mesma
   cartela. Uma cartela nova só nasce no botão "Gerar" ou em "Nova rodada".
   ========================================================================== */
function iniciar() {
  document.querySelectorAll('[data-letreiro]').forEach((el) => montarLetreiro(el, el.dataset.letreiro));
  ligarEventos();
  carregarEstado();
  if (estado.nome && estado.cartela) {
    desenharJogo();
    mostrarTela('tela-jogo');
  } else {
    prepararInicio();
    mostrarTela('tela-inicio');
  }
}

iniciar();
