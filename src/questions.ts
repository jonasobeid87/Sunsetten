export const INTERESTS = ['Mad', 'Musik', 'Rejser', 'Natur', 'Film og serier', 'Sport', 'Vin og øl', 'Bøger', 'Gaming', 'Kunst', 'Dyr', 'Dans'];

const QUESTIONS = [
  ['Hvad laver du, når du vil imponere?', 'Hvad er det bedste, du har spist i år?'],
  ['Hvilken koncert glemmer du aldrig?', 'Hvilken sang får dig altid op?'],
  ['Hvor ville du tage hen i morgen?', 'Hvilken rejse gik helt galt?'],
  ['Skov, fjeld eller hav?', 'Hvor går du hen, når du vil have ro?'],
  ['Hvad kan du se igen og igen?', 'Hvilken film er alle andre for vilde med?'],
  ['Hvad vil du helst prøve sammen?', 'Hvad er din største sejr?'],
  ['Hvad skal vi skåle i?', 'Hvor får man byens bedste glas?'],
  ['Hvilken bog giver du altid væk?', 'Hvem i en bog ville du date?'],
  ['Hvad spillede du som barn?', 'Samarbejde eller kamp til stregen?'],
  ['Hvad ville du hænge over sofaen?', 'Hvornår lavede du sidst noget med hænderne?'],
  ['Hund, kat eller noget helt tredje?', 'Hvilket dyr minder du om før kaffe?'],
  ['Hvad får dig ud på gulvet?', 'Danser du, når ingen ser det?'],
];

/** Vælger ét spørgsmål ud fra den andens interesse. Samme date giver altid samme spørgsmål. */
export function icebreaker(dateId: string, other: { name: string; interest: number }, mine: number) {
  const pick = parseInt(dateId.slice(0, 2), 16) % 2 || 0;
  const what = INTERESTS[other.interest].toLowerCase();
  return {
    question: QUESTIONS[other.interest][pick],
    why: other.interest === mine ? `I er begge til ${what}` : `${other.name} er til ${what}`,
  };
}
