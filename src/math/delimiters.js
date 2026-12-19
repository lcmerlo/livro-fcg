// Os pares de delimitadores com tamanho, para as fórmulas dos applets: \abs[2]{x},
// \paren*{…}, \bigabs{x}, \delim[1]( … ) e \bra[p, 2]{x}. No texto dos capítulos quem
// os expande é filters/macros.lua, que dá o mesmo resultado; o KaTeX não os conhece,
// porque uma macro dele não lê um tamanho opcional entre colchetes. É a mesma gramática
// escrita duas vezes, e tests/unit/delimiters.test.mjs confere a daqui com a saída do
// filtro: quem muda uma, muda a outra e a tabela do teste.
//
//   \abs{x}      a barra normal; \abs[k]{x}, com k de 0 a 4, é normal, \big, \Big,
//                \bigg ou \Bigg; \abs[\big]{x} é a forma do mathtools; \abs*{x}, o
//                tamanho automático (\left … \right). Valem \abs, \norm, \paren,
//                \colch, \chaves e \conj.
//   \bigabs{x}   um nome para cada tamanho: \bigabs … \Biggabs e \absauto. Um nome que
//                já é macro de math/macros.json (\bignorm) fica com a definição de lá.
//   \delim[k]( x )   o par escrito em volta do conteúdo: ( ), [ ], \{ \} ou
//                \langle \rangle; o fechamento é o primeiro que não fecha um par igual
//                de dentro, e o que está num grupo {…} não conta.
//   \bra[d, k]{x}    o par por código: d é a (\langle \rangle), c (\{ \}), p ( ) ou
//                s [ ]; k é o tamanho, e sem ele o par é o normal. Um código ou um
//                tamanho desconhecido vira \brainvalido, que o KaTeX não conhece e
//                acusa: o \bra do próprio KaTeX é a notação de Dirac (⟨x|), que sairia
//                desenhada sem aviso.

const pairs = {
  abs: ['\\lvert', '\\rvert'],
  norm: ['\\lVert', '\\rVert'],
  paren: ['(', ')'],
  colch: ['[', ']'],
  chaves: ['\\{', '\\}'],
  conj: ['\\{', '\\}'],
};

const sizes = new Map([
  ['0', ''], ['1', '\\big'], ['2', '\\Big'], ['3', '\\bigg'], ['4', '\\Bigg'],
  ['\\big', '\\big'], ['\\Big', '\\Big'], ['\\bigg', '\\bigg'], ['\\Bigg', '\\Bigg'],
]);

const codes = new Map([
  ['a', ['\\langle', '\\rangle']],
  ['c', ['\\{', '\\}']],
  ['p', ['(', ')']],
  ['s', ['[', ']']],
]);

const closing = new Map([['(', ')'], ['[', ']'], ['\\{', '\\}'], ['\\langle', '\\rangle']]);

// Os nomes de um tamanho só: \bigabs, \Bigparen, \absauto…, menos os que são macros do
// livro. Devolve o par e o tamanho de cada um.
function oneSizeNames(macros) {
  const names = new Map();
  for (const base of Object.keys(pairs)) {
    for (const size of ['big', 'Big', 'bigg', 'Bigg']) {
      if (!macros[`\\${size}${base}`]) names.set(size + base, [base, `\\${size}`]);
    }
    if (!macros[`\\${base}auto`]) names.set(`${base}auto`, [base, 'auto']);
  }
  return names;
}

const isSpace = (char) => /\s/.test(char);

// O primeiro caractere de `pos` em diante que não é espaço, ou o fim do texto.
function skipSpace(tex, pos) {
  while (pos < tex.length && isSpace(tex[pos])) pos++;
  return pos;
}

// Um argumento de macro em `pos`: um {grupo} ou um único símbolo. Devolve o argumento e a
// posição logo depois dele. Um { sem fechamento fica como o próprio símbolo, como no filtro.
function readArgument(tex, pos) {
  pos = skipSpace(tex, pos);
  if (tex[pos] === '{') {
    let depth = 0;
    for (let i = pos; i < tex.length; i++) {
      if (tex[i] === '\\') i++;
      else if (tex[i] === '{') depth++;
      else if (tex[i] === '}' && --depth === 0) return [tex.slice(pos + 1, i), i + 1];
    }
  }
  const token = tex.slice(pos).match(/^\\[A-Za-z]+/)?.[0] ?? tex.slice(pos, pos + 1);
  return [token, pos + token.length];
}

