"""Egyszeri, folytatható adatgyűjtés a New Garden nyilvános növényoldalairól.

A nyers HTML kizárólag helyi ideiglenes gyorsítótárba kerül. A kimenet
növényneveket, ellenőrizhető jellemzőket és helyi képeket tartalmaz.
A webhely robots.txt fájljában kért várakozást minden kérésnél betartja.
Nem jelentkezik be, nem használ webshop-fiókot és nem küld űrlapot.
"""
import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

ORIGIN = 'https://webshop.newgarden.hu'
REPO = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get('TEMP', '/tmp')) / 'tanulo-newgarden-cache'


def text(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', value))).strip()


def spans(block):
    return [text(v) for v in re.findall(r'class="prodName(?:First|Second)">(.*?)</span>', block, re.S)]


def catalog_page(source):
    products = []
    for block in re.split(r'<div id="prodPanelRow', source)[1:]:
        names = spans(block.split('</h6>')[0])
        links = re.findall(r'<a href="(https://webshop\.newgarden\.hu/[^"]+)"', block)
        if not links or not names:
            continue
        # A két külön névmező az élő növények fajta-adatlapját jelöli.
        # A fűmagkeverékeket, csomagokat nem találgatással nevezzük át növénnyé.
        products.append({'url':html.unescape(links[0]), 'names':names,
                         'isPlant':len(names)==2})
    pages = [int(n) for n in re.findall(r"turn_Page\('([0-9]+)'", source)]
    if not products or not pages:
        raise ValueError('A növénylista szerkezete nem ismerhető fel.')
    return products, max(pages)


def plant_page(source, url):
    heading = re.search(r'<h3[^>]*>(.*?)</h3>', source, re.S)
    names = spans(heading.group(1)) if heading else []
    if len(names)!=2:
        raise ValueError('Hiányzik a külön latin és magyar növénynév.')
    facts = [{'label':text(a).rstrip(':'), 'value':text(b)}
             for a,b in re.findall(r'<td[^>]*>(.*?)</td>\s*<th[^>]*>(.*?)</th>',source,re.S)]
    facts = [f for f in facts if f['label'] and f['value']]
    if len({f['label'] for f in facts}) != len(facts):
        raise ValueError('Ismétlődő jellemzőmező: kézi ellenőrzés szükséges.')
    # Csak a fő növényfotó, nem az ajánlott termékek vagy cserépméretek fotói.
    before_description = source.split('id="tab-pane-1"')[0]
    images = re.findall(r'(?:src|href)="((?:https://webshop\.newgarden\.hu/)?kepek/(?:nagy|normal)/[^"]+)"',before_description)
    images = list(dict.fromkeys(urllib.parse.urljoin(ORIGIN+'/',html.unescape(i)) for i in images))
    canonical = re.search(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"',source)
    return {'id':'ng-'+hashlib.sha256(url.encode()).hexdigest()[:16],
            'name':names[0], 'latin':names[1], 'facts':facts,
            'sourceUrl':canonical.group(1) if canonical else url,
            'imageUrl':images[0] if images else None}


def atomic_json(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    temporary=path.with_suffix(path.suffix+'.tmp')
    temporary.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
    temporary.replace(path)


class Fetcher:
    def __init__(self):
        CACHE.mkdir(parents=True,exist_ok=True)
        self.rate_file=CACHE/'next-request.json'
        self.delay=120
        self.rules=urllib.robotparser.RobotFileParser()
        self.rules.parse(['User-agent: *','Crawl-delay: 120','Disallow: /cgi-bin/'])

    def fetch(self,url,binary=False):
        parsed=urllib.parse.urlparse(url)
        if parsed.scheme!='https' or parsed.netloc!='webshop.newgarden.hu':
            raise ValueError('Csak a New Garden nyilvános webhelye használható.')
        if not self.rules.can_fetch('*',url):
            raise ValueError('A webhely ezt az útvonalat nem engedélyezi adatgyűjtésre.')
        cache=CACHE/(hashlib.sha256(url.encode()).hexdigest()+'.raw')
        if cache.exists():
            raw=cache.read_bytes()
            return raw if binary else raw.decode('utf-8')
        request_url=urllib.parse.quote(url,safe=":/?&=%#[]!$'()*+,;@")
        request=urllib.request.Request(request_url,headers={'User-Agent':'TanuloPlantCatalog/1.0'})
        for attempt in range(3):
            next_request=json.loads(self.rate_file.read_text()) if self.rate_file.exists() else 0
            time.sleep(max(0,next_request-time.time()))
            atomic_json(self.rate_file,time.time()+self.delay)
            try:
                with urllib.request.urlopen(request,timeout=60) as response:
                    if urllib.parse.urlparse(response.url).netloc!=parsed.netloc:
                        raise ValueError('A válasz más webhelyre irányított át.')
                    raw=response.read()
                break
            except urllib.error.HTTPError as error:
                if attempt==2 or error.code not in (429,500,502,503,504):raise
                retry_after=error.headers.get('Retry-After','')
                if retry_after.isdigit():
                    atomic_json(self.rate_file,time.time()+max(self.delay,int(retry_after)))
                elif retry_after:
                    raise
            except (urllib.error.URLError,TimeoutError):
                if attempt==2:raise
        cache.write_bytes(raw)
        return raw if binary else raw.decode('utf-8')

    def robots(self):
        source=self.fetch(ORIGIN+'/robots.txt')
        self.rules.parse(source.splitlines())
        self.delay=max(120,self.rules.crawl_delay('*') or 120)


def collect(index_only=False, cached_profiles=False, publish_batches=False, publish_complete=False, integrate_complete=False):
    fetcher=Fetcher()
    fetcher.robots()
    status_path=CACHE/'status.json'
    status={'stage':'index','pagesRead':0,'pagesTotal':None,'plantsRead':0,
            'plantsTotal':None,'missing':[],'complete':False}
    plants={}
    other_rows={}
    if cached_profiles:
        rows=json.loads((CACHE/'index.json').read_text(encoding='utf-8'))
        for row in rows:
            key=hashlib.sha256(row['url'].encode()).hexdigest()+'.raw'
            if (CACHE/key).exists():plants[row['url']]=row
        status.update(stage='profiles',plantsTotal=len(plants))
    page=1
    while not cached_profiles:
        params={'itemsperpage_var':80,'list_type_var':'list'}
        if page>1:params['page_var']=page
        url=ORIGIN+'/novenyek?'+urllib.parse.urlencode(params)
        rows,total=catalog_page(fetcher.fetch(url))
        for row in rows:
            if row['isPlant']:
                plants[row['url']]=row
            else:
                other_rows[row['url']]=row
        status.update(pagesRead=page,pagesTotal=total,plantsTotal=len(plants))
        atomic_json(status_path,status)
        atomic_json(CACHE/'index.json',list(plants.values()))
        atomic_json(CACHE/'other-products-for-review.json',list(other_rows.values()))
        print(json.dumps(status,ensure_ascii=False),flush=True)
        if page>=total:break
        page+=1
    if index_only:return
    status['stage']='profiles'
    atomic_json(status_path,status)
    profiles=[]
    publishing=publish_batches
    parse_errors=0
    for row in plants.values():
        try:
            plant=plant_page(fetcher.fetch(row['url']),row['url'])
        except urllib.error.HTTPError as error:
            if error.code not in (404,410):raise
            status['missing'].append({'url':row['url'],'reason':'Az adatlap már nem elérhető.'})
            atomic_json(status_path,status)
            continue
        except ValueError as error:
            parse_errors+=1
            status['missing'].append({'url':row['url'],'reason':str(error)})
            atomic_json(status_path,status)
            if parse_errors>=3:raise ValueError('Három egymást követő adatlap szerkezete nem olvasható; ellenőrzés szükséges.')
            continue
        parse_errors=0
        if not plant['facts']:
            status['missing'].append({'latin':plant['latin'],'reason':'Nincs jellemzőtáblázat.'})
        if plant['imageUrl']:
            try:
                image=fetcher.fetch(plant['imageUrl'],binary=True)
            except urllib.error.HTTPError as error:
                if error.code not in (404,410):raise
                status['missing'].append({'latin':plant['latin'],'reason':'A forrás képe nem érhető el.'})
            else:
                suffix=Path(urllib.parse.urlparse(plant['imageUrl']).path).suffix.lower()
                valid_image=image.startswith((b'\xff\xd8',b'\x89PNG\r\n\x1a\n')) or (image.startswith(b'RIFF') and image[8:12]==b'WEBP')
                if suffix not in ('.jpg','.jpeg','.png','.webp') or not valid_image:
                    status['missing'].append({'latin':plant['latin'],'reason':'A forrás képe nem olvasható.'})
                else:
                    target=REPO/'assets'/'newgarden'/(plant['id']+suffix)
                    target.parent.mkdir(parents=True,exist_ok=True)
                    if not target.is_file() or target.read_bytes()!=image:
                        target.write_bytes(image)
                    plant['image']=target.relative_to(REPO).as_posix()
        else:
            status['missing'].append({'latin':plant['latin'],'reason':'Nincs növényfotó.'})
        profiles.append(plant)
        status['plantsRead']=len(profiles)
        atomic_json(CACHE/'profiles.json',profiles)
        atomic_json(REPO/'data'/'newgarden-source-facts.json',{
            'collectedAt':time.strftime('%Y-%m-%d'),'status':status,'plants':profiles})
        atomic_json(status_path,status)
        print(json.dumps({k:v for k,v in status.items() if k!='missing'},ensure_ascii=False),flush=True)
        if integrate_complete:
            from publish_newgarden import publish
            records=publish(catalog_only=True)
            status['catalogCount']=len(records)
            atomic_json(status_path,status)
        if publishing and (len(profiles)<=10 or len(profiles)%25==0):
            try:
                from release_newgarden import release
                release()
            except Exception as error:
                publishing=False
                atomic_json(CACHE/'publish-error.json',{'error':str(error),'time':time.time()})
                print('A feltöltés ellenőrzést igényel; az adatgyűjtés folytatódik.',flush=True)
    status.update(stage='review',complete=not cached_profiles and not status['missing'])
    # Még nem publikált tananyag: a forrásleírásokból szerkesztett saját
    # tanulószöveget és a feladatokat ellenőrzés után kell hozzáadni.
    atomic_json(REPO/'data'/'newgarden-source-facts.json',{
        'collectedAt':time.strftime('%Y-%m-%d'), 'status':status, 'plants':profiles})
    atomic_json(status_path,status)
    if integrate_complete:
        from publish_newgarden import publish
        from release_newgarden import validate_complete
        document=json.loads((REPO/'data'/'newgarden-source-facts.json').read_text(encoding='utf-8'))
        validate_complete(document,include_tasks=False)
        records=publish(require_complete=True,catalog_only=True)
        atomic_json(status_path,{**status,'stage':'catalog_integrated','catalogCount':len(records)})
    elif publish_complete:
        from release_newgarden import release
        release(require_complete=True)
    elif publishing:
        from release_newgarden import release
        release()


if __name__=='__main__':
    CACHE.mkdir(parents=True,exist_ok=True)
    collector_lock=(CACHE/'collector.lock').open('a+b')
    if os.name=='nt':
        import msvcrt
        collector_lock.write(b'0')
        collector_lock.flush()
        collector_lock.seek(0)
        try:msvcrt.locking(collector_lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:raise SystemExit('Már fut egy Tanuló New Garden-adatgyűjtő.')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--index-only',action='store_true')
    parser.add_argument('--cached-profiles',action='store_true')
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--publish-batches',action='store_true')
    mode.add_argument('--publish-complete',action='store_true')
    mode.add_argument('--integrate-complete',action='store_true')
    args=parser.parse_args()
    try:collect(args.index_only,args.cached_profiles,args.publish_batches,args.publish_complete,args.integrate_complete)
    except Exception as error:
        atomic_json(CACHE/'error.json',{'error':str(error),'time':time.time()})
        raise
