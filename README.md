# Díszkertek – Tanuló

Mobilra optimalizált, telepíthető tanulókártya-app Bootstrap CSS-sel és vanilla JavaScripttel. A publikus cím: https://agnesgeller.github.io/tanulo/

## Használat

- **Tanulás:** alapértelmezett megnyitáskor 14 rövid kerti alaplecke és a feldolgozott növények tanulhatók. A növényi leckék között magyar és latin névvel is lehet keresni. Magyarázat, választás és gépelt felidézés; a hibás vagy segítséggel megoldott kérdés később visszatér. A haladás helyben, saját felhasználónként mentődik, eszközök között nem szinkronizálódik. Részletek: [tanulási útvonal](docs/tanulasi-utvonal.md).
- **Feladatok:** a Feladatok menü és a `#home` közvetlenül a feladatot és a jutalmat nyitja meg. A főoldal három külön gombjával rögtön választható növényfelismerés, mondatkiegészítés vagy három pár összekötése. A kiválasztott típusból legfeljebb öt feladat alkot egy kört. Típusonként megmarad a félbehagyott kör, a párok és az elhasznált próbálkozások; más feladat megoldása nem előfeltétel.
- **Párosítás:** húzás vagy koppintás a növényre, majd a teendőre. Mindhárom helyes pár együtt egy jutalmat ér. A napi és tízalkalmas növényenkénti keret közös a három típusnál.
- Egy első válasz és **három újrapróbálkozás**, összesen négy beküldés. A helyes válasz azonnal lezárja a feladatot.
- Helyes válasznál háromhangú sikerjelzés, rövid vizuális visszajelzés és jutalom. A hang kikapcsolható; a csökkentett mozgás beállítását tiszteletben tartja.
- Ékezet, kis-/nagybetű, szóköz és kötőjel nem számít; az elfogadott neveket előre rögzített lista tartalmazza.
- **Tanulókártyák:** a feldolgozott növények képpel, megfordítható leírással, kertfenntartási teendőkkel és kereséssel.
- **Eredményeim:** haladás, szintek és jutalmak; a pénzes nyilvántartás csak a bejelentkezett fiók saját adatait mutatja.
- **Iroda:** Ági és Tamás számára elszámolás, CSV-export, kifizetés rögzítése, indokolt korrekció, ciklus-újraindítás, általános és dolgozónkénti díjszabás.

## Jutalmazás

A szabad gyakorlás bejelentkezés nélkül és offline is működik; helyi **gyakorlójutalmat** mutat, amely nem céges kifizetés. Ennek adatai csak az adott böngészőben tárolódnak.

A céges mód Supabase-belépéshez és internethez kötött. Növényenként, dolgozónként és budapesti naptári naponként legfeljebb egy lezárt feladat, ciklusonként legfeljebb tíz alkalom számolható el. A sorrend: **100, 20, 30, 40, 50, 60, 70, 80, 90, 100 Ft**, maximum 640 Ft/növény/ciklus. A negyedik hiba is lezár egy alkalmat, jutalom nélkül; a meglévő egyenlegből nem von le. A félbehagyott kérdés folytatható. A díjat a szerver a feladat kiadásakor rögzíti; későbbi módosítása nem írja át a már kiadott kérdést vagy a korábbi jutalmat.

Az irodai kifizetés gomb **kifizetés megtörténtét rögzíti**, nem végez banki átutalást. A ciklus újraindítása nem töröl pénzügyi előzményt. A nyilvántartás nem helyettesíti a vállalkozás bér- vagy könyvelési elszámolását.

## Saját Tanuló-belépés és a tulajdonos PIN-jei

A kilenc név kizárólag saját `@tanulo.diszkertek.hu` azonosítójú Supabase Auth-fiókkal léphet be. Más alkalmazás fiókját sem a frontend, sem a szerver nem fogadja el. A `tanulo_private.login_accounts` táblában a név, a saját Auth-azonosító és az aktiválás állapota szerepel; a PIN itt sem tárolódik. A PIN ellenőrzését és biztonságos tárolását a Supabase Auth végzi.

**A PIN-eket kizárólag a tulajdonos adja meg. Nincs generált, alapértelmezett vagy közös PIN.** A kód legalább 6 számjegy legyen. PIN megadása és adminisztrátori aktiválás nélkül a név inaktív marad; ezt a belépési ablak a név kiválasztása után érthetően jelzi. A szabad gyakorlás továbbra is használható.

- A régi összekapcsolások a Tanuló saját tagsági táblájában inaktívvá válnak. A kapcsolódó régi fiókokhoz, jelszavakhoz és más alkalmazás adataihoz nem nyúlunk.
- Ági és Tamás irodai szerepe kizárólag a saját Tanuló-fiókjuk aktiválása után működik.
- Az új munkamenet a `tanulo-session-v2` helyi kulcsot használja. A Tanuló korábbi v1 munkamenete nem kerül át. Más alkalmazás böngészőbeli adata nem módosul.
- A kilépés azonnal törli a saját helyi munkamenetet. A központi kérés `scope=local`, így csak ezt a Tanuló-munkamenetet zárja le.

