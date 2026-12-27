# Mijn Kast

Digitale kledingkast voor op de iPhone. Foto's van kleding worden op het toestel zelf uitgeknipt. De app stelt outfits samen die passen bij de gelegenheid en het weer.

## Gebruiken
1. Open de link in Safari op de iPhone: `https://tobiasvaningen078.github.io/captured-by-tobias/mijn-kast/`
2. Tik op Delen en kies "Zet op beginscherm". Doe dit eerst: de app op het beginscherm heeft een eigen opslag, los van Safari.
3. Open de app vanaf het beginscherm, verwijder de voorbeelden en voeg kleding toe.
4. Maak elke maand een back-up via de knop rechtsboven op het tabblad Kast.

## Gemaakte keuzes
- **Uitknippen**: het lichte model u2netp (4,6 MB, gratis licentie). Een tien keer zo groot model was op testfoto's nauwelijks beter en is zwaar voor een iPhone. De eerste keer haalt de app ongeveer 15 MB op, daarna werkt het zonder internet.
- **Kleur**: is een foto te donker, dan worden alle kleuren evenveel lichter. De kleur zelf wordt nooit aangepast.
- **Foto's**: het bewaarde origineel is verkleind tot maximaal 1600 pixels. Een kledingstuk kost ongeveer 0,5 tot 1 MB.
- **Zelf uitknippen**: bij elke eigen foto kun je weghalen, terughalen of omlijnen. Het masker wordt los bewaard, zodat je later verder kunt knippen. Bij het opslaan zoekt de app rond de randen die je zelf hebt aangeraakt de echte rand van de stof (`js/rand.js`). Hij leert daarvoor de kleuren van stof en ondergrond en trekt de gladste lijn die daarbij past. Met "Gebruik mijn eigen lijn" draai je dat terug.
- **Pasvorm**: strak, normaal, ruim of baggy, voor bovenstukken, truien, broeken en jassen. De outfitregels kiezen liever één wijd stuk per outfit en leggen geen ruim stuk onder een strak stuk.
- **Favoriet en weinig gedragen**: dit markeer je zelf, per stuk of in één keer met de knop op het tabblad Kast. De app houdt niet bij wat je draagt. Favorieten komen iets vaker voor in outfits. Van elke drie outfits heeft er minstens één iets dat je weinig draagt, als dat bij het weer en de gelegenheid past en er goed uitziet. Wat het minst is voorgesteld, gaat voor.
- **Outfit rond één stuk**: met de knop "Maak hier een outfit mee" zit dat stuk in elke outfit, ook als het weer of de gelegenheid er niet bij past. De app zegt dat er dan bij. De keuze geldt tot je hem loslaat of tot de volgende dag.
- **Longsleeve onder een trui**: dat combineert de app nooit, ook de stylist niet. Onder een vest, cardigan of spencer mag het wel.
- **Koffer**: `js/inpakken.js` kiest per dag een outfit en telt mee hoeveel ruimte elk extra stuk kost, zodat broeken, schoenen en jassen vaker terugkomen. Bovenstukken komen liefst maar één keer per week voor. Tot 16 dagen vooruit gebruikt de app de verwachting van Open-Meteo, daarna het gemiddelde van dezelfde dagen in de afgelopen drie jaar. Lukt het weer niet, dan kies je het zelf.
- **Bewaarde outfits en koffers**: staan op het toestel en gaan mee in de back-up.
- **Mislukt uitknippen**: de originele foto blijft bruikbaar, ook in outfits. Loopt de app twee keer vast op een foto, dan slaat hij het uitknippen daarvan over.
- **Weer**: Open-Meteo, gratis en zonder account. De locatie wordt afgerond op ongeveer een kilometer.
- **Back-up**: een gewoon zip-bestand. Terugzetten wist niets, het vult de kast aan. Voorbeelden gaan niet mee.
- **Outfits**: vaste regels in `js/regels.js`, zonder AI.
- **AI (fase 3)**: gegevens invullen vanaf de foto, de stylist-chat en "Wat mis ik?" gebruiken Claude Opus 5.6 met een eigen API-sleutel. De sleutel staat alleen in de opslag van het toestel (IndexedDB), niet in de code en niet in de back-up. `js/ai.js` regelt de verbinding en telt het verbruik, `js/kenner.js` stelt de vragen en controleert of elk genoemd kledingstuk echt in de kast zit. Klopt een antwoord niet, dan mag Claude het één keer verbeteren en anders wordt het niet getoond. Weigert het model onterecht, dan neemt een ander Claude-model het over.
- **Wat er naar Claude gaat**: de kledinglijst, het weer (zonder plaats), de vragen en bij het invullen de foto van dat ene kledingstuk. Notities, maten en voorbeelden niet. Een niet uitgeknipte foto gaat pas mee na toestemming.
- **Maak netter (fase 4)**: Google Nano Banana 2.1 maakt van een foto een gladde webshopfoto, met een eigen Google-sleutel die alleen op het toestel staat. `js/google.js` regelt de verbinding, `js/netter.js` het scherm. De nette foto wordt naast de eigen foto bewaard (`net`) en vervangt nooit het origineel. De app vraagt om een felgroene achtergrond (roze bij groene kleding), daarom knipt `js/egaal.js` hem precies uit. Een licht motief blijft zo altijd staan. De app vergelijkt de gemiddelde kleur en waarschuwt bij een duidelijk verschil. Naar Google gaan de foto van dat ene kledingstuk, het soort, de pasvorm en de eigen aanwijzing.
- **Tegoed bij Google**: Google geeft het saldo niet door aan de app. Je vult het zelf in, de app trekt elke poging er ongeveer vanaf en waarschuwt onder 1 dollar (`js/tegoed.js`).
- **Gesprek**: de laatste 40 berichten blijven op het toestel staan. Ze zitten niet in de back-up.

## Bekend
- De apps Logboek en Afgespeeld staan op hetzelfde adres en legen bij een update ook de tijdelijke bestanden van Mijn Kast. Kleding en foto's blijven dan gewoon staan. De app vult die bestanden zelf weer aan zodra er internet is.
