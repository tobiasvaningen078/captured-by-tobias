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
- **Mislukt uitknippen**: de originele foto blijft bruikbaar, ook in outfits. Loopt de app twee keer vast op een foto, dan slaat hij het uitknippen daarvan over.
- **Weer**: Open-Meteo, gratis en zonder account. De locatie wordt afgerond op ongeveer een kilometer.
- **Back-up**: een gewoon zip-bestand. Terugzetten wist niets, het vult de kast aan. Voorbeelden gaan niet mee.
- **Outfits**: vaste regels in `js/regels.js`, zonder AI.

## Bekend
- De apps Logboek en Afgespeeld staan op hetzelfde adres en legen bij een update ook de tijdelijke bestanden van Mijn Kast. Kleding en foto's blijven dan gewoon staan. De app vult die bestanden zelf weer aan zodra er internet is.

## Later
- Fase 3 (AI-gegevens, stylist-chat, "Wat mis ik?") en fase 4 ("Maak netter") zijn nog niet gebouwd. De regels, gegevens en foto's staan los van de schermen, zodat dit erbij kan.