## Adatbázis telepítése és PIN-ek megadása

A meglévő GitHub Pages továbbra is a `main` ág gyökerét publikálja. Nincs új hosting, build vagy frontend framework.

1. Új adatbázisban a **supabase/setup.sql** a teljes telepítő. A korábbi Tanuló-verzió frissítésére a **supabase/own-login.sql** szolgál. A kettő közül az adott állapothoz illőt kell futtatni. Saját belépéses Tanuló frissítésére a **supabase/mixed-tasks.sql** szolgál. Régi belépésnél előbb own-login.sql, majd mixed-tasks.sql. A **supabase/task-choice.sql** adja a közvetlen típusválasztást: meglévő 1.1.0 verzión csak ezt kell futtatni, régebbi verzión a mixed-tasks.sql után következik. A setup.sql már mindent tartalmaz. Az own-login.sql fájlt ne futtasd újra a vegyes feladatok után, mert régebbi API-definíciót tartalmaz. Csak `tanulo_private` és `public.tanulo_*` objektumok módosulnak.
2. A PIN-ek megadásához a tulajdonos a saját gépén futtatja:

```powershell
powershell -NoProfile -File .\scripts\set-tanulo-pins.ps1
```

A beállító rejtett bevitellel kéri a projekt `service_role` admin-kulcsát, majd a tulajdonos által választott PIN-eket, kétszeri megerősítéssel. A kulcsot és a PIN-eket nem írja ki és nem menti fájlba. Üres PIN-nel egy név kihagyható. A már aktív fiókok PIN-jét nem változtatja meg. Egyetlen név külön is beállítható például `-LoginName gyula` paraméterrel.

A beállító kizárólag a kilenc felsorolt saját Tanuló-azonosítót kezelheti. Nem használ és nem hoz létre közös belépőt. A PIN-t a hivatalos Auth Admin API-val adja át, és a fiókot csak ezután aktiválja. Az aktiváló RPC-t sem névtelen látogató, sem bejelentkezett dolgozó nem hívhatja; csak `service_role` használhatja. Nincs nyilvános fióklétrehozó Edge Function. Az admin-kulcsot **ne írd frontendkódba, GitHubra vagy chatbe**.

3. **supabase/verify.sql**: tranzakciós ellenőrzés, végén ROLLBACK. Ellenőrzi a jogosultságokat és a más alkalmazásból érkező belépés kizárását. A tényleges belépéshez és a pozitív jutalmazási tesztekhez aktivált saját PIN-ek és saját Tanuló-munkamenetek szükségesek; ezek hiányát a teszt külön jelzi.

A frontend csak publikus Supabase-kulcsot tartalmaz. Minden pénzügyi döntés szerveroldali, a saját tagság és a saját Auth-azonosság ellenőrzésével. A privát táblák RLS-védelemmel és közvetlen klienshozzáférés nélkül működnek.

## Helyi indítás és ellenőrzés

```powershell
python -m http.server 8766 --bind 127.0.0.1
```

Nyisd meg a http://127.0.0.1:8766 címet. A gyakorlás az adatbázis telepítése nélkül is használható, az éles jutalmazás addig nem elérhető.

```powershell
npm test
node --check js/app.js
node --check js/api.js
node --check sw.js
```

## Bővítés és frissítés

A saját magyar mondatkiegészítések és párosítások a **js/tasks.js** fájlban találhatók. Tartalmi módosításkor a **supabase/mixed-tasks.sql** feladatlistáját is frissíteni kell; a teszt ellenőrzi a kliens és a szerver egyezését. A forrásjegyzék a **docs/tananyag-forrasok.md** fájlban van. A dolgozói felületen nincs angol hivatkozás. A feladat szerveroldali példánya tartalmazza a díjat és az elfogadott válaszokat; ezeket a böngésző nem módosíthatja.

A tíz növény adatai a **js/plants.js** fájlban, a szerveroldali elfogadott válaszok a **supabase/setup.sql** kártyalistájában találhatók. Új kártyánál mindkét listát és a **sw.js** offline képlistáját frissíteni kell; a teszt ellenőrzi az egyezést. A növénytár az alkalmazás többi részének átírása nélkül bővíthető. Új kiadáskor növeld a service worker cache-verzióját és a lábléc verziószámát. A felhasználó a jól látható **Frissítés** gombbal töltheti be az új kiadást, a félbehagyott kört megőrizve.

## Tananyag és képek

A tíz fotó a tulajdonos által átadott **40 latin növény kép.odt** dokumentumból származik, mobilra méretezve. Nem a New Garden webshopból töltöttük le őket. Az alapleírások forrása a **40 latin növény név + info.odt**, a Napi és Munkalap alkalmazások pedig a munkakörnyezet és a szóhasználat mintái. A képek eredeti jogosultjai nem minden esetben azonosíthatók a dokumentumból; üzleti felhasználási jogosultságukat a tulajdonosnak rendeznie kell. A **assets/plants/SOURCES.md** tartalmazza a pontos hozzárendelést. A gondozási szövegek nem növényvédőszer-adagolási utasítások. A fajta, a termőhely és az időjárás szerint a gondozás eltérhet.