// O tamanho em `pos`: [k], [\big] ou *. Devolve [tamanho, posição seguinte], com '' sem
// tamanho e 'auto' com *, ou nada se o que está entre colchetes não for um tamanho.
function readSize(tex, pos) {
  const star = tex.slice(pos).match(/^\s*\*/);
  if (star) return ['auto', pos + star[0].length];
  const option = tex.slice(pos).match(/^\s*\[([^\]]*)\]/);
  if (!option) return ['', pos];
  const size = sizes.get(option[1].trim());
  return size === undefined ? null : [size, pos + option[0].length];
}

function wrap(open, close, size, inner) {
  if (size === 'auto') return `\\left${open} ${inner} \\right${close} `;
  if (size === '') return `${open} ${inner} ${close} `;
  return `${size}l${open} ${inner} ${size}r${close} `;
}

function expandBra(tex, pos, expand) {
  const option = tex.slice(pos).match(/^\s*\[([^\]]*)\]/);
  const given = option?.[1] ?? '';
  let [, code, size] = given.match(/^\s*([A-Za-z]+)\s*,\s*([\s\S]*?)\s*$/) ?? [];
  if (!code) [code, size] = [given.match(/^\s*([A-Za-z]+)\s*$/)?.[1], '0'];
  const pair = codes.get(code);
  const wanted = size === '*' ? 'auto' : sizes.get(size ?? '');
  if (!pair || wanted === undefined) return ['\\brainvalido ', pos];
  const [argument, next] = readArgument(tex, pos + option[0].length);
  return [wrap(pair[0], pair[1], wanted, expand(argument)), next];
}

function expandDelim(tex, pos, expand) {
  const [size, after] = readSize(tex, pos) ?? ['', pos];
  pos = skipSpace(tex, after);
  const open = tex.slice(pos).match(/^(?:\\langle(?![A-Za-z])|\\\{|[(\[])/)?.[0];
  if (!open) return null;
  const close = closing.get(open);
  const start = pos + open.length;
  let depth = 1;
  for (let i = start; i < tex.length; ) {
    if (tex[i] === '{') {
      i = readArgument(tex, i)[1];
      continue;
    }
    const token = tex[i] === '\\' ? tex.slice(i).match(/^\\[A-Za-z]+/)?.[0] ?? tex.slice(i, i + 2) : tex[i];
    if (token === open) depth++;
    else if (token === close && --depth === 0) return [wrap(open, close, size, expand(tex.slice(start, i))), i + token.length];
    i += token.length;
  }
  return null;
}

// Um par em `pos`, logo depois do nome: o TeX e a posição seguinte, ou nada se o nome
// não for de um par, o tamanho não for conhecido ou o \delim não tiver fechamento.
function expandPair(tex, name, pos, names, expand) {
  if (name === 'delim') return expandDelim(tex, pos, expand);
  if (name === 'bra') return expandBra(tex, pos, expand);
  let base = name;
  let size = '';
  if (names.has(name)) {
    [base, size] = names.get(name);
  } else if (Object.hasOwn(pairs, name)) {
    const read = readSize(tex, pos);
    if (!read) return null;
    [size, pos] = read;
  } else {
    return null;
  }
  const [argument, next] = readArgument(tex, pos);
  return [wrap(pairs[base][0], pairs[base][1], size, expand(argument)), next];
}

// Expande os pares de `tex` e deixa o resto como está, para o KaTeX. `macros` é a lista
// de math/macros.json: um nome de um tamanho só que já é macro dela não vira par.
export function expandDelimiters(code, macros = {}) {
  const names = oneSizeNames(macros);

  function expand(tex) {
    let out = '';
    let pos = 0;
    while (pos < tex.length) {
      const slash = tex.indexOf('\\', pos);
      if (slash < 0) return out + tex.slice(pos);
      out += tex.slice(pos, slash);
      const name = tex.slice(slash + 1).match(/^[A-Za-z]+/)?.[0];
      const pair = name && expandPair(tex, name, slash + 1 + name.length, names, expand);
      if (pair) {
        [out, pos] = [out + pair[0], pair[1]];
      } else {
        // Não é um par: copia o comando, ou o caractere escapado, como está.
        const length = name ? name.length : 1;
        out += tex.slice(slash, slash + 1 + length);
        pos = slash + length + 1;
      }
    }
    return out;
  }

  return expand(code);
}
