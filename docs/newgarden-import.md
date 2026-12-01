# New Garden növényanyag – adatgyűjtés

## A kért végállapot

A Tanuló önálló alkalmazás. A New Garden aktuális növénykínálatának fényképe, latin neve, magyar neve és pontos növényi jellemzői az appon belül tanulhatók. A feladatok ezekből a jellemzőkből készülnek. Nincs webshopba átirányítás, ár, kosár, cserépméret, cikkszám vagy más alkalmazáshoz kapcsolódó felület.

Az élettartamot, növekedési formát, lombtartást és virágzást külön kell kezelni: egy évelő növény lehet örökzöld és virágzó is. A fajta neve a latin névvel együtt megmarad. Szaporítási, metszési vagy növényegészségügyi adatot csak igazolt forrás alapján lehet tanítani; a hiányzó adatot nem szabad kitalálni.

## Jelenlegi állapot – 2026. december 1.

**A teljes új tananyag még nincs kész és nincs publikálva.** A meglévő kérdésbank szakmai és nyelvi javítása külön változtatás, nem a teljes New Garden-import teljesítése.

A nyilvános, 80 termékes listázás 20 lapot jelez. Az első lapon 63 tételnél szerepel külön latin és magyar név; további tételek egy névmezős csomagok vagy magkeverékek. Ezek külön ellenőrzési listára kerülnek, nem kapnak kitalált latin nevet. Az oldaltérkép régi termékeket és kiszereléseket is tartalmaz, ezért nem használható az aktuális növénykínálat darabszámaként.

A `robots.txt` minden adatgyűjtőnek 120 másodperces kérésközi várakozást kér. A gyűjtő ezt betartja. A 20 listaoldal után a külön növényadatlapok és képek feldolgozása további, hosszú ideig tartó lekéréseket igényel. A gép alvó állapota vagy a munkamenet megszűnése megszakíthatja a futást; a gyorsítótárból folytatható.

## Belső eszköz

`python -X utf8 scripts/collect_newgarden.py`

- Csak `https://webshop.newgarden.hu` olvasható; nincs belépés, űrlapbeküldés vagy partneri API.
- A nyers források és az előrehaladás a rendszer ideiglenes mappájának `tanulo-newgarden-cache` könyvtárába kerülnek, Gitbe nem.
- `status.json`: feldolgozott lapok és növények, hiánylista, elkészülési állapot.
- `index.json`: két névmezővel rendelkező növényadatlapok.
- `other-products-for-review.json`: az egynévmezős tételek kézi ellenőrzéséhez.
- A fényképek helyben, `assets/newgarden/` alatt gyűlnek. A képfájl típusát ellenőrizzük.
- A teljes gyűjtés végén `data/newgarden-source-facts.json` készül. Ez **ellenőrzendő forrásadat**, nem automatikusan publikált tananyag.
- A hosszabb szövegek a helyi HTML-cache alapján saját tanulószöveggé szerkeszthetők; a weboldal teljes szövegállománya nem kerül változatlanul a publikus repositoryba.
- HTTP- vagy szerkezeti hiba esetén a folyamat megáll és `error.json` készül. Nincs végtelen újrapróbálkozás vagy tiltásmegkerülés.

## Még szükséges a teljes átadáshoz

1. Teljes listázás és névazonosítás; az egy névmezős tételek ellenőrzése.
2. Növényadatlapok, növényi jellemzők, képek összegyűjtése; hiánylista rendezése.
3. Fajtánként pontos, magyar tanulószöveg és értelmes, egyértelmű kérdések szerkesztése.
4. A teljes anyag beépítése az appon belüli keresésbe, tanulásba, három feladattípusba és a Tanuló saját jutalmazott kérdésbankjába.
5. Mobilos, offline és jutalmazási ellenőrzés, majd ellenőrzött commit és push. A hosting beállításait továbbra is a tulajdonos kezeli.
