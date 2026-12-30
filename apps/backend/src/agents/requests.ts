/*
 * Guesses what a message of the CEO asks for, in English and Portuguese. The
 * guess only decides which reminder the model gets. A wrong one changes the
 * wording of an answer and never what is allowed.
 */

/** Whole words, also around letters with accents. */
const words = (pattern: string) =>
  new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'u');

const COLLEAGUES = 'sophie|will|julia|alex|paul|daniel|charlotte';

/** Doing something outside the chat. "A book" or "uma agenda" is not. */
const ACTIONS = [
  'send|forward|submit|upload|download|install|delete|deploy|publish|transfer|remind',
  '(?:book|buy|order|reserve|schedule|cancel|move|arrange|set up) (?:me )?(?:an?|the|my|our|this|that|it)',
  `(?:e-?mail|text|message|call|tell|ask|contact|notify|invite) (?:him|her|them|my|our|the|${COLLEAGUES})`,
  'pay (?:my|the|this|it|for)',
  '(?:run|execute) (?:the|this|my|it|a)',
  '(?:open|read|check) (?:my|the) (?:files?|folders?|e-?mails?|inbox|calendar|link|website)',
  'envie|mande|manda|encaminhe|agende|marque|reserve|compre|pague|transfira|cancele|baixe|instale|apague|execute|rode|publique|ligue|avise|convide|me lembre|lembre-me|acesse',
  '(?:pode|poderia|consegue) (?:me )?(?:enviar|mandar|encaminhar|agendar|marcar|reservar|comprar|pagar|transferir|cancelar|baixar|instalar|apagar|executar|rodar|publicar|ligar|avisar|convidar|lembrar|acessar|abrir)',
  '(?:abra|abre|leia|verifique) (?:[oa]s?|meus?|minhas?) (?:arquivos?|pastas?|e-?mails?|agenda|calendário|links?|sites?)',
].map(words);

/** Facts that change, or that must be looked up. */
const CURRENT = [
  'news|latest|newest|currently|right now|up-to-date|links?|urls?|weather|exchange rate|stock prices?',
  "(?:current|today's) (?:prices?|rates?|events?|versions?|law|status)",
  'search (?:the )?(?:web|internet|online)|look (?:it )?up|(?:study|studies|sources?|articles?|papers?) (?:about|on|for|from)',
  'notícias?|noticias?|últim[ao]s? (?:novidades|versão|versões|estudos?)|novidades|atualmente|atualizad[ao]s?|cotação|previsão do tempo',
  '(?:preços?|taxas?|valor|versão|lei) atua(?:l|is)',
  '(?:pesquise|busque|procure) (?:na|no)|(?:estudos?|fontes?|artigos?) (?:sobre|de|para)',
].map(words);

/** What the CEO has to do, which only the CEO knows. */
const OWN_WORK = [
  'priorit(?:y|ies|i[sz]e)|briefing|my (?:day|week|tasks|to-dos?|meetings|appointments|deadlines)',
  'prioridades?|priorizar|meu dia|minha semana|minhas (?:tarefas|reuniões|pendências)|meus (?:compromissos|prazos)',
].map(words);

/** Who could help, or what the team is. */
const COLLEAGUE_QUESTIONS = [
  'who (?:can|could|should|would|is|are|does)|colleagues?|employees?|(?:the|my|our) team',
  'quem|colegas?|funcionári[oa]s?|equipe',
].map(words);

const matches = (patterns: readonly RegExp[], message: string) => {
  const text = message.toLowerCase();
  return patterns.some((pattern) => pattern.test(text));
};

export const asksForAction = (message: string) => matches(ACTIONS, message);
export const asksForCurrentFacts = (message: string) =>
  matches(CURRENT, message);
export const asksAboutOwnWork = (message: string) => matches(OWN_WORK, message);
export const asksAboutColleagues = (message: string) =>
  matches(COLLEAGUE_QUESTIONS, message);
