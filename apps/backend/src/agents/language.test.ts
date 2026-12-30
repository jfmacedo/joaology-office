import { describe, expect, it } from 'vitest';
import { languageOf } from './language.ts';
import { asksForAction, asksForCurrentFacts } from './requests.ts';

describe('language of a message', () => {
  it.each([
    ['Olá Sophie, planeje minha semana', 'pt'],
    ['Orçamento mensal de 3000 reais', 'pt'],
    ['Preciso de um relatorio', 'pt'],
    ['Escreva um email em inglês para o meu chefe', 'pt'],
    ['Corrija este código: `const the = is`', 'pt'],
    ['Plan my week', 'en'],
    ['Plan a small to-do list web app.', 'en'],
    ['What do you do on a Friday?', 'en'],
    ['No', undefined],
    ['Monthly budget for 3000 euros', 'en'],
    ['Can you explain what saudade means?', 'en'],
    ['Hola, me gustaría practicar español', 'es'],
    ["Je voudrais pratiquer le français, s'il vous plaît", 'fr'],
    ['Dobrý den', 'cs'],
    ['ok', undefined],
    ['15 + 27', undefined],
    ['', undefined],
  ])('of %j is %s', (message, language) => {
    expect(languageOf(message)).toBe(language);
  });
});

describe('requests for an action', () => {
  it.each([
    'Send an email to the team',
    'Email Will about the budget',
    'Book a table for two',
    'Schedule a meeting with Will',
    'Agende uma reunião com o Will',
    'Me lembre de ligar para o dentista',
    'Você pode enviar isso para a Julia?',
    'Execute os testes',
  ])('are found in %j', (message) => {
    expect(asksForAction(message)).toBe(true);
  });

  it.each([
    'Write an email to my landlord',
    'Create a weekly schedule',
    'Recommend a book about habits',
    'Monte uma agenda semanal',
    'Faça um relatório de compras',
    'Como pagar menos impostos?',
  ])('are not found in %j', (message) => {
    expect(asksForAction(message)).toBe(false);
  });
});

describe('requests for current facts', () => {
  it('are told apart from general questions', () => {
    for (const message of [
      'Find the latest news about electric cars',
      'Give me the link to a study',
      'Qual é a cotação do dólar?',
      'Pesquise na internet',
    ]) {
      expect(asksForCurrentFacts(message), message).toBe(true);
    }
    for (const message of [
      'Compare renting and buying',
      'Create a study plan',
      'Explique a fotossíntese',
    ]) {
      expect(asksForCurrentFacts(message), message).toBe(false);
    }
  });
});
