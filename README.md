# Díszkertek – Tanuló

Mobilra optimalizált, telepíthető tanulókártya-app Bootstrap CSS-sel és vanilla JavaScripttel. A publikus cím: https://agnesgeller.github.io/tanulo/

## Használat

- **Tanulás indítása:** körönként legfeljebb öt növény; kép és latin név alapján magyar név begépelése.
- Egy első válasz és **három újrapróbálkozás**, összesen négy beküldés. A helyes válasz azonnal lezárja a feladatot.
- Helyes válasznál háromhangú sikerjelzés, rövid vizuális visszajelzés és jutalom. A hang kikapcsolható; a csökkentett mozgás beállítását tiszteletben tartja.
- Ékezet, kis-/nagybetű, szóköz és kötőjel nem számít; az elfogadott neveket előre rögzített lista tartalmazza.
- **Tanulókártyák:** tíz növény képpel, megfordítható leírással, kertfenntartási teendőkkel és kereséssel.
- **Eredményeim:** haladás, szintek és jutalmak; a pénzes nyilvántartás csak a bejelentkezett fiók saját adatait mutatja.
- **Iroda:** Ági és Tamás számára elszámolás, CSV-export, kifizetés rögzítése, indokolt korrekció, ciklus-újraindítás, általános és dolgozónkénti díjszabás.

## Jutalmazás

A szabad gyakorlás bejelentkezés nélkül és offline is működik; helyi **gyakorlójutalmat** mutat, amely nem céges kifizetés. Ennek adatai csak az adott böngészőben tárolódnak.

A céges mód Supabase-belépéshez és internethez kötött. Növényenként, dolgozónként és budapesti naptári naponként legfeljebb egy lezárt feladat, ciklusonként legfeljebb tíz alkalom számolható el. A sorrend: **100, 20, 30, 40, 50, 60, 70, 80, 90, 100 Ft**, maximum 640 Ft/növény/ciklus. A negyedik hiba is lezár egy alkalmat, jutalom nélkül; a meglévő egyenlegből nem von le. A félbehagyott kérdés folytatható. A díjat a szerver a feladat kiadásakor rögzíti; későbbi módosítása nem írja át a már kiadott kérdést vagy a korábbi jutalmat.

Az irodai kifizetés gomb **kifizetés megtörténtét rögzíti**, nem végez banki átutalást. A ciklus újraindítása nem töröl pénzügyi előzményt. A nyilvántartás nem helyettesíti a vállalkozás bér- vagy könyvelési elszámolását.

## Telepítés – a tulajdonos végzi

Nincs build, csomagtelepítés vagy fizetős új szolgáltatás. A fejlesztési ellenőrzésekhez használt Node.js nem az alkalmazás futtatási függősége.

1. A GitHub Pages a `main` ág gyökérkönyvtárát szolgálja ki. A repositoryban nincs automatikus deploymentet végző workflow.
2. A céges módhoz előbb a Kassza Supabase-projekt SQL Editorában futtasd a **supabase/setup.sql** fájlt. Kizárólag az új `tanulo_private` sémát és a `public.tanulo_api` végpontot kezeli. A meglévő appokhoz nem nyúl. Nem kell új sémát kitenni a Data API-ba.
3. Gyula és Zoltán fiókját a Supabase Dashboard **Authentication → Users → Add user → Create new user** felületén hozd létre: `gyula@tanulo.diszkertek.hu`, `zoltan@tanulo.diszkertek.hu`. Mindkettő egyedi, külön átadott jelszót kapjon (lehetőleg legalább 8 karakter); az e-mail megerősítését az adminisztrátor igazolja a létrehozáskor. Ezek belső bejelentkezési azonosítók, nem levelezésre használt címek. A setup.sql ezután ismét futtatható, hogy felvegye a két új fiókot is.
4. A másik hét név a már meglévő Munkalap-fiók PIN-kódjával lép be. A Tanuló nem változtatja meg a jelszavukat. Csak Ági és Tamás kap Tanuló-irodai szerepet; ez nem érinti a többi alkalmazás szerepköreit.
5. Szerverellenőrzés: a **supabase/verify.sql** tranzakcióban ellenőrzi a jogosultságokat, a négyszeri beküldést, a dupla jóváírás védelmét, a napi és tízalkalmas korlátot, az új ciklust és az adminisztrációt. A végén ROLLBACK-kel eltávolítja a tesztmódosításokat. Legalább egy tanulónak és egy irodai felhasználónak legyen már Supabase-munkamenete.

A publikus Supabase-kulcs szándékosan frontendbe való publishable kulcs; önmagában nem ad táblajogosultságot. Service role kulcs, jelszó vagy más titok nem kerül a kódba. Az RPC a szerveroldali tagságból ellenőrzi a szerepet, minden hívásnál ellenőrzi a bejelentkezést és a munkamenet meglétét, zárolással sorosítja a felhasználó pénzügyi műveleteit, és idempotens beküldést használ. A privát táblák RLS-védelemmel és közvetlen klienshozzáférés nélkül készülnek. A böngészőből küldött jutalomösszeget, találatszámot és jogosultságot nem fogadja el.

## Helyi indítás és ellenőrzés

```powershell
python -m http.server 8766 --bind 127.0.0.1
```

Nyisd meg a http://127.0.0.1:8766 címet. A gyakorlás az adatbázis telepítése nélkül is használható, az éles jutalmazás addig nem elérhető.

```powershell
node --test tests/domain.test.mjs
node --check js/app.js
node --check js/api.js
node --check sw.js
```

## Bővítés és frissítés

A tíz növény adatai a **js/plants.js** fájlban, a szerveroldali elfogadott válaszok a **supabase/setup.sql** kártyalistájában találhatók. Új kártyánál mindkét listát és a **sw.js** offline képlistáját frissíteni kell; a teszt ellenőrzi az egyezést. A növénytár az alkalmazás többi részének átírása nélkül bővíthető. Új kiadáskor növeld a service worker cache-verzióját és a lábléc verziószámát. A felhasználó a jól látható **Frissítés** gombbal töltheti be az új kiadást, a félbehagyott kört megőrizve.

## Tananyag és képek

A tíz fotó a tulajdonos által átadott **40 latin növény kép.odt** dokumentumból származik, mobilra méretezve. Nem a New Garden webshopból töltöttük le őket. Az alapleírások forrása a **40 latin növény név + info.odt**, a Napi és Munkalap alkalmazások pedig a munkakörnyezet és a szóhasználat mintái. A képek eredeti jogosultjai nem minden esetben azonosíthatók a dokumentumból; üzleti felhasználási jogosultságukat a tulajdonosnak rendeznie kell. A **assets/plants/SOURCES.md** tartalmazza a pontos hozzárendelést. A gondozási szövegek nem növényvédőszer-adagolási utasítások. A fajta, a termőhely és az időjárás szerint a gondozás eltérhet.

Kiegészítő szakmai források: [RHS – levendula](https://www.rhs.org.uk/plants/lavender/growing-guide), [RHS – nyáriorgona](https://www.rhs.org.uk/plants/buddleja/growing-guide), [RHS – aranycserje](https://www.rhs.org.uk/plants/forsythia/growing-guide).

Minden favicon, PWA-ikon és megosztási előnézet a Tanuló saját kék négyzetes, fehér T betűs jelét használja.