Kiegészítő szakmai források: [RHS – levendula](https://www.rhs.org.uk/plants/lavender/growing-guide), [RHS – nyáriorgona](https://www.rhs.org.uk/plants/buddleja/growing-guide), [RHS – aranycserje](https://www.rhs.org.uk/plants/forsythia/growing-guide).

Minden favicon, PWA-ikon és megosztási előnézet a Tanuló saját kék négyzetes, fehér T betűs jelét használja.

## A feladatok szerveres ellenőrzése

A **supabase/verify-mixed.sql** saját Tanuló-identitással, egy visszavont tranzakción belül tesztel. Mindhárom típust, a megoldás nélküli feladatkiadást, az újrapróbálkozást, a díjhamisítás elutasítását, az ismételt beküldést és a közös tízes keretet vizsgálja. A teszt végén sem munkamenet, sem jutalom nem marad. A régi verify.sql már nem aktivál más alkalmazáshoz kapcsolt tagságot.

A megosztott projekt más alkalmazásaihoz és a deployment beállításaihoz az 1.1.0 frissítés nem nyúl.


A **supabase/verify-task-choice.sql** visszavont tranzakcióban ellenőrzi a közvetlen típusválasztást, a félbehagyott feladat visszaadását, a próbálkozásmegőrzést és a közös napi keretet. Típusonként legfeljebb egy nyitott feladat lehet, egymástól különböző növényekkel. Ugyanazon növény kerete nem többszöröződik meg a választógomboktól. A szerver a felhasználó sorzárával és két egyedi indexszel védi a párhuzamos kiadást.

## Alkalmazás telepítése

A Telepítés gomb az elérhető böngészős telepítőt közvetlenül indítja. Ha a böngésző nem ad ilyen eseményt, a használt készülékhez és böngészőhöz tartozó telepítési lépéseket mutatja. Külön ikon- vagy forráskódletöltés nincs a dolgozói felületen. Az app telepítése és az asztali parancsikon megjelenése eltérő böngészős lépés lehet; a felület nem ígér automatikus asztali ikont.

PC-s ellenőrző források: [Chrome telepítés és parancsikon](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DDesktop&hl=hu), [Edge telepítés és parancsikon](https://support.microsoft.com/en-gb/edge/install-manage-or-uninstall-apps-in-microsoft-edge).


### Közvetlen telepítés, 1.2.3

A Telepítés gomb elsőként a támogatott böngésző navigator.install() API-ját hívja, közvetlenül a kattintásból. Ez a dokumentumhoz kapcsolt saját Tanuló-manifestet használja, változatlan alkalmazásazonosítóval. Régebbi böngészőben a beforeinstallprompt esemény marad a tartalék megoldás. Egyik sem képes a rendszer telepítési jóváhagyását kihagyni. Nem módosítunk más telepített alkalmazást, böngészőtársítást vagy hostingot.

Ha egyik telepítési lehetőség sem érhető el, a felület ezt röviden jelzi, és nem állítja, hogy telepítés történt; PC-n nem jelenít meg belső böngészőcímeket vagy fejlesztői útmutatót.

Források: [Chrome – közvetlen telepítési API](https://developer.chrome.com/docs/modern-web-guidance/guides/pwa/install-web-app), [Chrome – átfedő alkalmazáshatókörök korlátai](https://web.dev/articles/building-multiple-pwas-on-the-same-domain).


### Kifejezett Tanuló-azonosító, 1.2.4

A közvetlen telepítési kérés a Tanuló saját manifest URL-jét és változatlan, /tanulo/ alkalmazásazonosítóját is átadja. Nem hagyatkozik kizárólag az aktuális oldalhoz a böngésző által társított alkalmazásra. A felhasználó gépén látható másik alkalmazást nem nyitja meg és nem módosítja. A támogatás megléte és a rendszer jóváhagyó ablaka továbbra is böngészőfüggő; nem állítunk sikeres telepítést pusztán a gomb megnyomásából.

### Alkalmazásazonosság javítása, 1.2.6

A korábbi manifest id értéke hibásan ./ volt. A W3C feldolgozási szabálya az id értékét a start_url eredetéhez, nem a manifest mappájához viszonyítja; ezért ebből https://agnesgeller.github.io/ lett. A javított id /tanulo/, vagyis a Tanuló külön azonosítója https://agnesgeller.github.io/tanulo/. A közvetlen telepítési kérés ugyanezt adja át. A scope és start_url továbbra is kizárólag a Tanuló mappája. Más, már telepített alkalmazás manifestjét, azonosítóját vagy telepítését nem módosítjuk. A regressziós teszt a szabvány szerinti origin alapú feloldást is ellenőrzi.

Szabvány: https://www.w3.org/TR/appmanifest/#id-member
