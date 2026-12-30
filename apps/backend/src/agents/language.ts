/** Languages that a message can be recognised in, as ISO 639 codes. */
export const LANGUAGES = ['en', 'pt', 'es', 'fr', 'cs'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * Frequent words, mostly ones that the other languages here don't have. A
 * small model often answers in the wrong language if it has to find out alone.
 */
const WORDS: Record<Language, string> = {
  en: `a do no plan list small web app summarise summarize budget report the and is are was were i i'm im i've you your my we our it this that
    these with for from of to in on at an be been have has had can could would
    should will what which who when where why how please make give write create
    need want help let's lets hello hi hey thanks thank good morning about not
    don't tell show explain plan check review compare correct translate teach
    me week month tomorrow today between if or but there any some yes`,
  pt: `a de orçamento orcamento relatório relatorio resumo resuma plano
    reais não nao sim você voce vocês vc o os um uma uns umas do da dos das no na
    nos nas ao aos à às em com sem por pelo pela para pra que e é são está
    estou estão tenho tem temos quero preciso posso pode poderia faça faz fazer
    crie criar escreva escrever monte montar me meu minha meus minhas seu sua
    isso isto esse essa este esta qual quais quanto quanta quantos quando onde
    como porque oi olá ola obrigado obrigada bom boa dia tarde noite hoje amanhã
    amanha semana mês mes ajuda ajude ajudar explique explica corrija corrige
    traduza vamos praticar sobre mais mas muito também tambem gostaria envie
    agende prepare compare analise revise reunião eu ele ela nós foi ser entre
    até já só mim comigo`,
  es: `de el los las un una unos unas y es son está estoy están tengo tiene quiero
    necesito puedo puede hacer haz del al en con sin por para que no sí yo tú
    usted ustedes mi mis tu su sus esto eso este esta cuál cuánto cuando cuándo
    dónde donde cómo como porque hola gracias buenos buenas días hoy mañana
    semana ayuda muy también pero me gusta gustaría soy eres somos vamos hambre
    lo nosotros ayer fui`,
  fr: `le la les un une des du de et est sont suis es à au aux en dans avec sans
    pour par que qui ne pas je j'ai tu il elle nous vous mon ma mes ton ta votre
    vos ce cette ces c'est quel quelle combien quand où comment pourquoi bonjour
    salut merci oui non aujourd'hui demain semaine très aussi mais voudrais veux
    allé peux fait faire d'accord s'il plaît`,
  // Without short words that are also English or Portuguese, such as "to".
  cs: `já jsem jsi je jsme jste jsou ve ze nebo že kdo kdy kde jak proč tento můj moje mám máš má chci potřebuju potřebuji můžu můžete prosím děkuji děkuju ahoj dobrý den dnes zítra včera týden ne ano není velmi také dům jmenuji učit`,
};

/** Languages of the CEO, which are more likely than the others. */
const OWN: readonly Language[] = ['en', 'pt'];

const LISTS = LANGUAGES.map(
  (language) => [language, new Set(WORDS[language].split(/\s+/))] as const,
);

/** Letters that only one of these languages uses. */
const LETTERS: readonly (readonly [Language, RegExp])[] = [
  ['pt', /[ãõ]/g],
  ['es', /[ñ¿¡]/g],
  ['fr', /[œèùëï]/g],
  ['cs', /[řěůščžýďťň]/g],
];

/** Code is mostly English words, whatever the language around it is. */
const CODE = /```[\s\S]*?(?:```|$)|`[^`\n]*`|https?:\S+/g;

/** The language of a message, or undefined if it is not clear. */
export function languageOf(message: string): Language | undefined {
  const text = message.replaceAll(CODE, ' ').toLowerCase();
  const words = text.replaceAll('’', "'").match(/[\p{L}']+/gu) ?? [];
  const scores = LISTS.map(([language, list]) => {
    const letters = LETTERS.find(([one]) => one === language)?.[1];
    return {
      language,
      score:
        words.filter((word) => list.has(word)).length +
        2 * (letters ? (text.match(letters)?.length ?? 0) : 0),
    };
  }).toSorted((a, b) => b.score - a.score);
  const best = scores[0]?.score ?? 0;
  const own = scores.find(({ language }) => OWN.includes(language));
  // Another language must be clear, because it is rare and often looks alike.
  if (own && own.score > 0 && own.score > best - 2) {
    const equal = scores.filter(
      ({ language, score }) => OWN.includes(language) && score === own.score,
    );
    return equal.length === 1 ? own.language : undefined;
  }
  return best > 0 ? scores[0]?.language : undefined;
}
