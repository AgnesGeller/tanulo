# Rövid tanulási útvonal – 1.3.0

24 kezdő lecke: 14 kerti alapfogalom és a meglévő 10 növény. Ez bővíthető alapozó tananyag, nem teljes kertészeti szakképzés. Saját magyar összefoglalók és kérdések, átvett hosszú szöveg vagy új külső kép nélkül.

A fotoszintézis alapja a tulajdonos által megadott magyarázat. A növényismeret a már meglévő növényadatokat és feladatokat használja; forrásaik a [tananyag-forrasok.md](tananyag-forrasok.md) fájlban szerepelnek.

## Ellenőrzési források

2026. december 1-jén ellenőrzött elsődleges szakmai források, szerkesztői használatra. Az alkalmazás tananyaga és magyarázatai magyarul jelennek meg.

- Üvegházhatás: [NASA](https://science.nasa.gov/climate-change/faq/what-is-the-greenhouse-effect/). A légköri hősugárzás és a kerti üvegház korlátozott légcseréje külön magyarázatot kap.
- Öntözés: [RHS](https://www.rhs.org.uk/garden-jobs/watering).
- Talajtakarás: [RHS](https://www.rhs.org.uk/soil-composts-mulches/mulch).
- Ültetés: [RHS](https://www.rhs.org.uk/plants/types/trees/planting-trees-shrubs).
- Komposzt: [RHS](https://www.rhs.org.uk/soil-composts-mulches/composting).
- Gyepnyírás: [RHS](https://www.rhs.org.uk/lawns/mowing).
- Talaj, pangó víz: [RHS](https://www.rhs.org.uk/soil-composts-mulches/waterlogging-flooding).
- Gépbiztonság: [HSE](https://www.hse.gov.uk/agriculture/topics/machinery/safe-use-1.htm). Alapvető biztonsági elvek; nem helyettesítik az adott gép útmutatóját és a betanítást.

## Működés és korlátok

- Rövid magyarázat → választás → gyakorlati magyarázat → gépelt felidézés. Növénynél fényképes felismerés és gondozási mondatkiegészítés is van.
- A hibás vagy segítséggel adott válasz a lecke későbbi részében újra megjelenik. Befejezéshez minden kérdésre segítség nélkül is helyesen kell válaszolni. Nincs próbálkozási limit.
- Ajánlott ismétlés 1, 3, 7, 14, majd 30 nap múlva. Hiba vagy segítség után a következő ismétlés másnap. Ez egyszerű ütemezés, nem tudományos eredményességi ígéret. Nincs értesítésküldés.
- A haladás helyben, `tanulo-lessons-v1:<saját-felhasználóazonosító>` alatt mentődik; vendégként külön. Eszközök között nem szinkronizálódik. Nincs új adatbázistábla, Auth- vagy jogosultságváltozás.
- A tanulás nem ad pénzjutalmat és nem küld pénzügyi API-hívást. A meglévő három feladattípus és szerveres jutalmazás külön marad.
- Hash nélküli megnyitáskor a Tanulás indul. A `#home` továbbra is közvetlenül a választható feladatokat nyitja meg.
- A két új modul az offline gyorsítótár része. Külső API vagy függőség nem szükséges.

## Ellenőrzés

`npm test`: 38 sikeres teszt. A tanulási tesztek az összes lecke megoldhatóságát, a hibás és segített válaszok késleltetett ismétlését, a dupla beküldést, a tárolt állapot ellenőrzését és az ismétlési időket vizsgálják.

Helyi böngészős ellenőrzés: 320 és 390 képpontos mobilnézet, 1280 képpontos asztali nézet; teljes fotoszintézis-lecke hibával és ismétléssel, ékezet nélküli gépelt válasz, félbehagyott lecke és piszkozat folytatása újratöltés után, növényfotós lecke és feladatok közötti váltás. Nem történt éles jutalmazott válaszbeküldés.
