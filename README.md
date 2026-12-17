# SunsetTen 0.1

Den første rigtige version. To telefoner kan mødes på video i 60 sekunder, svare ja eller nej, få et sunsetmatch og skrive sammen.

Brug din Mac. Den kan bygge til både iPhone og Android. En PC kan kun bygge til Android.

## 1. Installér på Mac'en (én gang)

- **Xcode** fra App Store, version 26.4 eller nyere. Åbn det én gang, og sig ja til det, det beder om.
- **Node.js** version 24 (LTS) fra nodejs.org.
- **Android Studio** fra developer.android.com/studio. Åbn det, og følg standardopsætningen.

## 2. Opret serveren (én gang)

1. Opret en gratis konto på supabase.com, og lav et nyt projekt. Vælg en region i EU.
2. **SQL Editor**, New query: Indsæt hele indholdet af `supabase/setup.sql`, og tryk Run.
3. **Authentication**, Sign In / Providers: Slå **Allow anonymous sign-ins** til.
4. **Project Settings**, API Keys: Find projektets URL og **publishable**-nøglen.
5. Lav en kopi af `.env.example`, kald den `.env`, og indsæt de to værdier.
   Filer, der begynder med punktum, er skjult i Finder. Tryk Cmd + Shift + punktum for at se dem.

Den hemmelige nøgle (secret eller service_role) må aldrig ligge i appen eller deles med nogen.

## 3. Hent appens byggeklodser (én gang)

Åbn Terminal, skriv `cd ` med mellemrum efter, træk mappen SunsetTen ind i vinduet, og tryk Enter. Skriv så:

    npm run setup

## 4. Læg appen på telefonerne

Sæt telefonen til Mac'en med kabel.

**iPhone**

1. Log ind med dit Apple-id i Xcode under Settings, Accounts. Et gratis Apple-id er nok til test.
2. Slå Udviklertilstand til på iPhonen under Indstillinger, Anonymitet & sikkerhed.
3. Skriv `npm run iphone`, og vælg telefonen.
4. Nægter iPhonen at åbne appen, skal du godkende dig selv under Indstillinger, Generelt, VPN & enhedsadministration.

Med et gratis Apple-id holder appen op med at virke efter 7 dage. Kør kommandoen igen.
Siger Xcode, at navnet `dk.sunsetten.app` er optaget, så ret `bundleIdentifier` i `app.json` til noget eget.

**Android**

1. Tryk 7 gange på buildnummeret under Indstillinger, Om telefonen. Slå derefter USB-fejlfinding til under Udviklerindstillinger.
2. Skriv `npm run android`, og vælg telefonen.

## 5. Prøv den

Sæt begge telefoner på samme wi-fi. Lav en profil på hver, og tryk "Find en date" på begge. Brug hovedtelefoner, eller gå i hvert sit rum, ellers hyler lyden.

## Vigtigt, før andre bruger den

- På mobildata og nogle netværk kan video ikke forbinde uden et TURN-relæ. Felterne er klar i `.env`, men så ligger adgangen i appen. Før lancering skal serveren i stedet udstede midlertidige adgange.
- Verificering af alder og person findes ikke endnu. Alderen er kun det, man selv skriver.
- Anmeldelser gemmes i tabellen `blocks` (reported = true), men ingen får besked. Kig der selv under test.
- Login er anonymt. Sletter man appen, mister man sin profil.
- Privatlivspolitik og juridisk gennemgang mangler.

## Hvor tingene ligger

| Fil | Indhold |
| --- | --- |
| `supabase/setup.sql` | Regler på serveren: hvem mødes, tid, svar, matches og adgang |
| `src/Round.tsx` | Ventetid, date, ja og nej, sunsetmatch |
| `src/call.ts` | Videoforbindelsen |
| `src/Chat.tsx` | Sunsetmatches og beskeder |
| `src/Profile.tsx` | Profil og sletning af konto |
| `src/ui.tsx` | Solen, farver og knapper |
| `src/questions.ts` | Interesser og spørgsmål |

## Webudgaven

Hele appen med intro, spørgsmål, runder, temaer, dates, sunsetmatches og chat ligger i `docs/index.html`. GitHub Pages viser den. Den bruger serveren fra `supabase/setup.sql` derefter `supabase/02_full_design.sql` , `supabase/03_children_after_match.sql` og `supabase/04_relay.sql`.

Video på mobildata går gennem Cloudflares TURN-server. Funktionen `supabase/functions/relay` giver adgang og bruger hemmelighederne `TURN_KEY_ID` og `TURN_KEY_API_TOKEN` i Supabase. Mangler de, prøver appen kun direkte forbindelse.

Mappen `src/` er den tidligere tekniske testudgave til iPhone og Android. Den mangler designet.

Før lancering: sæt `strict_matching()` til true i databasen. Under test kan alle møde alle, også selv om køn og alder ikke passer.
