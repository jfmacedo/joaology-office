/** For searching: also finds "orcamento" in "Orçamento". */
export const plain = (text: string) =>
  text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();
