// Uma fórmula ou tabela larga rola dentro da coluna, e precisa estar ao alcance do
// teclado para rolar (WCAG 2.1.1). Só o que de fato transborda vira parada do Tab. Um
// pixel a mais já conta: onde a barra de rolagem ocupa lugar (Windows, Linux), ela aparece,
// e a caixa passa a rolar também na altura da barra.

export function keepReachable(element) {
  if (element.scrollWidth > element.clientWidth) element.tabIndex = 0;
  else element.removeAttribute('tabindex');
}

export function watchScrollers() {
  const checkAll = () => document.querySelectorAll('.katex-display, main table, main pre, div.live').forEach(keepReachable);
  addEventListener('load', checkAll);
  addEventListener('resize', checkAll);
  document.addEventListener('prefs-change', () => requestAnimationFrame(checkAll));
}
