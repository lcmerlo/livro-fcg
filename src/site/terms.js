// O Índice dos applets (autoria/indice-applets.qmd) e os links até os termos dele. Só as
// páginas de autoria/ carregam este arquivo (autoria/_metadata.yml). Sem JavaScript, as
// explicações ficam abertas e os links continuam links.
//
//   - Cada termo do índice vira um botão, que abre e fecha as explicações dele. Um link
//     que leva a um termo o abre.
//   - Um link para um termo, em qualquer página daqui, mostra num balão o começo da
//     explicação, quando o cursor passa sobre ele ou o foco chega. O balão é o tippy que
//     o Quarto já põe em toda página.
//   - No código de um exemplo (um bloco ```{.js .example}), a primeira vez que aparece
//     um comando do índice vira um link para ele.

import { keepReachable } from './scrollers.js';

const indexPage = 'indice-applets.html';

// ---- Abrir e fechar ----

// O "hidden=until-found" deixa a busca do navegador (Ctrl+F) achar o texto de uma
// explicação fechada e abri-la; onde ele não existe, ela fica só escondida.
const findsHidden = 'onbeforematch' in document.body;

// As explicações de um termo: os dd entre o dt dele e o próximo dt.
function panelsOf(term) {
  const panels = [];
  for (let next = term.nextElementSibling; next?.matches('dd'); next = next.nextElementSibling) panels.push(next);
  return panels;
}

function setOpen(button, open) {
  button.setAttribute('aria-expanded', String(open));
  for (const panel of panelsOf(button.parentElement)) {
    if (open) panel.removeAttribute('hidden');
    else panel.setAttribute('hidden', findsHidden ? 'until-found' : '');
  }
}

// Um diagrama largo rola para o lado e precisa estar ao alcance do Tab (src/site/scrollers.js).
// A largura dele muda ao abrir e ao fechar o termo, e com a coluna: a cada mudança, ele é
// conferido de novo.
const widthWatcher = new ResizeObserver((entries) => entries.forEach(({ target }) => keepReachable(target)));

function addToggles() {
  for (const list of document.querySelectorAll('.term-index main section > dl')) {
    for (const term of list.querySelectorAll(':scope > dt')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'term-toggle';
      button.append(...term.childNodes);
      term.append(button);
      for (const panel of panelsOf(term)) {
        panel.addEventListener('beforematch', () => setOpen(button, true));
        panel.querySelectorAll('pre').forEach((pre) => widthWatcher.observe(pre));
      }
      // O termo muda de linha ao abrir e ao fechar; a página rola o mesmo tanto, para
      // ele continuar sob o mouse, e outro clique o desfazer.
      button.addEventListener('click', () => {
        const top = button.getBoundingClientRect().top;
        setOpen(button, button.getAttribute('aria-expanded') !== 'true');
        scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
      });
      setOpen(button, false);
    }
    list.classList.add('is-ready');
  }
}

// A largura do conteúdo de um diagrama também muda quando as fontes terminam de carregar, e
// aí a caixa não muda de tamanho: sem este aviso, o diagrama ficaria fora do Tab.
function recheckDiagrams() {
  document.querySelectorAll('.term-index main dd pre').forEach(keepReachable);
}
document.fonts?.addEventListener('loadingdone', recheckDiagrams);
document.fonts?.ready.then(recheckDiagrams);
addEventListener('load', () => requestAnimationFrame(recheckDiagrams));

// Abre o termo de um endereço, se for um.
function reveal(hash) {
  const button = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)))?.closest('.term-toggle');
  if (button) setOpen(button, true);
}

// ---- As outras páginas ----

const pages = new Map();

// A página de um link, já lida: esta, ou outra de autoria/, pedida uma vez só.
function pageOf(url) {
  if (url.pathname === location.pathname) return Promise.resolve(document);
  const path = url.pathname;
  if (!pages.has(path)) {
    pages.set(
      path,
      fetch(path)
        .then((response) => (response.ok ? response.text() : ''))
        .then((html) => new DOMParser().parseFromString(html, 'text/html'))
        .catch(() => null),
    );
  }
  return pages.get(path);
}

// ---- O balão ----

// O começo de uma explicação: até o diagrama; sem ele, só o primeiro parágrafo.
function startOf(panel) {
  const copy = panel.cloneNode(true);
  copy.removeAttribute('hidden');
  const blocks = [...copy.children];
  if (!blocks[0]?.matches('p')) return copy;
  const diagram = blocks.findIndex((block) => block.matches('.diagram') || block.querySelector('.diagram'));
  blocks.slice(Math.max(diagram, 0) + 1).forEach((block) => block.remove());
  return copy;
}

