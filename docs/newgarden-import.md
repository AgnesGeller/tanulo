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

## Appbeli beépítés – 1.4.0

Az első ellenőrzött adatlap, a Phyllostachys aurea (Arany bambusz), már helyi képpel, saját megfogalmazású forráshű leírással, tíz jellemzőadattal, tanulással és mindhárom feladattípussal szerepel. Ez **egy beépített új növény**, nem a teljes katalógus. Az eredeti tíz növénnyel együtt jelenleg 11 növény szerepel az appban. A gyűjtés ennél több adatlapcímet azonosított, ezek még nem kész tananyagok.

A feldolgozás lépései: `python -X utf8 scripts/publish_newgarden.py`, majd `node scripts/sync_newgarden.mjs`. Az előbbi csak meglévő helyi képpel és jellemzőadatokkal rendelkező forrásrekordot enged át. A második összehangolja a szerver kérdésbankját és a friss telepítés SQL-forrását. Az SQL kizárólag tanulo_private.cards és meg nem kezdett saját kihívások tartalmát érinti.

A frontend nem kér adatot vagy képet a New Garden oldaláról. A forráslinkek belső nyilvántartásban maradnak; nincs a dolgozót átirányító gomb. A kész adatmodul az offline csomagba kerül. Az új képek megnyitáskor töltődnek le, és legfeljebb a legutóbbi 80 kép marad az offline gyorsítótárban; a teljes kínálat nem töltődik le egyszerre a telefonra. A növénytár egyszerre legfeljebb 60 találatot rajzol ki; a továbbiak külön gombbal jelennek meg.

## Folyamatos, ellenőrzött csomagok

A `--publish-batches` opcióval a gyűjtő az első néhány kész adatlapot egyenként, utána ötös csomagokban beépíti és ellenőrzi. Az elkészült növényeket nem törli a részleges forráslista: latin név szerint összevon, és megtartja a korábbi azonosítókat. A két névmezős növényadatlapok teljes listája jelenleg 1526 címet tartalmaz; ez még nem ennyi kész tananyag. A külön kezelt, egy névmezős tételek között fűmagcsomagok és ellenőrzendő hagymás csomag is van.

A feltöltés csak a Tanuló repository main ágáról futhat, a távoli mainnel egyező állapotból. Más fejlesztési módosítás esetén nem nyúl a munkához. Minden csomag verziót vált, frissíti a helyi képek listáját, előállítja a Tanuló saját SQL-kérdésbankját és futtatja a teszteket. Csak sikeres ellenőrzés után commitol és pushol. Az adatbázishoz a háttérfolyamatnak nincs kulcsa vagy hozzáférése: a generált saját SQL-adatcsomagot külön, ellenőrzött Supabase-művelettel kell alkalmazni. A tárhely beállításait nem változtatja meg.

Feltöltési hiba vagy más folyamat szerkesztése esetén `publish-error.json` készül az ideiglenes gyorsítótárban. A feltöltés megáll, az adatgyűjtés folytatódik. Az első három egymást követő szerkezeti hiba után maga a gyűjtés is megáll. A futáshoz a számítógépnek bekapcsolva kell maradnia; megszakítás után a meglévő gyorsítótárból folytatható.

A tanulási katalógus a ténylegesen tanulható növények számát külön mutatja a kerti alapleckék számától. A növények között magyar és latin névvel is lehet keresni, és egyszerre legfeljebb 60 sor jelenik meg.