// O que o balão mostra: o termo e o começo de cada explicação dele. Vale também para os
// termos das outras listas de definições da parte Autoria.
function previewOf(target, url) {
  const term = target.closest('dt');
  const panels = term ? panelsOf(term) : [];
  if (panels.length === 0) return null;
  const box = document.createElement('div');
  const list = document.createElement('dl');
  const name = document.createElement('dt');
  name.innerHTML = (term.querySelector('.term-toggle') ?? term).innerHTML;
  list.append(name, ...panels.map(startOf));
  box.append(list);
  box.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  box.querySelectorAll('.code-copy-button').forEach((node) => node.remove());
  // Os links do termo partem da página dele, e não desta.
  box.querySelectorAll('a[href]').forEach((link) => link.setAttribute('href', new URL(link.getAttribute('href'), url).href));
  return box.innerHTML;
}

const previewed = new WeakSet();

async function addPreview(link) {
  previewed.add(link);
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || !url.hash) return;
  const doc = await pageOf(url);
  const target = doc?.getElementById(decodeURIComponent(url.hash.slice(1)));
  const content = target && previewOf(target, url);
  if (!content || !window.tippy) return;
  const instance = window.tippy(link, {
    content: `<div class="term-preview">${content}</div>`,
    allowHTML: true,
    theme: 'quarto',
    placement: 'bottom-start',
    maxWidth: 560,
    delay: [150, 0],
    arrow: false,
    interactive: true,
    interactiveBorder: 10,
    appendTo: () => document.body,
  });
  if (link.matches(':hover, :focus-visible')) instance.show();
}

function watchLinks() {
  const start = (event) => {
    const link = event.target.closest?.('main a[href*="#"]');
    if (!link || previewed.has(link) || link.matches('.quarto-xref, .anchorjs-link, .footnote-ref') || link.closest('.sourceCode a[aria-hidden]')) return;
    addPreview(link);
  };
  document.addEventListener('mouseover', start);
  document.addEventListener('focusin', start);
}

// ---- Os comandos no código dos exemplos ----

// O que procurar no código, conforme a parte do índice em que o termo está.
const patterns = {
  elementos: (name) => `'${name}'`,
  atributos: (name) => `\\b${name}(?=\\s*:)`,
  metodos: (name) => `(?<=\\.)${name}(?=\\()`,
  // Uma função, ou um objeto com funções (Math, expr). Um nome com ponto (tex.number) vale
  // pelo fim; tex.number e text.number têm o mesmo termo.
  funcoes: (name) => {
    const [owner, last] = name.includes('.') ? name.split('.') : [null, name];
    const before = owner === 'tex' ? '(?<=\\b(?:tex|text)\\.)' : owner ? `(?<=\\b${owner}\\.)` : '(?<![.\\w])';
    return `${before}${last}(?=[.(])`;
  },
};

// Os termos do índice que um comando pode citar: [padrão, endereço].
function commandsOf(index, href) {
  const list = [];
  for (const [part, pattern] of Object.entries(patterns)) {
    for (const term of index.querySelectorAll(`#${part} dt [id]`)) {
      const name = term.querySelector('code')?.textContent;
      if (name) list.push([new RegExp(pattern(name), 'g'), `${href}#${term.id}`]);
    }
  }
  return list;
}

// No código de um exemplo, cada comando do índice vira link na primeira vez que
// aparece. Os nomes ficam dentro de um só pedaço do realce de sintaxe ('segment',
// addBoard, X); o resto do texto em volta só serve para reconhecê-los. Comentários
// ficam de fora.
function addCodeLinks(code, commands) {
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let text = '';
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    nodes.push({ node, start: text.length });
    text += node.data;
  }
  const claimed = [];
  for (const [pattern, href] of commands) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      const owner = nodes.findLast((n) => n.start <= start);
      if (!owner || end > owner.start + owner.node.data.length) continue;
      if (owner.node.parentElement.closest('.co')) continue;
      if (claimed.some((c) => start < c.end && c.start < end)) continue;
      claimed.push({ owner, start, end, href });
      break;
    }
  }
  // De trás para a frente, para as posições guardadas continuarem certas.
  claimed.sort((a, b) => b.start - a.start);
  for (const { owner, start, end, href } of claimed) {
    const node = owner.node;
    const tail = node.splitText(end - owner.start);
    const piece = node.splitText(start - owner.start);
    const link = document.createElement('a');
    link.href = href;
    link.className = 'term-link';
    link.textContent = piece.data;
    piece.replaceWith(link);
    void tail;
  }
}

async function linkExamples() {
  const blocks = document.querySelectorAll('main pre.example > code');
  if (blocks.length === 0) return;
  const index = await pageOf(new URL(indexPage, location.href));
  if (!index) return;
  const commands = commandsOf(index, indexPage);
  blocks.forEach((code) => addCodeLinks(code, commands));
}

// ---- Início ----

addToggles();
reveal(location.hash);
addEventListener('hashchange', () => reveal(location.hash));
// O termo se abre antes de a página ir até ele, também com o endereço já na barra.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href*="#"]');
  if (link && link.pathname === location.pathname) reveal(link.hash);
});
watchLinks();
linkExamples();
